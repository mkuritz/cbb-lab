#!/usr/bin/env python3
"""Rebuild CBB Hub Prop Hurdles from real completed-game box scores.

Runs after scripts/fetch_game_logs.py (which refreshes data/game_logs.json from free ESPN box scores, 0 Odds API credits).
For every rotation player it counts, from that player's actual 2026-27 games:
  * last-10 hits and season hits for each milestone hurdle (10+/15+ PTS, 6+ REB, 4+ AST, 22+ PRA, 2+ 3PM)
  * the hit rate = season hits / games played (the "Hit Prob" shown)
A player is listed under a category when he has cleared that hurdle in at least MIN_RATE of his games (min MIN_GAMES played).
Each category keeps its own top PER_CAT entries, so every category stays populated when the logs support it.
Players are de-duplicated by ESPN athlete id: a player listed on two rosters is kept once, on the team he last played for.
Players with no completed games in the logs (not played / out) are not listed.
Fail-soft: if the logs cache is missing or thin, the existing prop_hurdles are left untouched.
"""
import json, math, os, sys, collections
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CBB = Path(os.environ.get("CBB_JSON") or ROOT / "data/cbb.json")
CACHE = Path(os.environ.get("CBB_GAME_LOGS") or ROOT / "data/game_logs.json")

MIN_GAMES = 5
MIN_RATE = 0.70
PER_CAT = 40
MIN_MIN = 22.0

# cat, label, threshold, projection key, projection floor (same floors the old projection-based builder used)
HURDLES = [
    ("PTS", "15+ Points", 15, "proj_pts", 17.2),
    ("PTS", "10+ Points", 10, "proj_pts", 12.8),
    ("REB", "6+ Rebounds", 6, "proj_reb", 7.2),
    ("AST", "4+ Assists", 4, "proj_ast", 4.5),
    ("3PM", "2+ Three-Pointers", 2, "proj_tpm", 2.1),
    ("PRA", "22+ Pts+Reb+Ast", 22, "proj_pra", 24.5),
]


def prob_to_am(p):
    if p is None or p <= 0.01 or p >= 0.99:
        return None
    if p >= 0.5:
        return int(round(-100.0 * p / (1.0 - p)))
    return int(round(100.0 * (1.0 - p) / p))


def stat(row, cat, thr_label):
    pts, reb, ast, tpm = (row[3] or 0.0), (row[4] or 0.0), (row[5] or 0.0), (row[6] or 0.0)
    if cat == "PTS":
        return pts
    if cat == "REB":
        return reb
    if cat == "AST":
        return ast
    if cat == "3PM":
        return tpm
    return pts + reb + ast


def player_games(cache, espn_to_hub):
    """athlete id -> list of (start, gid, hub team id, row), one row per game, oldest first."""
    out = collections.defaultdict(dict)
    for gid, g in cache.items():
        for row in g.get("rows") or []:
            if len(row) < 7:
                continue
            tid, aid = str(row[0]), str(row[1])
            out[aid][str(gid)] = (g.get("start") or "", str(gid), espn_to_hub.get(tid), row)
    return {aid: sorted(v.values(), key=lambda x: (x[0], x[1])) for aid, v in out.items()}


