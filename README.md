# EnPassant

A site for top-level chess. Live boards from the big events, FIDE rankings, each player's chance of winning a tournament after every round, and the numbers behind how the best players actually play.

I'm building it one part at a time. The base design is up in the same two looks as my other projects (Port Mafia dark, Detective Agency light), with an outline of every page. The rankings page has the FIDE top 100 in standard, rapid and blitz, for the open list, women, juniors, girls and India, and the homepage shows the world top 10.

The homepage opens on the big match of the moment, like the World Championship, with the engine on the board. While a game is on it sits on the latest position and new moves come in as they're played; between games it plays the last game through slowly, with a countdown to the next one. Below it is a short list of the other events on now (every board lives on the live page), then three cards from the saved data: the month's biggest upsets, the highest-rated players aged 20 or under, and a box for Play like a GM, then the world and India top five. The games workflow rebuilds the pages too, so the upsets card stays current. The official video button only shows while the round is live and the channel really is streaming. Any board opens on its own game page, where you can go back and forward through the moves (buttons or arrow keys), click any move in the list, and read what each move did in plain words, with the time it took and the material count. On the game page Stockfish runs right in the browser: an eval bar beside the board, an arrow for the best move, and a verdict on every move (best move, good, inaccuracy, mistake or blunder, plus what was stronger). For finished games the verdicts use Lichess's own deeper analysis when the game carries it. The engine can be switched off with one button. Finished games show each player's rating change, worked out with FIDE's formula. All of it comes straight from Lichess broadcasts in the visitor's browser, so there's no server in between.

## Events

