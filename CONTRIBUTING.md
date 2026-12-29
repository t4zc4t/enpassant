# Before you change anything

Read this whole file before you touch the code, then the README. It applies to every change, small fixes too.

Everything down to "This project" is the shared part. It's worded the same in every one of my repos, sites, bots and extensions alike, so when a shared rule changes, change it in every repo's copy in the same go. A check in each repo compares this part with site-starter's copy and fails when they differ. The part from "This project" on belongs to this repo only: how changes go live here, its own decisions, a map of the code, what has broken before and a dated log of my decisions.

## When something breaks, or there are two ways to do it

Stop and ask me before going on. That covers a failing build, test or workflow, an API or site that refuses requests, data that looks wrong, and any choice between two approaches. Don't work around it quietly and tell me afterwards.

## Keeping this file current

- When I set a new rule, criteria or logic, write it into this file in the same task, in plain words. A rule for this repo goes under This project. A rule for every repo goes into the shared part of every repo's file, worded the same, starting with site-starter's copy.
- When the code's layout changes (a new folder, data file, workflow, page or shared helper), update the site map in the same commit.
- When something breaks and you find the cause, add a line under Watch out for, so it doesn't happen twice.
- Every decision I make gets a dated line in the decisions log at the end of this file, with the reason in a few words. The Decisions list holds only what's true now, so change it too when a decision replaces an old one.
- If anything you were told elsewhere disagrees with this file, ask me which one is right, then fix the wrong one.
- Every new project starts from the site-starter repo: this shared part, the rules check and an empty This project section.

## How changes go live

- Build on a preview first (a branch preview or a local run), check every page you touched, and only then show me.
- It goes live only when I say live.
- Commit messages are a few plain words starting with a capital letter, like "Add rankings page". No prefixes like feat: or fix:, no full stop, no body. A commit that only changes the look is "Minor UI patches".
- Commits are authored as Foraxsys with the account's noreply address. No co-author lines, tool names, session links or generated-by footers anywhere: commits, PRs, code, comments or the built site.
- Read the commit message and the diff back before every push.
- After fixing anything that runs by itself (a scheduled job, a workflow, a timer), run it by hand once straight away, watch it to the end and check what it wrote. Never wait for its next turn to find out.
- Keep libraries, actions and runtimes on their latest versions and check for known vulnerabilities.
- Images and charts carry no embedded generator metadata.

## Keeping the code clean

- Read the site map before adding anything. New code goes where its kind already lives, and a new file gets a plain, specific name, never something like utils2 or new.js.
- Reuse what's there: the shared helpers, pager, tabs, pickers and data loaders. Don't write a second version of something that exists or copy a block to tweak it, extend the original.
- One source for each piece of data and each rule. Where the same logic has to live in two places, the site map says so, and both change together.
- After replacing or moving a block, check that every name it used is still defined and that nothing else relied on what was removed.
- Take out dead code, unused files and debug output in the same change. No commented-out code left behind.
- Comments are short and plain. Files and functions stay focused on one job.
- A data job never replaces good data with less. A failed or partial fetch keeps the last good copy.
- When a script, stylesheet or data file changes shape, change its version or cache key so a browser never mixes old and new copies.
- Run the tests and a local preview before every push. A test that quietly skips counts as a failing one.
- Secrets live only in the repo's secrets, never in code or committed files.

## Page rules

They cover everything a project shows: site pages, popups, settings pages, panels and bot embeds. Where a rule only makes sense for a website, like page height, it applies to the sites. Check every page you changed against this list before showing it. When a page is edited, recheck the whole page, not only the part you edited.

Text
- Titles, short labels, bare numbers and one-line notes only. No intro paragraphs, explaining subtitles or method notes on screen, those go in the README.
- Short wording on every page, never the full wording for something obvious. A count goes in brackets after its name, Erangel (6), not "Erangel, 6 matches". A table heading is a word or the usual short form (Pts, Place, Kills). Text the page works without comes out.
- No leftover or placeholder text.
- Never name, list, link or credit data sources on screen. The only exceptions are a credit a licence legally requires, which I decide on, and the filing links on Market Study.
- No decorative foreign-language text.
- Never write the same name twice, like a tag next to its own name.

