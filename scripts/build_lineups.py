#!/usr/bin/env python3
"""Projected starters and rotation per team from what actually happened this season, checked against the current roster.

Reads data/cbb.json (preseason projection + team ids), data/roster_live.json (who is on the team now) and data/game_logs.json
(box scores, minutes and starter flags). Writes data/lineups.json: {"asof", "teams": {espnId: {...}}}. Display-only; never
changes data/cbb.json, model spreads, win probabilities or props.

Starters: players on the current roster ranked by starts in the team's last 5 games, then minutes per game. Needs >= 3 games.
Fewer than 3 games (or no roster file): the preseason projection filtered to the current roster, labelled as such.
Flags: preseason-projected players who are not on the roster now; roster regulars who missed the last 2 team games.
"""
import json, os, re, sys, unicodedata
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.environ.get("CBB_DATA") or ROOT / "data")
LAST_N = 5
MIN_GAMES = 3
POS_ORDER = {"G": 0, "F": 1, "C": 2}


def norm(s):
    s = unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z ]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b", "", s)).strip()


def height_in(h):
    m = re.match(r"(\d+)'\s*(\d+)", h or "")
    return int(m.group(1)) * 12 + int(m.group(2)) if m else None


def team_games(cache, espn_id):
    """[(start, {aid: (min, pts, reb, ast, started)})] for completed games of one team, newest first."""
    out = []
    for gid, g in cache.items():
        if espn_id not in (g.get("teams") or {}):
            continue
        rows = {}
        for r in g.get("rows") or []:
            if str(r[0]) != espn_id:
                continue
            rows[str(r[1])] = (r[2] or 0, r[3] or 0, r[4] or 0, r[5] or 0, (r[11] if len(r) > 11 else None))
        if rows:
            out.append((g.get("start") or "", gid, rows))
    out.sort(reverse=True)
    return out


