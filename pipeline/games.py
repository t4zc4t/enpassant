"""Saves finished games from the Lichess broadcasts we follow into site/data/games/.

Only headers are kept (players, ratings, result, length, opening), one file per month.
Collecting started with the events running when this was first run, nothing older.
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data" / "games"
API = "https://lichess.org/api"
AGENT = "EnPassant games (github.com/t4zc4t/enpassant)"
FOLLOW_TIER = 4                      # Lichess marks the big events 4 and 5
ALSO = re.compile(r"\bIndia", re.I)  # and anything Indian, for the India view
SKIP = re.compile(r"tcec|computer|engine|bot\b", re.I)


def get(path, kind="json"):
    req = urllib.request.Request(API + path, headers={
        "User-Agent": AGENT,
        "Accept": "application/json" if kind == "json" else "application/x-chess-pgn"})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read().decode("utf-8")
            time.sleep(1)            # one request at a time, as Lichess asks
            return json.loads(body) if kind == "json" else body
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt == 0:
                time.sleep(61)       # rate limited: Lichess wants a full minute
                continue
            raise


def followed(tour):
    name = tour.get("name", "")
    if SKIP.search(name):
        return False
    return (tour.get("tier") or 0) >= FOLLOW_TIER or bool(ALSO.search(name))


def split_games(pgn):
    games, cur = [], []
    for line in pgn.splitlines():
        if line.startswith("[Event ") and cur:
            games.append("\n".join(cur))
            cur = []
        cur.append(line)
    if cur:
        games.append("\n".join(cur))
    return [g for g in games if g.strip()]


def plies(moves):
    moves = re.sub(r"\{[^}]*\}", " ", moves)
    while re.search(r"\([^()]*\)", moves):
        moves = re.sub(r"\([^()]*\)", " ", moves)
    moves = re.sub(r"\$\d+|\d+\.(\.\.)?", " ", moves)
    return len([t for t in moves.split() if t not in ("1-0", "0-1", "1/2-1/2", "*")])


def parse(text, round_id, tour_id, round_day=None):
    tags = dict(re.findall(r'^\[(\w+) "(.*)"\]$', text, re.M))
    result = tags.get("Result", "*")
    if result not in ("1-0", "0-1", "1/2-1/2"):
        return None
    url = tags.get("GameURL") or tags.get("Site") or ""
    game_id = url.rstrip("/").rsplit("/", 1)[-1]
    if not re.fullmatch(r"[A-Za-z0-9]{8}", game_id):
        return None
    moves = "\n".join(l for l in text.splitlines() if not l.startswith("["))

    def num(k):
        v = tags.get(k, "")
        return int(v) if v.isdigit() else None

    date = (tags.get("UTCDate") or tags.get("Date") or "").replace(".", "-")
    if round_day and not near(date, round_day):
        date = round_day             # some boards carry a wrong date, the round's own day wins
    return {
        "t": tour_id, "r": round_id, "g": game_id,
        "d": date if re.match(r"\d{4}-\d\d-\d\d$", date) else None,
        "w": tags.get("White", "?"), "b": tags.get("Black", "?"),
        "wi": num("WhiteFideId"), "bi": num("BlackFideId"),
        "we": num("WhiteElo"), "be": num("BlackElo"),
        "wt": tags.get("WhiteTitle") or None, "bt": tags.get("BlackTitle") or None,
        "res": result, "p": plies(moves),
        "eco": tags.get("ECO") or None, "op": tags.get("Opening") or None,
    }


def day(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).strftime("%Y-%m-%d") if ms else None


def near(date, other, days=3):
    try:
        a = datetime.strptime(date, "%Y-%m-%d")
        b = datetime.strptime(other, "%Y-%m-%d")
    except ValueError:
        return False
    return abs((a - b).days) <= days


def load_index():
    path = OUT / "index.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"since": int(time.time() * 1000), "months": [], "rounds": []}


def load_month(month):
    path = OUT / f"{month}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"month": month, "events": {}, "games": []}


def candidates(index):
    top = get("/broadcast/top")
    tours = [b["tour"] for b in top.get("active", [])]
    # events that ended since the last run still have rounds to pick up
    past = (top.get("past") or {}).get("currentPageResults", []) if index["rounds"] else []
    for b in past:
        if (b["tour"].get("dates") or [0])[-1] >= index["since"] - 86400000:
            tours.append(b["tour"])
    seen, out = set(), []
    for t in tours:
        if t["id"] not in seen and followed(t):
            seen.add(t["id"])
            out.append(t)
    return out


def main():
    index = load_index()
    done = set(index["rounds"])
    months = {}
    added = 0
    for tour in candidates(index):
        try:
            full = get(f"/broadcast/{tour['id']}")
        except urllib.error.HTTPError as e:
            print(f"skip {tour['id']}: {e.code}")
            continue
        info = full["tour"].get("info") or {}
        event = {"name": full["tour"]["name"], "tc": info.get("fideTC") or None,
                 "tier": full["tour"].get("tier"), "format": info.get("format") or None}
        for rnd in full.get("rounds", []):
            if not rnd.get("finished") or rnd["id"] in done:
                continue
            pgn = get(f"/broadcast/round/{rnd['id']}.pgn", "pgn")
            for text in split_games(pgn):
                g = parse(text, rnd["id"], tour["id"], day(rnd.get("startsAt") or rnd.get("finishedAt")))
                if not g:
                    continue
                month = (g["d"] or day(rnd.get("finishedAt")) or "0000-00")[:7]
                if month not in months:
                    months[month] = load_month(month)
                months[month]["events"][tour["id"]] = event
                months[month]["games"].append(g)
                added += 1
            done.add(rnd["id"])
    for month, data in months.items():
        data["games"].sort(key=lambda g: (g["d"] or "", g["t"], g["r"], g["g"]))
        (OUT / f"{month}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")),
                                            encoding="utf-8", newline="\n")
    index["rounds"] = sorted(done)
    index["months"] = sorted(set(index["months"]) | set(months))
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8", newline="\n")
    print(f"{added} new games")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    main()
    sys.exit(0)
