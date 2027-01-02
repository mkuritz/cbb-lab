#!/usr/bin/env python3
"""Reconcile CBB Hub rotations with the current ESPN rosters (data/roster_live.json).

Why: teams[].rot was built once from the preseason roster cache. That build supplemented the ESPN 2027 roster with the
CBBD roster_2027 file, which still lists transfers on their previous school, so departed players stayed on their old
team (marked Returning). The daily hosted build skips the roster rebuild, and refresh_slate.py / enrich_cbb_hub.py build
props, starters, top props and Upset Radar stars from those stored rotations, so the wrong-team rows kept coming back.

What this does (runs after scripts/fetch_rosters.py in the daily build):
  * drops a rotation row only when the athlete IS on a current ESPN roster and that roster is a DIFFERENT team
    (wrong-team rows are data errors, not availability cases). Athletes on no current ESPN roster are left alone.
  * rebuilds the featured players, props, starters and top props with the same functions refresh_slate.py uses
    (props only for games that have not started; started/final games keep their card, with starters from the cleaned rotation)
  * re-picks each Upset Radar dog_star / fav_star the same way enrich_cbb_hub.py does (first player of the team rotation)
  * when rotations changed, rebuilds data/matchup_an.json (scripts/build_matchup_analyzer.py, offline) so the matchup
    analyzer reads the cleaned rotations. Prop Hurdles already resolves each player to the team he last played for.
Guards (fail-soft, cbb.json left untouched): CBB_RECONCILE_ROSTERS != "1"; roster_live.json missing/unreadable; fewer than
MIN_TEAMS teams with >= MIN_PLAYERS players; roster older than MAX_AGE_H hours; more than MAX_DROP_SHARE of rotation rows
would be dropped (bad team-id mapping). Never touches published picks, ratings, spreads or totals.
Rollback: set CBB_RECONCILE_ROSTERS to "0" (or remove the workflow step).
"""
import json, os, sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
DATA = Path(os.environ.get("CBB_DATA") or ROOT / "data")
CBB = Path(os.environ.get("CBB_JSON") or DATA / "cbb.json")
ROSTER = Path(os.environ.get("ROSTER_LIVE") or DATA / "roster_live.json")
MIN_TEAMS = 300
MIN_PLAYERS = 5
MAX_AGE_H = 48
MAX_DROP_SHARE = 0.30


def enabled():
    return os.environ.get("CBB_RECONCILE_ROSTERS") == "1"


def roster_index(R):
    """athlete id -> set of espn team ids."""
    idx = {}
    for eid, rows in (R.get("teams") or {}).items():
        for row in rows or []:
            if row and row[0] is not None:
                idx.setdefault(str(row[0]), set()).add(str(eid))
    return idx


def roster_problem(R, now=None):
    if not isinstance(R, dict) or not isinstance(R.get("teams"), dict):
        return "roster_live.json missing or unreadable"
    good = sum(1 for v in R["teams"].values() if isinstance(v, list) and len(v) >= MIN_PLAYERS)
    if good < MIN_TEAMS:
        return f"low coverage: only {good} teams with >= {MIN_PLAYERS} players"
    asof = R.get("asof")
    if asof:
        try:
            t = datetime.fromisoformat(str(asof).replace("Z", "+00:00"))
            if t.tzinfo is None:
                t = t.replace(tzinfo=timezone.utc)
            age = ((now or datetime.now(timezone.utc)) - t).total_seconds() / 3600.0
            if age > MAX_AGE_H:
                return f"roster_live.json is {age:.0f}h old"
        except ValueError:
            pass
    return None


def wrong_team(aid, team, idx):
    cur = idx.get(str(aid))
    if not cur:
        return False          # on no current roster: leave alone
    eid = team.get("espnId")
    if not eid:
        return False
    return str(eid) not in cur