def build_team(team, roster, cache, before=None):
    espn_id = str(team["espnId"])
    ros = {r[0]: r for r in (roster or [])}
    ros_names = {norm(r[1]): r for r in (roster or [])}
    games = team_games(cache, espn_id)
    if before:   # backtests: only games played before this start time
        games = [g for g in games if g[0] < before]
    last = games[:LAST_N]
    model = team.get("rot") or []

    def meta(aid, name):
        r = ros.get(aid) or ros_names.get(norm(name))
        return r

    stats = {}
    for _, _, rows in last:
        for aid, (mi, pts, reb, ast, st) in rows.items():
            s = stats.setdefault(aid, {"g": 0, "gs": 0, "min": 0.0, "pts": 0.0, "reb": 0.0, "ast": 0.0, "has_flag": False})
            s["g"] += 1; s["min"] += mi; s["pts"] += pts; s["reb"] += reb; s["ast"] += ast
            if st is not None:
                s["has_flag"] = True
                s["gs"] += 1 if st else 0
    names = {m["id"]: m["n"] for m in model}

    def player(aid):
        r = ros.get(aid)
        m = next((x for x in model if str(x["id"]) == aid), None)
        s = stats.get(aid)
        d = {"id": aid, "n": (r[1] if r else (m or {}).get("n") or names.get(aid) or aid),
             "pos": (r[2] if r and r[2] else (m or {}).get("pos") or ""), "ht": (r[4] if r and r[4] else (m or {}).get("ht") or ""),
             "yr": (r[5] if r and r[5] else (m or {}).get("yr_short") or ""), "j": (r[3] if r else (m or {}).get("jersey") or "")}
        if s:
            g = max(1, s["g"])
            d.update({"gp": s["g"], "gs": s["gs"] if s["has_flag"] else None, "mpg": round(s["min"] / g, 1), "ppg": round(s["pts"] / g, 1),
                      "rpg": round(s["reb"] / g, 1), "apg": round(s["ast"] / g, 1)})
        if ros:
            d["on_roster"] = bool(r)
        if m:
            d["proj"] = {"min": m.get("proj_min"), "pts": m.get("proj_pts"), "reb": m.get("proj_reb"), "ast": m.get("proj_ast")}
        return d

    on_roster = [a for a in stats if a in ros] if ros else list(stats)
    flags = {}
    if len(last) >= MIN_GAMES:
        ranked = sorted(on_roster, key=lambda a: (-stats[a]["gs"], -stats[a]["min"] / max(1, stats[a]["g"]), a))
        starters = ranked[:5]
        rotation = [a for a in sorted(on_roster, key=lambda a: -stats[a]["min"] / max(1, stats[a]["g"])) if a not in starters][:5]
        basis = f"starts and minutes in the last {len(last)} games"
        # regulars (>= 15 min a game over the earlier games) who did not play in either of the last 2 games
        earlier = games[2:2 + LAST_N + 3]
        if len(games) >= 4:
            recent_ids = set()
            for _, _, rows in games[:2]:
                recent_ids.update(rows)
            mins = {}
            for _, _, rows in earlier:
                for aid, (mi, *_r) in rows.items():
                    mins.setdefault(aid, []).append(mi)
            flags["missed_recent"] = [names.get(a) or (ros.get(a) or [None, a])[1] for a, v in mins.items()
                                      if a in ros and a not in recent_ids and len(v) >= 2 and sum(v) / len(v) >= 15][:4]
    else:
        pool = [m for m in model if (not ros) or meta(str(m["id"]), m["n"])]
        starters = [str(m["id"]) for m in pool[:5]]
        rotation = [str(m["id"]) for m in pool[5:10]]
        basis = "preseason projection (fewer than 3 games on file)"
    left = [m["n"] for m in model[:9] if ros and not meta(str(m["id"]), m["n"])]
    if left:
        flags["not_on_roster"] = left[:6]
    # Availability (display-only): current-roster players with real minutes (>= 8 a game) who have no box-score row in
    # the team's last 2 games. Box scores list only players who played, so this is "not in the last 2 box scores",
    # not a confirmed injury. Needs >= 4 team games on file.
    if ros and len(games) >= 4:
        seen = set()
        for _, _, rows in games[:2]:
            seen.update(rows)
        mins_all = {}
        for _, _, rows in games[2:2 + LAST_N + 3]:
            for aid, (mi, *_r) in rows.items():
                mins_all.setdefault(aid, []).append(mi)
        av = []
        for aid, v in mins_all.items():
            if aid in ros and aid not in seen and len(v) >= 2 and sum(v) / len(v) >= 8:
                av.append({"id": aid, "n": ros[aid][1], "mpg": round(sum(v) / len(v), 1),
                           "tag": "Missed last 2" if sum(v) / len(v) >= 15 else "Not in last 2 box scores"})
        av.sort(key=lambda x: -x["mpg"])
        flags["availability"] = av[:6]
    sp = [player(a) for a in starters]
    sp.sort(key=lambda p: (POS_ORDER.get((p["pos"] or "G")[:1], 1), height_in(p["ht"]) or 0))
    return {"basis": basis, "games": len(last), "roster_n": len(ros), "starters": sp, "rotation": [player(a) for a in rotation], "flags": flags}


def main():
    D = json.loads((DATA / "cbb.json").read_text())
    cache = json.loads((DATA / "game_logs.json").read_text()) if (DATA / "game_logs.json").exists() else {}
    try:
        R = json.loads((DATA / "roster_live.json").read_text())
    except Exception:
        R = {"asof": None, "teams": {}}
    out = {}
    for t in D["teams"]:
        if not t.get("espnId"):
            continue
        try:
            out[str(t["espnId"])] = build_team(t, (R.get("teams") or {}).get(str(t["espnId"])), cache)
        except Exception as ex:   # one team never blocks the file
            print("lineups: skipped", t.get("team"), ex)
    (DATA / "lineups.json").write_text(json.dumps({"asof": datetime.now(timezone.utc).isoformat(timespec="minutes"), "roster_asof": R.get("asof"), "teams": out}, separators=(",", ":")))
    live = sum(1 for v in out.values() if v["games"] >= MIN_GAMES)
    print(f"lineups: {len(out)} teams, {live} from recent games, {len(out) - live} preseason fallback")
    return 0


if __name__ == "__main__":
    sys.exit(main())
