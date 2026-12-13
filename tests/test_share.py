import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

try:
    import share  # noqa: E402
except ImportError:  # Pillow isn't installed everywhere the tests run
    share = None


@unittest.skipIf(share is None, "needs Pillow")
class ShareTest(unittest.TestCase):
    def test_draws_a_full_size_card(self):
        img = share.draw()
        self.assertEqual(img.size, (1200, 630))

    def test_has_the_four_numbers(self):
        tiles, last = share.stats()
        self.assertGreaterEqual(len(tiles), 3)
        self.assertRegex(last, r"^\d{4}-\d\d-\d\d$")


if __name__ == "__main__":
    unittest.main()
