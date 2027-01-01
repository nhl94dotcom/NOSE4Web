# NOSE4Web

A web editor for NHL 94 on the Sega Genesis, NHL '94 on the SNES, and NHL '95
on the Genesis. Open a ROM in your browser, change rosters, lines, colours and game settings, and
download the result.

Everything happens in the browser tab. Your ROM is never uploaded, and no ROM
is included with this project.

## Credit

NOSE4Web is based on **NOSE, the NHL Old Skool Editor** for Windows, written by
**wboy**. Its knowledge of how these games store their data comes from NOSE's
source code and the notes distributed with it. The colour preview images are
converted from the templates NOSE ships.

Many of its Genesis hacks are the work of **smozoma** (Michael
Capewell), ported from their program
[smozROM](https://github.com/nhl94dotcom/smozROM) with their permission and
under its licence, the GNU General Public License, version 3 or later.

Its SNES editing is built on the community's SNES disassemblies:
[NHL94SNES](https://github.com/abdulahmad/NHL94SNES) by **abdulahmad**, with
**chaos**, **StaticEck**, **McMarkis** (Mhopkinsinc) and **Drezz**, and special
thanks to **smozoma** and **kingraph**; and
[NHL94SNESVault](https://github.com/Mhopkinsinc/NHL94SNESVault) by
**McMarkis** (Mhopkinsinc), whose patches are the SNES hacks. The score box
logos it can add to the original SNES game are adapted, with their permission,
from McMarkis's 32-team SNES build, and its SNES fighting is McMarkis's port of
the NHLPA 93 SNES fights, built in with their permission, as are their fix that
keeps a player hurt in a fight out for the game and their time on ice count and
Player Stats page.

Fighting on the Genesis is **chaos**'s
[fighting patch](https://github.com/Chaos81/nhl94-patches), made with
**McMarkis** and **AbdulBCRT**, under the MIT licence (Copyright (c) 2025
Chaos81). Fighting in NHL '95 is **Vancecookcobxin**'s patch, with a fix by the
NHL94 Match Viewer project.

Most of the fixes, and the tests in the game of every hack, come from the
[NHL94 Match Viewer](https://github.com/nhl94dotcom/NHL94MatchViewer) project,
which reads the game's code in the community's disassemblies, by
**abdulahmad** for the Genesis and the SNES.

The ROM bot is by NHL94 Match Viewer, built on the NHL '94 disassembly by
**Abdul Ahmad** (https://github.com/abdulahmad/NHL94Genesis). Disassembly
support: **chaos**, **StaticEck**, **McMarkis** (Mhopkinsinc) and **Drezz**.
Special thanks to **smozoma** and **kingraph**. Expert moves by **angryjay93**,
used with permission. If you post a ROM with the bot in it, please include this
credit.

The SNES ROM bot is by NHL94 Match Viewer, built on the NHL '94 SNES
disassembly by **Abdul Ahmad** (https://github.com/abdulahmad/NHL94SNES) and on
the SA-1 build of the game by **McMarkis** (Mhopkinsinc), with permission.
Disassembly support: **chaos**, **StaticEck**, **McMarkis** and **Drezz**.
Special thanks to **smozoma** and **kingraph**. If you post a ROM with the bot
in it, please include this credit.

The speed-up is by **Abdul Ahmad**, from their NHL '94 disassembly
(https://github.com/abdulahmad/NHL94Genesis). Disassembly support: **chaos**,
**StaticEck**, **McMarkis** (Mhopkinsinc) and **Drezz**. Special thanks to
**smozoma** and **kingraph**. If you post a ROM with the speed-up in it, please
include this credit.

## Licence

Copyright (C) 2026 Tickenest

NOSE4Web is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later
version.

NOSE4Web is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR
A PARTICULAR PURPOSE. See the [GNU General Public License](LICENSE) for more
details.

Versions up to and including commit `3e6174a` were released under the MIT
licence, and anyone who has one of those may go on using it on those terms.

That licence does not cover:

- the files in `public/templates`, which are derived from the game's own
  artwork by way of NOSE's preview templates;
- NOSE itself, which is wboy's work;
- chaos's fighting patch, whose code and data (in `src/core/fightdata.ts`)
  stay under its MIT licence, Copyright (c) 2025 Chaos81, given in full in that
  file;
- Vancecookcobxin's NHL '95 fighting patch (in `src/core/nhl95fightdata.ts`),
  included with credit, on terms that are theirs;
- any ROM. None is included, and you need your own.

## What it edits

- Team names, and each team's home and away colours with a live preview
- Team logos and banners, drawn pixel by pixel in the editor in the colours
  the game allows, or by exporting and importing PNG images one at a time or
  every team's at once as a zip, and banners lettered for you in the game's
  own style
- Player photos: import any image as a player's photo, or draw it; on the
  Genesis, choose which players are featured on the team setup and matchup
  screens, and on the SNES swap two players' photos
- Score box logos for the Genesis, in each team's home and away colours (the
  idea from McMarkis's 32-team SNES build)
- Head bleeding for the Genesis, after NHLPA '93: a player hurt for the game
  bleeds as they lie on the ice (on the Hacks page)
- The score box's team logos of the 32-team SNES builds: import, draw, or
  show the team's letters instead; and the same logos added to the original
  SNES game, adapted with McMarkis's permission from his 32-team build
- Players and goalies: names, jersey numbers and all attributes, with the
  overall rating shown as you edit
- Adding, deleting and reordering players, and the lines they play on, each
  position offering only the players it is for and no one on a line twice;
  and lines built from the ratings, for one team or every team, with wingers
  and defence on the side of the ice you choose by their shooting hand
- What Ron Barr says on the matchup screen, on both systems, and options for
  him to name a team before every game: the hotter one, or one picked by a coin
  flip
- The credits rolled on the title screen, and each team's organ songs, with
  MIDI files, on both systems
- The Music page: the organ songs and the game's other music, played,
  exported and replaced, a piano-roll editor for any piece's notes, and on
  the Genesis each home team's pre-game song and goal sound
- Rink colours, with each home team's own rink colours (NHL 94 Genesis) or
  crowd colours (NHL '95 and the SNES), and the rink's picture: ads on the
  boards by PNG or drawn with Edit the rink, rink themes, the benches' floor
  and the fans in the stands
- The title screen picture (Genesis), with a logo of your own; the main menu
  background (NHL 94 Genesis and the SNES); the announcer's picture (NHL 94);
  and the splash screen, the Stanley Cup screen and the side-on scoreboard
  (NHL 94 Genesis)
- Real NHL season: every team's players from any season since 1967-68,
  rated from that season's stats; and on the League page a schedule maker
- Hacks to the game itself, from smozoma's smozROM: the second-assist fix,
  bodycheck and plus-minus statistics, the improved three stars, 0 to 15
  ratings, the hot and cold bonuses and the base weight for another era (and
  smozoma's weight bug fix, kept as a legacy hack for league ROMs that have it)
- Hacks to how the game plays, from findings on the NHL94 forums: the goalie's
  range and hold time, energy and stamina, the speed burst, stopping and
  turning, and a real-time clock; and the weight bug and C-then-B fix, which
  the NHL94 Match Viewer project found mends both
- Fighting on the Genesis (chaos's patch), the SNES (McMarkis's port) and NHL
  '95 (Vancecookcobxin's patch), with options for how long fighters sit, 4 on 4
  after a fight, fight momentum, one fight a game, fights from late checks and
  instigator penalties, and on NHL 94 fight injuries
- Rules: a shootout or overtime until a goal for tied regular-season games,
  3 on 3 or 4 on 4 overtime as the NHL plays it, penalties called on either
  team during a delayed penalty (Genesis), and the injuries choices
- Energy and injury options from a community idea: hits that cost the skater
  hit energy (or energy from hits only), and knockdowns that make a later
  injury a little likelier
- NHL '94 for the SNES too: rosters, lines, team names, ratings and colours,
  the team overall the SNES shows, team and centre ice logos, name banner
  colours, the main menu's starting choices, and hacks of its own, among them
  NHL94SNESVault's fix for the SNES hot and cold bug. Spreadsheets, project
  files, trades, checking and comparing work on it as on the Genesis
- Fixes for bugs found by the
  [NHL94 Match Viewer](https://github.com/nhl94dotcom/NHL94MatchViewer)
  project: Aggression wrapping round, the comeback bonus coming at the wrong
  time, and the rocket pass (a pass timed in whole eighths of a second, rounded
  down, going nearly twice as fast as it should); a faceoff spot option, for
  the Genesis and the SNES, that holds every faceoff on one of the nine dots as
  the NHL has since 2007 (the game, like the rules of its day, often faces off
  where play stopped); a fix for the runaway skater, who now and then shoots
  off at twice top speed; and an explanation of what every rating does in play
  from the same project
- A power play and penalty kill fix, for the Genesis and the SNES: the games
  read the two team ratings from the wrong halves of their byte, and the fix
  makes them read the rosters as they were written
- Penalty shot fixes (the right penalty shot for each foul, no retakes, no
  ghost puck; on the SNES no retake after a knocked-off net or a still puck),
  options for the computer's goalie pull and the goalie's five-hole blind
  spot, and, on the SNES, NHL94SNESVault's extra attacker fix and a Y button
  fix, all tested in the game with the NHL94 Match Viewer project
- On the SNES, NHL94SNESVault's hacks for Edit Lines (any skater at any
  position, and the maximum boost of the hot and cold bug shown) and for
  pulling the goalie with L+R, and when the computer pulls its goalie;
  and each player's bodychecks given and taken, shown in Player Stats
- From the same project's readings, also tested in the game: the comeback
  bonus fix for the SNES, and options for pulled-goalie sniping (every shot
  exact while the shooter's own goalie is off the ice), the computer
  forwards' awareness slip and the always-on crowd bonus
- An option to count a goalie's stick deflections as shots on goal, which the
  game leaves out of the statistics, and on the SNES the second-assist bug fix
  as on the Genesis (from the same project)
- More fixes found by the same project or reported by league members, tested
  in the game: the one-timer assist and regained-puck assist fixes, and on the
  Genesis the repeated checks and one-timer open net fixes; on the SNES fixes
  for a one-timer or shot that never fires, for B and L / R doing nothing while
  the skater is busy, and for the goalie's poke check
- More rules: hybrid icing (both systems) and no icing within the crease
  (SNES), the injured sitting out a shootout, and how long a penalty minute and
  a fight keep a player in the box
- Time on ice: a Time On Ice page in Player Stats on both systems (the Genesis
  counts it but never showed it; on the SNES, McMarkis's count, adapted with
  their permission)
- Giveaways and takeaways, counted for each player on both systems, with each
  team's totals in Game Stats and Giveaways and Takeaways pages in Player Stats
- Clutch time (everyone on the ice a little better in the last two minutes of
  a close third period), choppy ice (the puck slowing more as a period wears
  on) and the NHL's three-round shootout, on both systems
- On every Hacks page: copy a ROM's hacks as a Discord post for a league's
  owners, and download a hack sheet that explains each of them in plain
  words; on NHL 94's (Genesis and SNES), also turn on every recommended fix at
  once, and copy the hacks of another ROM
- An intermission report of stats between periods (all three games)
- Lines in the game (NHL 94 Genesis and SNES, and NHL '95): the NLC line when
  no line is chosen, Sc1 when line changes are Off, and the line change box
  time; on the Genesis, line names; and on NHL 94 for the Genesis, holding A to
  change lines and keep the puck
- On all three games: shootout shooters from Sc1, and playoffs that start in
  round 2, for a small league
- On the SNES SA-1 builds, fixes for timing that differs from the original
  game, and for the computer's goalie standing still on pucks moving right
- Playoff draws, on-screen rule messages, period, overtime and shootout
  lengths, and the main menu's starting choices; and how many teams the menu
  offers, for a league smaller than the ROM (NHL 94, Genesis and SNES, not
  NHL '95)

It can also:

- make room for longer rosters in the original game by moving other data to
  the end of the ROM
- export everything as an Excel workbook or a set of CSV files, and import
  them again (each team's organ songs among them, by song number), and export the players file a league website takes for a new
  league
- move players between teams, keeping both teams' lines in step
- check a ROM for mistakes that cause trouble in the game, and against limits
  your league sets itself: roster sizes, rating caps, nobody on two teams
- describe the differences between two ROMs, with a summary of player moves
  and rating changes to post for a league
- find a player on any team, compare the teams' ratings (every line too),
  put two teams side by side, see how balanced the league is, give every team
  the same home and away ratings, and change one attribute for many players at
  once
- bring a team in from another ROM, or copy one team's colours and pictures to
  another
- reset any one part of a team to how it was in the ROM you opened
- trade players between teams with a preview of what the trade does, and hold
  players as free agents
- list everything changed since the ROM was opened or since a season began,
  as text to pass on, and save a team's roster as a picture
- save all your work as a project file, without the ROM, and open it again on
  another computer or over another copy of the game
- undo and redo, and keep work in progress in the browser between visits
- fit a phone or tablet as well as a monitor, with rosters shown as cards
  where a table would be too wide
- copy players, lines and playoff draws between teams, or between two ROMs
  open in separate tabs
- save your changes as an IPS patch, so they can be shared without the ROM
- set a ROM's hacks to match another ROM's, for a league that wants the same
  hacks in all its ROMs

## Supported ROMs

- NHL 94 (product code `GM T-50656 -00`)
- The 30-team hack of NHL 94 (product code `GM T-50656 -30`), and the league
  and season ROMs built on it
- 32-team ROMs of NHL 94, such as Adam Catalyst's 2025 Edition (a 30-team
  ROM's product code, known by their team table)
- [slapshot67's 34-team ROMs](https://forum.nhl94.com/index.php?/topic/39316-nhl-94-34-team-by-slapshot67/)
  of NHL 94 (product code `GM T-50656 -34`), v1.0
  (2 MB) and v1.1 (3 MB, with room for fighting and the ROM bot)
- Hacks of either that put fewer skaters on the ice (3 on 3, 2 on 2, 1 on 1)
- Either of them set up with smozROM for 0 to 15 ratings or for another era's
  player weights (product codes `GM T-50656 -0A` to `-3Z` and `-F0A` to
  `-F3Z`)
- NHL 94: EVO, known by the name in its header: rosters, lines, team names,
  colours and logos. Its game settings and banners are left alone, and its
  attributes are edited as the values stored.

- NHL '94 for the SNES, the original game and league ROMs built on it:
  rosters, lines, team names, ratings and colours, the team overall the SNES
  shows, team logos and centre ice logos, the rink's colours (on the rink
  drawn from the ROM), the game settings (clock, penalty messages, playoff
  draws and the main menu's starting choices), and hacks.
- SNES ROMs rebuilt with another number of teams or with their data in new
  places, such as one with all 32 of today's NHL teams, its later builds for
  the SA-1 chip among them: the editor follows the game's code to the teams,
  colours, logos, rink, settings and menu (with the Fighting line these
  builds add), and to the code the hacks change, which are put in with that
  ROM's addresses.
- NHL '95 for the Genesis (product code `GM T-50856 -00`), the original game and
  league ROMs built on it, such as the WN95HL's 34-team ROMs (`GM T-50856 -34`):
  rosters, lines, team names, team and rink colours, the menu logos, banners
  and centre ice logos, playoff draws, period lengths, rules, the main menu's
  starting choices, its own Hacks page (fighting among them), organ songs,
  game music, pre-game songs and goal sounds, the rink's picture and the fans
  in the stands, the title screen picture, and the editor's other tools. Some
  of NHL 94's options do not fit NHL '95 and are not offered for it.

Genesis `.bin`, `.smd`, `.md` and `.gen` files can be opened, and are downloaded as `.bin`.
SNES `.smc` and `.sfc` files can be opened, with or without a copier header,
and are downloaded as `.smc` of the same kind.

## Running it yourself

You need [Node.js](https://nodejs.org) 22.12 or later (24 is what the site is
built with).

```
npm install
npm run dev
```

Then open the address it prints. Other commands:

| Command | What it does |
|---|---|
| `npm test` | Runs the automated tests of the editor's logic |
| `npm run test:browser` | Opens the built site in a real browser and uses it |
| `npm run build` | Builds the site into `dist` |
| `npm run lint` | Checks the code for common mistakes |
| `npm run verify` | Checks the last commit as GitHub will: a fresh copy with no ROMs, then the lint, the tests, the build and the browser tests; then both sets of tests again in a fresh copy with your ROMs, where you have them (`npm run verify -- --no-roms` leaves that out) |

The browser tests need a one-off download of the browser they drive:

```
npx playwright install chromium
```

Like the other tests, most of them need your own ROM and skip themselves
without it.

### Tests that need a ROM

Most tests check the editor against a real ROM, and skip themselves when it is
missing. To run them, put your own copy of the NHL 94 ROM, named `nhl94.bin`,
in the folder *above* this project. ROM files are ignored by git, so they
cannot be committed by accident.

To also run the tests for a 30-team ROM, put the ROM in the same folder and
name it in a file called `tests/local.json`, which git also ignores:

```json
{ "league30Rom": "my-league.bin" }
```

Those tests were written against one particular league ROM and check some of
its contents, so a different 30-team ROM will fail a few of them.

Any other ROMs you have can be listed too. Each is opened, rebuilt, checked,
and put through the spreadsheet files and the picture handling, to confirm the
editor reads it and gives back exactly what it was given:

```json
{ "league30Rom": "my-league.bin", "otherRoms": ["a-hack.bin", "another.bin"] }
```

The SNES tests use the original SNES game, named `NHL94.smc`, in the same
folder, and any SNES league ROMs listed as `"snesRoms"` in `tests/local.json`.
The NHL '95 tests use the original game at `NHL95/NHL_95.bin` in that folder,
and any NHL '95 league ROMs listed as `"nhl95Roms"`, by their path from it.

## How the code is laid out

- `src/core` reads and writes the ROM and knows nothing about the page. Start
  with `rom.ts` (opening and building a ROM) and `team.ts` (the team data).
- `src/*.tsx` is the page itself, built with React.
- `tests` holds the tests of the logic, and `e2e` the browser tests.
- `scripts/convert-templates.mjs` converts NOSE's preview bitmaps into the
  files in `public/templates`. It only needs running again if those change.
