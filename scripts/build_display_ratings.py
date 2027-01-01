#!/usr/bin/env python3
"""Export a small display-only copy of existing team ratings for Bet Lab's full slate."""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def build(data):
    teams = {}
    for t in data.get("teams") or []:
        if t.get("espnId") is None or t.get("espnId") == "":
            continue
        teams[str(t["espnId"])] = {
            k: t.get(k) for k in
            ("id", "team", "ab", "conf", "ap", "logo", "torvikRk", "adjEM", "cur")
        }
    return {"built": data.get("built"), "ratings_current_utc": data.get("ratings_current_utc"), "teams": teams}

def main():
    data = json.loads((ROOT / "data/cbb.json").read_text())
    out = build(data)
    if len(out["teams"]) < 300:
        raise SystemExit("display ratings: incomplete team data; previous file kept")
    dest = ROOT / "data/display_ratings.json"
    tmp = dest.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(out, separators=(",", ":")))
    os.replace(tmp, dest)
    print("display ratings:", len(out["teams"]), "teams")

if __name__ == "__main__":
    main()
