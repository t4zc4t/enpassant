# EnPassant

A site for top-level chess. Live boards from the big events, FIDE rankings, each player's chance of winning a tournament after every round, and the numbers behind how the best players actually play.

I'm building it one part at a time. The base design is up in the same two looks as my other projects (Port Mafia dark, Detective Agency light), with an outline of every page. The rankings page has the FIDE top 100 in standard, rapid and blitz, for the open list, women, juniors, girls and India, and the homepage shows the world top 10.

The homepage opens on the big match of the moment, like the World Championship. While a game is on it sits on the latest position and new moves come in as they're played; between games it plays the last game through slowly, with a countdown to the next one. Below it are three other live games, and the live page has all of them. Any board opens on its own game page, where you can go back and forward through the moves (buttons or arrow keys), click any move in the list, and read what each move did in plain words, with the time it took and the material count. On the game page Stockfish runs right in the browser: an eval bar beside the board, an arrow for the best move, and a verdict on every move (best move, good, inaccuracy, mistake or blunder, plus what was stronger). For finished games the verdicts use Lichess's own deeper analysis when the game carries it. The engine can be switched off with one button. Finished games show each player's rating change, worked out with FIDE's formula. All of it comes straight from Lichess broadcasts in the visitor's browser, so there's no server in between.

## Official broadcast video

For events with an official YouTube broadcast (FIDE's own events for now, listed in `site/data/streams.json`), the game page and the homepage get a "Watch the broadcast" button while a game is live. The player comes from YouTube's privacy-enhanced mode (youtube-nocookie.com), and nothing from YouTube loads until someone presses the button, so visitors who don't watch never touch YouTube. No YouTube script or API key is used, just the plain embed of the channel's current live stream, and the site's security policy allows frames from youtube-nocookie.com only. Between games it's only a link to the channel. Nothing is ever restreamed; ads, if any, are YouTube's and depend on the channel.

## Running it locally

Everything is plain Python 3 with no packages to install.

```
python pipeline/fide.py               read FIDE's rating list into site/data/rankings.json
python pipeline/pages.py              write the html pages into site/
python -m unittest discover -s tests  check the pages and their links
```

The site itself is just the `site/` folder, so any static server works for a look.

## How the rankings stay up to date

FIDE publishes one combined file with every rated player, about 50 MB zipped. FIDE's server doesn't answer GitHub's machines, so a tiny Cloudflare Worker fetches the file and hands it over. A GitHub Action reads it that way once a day, keeps only active players (FIDE leaves inactive players out of its own top lists too) and writes the top 100 for each list. The rating list only changes at the start of the month, so most days the file comes out the same and nothing gets committed. When a new month's list lands, the old ranks are kept so the table can show who moved up or down.

## Data

Ratings come from FIDE's rating lists and games from Lichess broadcasts. Nothing is stored from Chess.com.

## Credits

Chess pieces are the Chessnut set by Alexis Luengas (Apache 2.0, licence in `site/assets/pieces`). Move rules come from chess.js by Jeff Hlywa (BSD-2-Clause, licence in `site/assets/vendor`). The engine is Stockfish 19 (lite, single-threaded) as built by stockfish.js, GPL-3.0, licence in `site/assets/engine`; source at github.com/nmrugg/stockfish.js and github.com/official-stockfish/Stockfish.
