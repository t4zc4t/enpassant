import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import games  # noqa: E402

PGN = """[Event "Round 8: A - B"]
[Date "2026.10.01"]
[White "Svane, Frederik"]
[Black "Begmuratov, Khumoyun"]
[Result "1-0"]
[WhiteElo "2657"]
[BlackElo "2522"]
[WhiteFideId "12923044"]
[BlackFideId "14210207"]
[ECO "B51"]
[Opening "Sicilian Defense: Moscow Variation"]
[GameURL "https://lichess.org/broadcast/x/round-8/urVYvzTV/3VVmvdRD"]

1. e4 { [%clk 1:30:00] } 1... c5 (1... e5 2. Nf3) 2. Nf3 $1 2... d6 3. Bb5+ 1-0

[Event "Round 8: C - D"]
[White "C"]
[Black "D"]
[Result "*"]

1. d4 *
"""


class GamesTest(unittest.TestCase):
    def test_parse_keeps_headers_and_counts_moves(self):
        found = [games.parse(t, "urVYvzTV", "tour", "2026-11-28") for t in games.split_games(PGN)]
        self.assertEqual(len(found), 2)
        g, unfinished = found
        self.assertIsNone(unfinished)
        self.assertEqual(g["g"], "3VVmvdRD")
        self.assertEqual((g["wi"], g["be"], g["res"], g["p"]), (12923044, 2522, "1-0", 5))
        self.assertEqual(g["d"], "2026-11-28")   # board date far off, the round's day wins

    def test_followed(self):
        self.assertTrue(games.followed({"name": "Big Open", "tier": 4}))
        self.assertTrue(games.followed({"name": "63rd Indian National Championship", "tier": 3}))
        self.assertFalse(games.followed({"name": "TCEC Season 30", "tier": 5}))
        self.assertFalse(games.followed({"name": "Small Open", "tier": 3}))


if __name__ == "__main__":
    unittest.main()