def reconcile(D, R):
    """Mutates D in place. Returns stats."""
    idx = roster_index(R)
    stats = {"rot_before": 0, "rot_dropped": 0, "teams_changed": 0}
    for t in D.get("teams") or []:
        rot = t.get("rot") or []
        stats["rot_before"] += len(rot)
        kept = [p for p in rot if not wrong_team(p.get("id"), t, idx)]
        if len(kept) != len(rot):
            stats["teams_changed"] += 1
            stats["rot_dropped"] += len(rot) - len(kept)
            t["rot"] = kept
    return stats


def repick_upset_stars(D):
    tb = {t["id"]: t for t in D.get("teams") or []}
    changed = 0
    for u in D.get("upset_radar") or []:
        for side, tidk in (("dog_star", "dog_id"), ("fav_star", "fav_id")):
            team = tb.get(u.get(tidk))
            if team is None:
                continue
            lead = (team.get("rot") or [{}])[0]
            new = {"id": lead.get("id"), "n": lead.get("n"), "pts": lead.get("proj_pts"), "usg": lead.get("usg")} if lead.get("n") else None
            if new != u.get(side):
                u[side] = new
                changed += 1
    return changed


def rebuild_slate_players(D):
    """Same sequence as refresh_slate.main(): featured players from rotations, props for scheduled games only."""
    from build_players_props import select_players, build_props
    all_players = [p for t in D["teams"] for p in (t.get("rot") or [])]
    select_players(D, all_players)
    keep = D["games"]
    D["games"] = [g for g in keep if g.get("game_state") == "scheduled"]
    build_props(D)
    done = {g["id"]: g for g in D["games"]}
    D["games"] = [done.get(g["id"], g) for g in keep]
    tb = {t["id"]: t for t in D["teams"]}
    for g in D["games"]:
        if g["id"] not in done:
            for side, tid in (("away_starters", g["away_tid"]), ("home_starters", g["home_tid"])):
                g[side] = [{"id": p["id"], "n": p["n"], "pos": p["pos"], "slot": p.get("slot", "G"), "min": p["proj_min"], "usg": p["usg"], "pts": p["proj_pts"], "reb": p["proj_reb"], "ast": p["proj_ast"], "is_star": p.get("is_star"), "nba_tier": p.get("nba_tier")} for p in (tb[tid].get("rot") or [])[:5]]
            g["top_props"] = []


def main():
    if not enabled():
        print("reconcile rosters: CBB_RECONCILE_ROSTERS is not 1; nothing changed")
        return 0
    try:
        R = json.loads(ROSTER.read_text())
    except Exception:
        R = None
    problem = roster_problem(R)
    if problem:
        print("reconcile rosters: skipped,", problem, "- cbb.json unchanged")
        return 0
    D = json.loads(CBB.read_text())
    before = json.dumps(D, separators=(",", ":"))
    stats = reconcile(D, R)
    if stats["rot_before"] and stats["rot_dropped"] > MAX_DROP_SHARE * stats["rot_before"]:
        print(f"reconcile rosters: refused, would drop {stats['rot_dropped']} of {stats['rot_before']} rotation rows - cbb.json unchanged")
        return 0
    if stats["rot_dropped"]:
        rebuild_slate_players(D)
    stars = repick_upset_stars(D)
    after = json.dumps(D, separators=(",", ":"))
    if after != before:
        tmp = CBB.with_suffix(".json.tmp")
        tmp.write_text(after)
        os.replace(tmp, CBB)
    print(f"reconcile rosters: dropped {stats['rot_dropped']} wrong-team rotation rows on {stats['teams_changed']} teams; "
          f"upset stars re-picked {stars}; players {len(D.get('players') or [])}, props {len(D.get('props') or [])}")
    if stats["rot_dropped"] and os.environ.get("CBB_RECONCILE_MATCHUP", "1") == "1":
        try:
            import subprocess
            subprocess.run([sys.executable, str(ROOT / "scripts/build_matchup_analyzer.py")], check=False, timeout=120)
        except Exception as ex:
            print("reconcile rosters: matchup analyzer rebuild skipped", type(ex).__name__)
    return 0


if __name__ == "__main__":
    sys.exit(main())
