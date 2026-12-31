"""Unit tests for flag-gated current-ratings preview in refresh_slate.py."""
import sys, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import refresh_slate as RS


class TestCurrentRatingsPreview(unittest.TestCase):
    def test_default_flag_is_off(self):
        self.assertFalse(RS.USE_CURRENT_RATINGS)

    def test_price_from_ratings_home_and_neutral(self):
        R = {
            "model_version": "v2_preview",
            "league": {"mu": 105.0, "mu_p": 72.0, "hc": 4.15},
            "constants": {"W_SPREAD": 0.25, "TOTAL_BIAS": -0.88, "SD_MARGIN": 12.12, "SD_MARGIN_BLEND": 11.34},
            "teams": {
                "100": {"o": 12.0, "d": -8.0, "p": 1.0, "vhca": 1.2},
                "200": {"o": 6.0, "d": -2.0, "p": -1.0, "vhca": -0.5},
            },
        }
        p_home = RS.price_from_ratings(R, 100, 200, neutral=False)
        p_neu = RS.price_from_ratings(R, 100, 200, neutral=True)
        self.assertLess(p_home["spread_home"], p_neu["spread_home"])
        self.assertEqual(p_home["src"], "in-season ratings (v2_preview)")

        p_mkt = RS.price_from_ratings(R, 100, 200, neutral=False, posted_spread_home=-10.0)
        self.assertEqual(p_mkt["src"], "in-season+market (v2_preview)")
        # Blended spread should lie between raw spread and market spread (-10.0)
        lo, hi = sorted([p_home["raw_spread_home"], -10.0])
        self.assertGreaterEqual(p_mkt["spread_home"], lo - 0.1)
        self.assertLessEqual(p_mkt["spread_home"], hi + 0.1)


if __name__ == "__main__":
    unittest.main()
