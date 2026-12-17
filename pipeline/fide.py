"""FIDE's combined rating list -> site/data/rankings.json (top lists only)."""
import io
import json
import os
import sys
import urllib.request
import zipfile
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from heapq import heappush, heapreplace
from pathlib import Path
from xml.etree.ElementTree import iterparse

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data" / "rankings.json"
PEOPLE = ROOT / "site" / "data" / "players.json"
YOUNG = ROOT / "site" / "data" / "prodigies.json"
GAMES_DIR = ROOT / "site" / "data" / "games"
STRONG = 2450   # everyone at or above this in standard gets a player page
URL = "https://ratings.fide.com/download/players_list_xml.zip"
# FIDE doesn't answer GitHub's servers, so the updater goes through our Worker
RELAY = os.environ.get("FIDE_RELAY")
AGENT = "EnPassant rankings (github.com/t4zc4t/enpassant)"
TOP = 100

CONTROLS = {"standard": "rating", "rapid": "rapid_rating", "blitz": "blitz_rating"}
GAMES = {"standard": "games", "rapid": "rapid_games", "blitz": "blitz_games"}
LISTS = ["open", "women", "juniors", "girls", "india"]

# prodigies: under-X goes by birth year, the same way FIDE's youth events do
GROUPS = [8, 10, 12, 14, 16, 18, 20]
PER_GROUP = 25
PER_AGE = 3
TITLES = ["GM", "IM", "WGM", "WIM"]
YOUNGEST = 10


def fetch():
    req = urllib.request.Request(RELAY or URL, headers={"User-Agent": AGENT})
    with urllib.request.urlopen(req, timeout=300) as r:
        stamp = r.headers.get("Last-Modified")
        body = r.read()
    when = parsedate_to_datetime(stamp) if stamp else datetime.now(timezone.utc)
    return body, when


def players(zipped):
    """every rated, active player, one dict each"""
    with zipfile.ZipFile(io.BytesIO(zipped)) as z:
        name = next(n for n in z.namelist() if n.endswith(".xml"))
        with z.open(name) as f:
            for _, el in iterparse(f):
                if el.tag != "player":
                    continue
                p = {c.tag: (c.text or "").strip() for c in el}
                el.clear()
                if "i" in p.get("flag", ""):      # inactive players aren't ranked
                    continue
                if not any(p.get(k, "0") not in ("", "0") for k in CONTROLS.values()):
                    continue
                yield p


def display_name(raw):
    # "Carlsen, Magnus" -> "Magnus Carlsen", one-word names stay as they are
    last, _, first = raw.partition(", ")
    return f"{first} {last}".strip() if first else raw


def row(p, control):
    born = p.get("birthday") or ""
    return {
        "id": int(p["fideid"]),
        "name": display_name(p["name"]),
        "title": p.get("title") or p.get("w_title") or "",
        "fed": p.get("country", ""),
        "rating": int(p[CONTROLS[control]]),
        "games": int(p.get(GAMES[control]) or 0),
        "born": int(born) if born.isdigit() else None,
    }


def game_ids():
    """FIDE ids of everyone in the games we've saved, so they get a page too"""
    ids = set()
    for f in GAMES_DIR.glob("*-*.json"):
        for g in json.loads(f.read_text(encoding="utf-8"))["games"]:
            ids.update(i for i in (g.get("wi"), g.get("bi")) if i)
    return ids


def card(p):
    def rating(k):
        v = p.get(k, "")
        return int(v) if v.isdigit() and v != "0" else None
    born = p.get("birthday") or ""
    return {"id": int(p["fideid"]), "name": display_name(p["name"]),
            "title": p.get("title") or p.get("w_title") or "", "fed": p.get("country", ""),
            "born": int(born) if born.isdigit() else None,
            "standard": rating("rating"), "rapid": rating("rapid_rating"), "blitz": rating("blitz_rating")}


class Young:
    """keeps only the best of each age group, so we never hold the whole list"""

    def __init__(self, year):
        self.year = year
        self.heaps = {}
        self.cards = {}

    def keep(self, key, size, item, c):
        heap = self.heaps.setdefault(key, [])
        if len(heap) < size:
            heappush(heap, item)
        elif item > heap[0]:
            heapreplace(heap, item)
        else:
            return
        self.cards[c["id"]] = c

    def add(self, p):
        born = p.get("birthday") or ""
        if not born.isdigit():
            return
        age = self.year - int(born)
        if age > GROUPS[-1] or age < 4:      # a few birth years in the list are clearly wrong
            return
        c = card(p)
        c["girl"] = p.get("sex") == "F"
        if p.get("w_title"):
            c["wtitle"] = p["w_title"]
        lists = ["open"] + (["girls"] if c["girl"] else []) + (["india"] if c["fed"] == "IND" else [])
        for control in CONTROLS:
            rating = c[control]
            if not rating:
                continue
            for name in lists:
                self.keep(("age", control, name, age), PER_AGE, (rating, -c["id"], c["id"]), c)
                for g in GROUPS:
                    if age <= g:
                        self.keep(("under", control, name, g), PER_GROUP, (rating, -c["id"], c["id"]), c)
        titles = {p.get("title") or "", p.get("w_title") or ""}
        for t in TITLES:
            if t in titles:
                for name in ("open", "india"):
                    if name == "open" or c["fed"] == "IND":
                        self.keep(("title", t, name), YOUNGEST, (c["born"], c["standard"] or 0, -c["id"], c["id"]), c)

    def players(self):
        ids = {item[-1] for heap in self.heaps.values() for item in heap}
        rows = [self.cards[i] for i in ids]
        rows.sort(key=lambda c: (-(c["standard"] or 0), c["name"]))
        return rows


