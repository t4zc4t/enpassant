import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import pages  # noqa: E402


class PagesTest(unittest.TestCase):
    def setUp(self):
        self.files = [n for n in pages.write() if n.endswith(".html")]

    def test_every_nav_link_has_a_page(self):
        for slug, _ in pages.NAV + pages.MORE:
            self.assertIn(f"{slug}.html", self.files)

    def test_internal_links_resolve(self):
        for name in self.files:
            text = (pages.SITE / name).read_text(encoding="utf-8")
            for href in re.findall(r'href="(/[^"]*)"', text):
                path = href.split("?")[0].strip("/")
                if not path or path.startswith("assets/"):
                    continue
                self.assertTrue((pages.SITE / f"{path}.html").exists(), f"{name} links to {href}")

    def test_each_page_has_its_own_title(self):
        titles = [re.search(r"<title>(.*?)</title>", (pages.SITE / n).read_text(encoding="utf-8")).group(1)
                  for n in self.files]
        self.assertEqual(len(titles), len(set(titles)))

    def test_sitemap_lists_real_pages(self):
        text = (pages.SITE / "sitemap.xml").read_text(encoding="utf-8")
        for loc in re.findall(r"<loc>(.*?)</loc>", text):
            path = loc.removeprefix(pages.BASE).strip("/") or "index"
            self.assertTrue((pages.SITE / f"{path}.html").exists(), loc)
            self.assertNotIn("noindex", (pages.SITE / f"{path}.html").read_text(encoding="utf-8"))

    def test_only_our_own_scripts_and_styles(self):
        # the security policy blocks anything else
        for name in self.files:
            text = (pages.SITE / name).read_text(encoding="utf-8")
            for src in re.findall(r'<script[^>]*src="([^"]*)"', text) + re.findall(r'<link rel="stylesheet" href="([^"]*)"', text):
                self.assertTrue(src.startswith("/assets/"), f"{name} loads {src}")
                self.assertTrue((pages.SITE / src.strip("/")).exists(), f"{name} loads {src}")
            for tag in re.findall(r"<script(?![^>]*src=)[^>]*>", text):
                self.assertIn("application/ld+json", tag, name)
            self.assertIn("/assets/guard.js", text, name)

    def test_no_inline_styles(self):
        # the security policy blocks them
        for name in self.files:
            self.assertNotIn("style=", (pages.SITE / name).read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
