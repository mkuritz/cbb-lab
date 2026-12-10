#!/usr/bin/env python3
"""Current Division I rosters, free public team-roster feed (no key, 0 paid API calls).

Writes data/roster_live.json: {"asof": ISO, "teams": {espnId: [[id, name, pos, jersey, height, class], ...]}}.
Why: the hub's projected rosters and starters come from the preseason build (private cache on the box runner) and were
never reconciled with who is actually on each team now. This file is the reconciliation source (build_lineups.py, game.html,
team.html). It does not change data/cbb.json or any model value.
Fail-soft: a bad fetch leaves the previous file untouched (needs >= MIN_TEAMS teams with >= 5 players; a single team that
fails keeps its previous roster).
"""
import json, os, sys, urllib.request, concurrent.futures as cf
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CBB = Path(os.environ.get("CBB_JSON") or ROOT / "data/cbb.json")
OUT = Path(os.environ.get("ROSTER_OUT") or ROOT / "data/roster_live.json")
SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
MIN_TEAMS = 300
MIN_PLAYERS = 5


def get(url):
    for _ in range(3):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=25))
        except Exception:
            pass
    return None


def parse_roster(payload):
    """Flatten the feed's athlete list (flat or grouped) into compact rows."""
    rows = []
    for a in (payload or {}).get("athletes") or []:
        items = a.get("items") if isinstance(a, dict) and isinstance(a.get("items"), list) else [a]
        for x in items:
            if not isinstance(x, dict) or x.get("id") is None:
                continue
            rows.append([
                str(x["id"]),
                x.get("displayName") or x.get("fullName") or "",
                ((x.get("position") or {}).get("abbreviation")) or "",
                str(x.get("jersey") or ""),
                x.get("displayHeight") or "",
                ((x.get("experience") or {}).get("displayValue")) or "",
            ])
    return rows


def accept(new_teams, previous):
    good = sum(1 for v in new_teams.values() if len(v) >= MIN_PLAYERS)
    if good < MIN_TEAMS:
        return False, f"only {good} teams with >= {MIN_PLAYERS} players"
    if previous:
        prev_good = sum(1 for v in (previous.get("teams") or {}).values() if len(v) >= MIN_PLAYERS)
        if prev_good and good < int(prev_good * 0.9):
            return False, "coverage collapsed"
    return True, "ok"


def main():
    D = json.loads(CBB.read_text())
    ids = sorted({str(t["espnId"]) for t in D["teams"] if t.get("espnId")})
    previous = json.loads(OUT.read_text()) if OUT.exists() else None

    def one(eid):
        rows = parse_roster(get(f"{SITE}/teams/{eid}/roster"))
        return eid, rows
    teams = {}
    with cf.ThreadPoolExecutor(10) as ex:
        for eid, rows in ex.map(one, ids):
            if rows:
                teams[eid] = rows
            elif previous and (previous.get("teams") or {}).get(eid):
                teams[eid] = previous["teams"][eid]   # one failed team keeps its last roster
    ok, why = accept(teams, previous)
    if not ok:
        print("rosters: refused (" + why + "); keeping the previous file"); return 0
    OUT.write_text(json.dumps({"asof": datetime.now(timezone.utc).isoformat(timespec="minutes"), "teams": teams}, separators=(",", ":")))
    print(f"rosters: {len(teams)} teams, {sum(len(v) for v in teams.values())} players")
    return 0


if __name__ == "__main__":
    sys.exit(main())
