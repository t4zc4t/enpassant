"""Draws the link-preview image (site/assets/share.png) with the latest numbers.

Runs after the rankings and games updates. Needs Pillow; the moon, pawns and
wordmark are a fixed background in pipeline/share/base.png.
"""
import json
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
HERE = Path(__file__).resolve().parent / "share"
DATA = ROOT / "site" / "data"
OUT = ROOT / "site" / "assets" / "share.png"

INK, PANEL, LINE = (11, 9, 9), (20, 16, 16), (52, 43, 41)
BONE, SOFT, DIM, RED, PINK, SAND = (237, 230, 218), (185, 173, 152), (143, 133, 116), (200, 40, 60), (232, 71, 91), (200, 169, 126)


def font(name, size):
    return ImageFont.truetype(str(HERE / "fonts" / name), size)


SERIF = "ShipporiMinchoB1-ExtraBold.ttf"
SANS = "ZenKakuGothicNew-Bold.ttf"
SANS_M = "ZenKakuGothicNew-Medium.ttf"
MONO = "JetBrainsMono-SemiBold.ttf"


def fit(draw, text, name, size, width, smallest=18):
    """largest size that fits, then trims the end if it still doesn't"""
    while size > smallest and draw.textlength(text, font=font(name, size)) > width:
        size -= 1
    f = font(name, size)
    while draw.textlength(text, font=f) > width and len(text) > 4:
        text = text[:-2].rstrip() + "…"
    return text, f


def first_last(name):
    # FIDE writes "Carlsen, Magnus"
    last, _, first = name.partition(", ")
    return f"{first} {last}".strip() if first else last


def stats():
    out = []
    r = json.loads((DATA / "rankings.json").read_text(encoding="utf-8"))
    for key, label in (("open", "World No. 1"), ("india", "India No. 1")):
        top = r["lists"]["standard"][key][0]
        out.append((label, str(top["rating"]), f"{top['title']} {top['name']}".strip()))

    index = json.loads((DATA / "games" / "index.json").read_text(encoding="utf-8"))
    games, events = [], {}
    for m in index["months"]:
        d = json.loads((DATA / "games" / f"{m}.json").read_text(encoding="utf-8"))
        games += d["games"]
        events.update(d["events"])
    month = max((g["d"] or "")[:7] for g in games) if games else ""
    best = None
    for g in games:
        if (g["d"] or "")[:7] != month or g["p"] < 2 or not g["we"] or not g["be"] or g["res"] == "1/2-1/2":
            continue
        gap = (g["be"] - g["we"]) if g["res"] == "1-0" else (g["we"] - g["be"])
        if gap >= 100 and (not best or gap > best[0]):
            winner, loser = (g["w"], g["b"]) if g["res"] == "1-0" else (g["b"], g["w"])
            best = (gap, first_last(winner).split(" ")[-1], first_last(loser).split(" ")[-1])
    if best:
        out.append(("Biggest upset this month", f"+{best[0]}", f"{best[1]} beat {best[2]}"))
    out.append(("Games tracked", f"{len(games):,}", f"from {len(events)} top events"))
    last = max((g["d"] or "") for g in games) if games else ""
    return out, last


def draw():
    img = Image.open(HERE / "base.png").convert("RGB")
    d = ImageDraw.Draw(img)
    tag = font(SERIF, 50)
    d.text((72, 118), "Live chess, rankings", font=tag, fill=BONE)
    d.text((72, 178), "and tournament odds", font=tag, fill=BONE)
    # fading red rule under the heading
    for x in range(380):
        a = 1 - x / 380
        d.line([(72 + x, 252), (72 + x, 254)], fill=tuple(int(c * a + i * (1 - a)) for c, i in zip(RED, INK)))

    tiles, last = stats()
    n = len(tiles)
    gap, left, right, top, h = 16, 72, 1128, 300, 178
    w = (right - left - gap * (n - 1)) / n
    for i, (label, big, small) in enumerate(tiles):
        x = round(left + i * (w + gap))
        box = [x, top, round(x + w), top + h]
        d.rounded_rectangle(box, radius=10, fill=PANEL, outline=LINE, width=1)
        d.rectangle([x, top + 10, x + 3, top + h - 10], fill=RED)
        inner = w - 44
        t, f = fit(d, label.upper(), SANS, 15, inner, 11)
        d.text((x + 24, top + 22), t, font=f, fill=SAND)
        t, f = fit(d, big, MONO, 52, inner, 30)
        d.text((x + 22, top + 52), t, font=f, fill=PINK if i == 2 and big.startswith("+") else BONE)
        t, f = fit(d, small, SANS_M, 19, inner, 14)
        d.text((x + 24, top + 128), t, font=f, fill=SOFT)

    d.text((72, 534), "en-passant.pages.dev", font=font(MONO, 21), fill=SOFT)
    # the date of the newest game, so the image only changes when the numbers do
    day = datetime.strptime(last, "%Y-%m-%d") if last else datetime.now(timezone.utc)
    stamp = f"As of {day.day} {day.strftime('%b %Y')}"
    f = font(SANS_M, 17)
    d.text((1128 - d.textlength(stamp, font=f), 537), stamp, font=f, fill=DIM)
    return img


if __name__ == "__main__":
    draw().save(OUT, optimize=True)
    print(f"wrote {OUT.relative_to(ROOT)}")
