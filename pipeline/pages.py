"""Writes the html pages in site/ from one shared layout. No data needed."""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
BASE = "https://en-passant.pages.dev"
NAME = "EnPassant"
SEAL = "アン・パッサン"

NAV = [
    ("live", "Live"),
    ("events", "Events"),
    ("rankings", "Rankings"),
    ("players", "Players"),
    ("prodigies", "Prodigies"),
    ("compare", "Compare"),
]
MORE = [
    ("match", "Play like a GM"),
    ("upsets", "Upsets"),
    ("spirit", "Fighting spirit"),
]

# every page that isn't the homepage, in nav order
PAGES = {
    "live": {
        "title": "Live chess: top games move by move",
        "head": "Live boards",
        "desc": "Top over-the-board games as they're played, with the engine's view, both clocks and every player's rating change the moment a game ends.",
        "lede": "Every top game as it's played, with the engine's view of the position, both clocks, and each player's rating change the moment the game ends.",
        "plan": [
            "Live boards for the big events, streamed straight from Lichess broadcasts",
            "An eval bar and both clocks for every game",
            "Rating gained or lost per game, worked out with FIDE's own formula",
            "A short story of each finished game: where it turned and why",
        ],
    },
    "events": {
        "title": "Chess tournaments: standings and live odds",
        "head": "Events",
        "desc": "Standings for the top chess events, and each player's chance of winning, updated after every game.",
        "lede": "Standings for the top events, and each player's chance of winning, worked out again after every game.",
        "plan": [
            "Current and upcoming top events with their rounds",
            "Win chances from thousands of simulated finishes, based on ratings and draw rates",
            "How the chances moved round by round",
        ],
    },
    "rankings": {
        "title": "FIDE rankings: standard, rapid and blitz",
        "head": "Rankings",
        "desc": "The FIDE top lists for standard, rapid and blitz, open and women, with a live view of every Indian player in the events we follow.",
        "lede": "The FIDE top lists for standard, rapid and blitz, plus a live view of every Indian player in the events we follow.",
        "plan": [
            "Open, women and junior top lists, updated every month from FIDE",
            "Who moved up or down since last month",
            "India live: every Indian player's rating change in the events we follow, not only the top 100",
        ],
    },
    "players": {
        "title": "Top chess players: ratings, openings and clock habits",
        "head": "Players",
        "desc": "A page for every strong chess player: ratings in all three time controls, current form, recent games and openings.",
        "lede": "A page for every top player, with their rating history, peak, opening repertoire and how they handle the clock.",
        "plan": [
            "Rating history and peak in all three time controls",
            "Opening fingerprint: what they play as White and as Black, and when they try something new",
            "Clock pressure: how much time they use and how they play with little left",
        ],
    },
    "prodigies": {
        "title": "Chess prodigies: the best young players by age",
        "head": "Prodigies",
        "desc": "The strongest chess players aged 20 and under on FIDE's list: the best at every age, the top of each age group, who climbed this month and the youngest titled players.",
        "lede": "The strongest young players on FIDE's list, age by age.",
        "plan": [
            "Best player at every age",
            "Top of each age group, U8 to U20",
            "Youngest GMs and IMs",
        ],
    },
    "compare": {
        "title": "Compare chess players head to head",
        "head": "Compare",
        "desc": "Put any two top chess players side by side: ratings, form, and their games against each other.",
        "lede": "Put any two top players side by side: ratings over time, peaks, and their classical record against each other.",
        "plan": [
            "Both rating lines on one chart",
            "Their results against each other in the games we have",
            "Openings they meet each other with",
        ],
    },
    "match": {
        "title": "Which grandmaster plays like you?",
        "head": "Play like a GM",
        "desc": "Type a Lichess username and see which top players your openings and style are closest to.",
        "lede": "Type a Lichess username and see which top players your openings and style are closest to. It all runs in your browser.",
        "plan": [
            "Reads your public Lichess games, nothing is stored",
            "Matches your openings and habits against the top players",
            "Shows where you're alike, and where you're not",
        ],
    },
    "upsets": {
        "title": "Biggest chess upsets by rating gap",
        "head": "Upsets",
        "desc": "The biggest wins by the lower-rated player in the events we follow, by month and by event.",
        "lede": "The biggest wins by the lower-rated player in the events we follow, by month and by event.",
        "plan": [
            "Every win where the lower-rated player was well behind",
            "Sorted by rating gap, by month and by event",
        ],
    },
    "spirit": {
        "title": "Fighting spirit: who plays for a result",
        "head": "Fighting spirit",
        "desc": "Which top players fight on in classical chess and which take quick draws, measured from their games.",
        "lede": "Which top players fight on in classical chess and which take quick draws, measured from their games.",
        "plan": [
            "Share of decisive classical games per player",
            "How long their draws last",
            "One score that puts the two together",
        ],
    },
}