Layout
- No blank space. Cards side by side are the same height and fill their row, a lone last card takes the full row, the footer stays at the bottom.
- Cards stay a fixed size. Long lists page in place (‹ 1–8 of N ›), charts don't grow, no "Show all". Use one card with tabs or a switch instead of ragged grids or split pages.
- Every page is about the same height at desktop width, roughly 1,500 to 1,850px. Fill a thin page with useful side cards or merge it with another, don't leave it short or stretch it long.
- An empty chart or card drops out with one short line saying what's missing. A filter that leaves little data still fills the page, for example by showing every state together instead of a tab per state.
- Nothing repeats on a page, matching text in a row wraps the same way, nothing overlaps at any width.
- The header never scrolls sideways or gets cut off. When its links don't fit on one row, on phones and small tablets, it keeps only the logo with the name, the site-wide picker if there is one, and a menu button. The links to pages or sections open from it in a two-column panel under the header, the current one marked, with the theme switch below them. A tap outside, Escape or picking a link closes it. Check it at 320, 360 and 412px wide and in both themes.
- A site that doesn't have this phone menu yet gets it with its next change, whatever that change is.
- Cards show only what matters. Details already on an item's own page aren't repeated on its card.
- A redesign is a proper rethink, never a patch.

Data
- Accurate and consistent everywhere, no duplicates of one item, no stale states like a finished event still showing Live.
- Everything updates by itself, and every fix has to hold for all items without me checking each one.
- Show data on our own pages instead of linking out to other sites.
- Don't show anything that doesn't work right now: no empty feature boxes, no video or live parts when nothing is live.

Controls
- Pickers and dropdowns are custom and good looking, with logos where they help, search and keyboard support, each item shown once and sensible defaults. Never the browser default.
- No duplicate filters on a page.
- Charts adapt to how much data there is and react to filters.
- Rows and cards open their item on click.
- Live parts move by themselves at a sensible speed, with controls where they help.
- A loading animation only when a page really needs the time. Motion stays smooth.

Look
- Never generic or template looking.
- The homepage is attractive and smart, not crowded or repetitive.
- A polished footer with grouped page links.
- Icons, logos and artwork are artistic and original, never machine-made looking, and share images are rich, not bland. Show me a preview and get my OK before pushing any of them.

Security
- Strict security headers, right click and dev-tools shortcuts blocked, a console warning against pasting code.
- No personal details anywhere: no real names, gamer tags or personal addresses in pages, links or code.

## Suggest these first

Some choices depend on the project. For these, tell me in a line or two what you plan and wait for my OK: theme, a global filter, where data and logos come from, hiding inactive items, live features and refresh speed, video, and extras like share images, spoiler-free mode, a season recap, add to calendar or RSS. Smart ideas are welcome too, pitch them at the start and wait for my OK.

# This project

EnPassant is a chess site, live at en-passant.pages.dev.

## How changes go live here

- Improvements and fixes go on a descriptively named branch and into a PR, squash merged, branch deleted after. Each branch gets a preview at <branch>.en-passant.pages.dev.
- Open, edit and merge PRs from the GitHub website, not from scripts or the API. PR titles are short and descriptions one or two lines. Auto-merge is on, so a PR can merge itself once checks pass.

## Decisions

- Theme is the Dazai look, Port Mafia dark by default and Detective Agency light.
- The homepage keeps one featured game with the engine and a short list of other live events. Don't fill it with boards again. A live online match takes the featured board unless a title match is on.
- YouTube is the only video, privacy mode, loaded on click, and shown only while the round is live and the channel is streaming. On the homepage, Watch the live broadcast and Open full game both go to the game page: Watch opens it with the video playing, Open full game with the watch button. The video fills the content width at 16:9.
- Chess.com only through free live lookups within its terms, nothing stored. Online events (site/data/chesscom.json) come from its public API through our own server function, which caches a month's games for 30 seconds while it's current. Its live moves aren't public, so these events get no moving board: the live part is the official stream, and each game plays through on the homepage board once it's finished.
- Lichess gets one request at a time, with a 60 second wait after a 429.
- FIDE's rating list comes through the Worker relay because their site blocks GitHub runners. The relay's address is the repo secret FIDE_RELAY, never write it in a file.
- No historical data work until the live site is solid.
- Build in small updates, one area at a time.
- Keep the licence notices for the pieces, chess.js and Stockfish.
- Pipeline scripts also run on Python 3.10, so no backslashes inside f-string expressions.

## Site map

How it fits together: Cloudflare Pages serves the site folder as it is, plus functions/. Live games, broadcasts and the engine run in the visitor's browser, reading Lichess directly. GitHub Actions run the Python pipeline to save finished games, read FIDE's list and redraw the share image.

