import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "import-roadworks-rss.py"
spec = importlib.util.spec_from_file_location("roadworks_importer", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RoadworksRssTests(unittest.TestCase):
    def setUp(self):
        self.source = {
            "id": "test-feed",
            "name": "Test authority",
            "nation": "Wales",
            "coverage": "Trunk roads only",
            "url": "https://example.gov.uk/feed.xml",
            "attribution": "Test authority",
        }

    def test_configured_sources_exclude_northern_ireland(self):
        self.assertEqual([source["nation"] for source in module.SOURCES], ["Wales"])
        self.assertTrue(all("Northern Ireland" not in source["name"] for source in module.SOURCES))

    def test_rss_item_is_converted_to_plain_text(self):
        payload = b"""<?xml version="1.0"?>
        <rss version="2.0"><channel><item>
          <title> M4 works &amp; lane closure </title>
          <description><![CDATA[<p>Near <b>Junction 32</b></p>]]></description>
          <link>https://example.gov.uk/item/1</link>
          <guid>item-1</guid><pubDate>Mon, 01 Jan 2027 09:00:00 GMT</pubDate>
        </item></channel></rss>"""
        records = module.parse_feed(payload, self.source)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["title"], "M4 works & lane closure")
        self.assertEqual(records[0]["description"], "Near Junction 32")
        self.assertEqual(records[0]["link"], "https://example.gov.uk/item/1")
        self.assertIsNone(records[0]["coordinates"])
        self.assertNotIn("<", records[0]["description"])

    def test_atom_entry_is_supported(self):
        payload = b"""<feed xmlns="http://www.w3.org/2005/Atom">
          <entry><title>Roadworks update</title>
          <summary>Temporary restrictions</summary>
          <link href="https://example.gov.uk/atom/1"/>
          <id>atom-1</id><updated>2027-01-01T09:00:00Z</updated></entry>
        </feed>"""
        records = module.parse_feed(payload, self.source)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["link"], "https://example.gov.uk/atom/1")
        self.assertEqual(records[0]["description"], "Temporary restrictions")

    def test_invalid_xml_fails_closed(self):
        with self.assertRaises(Exception):
            module.parse_feed(b"<rss><channel>", self.source)

    def test_missing_item_text_is_ignored(self):
        payload = b"<rss><channel><item><guid>empty</guid></item></channel></rss>"
        self.assertEqual(module.parse_feed(payload, self.source), [])

    def test_overall_status_distinguishes_all_health_states(self):
        self.assertEqual(module.classify_overall_status([
            {"status": "available"}, {"status": "available"}
        ]), "available")
        self.assertEqual(module.classify_overall_status([
            {"status": "available"}, {"status": "unavailable"}
        ]), "partial")
        self.assertEqual(module.classify_overall_status([
            {"status": "unavailable"}, {"status": "unavailable"}
        ]), "unavailable")


if __name__ == "__main__":
    unittest.main()