FONTS = ("https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700;800"
         "&family=Zen+Kaku+Gothic+New:wght@400;500;700&family=JetBrains+Mono:wght@400;600&display=swap")


def live_block(boards, heading, more_link):
    link = '<a class="text-link" href="/live">Every live board</a>' if more_link else ""
    top = (f'<div class="block-head"><h2 id="live-h"><span class="live-dot" aria-hidden="true"></span>{heading}</h2>{link}</div>'
           if heading else "")
    label = 'aria-labelledby="live-h"' if heading else 'aria-label="Live games"'
    return f"""  <section class="wrap block live" id="live" data-boards="{boards}" {label}>
    {top}
    <p class="label live-note">Loading live games from Lichess…</p>
    <div class="live-grid"></div>
  </section>
"""


def stage():
    """the featured game at the top of the homepage, filled in by live.js"""
    return """  <section class="wrap stage" id="stage" aria-label="Featured game">
    <div class="stage-head">
      <div class="stage-text">
        <a class="stage-event" href="https://lichess.org/broadcast" target="_blank" rel="noopener">Live from the top events</a>
        <h1 class="stage-title">Top chess, move by move</h1>
        <p class="stage-status"></p>
      </div>
      <a class="btn btn-quiet stage-open" href="/live">Open full game</a>
    </div>
    <div class="stage-watch" hidden></div>
    <div class="stage-viewer"></div>
  </section>
"""


def game_page():
    body = """
<main id="main" tabindex="-1">
  <section class="wrap game" id="game">
    <div class="game-head">
      <a class="game-event" href="/live">Live game</a>
      <h1 class="game-title">Loading the game…</h1>
      <p class="game-status"></p>
    </div>
    <div class="game-watch" hidden></div>
    <div class="game-viewer"></div>
    <div class="panel game-clock" hidden></div>
    <div class="game-others" hidden>
      <h2 class="panel-title">Other games in this round</h2>
      <div class="game-others-list"></div>
    </div>
  </section>
</main>
"""
    return (head(f"Live game · {NAME}", "One top chess game, move by move: step through it, read what every move does, and follow it live.", "/game")
            + header("live") + body + footer("game.js"))


def esc(s):
    return html.escape(str(s), quote=True)


def rankings_data():
    path = SITE / "data" / "rankings.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def rank_rows(rows, short=False):
    out = []
    for r in rows:
        title = f'<span class="ttl">{esc(r["title"])}</span>' if r["title"] else ""
        name = (f'<a class="dlink" href="https://ratings.fide.com/profile/{r["id"]}" rel="noopener" '
                f'target="_blank">{esc(r["name"])}</a>')
        cells = [f'<td class="pos mono">{r["rank"]}</td>']
        if not short:
            cells.append('<td class="mono" data-col="move" hidden></td>')
        cells.append(f'<td class="who">{title}{name}</td>')
        cells.append(f'<td class="fed mono">{esc(r["fed"])}</td>')
        cells.append(f'<td class="num mono pts">{r["rating"]}</td>')
        if not short:
            cells.append(f'<td class="num mono dim">{r["games"] or "–"}</td>')
            cells.append(f'<td class="num mono dim">{r["born"] or "–"}</td>')
        out.append("<tr>" + "".join(cells) + "</tr>")
    return "\n".join(out)


def head(title, desc, path, index=True):
    url = BASE + path
    robots = "" if index else '\n<meta name="robots" content="noindex">'
    ld = json.dumps({"@context": "https://schema.org", "@type": "WebSite", "name": NAME,
                     "url": BASE + "/", "description": desc}, ensure_ascii=False)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="theme-color" content="#0B0909">{robots}
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="{FONTS}" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css">
<script src="/assets/theme.js"></script>
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{NAME}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE}/assets/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{NAME}: live chess, rankings and tournament odds, with the latest numbers">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
"""


def header(current):
    links = []
    for slug, label in NAV:
        cur = ' aria-current="page"' if slug == current else ""
        links.append(f'      <a href="/{slug}"{cur}>{label}</a>')
    more = []
    for slug, label in MORE:
        cur = ' aria-current="page"' if slug == current else ""
        more.append(f'        <a href="/{slug}"{cur}>{label}</a>')
    return f"""