Folders
- site/: one html file per page, all written by pipeline/pages.py from one shared layout, so change the layout there, not in the html files.
- site/assets/: one script per page (events.js for events.html and so on), plus the shared ones: board.js (the board and small helpers every live page uses), data.js (loaders for saved games and players), layout.js (pager, tabs and full last rows), frame.js (stats row and side rail every page uses), viewer.js (step-through game viewer), online.js (online events: their games and matches, used by events, game and the homepage), rating.js (FIDE rating maths), engine.js (Stockfish in a worker), broadcast.js (YouTube), sharecard.js, theme.js, guard.js (right click, dev-tools shortcuts, console warning, same file as site-starter's). vendor/ holds chess.js, engine/ Stockfish, pieces/ the piece set, fonts/ the site's fonts, each with its licence.
- site/data/: rankings.json, players.json, prodigies.json, streams.json (event to official channel), chesscom.json (online events: dates, parts, players' accounts), games/YYYY-MM.json (saved finished games).
- site/_headers: the security headers for every page and file. site/_routes.json: the only addresses that run our server code, everything else is served as a plain file.
- pipeline/: fide.py (rankings, players, prodigies), games.py (saves finished games), share.py (draws site/assets/share.png, fonts and base art in share/), pages.py (the html and sitemap). requirements.txt pins Pillow by hash.
- functions/api/_middleware.js: runs before both functions, sets their security headers, turns away other sites and hides error details.
- functions/api/stream.js: finds a channel's live video id on click, only for channels in streams.json.
- functions/api/chesscom.js: an online event's games for one month, or one game's moves, from Chess.com's public API. The months rule (monthsOf) lives here and in online.js, change both together.
- tests/: one test file per pipeline script.

Workflows
- Rankings: daily 04:41 UTC, reads FIDE's list through the relay, commits only when it changed, redraws the share image.
- Games: every 6 hours, saves finished games, rebuilds pages and the share image.
- Tests: on PRs and pushes.

Running it
- python pipeline/games.py, fide.py, share.py (needs Pillow), pages.py
- python -m unittest discover -s tests
- Any static server on site/.

## Watch out for

- The CSP lists every outside address the site uses (lichess.org/api/ and youtube-nocookie.com/embed/). A new outside call needs a CSP line, or it fails silently.
- Pages may not write HTML from text (innerHTML and the like), the CSP's trusted types block it. Build elements with el() and icon() from board.js. Only the engine's worker may run wasm, under its own rule in _headers.
- site/_headers doesn't reach functions, their headers are in functions/api/_middleware.js. A new function also needs its address in site/_routes.json.
- Ids from the address go through isId, and rounds and events through roundData or tourData in board.js, which open official events only. Links from Lichess data go through lichessLink.
- Lichess side lines and notes in finished games break chess.js, so PGN goes through cleanPgn first.
- Player ids from FIDE's list are compared as the same type everywhere, a mismatch once marked every rankings row as new.
- The Cloudflare dashboard editor auto-indents Worker code, so format the document before deploying.
- Chess.com's game headers say only "Live Chess", so online matches are found by who played whom and when. A new online event needs its players' accounts in chesscom.json, checked against their profile names.
- Chess.com's public game lists can run half an hour behind and differ from one read to the next, so a game's moves are looked up in both players' archives, the homepage falls back to the game before, and a match counts as on when the official stream's title names both players.
- YouTube sometimes answers our server with a check page instead of the channel's live page, so stream.js tries twice, then uses the last live video it found, then the channel's feed (newest video, not known to be live).
- A paged grid of live boards lays its own columns out per page (pager cols and onShow), so a short last page spreads over the row instead of stretching one board.

## Decisions log

- 2026-11-23: Base design as direct commits, improvements and fixes as PRs.
- 2026-11-25: FIDE's list comes through a Cloudflare Worker relay, since FIDE blocks GitHub's runners.
- 2026-12-06: YouTube is the only video platform, in privacy mode, the least tracking.
- 2026-12-14: Explaining text removed from pages, docs live in the README.
- 2026-12-14: Homepage cut to one featured game with the engine. texz tie-ins dropped.
- 2026-12-21: The shared rules' master copy moved to site-starter, which is public, so no repo names another project.
- 2026-12-21: Speed Chess Championship added through Chess.com's public API and our own server function, since it isn't on Lichess. No other free source has its live moves, so the live part is the official stream plus each game played through as soon as it's finished.
- 2026-12-21: Footer line naming data sources removed, it broke the no-sources rule.
- 2026-12-22: Homepage watch and open buttons go to the game page, the video plays there, full width. While an online match is on, its game pages carry the stream too.
- 2026-12-22: Security pass on the whole site: stricter headers, fonts served from our own site, the video player boxed in, right click and dev-tools shortcuts blocked, server functions answer our own pages only.
- 2026-12-22: The relay's address moved into a repo secret.
- 2026-12-22: Phone menu made a rule for every site, rows of header links were getting cut off on phones. This site gets it with its next change.
- 2026-12-27: A job that runs by itself gets run by hand once right after a fix, made a rule for every repo, waiting for the next turn leaves a bad fix standing for hours.
- 2026-12-30: Short labels, short table headings and no text a page works without made a rule for every repo, long wording for obvious things looked bad on the pages.