def build(D, cache):
    espn_to_hub = {str(t["espnId"]): t["id"] for t in D["teams"] if t.get("espnId")}
    games = player_games(cache, espn_to_hub)

    # candidates: rotation players (fall back to D["players"]); dedupe by athlete id
    cands = collections.defaultdict(list)
    for t in D["teams"]:
        for p in t.get("rot") or []:
            cands[str(p.get("id"))].append((t, p))
    if not cands:
        tbi = {t["id"]: t for t in D["teams"]}
        for p in D.get("players") or []:
            t = tbi.get(p.get("tid"))
            if t:
                cands[str(p.get("id"))].append((t, p))

    by_cat = collections.defaultdict(list)
    stats = collections.Counter()
    for aid, lst in cands.items():
        gs = games.get(aid) or []
        if len(lst) > 1:
            stats["dup_ids"] += 1
        if not gs:
            stats["no_logs"] += 1
            continue
        # current team = team of his most recent game for a mapped Division I team
        last_team = next((g[2] for g in reversed(gs) if g[2] is not None), None)
        pick = next(((t, p) for t, p in lst if t["id"] == last_team), None)
        if pick is None:
            # he last played for a different team (stale roster listing) or only for unmapped teams: do not list him
            stats["stale_team_listing"] += 1
            continue
        # only count games he played for his current team
        gs = [g for g in gs if g[2] == last_team]
        t, p = pick
        if (p.get("proj_min") or 0) < MIN_MIN:
            continue
        n = len(gs)
        if n < MIN_GAMES:
            stats["few_games"] += 1
            continue
        last = gs[-10:]
        for cat, lbl, thr, pkey, floor in HURDLES:
            if cat == "PTS" and lbl.startswith("10+") and (p.get("proj_pts") or 0) >= 17.2:
                continue   # high scorers are judged on 15+, as before
            if (p.get(pkey) or 0) < floor:
                continue
            hits_season = sum(1 for g in gs if stat(g[3], cat, lbl) >= thr)
            hits_l10 = sum(1 for g in last if stat(g[3], cat, lbl) >= thr)
            rate = hits_season / n
            if rate < MIN_RATE:
                continue
            proj_v = p.get(pkey) or 0.0
            if cat == "PRA" and not proj_v:
                proj_v = (p.get("proj_pts") or 0) + (p.get("proj_reb") or 0) + (p.get("proj_ast") or 0)
            p_hit = round(rate, 3)
            by_cat[cat].append({
                "id": p.get("id"),
                "n": p.get("n"),
                "hs": p.get("hs"),
                "tid": t["id"],
                "team": t.get("team"),
                "ab": t.get("ab"),
                "conf": t.get("conf"),
                "ap": t.get("ap"),
                "pos": p.get("pos"),
                "slot": p.get("slot") or p.get("pos"),
                "yr_short": p.get("yr_short") or "JR",
                "origin": p.get("origin") or "Returning",
                "prev_team": p.get("prev_team"),
                "is_star": p.get("is_star"),
                "nba_tier": p.get("nba_tier"),
                "proj_min": p.get("proj_min"),
                "min_share": round(100.0 * (p.get("proj_min") or 0) / 40.0, 1),
                "usg": p.get("usg") or 20.0,
                "proj_pts": p.get("proj_pts") or 0.0,
                "proj_reb": p.get("proj_reb") or 0.0,
                "proj_ast": p.get("proj_ast") or 0.0,
                "proj_pra": p.get("proj_pra") or 0.0,
                "cat": cat,
                "hurdle": lbl,
                "line": thr - 0.5,
                "proj": round(proj_v, 1),
                "p_hit": p_hit,
                "fair_odds": prob_to_am(p_hit),
                "l10_est": f"{hits_l10}/{len(last)}",
                "szn_est": f"{hits_season}/{n}",
                "l10_hits": hits_l10,
                "l10_n": len(last),
                "szn_hits": hits_season,
                "szn_n": n,
                "logs_src": "espn_box",
            })

    out = []
    for cat in ("PTS", "REB", "AST", "PRA", "3PM"):
        rows = by_cat.get(cat, [])
        rows.sort(key=lambda x: (-x["p_hit"], -(x["l10_hits"] / max(1, x["l10_n"])), -x["szn_n"], -(x["usg"] or 0)))
        out.extend(rows[:PER_CAT])
    return out, stats


def main():
    if not CACHE.exists():
        print("prop hurdles: no game logs cache; keeping existing prop_hurdles")
        return 0
    cache = json.loads(CACHE.read_text())
    if len(cache) < 200:
        print(f"prop hurdles: only {len(cache)} cached games; keeping existing prop_hurdles")
        return 0
    D = json.loads(CBB.read_text())
    rows, stats = build(D, cache)
    if not rows:
        print("prop hurdles: no rows built from logs; keeping existing prop_hurdles")
        return 0
    D["prop_hurdles"] = rows
    D["prop_hurdles_src"] = "Completed-game box scores (ESPN)"
    CBB.write_text(json.dumps(D, separators=(",", ":")))
    cnt = collections.Counter(r["cat"] for r in rows)
    print(f"prop hurdles from game logs: {len(rows)} rows, {len({r['id'] for r in rows})} players, by category {dict(cnt)}; {dict(stats)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
