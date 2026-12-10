import json, os, sys, unittest
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import build_lineups as BL
import fetch_rosters as FR


def game(start, team, rows, opp="999"):
    return {"start": start, "teams": {team: "home", opp: "away"},
            "rows": [[team, aid, mi, pts, 3.0, 2.0, 0, 3, 8, 2, 4, st] for aid, mi, pts, st in rows]}


def team(rot=None):
    return {"espnId": "1", "team": "Test", "rot": rot or []}


ROSTER = [["a", "Ann A", "G", "1", "5' 10\"", "SR"], ["b", "Bo B", "G", "2", "6' 2\"", "JR"], ["c", "Cy C", "F", "3", "6' 7\"", "SR"],
          ["d", "Di D", "F", "4", "6' 8\"", "FR"], ["e", "Ed E", "C", "5", "6' 11\"", "SO"], ["f", "Flo F", "G", "6", "6' 0\"", "FR"]]


class Lineups(unittest.TestCase):
    def cache(self, n=5, starters=("a", "b", "c", "d", "e")):
        c = {}
        for i in range(n):
            rows = [(p, 30 if p in starters else 8, 10, 1 if p in starters else 0) for p in "abcdef"]
            c[str(i)] = game(f"2026-12-0{i + 1}T20:00Z", "1", rows)
        return c

    def test_starters_follow_starts_and_current_roster(self):
        out = BL.build_team(team(), ROSTER, self.cache())
        self.assertEqual({p["id"] for p in out["starters"]}, set("abcde"))
        self.assertEqual([p["pos"] for p in out["starters"]], ["G", "G", "F", "F", "C"])   # guards, forwards, centers
        self.assertEqual(out["starters"][0]["gs"], 5)
        self.assertEqual(len(out["rotation"]), 1)

    def test_player_not_on_roster_is_excluded(self):
        roster = [r for r in ROSTER if r[0] != "c"]
        out = BL.build_team(team([{"id": "c", "n": "Cy C", "proj_min": 26.5}]), roster, self.cache())
        self.assertNotIn("c", {p["id"] for p in out["starters"]})
        self.assertIn("Cy C", out["flags"]["not_on_roster"])

    def test_before_filter_ignores_later_games(self):
        out = BL.build_team(team(), ROSTER, self.cache(), before="2026-12-04T00:00Z")
        self.assertEqual(out["games"], 3)

    def test_fewer_than_three_games_falls_back_to_preseason(self):
        rot = [{"id": x, "n": x.upper(), "pos": "G", "proj_min": 26.5} for x in "abcdefg"]
        out = BL.build_team(team(rot), ROSTER, self.cache(n=2))
        self.assertIn("preseason", out["basis"])
        self.assertNotIn("g", {p["id"] for p in out["starters"]})   # not on the roster

    def test_old_cache_rows_without_starter_flag_still_work(self):
        c = self.cache()
        for g in c.values():
            g["rows"] = [r[:11] for r in g["rows"]]
        out = BL.build_team(team(), ROSTER, c)
        self.assertEqual(len(out["starters"]), 5)
        self.assertIsNone(out["starters"][0]["gs"])

    def test_missed_recent_flag(self):
        c = self.cache(n=6)
        for k in ("4", "5"):   # newest two games without player f, who played 20 minutes before
            c[k]["rows"] = [r for r in c[k]["rows"] if r[1] != "f"]
        for k in ("0", "1", "2", "3"):
            c[k]["rows"] = [[*r[:2], 20 if r[1] == "f" else r[2], *r[3:]] for r in c[k]["rows"]]
        out = BL.build_team(team(), ROSTER, c)
        self.assertIn("Flo F", out["flags"].get("missed_recent", []))


class Rosters(unittest.TestCase):
    def test_parse_flat_and_grouped(self):
        a = {"id": 7, "displayName": "X Y", "position": {"abbreviation": "F"}, "jersey": "3", "displayHeight": "6' 8\"", "experience": {"displayValue": "SR"}}
        self.assertEqual(FR.parse_roster({"athletes": [a]})[0][:3], ["7", "X Y", "F"])
        self.assertEqual(FR.parse_roster({"athletes": [{"items": [a, a]}]})[1][0], "7")
        self.assertEqual(FR.parse_roster({}), [])

    def test_accept_refuses_thin_or_collapsed_results(self):
        thin = {str(i): [[1]] * 8 for i in range(50)}
        self.assertFalse(FR.accept(thin, None)[0])
        full = {str(i): [[1]] * 8 for i in range(360)}
        self.assertTrue(FR.accept(full, None)[0])
        collapsed = {str(i): [[1]] * 8 for i in range(310)}
        self.assertFalse(FR.accept(collapsed, {"teams": full})[0])


if __name__ == "__main__":
    unittest.main()