def build(people, period, wanted_ids=frozenset(), cards=None, young=None):
    junior_from = period.year - 20       # FIDE juniors: 20 or under during the list's year
    keep = {c: {l: [] for l in LISTS} for c in CONTROLS}
    for p in people:
        if cards is not None:
            c = card(p)
            if c["id"] in wanted_ids or max(c[k] or 0 for k in CONTROLS) >= 2300:
                cards[c["id"]] = c
        if young is not None:
            young.add(p)
        woman = p.get("sex") == "F"
        born = p.get("birthday") or ""
        junior = born.isdigit() and int(born) >= junior_from
        india = p.get("country") == "IND"
        for control, field in CONTROLS.items():
            if p.get(field, "0") in ("", "0"):
                continue
            r = row(p, control)
            wanted = {"open": True, "women": woman, "juniors": junior, "girls": junior and woman, "india": india}
            for name, yes in wanted.items():
                if yes:
                    keep[control][name].append(dict(r))   # own copy, each list has its own rank
    out = {}
    for control, lists in keep.items():
        out[control] = {}
        for name, rows in lists.items():
            rows.sort(key=lambda r: (-r["rating"], r["name"]))
            top = rows[:TOP]
            rank = 0
            for i, r in enumerate(top):
                # ties share a rank
                if i == 0 or r["rating"] != top[i - 1]["rating"]:
                    rank = i + 1
                r["rank"] = rank
            out[control][name] = top
    return out


def write(data, period, previous=None):
    """keeps last period's ranks so the next list can show who moved"""
    label = period.strftime("%B %Y")
    old = previous or {}
    if old.get("period") and old["period"] != label:
        before = {c: {l: {str(r["id"]): r["rank"] for r in rows} for l, rows in lists.items()}
                  for c, lists in old["lists"].items()}
        prev_period = old["period"]
    else:
        before = old.get("before", {})
        prev_period = old.get("previousPeriod")
    for control, lists in data.items():
        for name, rows in lists.items():
            ranks = before.get(control, {}).get(name, {})
            for r in rows:
                was = ranks.get(str(r["id"])) if ranks else None
                r["was"] = was if was is not None else (None if not ranks else 0)
    out = {"period": label, "previousPeriod": prev_period, "lists": data,
           "before": before, "source": "FIDE rating list"}
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if OUT.exists() and OUT.read_text(encoding="utf-8") == text:
        return False
    OUT.write_text(text, encoding="utf-8")
    return True


def main(path=None):
    if path:
        body = Path(path).read_bytes()
        period = datetime.now(timezone.utc)
    else:
        body, period = fetch()
    previous = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else None
    wanted = game_ids()
    cards = {}
    young = Young(period.year)
    data = build(players(body), period, wanted, cards, young)
    changed = write(data, period, previous)
    print("rankings changed" if changed else "rankings unchanged")
    print("players changed" if write_players(cards, data, wanted, period) else "players unchanged")
    print("prodigies changed" if write_prodigies(young, period) else "prodigies unchanged")


def write_players(cards, data, wanted, period):
    listed = {r["id"] for lists in data.values() for rows in lists.values() for r in rows}
    keep = [c for i, c in cards.items()
            if i in listed or i in wanted or (c["standard"] or 0) >= STRONG]
    keep.sort(key=lambda c: (-(c["standard"] or 0), c["name"]))
    text = json.dumps({"period": period.strftime("%B %Y"), "players": keep},
                      ensure_ascii=False, separators=(",", ":"))
    if PEOPLE.exists() and PEOPLE.read_text(encoding="utf-8") == text:
        return False
    PEOPLE.write_text(text, encoding="utf-8")
    return True


def write_prodigies(young, period):
    """the best young players, with last month's ratings so the page can show who climbed"""
    label = period.strftime("%B %Y")
    old = json.loads(YOUNG.read_text(encoding="utf-8")) if YOUNG.exists() else {}
    if old.get("period") and old["period"] != label:
        before = {str(c["id"]): [c[k] for k in CONTROLS] for c in old["players"]}
        prev_period = old["period"]
    else:
        before = old.get("before", {})
        prev_period = old.get("previousPeriod")
    rows = young.players()
    for c in rows:
        c["was"] = before.get(str(c["id"]))
    out = {"period": label, "year": young.year, "previousPeriod": prev_period,
           "players": rows, "before": before}
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    if YOUNG.exists() and YOUNG.read_text(encoding="utf-8") == text:
        return False
    YOUNG.write_text(text, encoding="utf-8")
    return True


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
