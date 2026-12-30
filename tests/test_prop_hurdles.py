"""Prop Hurdles built from real game logs (scripts/build_prop_hurdles.py)."""
import json, sys, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import build_prop_hurdles as B


def team(tid, name, players):
    return {"id": tid, "team": name, "ab": name[:3].upper(), "conf": "X", "espnId": str(1000 + tid), "rot": players}


def player(pid, name, **kw):
    p = {"id": pid, "n": name, "proj_min": 30.0, "proj_pts": 16.0, "proj_reb": 8.0, "proj_ast": 5.0, "proj_tpm": 2.5, "proj_pra": 29.0, "usg": 25.0}
    p.update(kw)
    return p


def game(gid, day, home, away, rows):
    return {"start": f"2026-12-{day:02d}T00:00Z", "teams": {str(1000 + home): "home", str(1000 + away): "away"}, "rows": rows}


def row(tid, pid, pts, reb, ast, tpm):
    return [str(1000 + tid), str(pid), 30.0, float(pts), float(reb), float(ast), float(tpm), 0.0, 0.0, 0.0, 0.0, 1]


class T(unittest.TestCase):
    def build(self, teams, cache):
        D = {"teams": teams}
        return B.build(D, cache)

    def test_counts_come_from_actual_games(self):
        # 12 games: points 12,12,12,12,12,12,12,12,8,8, 20, 20 (oldest first) -> last 10 has 8 games >= 10
        pts = [20, 20, 8, 8, 12, 12, 12, 12, 12, 12, 12, 12]
        cache = {str(i): game(i, i + 1, 1, 2, [row(1, 7, v, 3, 1, 0)]) for i, v in enumerate(pts)}
        rows, _ = self.build([team(1, "A", [player(7, "P")]), team(2, "B", [])], cache)
        pts_rows = [r for r in rows if r["cat"] == "PTS"]
        self.assertEqual(len(pts_rows), 1)
        r = pts_rows[0]
        self.assertEqual(r["hurdle"], "10+ Points")
        self.assertEqual(r["l10_est"], "8/10")
        self.assertEqual(r["szn_est"], "10/12")
        self.assertAlmostEqual(r["p_hit"], round(10 / 12, 3))
        self.assertEqual(r["logs_src"], "espn_box")

    def test_every_supported_category_is_kept(self):
        cache = {str(i): game(i, i + 1, 1, 2, [row(1, 7, 18, 7, 5, 3)]) for i in range(8)}
        rows, _ = self.build([team(1, "A", [player(7, "P", proj_pts=19.0)]), team(2, "B", [])], cache)
        self.assertEqual({r["cat"] for r in rows}, {"PTS", "REB", "AST", "PRA", "3PM"})
        self.assertEqual([r["hurdle"] for r in rows if r["cat"] == "PTS"], ["15+ Points"])

    def test_duplicate_roster_listing_kept_once_on_current_team(self):
        cache = {str(i): game(i, i + 1, 2, 3, [row(2, 7, 18, 7, 5, 3)]) for i in range(8)}
        rows, _ = self.build([team(1, "Old", [player(7, "P")]), team(2, "New", [player(7, "P")]), team(3, "C", [])], cache)
        self.assertTrue(rows)
        self.assertEqual({r["tid"] for r in rows}, {2})
        self.assertEqual(len({(r["id"], r["cat"]) for r in rows}), len(rows))

    def test_stale_listing_and_no_logs_are_dropped(self):
        cache = {str(i): game(i, i + 1, 2, 3, [row(2, 7, 18, 7, 5, 3)]) for i in range(8)}
        rows, _ = self.build([team(1, "Old", [player(7, "P"), player(8, "Never played")]), team(2, "New", []), team(3, "C", [])], cache)
        self.assertEqual(rows, [])

    def test_below_rate_floor_not_listed(self):
        cache = {str(i): game(i, i + 1, 1, 2, [row(1, 7, 12 if i < 5 else 4, 1, 1, 0)]) for i in range(10)}
        rows, _ = self.build([team(1, "A", [player(7, "P", proj_reb=2, proj_ast=1, proj_tpm=0, proj_pra=10)]), team(2, "B", [])], cache)
        self.assertEqual(rows, [])


if __name__ == "__main__":
    unittest.main()
