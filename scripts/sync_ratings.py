#!/usr/bin/env python3
"""Attach the current barttorvik.com team ratings to data/cbb.json as display-only fields.

Why: the hub's team ratings (adjO, adjD, adjT, ranks, barthag, projected W/L) are still the Oct 2026 preseason table,
while ratings_as_of (copied from Bet Lab's cbb_lines.json) moves forward every day. This step pulls the same free public
barttorvik.com season table the ratings job uses and stores the current values under team["cur"], with the same rounding
the hub stores. Ratings: barttorvik.com.

Display-only on purpose: adjO / adjD / adjT / torvikRk feed the slate model for games Bet Lab has not priced, the
featured-game filter (Torvik top 100), props and the Upset Radar. Overwriting them with in-season values changed 51 of 65
slate spreads and swapped 13 featured games in a local dry run, so those fields are left exactly as they are.
Fail-soft: a bad download, an HTML bot check, fewer than MIN_TEAMS matched teams, or out-of-range values leaves
data/cbb.json untouched. 0 Odds API credits.
"""
import csv, io, json, os, sys, urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.environ.get("CBB_DATA") or ROOT / "data")
CBB = DATA / "cbb.json"
IDS = DATA / "torvik_team_ids.json"
URL = os.environ.get("TORVIK_URL") or "https://barttorvik.com/2027_team_results.csv"
LINES_URL = "https://betlab.sportslabshq.com/data/cbb_lines.json"
MIN_TEAMS = 350


def fetch_csv(url=URL):
    body = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read().decode("utf-8", "replace")
    if body.lstrip()[:1] == "<":
        raise RuntimeError("ratings table came back as HTML, not CSV")
    return list(csv.DictReader(io.StringIO(body)))


def ratings_from_row(r):
    o, d = float(r["adjoe"]), float(r["adjde"])
    out = {"rk": int(float(r["rank"])), "adjO": round(o, 1), "adjO_rk": int(float(r["oe Rank"])),
           "adjD": round(d, 1), "adjD_rk": int(float(r["de Rank"])), "adjT": round(float(r["adjt"]), 1),
           "adjEM": round(o - d, 1), "barthag": round(float(r["barthag"]), 3)}
    if not (70 <= out["adjO"] <= 150 and 70 <= out["adjD"] <= 150 and 50 <= out["adjT"] <= 90):
        raise ValueError("rating out of range")
    return out


def apply(D, rows, ids):
    by_espn = {}
    for r in rows:
        e = ids.get(r.get("team"))
        if not e:
            continue
        try:
            by_espn[str(e)] = ratings_from_row(r)
        except (KeyError, ValueError, TypeError):
            continue
    matched = [t for t in D["teams"] if str(t.get("espnId")) in by_espn]
    if len(matched) < MIN_TEAMS:
        return False, f"only {len(matched)} teams matched", 0, 0
    differ = 0
    for t in matched:
        new = by_espn[str(t["espnId"])]
        t["cur"] = new
        if t.get("adjO") != new["adjO"] or t.get("adjD") != new["adjD"]:
            differ += 1
    return True, "ok", len(matched), differ


def lines_as_of():
    try:
        return json.load(urllib.request.urlopen(urllib.request.Request(LINES_URL, headers={"User-Agent": "Mozilla/5.0"}), timeout=20)).get("ratings_as_of")
    except Exception:
        return None


def main():
    D = json.loads(CBB.read_text())
    ids = json.loads(IDS.read_text())
    try:
        rows = fetch_csv()
    except Exception as ex:
        print("ratings sync: refused (" + str(ex) + "); keeping current file"); return 0
    ok, why, n, differ = apply(D, rows, ids)
    if not ok:
        print("ratings sync: refused (" + why + "); keeping current file"); return 0
    D["ratings_current_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    las = lines_as_of()
    if las:
        D["ratings_lines_as_of"] = las
    CBB.write_text(json.dumps(D, separators=(",", ":")))
    print(f"ratings sync: {n} teams with current ratings, {differ} differ from the stored preseason table, lines as-of {las}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
