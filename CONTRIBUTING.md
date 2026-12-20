# Before you change anything

Read this whole file before you touch the code, then the README. It applies to every change, small fixes too. The part at the bottom is just for this site.

## When something breaks, or there are two ways to do it

Stop and ask me before going on. That covers a failing build, test or workflow, an API or site that refuses requests, data that looks wrong, and any choice between two approaches. Don't work around it quietly and tell me afterwards.

## How changes go live

- Build on a preview first (a branch preview or a local run), check every page you touched, and only then show me.
- It goes live only when I say live.
- Improvements and fixes go on a descriptively named branch and into a PR, squash merged, branch deleted after.
- Open, edit and merge PRs from the GitHub website, not from scripts or the API. PR titles are short and descriptions one or two lines.
- Commit messages are a few plain words starting with a capital letter, like "Add rankings page". No prefixes like feat: or fix:, no full stop, no body. A commit that only changes the look is "Minor UI patches".
- Commits are authored as Foraxsys with the account's noreply address. No co-author lines, tool names, session links or generated-by footers anywhere: commits, PRs, code, comments or the built site.
- Read the commit message and the diff back before every push.
- Keep libraries, actions and runtimes on their latest versions and check for known vulnerabilities.
- Images and charts carry no embedded generator metadata.

## Page rules

Check every page you changed against this list before showing it. When a page is edited, recheck the whole page, not only the part you edited.

Text
- Titles, short labels, bare numbers and one-line notes only. No intro paragraphs, explaining subtitles or method notes on screen, those go in the README.
- No leftover or placeholder text.
- Never name, list, link or credit data sources on screen. The only exceptions are a credit a licence legally requires, which I decide on, and the filing links on Market Study.
- No decorative foreign-language text.
- Never write the same name twice, like a tag next to its own name.

Layout
- No blank space. Cards side by side are the same height and fill their row, a lone last card takes the full row, the footer stays at the bottom.
- Cards stay a fixed size. Long lists page in place (‹ 1–8 of N ›), charts don't grow, no "Show all". Use one card with tabs or a switch instead of ragged grids or split pages.
- Every page is about the same height at desktop width, roughly 1,500 to 1,850px. Fill a thin page with useful side cards or merge it with another, don't leave it short or stretch it long.
- An empty chart or card drops out with one short line saying what's missing.
- Nothing repeats on a page, matching text in a row wraps the same way, nothing overlaps at any width.
- Cards show only what matters. Details already on an item's own page aren't repeated on its card.
- A redesign is a proper rethink, never a patch.

Data
- Accurate and consistent everywhere, no duplicates of one item, no stale states like a finished event still showing Live.
- Everything updates by itself, and every fix has to hold for all items without me checking each one.
- Show data on our own pages instead of linking out to other sites.
- Don't show anything that doesn't work right now.

Controls
- Pickers and dropdowns are custom and good looking, with search and keyboard support, each item shown once and sensible defaults. Never the browser default.
- No duplicate filters on a page.
- Charts adapt to how much data there is and react to filters.
- Rows and cards open their item on click.
- Live parts move by themselves at a sensible speed.
- A loading animation only when a page really needs the time. Motion stays smooth.

Look
- Never generic or template looking.
- The homepage is attractive and smart, not crowded or repetitive.
- A polished footer with grouped page links.
- Icons, logos and artwork are artistic and original. Show me a preview and get my OK before pushing any of them.

Security
- Strict security headers, right click and dev-tools shortcuts blocked, a console warning against pasting code.
- No personal details anywhere: no real names, gamer tags or personal addresses in pages, links or code.

## Suggest these first

Some choices depend on the site. For these, tell me in a line or two what you plan and wait for my OK: theme, a global filter, where data and logos come from, hiding inactive items, live features and refresh speed, video, and extras like share images.

## This site

EnPassant is a chess site, live at en-passant.pages.dev.

- Theme is the Dazai look, Port Mafia dark by default and Detective Agency light.
- The homepage keeps one featured game with the engine and a short list of other live events. Don't fill it with boards again.
- YouTube is the only video, privacy mode, loaded on click, and shown only while the round is live and the channel is streaming.
- Chess.com only through free live lookups within its terms, nothing stored.
- Lichess gets one request at a time, with a 60 second wait after a 429.
- FIDE's rating list comes through the Worker relay because their site blocks GitHub runners.
- No historical data work until the live site is solid.
- Keep the licence notices for the pieces, chess.js and Stockfish.
- Pipeline scripts also run on Python 3.10, so no backslashes inside f-string expressions.