The events page lists the top events on right now (Lichess's own top tiers, plus Indian events). Opening one reads every round straight from Lichess in the browser and builds the table: points, games played, performance rating and rating gained or lost with FIDE's formula, with the K rules under Live ratings.

Each player's win chance comes from playing the rest of the event out 8,000 times. Every game left is decided at random by both ratings: the Elo expectation sets who is more likely to win, and the draw chance starts from a rate that grows with the players' strength (lower in rapid and blitz) and then leans towards the event's own draw rate as games come in. Round robins know exactly who still has to play whom; Swiss events are paired each round by score among players who haven't met; a level match goes to tiebreaks won by the higher-rated player more often. A shared first place splits the share. The arrow next to a chance is how much it moved since the round before. Odds only show when every board of the event is broadcast; for big opens that only show the top boards the table is marked partial, and knockouts and team events just list their rounds.

## Online events

Online knockouts that aren't broadcast on Lichess, like the Speed Chess Championship, are listed in `site/data/chesscom.json`: the event, its dates, its parts (time control, label and length in minutes) and the players' Chess.com accounts. A Cloudflare Pages Function (`functions/api/chesscom.js`) reads those players' monthly game archives from Chess.com's public API, one player at a time, and answers with the games played between two of them during the event. Finished months are kept at the edge for six hours and the current month for 30 seconds; nothing is written to the repo. If a read fails, the last complete answer is served instead.

In the browser (`site/assets/online.js`) the games become matches: games between the same two players with less than six hours between them are one match, and a match has to open with the first part's time control, so casual games don't count. The round is how many matches the pair have already played. The game lists can run half an hour behind, so a match counts as on while the official stream's title names both of its players, or otherwise while games keep arriving (the last one ended under 30 minutes ago), until the last part has run its full length with someone ahead. While a match is on, the homepage board shows which game it's playing through but not the score, since the stream has the real one.

Chess.com's public API only has games once they're finished, anywhere from a few minutes to half an hour later, so there are no moving boards for these events. While a match is on, the homepage board plays each new game through as soon as it's in, then the next one, and the official stream button shows while the channel is live. The events list gets a card for the event and its page shows every match by round, with the score of each part and every game, each opening in the game viewer.

## Live ratings

The live ratings page lists every rated player in the events on now with their FIDE rating change so far, the change from their latest round, and what a win, draw or loss would mean in a game still being played. Clicking a row shows the change round by round. The India view keeps only players with the IND federation; Indian events load first.

How the numbers are worked out:

- Each game uses FIDE's formula, K × (score − expected score). A rating gap over 400 counts as 400, except in standard for players rated 2650 and up, as in FIDE's rules from October 2025.
- K is 40 for juniors under 2300 (in standard, until the end of the year they turn 18), 10 from 2400 and 20 otherwise. Birth years come from our own `players.json`, so a junior we don't have yet gets 20. Lichess shows each player's real K on its broadcast pages, but only its `/api/` paths can be read from another site, so the page can't use them. New players (under 30 rated games) also get 40 from FIDE, which no public data here shows; the live page and the events table use the same rule.
- Changes are shown to one decimal per round; FIDE rounds once per rating period, so the live rating is the rating plus the rounded total. The rule that caps K × games at 700 in one period isn't applied.
- Chess960 and freestyle events are left out, since FIDE doesn't rate them.

Lichess publishes no request limits, only that clients should make one request at a time and wait a minute after a 429, and that broadcast calls without a token are heavily rate limited. The page follows that: one request at a time with a short gap, a one-minute pause on a 429, finished rounds kept in the browser for 30 days, and ongoing events checked every 30 seconds while the tab is open.

## Saved games, upsets and fighting spirit

A GitHub Action (`games.yml`) runs every six hours and saves the finished games of the events we follow into `site/data/games/`, one file per month. Only the headers are kept: players, FIDE ids, ratings, result, number of moves and opening. Collecting started on 6 December 2026 with the events running then, from their first round; nothing older was fetched. It asks Lichess one thing at a time with a pause between, and waits a full minute if it's ever told to slow down.

Upsets are wins by the lower-rated player by 100 points or more, sorted by the gap, filterable by time control, month and event. Forfeits don't count.

Fighting spirit uses classical games only, for players with five or more. The score is 70% the share of decisive games and 30% how long their draws go, where a draw of 60 moves or more counts in full (no draws at all counts in full too). "Under 30" is the number of draws shorter than 30 moves.

## Players and compare

`fide.py` also writes `site/data/players.json`: everyone rated 2450 and up in standard, everyone in any top-100 list, and everyone who shows up in the saved games. A player's page has their three ratings with world rank, their score and performance in our games, the openings they played as White and as Black (by opening family) and their games, each opening on the game page. Compare puts two players side by side and lists their games against each other. Rating history needs old lists, so it comes later.

## Prodigies

The same daily run of `fide.py` writes `site/data/prodigies.json` from FIDE's full list, so it covers every young player, not only the ones in the top 100s. Age is the list's year minus the birth year, the way FIDE's youth events count it (U16 means 16 or younger this year), and anyone over 20 or with a birth year that can't be right is skipped. It keeps the top 25 of each age group from U8 to U20 and the top 3 born in each year, in all three time controls, for everyone, girls and India, plus the 10 youngest GMs, IMs, WGMs and WIMs (world and India). That's a few hundred players, so the page loads quickly.

The page shows the best player at every age, the top 25 of the age group you pick, who gained the most since last month's list, and the youngest titled players. When a new month's list comes in, last month's ratings are kept next to the new ones, so the gains show from the second list on, and only for players who were in the file both months. Names link to the player's page here when we have one, otherwise to their FIDE profile.

## Clock chart

Under the board on the game page is a chart of both clocks across the game, drawn from the `%clk` times in the broadcast. The shaded band is the last five minutes. It notes the longest think (time spent between a player's moves, adding back the increment when the time control says what it is) and how many moves each player made with under five minutes, and when that started. Clicking the chart jumps to that move, and a dashed line follows the move you're on. Games without clock times just don't show it.

## Play like a GM

Type a Lichess username and the page reads that player's last 200 rated blitz, rapid and classical games straight from Lichess in the browser (nothing is sent anywhere else or stored). Every game is put into one of 13 opening families by its ECO code (Sicilian, 1.e4 e5, French, Queen's Gambit, King's Indian and so on), separately for White and Black. The same is done for every grandmaster with 12 or more games in the saved games. The match score is 80% how much the two opening spreads overlap (the shared share of each family, averaged over both colours) and 20% habits: how often their games are decisive, how long they last and how often they end before move 25. The closest grandmaster comes first with the families you both play most, then the next six. The pool grows as more games are saved.

## Share image

`pipeline/share.py` draws `site/assets/share.png`, the picture that shows when a link to the site is shared: the world and India number ones, the biggest upset of the month and how many games are saved. The rankings and games workflows redraw it after every update, so it only changes when those numbers do. It uses Pillow, and the moon, pawns and wordmark are a fixed background in `pipeline/share/base.png`.

## Spoiler-free mode and share cards

The "No spoilers" button in the header hides results everywhere until you click them: results and scores blur, finished games open at move one, moves you haven't reached stay out of the list, and the clock chart, standings and upsets wait for a click. The choice is kept in the browser.

"Share" on a game page draws a 1200×630 picture of the position on screen in the browser (players, ratings, the move, and the result only on the final position), to download, copy the link, or send from a phone.

## Official broadcast video

For events with an official YouTube broadcast (FIDE's own events and the Speed Chess Championship, listed in `site/data/streams.json`), the game page and the homepage get a "Watch the live broadcast" button while a game is live. On the homepage that button, like "Open full game", goes to the game page, which then opens with the video playing; an online match's game pages show the button for as long as the match is on. The player comes from YouTube's privacy-enhanced mode (youtube-nocookie.com), and nothing from YouTube loads until someone presses the button, so visitors who don't watch never touch YouTube. No YouTube script or API key is used. YouTube's embed for "a channel's current live stream" no longer plays, so on the click a small Cloudflare Pages Function (`functions/api/stream.js`) reads the channel's live page on the server, picks out the video that's live and the page embeds that video. It only answers for channels in `streams.json`, keeps the answer for a minute, and passes nothing about the visitor on. The site's security policy allows frames from youtube-nocookie.com only, and the player runs in a sandbox, so it can't move or change our page. Nothing is ever restreamed; ads, if any, are YouTube's and depend on the channel.

## Running it locally

Everything is plain Python 3 with no packages to install, apart from Pillow for the share image.

```
python pipeline/games.py              save new finished games from the followed broadcasts
python pipeline/fide.py               read FIDE's rating list into site/data/rankings.json and players.json
python pipeline/share.py              draw the share image with the latest numbers (needs Pillow)
python pipeline/pages.py              write the html pages into site/
python -m unittest discover -s tests  check the pages and their links
```

The site itself is just the `site/` folder, so any static server works for a look.

## How the rankings stay up to date

FIDE publishes one combined file with every rated player, about 50 MB zipped. FIDE's server doesn't answer GitHub's machines, so a tiny Cloudflare Worker fetches the file and hands it over. A GitHub Action reads it that way once a day, keeps only active players (FIDE leaves inactive players out of its own top lists too) and writes the top 100 for each list. The rating list only changes at the start of the month, so most days the file comes out the same and nothing gets committed. When a new month's list lands, the old ranks are kept so the table can show who moved up or down.

In the table, Games is the number of rated games in the last rating period. Juniors are players turning 20 or younger this year. Who moved up or down shows from the next monthly list on.

## Data

Ratings come from FIDE's rating lists and games from Lichess broadcasts. Online events come from Chess.com's public API, read live and never stored.

## Credits

Chess pieces are the Chessnut set by Alexis Luengas (Apache 2.0, licence in `site/assets/pieces`). Move rules come from chess.js by Jeff Hlywa (BSD-2-Clause, licence in `site/assets/vendor`). Fonts are Shippori Mincho B1, Zen Kaku Gothic New and JetBrains Mono (OFL, licences in `site/assets/fonts`). The engine is Stockfish 19 (lite, single-threaded) as built by stockfish.js, GPL-3.0, licence in `site/assets/engine`; source at github.com/nmrugg/stockfish.js and github.com/official-stockfish/Stockfish. The share image uses Shippori Mincho B1, Zen Kaku Gothic New and JetBrains Mono, all under the SIL Open Font License (licences in `pipeline/share/fonts`).