<header class="top">
  <div class="wrap top-row">
    <a class="brand" href="/">
      <span class="brand-name">EN PASSANT</span>
      <span class="brand-jp" lang="ja">{SEAL}</span>
    </a>
    <nav aria-label="Main">
{chr(10).join(links)}
      <details class="nav-more"><summary>More</summary><div class="nav-menu">
{chr(10).join(more)}
      </div></details>
    </nav>
  </div>
</header>
"""


FOOTER_TOP = """
<footer>
  <div class="wrap foot-row">
    <span>An independent, non-commercial fan project. Not associated with FIDE, Lichess or Chess.com.</span>
    <span>Data from FIDE and Lichess</span>
  </div>
</footer>
"""


def footer(*scripts):
    # live.js is a module so it can import the chess rules
    module = ' type="module"'
    tags = "".join(f'<script{"" if s == "rankings.js" else module} src="/assets/{s}"></script>\n' for s in scripts)
    return FOOTER_TOP + tags + "</body>\n</html>\n"


FOOTER = footer()

def top_ten(data):
    if not data:
        return ""
    return f"""  <section class="wrap block" aria-labelledby="top-ten">
    <div class="block-head"><h2 id="top-ten">World top 10</h2><a class="text-link" href="/rankings">Full rankings</a></div>
    <p class="label intro">Standard, FIDE rating list, {esc(data['period'])}</p>
    <div class="table-box">
      <table class="short">
        <thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">Fed</th><th scope="col" class="num">Rating</th></tr></thead>
        <tbody>
{rank_rows(data['lists']['standard']['open'][:10], short=True)}
        </tbody>
      </table>
    </div>
  </section>
"""


def home(data=None):
    desc = ("Live top chess on a moving board: the World Championship and the big events move by move, "
            "with clocks, rating changes and the FIDE rankings.")
    body = f"""
<main id="main" tabindex="-1">
{stage()}
{live_block(3, "Also live", True)}
{top_ten(data)}
</main>
"""
    return head(f"{NAME} · Live chess, FIDE rankings and tournament odds", desc, "/") + header(None) + body + footer("live.js")


def page(slug):
    p = PAGES[slug]
    plan = "\n".join(f"        <li>{esc(x)}</li>" for x in p["plan"])
    body = f"""
<main id="main" tabindex="-1">
  <section class="wrap page-head">
    <h1 class="page-title">{esc(p['head'])}</h1>
    <p class="lede">{esc(p['lede'])}</p>
  </section>
  <section class="wrap block">
    <div class="panel soon">
      <span class="pill">In the works</span>
      <ul class="plan">
{plan}
      </ul>
    </div>
  </section>
</main>
"""
    return head(f"{p['title']} · {NAME}", p["desc"], f"/{slug}", index=False) + header(slug) + body + FOOTER


def live_page():
    p = PAGES["live"]
    body = f"""
<main id="main" tabindex="-1">
  <section class="wrap page-head">
    <h1 class="page-title">{esc(p['head'])}</h1>
    <p class="lede">Every top game being played right now. Click any board to open it full size, step back through the moves and read what each one does.</p>
  </section>
{live_block(12, None, False)}
</main>
"""
    return head(f"{p['title']} · {NAME}", p["desc"], "/live") + header("live") + body + footer("live.js")


def rankings(data):
    p = PAGES["rankings"]
    if not data:
        return page("rankings")
    controls = "".join(
        f'<button type="button" class="seg-btn{" on" if c == "standard" else ""}" aria-pressed="{str(c == "standard").lower()}" data-tc="{c}">{c.title()}</button>'
        for c in ("standard", "rapid", "blitz"))
    lists = "".join(
        f'<button type="button" class="chip{" on" if l == "open" else ""}" aria-pressed="{str(l == "open").lower()}" data-list="{l}">{n}</button>'
        for l, n in (("open", "Open"), ("women", "Women"), ("juniors", "Juniors"), ("girls", "Girls"), ("india", "India")))
    body = f"""
<main id="main" tabindex="-1">
  <section class="wrap page-head">
    <h1 class="page-title">{esc(p['head'])}</h1>
    <p class="lede">The FIDE top 100 in standard, rapid and blitz, for the open list, women, juniors, girls and India. Only active players are ranked, the same as FIDE's own lists.</p>
  </section>
  <section class="wrap block">
    <div class="rank-bar">
      <div class="seg" role="group" aria-label="Time control">{controls}</div>
      <div class="chips" role="group" aria-label="Which list">{lists}</div>
    </div>
    <p class="label rank-note" id="rank-note">Standard · Open · FIDE rating list, {esc(data['period'])} · active players only</p>
    <div class="table-box">
      <table class="rank">
        <thead><tr><th scope="col">#</th><th scope="col" data-col="move" hidden>Move</th><th scope="col">Player</th><th scope="col">Fed</th><th scope="col" class="num">Rating</th><th scope="col" class="num">Games</th><th scope="col" class="num">Born</th></tr></thead>
        <tbody id="rank-body">
{rank_rows(data['lists']['standard']['open'])}
        </tbody>
      </table>
    </div>
    <p class="label fine">Games is the number of rated games in the last rating period. Juniors are players turning 20 or younger this year. Who moved up or down shows from the next monthly list on.</p>
  </section>
</main>
"""
    return head(f"{p['title']} · {NAME}", p["desc"], "/rankings") + header("rankings") + body + footer("rankings.js")


# pages filled in by their own script; the lede is the short line under the title
DATA_PAGES = {
    "events": ("events.js", "The top events on right now. Open one for the table and each player's chance of winning."),
    "players": ("players.js", "Ratings, form, games and openings for every strong player."),
    "prodigies": ("prodigies.js", "The strongest young players on FIDE's list, age by age."),
    "compare": ("compare.js", "Two players side by side, and their games against each other."),
    "upsets": ("upsets.js", "The biggest wins by the lower-rated player in the events we follow."),
    "spirit": ("spirit.js", "Who fights on in classical chess and who settles for short draws."),
    "match": ("match.js", "Type a Lichess username and see which grandmaster your openings and habits are closest to."),
}


def data_page(slug):
    p = PAGES[slug]
    script, lede = DATA_PAGES[slug]
    body = f"""
<main id="main" tabindex="-1">
  <section class="wrap page-head">
    <h1 class="page-title">{esc(p['head'])}</h1>
    <p class="lede">{esc(lede)}</p>
  </section>
  <section class="wrap block data-page" id="{slug}">
    <div class="data-bar"></div>
    <p class="label data-note">Loading…</p>
    <div class="data-out"></div>
  </section>
</main>
"""
    return head(f"{p['title']} · {NAME}", p["desc"], f"/{slug}") + header(slug) + body + footer(script)


def not_found():
    body = """
<main id="main" tabindex="-1">
  <section class="wrap page-head lost">
    <h1 class="page-title">Illegal move.</h1>
    <p class="lede">This page isn't on the board. The homepage has everything the site covers so far.</p>
    <div class="cta"><a class="btn btn-solid" href="/">Back to the homepage</a></div>
  </section>
</main>
"""
    return head(f"Not found · {NAME}", "Live chess, FIDE rankings and tournament odds.", "/404", index=False) + header(None) + body + FOOTER


def write():
    data = rankings_data()
    files = {"index.html": home(data), "404.html": not_found()}
    files.update({f"{slug}.html": page(slug) for slug in PAGES})
    files["rankings.html"] = rankings(data)
    files["live.html"] = live_page()
    files["game.html"] = game_page()
    files.update({f"{slug}.html": data_page(slug) for slug in DATA_PAGES})
    files["sitemap.xml"] = sitemap()
    for name, text in files.items():
        (SITE / name).write_text(text, encoding="utf-8", newline="\n")
    return sorted(files)


def sitemap():
    # only finished pages; the ones still in the works stay out until they're built
    paths = ["/", "/live", "/rankings"] + [f"/{slug}" for slug in DATA_PAGES]
    urls = "".join(f"  <url><loc>{BASE}{p}</loc></url>\n" for p in paths)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n'


if __name__ == "__main__":
    for name in write():
        print(name)
