# NOSE4Web ROM knowledge: a reference for LLMs

## 1. What this is and how to use it

NOSE4Web is a browser ROM editor for three hockey games: **NHL 94 (Sega Genesis)**, **NHL '94 (SNES)** and
**NHL '95 (Sega Genesis)**. This file is a map of what the code knows about those ROMs, written for another LLM
that is helping someone build features in a *different* program (the first readers work on their own NHL '95
editor). It points you at the right files and gives the facts you need to write your own code.

How to use it:

1. Read sections 1 to 4 (purpose, licence, repo map, conventions). They apply to every game.
2. Find your feature in the status table (section 20). If "Documented here" says yes, read that feature section.
3. Then read the files and tests the section cites. The code is the authority; this document is a guide to it.

Detailed feature sections are added one feature and one game at a time. Today there are fifteen. NHL '95: fighting (5),
organ/team songs (6), logos and banners (7), overtime and shootouts (8), fixes ported from NHL 94 and organ after a
pause (9), a room and RAM map (10), NHL 94's settings and Any skater at any position (11), and its game music (13).
NHL 94 Genesis: game music (12), in-game banner colours (15). NHL '94 SNES: game music and the real-sample player (14). Both: giveaways and takeaways (16). NHL 94 Genesis and SNES: blocked shots (17).
All three games: the Real NHL season page (18). NHL 94 Genesis: the Stanley Cup screen (19). Everything else is listed
in section 20 with its files only.

Notation: `$XXXXXX` is a ROM offset (file offset in a headerless `.bin`, which is also the 68000 address for
these 2 MB-or-smaller cartridges); `$FFxxxx` is 68000 RAM. "(inferred)" marks a statement that is my reading,
not something the code or its comments state outright.

## 2. Licence

- NOSE4Web is **GPL-3.0-or-later** (README.md "Licence", LICENSE). Copying NOSE4Web's code into another
  program brings the GPL's obligations with it.
- Using the **facts** documented here (addresses, byte values, data formats) to write your own code is the
  intended use of this guide.
- Third-party parts keep their own terms:
  - chaos's NHL 94 Genesis fighting patch (`src/core/fightdata.ts`) is under the **MIT** licence,
    Copyright (c) 2025 Chaos81 (README.md).
  - The NHL '95 fighting patch is **Vancecookcobxin's** (`src/core/nhl95fightdata.ts`), supplied to NOSE4Web by
    the WN95HL commissioner and included with credit to him. Its terms are his (README.md's licence list); anyone
    reusing the patch should have his OK.
  - Many NHL 94 Genesis hacks are ported from smozoma's smozROM (GPL v3 or later); SNES hacks are McMarkis's
    (README.md).
- No ROM is included or may be distributed. You need your own.

This is a summary of the repo's own statements, not legal advice.

## 3. Repo map

All game logic is in `src/core` (no UI). Pages are `src/*.tsx`. Tests are `tests/*.test.ts(x)` and need the
ROMs on disk (see 4.1); they are skipped without them.

### Shared by all three games

| File | Holds |
|---|---|
| `src/core/games.ts` | `GameConfig` per game (offsets, team table, menu pointers, graphics pointers); `NHL94`, `NHL94_30_TEAMS`, `NHL94_EVO`, `NHL94_SNES`, `NHL95`, `NHL95_34_TEAMS`; `findGame` (detection by header product code). |
| `src/core/rom.ts` | `openRom` (SMD to BIN, game detection, `disableSelfCheck`, parse teams, read team songs), `buildRom` (write teams, songs, settings, graphics, header ROM end `$1A4` and header checksum `$18E`), `buildPatch` (IPS). |
| `src/core/space.ts` | Free room: `claimSpace`, `claimBeforeTail`, `claimSpace95`, `releaseSpace`, `NHL95_FIGHT_ROOM`, `LARGEST_ROM` (2 MB). |
| `src/core/team.ts` | Genesis team block layout (palette, team bytes, goalie bytes, lines, roster, names); used by NHL 94 and NHL '95. |
| `src/core/attributes.ts`, `rating.ts`, `lines.ts`, `roster.ts` | What each stored rating value means; overall rating; line positions; roster limits. |
| `src/core/settings.ts` | Game-wide data outside team blocks: playoff draws, rules text, period lengths, menu defaults (Genesis). |
| `src/core/bytes.ts`, `ips.ts`, `csv.ts`, `workbook.ts`, `projectfile.ts` | Big-endian helpers, IPS, spreadsheets, project files. |

### NHL 94 Genesis

| File | Holds |
|---|---|
| `src/core/hacks.ts` | All NHL 94 Genesis code hacks; also the shared hook helpers `Hook`, `hooked`, `writeHook`, `hookedFix`, `switchPart`, `numberPart`. |
| `src/core/fight.ts`, `fightdata.ts` | chaos's fighting patch (MIT). |
| `src/core/genesismusic.ts`, `teamsongs.ts` | Organ song streams, MIDI in/out (`readMidi`, `songToMidi`); team song table (shared with NHL '95). |
| `src/core/graphics.ts`, `pictureset.ts`, `lettering.ts`, `paint.ts` | Team logos (centre ice, menu), banners, image import/export. |
| `src/core/photos.ts`, `genesisscorelogos.ts`, `genesisblood.ts`, `splash.ts`, `menupicture.ts`, `cupscreen.ts`, `playofftree.ts`, `titlepicture.ts`, `announcer.ts`, `credits.ts`, `scouting.ts` | Player photos, score box logos, head bleeding, splash screen, menu picture, Stanley Cup screen, title picture, announcer, credits, scouting text. |
| Pages | `HacksPage.tsx`, `PicturesPage.tsx`, `GraphicsEditor.tsx`, `OrganSongsSection.tsx`, `TeamSongsSection.tsx`, `SettingsEditor.tsx`. |

### NHL '94 SNES

| File | Holds |
|---|---|
| `src/core/snes.ts` | SNES ROM layout, team table search, checksum (`fixSnesChecksum`), the 32-team / SA-1 builds. |
| `src/core/snesteam.ts`, `snessettings.ts`, `snesmenu.ts`, `snesplacenames.ts`, `snesrink.ts` | Team blocks, settings, Game Setup menu, place names, rink colours. |
| `src/core/sneshacks.ts`, `snesfight.ts`, `snesfightdata.ts` | SNES hacks (McMarkis's NHL94SNESVault patches and others); McMarkis's fighting. |
| `src/core/snespictures.ts`, `huffman.ts`, `lz.ts`, `snesblock*.ts`, `snesscore*.ts`, `snesphotos.ts` | Packed pictures (EA Huffman, LZ), name blocks, score logos, photos. A team's photo colours 1-12 are skin and hair browns, 13-15 its uniform's: images are matched to the browns by brightness (`tonedPhoto`, `photos.ts`), since a match by colour with dithering turns grey, bluish or dark faces into black and white dots. |
| `src/core/snesmusic.ts`, `snessongs.ts` | SNES songs and MIDI; team song table. |
| Pages | `SnesHacksPage.tsx`, `SnesPicturesEditor.tsx`, `SnesRinkEditor.tsx`, `SnesPhotosEditor.tsx`, etc. |

### NHL '95 Genesis

| File | Holds |
|---|---|
| `src/core/games.ts` (`NHL95`, `NHL95_34_TEAMS`) | Product codes `GM T-50856 -00` (retail) and `GM T-50856 -34` (WN95HL 34-team ROMs); self-check call at `$692`; team table `$772`; menu, period-length, rules, graphics pointers; attribute kinds (`handedFighting93`, `stickHandling95`). |
| `src/core/nhl95hacks.ts` | Every NHL '95 option: detect (`detectNhl95Hacks`), apply (`applyNhl95Hacks`), titles, texts, page sections; `placeCode` (uses `claimSpace95`). |
| `src/core/nhl95fightdata.ts` | Vancecookcobxin's fighting patch data: 13 hooks, the code block at `$1E0000`. |
| `src/core/nhl95music.ts` | SoundBanks reader, song stream reader/writer, NOSE4Web's override bank for new songs. |
| `src/core/teamsongs.ts` | Team song table (`findSongTable`, `readTeamSongs`, `writeTeamSongs`), slot meanings (`SONG_SLOTS`), `NHL95_SONG_NAMES`, `NHL95_SONGS`. |
| `src/core/genesismusic.ts` | MIDI reading/writing and note planning (`planOrganNotes`) reused by NHL '95. |
| Pages | `src/Nhl95HacksPage.tsx` (option texts, "Tested" / "Not yet tested" lines), `src/OrganSongsSection.tsx`, `src/TeamSongsSection.tsx`, `src/HelpPage.tsx` (section `help-nhl95`). |
| Tests | `tests/nhl95hacks.test.ts` (incl. fighting vs. the patch's own IPS), `tests/nhl95settings.test.ts`, `tests/nhl95music.test.ts`, `tests/songtables.test.ts`, `tests/teamsongs.test.ts`, `tests/nhl95.test.tsx`, `tests/nhl95logos.test.ts`, `tests/nhl95banners.test.ts`, `tests/nhl95cross.test.ts`, `tests/space.test.ts`. |

## 4. Conventions

### 4.1 Supported ROMs

- Detection is by the header product code at `$180` (14 chars), via `findGame` (`games.ts`). NHL '95:
  `GM T-50856 -00` (retail USA) and `GM T-50856 -34` (the WN95HL's 34-team league ROMs). NHL 94 Genesis uses
  `GM T-50656 ...` with smozROM's marks; the SNES game is found by its team table (`snes.ts`).
- **NHL 94 with 34 teams** (`NHL94_34_TEAMS`; slapshot67's template, read 2026-12-29; MV-confirmed in the game 2026-12-29 on
  8E480C7B, BFD7C508, 1D221D9B and BD33B77C, with the bot, speed-up, fighting, QR code and playoff totals):
  `GM T-50656 -34`, v1.0 (2 MB, CRC32 CC0ED570) and v1.1 (3 MB, 9060BA0E). Built on the 30-team ROM.
  - The 4 is where smozROM's base weight letter goes. A base weight other than 140 puts its letter there (`-3V`), so a
    `-3x` ROM whose team table (`$30E`) has four more laid-out teams at 30-33 is a 34-team one (`laterTeams`).
  - The banners' maps say 60 rows (30 teams) and have 68; the game goes by the team, so `withLaterRows`
    (`graphics.ts`) reads the rest where they are more of the same map. The number in the ROM is left.
  - v1.0's team data runs to `$1FC7F2`, over `$1F9A00`: no fighting patch, and no 38 KB for the ROM bot.
  - v1.1 has chaos's 94_expand (save memory switching) byte for byte: `$1F9A00` and its three jumps (`$1A050`,
    `$1A1E4`, `$1A244`). `fightState` reads that as no fighting; the patch goes in over it, and `withoutFight` leaves it
    in any ROM that stays past 2 MB. Its logos and banners are at `$20A880`-`$222EB2`, clear of the patch and its menu.
  - The computer's goalie pull (`$F758`) has `cmp #1`: only when exactly one behind (`PULL_ONE_BEHIND`), kept unless the
    fix goes over it.
  - **Save memory holds 28 teams** (Match Viewer, 2026-12-29; the ROMs' own). The offset table at `$F9CA4` has 28 words
    (`$1A` apart, the last `$2BE`); past it are `$2D8` and the code after. With User Records on, team 28's player
    records go over the crowd records of teams 0-6, team 32's over the player records of 9 and 10, teams 29-31 and 33
    point outside the save memory, and the crowd records of 28-33 go over user records 0-5; the checksum stays good.
    Every 30-team ROM on the maintainer's machine has the same table. CDL Season 12 in the game (Match Viewer): team
    28's players go over the crowd records of teams 0-2, the crowd records of 28 and 29 over user records 0 and 1, and
    team 29's Player Cards stop with ADDRESS ERROR; but its Game Setup, as most leagues', does not offer those teams.
    The option `teamRecords` (MV-confirmed in the game 2026-12-29, 8416DA7B, B035C36B, E0435E60, A857C2FA and
    B042F989: every save byte after each game, saves moved both ways, playoffs; `docs/asm/teamrecords68k.asm`) moves
    nothing: teams 28-33 get the unused bytes after the name log, player records at `$E20-$108F` and crowd records at
    `$1090-$10EF`, so a save carries over both ways. PlayerRecordIO (`$F9BA6`) gets a table of 34 words, CrowdRecordIO
    (`$F9BF0`) its base from code, and the loops at `$FBA76` (WriteNameRecord) and `$FEC5E` (GetLeagueCrowdRecord) go
    through 34 teams, skipping what lies between. With fewer teams the extra records are 0, so one version fits all.
    The save bytes `$10F0-$1BFF` stay free. A name replaced on a ROM without the option stays in the records of 28-33.
  - **Player records hidden in both 34-team ROMs** (Match Viewer, 2026-12-29; the ROMs' own): Player Cards' team loads
    are zeroed (`$FA49C`, `$FA4A8`: `0000` for `3238`), so every team shows team 8's records, and Game Setup's cards have
    no record lines (`$F8A8E`, `$F8B0C`, `$F8B42`: `20B9` for `4EB9`; `$F8AB0` and `$F8B2C`: NOPs for `4EB9 000F98C6` and
    `4EB9 000F9AAC`). The original bytes put both right, but only with `teamRecords` on (tested by Match Viewer): without
    it those screens crash for some of teams 28-33. So `teamRecords` puts them back where all seven are hidden, with
    `CARD` after its code, and hides them again when it is taken out (MV-confirmed in the game 2026-12-29, 70A07E67,
    7FE05883 with `cardStats`, and 2B6D65A7: every card of all 34 teams, User Records off, and no save memory). On with the cards still hidden is the version live on 2026-12-29 (`teamRecordsOutdated`).
  - The other games' draw marks teams in 32 bits, so 32 shares a mark with 0 and 33 with 1: never both in it. Harmless.
  - Teams 30-33 are in one of the 32 playoff draws only, so new playoffs with any of them have the same bracket.
- **NHL 94 with 32 teams** (`NHL94_32_TEAMS`, 2027-01-01; read from Adam Catalyst's 2025 Edition v3.9, CRC32 2A0216D0,
  2 MB; its notes credit slapshot67 with the 30 to 32 team structure; MV-confirmed in the game 2027-01-01 on
  AA3B3C42 and 7DE4305D: teams 30 and 31 home and away, every save byte for teams 28-31, playoffs to the Cup, all 26 stats
  pages on its 320-pixel display, no RAM clash, fights). The product code is a
  30-team ROM's (`GM T-50656-F3V` here), so `laterTeams` counts the laid-out teams past 30 in the table at `$30E`: 2 or 3
  make a 32-team ROM, 4 a 34-team one. In that ROM:
  - Free room is `$1F9174`-`$1FF31F`; its own code (`$1FF320`, `$1FF350`, `$1FF800`, `$1FF900`, `$1FF91C`, `$1FFB20`,
    `$1FFEA0`) and colours run to 2 MB, so `claimSpace` finds nothing at the end and falls back to `claimInside94` (4.5).
  - Two sets of in-game banners, the same pictures with the same map: `$1DD366`, drawn in games in the arena's colours
    (read at `$16D28` setupTeamBlocksMap, and `$17BA0`, which nothing calls), and `$1F3366`, drawn by the playoff tree
    alone (`$11F26` AddTeamBlock, `$17674` PlayoffScreen_doteam) in row 1 of its background's palette (`$54E24`), which
    is not a copy of the arena's here. `graphics.ts` `treeBanners`: where the tree's two places agree on another block
    with the same map, the two are written as one (`writeBanners`, one map for both, so a tile number is shared only
    where both sets are alike there), and both maps move with their teams. A changed banner's colours go to the nearest
    of the tree's (`forPlayoffTree`); that gives the ROM's own tree banners exactly for 26 of its 32 teams, the other
    six (6, 15, 22, 23, 27, 31) having colours picked by hand, so a team whose banner is unchanged keeps its tree banner.
    Where the maps differ, the in-game banners are shown only and teams do not move, as before 2027-01-01.
    Its own added code and its changes to the game's hold nothing by team number (2027-01-01).
    MV-confirmed in the game 2027-01-01: new banners in games and on the playoff tree (E6378056), all 32 teams in
    reverse order (1E7DC959), and both with the recommended fixes, User Records, speed-up and Fighting (C0304DE7).
  - Game Setup's two banners, HOME (`$1D230A`) and VISITOR (`$1D2BD8`), are one picture each for all 32 teams (22 tiles,
    every team's map rows alike), so `bannerSharedWith` gives every team: the page does not letter them, and importing
    one changes it for all. There is no room in the ROM to give each team its own.
  - Its pause menu has code of its own (`$7D1A` is `jsr $1FF900`), so the shot map goes only in the intermission menu.
  - Bytes `detectHacks` does not know, left alone: the overall rating's formula, the three stars' and the goalie pull's.
  - Player records are as in the 34-team ROMs but with other bytes (`4E71` at `$F8A8E`, `$F8B0C`, `$F8B42`; also `0000`
    for `3238` at `$FA5F2`, `$FA5FE`): gone from Game Setup's cards, while Player Cards shows team 8's player records and
    team 11's team records for every team (Match Viewer, 2027-01-01). `teamRecords` puts the original bytes back in all nine places, with
    `CRD9` after its code (`TEAM_RECORDS_CARDS_32`); MV-confirmed in the game 2027-01-01 on 59401FF6 and
    835624BA (records set and none, User Records off, a save carried over). Game Setup's cards then have the player's
    name on the top line, with room for the record lines under it.
- The tests look for ROMs one folder above the repo: NHL '95 at `NHL95/NHL_95.bin`, league ROMs listed in
  `tests/local.json` as `nhl95Roms` (on the maintainer's machine: `NHL95/W18.bin` and `NHL95/W18p.bin`, the
  WN95HL's Season 18 ROMs). README.md "tests" section.
- Never distribute ROMs.

### 4.2 Opening a ROM

`openRom` (`rom.ts`) converts SMD to BIN, then `disableSelfCheck`: the `jsr` at `checksumCallOffset - 2` is
replaced by three NOPs and the checksum routine (starting `$700091C8`) is turned into an endless loop and
cleared. If the call is already NOPs (as in the 34-team ROMs, per `games.ts`), it is left alone. `buildRom`
writes the header ROM-end long at `$1A4` and the header checksum at `$18E`.

### 4.3 Finding things: fixed offsets and patterns

- **Fixed offsets** come from `GameConfig` (`games.ts`) and constants in each hack. Each hack checks that the
  bytes at its offset are either the original game's or its own before touching them.
- **Patterns**: where league ROMs move things, the code searches for an instruction sequence and reads its
  operand. Examples: the team song table (`findSongTable`, `teamsongs.ts`: `movea.l #TeamSongs,a0 / movea.l
  #RandomSongs,a1 / move.w (HmTeam).w,d0 / mulu.w #6,d0`); `SndFindBankItem`'s `lea` (`nhl95music.ts`, `FIND`);
  graphics pointers checked against an expected opcode (`pointerOpcode` in `games.ts`).
- Many hacks also check surrounding bytes (`*_AROUND` constants in `nhl95hacks.ts`) so a ROM with different code
  there reads as "unknown".

### 4.4 Hooks

- A hook replaces an instruction (or several) with `jsr target` (`$4EB9` + 32-bit address) and pads the rest of
  the replaced bytes with NOPs (`$4E71`). `writeHook` / `hooked` in `hacks.ts`. Added code usually ends by
  re-running the replaced instructions, then `rts`.
- `hookedFix(hook, code, edits, placeCode)` (`hacks.ts`) builds an on/off part: detect (original bytes and
  original edits = off; hook to exactly `code` and hacked edits = on; else unknown), remove (erase the code,
  restore bytes), apply (place code, write the hook, write edits).
- The NHL '95 fighting patch uses its own fixed hooks (`jsr`/`jmp` into `$1E0000`), not `writeHook`; see 5.

### 4.5 Where added code goes

- `claimSpace` (`space.ts`): after the last non-`$FF` byte, word-aligned, with a 4-byte gap; it may grow a
  512 KB/1 MB ROM by doubling, never past 2 MB (`LARGEST_ROM`; save RAM is at `$200001`). NOSE's end mark
  `$60 $FE` is kept (`keepMark`).
- `claimBeforeTail`: the WN95HL's NHL '95 ROMs keep data (tiles and text) at the very end, so room is taken at the
  start of the last run of at least `$4000` unused bytes before that tail.
- `claimInside94` (2027-01-01): `claimSpace`'s last resort in a 2 MB or 3 MB NHL 94 Genesis ROM: the start of the last run
  of at least `$1000` unused bytes from `$1F9C00` to 2 MB (past the fighting patch's `$1F9A00`, so fighting can still go
  in), and never within `$1000` after a team's address, which is that team's own room.
- `claimSpace95`: `claimSpace`, falling back to `claimBeforeTail`, but **never over `NHL95_FIGHT_ROOM`
  (`$1E0000`-`$1E0F4C`)** while that room is unused, so fighting can always be added later.
- `releaseSpace` gives room back; room freed in the middle is tagged `NOSEFREE` + start address.
- End tag (2026-12-22): data whose last bytes are `$FF` (a `$FFFF` table entry, tiles in colour 15) looked like
  room, so the next claim overwrote it. Where NOSE's end mark does not follow the room (league ROMs without it), the
  editor's data claims (`ended`, default when `keepMark` is false) are followed by `N4ND` (`4E 34 4E 44`).
  `releaseSpace` takes the tag with the room (`endAfter`, which looks up to 64 unused bytes past the data's end,
  as some claim a little more than they write). Hack code (`keepMark` true) has none: it lies where smozROM puts
  it and is erased by its own length. Room claimed before 2026-12-22 has no tag and is freed as before. NHL '95's
  data claims (goal sounds, crowd colours, pre-game songs, title picture) use `claimData95`, which tags too (W18 has
  no end mark; its room is before the league's own data at the end, `claimBeforeTail`).
- Room freed so that open room follows it takes back room freed just before it (a `NOSEFREE` tag ending at its start,
  or up to GAP + 1 bytes before): before W18's end data a tag used to stay once the thing after it was freed too.
- `shrinkSpace(rom, newEnd, oldEnd)`: a smaller picture put in a larger one's room (splash, Game Setup background,
  side-on scoreboard) gives the rest back, its end tag moved after it.

### 4.6 Detecting options

Every option reads as **off** (original bytes), **on** (exactly the hack's bytes) or **unknown** (anything
else). Unknown options are listed in `Nhl95HackState.unknown`, shown on the page, and never changed
(`applyNhl95Hacks` throws if asked to change one).

### 4.7 Applying

`applyNhl95Hacks` (`nhl95hacks.ts`), like NHL 94's: detect current choices, merge the wanted ones, then **remove
every known option, then apply every wanted one**, in a fixed step order, on a copy of the ROM. Removing and then
re-applying the same choices gives the same bytes; the tests check that turning everything off gives back the
original ROM byte for byte (`expectSameBytes`).

Project files (`projectfile.ts`) keep `nhl95Hacks` (`detectNhl95Hacks(...).choices`) and `nhl95Unknown` (its
`unknown`: hacks whose choices are only the defaults). Opened over another ROM, the hacks in `nhl95Unknown` are left
out (older files without it: all are put in, as before), and a value out of its range or not one of its choices
(`nhl95BadValue`) is left out with a note; the rest go in through `applyNhl95Hacks`.

## 5. NHL '95: fighting

### What it does (for the player)

A hard check between two players with Fighting ratings can start a fight, more often as a game gets rougher.
To start one a player needs a Fighting value of 71 or more (42 in Arcade Mode), his opponent 14 or more. They
trade punches (C high, B low, A grab) until one goes down; both get five minutes. Game Setup gets a Fighting row:
Off, On, On - Arcade Mode. (`Nhl95HacksPage.tsx`, `MORE.fighting`; `NHL95_HACK_TEXTS.fighting`.)

NOSE4Web options: `fighting` (on/off), and the power-on setting as `fightingOff` / `fightingArcade` (default On).

### Origin and credit

Vancecookcobxin's fighting patch for NHL '95 (FIGHTING_ROM_PATCH.md, a port of the NHL 2026 - 94 Edition's fight
engine; it brings back EA's unused fight frames). NOSE4Web's data is taken from the patch's IPS for the original
game (`nhl95_fighting.ips`) where it differs from that ROM, minus the header checksum and the original game's own
ROM check sum. The NHL94 Match Viewer project found and fixed a bug in it (below). (`nhl95fightdata.ts` header,
`nhl95hacks.ts` "fighting" comment.)

### Where it lives

- **RAM**: Fighting setting at `$FFCC63` (the row's word at `$FFCC62`); the engine's RAM at `$FFE800`
  (`nhl95hacks.ts` comments). Other NOSE4Web NHL '95 code avoids it: `$FFF000`-`$FFF6CF` season shootout,
  `$FFF700` injury counts, `$FFF800` organ, `$FFEA00` giveaways (comment above `COUNT_OF_A2_95`).
- **Code block**: `FIGHT95_AT = $1E0000`, `FIGHT95_BLOCK`, `$F4C` bytes, so `$1E0000`-`$1E0F4B`. It must be at
  that address: its jumps and pointers are absolute. It is free in retail, the 34-team and the WN95HL ROMs.
- **Game Setup tables inside the block**: `FIGHT95_CHOICES_AT = $1E0E70` (choices per row: 8 copied from the
  ROM's `$85EAA`, then the Fighting row's 3) and `FIGHT95_LABELS_AT = $1E0E7A` (16-byte row labels: 8 copied
  from the ROM's `$86BE8`, then "Fighting"). `fightCode` does the copying, as the patch's own build does.
- **Power-on setting**: `setup_defaults` at `$1E0E2E` calls the game's own defaults then `move.w #1,($FFCC62).w`
  (`31FC 0001 CC62` at `$1E0E34`). The immediate word at `FIGHT_START_AT = $1E0E36` is `0` Off, `1` On, `2`
  On - Arcade Mode.
- **The 13 hooks** (`FIGHT95_HOOKS`, whole instructions; original -> patched):

| Address | Original | Patched |
|---|---|---|
| `$00074C` | `4EB9 0008 66DE` | `4EB9 001E 0E2E` (jsr setup_defaults) |
| `$00A24E` | `BCFC BC1E 6600 0006` | `4EF9 001E 0D20 4E71` |
| `$00A536` | `4A6B 0058 6600 0010` | `4EF9 001E 006C 4E71` |
| `$07AC92` | `6100 1768 6100 00B8` | `4EB9 001E 02DA 4E71` |
| `$07FD84` | `302B 0036 4241` | `4EF9 001E 061C` |
| `$084002` | `3A38 B3C2 BA6B 0052` | `4EF9 001E 0A9C 4E71` |
| `$085EB2` | `227C 0008 5EAA` | `227C 001E 0E70` (choices table) |
| `$085ED4` | `227C 0008 5EAA` | `227C 001E 0E70` (choices table) |
| `$085F36` | `0008` | `0009` (9 rows, inferred) |
| `$0864BA` | `227C 0008 6C68 D2F1 2000` | `4EB9 001E 0E58 4E71 4E71` |
| `$0865D2` | `227C 0008 6BE8` | `227C 001E 0E7A` (labels table) |
| `$08675E` | `11F8 CC5D D289` | `4EB9 001E 0E3C` |
| `$0868E8` | `11E9 0007 CC5D` | `4EB9 001E 0E4A` |

- **ROM check sum**: the patch's IPS also writes `$1A72DC` (the original game's own ROM check sum) and the header
  checksum `$18E`. NOSE4Web skips both: its self-check is already off (4.2), and `buildRom` writes `$18E`
  (`tests/nhl95hacks.test.ts`, "puts the fighting patch into %s as its own IPS patch does").

### Match Viewer's d1/d2 fix

The willingness test builds the opponent's hits term in `d1` (-2 x his hits), then calls the routine at
`$1E04D2` (8 or 16 by period length), which loads the period length into `d1` and overwrites it. Result: on 5-
and 10-minute periods no fight could ever start; on 20-minute periods hits played no part. The fix makes that
routine use `d2`, which neither caller has live (`FIGHT_FIX`, `nhl95hacks.ts`):

| Address | Original | Fixed |
|---|---|---|
| `$1E04D2` | `3238` (move.w (PeriodLength).w,d1) | `3438` (,d2) |
| `$1E04D6` | `0C41` (cmpi.w #$4B0,d1) | `0C42` |
| `$1E04E0` | `0C41` (cmpi.w #$1A4,d1) | `0C42` |
| `$1E04EA` | `0C41` (cmpi.w #$78,d1) | `0C42` |

### Applying and removing

- `applyFight`: every byte of `$1E0000`-`$1E0F4B` must be `$FF`, else it throws ("Fighting needs a part of the
  ROM that this ROM already uses..."). Writes `fightCode(rom, fixed=true, start)`, then the 13 patched hooks.
- `removeFight`: restores the 13 original hooks and fills the block with `$FF`.
- `fightingOff` / `fightingArcade` need `fighting`; only one of them at a time (`applyNhl95Hacks` checks).

### Detecting

`fightMode` (`nhl95hacks.ts`):

- ROM shorter than the block's end: unknown.
- All 13 hooks original: off (`null`).
- Not all 13 patched: unknown.
- Hooks patched and the block equals the **unfixed** patch (`fightUnfixed`, i.e. a ROM made with the patch's own
  IPS): reads as **on, start On**. When the hacks are next applied with fighting on, it is re-applied with the
  fix (`applyNhl95Hacks` pushes `fighting` into the change list).
- Otherwise the block must equal the fixed code except the start word; the start word must be 0, 1 or 2. The 6
  bytes at `$1E0980` (the knockout's `move.w #$FFFF,$44(a3)`, `FIGHT95_WINNER_AT`) are skipped too when they are
  fight momentum's jsr to its code (`momentumWinnerHooked`; section 11), and so are one fight a game's two jsrs
  (`onceHookedPlaces95`) and the branches at `$1E0562` and `$1E0570` (`INSTIGATOR_SITES95`) or the jsr at `$1E055E`
  (`instigatorAfter95`) when instigator penalties has changed them.

### Interactions

- `claimSpace95` keeps `$1E0000`-`$1E0F4C` free while unused, so other code never blocks fighting (4.5).
- **Extra period length** (`fourthPeriodOvertime`): raises the Per. Length row's choice count at `$85EAD`
  and `$8F786`, and, when fighting is in, the patch's copy at `$1E0E73` (`OT4_FIGHT_COUNT95`,
  `setPeriodChoices95`), which the patch's menu reads. It is applied after fighting for that reason.
- **Fighting penalty time** (`fightSeconds`): hooks `$89448` (`3582 0068 0242 EFFF`); its code tests the penalty
  byte for `$26` and `$28` (`fightTimeCode95`): NHL '95's penalty list has `$26` "Fighting" and `$28`
  "Fighting *" (5 minutes), the two the patch logs (read from the NHL '95 disassembly); `$2A`, the instigator's
  2 minutes, is left alone.
- **Ratings**: Fighting shares a nibble with the shooting hand (`handedFighting93`, player attribute 8 of 14 in
  `NHL95.playerAttributeKinds`; an **odd** value is a left-handed shot, the reverse of NHL 94). Shown fighting
  is `[0,14,28,42,57,71,85,100][value >> 1]` (`attributes.ts`). In the ROM each player record is the name text,
  a jersey byte, then 7 bytes of 14 nibbles (`team.ts`, `parseTeams`), so this is the low nibble of the 4th
  attribute byte (inferred from that loop). In RAM during play the NHL94 Match Viewer project found the player's
  Fighting rating at player struct `+$74` (the Handed/Fighting nibble) and aggressiveness at `+$73`; NOSE4Web's
  code does not use those offsets.
- The WN95HL's Season 18 ROM rates no one for fighting, so nobody fights until ratings are raised
  (`Nhl95HacksPage.tsx`, HelpPage).

### Gotchas

- The block is position-dependent; you cannot relocate it.
- An IPS-patched ROM is unfixed; treat it as "on" and upgrade it, don't call it unknown.
- The choices/labels copies must come from the target ROM's own `$85EAA` / `$86BE8`, not from retail.
- If you change a Game Setup choice count, change the patch's copy too (the `$1E0E73` case).

### Files and tests

`src/core/nhl95fightdata.ts`; `src/core/nhl95hacks.ts` (section "fighting", `fightCode`, `fightMode`,
`applyFight`, `removeFight`, `setPeriodChoices95`, `fightSeconds95`); `tests/nhl95hacks.test.ts` (compares with
`nhl95_fighting.ips` and `w18_fighting.ips` where present); `tests/nhl95settings.test.ts` ("keeps the extra
period length's count in the fighting patch's copy").

### Status

Tested in the game by the NHL94 Match Viewer project (`Nhl95HacksPage.tsx`: `fighting` and `fightingOff` end
with `TESTED`). `fightSeconds` is now tested too (it ends with `SETTING_TESTED`; it is not in `NOT_YET`); see section 11.
(Corrected: this line used to say `fightSeconds` was not yet tested.)

## 6. NHL '95: organ songs and team songs

### What it does (for the player)

Each team has six organ song slots. NOSE4Web lets you play any of the 36 organ songs, export it as MIDI, replace
it with a MIDI file (organ only, at most 7 notes at once) and restore the original; and choose each team's six
songs. (`OrganSongsSection.tsx`, `TeamSongsSection.tsx`.)

### Origin and credit

The sound driver format comes from the NHL95Genesis disassembly; "every part of it confirmed in the game by the
NHL94 Match Viewer project" (`nhl95music.ts` header). Song names come from the NHL 94 forum list by Jkline3 and
Tony Ouradnik, mapped to NHL '95 by matching notes (`teamsongs.ts`).

### Where it lives: SoundBanks

`SoundBanks` at `$D8EC` (retail and WN95HL alike):

- word: item count; then 4 bytes per item: type (byte), id (byte), size (word); then each item's data back to
  back in header order (so an item may start at an odd address).
- Types: `0` FM patch, `1` sample, `3` song, `$B` load list.
- Organ songs are type 3, ids `$32`-`$55` (36 songs; `NHL95_FIRST_SONG`, `NHL95_LAST_SONG`).
- `SndFindBankItem` (`$BACA`) searches each bank in the RAM list at `SndBanks` (`$FFFF36`), via
  `movem.l d1-d4/a1-a2,-(sp) / lea (SndBanks).l,a1 / move.w #3,d2`; the `lea` operand is at `$BAD0`
  (`FIND`; test constant `OPERAND`).
- Names: `NHL95_SONG_NAMES` (`teamsongs.ts`): each is the NHL 94 song it matches (`NHL95_AS_NHL94`); `$3A` is a
  tune new in NHL '95, `$3C` is claps alone, `$32` is Rally Time [F] with claps. Shown numbered 1-36. E.g.
  `$3D` = 12. Brass Bonanza.

### The song stream (`readNhl95Stream`)

- word: loop point count; a word per loop point (organ songs have none).
- Then events: **wait** (frames at 60/s; one byte, or two if bit 7 of the first is set: `(b0 & $7F) << 7 | b1`;
  the first event's wait is unused), a **status** byte only when it changes (running status, `>= $80`), then data:
  - `$9x` note: note number, velocity, length (a wait-format value). No note-offs.
  - `$Bx` controller: number, value (`$75` = loop).
  - `$Cx` program (patch), one byte. `$Ex` pitch bend, one byte.
  - `$FF` end.
- Organ: channel 0, patch `$19`. Claps: channel 7, patch `$0C`, note 105.
- **Notes are 12 higher than NHL 94's** and played an octave lower, so they sound the same (`PITCH = 12`).
- `nhl95StreamBytes` writes the same format; the test rewrites all 67 loop-free songs in the bank byte for byte.

### Voice limit

`NHL95_SONG_VOICES = 7`: as many as NHL '95's own organ songs hold (most 6 or 7; NHL 94's hold 4). The
driver's list of notes waiting to end holds 32, is shared with sound effects, and does not check for overflow,
so staying at the game's own maximum is the safe limit. MIDI import keeps the highest notes when more sound at
once, drops drums, and moves notes by octaves into MIDI 24-84 (`LOWEST`/`HIGHEST`), velocity clamped 90-110.

### How a new song is added

`withNhl95Song` -> `withOwnSongs` (`nhl95music.ts`):

1. NOSE4Web keeps its own bank, in free room claimed by `claimSpace95`, laid out like SoundBanks but holding
   only replaced songs (type 3, unique ids in `$32`-`$55`).
2. Before the bank is a 16-byte list: `{own bank address, $0000D8EC, $FFFFFFFF, $FFFFFFFF}`; the own bank follows
   at list + 16.
3. `SndFindBankItem`'s operand at `$BAD0` is pointed at the list, so the game finds a replaced song first and
   everything else in SoundBanks as before.
4. Each new song's stream is followed (after `$FF`) by `N4W1` (`4E 34 57 31`) and its name (ASCII, max 40,
   0-terminated). That marks it as NOSE4Web's (`readNhl95Song` sets `custom`).
5. Replacing again rebuilds the whole bank (old one released first).

### Restoring the original

`withOriginalNhl95Song` drops the song from the own bank; when none is left, the operand goes back to
`$FFFFFF36` (`SndBanks`). An empty bank must not be left: the search would walk 65,536 items of whatever
follows. The test checks restore gives the original ROM byte for byte.

### MIDI entry points

`readMidi`, `songToMidi` (`genesismusic.ts`); `nhl95SongFromMidi`, `nhl95SongBytes`, `readNhl95Song`
(`nhl95music.ts`); `NHL95_SONGS` bundles them for the UI (`teamsongs.ts`). Project files: `nhl95CustomSongBytes`,
`withNhl95SongBytes` (accepts only streams with the `N4W1` mark).

### Team song table

- Found by pattern (`findSongTable`, `teamsongs.ts`), so league ROMs that move it are handled. Retail: TeamSongs
  at `$67A20`, 28 teams x 6 bytes; RandomSongs (8 bytes) at `$67AC8` (`tests/nhl95music.test.ts`). The W18
  address is not stated in code or tests.
- `ChooseSong` plays `TeamSongs[home team x 6 + slot]`; value `0` = one of the 8 RandomSongs at random.
- Slots (`SONG_SLOTS`): 0 Period start; 1 Home team on the power play; 2 Faceoff (once a period, and the
  shootout); 3 Home goal; 4 Home team on the penalty kill; 5 Late in the third period.
- NHL '95 slots offer only `0` or `$32`-`$55`: "Other values play sound effects or the title music"
  (`NHL95_SONGS.isSong`).
- Read in `openRom`, written in `buildRom` (`readTeamSongs` / `writeTeamSongs`). `withRoomForTeamSongs` moves
  the table when a ROM has more teams than room (built for NHL 94 30-team ROMs).

### Gotchas

- The 32-note pending list is shared with SFX and unchecked: more voices can break sound.
- Item data is not word-aligned; read it byte by byte.
- The driver (`sound95.asm`) sequences songs on the 68000 in eight slots (`SndSeqPtr $FFFDFE` ... `SndSeqState
  $FFFE7E`) and sends the Z80 each event; the playing song id is at `$FFCFD8`. Pausing reloads the Z80 program,
  which is why the "Organ after a pause" option exists (`nhl95hacks.ts`, comment above `ORGAN_SAVE_HOOK`). Song
  replacement itself only changes ROM data and the `$BAD0` operand; no Z80 code is touched.
- Free RAM Match Viewer found unused: `$FFDC84`-`$FFFC03` (same comment); NOSE4Web's NHL '95 options use parts of
  it (see 5, RAM).
- Releasing the own bank just before a long `$FF` run (the WN95HL tail case) only clears it (`release`), so
  `claimBeforeTail` finds the same room again.

### Files and tests

`src/core/nhl95music.ts`, `src/core/teamsongs.ts`, `src/core/genesismusic.ts`; `src/OrganSongsSection.tsx`,
`src/TeamSongsSection.tsx`; `tests/nhl95music.test.ts`, `tests/songtables.test.ts` (NHL '95 block),
`tests/teamsongs.test.ts`.

### Status

Tested in the game by the NHL94 Match Viewer project (page texts in `OrganSongsSection.tsx` and
`TeamSongsSection.tsx`).

## 7. NHL '95: menu logos, centre-ice logos and banners

### What it does (for the player)

Each team's menu logo (48 x 48 pixels), centre-ice logo (48 x 32, in the home team's strip colours), menu banner
(88 x 16, the location on Game Setup), in-game banner (88 x 16, the location with the stripes drawn in, on the line
change, stats, standings and other screens) and pause screen banner (96 x 16, the nickname) can be exported,
drawn and imported, and the menu banner's two colours changed. **Give logos and banners more room** moves packed
pictures to free room so detailed ones fit. (HelpPage `help-nhl95`, "Logos" and "Banners"; `GraphicsEditor.tsx`
button text `Give ${hasBanners ? 'logos and banners' : 'the logos'} more room`.)

### Origin and credit

NHL 94's picture code (`graphics.ts`) pointed at NHL '95's tables. The layout comes from the NHL95Genesis
disassembly names in the `games.ts` comment above `NHL95.graphics` (TeamLogoBitmaps, TeamLogoPalettes,
TeamGfxList, TeamBitmaps, Teamblocksmap, PauseTeamBlocksMap). The playoff-tree tile limit was found by the NHL94
Match Viewer project ("at 616 the tree's top rows were garbage", `games.ts`, `gameBannerRoom` comment).

### Where it lives

**Picture block** (all kinds; header comment of `graphics.ts`, `readBlock`):

| Offset | Size | Content |
|---|---|---|
| +0 | long | offset of the palette from the block start (0 = none) |
| +4 | long | offset of the tile map (0 = none) |
| +8 | word | tile count (`gameBannerMost` masks it with `$7FFF`) |
| +10 | 32 x count | 8 x 8 tiles, 4 bits per pixel |
| ... | | palette, then map: word width, word height (tiles), then one word per position: tile number `$07FF`, H flip `$0800`, V flip `$1000`, palette line bits 13-14 (`bannerPalette` reads `(entry >> 13) & 3`) |

Identical tiles are stored once (also mirrored ones, `encodeTogether`), so a picture's size depends on its content.
"Capacity" (`Block.capacity`) is the room before the palette/map; a block given more room has capacity > count.

**Pointers** (`NHL95.graphics`, `games.ts`). Each is the 32-bit operand of an instruction; `pointer()` checks the
word just before it (`at - 2`) equals the opcode, else the ROM's graphics are not read (`graphicsSupported` false;
`tests/nhl95logos.test.ts` "is left alone where the code that finds it is not the original game's" pokes `$7D3EC`).

| What | Operand at | Opcode before it | Points to |
|---|---|---|---|
| Menu logo table (GetTeamLogo, inferred) | `$7D3EE` | `$207C` (movea.l #,a0) | table of one long per team -> logo block (6 x 6 tiles, with map) |
| Menu colours (DrawTeamLogo, inferred) | `$7D486` | `$207C` | 16 words per team (`menuPaletteColors: 16`); same table for `menuLogoPalettePointer` and `menuLogoColorsPointer` |
| Centre-ice logo table (LoadHomeTeamGfx `movea.l #TeamGfxList,a2`, instruction at `$7DEA6`) | `$7DEA8` (`rinkLogoTablePointer`) | `$247C` (`rinkLogoPointerOpcode`) | one long per team -> block, 24 tiles, no palette, no map |
| Menu banners (TeamBitmaps) | `$86F6C` (offset 0) and `$86A4C` (offset +8, the tiles) | `$207C`, `$247C` | one block, 11 x 2 map rows per team |
| In-game banners (Teamblocksmap) | 25 places, below | as listed | one block, 11 x 2 per team |
| Pause banners (PauseTeamBlocksMap) | `$7EA14` | `$23FC` (move.l #,(teamblocksmapptr)) | one block, 12 x 2 per team |

In-game banner references (`bannerReferences.game`): opcode `$23FC` at `$84FF8`, `$8AD6A`, `$8AEFE`, `$8B3AA`; `$227C`
at `$87F86`, `$A196A`; `$207C` at `$8D2DE`, `$90328`, `$9153A`, `$91B78`, `$93BB0`, `$940EE`, `$94DF4`, `$962CC`,
`$9758A` (all offset 0); `$247C` with offset +8 at `$87C46`, `$8B09A`, `$8B22A`, `$8D1DC`, `$9045A`, `$91232`,
`$919E8`, `$97524`, `$97D3E`, `$A1814`. `visitor: []`: NHL '95 has no visitors' set; the menu banners serve both
(`layout`).

**Menu logos and their palette** (`graphics.ts` constants; `games.ts` comment):

- 16 colours per team, **one set** in NHL '95 (NHL 94 has 32: a second set for a team listed second; `paletteColors`,
  `menuLogoFromImage` "NHL '95 has the one set").
- Slots 1 and 2: the team's menu banner stripes (`BANNER_COLOR_SLOTS`). Slot 5 = white `$0EEE`, slot 6 = black
  `$0000` (`LOGO_FIXED_COLORS`), shared by every team; a logo may use them but NOSE4Web always rewrites them to those
  values. Slots 7-15 (`LOGO_FIRST_COLOR = 7`, `LOGO_COLORS = 9`) are the logo's own.
- `menuLogoFromImage(rgba, w, h, palette)`: pixels with alpha < 128 become colour 0; other pixels are rounded to
  Genesis colour words (`nearestColorWord`); white and black are not counted; the 9 most used other words go to
  slots 7-15 (unused slots keep what they held); 5/6 forced to white/black; then every pixel is matched to the
  nearest allowed colour (5, 6, 7...) by RGB distance (`pictureFromImage`). Returns `colorsFound` so the caller can
  say colours were merged (`pictureset.ts`, `withPictureFromImage`).
- Paintable colours for a menu logo: 5, 6, 7-15 (`paintableColours`). Test: every retail/W18 logo has `$EEE, $000`
  at 5, 6 (`tests/nhl95logos.test.ts`).
- Writing (`writeMenuLogos`): if every logo block already has a tile per position (`isFullSize`; the WN95HL's ROMs),
  each is rewritten in place at full size. Otherwise the logos are repacked one after another in the span from the
  first to the last block (tiles shared), the rest filled `$FF`, and the table rewritten; if they don't fit it
  throws `NoRoomError`. A gap between logos that is not all `$00` or all `$FF` stops it ("not stored together").
- In NHL '95 the stripe colours and the logo colours are the same table (`$7D486` for both pointers), so an edited
  team palette is written whole (`writeGraphics`; the extra logo-colour write applies only to a team whose logo is
  replaced as well).

**Centre-ice logos**: 6 x 4 tiles, read and written by tile position with no map (`rinkLogo`, `writeGraphics`); a
block holds room for all 24 even if its count were lower. Written in place, the block unchanged: the test expects
header bytes `00 00 00 00 00 00 00 00 00 18` after a replace ("LoadHomeTeamGfx loads exactly $18 before the next
characters"). Colours 1-15 of the home strip (`withPictureFromImage`: "Matched to the home colours"). Teams that share
one block (same table entry) change together (`rinkLogoSharedWith`). Not compressed (NHL '95 has no decompressor,
`games.ts`).

**Menu banner colours**: the two stripe colours are slots 1 and 2 of the team's 16 menu colours (`bannerColors`,
`withBannerColors`; NHL 94's second set slots 3, 4 do not exist in NHL '95). A menu banner may be painted only in
1, 2, 5, 6 (`MENU_BANNER_COLORS_95`, `pictureset.ts`: "Game Setup sets 1, 2 and 5 in the line it draws each team's
in, and the rest of that line is the screen's own"). Test "changes a team's menu banner colours in the original
game: its menu colours 1 and 2, the logo's left as they were" (`tests/nhl95banners.test.ts`).

**In-game and pause banner colours**: one palette for every team, from the block's own palette at the map's palette
line (`bannerPalette`); tests: in-game colour 1 is `$CCC`, pause colours 1-3 are `$EEE, $EEC, $CCC`, and team 0 and
team 1 have the same palette. Any colour 1-15 may be used (`ALL_COLORS`).

**Banner writing** (`writeBanners`): all teams' banners of a kind are re-encoded together with shared tiles; the
tiles are written into the block's existing capacity (zeroed first), the count becomes max(new, old), and every map
entry is rewritten. Too many tiles -> `NoRoomError`. Each block keeps its size and position, so no reference moves.

**Playoff-tree cap** (`gameBannerRoom`, `gameBannerMost`): the playoff tree loads the in-game banners' tiles from
character 1 (`firstChar`), then the small font, big font, arrows, background and playoff picture, all below its
first map at `$B000` (character `$580`, `endChar`). The cap is `endChar - firstChar - (sum of the five others' tile
counts)`, each count read through:

| Operand at | Opcode | Count at | Graphic |
|---|---|---|---|
| `$87C52` | `$23FC` | +8 | SmallFontMap |
| `$87C78` | `$247C` | +0 | BigFontMap2+8 |
| `$87C84` | `$247C` | +0 | Arrowsmap+8 |
| `$87CA0` | `$207C` | +8 | ScoutMap |
| `$87CC0` | `$227C` | +8 | PlayoffSprite |

Retail: **565** tiles (it uses 502; `tests/nhl95banners.test.ts` expects `gameBannerMost(...) === 565`). The WN95HL's
smaller playoff picture leaves more (`games.ts` comment); the code computes it per ROM, no W18 number is stated in
code or tests. If any of the five opcodes differs, the cap is 0 (banners cannot grow). The cap is applied only when
the new tile count exceeds both the cap and the block's current count; the error mentions "the playoff tree".

**Which kinds a ROM offers** (`bannersPerKind: true`, `layout`, `bannerKindsOf`): each kind separately, if its first
reference has the right opcode and its block has a map of at least `teamCount x 2` rows. Retail: menu, in-game,
pause. WN95HL ROMs: in-game and pause only; their menu banners point at a 1 x 1 dummy (`tests/nhl95logos.test.ts`
`pictureKinds`; `tests/nhl95banners.test.ts`). A kind can be changed only if **every** reference points at the block
(`bannersAsExpected`, `bannersEditable`).

### "Give logos and banners more room" (`expandPictureSpace`, `planSpace`)

- `planSpace`: the banner kinds that are as expected and have capacity < map positions, plus the logos if any logo
  block is not full size. Returns null if nothing needs room (WN95HL ROMs: logos already full size, test
  `pictureSpace(opened) === null` for non-retail).
- Room: `claimPictureSpace` -> for NHL '95 `claimSpace95(rom, size, keepMark=false, beforeTail=false)`: after the
  last used byte, never over the fighting room `$1E0000`-`$1E0F4B` while it is free; not before a WN95HL tail. In
  retail the test finds the moved banners at or above `$1A72C0` ("the unused space from the self-check NOSE4Web takes
  out").
- Each banner block is rebuilt with a tile slot for every map position: header (palette offset, map offset, same
  tile count), old tiles, the old palette bytes, the old map; every reference of that kind is repointed (`at +
  ref.offset`; opcodes unchanged, checked by the test).
- Each logo becomes a full-size block (one tile per position, unshared, `logoBlock(..., false)`) and the logo table
  is rewritten.
- The pictures look the same afterwards (test compares every banner and logo).

### Applying and removing

Edits are kept as `GraphicsEdits` (per team: `rinkLogos`, `menuLogos`, `menuPalettes`, `menuBanners`,
`gameBanners`, `pauseBanners`) and written by `writeGraphics` in `buildRom`; nothing changes without edits. Order:
centre-ice logos, colours, banners (menu, in-game, pause), then menu logos last (they may move). There is no
"remove"; the ROM's own picture stays until replaced. The room expansion is recorded in project files
(`projectfile.ts`, `expansions.pictureSpace`).

### Detecting

`graphicsSupported(rom, game)`: `layout` must succeed (opcodes, pointers inside the ROM, rink blocks with no map and
<= 24 tiles, logo blocks with maps). Banners per kind as above.

### Interactions

- Picture room avoids the fighting patch's place (`claimSpace95`); fighting needs that place free (section 5).
- `importTeam` brings an NHL 94 team's menu and centre-ice logos into NHL '95 (test "comes across from NHL 94 with a
  team, centre-ice logo too").
- NHL 94's score logos, banner lettering and moving teams are not offered for NHL '95 (HelpPage "Not offered";
  `canAddGenesisScoreLogos` false in the test).

### Gotchas

- Check the opcode before trusting any pointer; league ROMs repoint these places.
- Menu banners and the menu logo share one 16-colour table per team in NHL '95; don't assume NHL 94's 32.
- Keep white and black at 5 and 6; other teams' logos and the banner lettering use them.
- The in-game banners have two limits: their block's capacity and the playoff-tree cap.
- Centre-ice logos must stay 24 tiles in place.

### Files and tests

`src/core/graphics.ts` (`layout`, `readBlock`, `writeGraphics`, `writeMenuLogos`, `writeBanners`, `gameBannerMost`,
`menuLogoFromImage`, `planSpace`, `expandPictureSpace`), `src/core/games.ts` (`NHL95.graphics`),
`src/core/pictureset.ts` (`MENU_BANNER_COLORS_95`, `paintableColours`, `withPictureFromImage`),
`src/GraphicsEditor.tsx`; `tests/nhl95logos.test.ts`, `tests/nhl95banners.test.ts`.

### Status

Tested in the game by the NHL94 Match Viewer project (HelpPage: logos "Both tested in the game by the NHL94 Match
Viewer project."; banners "Tested in the game by the NHL94 Match Viewer project.").

## 8. NHL '95: overtime until a goal, shootouts, 3 on 3 overtime

### What it does (for the player)

- `seasonOvertime`: a tied regular-season game plays overtime after overtime until a goal (each as long as the ROM's
  own overtime: 10 min retail, 5 in the WN95HL's).
- `seasonShootout`: a regular-season game still tied after overtime goes to a shootout (as Shootout mode: five a
  side, then sudden death); winners get one goal more; the shootout counts in no statistics.
- `seasonShootoutNow`: the same straight after period 3, no overtime.
- `nhlShootout`: three rounds, then sudden death, over as soon as one team can't catch up; home team shoots first;
  for Shootout mode and the season shootouts.
- `threeOnThree` (regular season only) / `threeOnThreeAll` (every overtime): each team plays goalie, C, LW and RD; a
  penalty gives the other team a skater more (4 on 3, 5 on 3 with two); when it ends 4 on 4 to the next stoppage,
  then 3 on 3. A team with three in the box at once keeps two skaters, or three with the short-handed lineup fix. A
  third-period penalty carries into overtime; Line Changes makes no difference.

(`Nhl95HacksPage.tsx` `MORE`, `OT3_MORE`; `NHL95_HACK_TEXTS`.) Only one of the three tie options may be on, and only
one 3 on 3 or 4 on 4 choice (`applyNhl95Hacks` throws).

### Origin and credit

NHL 94's options (`hacks.ts`: `seasonTies` 'overtime' / 'shootout' / 'shootoutNow', `nhlShootout`, `threeOnThree`),
put in with NHL '95's addresses from the NHL95Genesis disassembly; Match Viewer played overtime until a goal on both
retail and W18 (comment above `PERIOD_OVER`, "a961bb7").

Both games' season shootout start code also sets both teams' tmap (team struct `+$24`, players on the ice) to 6, as
restoreteams does, and empties the penalty box: each tmpdst word (26, NHL 94 `+$66`, NHL '95 `+$68`) of 0 or more
becomes `$FFFE` (the bench) and the box list (`+$9A` / `+$9C`) ends at once (`st`). With the visitors a man short, or
a player of either team in the box, when it began, NHL 94's attempts crashed (address errors in setplayer, `$15B9E`,
and at `$12E20`) and NHL '95's hung on a black screen (Match Viewer, 2026-11-20). The end code's restore puts both
back. NHL 94 tmap `$C6F2` / `$CA56` (`SHOOTOUT_START`), NHL '95 `$C2AC` / `$C612`; the two bne at the top are bne.w.
The earlier versions (none of it; tmap only, 11b5e39) are recognised (`shootoutOutdated`, `nhl95ShootoutOutdated`) and the pages offer "Put in the current version". A save state
holds the whole game's stats from the first frame of the game-over screens (the end code's restore), not during the
shootout or its winner's banner (MV, all three games). The SNES needs neither change (PlayShootout's StartGame_go
sets the teams up again). The SNES's Stars of the Game come only from PenEOG, which clockcont_0 queues as a period's
clock ends with the score not tied, so after a season shootout they never showed; since 2026-11-21 its RUN code, after
the restore and the winners' goal, calls ShowThreeStars (from InProgress's jsl for PenDataEOG; retail `$9C:9BAB`, SA-1
`$9C:9C7D`), QueueTextDMA (`$9F:BF75` / `$9F:C035`) and WaitFrames (X 180, Y 1; `$80:858F` / `$80:85E1`) before its
jml PeriodOver (MV-tested 2026-11-21 on retail and SA-1, both choices: 180 frames, from the restored stats). The version without is
recognised as earlier (`sneshacks.ts`, `seasonShootout`, `withStars`).

### Where it lives: the three tie options (one shared step)

All three use the same four places (`tiesState`, `removeTies`, `applyTies`), with surroundings checked by
`TIES_AROUND` (`$8CB94`, `$8CCD2`, `$8CCDC`, `$9DD3E`):

| Place | Original | overtime | shootout | shootoutNow |
|---|---|---|---|---|
| PeriodOver `.0` `$8CB9E` (game over: `move.w #4,(gsp).w`) | `31FC 0004 C020` | `4E71 4E71 4E71` | `jsr start` | original |
| End of a period, `clockcont_0 .10` `$8CCDA` (`beq.s .eog`) | `67AC` | `4E71` | `4E71` | original |
| PeriodOver tie test `.1` `$8CBA4` (`move.w (HmGoals).w,d0 / sub.w (AwGoals).w,d0`) | `3038 C294 9078 C5FA` | original | original | `jsr now` + `4E71` |
| NextShooter's `jmp ExitToOpening` `$9DD48` | `4EF9 0008 CD02` | original | `jsr end` | `jsr end` |

Detection: exactly one of those four column patterns, else unknown. A `jsr` counts only if the code at its target
equals the expected code (`calls`, `nowAt`).

**start code** (`SHOOTOUT_START_95`, placed by `placeCode`): if `HmGoals ($C294) == AwGoals ($C5FA)` and not already a
shootout (gmode2 `$BF00` bit 0): set gmode2 bit 0, `st` the mark `$FFF000`, save both team structs (`$C288`,
`$1B3` longs = `$6CC` bytes, two structs of `$366`) to `$FFF002`, then ScoreSumbytes (`$C02C`) to `$FFF6CE`; `move.w
#6` to both teams' tmap (`$C2AC`, `$C612`: with the visitors a man short the first attempt hung, MV 2026-11-20; the
first version without it is recognised, `nhl95ShootoutOutdated`); `bclr #1,gmode ($BEF0)`; `jsr ClearShootout ($9DA50)`; `Create_HotCold_Table ($83E88)` for `$C288` and `$C5EE`; `rts`.

**end code** (`SHOOTOUT_END_95`): drops its return address; if the mark is clear or `gsp ($C020) != 3`, `jmp
ExitToOpening ($8CD02)` (Shootout mode's own end); else clear the mark, restore the structs and ScoreSumbytes, compare
the shootout goals `$D180` / `$D182` and add 1 to `HmGoals` or `AwGoals`, `andi.b #$F4,gmode2`, `gsp = 4`, `jsr
forceblack ($7A02A)`, `jmp PeriodOver_sp ($9D18)`.

**now code** (`nowCode95(start)`, `$2E` bytes; the start address is the long at now + `$20`): in a regular-season
game (`OptPlayMode $CC4C` = 0, and not a season's playoff game: GameFlags `$BF08` bit 3 with `$D1A7` bit 5) with
`gsp == 3`, `jsr start`; then the original `move.w HmGoals,d0 / sub.w AwGoals,d0` so the following `beq` sees it.

**RAM**: `$FFF000` mark (byte), `$FFF002`-`$FFF6CD` team structs, `$FFF6CE`-`$FFF6CF` ScoreSumbytes: in
`$FFDC84`-`$FFFC03`, which Match Viewer found unchanged through whole games, shootouts and season screens on retail
and W18, and `$FFF000`-`$FFF6CF` untouched outside the shootout. NHL 94's `$FFF082` could not be reused: "NHL '95
keeps a copy of its save RAM in main RAM" (comment above `SHOOTOUT_MARK`).

### Where it lives: NHL shootout (`nhlShootout`)

`hookedFix(NHL_SO_HOOK, NHL_SO_CODE, NHL_SO_EDITS)` in CountShootoutGoals (`$9DD94`):

| Address | Original | Hacked |
|---|---|---|
| `$9DD98` | `0838 0000 D1A1` (btst #0,(shootoutteam+1).w) | `jsr code` |
| `$9DD9E` | `6700 0028` (beq.w .switch) | unchanged |
| `$9DDA2` | `0C78 0005 D184 6D00 001E 3038 D180 B078 D182 6700 0012` | 11 x `4E71` |

Must follow: `$9DDB8` = `08F8 0003 BF00 4EB9` (bset #3,(gmode2).w / jsr EndShootout; `NHL_SO_AFTER`). The code is
NHL 94's `NHL_SHOOTOUT_CODE` with four words replaced at fixed offsets; `nhlSoCode` throws if NHL 94's word is not
at the offset (`NHL_SO_ADDRESSES`):

| Offset in code | NHL 94 | NHL '95 | Meaning |
|---|---|---|---|
| 2 | `$D578` | `$D184` | shootoutround |
| 10 | `$D574` | `$D180` | home shootout goals |
| 14 | `$D576` | `$D182` | away shootout goals |
| 20 | `$D595` | `$D1A1` | shootoutteam low byte |

Test: `tests/nhl95hacks.test.ts` "plays %s's shootouts to the NHL's rule".

### Where it lives: 3 on 3 overtime (`threeOnThree` / `threeOnThreeAll`, one step)

Eight hooks (`OT3_*_HOOK`), each `hookedFix` to code that begins with `btst #1,(sflags7 $BF02).w` (overtime) and
`btst #0,(gmode2 $BF00).w` (not in a shootout); the 'season' versions also test `OptPlayMode $CC4C` and the season
playoffs (GameFlags `$BF08` bit 3, `$D1A7` bit 5). Outside those cases each code runs the replaced instructions.

| Hook | Original bytes | Length | Routine | What the code does (from NHL 94's notes in `hacks.ts`, same code per `nhl95hacks.ts`) |
|---|---|---|---|---|
| `$8966A` | `207C 0008 3E16` | 6 | releasepl | priolist (`$83E16`) reader: in overtime returns a0 pointing at its own list, bytes `00 04 03 02 01 05 06 FF` (NHL 94's notes give the order as G, C, LW, RD, LD, RW, extra attacker) |
| `$8A392` | same | 6 | getlinee | same |
| `$83790` | same | 6 | SetPlList | same |
| `$894C6` | `347C C288 6100 0048 D4FC 0366 6100 0040` | 16 | InProgress's two calls of InProgress_ap (`$89514`) | at each whistle sets each team's tmap (players fielded, goalie included, 6 at full strength; team struct +`$24`): 4 each, one more per penalty the other team has beyond its own (at most 2); no team given more than 6 less its boxed players nor fewer than 3, nor more than two skaters ahead; outside overtime the original two calls |
| `$9DCC` | `08F8 0001 BF02` | 6 | end of PeriodOver_sp before StartPer (the overtime mark; NHL 94's is in StartPer) | sets the mark, counts the same way for the opening faceoff; for a shootout puts both teams back to 6 (`31FC 0006 C2AC`, `31FC 0006 C612`: tmap) |
| `$888E8` | `4444 5C44 E744` | 6 | faceoff `.apl` row | in overtime `moveq #0,d4` (the full row: each player on his own spot) |
| `$9F560` | `0C6B 0006 0024` | 6 | GetLowestPen's tmap test | in overtime asks the box list (team struct +`$9C`) whether the team has anyone in it |
| `$83754` | `D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8` | 26 | setpersonel's second pass | in overtime skips sort objects of boxed players (tmpdst `+$68` > 0) |

NHL '95 values used: sflags7 `$BF02`, gmode2 `$BF00`, team structs `$C288` (+`$366` each), tmap `$C2AC` / `$C612`,
tmpdst `$68`, box list `$9C`, InProgress_ap `$89514`, priolist `$83E16` (comment above `OT3_PRIO_HOOKS`). Detection
(`ot3State`): all 8 off = off; all 8 equal to the season (or all) code = that choice; else unknown. The test checks
each hook is `4EB9` + NOPs and how each target begins.

**A fighter hurt in the fight** (NHL 94 Genesis with chaos's fighting; 2026-12-04, from MV's test of 4 on 4 overtime): both
overtime counts skip a player whose word has bit 12 (`btst #4,tmpdst(a2,d0.w) / bne`), and with Fights 4 on 4 a hurt
fighter serves their time, so with a teammate in the box too the other team was a skater short (3 on 3, not 4 on 3). With
`fightsFour` on, the test in both counts is `move.w tmpdst(a2,d0.w),d2 / lsl.w #5,d2 / beq` (`3432 0066 EB4A 6708` for
`0832 0004 0066 6608`; `withHurt`): the player counts until the seconds have run out. `ot3State` knows both forms, and a ROM
made before is put right by the next hack change. MV-confirmed the same day (9E112E09, 3 on 3 0665D5E5): 435 overtime faceoffs, 81 with a hurt
fighter's time running, none with the wrong number of skaters; a word of `$1000` alone and a player hurt in play do not count. Not needed on NHL '95
(its fights hurt no one) or the SNES (hurt fighters have no such mark).

**4 on 4 overtime** (added 2026-12-04, all three games; MV-confirmed in the game the same day on all three, but for the hurt
fighter above): the same code but for the count in
the whistle's and the opening faceoff's hooks. With no penalty to count each team's tmap is 5, not 4 (G, C, LW, RD and the
next in the order, LD); with one, the numbers are 3 on 3's, which are the NHL's for 4 on 4 too: tmap 4 and 5 for one
penalty (4 on 3), 4 and 6 for two (5 on 3), 4 and 4 for one each. releasepl's player back from the box makes a 4 on 3 4
on 4. NHL 94 `threeOnThree` 'season4' / 'all4' and NHL '95 `fourOnFour` / `fourOnFourAll` make the code from 3 on 3's
(`fourOnFour(code)` in `hacks.ts`: ten bytes after the second bsr set d6 to 4, or 5 with no penalties; `add.w d6,d2` for
the two `addq.w #4,d2`; word branches before them ten farther; d6 saved). SNES `threeOnThree` amounts 3 (regular season)
and 4 (every overtime): `ot3Body`'s `four` keeps the base in d1. `withFloor` applies to it as to 3 on 3. Tests:
`tests/fouronfour.test.ts`.

**The two-skater case**: with three of a team in the box it plays goalie, C and LW (two skaters); the page says "the
game can't take any more off", and NHL 94's notes give the cause (6 sort objects per team; each boxed player keeps
his). With the short-handed lineup fix (`skatersFix`, "Short-handed lineup fix") the code is put in without that limit,
and the team has three.

### Applying and removing

`applyNhl95Hacks` steps: `seasonOvertime` (one step for all three: `removeTies` erases the start/end/now code to
`$FF` and restores the four places; `applyTies` places end, then start, then now, before writing the jsrs),
`nhlShootout`, `threeOnThree` (one step for both). Code goes through `placeCode` (section 10).

### Interactions

- `nhlShootout` works with Shootout mode and the season shootouts together (test "With a regular-season shootout too").
- 3 on 3 is tested together with `seasonShootout`, `nhlShootout`, `fighting`, `fightingOff` (test).
- Settings that touch the same things (section 11; corrected: this line used to call them not yet game-tested):
  `shootoutInjuries` reads the shootout's kept team structs (`$FFF002`, tmpdst `+$68`; NextShooter `$9DD82`),
  `fourthPeriodOvertime` changes ResetClock's overtime.

### Gotchas

- The four tie places must be treated together; detect by combination, not one place at a time.
- `$FFF000`-`$FFF6CF` holds two full team structs during a season shootout; keep other code out of it.
- `gmode2` bit 0 means "shootout"; 3 on 3 code must stand aside then.

### Files and tests

`src/core/nhl95hacks.ts` (`PERIOD_OVER`, `END_OF_OVERTIME`, `TIES_AROUND`, `SHOOTOUT_START_95`, `SHOOTOUT_END_95`,
`nowCode95`, `tiesState`, `removeTies`, `applyTies`, `NHL_SO_*`, `nhlSoCode`, `OT3_*`, `ot3State`); `src/core/hacks.ts`
(`NHL_SHOOTOUT_CODE`, 3 on 3 notes); `tests/nhl95hacks.test.ts` ("lets a tied regular-season game ... play overtime
until a goal", "settles a tied regular-season game ... by a shootout", "plays %s's shootouts to the NHL's rule", "puts 3
on 3 overtime into %s at its eight places").

### Status

All tested in the game by the NHL94 Match Viewer project: `seasonOvertime`, `seasonShootout`, `seasonShootoutNow`,
`nhlShootout` and both 3 on 3 choices end with `TESTED` in `Nhl95HacksPage.tsx`.

## 9. NHL '95: fixes ported from NHL 94, the pass direction fix, organ after a pause

### What it does (for the player)

Each fix's text is in `NHL95_HACK_TEXTS` and `Nhl95HacksPage.tsx` `MORE`. One line each in the table below.

### Origin and credit

NHL 94's fixes (`hacks.ts`; many found by the NHL94 Match Viewer project, some smozoma's), where NHL '95's code is
the same instruction for instruction (NHL95Genesis disassembly). The pass direction fix is Match Viewer's reading
of NHL '95's own `vtoa`. Each fix checks surrounding bytes (`AROUND`, `*_AROUND`), so other code reads as unknown.

### Where it lives

"In place" = bytes changed at the address. "Hook" = `hookedFix`: the original bytes become `jsr code` + NOPs, the
code is placed by `placeCode` (section 10). NHL 94 address given briefly for reference.

| Option | Place(s) in NHL '95 | Original -> hacked, or hook + code | What it fixes | NHL 94 (`hacks.ts`) |
|---|---|---|---|---|
| `secondAssist` | a2touchpuck `$81476` and onetimershot `$82F28` (`move.w tmtouch2(a0),tmtouch3(a0)`) | hooks on `3168 001A 001C`, both to one code `B068 001A 6700 0008 3168 001A 001C 4E75` (`ASSIST_CODE`) | the earlier passer of a give-and-go loses his assist | `$10188`, `$F6CE4` |
| `oneTimerAssist` | `$82F28` | hook on `3168 001A 001C 3168 0018 001A 3140 0018` to a2touchpuck's list update (`listUpdate`, 42 bytes; 48 with the second-assist check) | shooter whose stick touched the pass gets no assists | `$F6CE4` |
| `regainAssist` | `$81464` (`cmp.w tmtouch1(a0),d0 / beq.w .same`), `.same` `$81492` | hook on `B068 0018 6700 0028`; code `B068 0018 660C 08A8 0003 0030 2EBC 0008 1492 4E75` | player who wins the puck back and passes loses his assist | `$10176` / `$101A4` |
| `aggressionFix` | setplayer `$83C7C` | `1743 0073 022B 000F 0073` -> `6100 000A E20B 1743 0073` (bsr ClampNibble, halve, store) | rating wraps (a 4 plays like a 1) | `$15D78` |
| `comebackFix` | setplayer `$83A2C` | `6E00 0026` -> `6D00 0026` (bgt -> blt) | comeback boost in the wrong half of the period | `$15B70` |
| `openNetFix` | shotdiradj `$84ED2` | `4240 B87C 002C` -> `7008 B87C 002C` (clr.w d0 -> moveq #8,d0) | open-net one-timer aimed under the bar | `$C5FC` |
| `goaliePullFix` | CPgoalie `$83674` | `6B00 E3E6 B07C 0002 6600 E3DE` -> `6F00 E3E6 B07C 0002 6E00 E3DE` | computer pulls only when exactly 2 behind | `$F758` |
| `snipingFix` | doshot `$84CCC` | `6B00 008C` -> `4E71 4E71` | perfect aim with own goalie off the ice | `$C422` |
| `penaltyShotTableFix` | PenShotPenalties (`$89FFC`) words at `$8A010` | `0038 003C 0036 003A 002E 0030 0034 FFFF` -> `FFFF 0038 003C 0036 003A 002E 0030 0034` | each penalty shot named after the wrong foul | `$1914E` |
| `penaltyShotFixes` | puckshootout `.initflags` `$9E64E`; SetupPenaltyShot `$9ED52` | in place `08B8 0002 BEF8 08B8 0004 BEF8 08B8 0005 BEF8 08B8 0006 BEF8` -> `0238 0083 BEF8` + 9 NOPs; hook on `366A 0022 7805`, code `366A 0022 7805 08B8 0002 B3C4 4E75` (clears pfnc) | repeated penalty shot after an odd whistle; ghost puck | `$ED0E`; `$15930` |
| `rocketFix` | passtoa0 `$847BA` (74 bytes) | hook; code = NHL 94's `PASS_CODE` bytes `$00`-`$47` + NHL '95's slow-pass (GameFlags `$BF08` bit 1) and lift (`$B38E`) steps + the receiver's wait: the original's where that is over 127, else the exact one, at most 127; edits `$84804` `3002 E740 0440 000A` -> 4 NOPs, `$8481C` `E280`->`E880`, `$8482C` `E281`->`E881`, `$8483A` `C4FC 0078`->`C4FC 000F` | time-to-receiver rounded down: passes up to 2x speed or more | `$BF40` (NHL 94's option is named `passFix`, title "Rocket pass fix") |
| `passFix` (pass direction) | vtoa `$7C586`, at `$7C5B8` | `E248` (lsr.w #1,d0) -> `E548` (asl.w #2,d0); checks vtoa from `$7C586` and `B240 6200 0006 08C2 0003` after | 8 pass directions split 26 degrees where NHL 94 has 63; changes all 36 callers | NHL '95 only |
| `runawayFix` | asspassrec `$81974`; fall ends `$A5C6`, `$A5F2`, `$A60E`; EndOneTimer `$82F64` | in place `FBEA` -> `00C8` (branch to `.exit` `$81A3C`); three hooks on `08AB 0005 0064` to `08AB 0005 0064 6706 08AB 0000 0062 4E75`; hook on `08AB 0003 0064` to `08AB 0003 0064 08AB 0000 0062 4E75` | pfdoff (glide) left on | `$EBA0`, `$AF76` (one fall place), `$FEFF4` |
| `ppPkFix` | setplayer `$839D8` (28 bytes) | `11E8 0001 CAF0 0238 000F CAF0 6000 000E 1028 0001 E808 4400 11C0 CAF1` -> `1028 0001 E808 11C0 CAF0 4E71 6000 000E 700F C028 0001 4400 11C0 CAF1` | PPBonus `$CAF0` / PKBonus `$CAF1` read from the wrong halves of team byte 1 | `$15B1E` |
| `faceoffFix` | Stop4Pen, `$8907A` (86 bytes, `movem.w d0-d1,-(sp)` to `addq.w #4,sp`); limitfo `$88F5C` | hook to `FACEOFF_CODE` (146 bytes: PenBuf `$BFCE`, SortCords `$AC62`, fox/foy `$BB9A`/`$BB9C`; end dots x +-`$4D`, y +-`$D7`; blue lines y +-`$56`; neutral dots x +-`$53` (83), y +-`$41`); edit `303C 0046` -> `303C 0053` | faceoffs between the dots; neutral-zone drop 13 px inside the drawn dot | `$12504` |
| `awarenessFix` | asswingo `$80C2F`, asscentero `$80F37` (low byte of an operand) | `6B` -> `6A` at both (aidef -> aioff) | computer wingers/centres use Defensive Awareness on offence | `$D0E1`, `$D2D9` |
| `centreDefenceFix` | asscenterd, `$80E14` (around `$80E0A`, `$80E18`) | `D278 B376` -> `D242 4E71` (add.w (pucky).w,d1 -> add.w d2,d1 / nop) | computer centre on defence covers a mirrored spot at one end (see below) | `$D27A` (`D278 B75E` -> `D242 4E71`) |
| `goalieTurnFix` | AdjustFacingDirection, `$80444` (around `$8043A`, `$80448`) | `033C 0042` -> `033C 0044` (btst d1,#$42 -> #$44) | bottom computer goalie turns through his own net (see below) | `$DB86` (the same bytes) |
| `stickReachFix` | checkpuckcoll, `$7B6A2` (around `$7B694`, `$7B6A8`) | `223C FFFF DC76` -> `7200 3238 DC76` (move.l #ChkStickSqP -> moveq #0 / move.w (ChkStickSqP).w) | '95 only: the stick circle test reads the address, so the reach is a box and the post-release half reach never applies (tested in the game 2026-11-19) | none (NHL 94 is right) |
| `bodyBlockFix` | checkpuckcoll, `$7B6F6`-`$7B707` (around `$7B6EE`, `$7B708`) | `3238 DC70` -> `B278 DC70` and `B0B8 DC74` -> `B078 DC74` (move -> cmp; cmp.l -> cmp.w) | '95 only: the skater body y test is a move, so puckbody is never reached and pucks pass through skaters (tested in the game 2026-11-19: about 12 more blocks a game) | none (NHL 94 is right) |
| `lockedChangeFix` | chgplayer, `$AC0A` (around `$ABFA`, `$AC0E`) | `6700 000C` -> `4E71 4E71` (beq.w .2 past the lock test for the pad's own skater -> NOPs) | '95 only: B keeps choosing the pad's own skater while he is locked (down, checking, bursting) and `.same` does nothing while locked, so the press is lost; NHL 94 tests the lock for every skater. `.pass2`'s copy (`$AD08`) runs only with no skater on the pad, so it is left. Tested in the game 2026-11-19 (switches during a burst, a check and a fall; with nobody choosable d6 is the own skater, so the press is lost as in NHL 94; penalty shots not reached) | none (NHL 94 is right) |
| `shotScatterFix` | doshot, `$84D38` (around `$84D2C`, `$84D42`) | `4A6F 0004 6A00 0004 E248` -> `... 4E71` (lsr.w #1,d0 -> nop) | bottom net's y aim adjustment halved (tested in the game in '95 by Match Viewer 2026-11-19: top net's 900 results identical, bottom net's wides 1.9% -> 3.0%) | `$C48A` (the same bytes) |
| `stickShots` | puckstick `.stdef` `$7BA02` | hook on `4EB9 0008 142C 6000 0342` (jsr a2touchpuck / bra.w deflect); code (62 bytes) counts the shot through ChkShotStat's `.addShot` `$8AC7A` (shotplayer `$BAD6`) after tests of gmode `$BEF0` and sflags2 `$BEF4`, then a2touchpuck and `jmp deflect ($7BD4C)` | a save off the goalie's stick isn't a shot | `$151D6` |
| `blindRingFix` | checkpuckcoll `$7B6B8` | hook on `6100 024A 6000` + edit `$7B6BE` `0052` -> `6650`; code (46 bytes) with puckc `$B3C2`, gmode `$BEF0`, puckstick `$7B904` | dead area round the goalie's stick (8 to ~20 units in NHL '95) | `$14EC8` |

Faceoff around checks: `$8901C`, `$890D0` (jsr limitfo), `$88F56`. Stick around: `$7B9F8`, `$8AC66`. Ring around:
`$7B6B2`, `$7B6C0`. Others: `AROUND` in `nhl95hacks.ts`.

### Computer centres' defence fix (`centreDefenceFix`; added 2026-11-18, tested in the game by Match Viewer 2026-11-18)

Genesis NHL 94 (`hacks.ts`, Fixes, off by default, not recommended) and NHL '95 (`nhl95hacks.ts`, `SWITCHES` /
`AROUND`, Fixes section next to `goaliePullFix`; in NHL '95 asscenterd takes its own `.cover` path whenever someone carries the puck, as HmDefMode / AwDefMode are always 1, so the fixed line only runs while the puck is loose (Match Viewer)). Reported by chaos (forum.nhl94.com topic 35236, "Player
Assignments - Center"; he blamed the zone check, the slip is the add). asscenterd (NHL94Genesis `logic94.asm`;
NHL95Genesis `logic95.asm`): with the other team on the puck (or nobody), the computer centre skates to x = puckx / 2
and a y worked out with his own end negative: d2 = pucky, negated when pfgoal is clear (pfgoal set = shooting at
the top net, +y; his own net is then at -y). d1 = -128 (-$7E in NHL '95), his own high slot. If d2 < -88 (-$56 in
'95; puck in his zone) he keeps -128; else `add.w (pucky).w,d1 / asr.w #1,d1`, then d1 is negated back when pfgoal is
clear. The add takes the raw pucky, not d2. Shooting at the top net that is right, (pucky - 128) / 2, halfway between
the puck and his slot. Shooting at the bottom net (own net at +y) he gets (128 - pucky) / 2 where it should be
(128 + pucky) / 2: the spot is mirrored about y 64. Puck at centre ice: 64 either way. Puck near his blue line (y
+80): should be 104, is 24 (he stands out by centre). Puck at the far blue line (y -88): should be 20, is 108 (he is
back near his own slot). Puck deep in the far end (y -200): should be -36, is 164 (between his slot and his goal
line). So he backs off as the puck goes away and comes out as it comes at him. Teams change ends each period, so it
is each team in alternate periods. x needs no turn. The fix: `add.w d2,d1 / nop`. NHL 94 Genesis: `7280 B47C FFA8
6D00 0008 D278 B75E E241` at `$D270`, once in the ROM, at `$D270` in every league ROM tried (not EVO, which has
already changed this code to `add.w d2,d1` with -80 for the zone: `D242 E241 4E71`, so the option reads as unknown
there; NHL '93 has the same code at `$B032`). NHL '95 and W18: `7282 B47C FFAA 6D00 0008 D278 B376 E241` at `$80E0A`.
NHL '95's team defence mode 1 path (`.cover`) does not reach this code. SNES (NHL94SNES `asscenterd.asm`): the two
ends are written out separately, `$80`/`$FF80` plus pucky halved for each, both right, so there is no SNES option.
Tests: `tests/readings.test.ts` (nhl94.bin and the league ROMs), `tests/nhl95hacks.test.ts`.

### Fight momentum (`fightMomentum`; added 2026-11-19, tested in the game by MV 2026-11-20)

Genesis NHL 94 with chaos's fighting (`hacks.ts`, Rules, after Fighting penalty time; applied after the fight block goes in). The
fight winner's team gets +2 Agility and +2 Speed for its skaters (not the goalie) for 90 seconds of play, on top of
any crowd boost (which is global, and always on unless `crowdFix`). One code block (`momentumCode`, 178 bytes):
- **Winner:** chkhit's .FightFall is the only place a fight gets its winner (a0) and loser (a3) (Match Viewer, from
  chaos's fight_patch.asm). Its `move.w #$FFFF,$44(a0)` at `$2007E4` (in the fight block; `fight.ts` skips it when
  recognising the block) becomes a jsr that stores the winner's pflags team bit ($00 / $40) at `$FFF750`, sets the
  timer `$FFF752` to 90 and does the move last.
- **Timer:** updatepentime's `jsr updatePPTeamTime` at `$128DA` runs once a second of the clock and never while it
  is stopped; it becomes a jsr to code that counts the timer down and jumps on to the original target.
- **Boost:** playeracc's crowd boosts (agility `$10C02`, speed `$10C86`: btst #1,sflags8 / bne / btst #6,sflags7 /
  beq / addq.b #2,d2) become a jsr doing the same, then `bra.w` past the rest ($10C18, $10CA8). The code adds 2 more
  while the timer runs and the clock runs (gmclock, `$C2EA` bit 0) for a non-goalie of the stored team; speed is
  clamped at $1E as before (past 31 the MaxSpeed index wraps).
- **Clear:** StartGame's `clr.w $C466 / clr.w $C46E` at `$77C0` (after giveaways' `$77B8`) also clears both words.
- RAM `$FFF750-$FFF753`: Match Viewer found `$FFE000-$FFFEBF` never written apart from NOSE4Web's blocks. A second
  fight hands the boost on and restarts it; the timer carries over intermissions. Without fighting nothing goes in.
  Tests: `tests/fightmomentum.test.ts`.

SNES (`sneshacks.ts`, `fightMomentumPlaces`, `fmCode`; added 2026-11-20, tested in the game by MV 2026-11-20): +1 Agility and +1
Speed (the SNES rates 0-15, so the Genesis's +2 halved, as clutch time halves its). The SNES has no crowd boost; the
lift goes where playeracc reads the two ratings. One block (header: getpde, updatePPTeamTime, InitScores, legspd and
the winner operand, then the code), every place found by code:
- **Winner:** F_fightfall (X lost to Y; McMarkis's fights.asm, which NOSE4Web's fights are built from). NOSE4Web's
  fights (1 MB game, `snesfight.ts`): `lda #$FFFF / sta temp3,y` after `lda #$3C / sta Pencntdwn` (block offset found
  by `a93c008d....a9ffff99....af`; `snesFightState` skips those 6 bytes) becomes `jsl` + 2 nop: `cpy #$0C / lda #0 /
  rol` (0 home, 1 visitors), team and timer (90) stored, then the lda / sta. McMarkis's 2 MB and SA-1 builds (their
  own fights, winner in direct page `$89`): `ldx $89 / lda #$FFFF` before `sta temp3,x`
  (`c8c8c0400090..a6..a9ffff9d....bd`) becomes `jsl` + nop doing the same with X.
- **Timer:** updatepentime's `jsl updatePPTeamTime` after `lda #$20 / tsb sflags3 / jsl chkatop` (the box's second,
  only while the clock runs and no penalty shot is on; real time keeps it at 60 frames) becomes `jsl` to a countdown,
  then `jml updatePPTeamTime`.
- **Lift:** playeracc's factor (`clc / adc legstr,x / sta d2 / lda legstr,x / lsr / adc d2 / sta d2`, after `adc
  #$20`): its first 6 bytes become `jsl` / `bra +8`, code doing the same with legstr + 1. Its top speed's `jsl getpde
  / lda legspd,x` (before `pha / lda.l OptLine / cmp #2`) becomes `jsl` + 3 nop: the same, legspd + 1, at most 15
  (MaxSpeed has 16 entries). The +1 (a `jsr` in the block) only while the timer is not 0, gmclock (`$15D6`) is 0, the
  player is not a goalie (position) and his object's team (`cpx #$0C`) is the stored one.
- **Clear:** StartGame_go's `jsl InitScores` (also in a shootout: no lift there).
- RAM: team and timer words at `$7E:FDF8` (after giveaways' `$FD10-$FDF7`, before the shootout's fightinj copy at
  `$FE00`), SA-1 builds `$40:55E8` (after giveaways' `$40:5500-$55E7`). Not yet confirmed unwritten by Match Viewer.
- In-place ROMs need NOSE4Web's fighting on (`applySnesHacks` refuses otherwise; turning fighting off turns it off;
  while the fights change it comes out and goes back in after them). Detected off, not unknown, without the fights.
  Tests: `tests/snesmomentum.test.ts`.

### One fight a game (`fightOnce`; added 2026-11-21, tested in the game by Match Viewer 2026-11-22)

All three games, needs fighting on (the pages turn it off with fighting). Text: "A player who has fought cannot fight
again that game. A hard hit with that player stays a hit." Once either player of a would-be fight has fought that game, the
fight check takes its own way out before the willingness test: no fight, no fighting majors, no instigator; the hit and
any penalty for it stay. Marks: one bit a roster place (roster index, low 5 bits), home team first, 8 bytes. Places
from Match Viewer's reading of each fight engine.

| Game | Test (jsr/jsl at) | Mark (where the fight is on) | Clear (each game's start) | RAM |
|---|---|---|---|---|
| NHL 94 Genesis (`hacks.ts`, `onceCode`, `$60` bytes) | checkfight's `movea.l #puckx,a0` `$20025E` (`207C FFFF B74A`, just after its movem push): a3, a2 tested, then the movea; fought: `addq.l #4,sp / jmp $2003BA` (.exit) | .cwd's `addi.w #$3E8,(crowdlevel).w` `$20030C` (`0678 03E8 B89C`): marks a3, a2, then the addi | StartGame's `jsr $F6E8A` `$77D8` retargeted: `clr.l $F754 / clr.l $F758`, `jmp` the jsr's own target | `$FFF754`-`$FFF75B` (bit = `$66(aN)`, +32 when pflags `$62` bit 6) |
| NHL '95 (`nhl95hacks.ts`, `onceCode95`, `$5C` bytes) | `moveq #0,d0 / bsr.w $1E04D2` `$1E03A4` (`7000 6100 012A`): a4, a5 tested; not fought: `moveq #0,d0 / jmp $1E04D2`; fought: `addq.l #4,sp / rts` (out of the check at `$1E031E`) | `addi.w #$3E8,(crowdlevel).w` `$1E03EC` (`0678 03E8 B4B4`, after the fight's `clr.w ChkCnt` at `$1E03E8`) | StartGame's `jsr $67938` `$9CB6` retargeted, as on NHL 94 | `$FFF754`-`$FFF75B` |
| SNES (`sneshacks.ts`, `fightOncePlaces`, `foCode`) | the puck-at-faceoff `lda asscur+puckobj / cmp #$1B` (`ad....c91b00`, then `d0016b` in NOSE4Web's 1 MB fights, `b0..af......f0..c90200` before McMarkis's OptFights split) becomes `jsl` + 2 nop: X and Y tested; fought: `lda #$1B / cmp #$1B` (Z and C set, out either way); else the lda / cmp | after `bit #pffight / bne / jmp out` (`bd....890004d0034c....`): NOSE4Web's `stz ChkCnt / ldy #$16` (6 bytes) or McMarkis's `lda #0 / sta.l ChkCnt` (7) becomes `jsl` + nops: marks X and the direct page's a2 (`$91`), then the bytes | FightGameStart's `sta.l fightinjany` (A = 0, after the fightinj loop) becomes `jsl`: the store, then 4 `sta.l` to the marks | `$7E:FEC0`-`$FEC7` (LoROM builds), `$40:5840`-`$5847` (SA-1); bit = `pnum,x` & `$1F`, objects `$0C` up +32 |

The 1 MB SNES places are in NOSE4Web's fight block: `snesFightState` skips them (`once` in `snesfight.ts`), and the
option comes out and goes back in while the fights change (`FIGHT_HOOKERS`, with fight momentum). Genesis 94: `fight.ts`
`SKIPPED` holds `$20025E` and `$20030C`; NHL '95: `fightMode` skips them when they are the option's jsrs. With or
without fight momentum (separate hooks). Tests: `tests/fightonce.test.ts`.

### chaos's own fight tool's builds (NHL 94 Genesis; added 2026-12-01 for the GLHL league's ROM, tested in the game by Match Viewer 2026-12-01)

A ROM whose fighting was built with chaos's own tool (his assembler run with the builder's settings, as the GLHL's)
has the patch's code where NOSE4Web's build has it, so every place the fight options hook matches, but `fightState`
did not know it (undefined), so the page locked the fight options. What such a build has of its own (from chaos's
`94_fight/scripts/fight_patch.asm`): the settings tables at `$200100` (`chkcnttab` 20,30,40,40: total checks needed
by game time; `chkftab`; `fgtatttab` 10,6: rating to start a fight, Regular / Arcade; `minfgttab`; `injtab`; the
GLHL's `chkcnttab` is 10,15,20,20 and `fgtatttab` 8,6); checkfight's clock test (`btst #0,(gmode).w` / `bne.w .exit`,
the `bne.w` at `$200238`, `6600 FF04`), which the GLHL's makes two `nop`s so fights can start with the clock stopped
too; the Fighting choice at `$FFDF00` (chaos's place; NOSE4Web moves it to `$FFF080`); its own menu (the changes at
`$F79AD`, `$F7ABA`, `$F7BAA` and the patch's menu data from `$2091EA`); the fight frames' art (`$9E726`).
`fightToolBuild` knows it by the patch's bytes with those skipped (and `SKIPPED`), the clock test either way and a
menu starting choice 0-2; `detectHacks` reports fighting unknown (left alone: the page cannot take it out or change
its choice) with `choices.fighting` the tool's starting choice, so the fight options are offered;
`fightCodeIn` (NOSE4Web's patch or the tool's) gates their `apply`. Late checks read the Fighting choice's RAM from
the code (`fightRam`, `$DF00` there). Tests: `tests/fighttool.test.ts` (a tool build made from NOSE4Web's).
Match Viewer's play test (GLHL base 984A728C; `glhl_tool_latefights` 22534DDF and `glhl_tool_all4` A6C31363, 62
runs): the menu as the base's ($FFDF00 1/0 with each press, starting On); 77 of 78 late fights from a pair's second
check, none with Fighting Off (128 late hits, `$DF00` 0 throughout); with the clock test gone ordinary fights also
start in stoppages, never two in one (the puck's fight flag turns later hits away), every stoppage resumed; one fight
a game turned away late-check matches with either player marked; fight momentum's timer went to every winner's team;
no instigator minors on `all4`; `$FFE000`-`$FFF9A0` unwritten on the base, so the options' RAM is free; the GLHL has
no plus-minus log, so `$FFDF00` is not overwritten in play.

### Late checks start fights (`lateCheckFights`) and instigator penalties (`instigator`, first `noInstigator`) (NHL 94 Genesis; added 2026-12-01, tested in the game by Match Viewer 2026-12-01)

Both need fighting on (the page and `nhl94Rules` turn them off with fighting; `apply` does nothing without it) and go
in after it. Design from Match Viewer's reading of collide94 and chaos's checkfight.

- **Late check** (`hacks.ts`, `lateCode`, `$160` bytes, placed with `place`): CCStart (a3 checker, a2 the one hit;
  only connecting checks, once each) stores `move.w #$100,impact(aN)` for both only while the clock is stopped; those
  two stores at `$13D0A` (`377C 0100 0032 357C 0100 0032`) become `jsr` + 3 nop. The code does the stores, then counts
  unless: fighting Off in the menu (`tst.w ($F080).w`, the address read from the ROM, `fightRam`), gmeog / gmhl
  (`$C2EA` bits 6 / 4), gsp > 2, gmode2 `$C2FA` bit 0, BA_PS_flags `$C2F2` bit 2, sfhor (`$C2EC` bit 7), the puck's
  fight flag (`$B7AD` bit 0), the puck's assignment neither pucknorm `$18` nor punflip `$1A`, either a goalie (position
  `$34` <= 0), either with pflags2 `$63` bit 0, 2 or 4 (`moveq #$15,d0` at `+$5A` and `+$62`; bit 2 is pf2unav,
  which setInjuryType sets on the injured player, and line changes and trips to the box set too. The first version
  had `#$11`, so a player lying injured after the whistle could be checked into a fight (a league, 2026-12-07;
  MV-confirmed the same day: the old builds gave 3 fights with an injured player in 52 late hits, the new ones 0 in
  100, other late fights unchanged on the same seeds). It reads as on, `lateCheckFightsOutdated`, and is replaced at the next apply). Count: 8 entries of 3 bytes (checker id, hit id, 1) at
  `$FFF064`-`$FFF07B`, id = roster index `$66` | (pflags `$62` & `$40`); full: replaced in turn (`$FFF07C`). The
  pair already there: the entry freed, then `movem.l d0-d4/a0-a3,-(sp)`; one fight a game's test called if its `jsr`
  is at `$20025E` (read at run time; refused: back through `.exit`, the check goes on); `jsr $2004CA` (ChkFightValue's
  `bset #0,$63(a2)` on: both fight bits, the instigator roll, a4 kept around it); `jmp $2002E2` (checkfight's fight-bit
  test: ChkCnt, `.cwd`, SF both, assfwatch, the puck's flag and punflip, `.exit`). With the fight on, `addq.l #4,sp /
  rts` leaves CCStart (no check animation, lock or FallDown over SPAfight).
- **Clear:** Endfaceoff's `bclr #gmclock,(gmode).w` `$FE40` and StartPer's `cmpi.w #3,(gsp).w` `$7866` (its `bne.w`
  reads the flags the code leaves) become `jsr`s to code that clears `$FFF064`-`$FFF07F`, then does the instruction.
- **Fights after a penalty** (`latePenalty`, NHL 94 Genesis, added 2026-12-29, MV-confirmed in the game 2026-12-29: 98 fights, 17 with a waiting
  penalty, B569208C, A3957894, E9E2FE9A, EDC393A2; not met: a waiting penalty that had itself injured someone;
  `docs/asm/latepenalty68k.asm`, 330 bytes, `tests/latepenalty.test.ts`): the one hit may have pf2pen (the mask at
  `+$62` is `#$05`), and `.start`'s `jsr $2004CA` (`+$122`) goes to the new code, which ends there. The game drops a
  second penalty with pf2pen set (AddPenalty2), so the code clears it as the fight starts, and both entries stay the
  player's. InProgress takes the last entry first: the major, for which the player skates to the box, then the other,
  announced and logged with the player in the box and no second skate. One box time a player, so the roster's last
  skater with box word -2 (the bench; -1 if none is left by then) holds that one, and the team plays short. No fight
  with no skater on the bench, with the entry not called or already logged (bit 7 of its SCnum byte clear), or for a
  `$26`, `$28` or `$2A` entry. Two hooks in `.Sa`: `$122FC` (`ext.w d0 / addi.w #$102,d0`) to `+$A2`, which finds such
  a penalty (the player's box word over 0 with bit 13, just called), sets d0 to the bench player's place, moves the
  minutes to the penalized player where `$12302`'s `add.b` is in place, and points a3 so that `pnum(a3)` is
  `$FFF07F`, which holds that place; `$12376` (`move.w #asspenalty,d0 / bsr.w assreplace`) to `+$126`, which for that a3 skips the
  trip and clears the entry. With `instigatorPims`, every fight's `$2A` entry with a known fighter goes the same way:
  the teammate's pf2pen is cleared and they stay on the ice.
- **No instigator:** ChkFightValue's `beq.w rtss` after `tst.w (OptPen).w` at `$2004DE` (`6700 FC5E`) becomes `bra.w`
  (`6000 FC5E`); `fight.ts` `SKIPPED` holds it. Late fights included.
- **Instigator penalties** (2026-12-01, the GLHL's request: instigators after the whistle, none in play): `noInstigator`
  became `instigator`, a choice: `every` (the patch's), `late`, `never` (the `bra.w` above). `late`: the `tst.w
  (OptPen).w / beq.w` at `$2004DA` becomes `jsr` / `nop` to 24 bytes (`4A78 <OptPen> 670A 0838 0000 C2EA 6702 4E75
  588F 4EF9 0020013E`): no penalties or the clock running (gmode `$C2EA` bit 0, gmclock, clear) drop the return and
  go to rtss (`$20013E`, the `beq.w`'s target), else back to the roll. Late checks' fights get it; in a tool build
  whose clock test is out, so do ordinary fights in a stoppage. `SKIPPED` holds `$2004DA`-`$2004E1`. The code is found
  from the jsr in the fight block, so taking fighting out removes it first (`removeFight`). Tested in the game by Match
  Viewer 2026-12-01 (B4E96C4B GLHL, C08CE34D retail): late fights got one 28% of the time (the HV-counter roll, 21-22%
  before), always to the starter's team, never the starter; none in 203 fights in play, both majors as before; GLHL
  fights in a stoppage 2 of 5; Penalties Off none; both paths return cleanly, every stoppage resumed.
- **Always after the whistle** (`lateAlways`, 2026-12-02, the GLHL's request): the same
  hook, 30 bytes (`4A78 <OptPen> 6710 0838 0000 C2EA 6708 588F 4EF9 002004F0 588F 4EF9 0020013E`): with the clock
  stopped it drops the return and goes to `$2004F0` (`movea.l a3,a4`), past the roll. The patch's loop then looks for a
  teammate on the ice who is not the goalie, has caused no penalty (`$63` bit 4) and is available (bit 2); with none,
  no minor. Both after-the-whistle choices need the roll at `$2004E2` as the patch has it. Tested in the game by Match
  Viewer 2026-12-02 (A27C05C7 GLHL, 96D72799 retail; 37 games): 93 of 99 late fights gave one, the other 6 had no
  teammate who could take it; GLHL fights in a stoppage 6 of 6; none in 266 fights in play or 72 with Penalties Off; all
  717 stoppages resumed. The first eligible teammate in record order takes it. Each late fight takes three players off,
  so teams run short sooner: at restarts a team had 1 skater 17 times and 2 skaters 14 times in 222 (retail, 70 fights).
- **Always after the whistle, sometimes during play** (`lateAlwaysPlay`, 2026-12-03): the
  same hook, 32 bytes (`4A78 <OptPen> 6710 0838 0000 C2EA 6710 588F 4EF9 002004F0 588F 4EF9 0020013E 4E75`): as
  `lateAlways` with the clock stopped or Penalties Off, but with the clock running it returns to the patch's roll.
  Tested in the game by Match Viewer (472FE547, 17 computer games): 37 of 39 late fights gave one, the other 2 had no
  teammate who could take it; fights in play 41 of 148 (28%), 31 of 152 (20%) with the change undone, a gap within
  chance, and 0 of 57 with `lateAlways` (AC490AA1); none with Penalties Off; both majors in every fight that could be
  checked; play resumed after every stoppage. The penalty summary is full at 59 entries.
- **NHL '95** (`instigator` in `nhl95hacks.ts`, `instigator95`; added 2026-12-04, tested in the game by Match Viewer the same day): `patch`
  (the patch's roll), `always`, `never`. The patch's own fights start in play only (try_start wants `$FFBEF0` bit 0
  clear); the choices by the clock came with late checks (the ports, below). In the willingness test `$1E04F4`, once both are fighting: `tst.w ($CC5A).w / beq.w $1E05BC`,
  the beq.w at `$1E0562` (`6700 0058`) to `bra.w` for never; the roll's `bne.w` at `$1E0570` (`6600 004A`, after
  `move.w $C00008,d0 / andi.w #3`) to two `nop`s for always. The loop after it gives `$2A` to the first teammate on the
  ice who can take it. `fightMode` skips the two branches when they are these. There is no fight injuries option: the
  patch leaves injuries out, and the user kept it so (2026-12-04). Tests: `tests/nhl95instigator.test.ts`.
  Match Viewer, 680 fights in computer games on six ROMs (100 a ROM with Penalties On): `patch` gave one in 43 of 200
  (22%), `always` 200 of 200, `never` 0 of 200; none in 60 fights with Penalties Off; always to the starter's team and its
  first teammate who could serve it, never a fighter or the goalie; both majors every time; the skaters on the ice right
  every game second until the box was empty, with Fights 4 on 4 too (then 3 skaters against 4); 16 whole games finished.
  A team with no teammate to serve it never came up, so that case is untested.
- RAM `$FFF064`-`$FFF07F`: free on every league ROM Match Viewer measured; not cleared by Begin (stops at `$FFDF02`).
  Tests: `tests/latefights.test.ts` (a small 68000 interpreter runs the count, the tests and the clears).
- **Match Viewer's play test** (55 games, 579 stoppages): 102 of 102 late fights came on one checker's second landed
  late check; one check alone, or two checkers on one player, never fought; the table was empty after every drop and
  cleared at period start; every skip held (final whistle `gmode $41`, goalies, penalized players, a fight already
  on, puckfaceoff/puckfaceoff2, sfhor); fighters never knocked down by CCStart's second call. The puck stays on
  pucknorm only about 162 frames after an ordinary whistle (338 on the GLHL build), so the second check must come
  quickly (MV's second hits: 44-226 frames, median 125). The instigator roll is the HV counter's low two bits
  (`move.w $C00008,d0 / andi.w #3`), not random: 21% of late fights, 10% of ordinary ones here, but 72 of 300
  ordinary ones (24%) in the larger count of `lateAlwaysPlay`, so about 1 in 4; `noInstigator` gave none.

**NHL '95 and SNES ports** (`lateCheckFights` in `nhl95hacks.ts` and `sneshacks.ts`; added 2026-12-04, tested in the game
by Match Viewer the same day: 1,763 late fights in 5,266 stoppages on ten ROMs, every one the same checker's second on
the same opponent; instigators in about 1 late fight in 4 on the patch's rule, 332 of 332 with `lateAlways` and the SNES's
5, 247 of 260 on '95's `lateAlwaysPlay`, the rest with 9 or more a side in the box). Same rule, same skips, same 8 entries;
each needs that game's fighting on. A person can do it: about 162 frames after a whistle. Late checks count again in
the same stoppage once a penalty shot is over (seen on '95; left so).

- **NHL '95** (`LATE_CHECK_CODE95`, `$178` bytes, NHL_95, W18, W18p): a connecting check reaches `.nofight` `$7AD8E` in
  CCStart once; its `move.w (a2),d0 / sub.w (a3),d0 / move.w Ypos(a2),d1` become `jsr` + nop. Counts with gmode `$BEF0`
  bit 0 set unless: the Fighting row Off (`$CC63`), gmode bits 6 / 4, gsp `$C020` > 2, gmode2 `$BF00` bit 0, `$BEF8`
  bits 2 / 3, `$BEF2` bit 7, `$BF06` bit 7, the puck's flag `$B3C5` bit 0, the puck's assignment neither 1 (pucknorm)
  nor 5 (puckunflip), a goalie, or pflags2 `$63` bits 0 / 2 / 4 (`moveq #$15`; the first version, `#$11`, left out
  pf2unav, so a player lying injured could be checked into a fight: fixed 2026-12-09 as on the Genesis, the old one
  read as on, `nhl95LateCheckFightsOutdated`, and replaced at the next apply; MV-confirmed 2026-12-09 with the unavailable bit forced
  on the player hit or the checker: old ROM fought at 33 of 40 stoppages, fixed never, other late fights identical). The fight: one fight a game's test if its `jsr` is at
  `$1E03A4`, `jsr $1E054E` (both bits, the instigator roll), `jmp $1E03DE`. Cleared at Endfaceoff `$88C68` and StartPer
  `$9E04`. RAM `$FFF75C`-`$FFF777`.
- **NHL '95 instigator by the clock**: `late`, `lateAlways`, `lateAlwaysPlay` as above: `tst.w ($CC5A).w / beq.w` at
  `$1E055E` becomes `jsr` / nop (`INSTIGATOR_CODES95`), out to `$1E05BC`, past the roll to `$1E0574`. Amounts `always`
  and `never` as before. `fightMode` skips the 8 bytes.
- **SNES** (`lateCheckPlaces`, `lateCode`): in the check, `lda gmclock / beq / lda #$0100 / sta impact,x / sta impact,y`
  (found by its code, once in every build: `$F2040` in the original game, `$F205B` in McMarkis's) has its two stores
  turned into `jsl` + 2 nop; X the checker, Y the one hit. Skips: McMarkis's OptFights (`$E708`) neither 0 nor 2, gmode
  `$15D4` & `$0050`, a fight on (`$147D`, or McMarkis's long `$E700`), sfhor `$15DA`, shootout `$1D81`, penalty shot
  `$163A` / `$1E9B`, one given (`$1E8D` not negative), gsp `$1630` >= 3, the game clock `$1632` 0, the puck on neither
  `$18` nor `$1A`, a goalie or one gone (position `$0F43` <= 0), pflags `$1283` & `$5400` (fighting, pf2unav `$1000`, a penalty; the first version's
  `$4400` let a player lying injured be checked into a fight: fixed 2026-12-09, the old one an earlier version in
  `vaultVersions`, replaced at the next apply; MV-confirmed 2026-12-09 on retail and nhl94_2026 with `$1000` forced:
  old ROMs fought at 16-20 of 40 stoppages, fixed never, other late fights identical. The game's own bench/box mark
  comes ~180 frames after a whistle, mostly past the ~162-frame window, so in practice the bug needed an injury). **Not after a period's horn,
  unlike on the Genesis**: on the SNES the period's end is the referee's own scene, which a fight would take the place
  of (McMarkis's fights have the same rule).
- The SNES fight starts by the fights' own code past their willingness test: checkfight's pushes of `$89`-`$C4`, a3
  `$95` and a2 `$91`, both `$0400` flags, then `jml` to the place after `bit #pffight / bne / jmp`. One fight a game is
  asked through its `jsl` at run time. Afterwards the code drops its return and leaves the check. NOSE4Web's 1 MB fights
  also get Pencntdwn `$1620` cleared (McMarkis's do it themselves) and F_SetInst called with the checker put in a
  shoulder check (SPA `$F27A`, put back), after 1 roll in 4 when that code is the patch's own; McMarkis's SetInstigator
  picks the more willing fighter's team, so the checker's rating `$1463,x` is `$FFFF` while it runs.
- SNES clear: Endfaceoff's `stz replaydelay / stz gmclock` becomes `jsl` + 2 nop. No period-start clear: every period
  opens with a drop. RAM, 9 words: `$7E:FED0`-`$FEE1`, SA-1 `$40:58A0`-`$58B1`; never written in Match Viewer's whole-game
  captures (`$7E:FE80` up on all LoROM and SA-1 builds, `$40:5800`-`$59FF` on both SA-1 builds) but by NOSE4Web's own
  one fight a game, organ and collision options, which are elsewhere in them.
- **SNES instigator by the clock**: amounts 3 (some, only after the whistle), 4 (always after it, never in play) and 5
  (always after it, sometimes in play). McMarkis's SetInstigator: 3 and 4 gate its `lda.l OptPen` with gmclock `$15D6`,
  4 also NOPs the roll's `bne`, 5 sends the roll's `jsl randoma` to code that gives 0 with the clock stopped. The 1 MB
  fights: `jsl` at F_SetInst's 6 bytes to the every-fight code behind a clock test (3 with a roll of 1 in 4); 5 keeps
  the patch's own shoulder check test in play, so almost none there.
- Tests: `tests/nhl95latefights.test.ts`, `tests/sneslatefights.test.ts` (with the interpreter `tests/mini65816.ts`).

### Fight injuries (`fightInjuries`) (NHL 94 Genesis with fighting; added 2026-12-02 at the GLHL's request, tested in the game by Match Viewer 2026-12-02)

chkhit's `.FightFall` hurts the loser for the game when `randomd0(injtab)` <= the winner's Checking in play (`$75(a0)`:
rating x 5 with hot / cold, 0 to 30). `injtab` is `$200116`: 60, Arcade 45. So (rating x 5 + 1) / 60: 27% at 3, 35% at 4,
43% at 5, 52% at 6. The 60 is NHLPA 93's, where Checking in play stopped at 15.

- `$200814`: `4EB9 00011086` (jsr randomd0) / `B028 0075` (cmp.b $75(a0),d0) / `6E00 0034` (bgt.w .fall).
- **`half` / `quarter`:** the `jsr` goes to 18 bytes: `E348` or `E548` (lsl.w #1 or #2,d0) `4EB9 00011086 0C40 007F 6302 707F
  4E75`. The result is held to 127 as the `cmp.b` is signed: a range over 128 in `injtab` itself would hurt more players.
- **`never`:** the `bgt.w` becomes `bra.w` (`6000 0034`).
- The Injuries option (`injuries`) is for hits only: a fight writes its own `$112C` over setInjuryType's result.
  Its SNES original bytes are worked out from the ROM (setInjuryType starts `$73` before its `lda #7`; InjCntDown is
  the `dec` 9 bytes before that), so a ROM saved with any choice can take another (2026-12-31).
- Works in tool builds too (`fightCodeIn`); `SKIPPED` in `fight.ts` holds the 14 bytes. Tests: `tests/fightinjuries.test.ts`.
- **Match Viewer's test** (GLHL / retail, 1,500 falls a cell): rating 3 27 / 27%, half 14 / 13%, quarter 7 / 6%; rating 6 53 /
  50%, 26 / 24%, 15 / 13%; never 0 of 18,000. The fights themselves (winner, fall, penalties) the same in 140 replayed.

### Fight banner fix (`fightBannerFix`) (NHL 94 Genesis with fighting; added 2026-12-06 from a league report with two videos; Match Viewer-confirmed in the game 2026-12-06: offside and goal fights, the calls after, the three stars)

The patch's `banner` (`$200970`) frames the two fighters' names over the top of the rink, centred on column `$F`, rows 1 to 5,
90 frames after the fight starts (the fighter whose facedir is 2: `move.w #$5A,$46(a3)` at `$20059A`, then `sub.w d7` /
`bcc` / `bsr.w banner`). It first calls `box` (`$18A56`: blanks 19 x 8 tiles at column `$B`, row 2), which is why a GOAL! box
goes at once. It does not close the referee's window (`RefRamMap`, 8 x 7 tiles at column 1, row 2, sent by vblank's
`showref`; the call's box under it, 13 x 3 at column 0, row `$A`). If the referee is still animating (an offside, a goal),
SetPA2 (`$1268A`) blanks that window when the animation ends (PushRef `$126F8` with `d0 = $40`), and the banner's left end
goes with it: "80 Ai" of "80 Aidan Bohaczek" in the league's video.

- **The fix:** `$20059A` becomes `jsr` to 40 bytes: `377C 005A 0046` (the delay, as before), `0C78 0004 C3F4` / `6718` (game
  over, RefPen 4: leave the referee to the three stars), `31FC FFFF C3F0` / `31FC FFFF C3F2` (RefCnt and RefStep -1: the
  referee idle, so UpdatePA does nothing), `2F00 7040 4EB9 000126F8 201F` (blank the window and the call's box, d0 kept),
  `4E75`. The window reaches the screen at the next vblank, 90 frames before the banner. A penalty called later (SetPA)
  starts the referee again.
- **What else reads the referee being idle** (RefCnt and RefStep negative): InProgress (`penalty94`, the penalty box
  sequence) waits for it, but the switch to the penalty box view sets both afresh first; the offside check's little
  referee (`logic94`, `.dref`: PushRef when RefCnt is negative) can show or clear the window during the fight, as it
  can in any fight in play in the original. Both are for Match Viewer to watch.
- Works in tool builds too (`fightCodeIn`); `SKIPPED` in `fight.ts` holds the 6 bytes; taken out with fighting
  (`removeFight`). In the Fighting group after Fighting. Tests: `tests/fightbanner.test.ts`.

### Fight limit (`fightLimit`) (NHL 94 Genesis with fighting; added 2026-12-06 at a league's request; Match Viewer-confirmed in the game 2026-12-06, NHL 94 and GLHL)

After 1 to 5 fights in a game (0: off), won, lost or drawn, a player is out for the rest of it, as for a game misconduct.

- **Counted at `.Sa` (current version `'draws'`, 2026-12-09; not yet tested in the game):** Match Viewer found that
  `.FightFall` runs only for a fight with a winner: 6 of 67 fights ended with two `$26` majors and no `$28` and were
  counted for no one. Every fight's two majors (`$26`, or `$28` for the one `.FightFall` marks) are logged at `.Sa`,
  so the count moved there, into the `.Sa` hook at `$12316` (code `+0`; a0 the PenBuf entry, a2 the team, from
  `movea.w #tmstruct`, so `$FFFFC6CE` sign-extended, d0 the player x 2, d2 the time). For a fight's major: count + 1;
  at the limit (`+$39`) the Game Misconduct line, minutes and PIMs (the line routine `+$CA`, penalty `$14`), after
  the `$0A` if the misconduct is on; below it, from the misconduct's fight (`+$41`, `$FF` none), the mark and `$0A`.
  Then, for any penalty of a player at the limit (`+$AB`), bit 12 into d2, as before. A count of `$FE` or more (out
  by Instigator misconducts) counts no more. The fight's end (`$2007EA`) is left as the patch has it. The code is
  `$234` bytes: clear `+$122`, lineup `+$13C`, display `+$178`, the misconduct's whistle `+$1C0` (hooked for the
  limit alone too). The
  points below describe the earlier versions (`first`, `minutes`, `misconduct`), which still read as on and are
  replaced at the next apply.

- **The fight's end:** `.FightFall`'s `addi.w #$258,(crowdlevel).w` at `$2007EA` (`0678 0258 B89C`, a0 the winner, a3
  the loser; fight momentum hooks the `move.w #$FFFF,$44(a0)` just before it) becomes `jsr` code `+$00` that counts both
  fighters (`+$18`): a byte a player at `$FFF760` + roster index (`$66(aN)`), `+$20` for the visitors (pflags `$62` bit
  6). At the limit (the byte at `+$3F`, in `cmpi.b #n,0(a2,d1.w)`) it writes `$112C` to the player's box word (tmpdst,
  `$66` + index x 2 of the team struct `$FFC6CE`, visitors `+$364`), as the patch does for a fight's hurt loser: bit 12
  ($1000) hurt, so the major goes over it and they stay in the box (`fightpairing.ts`). Then the `addi`.
- **The game's start:** StartGame's `jsr setupice` at `$77D2` (`4EB9 000169FA`) goes to `+$4E`, which clears the 64
  bytes and jumps to the jsr's own target. (One fight a game retargets `$77D8`.)
- **Keeping the mark (Match Viewer, GLHL):** where fights start in running play (late checks) the fighter skates on,
  a line change writes `$FFFE`/`$FFFF` over the `$112C`, the major stored at the whistle has no bit 12, and the box
  clock lets him out (box word `$0000`). Two more hooks fix it:
  - SetPlList's `movea.w #PlList,a4` / `clr.l (a4)` at `$15832` (`387C CF14 4294`) becomes `jsr +$68`: for each of
    the team's 32 counts at the limit whose box word is 0 or less, `$112C` again; then the two instructions. Every
    lineup is chosen there, so the player is never picked.
  - `.Sa`'s `tst.w tmpdst(a2,d0.w)` / `bmi.w .3` at `$12316` (`4A72 0066 6B00 0010`) becomes `jsr +$A4` / `bmi.s .3`
    (`6B0E`): for a player at the limit, bit 12 into the penalty's time (d2), then the `tst`. The penalty then works
    as it does for the patch's hurt loser: it does not leave the team short-handed (InProgress_ap passes over bit 12),
    and when it ends the player stays out (`$1000`).
  - Not where `penaltySeconds` (`$1230C`-`$12315`) or `fightSeconds` (`$1232C`) are.
- **A team with no one left** (Match Viewer, GLHL with every fighting rating held at 14, about 75 fights a game):
  SetPlList's `.unavail` finds no substitute in the sublist or the roster and leaves the wanted player in his slot,
  so forcepldata / setplayer put him on (`$FFFF`), marked or in the box. The original does the same with boxed
  players. Kept as it is (the commissioner, 2026-12-06): the last resort, rare at normal fight rates. Match Viewer
  found no write through the other team's objects (the lineup fix's overrun) in these returns.
- **10 penalty minutes at the limit** (a league's request, 2026-12-07; MV-confirmed in the game 2026-12-07: 22 players reached the limit on
  limit 2 and limit 3 builds, each +10 once on their byte and the team's total, no one below the limit): at the limit, after
  the `$112C`, `addi.w #10,8(a1)` (the team's tmPenmin), and where `$12302` still holds .Sa's `add.b d2,0(a2,d0.w)`
  (`D532`; bodychecks makes it nops and the byte counts checks) `addi.b #10` to the player's byte at `+$102` + index.
  The code was `$EC` bytes: clear `+$6A`, SetPlList `+$84`, .Sa `+$C0` (version 'minutes', 9ff5146).
- **Game misconduct line** (the league, 2026-12-07; Match Viewer confirmed it in the game: one line per player at the
  limit, at the fight's time, most often just before that fight's majors; the team's PIM +10 and Penalties +1; no power
  play or box time; a full log takes it in the hidden 60th slot; a 'first' ROM upgraded plays frame for frame as
  before. A player sent back out by the game's last resort, who fights again, gets the line, the 10 PIMs and the
  penalty again each time): at the limit, also `addq.w
  #1,tmPenalties(a1)` (`+6`) and a PenSum entry (`$C5DE`, PenSumLength `$C5DC`, as .Sa adds one, the last overwritten
  when full at `$EC`): the time `(gsp ror 2 | PerTimeTotal $C46C) - gameclock $C468` (GetPeriodTimeRemaining's), the
  penalty `$14` (PenNoText, 0 minutes, which .Sa never logs) with bit 7 for the visitors, the roster index. New penalty
  numbers are no way (Penaltylist has no room after `$3C`). DisplayPenaltyEntry's `movea.l #Penaltylist,a3 / adda.w
  0(a3,d0.w),a3` at `$9370` (`267C 0001 8E0C D6F3 0000`, after `andi.w #$7F,d0`) becomes `jsr` / 2 nop to code that
  points a3, for `$14`, at its own record (`010A`, 10 minutes, String "Game Misconduct"), so the screen prints 10 and
  the name; injury names' hook at `$93BA` prints the name from a3, so the two go together. A save-state tool reads `$14`
  as PenNoText. Code `$156` bytes: clear `+$A8`, SetPlList `+$C2`, .Sa `+$FE`, the display `+$12A`. The versions
  ('first' 87a54a7 `$D0`, 'minutes' `$EC`, 'misconduct') are all read (`limitFound`, `fightLimitOutdated`), the
  older ones replaced at the next apply. Tests: `tests/fightlimit.test.ts`.
- RAM `$FFF760`-`$FFF79F` (Match Viewer found `$FFE000`-`$FFFEBF` unwritten but for NOSE4Web's blocks). `SKIPPED` in
  `fight.ts` holds the 6 bytes; taken out with fighting. With One fight a game on, a limit of 2 or more never comes.
  Tests: `tests/fightlimit.test.ts`.

### 10-minute misconduct for fights (`fightMisconduct`) (NHL 94 Genesis with fighting; added 2026-12-09 at a league's request; MV-confirmed in the game 2026-12-09: 15:00 served in full at even strength, +10 PIMs, summary lines, limit 3, late-check fights; draws counted from the same day, MV-confirmed 2026-12-09)

- From a player's set fight of a game (1-5) on, below the fight limit, each fight also gives a 10-minute misconduct:
  10 PIMs (team `tmPenmin`, the player's byte unless bodychecks takes the add.b), a PenSum line with penalty `$0A`
  (PenWhistle: 0 minutes, never logged otherwise) shown as 10 minutes "Misconduct", and 10 more minutes in the box
  with the team not short. A save-state tool reads `$0A` as a whistle.
- The fight limit's code, version `'draws'` (see Fight limit; limit byte `+$39` and `+$AB`, `$FF` = none,
  misconduct byte `+$41` and `+$4D`, instigator flag `+$5B`; `$234` bytes, clear `+$122`, display `+$178`, whistle
  `+$1C0`): at `.Sa`, as a fight's major is logged (draws too), it marks the fighter at `$FFF7B0` + the count's index
  (`$FFF7B0`-`$FFF7EF`; the game's start clears `$FFF760`-`$FFF82F`). DisplayPenaltyEntry's hook adds `$0A`'s
  record. (The version MV first tested, `'ten'`, counted at the fight's end and missed draws; never released.)
- One misconduct a fight at most: a fighter already marked gets no second `$0A` (with Instigator misconducts too).
  At the limit, with the misconduct on, the fighter gets the `$0A` line and minutes as well as the game misconduct
  (league, 2026-12-09: the third fight 10 + game misconduct; not yet tested in the game). The limit alone gives the
  game misconduct only, as MV tested it.
- A fighter hurt in the fight (bit 12) still gets the `$0A` line and minutes, but no added time: they are out anyway.
- The time: added only at the whistle, after InProgress has stored and paired both majors (adding it earlier would
  stop them pairing as coincidental). InProgress's `.4` `bclr #gmpen,(gmode).w` (`$123B2`, `08B8 0002 C2EA`) becomes
  a jsr to code (`+$1C0`) that clears each mark and, for a box word with bit 14 (coincidental) and not bit 12 (hurt),
  adds 10 x the seconds a minute (the mulu's word at `$12310`, Penalty time) to the time, at most `$7FF`. A
  coincidental time counts down on its own and clears; the player comes back at the next change.
- Box times carry over the intermission: the other games' highlight (StartHL2) runs restoreteams, which puts every
  slot on the bench, but StartHL2 saves `$5BF` words from `$C2EA` (both team structs) first and restores them after.
- Not with Fights 4 on 4 (no pairing): `applyLimit` refuses. Tests: `tests/fightmisconduct.test.ts` (runs the code
  in `tests/m68k.ts`).

### Instigator misconducts (`instigatorMisconduct`) (NHL 94 Genesis with fighting and `instigatorPims`; added 2026-12-09 at a league's request; MV-confirmed in the game 2026-12-09 after one fix: 2nd instigator and 3rd fight out, teammate's minor 2:00 with the power play, no doubled misconduct)

- The league's rule: an instigator gets 2 + 5 + 10 PIMs; a player's second instigator in a game adds a game
  misconduct, as a third fight does.
- In the fight limit's code (flag byte `+$5B`, `moveq #1,d3` on, `#0` off). At `.Sa`, a `$2A` entry: the fighter is
  the byte at `$FFF7A0` + the entry's second byte, which `instigatorPims` writes (its place + 1; 0 = none, nothing
  done), so `applyLimit` refuses without `instigatorPims`. Their instigator count (a byte at `$FFF7F0` + the count's
  index, cleared at the game's start) goes up; they get the `$0A` misconduct unless marked already; at the second,
  unless out already, the `$14` line and their fight count set to `$FF`, so they are at every limit (none is `$FF`
  too): bit 12 into their penalties' times and SetPlList keeps them out. Their own major at the same whistle (the
  minor is called as the fight starts, so it is logged first) then counts no more (`$FE` or more is out).
- The teammate's minor, its time and the team's power play are as before: a `$2A` entry with a fighter skips the
  bit 12 check (`+$A2`, `bra.s` to the `movem`). The first trial checked a count at the caller's d1, which in the game
  was the fighter's, so a fighter put out took the teammate out too (box word `$3078`, team not short; MV 2026-12-09).
  The 10 minutes are added at the whistle as for the fight misconduct (the fighter's major is coincidental). Not with
  Fights 4 on 4.
- A fighter hurt in the fight (bit 12) gets the misconduct's PIMs and line but not its 10 box minutes (the whistle code
  leaves hurt times alone); they are out injured anyway (MV 2026-12-09).
- Tests: `tests/fightmisconduct.test.ts`.

### Fight gloves (NHL 94 Genesis with fighting; no option)

- chaos's fighting has one gloves-and-stick object (glovestruct `$FFBE5C`), placed by upgloves each frame at glovecords
  (`$FFBEE2`, X / 4 and Y / 4 bytes, written only as a fight starts; X 0 = off the ice).
- puckfaceoff2's set-up already clears glovecords (`$F91A`, `clr.w $BEE2`), so the pile leaves the ice at each faceoff
  (MV-checked 2026-12-09, 33 fights). Only a second fight in the same stoppage moves the one pile to the new fight.
- An option that cleared it again at Endfaceoff (`fightGlovesClear`, 2026-12-09) was dropped before release: it
  changed nothing in the game.

### Instigator minutes to the fighter (`instigatorPims`) (NHL 94 Genesis with fighting; added 2026-12-07 at a league's request; MV-confirmed in the game 2026-12-07: 281 of 281 instigator calls credited to the fighter, a teammate served each, power plays as on the bases)

chaos's ChkFightValue gives the instigator penalty (PenInst `$2A`) to a teammate on the ice of the fighter who started
it (a4 the fighter, a3 the teammate): one player holds one box time, and AddPenalty2 drops a second penalty for a
player with one pending (pflags2 bit 4, pf2pen), and the fighter's major comes at the fight's end. So the teammate
serves it and his team plays short, which stays; but he also gets its minutes. With this on the fighter gets them. (The
league first asked for it served by the fighter as a misconduct, with no power play; built, then dropped by them before
testing, 2026-12-07.)

- **The call** (`$20052A`, `303C 002A 4EB9 00011F62`) becomes `jsr +$3C` / two nops: the fighter's roster place + 1
  goes in a byte at `$FFF7A0` + the teammate's SCnum (0-11; SCnum+1, `$53`, is the PenBuf entry's second byte), then
  `move.w #$2A,d0` / `jmp AddPenalty2`.
- **The summary's player** (.Sa `$122F2`, `move.b pnum(a3),d0` / `move.b d0,(a4)`) becomes `jsr +$0`: for a `$2A`
  entry (`(a0)`) the kept fighter's place, so the penalty summary, TempPlOffset (the referee's call) and the PIM byte
  name him. The team's totals were the same team's already.
- **The box word** (.Sa `$12306`, `subi.w #$102,d0` / `asl.w #1,d0`) becomes `jsr +$26`: the two, then for a `$2A`
  entry d0 = `pnum(a3)` x 2, the teammate's again, so the time, the coincidental search, the box list and the trip to
  the box are his, as before.
- `$FFF7A0`-`$FFF7AB` is not cleared; each call writes before its penalty is handled. `SKIPPED` in `fight.ts` holds the
  10 bytes; taken out with fighting. In the Fighting group after Instigator penalties. Tests:
  `tests/instigatorpims.test.ts`.

### No stoppage fights with injured players (`injuredFightFix`) (NHL 94 Genesis, fighting tool builds whose clock test is out, as the GLHL's; added 2026-12-07; MV-confirmed in the game 2026-12-07, 2501BE3E: with locks cleared and impacts forced, the new test stopped all 97 calls pairing the injured player with an unpenalized opponent; stoppage, late and in-play fight rates as before; every stoppage resumed)

- Why: with checkfight's clock test (`$200238`) nopped, checkfight starts fights after the whistle too. It skips
  a player locked in an animation (pflags `$62` bit 5) or with a penalty (pflags2 `$63` bit 4), not one unavailable
  (pf2unav, bit 2, which setInjuryType sets). Match Viewer's trace (2026-12-07, 17 injury stoppages): the injured
  player's lock usually lasts until his substitute takes his record, but once, a fight at the same stoppage held up the
  line change, the lock ended about 900 frames before it, and a check on him could have reached ChkFightValue's roll.
- How: the `btst #0,(gmode).w` left before the nops (`$200232`, `0838 0000 C2EA`) becomes `jsr` to 30 bytes
  (`0838 0000 C2EA 6710 082B 0002 0063 660A 082A 0002 0063 6602 4E75 588F 4E75`): with the clock running, back (fights
  in play as before); stopped, either player with bit 2 drops the return and rts's to checkcx, as checkfight's own
  `bne.w rtss` (nothing is pushed yet). The tool's nops stay.
- `fightToolBuild` accepts the jsr there where the clock test is nops. Detect: off where the btst is there, unknown
  where something else is; not offered (off, apply does nothing) on NOSE4Web's builds or tool builds with the clock
  test. Late checks (above) do the same test in their own code. Tests: `tests/fighttool.test.ts`.

### No flip passes (`noFlips`, all three games; added 2026-12-17 at the user's request; MV-confirmed in the game 2026-12-17 on all three, NHL 94's A-count fix included: an A pick held 2-20 frames shuts the
box for good, held on it opens again after 128 frames (never with `holdALines`), a new press after 14; a carrier left
standing with A held can lose the puck to a computer poke, as with the box open)

The carrier's flip, a lifted pass, is gone: a person's button for it does nothing with the puck, the button's other
uses stay. On the Genesis the computer's flips (its clears) are as in the original game since 2026-12-18 (people-only
version, MV-confirmed in the game 2026-12-18 on NHL 94 retail, a 1-on-1 build and '95: no flip by a person, and all 23
saved computer clears, 10 in NHL 94 and 13 in '95, the same as the original's; in the 1-on-1 build the computer never
flipped in the games played, so its clear there is confirmed by the bytes only); on the SNES the computer's dump-ins
never start.

The first Genesis version (2026-12-17, the one MV confirmed) also made dopass's `beq.w .noot` a `bra.w` (`6700 0028` ->
`6000 0028`, NHL 94 `$BC84`, '95 `$84528`), so the computer's clears were ordinary passes. But the computer sets no
passdir before its clear, so they went in a stale direction: 19 of 28 more than 45 degrees off up-ice, against 2 in the
original (MV, 2026-12-18, NHL 94). It reads as on (`noFlipsOutdated`, `nhl95NoFlipsOutdated`) and is replaced when the
hacks are next applied (on '95, when `noFlips` is asked for).

- **NHL 94 Genesis:** doinput_ispc's A (let go; or held 15 frames, with the line change box; `holdALines`'s too)
  does `bset #3,(sflags5).w` (`$C2F6`) and goes to setpassmode (`$BC06`); dopass's `bclr #3,(sflags5).w / beq.w .noot`
  (`$BC7E`) takes OneTimerTarget / OneTimerPass (onetimerheight `$12`, or `$3A` with sflags6 bit 2) when the bit was
  set. The computer sets it to clear the puck (`$E2D4`, then `jmp dopass`). setpassmode's `move.w facedir(a3),(passdir).w`
  (`31EB 0054 BEDC`) becomes `jsr` to `NO_FLIP_CODE` (`docs/asm/noflip68k.asm`, 52 bytes): with the bit set and a
  person's carrier (pflags bit 3), the bit is cleared, the pad's A count (aholdtimer `$D41E`, `$D41F` for d4 not 0)
  set to `$80`, and setpassmode left (`addq.l #4,sp / rts`): no pass mode, the puck kept; A held still opens the box
  (SetLCmode). The count: retail's hold path, A held with the count at 0, comes back every frame; with the puck kept,
  picking the A row with A held 2 frames or more shut the box for one frame and opened it again (MV, 2026-12-17). $80
  counts down 128 frames before it can open again (signed: subq / bpl / clamp at 0); a new press of A sets 15 as before.
  With `holdALines` its count is cleared by its own code. Else the move and rts. All three of a
  person's `bset`s (`$B7AC`, `$B7D2`, `$B7F2`) go through setpassmode; the computer's does not. B's passes go to
  setpassmode without the bit, as before.
- **NHL '95:** the same code with '95's RAM (`NO_FLIP_CODE95`: sflags5 `$BEFC`, passdir `$BADA`) at setpassmode
  `$844C0`; dopass's `bclr` at `$84522` and `beq.w` at `$84528` as they were. '95 flips only on A let go outside the
  attacking zone (in it A is a fake shot, kept); A held opens the box without a flip already.
- **SNES:** no lifted pass in dopass; the flip is the dump-in (assignment `adumpin` `$14`, assdumpin: puckvz `$10E0`
  + random, `jsl puckflip`). doinput's `.18` for a carrier: `bit #$4000 / bne .t3` (Y; .t3 `lda #adumpin / jml
  assinsert`) becomes `bne +0` (`D0 18` -> `D0 00`, retail `$9F:C300`); chk4shot's `lda seed / and #3 / bne / jmp
  StartDumpIn` (under threat, 1 in 4) becomes `bra` (`D0` -> `80`, retail `$9E:DF07`), on to its shot and chk4pass.
  Patterns `c5..f0..a5..890080d0..890040d0..bd....f0` (+15) and `ad....290300..034c....a92000` (+6), the changed byte
  a wildcard; found once in every local SNES ROM (retail, Classic, McMarkis's 2 MB and SA-1).
- Tests: `tests/noflips.test.ts` (Genesis 94 and '95: bytes in and out, with `holdALines`; setpassmode on the 68000
  model), `tests/snesnoflips.test.ts`.

### Fight moves: no knock-back (`fightNoKnockback`), charged punch (`fightCharge`), punch out of a grab (`fightGrabPunch`) (NHL 94 Genesis with fighting; added 2026-12-16 at 77's request; MV-confirmed in the game 2026-12-17: knock-back and charge in trial 1; the grab punch in trial 3, a person's 78 of 78 landing, the computer's on 27-32% of its grabs, no mutual holds, fights again running to their time with ratings held at 14)

77 found the fights "back and forth, almost turn based: bounce, hit, bounce, hit". Three separate options, each on its
own, all off by default; NOSE4Web's builds and tool builds (`fightCodeIn`) alike. Labels as in Abdul's `fight94.asm`
(the NHL 93 port in the NHL94Genesis repository), whose code is the same as chaos's at these places. `fight.ts` names the
places (`FIGHT_KNOCKBACK_AT` and on) and `SKIPPED` holds their bytes; each option is taken out with fighting.

How a fight's punches work (chaos's code): fightinput (`$200140`, from doinput's `$B258` jump for a person's fighter;
d0 the pad's direction, d1 new presses, d3 held buttons from ReadJoy) does nothing once `temp3` (`$44`, strength:
energy x fighting / 4096, at least 5) is negative or PenCntDwn is, moves the fighter, then `bset #pf2aip` (pflags2 `$63`
bit 1, an animation runs) and, if it was clear, C starts the high punch (SPA `$1C0C`), B the low one (`$1C3E`), A the grab
(`$1BC8`). assfight (`$200544`, each frame for each fighter, a0 the other from impactp `$2E`): the computer (pfjoycon,
pflags `$62` bit 3, clear) punches when within 20 px: randomd0(8), grab 1/8, high 4/8, low 3/8. chkhit (`$200696`) tests
a hit when the frame changes: frame `$355`/`$35A` high, `$356`/`$35B` low, `$353`/`$358` grab, within 22 px in x and 8
in y. The high punch's frames: wind-up `$354` 6 frames, hit `$355` 16, `$354` 4, `$352` 16 (`$359`, `$35A` ... for the
other side); the game changes the shown frame at most once in 4 frames (glitch). A hit: `.cwd` (crowd +`$50`, excite
+`$A`, the push back), SPAfhithM / SPAfhitlM (`$1C70` / `$1C92`, 16 + 8 frames) on the one hit, `subq.w #1,temp3`, and
below 0 `.fall` (the loser). A grab puts the other in SPAfheldM (`$1BEA`, 30 + 4 frames) while the grabber plays its
grab (28 + 4); both have pf2aip set, so neither can punch until those end.

- **No knock-back:** `.cwd`'s `add.w d0,Xvel(a3)` (`D16B 0028` at `$2008A6`; d0 = (5 + the puncher's strength) x 500,
  negated for facedir 2) becomes `4E71 4E71`. The crowd is as before; the fighter hit keeps their speed and flinches in
  place (the hit animation). No new code.
- **Charged punch** (`docs/asm/fightcharge68k.asm`, 266 bytes, four `bra.w` entries; RAM: the fighter's `temp2`, `$42`,
  which assfight clears as the fight starts and the fight code does not use: bit 15 winding up, bit 14 charged, bit 13
  a person's C pressed in this fight and held since, low byte frames wound up):
  - `$200140` `tst.w temp3(a3) / bmi.w rts` (8 bytes) -> `jsr +0` / nop: the test, then bit 13 is cleared with d3 bit 5
    (C held) clear, and set by a new C (d1 bit 5). With bit 13 set, not winding up and pf2aip clear: `$A000`, and d1 bit 5
    is set, so fightinput starts the high punch. So a C pressed during another animation (own punch 42 frames, hit 24,
    held 34) and still held starts the wind-up when that ends (updateanim clears pf2aip just before, in the same
    update), the frames counted from there. Third version, 2026-12-19 (77: "like you have to double tap"); MV-confirmed in
    the game 2026-12-19 (2,519 of 2,520 early presses; taps as before; 26 fights in whole games, nothing odd). The first two took only a new C with pf2aip clear; both read as on (`fightChargeOutdated`,
    `fightChargeEarlier`) and are replaced when the hacks are next applied. A C held from before
    the fight does not count: it takes a new press. Fourth version, 2026-12-24 (77): the first three (the third 272 bytes)
    threw a punch held 120 frames; now a person's waits until C is let go. A fight that ends frees it: assfight leaves
    before its hook once PenCntDwn or the fighter's temp3 is below 0. MV-confirmed in the game 2026-12-24 (holds up to
    900 frames, 80 of 80 thrown charged; 224 fights timed out and 32 knockouts with C held or let go, no freeze; a fight
    is no longer for it; 17 whole games, 39 fights).
  - `$2005CC` `btst #pfjoycon,pflags(a3)` -> `jsr +4` (each frame for each fighter, before the computer's punch): any
    SPA but the high punch clears temp2 but for bit 13 (so a hit taken while winding up cancels it, and a charge never outlives its
    punch); winding up, frames += d7 (up to 255), and while C is held (a person) or under 30 frames (the computer),
    SPAnum stays 0 and SPAcnt is set to 6, holding the wind-up frame; then SPAcnt = 6 + 2 x d7 - the
    frames wound up, at least 0 (what is left of the wind-up, so a tap lands on the usual punch's frame: updateanim runs
    before both entries, loads SPAcnt at the update after the press and counts from the one after that) and temp2
    `$4000` from 30 frames (the frame C is let go counts), else 0. Ends with the btst. The first version (2026-12-17, 232
    bytes, the one MV confirmed) set SPAcnt 0: a tap landed up to 3 frames sooner than the usual punch. It reads as on
    (`fightChargeOutdated`) and is replaced when the hacks are next applied. The second is MV-confirmed in the game
    (2026-12-18), and the third throws the same way: C held 1-7 frames hits 9 frames after the press as the usual punch does (NHL 94 252 of 252; CDL 12 155
    of 168, the rest 1-2 frames off at one moment where d7 changes between updates, which the 2 x d7 takes as steady);
    held 8 or more, as the first version. The cost of 2 starts at 29 frames held, as the count starts at the press.
  - `$200622` the computer's `jsr SetSPA` -> `jsr +8`: for the high punch, randomd0(4) = 0 (1 in 4) writes `$8000`, then
    `jmp SetSPA`. So the computer holds 30 frames, then throws a charged punch.
  - `$200764` (`.hithigh`) and `$20078E` (`.hitlow`), `bset #pf2aip,pflags2(a3) / subq.w #1,temp3(a3)` (10 bytes) ->
    `jsr +$C` / 2 nops (a3 the one hit, a0 the puncher): the bset, d0 = 2 if the puncher's temp2 bit 14, else 1, both
    fighters' temp2 cleared but for bit 13, `sub.w d0,temp3(a3)` (its N for `.fall`'s bmi). A charged hit from 1 leaves -1, a loss as
    before (the winner's temp3 is still set to `$FFFF`).
- **Punch out of a grab** (`docs/asm/fightgrab68k.asm`, 192 bytes, three entries; no RAM of its own):
  - `$20074A` chkhit's `.grab`, `exg a0,a3 / bset #pf2aip,pflags2(a3)` (8 bytes) -> `jsr +8` / nop (added 2026-12-17
    after Match Viewer's trial): SPAfheldM shows the grab's own frame (SPFfight+4, +9 the other way), so chkhit took the
    one held for a grabber when their frame changed to it and put the grabber in SPAfheldM in turn, usually within 0-4
    frames (MV: 143 of 387 grabs in chaos's patch alone, 272 of 495 with the first version; of a person's 99 grabs 88
    became mutual at once and no grab punch landed). Now only a fighter whose SPA is SPAfgrabM takes hold (the exg and
    bset, then chkhit's SetSPA); any other leaves through chkhit's `.ex` (`$20070E`, `movem.l (sp)+,d0/a0-a3 / rts`),
    dropping the jsr's return. Without the option the grab-back is as in chaos's patch.
  - `$2001A6` fightinput's `bset #pf2aip,pflags2(a3)` -> `jsr +0` (d1 the new presses): a person's fighter in the grab
    (SPA `$1BC8`) with the other (impactp) in SPAfheldM: C the high punch, B the low; then the bset (its Z for
    fightinput's bne.w: set, so fightinput ends).
  - `$20062C` assfight's `cmpi.w #SPAfheldM,SPA(a3)` (after chkhit) -> `jsr +4`: the computer's fighter in the grab with
    a0 held, SPAnum 0 and SPAcnt (unsigned) 18 or less, i.e. 10 frames into the grab: each such frame randomd0(96), 0 a
    high punch, 1 a low one, else none (about 1 grab in 3; the first version punched every grab, and Match Viewer's
    trial 2 of 2026-12-17 had every fight end in a knockout: 26 of 26, baseline 4 of 34, ratings held at 14); then the
    cmpi.
  - The punch: SPA set, SPAnum 4 (the hit frame), SPAcnt `$FFxx` (load its time), temp2 cleared but for the
    charged punch's bit 13 (never charged; a C kept down starts a wind-up when the punch ends). The first version (190
    bytes, `clr.w`) lost that bit: it reads as on (`fightGrabOutdated`) and is replaced when the hacks are next applied. MV
    found it and tried the same change in scratch copies, 2026-12-19: 30 of 30; then confirmed both options in whole
    games (93363FAF, 6DA33D9A: 19 games, 43 fights, no freezes, 49 of a pad player's 51 grab punches landed). The next
    frame shows the hit frame (glitch allowing), and chkhit tests the hit: the one held is in reach and hit for 1.
- Tests: `tests/fightmoves.test.ts` (bytes in and out in any order and with the other fight options; on the 68000 model,
  chaos's own fightinput and chkhit with the options: no push, 2 for a charged hit, the wind-up held and let go, the
  computer's 1 in 4, punches from a grab), `tests/fighttool.test.ts`.
- For Match Viewer: charging with pads 3 and 4 (d3 comes from ReadJoy3/4 the same way); the one held after a grab
  punch (the hit animation replaces held); fight length and outcomes against the same ROM without the options.

### Computer's most rested line (`restedLines`) (NHL 94 Genesis; added 2026-12-06 at a league's request; Match Viewer-confirmed in the game 2026-12-06: even-strength Sc1/Sc2/Chk about 41/31/17% home and 40/32/18% away, from 57/19/9% and 69/15/0%)

With line changes On, CompLine (`$F790`; a2 its team, a1 the other) picks the computer's line at each faceoff
(SetFaceoffComputerLine) and in play when its line's average energy is at most `$C00` (chk4lc). Short-handed or on a
power play it takes the fresher of lines 3-4 or 5-6. At even strength (`.nopwr`, `$F7CA`): the home team reads a 3 x 7
table by the other team's tmline (periods 1-2 or tied: the same line; leading in the 3rd: Sc1 -> Chk, Sc2 -> Sc1, Chk ->
Sc2; trailing: Chk -> Sc1) and takes it if its energy is over `$C00`; otherwise, and always for the visitors, Sc1, Sc2,
Chk in order (leading in the 3rd Sc1, Chk, Sc2; trailing Sc1, Sc2, Sc1), the first over `$C00`. So Chk plays only when
Sc1 and Sc2 are both tired, and a home computer copies the other team's line (a league's report, 2026-12-06).

- **The option:** `.nopwr`'s `cmpa.w #tmstruct,a2 / bne.w .away` (`B4FC C6CE 6600 0072`) becomes `jmp` / `nop` to 52
  bytes that call getlinee (`$12EB4`) for lines 0, 1, 2, keep the highest (a tie keeps the lower line), write it to
  tmline (`$16(a2)`) and `jmp` CompLine's `.ex` (`$F7C4`). Tests: `tests/restedlines.test.ts`.
- With Stamina (`stamina`) on, every line keeps full energy, so the tie gives Sc1 at every faceoff (the original's home
  team would copy the other team's line). If every line is at or under `$C00`, chk4lc keeps calling CompLine (and
  CompShoot) while the line on the ice is the freshest, as the original does when its pick is the line on the ice.

### Random names for injury penalties (`injuryNames`) (NHL 94 Genesis; added 2026-12-02 at the GLHL's request, tested in the game by Match Viewer 2026-12-02: 120 calls, each name 25 to 34 times, always in the penalty box view; every row right on 4,664 Penalty Summary pages)

FallDown gives the player whose hit injures penalty `$12` (Roughing, the first of the three Roughing records, `$18F9C`).
With the option it is shown as that record's name, Elbowing, Kneeing or Boarding. The penalty stays `$12` in PenBuf, RefPen
and PenSum, so minutes, the log and save states are as before: a tool that reads `$12` from a save state still says Roughing.

- **The choice:** the low two bits of the seconds played in the period (`PerTimeTotal $C46C - gameclock $C468`): 0 the
  record's name, 1 Elbowing, 2 Kneeing, 3 Boarding. The clock is stopped from the call (Stop4Pen) on, and PenSum's entry
  (`$C5DE`, 4 bytes each: time, penalty, player) has the same seconds, so a tool can work out the name from the log.
- **Places:** prefmes at `$127B2` and `$1280A` (`227C 00018E0C D2F1 0000 5449`, a1 = the name of penalty d0) become `jsr` / 3
  nop; DisplayPenaltyEntry's end at `$93BA` (`43EB 0002 4EF9 00011BA4`) becomes `jmp` / 2 nop. `INJURY_NAME_CODE` in
  `hacks.ts`: `+$00` for prefmes, `+$1C` the choice, `+$3C` for the log, `+$5E` the names. Tests: `tests/injurynames.test.ts`.
- New penalty numbers were no way: Penaltylist has no room after `$3C`, and a log entry's bit 7 is the team.

### Line change freeze fix (`benchHopFix`) (NHL 94 Genesis and NHL '95; added 2026-12-04, tested in the game by Match Viewer; among the NHL 94 recommended fixes, the user's choice 2026-12-05)

Found by Match Viewer in a computer game that froze for good in overtime (once in about 3,000 NHL '95 stoppages; line
changes on), and forced on both unhacked games. A skater off for a line change hops over the boards; when a penalty then
lowers their team's strength, setpersonel sets the object's newpos / newpnum (`$60` / `$61`) to `$FF` and can name no one.
assbench's end (`move.b $61(a3),d3 / bsr.w .nobench2 / jmp setplayer`) then looks for player `$FF` far past the roster: an
address error.

- **The fix** (`benchHopCode` in `hacks.ts`): the `jmp setplayer` (`$C842`, `4EF9 00015AA4`; NHL '95 `$82966`, `4EF9 00083960`)
  becomes a `jsr` to 18 bytes: `588F 4A03 6B06 4EF9 <setplayer> 1743 0066 4E75` (drop the return; d3 negative: pnum `$66`
  = `$FF`, rts; else setplayer). The object's position is already negative, off the ice. Match Viewer's trial of the
  same stub with a `jmp`: 60 forced cases on the two games, no freeze. NOSE4Web's version (Match Viewer, 2026-12-04, on
  433A4785, 0E64CEE5, 222C1D79, 2DE76296): 157 forced cases, no freeze; the game that froze plays on from all three saved
  states before it; 1.14 million frames of computer games with 283 extra minors: 171 hops all landed the right man, 535
  faceoffs all with the right number of skaters.
- **SNES**: assbench has the same end, with newpnum `$FFFF`, and setplayer no test either. Match Viewer forced it (168
  hops on 42212A77, 4453E804, A9F9F5AF): no freeze, no stray skater (the man waits off as number 255, the next man takes
  his place), but setplayer writes `$FFFF` at `$7E:1A50` (home) or `$7E:1A84` (visitors), both among the home team's
  HotColdTable bytes (12 a man: the 6th man's two Awareness, the 10th man's Stickhandling and Shot Accuracy), which then
  play at 15 until the table is rebuilt. It never happens on its own: in 9 computer games with extra minors (720,000
  frames) the game cleared the request in mid-hop 41 times, always at a stoppage, and the man was back within a few
  frames each time. Nothing built.
- Tests: `tests/benchhop.test.ts`.

### Stars of the Game crash fix (`starsCrashFix`) (NHL 94 Genesis; added 2026-12-15, MV-confirmed in the game 2026-12-15; off by default)

Match Viewer's crash (2026-12-14, CDL Season 12, after a 0-0 overtime, the original league ROM too): the box showed a
team ("CGS") and no name, then Address Error, access `$1DE05F` (a roster name in ROM). `TakeTopStarScore` (`$185E0`)
starts with `clr.l d0` as the best score and takes an entry only with `cmp.l (a4)+,d0 / bge`; with no score above 0
left, a1 (the best entry, then `clr.l (a1)`) is what the caller left: the slot is far past the 52, and on the next star
a1 points after a printed name, an odd ROM address. Retail always has scores above 0 (a tied game adds ice time).
smozROM's three stars (`threeStars` here, and many league ROMs: CDL, RGDL, IDL, DPWM, the Franchise Mode ROMs, EVO,
2on2) have no ice time, so a tied game where fewer than three players had a shot, a check or a point gets there.

- **The fix** (`switchPart` at `$185E8`): `4280` → `70FF` (best so far -1) and `clr.l (a1)` `4291` → `not.l (a1)` `4691`
  (a taken score becomes negative, never taken again). Scores above 0 are taken as before. One team's scores all start
  at its goal difference, so there are always scores of 0 or more; with too few earned stars the box shows the first
  roster slots with 0 (home first). Those slots start with the goalies, so a 0-0 game's first stars can be the home
  team's two goalies, one maybe unplayed (MV saw #35, #31, #20 of SJS).
- Match Viewer (2026-12-15): the original CDL 12 and retail with `threeStars` crash at a 0-0 overtime (Address Error
  `$18BD04`); the fix shows three players and goes on. 12 games against controls: same RAM at the end, the same three
  stars and an identical box (frames differ afterwards only from `moveq` being faster, as the random numbers read the HV
  counter).
- Tests: `tests/starscrash.test.ts` (runs TakeTopStarScore on the test CPU).

### Face-off freeze fix (`faceoffFreezeFix`) (NHL 94 Genesis; added 2026-12-17 from Match Viewer's freeze report; MV-confirmed in the game 2026-12-17: the freeze state plays on, 41 saved whistles give identical pictures to the original's, SPAnum 40 poked at 48 face-offs shows frame 1 or 4 with no freeze (44 held it 102-483 frames; 4 held it only 1-7 frames before the pictures were set, so may not have tested the fix; MV's correction of 2026-12-17), 12 whole games; the freeze state's frame 12 was the visitors' centre's (`$BDAC`); no centre glided past the glide's table in 62 recorded games (both pictures, about 1.87 million samples); play drifts a few frames after a face-off from the hook's extra cycles (Crowdcnt `$B8A0` first); off by default, among the recommended fixes from 2026-12-17 at the user's choice)

Match Viewer's computer game on the fight trial ROM froze at a stopped clock with the penalty picture up, RAM `$C038`-
`$E05F` overwritten; the same from that state on retail. The cause, found on Match Viewer's state with its emulator:

- The one-timer catch (collide94, `cmpi.w #$18,SPAnum(a2) / bge / move.w #$18,SPAnum(a2)`, `$1520E` and `$1527C`) sets
  SPAnum 24 on a skater with the one-timer flag (pflags3 `$64` bit 3) whatever their animation. The visiting centre was
  gliding (SPAglide `$050C`, one frame a direction, time -8) with the flag on and SPAnum 40: updateanim had walked on
  past the glide's table. Match Viewer (2026-12-17): never in 62 recorded people's games; in 14 logged computer games
  the flag was set outside a one-timer 4 times in 432 and cleared each time on the way into the glide.
- assfaceoffpl (`$CB84`) sets each centre's big face-off picture (fofdata2 `$BDA8`, the visitors' `+4`) to SPAnum / 4
  + 1, +3 right-handed, before it starts the face-off stance (SetSPA). The face-off animations reach SPAnum 8, so
  frames 1-6; FaceOffSprites (`$A78AE`) has frames 0-11. The centre's frame was 12, whose sprite count (from the next
  offset, garbage) is 8190, and checkfo (`$16044`, a6 = Satt `$C018`) wrote that many sprites over RAM.
- With the centre's SPAnum set to 0 or 28 in the state, no freeze. The penalty box was not involved (`tmboxlist` holds
  roster index x 2), nor `skatersFix`.
- The fix: `move.w SPAnum(a3),d0 / lsr.w #2,d0` (`302B 005A E448`, `$CB84`, the same in retail and the league ROMs; not
  in the EVO builds, unknown there) becomes `jsr` to `FACEOFF_FREEZE_CODE` (`docs/asm/faceofffreeze68k.asm`, 16
  bytes): the same, then an index over 2 (unsigned) is 0. Every frame the original can show is unchanged; a left-over
  count gives frame 1 or 4. The left-over count itself is kept (the skater's own picture is the original's).
- Tests: `tests/faceofffreeze.test.ts` (runs `$CB84` to the store on the test CPU: frames for SPAnum 0-8 as the
  original, 12-44 and negative as 1 or 4).

### Carts without save memory (`noSaveMemory`) and injury box fix (`injuryBoxFix`) (NHL 94 Genesis; added 2026-12-28 from a league player's reports; MV-confirmed in the game 2026-12-28, trials 2A83F8C0 and E750B7D2 (3 MB with fighting); a fight's injury with a line change box open was not reached; off by default)

- **Record Holders.** At power-on InitSaveRAM (`$1A050`; the fighting patch's copy at `$1F9A00`) checks the save memory
  and sets ValidSRAM (`$FFD458`) negative when it does not work. PlayerCards (`$FA07E`) then returns at once;
  RecordHoldersScreen (`$FBC14`) does not look, reads whatever is at `$200001` on, and AppendTeamName takes a team
  number out of range: an address error, on retail and the 3 MB fighting ROM alike. Its `move.w #0,d0 / move.w #$1A,d1`
  becomes `jsr` to `NO_SAVE_CODE` (`docs/asm/nosave68k.asm`, 92 bytes for all four places), which goes back to the menu
  when ValidSRAM is negative.
- **Playoffs without save memory.** After each playoff game EncodePW (`$180FC`) packs the playoff into passbits
  (`$FFD088`, in databuffer `$FFD076`, `$100` bytes with the saved lines and the packed playoff totals) and saves the
  block (WriteLineData `$FE696`). GameSetUp starts with `jsr ReadLineData` (`$F739E`), which without save memory reads
  junk over it, and Continue Playoffs has lost the playoff. Opening2 clears RAM only up to `$FFD03E`, so the block is
  still good: the `jsr` goes to `+$14`, which with ValidSRAM negative keeps the block and enters ReadLineData after its
  read (`$FE67C`). Begin's `jsr` at power-on (`$7718`) goes to `+$2A`, which then clears the block. Lines saved in Edit
  Lines last until power-off too. Records and Player Cards still need save memory; a ROM over 2 MB needs a cartridge
  that switches it with `$A130F1` as well.
- **The sound driver's stray write** (found by Match Viewer, 2026-12-28; part of `noSaveMemory`). stop_current_song
  (`$1A304`) silences a channel with `move.b #$7F,0(a1,d0.w)` at `$1A354` (per_channel_attenuation_table `$FFD187`),
  with only d0's low byte loaded. With `$FF` in the high byte the write is `$100` too low, in databuffer: a regular
  season game after a playoff game spoiled the kept playoff (`$FFD089`, `$FFD08B`, `$FFD08C` became `$7F`). The 14
  bytes at `$1A34C` become `moveq #0,d0 / move.b 4(a2),d0 / movea.w d0,a1 / move.b #$7F,$D187(a1)`. The driver's other
  table writes clear the high byte first. A stopped song's channels are now always silenced; the original sometimes let
  the last note fade out (MV measured up to about 8% in loudness for a moment).
- **User Records without save memory** (added 2026-12-29 from the same player's real cart; MV-confirmed in the
  game 2026-12-29, CEF66E01 and 928AEE5A: 881 menu presses, playoffs, and a save identical with working save memory).
  With User Records on, NameEntryScreen (`$FB018`) prints the name log ReadNameLog (`$F9C68`) read at every GameSetUp,
  without a look at ValidSRAM. In a String, bytes from `$80` are print's (`$11BA4`) place codes (map, x, y), and each
  takes 2 off the count: one near a name's end runs the count below 0 and print goes on for 65,536 bytes, all over the
  video memory (102,000 characters with the 3 MB ROM's own bytes read there; 84 as it should be). It does not hang. The
  menu passes over the line without save memory (`$F7514` down, `$F7596` up), but the fighting patch, whose menu has
  one more line, makes the Up tests (`$F753C`, `$F7562`, `$F7572`, `$F7584`) never true, so Up from Penalties lands on
  it. Fix: FixModeOptions (`$F78A2`, after every change of the menu) sets User Records Off for a demo by `tst.w (OptNOP).w /
  bne.w` at `$F78B6`; that becomes `jsr` to `NO_SAVE_CODE` `+$4C` / `bne.s`, which also answers "off" with ValidSRAM
  negative. The version live on 2026-12-28 had no such part (76 bytes of code): it reads as on, `noSaveOutdated`.
- **Injury box.** ShowInjuryBox (`$1871C`) runs when InjCntDown (`$FFC3EC`), 4 (a fight's 3), has counted down once a
  second. It is 18 x 5 tiles at column 11, row 3; the top team's line change box is 9 wide at column 22, row 0 or 1. An
  open one is drawn over, and lcfound_close (`$BB36`) then erases the injury box's right end. Opened after the injury
  box, it erases all of it (`$18A56`), as in the original. CheckInjury's `jmp` (`$79F2`) becomes `jsr` to
  `INJURY_BOX_CODE` (`docs/asm/injurybox68k.asm`, 74 bytes): where the top team (home with gmdir, `$C2EA` bit 1, set)
  is in line change mode (tmflags `$30` bit 1), that and its skaters' flags (`$63` bit 3) are cleared, pfjoycon (`$62`
  bit 3) set as lcfound does, the box erased, and then the injury box drawn. The bottom team's box stays open.
- Tests: `tests/savemenuinjury.test.ts` (both run on the test CPU, the screen as a tile map).

### Matchup pictures colour fix (`matchupColourFix`) and face-off fade-in fix (`faceoffFadeFix`) (NHL 94 Genesis; added 2026-12-15; MV-confirmed in the game 2026-12-15 after three trials (EEE989A6, 931ADFEE, 94586842): the matchup screen fades in over 19 frames as retail, no wrong-colour pictures; the face-off fade as below; off by default)

Both flaws were found by Abdul Ahmad's NHL94Genesis project (its mods `matchupsync` and `fadehold`, measured frame by
frame in Genesis Plus GX); that repository has no licence, so NOSE4Web's code is its own (`docs/asm/matchupsync68k.asm`,
`docs/asm/faceofffade68k.asm`), written from the disassembly. The same bytes at every site on retail and the 16 league
ROMs on this PC.

- **Matchup pictures.** `DrawMatchupBitmap` (`$FD1A4`, scout94.asm) draws each side's 6 x 6 picture (visitors x 2, home
  x `$20`, y `$F`; visitors first) with `dobitmap` (`$1169A`): the map at once, the tiles through
  `DecompressGraphicsPlain` (`$11738`, more than a frame), the colours only into palfadenew (`$FFBD28`), which reach
  colour RAM when `DrawMatchupPictures` sets palcount (`$FFBD26`) to `$64` after both sides. Logos use palette lines 1
  (home) and 2 (visitors), photos line 1 (the visitors' d5 = 2; home d5 = 0, one PicturePalette): from the logos to
  the first players the visitors' photo shows in the home logo's colours for about 3 frames. Its `jsr (dobitmap).l`
  (`$FD1B0`, `4EB9 0001 169A`) calls the code: with interrupts already off, dobitmap as before;
  otherwise eraser (`$1197E`) blanks the side's box with `$7FF` (and the home box when the visitors' palette lines
  differ from palfadenew), the tiles go in with dfng (disflags `$FFBF78` bit 2) set, then with interrupts off it waits
  for the vertical blank (status bit 3 at `$C00004`, a timeout either way) and runs dobitmap with sflags6 (`$FFC2F8`)
  bit 0 ("map as is": the map and palfadenew, no tiles) and CopyPaletteToCRAM (`$11044`) unless a fade runs (palcount
  0 to `$63`) or colour RAM is all black (read back through `$C00000` after a colour RAM read command). The screen's
  first draw runs with interrupts ON and palcount -1 (the last screen's fade over), before the screen's own fade-in
  (palcount `$64`, then `$18` down); a copy there showed the screen at full brightness at once (MV, first trial
  2026-12-15), hence the black check. A colour RAM read gives the colour in bits `$0EEE` only; the other bits are
  whatever the video chip's FIFO last held (hardware and Genesis Plus GX), so the OR of the 64 words is masked with
  `$0EEE` before the test (MV's second trial: unmasked, the copy always ran). Returns d4 past the tiles, as dobitmap; the boxes are blank (not wrong) while
  their tiles load.
- MV's first trial (2026-12-15): the matchup fix drew no wrong-colour frames (retail 12, 12-19 a box by hand), 3-4
  half-drawn frames in the right colours (the map write runs past the vertical blank), blank 1 frame a change (4 from
  logos to the first players), pages 1-5 frames later; all else identical. The face-off fade fix: no frames that are
  not the face-off after every whistle kind (retail 2-19, camera sliding), the fade 7 frames later (8 with the line box),
  drop, clock and music as before, no hangs in 40 stoppages, CDL 12 the same.
- **Face-off fade-in.** `puckfaceoff2` starts the fade-in with `move.w #$18,(palcount).w` at `.time` (`$FC56`) and
  `.restorestate` (`$FCCE`) as soon as it has set the face-off up, and sets yleader (`$FFBF92`) to `$3C` after its 101
  checkwindow calls, so the camera pans about 50 pixels through the fade. Both become `jsr` to one copy of code that
  runs checkwindow (`$AFCA`) until Vpos (`$FFBD18`) and Hpos (`$FFBD1C`) stop changing (64 at most), then sets
  palcount to `$20`: cramfade steps only from `$18`, so the fade starts 8 vertical blanks later. (Abdul's mod holds it
  until 6 finished frames instead; a fixed 8 is simpler; MV to measure.) setupice_highlight already waits (`$1C`).
- Tests: `tests/visualfixes.test.ts` (both on the test CPU over the game's routines, played; the ROMs in and out).

### Short-handed lineup fix (`skatersFix`) (NHL 94 Genesis, among the recommended fixes; added 2026-12-02 at the user's request, tested in the game by Match Viewer 2026-12-02)

InProgress_ap sets `tmap` (players due, goalie included) to 6 less the counted penalties, never under 4, so a team should
always have three skaters. Match Viewer saw teams with two and one in games full of fights. The cause is in the original:

- **The loop:** setpersonel's second pass gives each player coming on the first free sort object on the ice, else the last
  free one (a boxed player's). The loop at `$15800` (26 bytes `D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB
  FFE8`) counts in d3 with both a `dbmi` and a `dbpl`. If the team's sixth object is boxed and already taken, the `dbmi` runs
  d3 to -1, the `dbpl` takes it to -2 and goes on into the other team's objects, and the player is lost. Fewest on the
  ice, goalie included, over every arrangement: 2 boxed and 6 due, 5; 3 boxed, 4; 4 boxed, 3; 5 boxed, 2.
- **The new loop**, same 26 bytes: `D6FC 0080 4A2B 0061 6A08 304B 4A6B 0034 6A08 51CB FFEC 4E71 4E71`; the same object
  wherever the original's choice was the team's own. The EVO ROMs' maker rewrote it the same way.
- **releasepl** (a served player back) looks for an object with position < 0 without end; with `tmap` 6 there is none (the
  third of three counted penalties to end without a stoppage). `$129D6` `366A 0022 96FC 0080` becomes `jsr` / `nop` to 26
  bytes that leave when `tmap` is 6; ResetBench puts the player on the bench at the next stoppage.
- **With 3 on 3 overtime** (`threeOnThree`), whose code has a copy of the loop and limits a team to 6 less its boxed
  players: its code is put in with the new loop and without the limit (`withFloor`). `ot3State` tells the two apart.
- **NHL '95** (`nhl95hacks.ts`, the same key; added 2026-12-02, tested in the game by Match Viewer 2026-12-02: restarts short of `tmap`
  17 of 296 before, 0 of 322 after; with 3 on 3, 36 of 366 and 0 of 328): the same bytes at `$83754`
  (the loop) and `$89640` (releasepl), and the same two changes to its 3 on 3 overtime code. Not recommended by a button:
  NHL '95 has none.
- **SNES, releasepl** (`releaseFix` in `sneshacks.ts`, `releasePlaces`, "Return from the penalty box fix"; added 2026-12-02,
  tested in the game by Match Viewer 2026-12-02 on the 1 MB, 2 MB and SA-1 builds, with and without 3 on 3: `tmap` stayed 6
  in all 65 forced releases and never reached 7 in 46 of the cases below or 18 whole games with the box kept full): `.find` has no end there either; with six on the
  ice the player usually takes a net object (`$0C` / `$0D`) and `tmap` becomes 7. In the original game: three in the box,
  the second one's time up before the first's (8 of 8 such cases; three equal minors never). The first five bytes (`86 87
  A2 0000`, file `$F4071` on the 1 MB game, `$F40D9` on the 2 MB and SA-1 builds) become `jsr` / 2 nop to 18 bytes in the
  same bank: `A4 91 B9 <tmap> C9 0600 B006 86 87 A2 0000 60 68 6B` (at 6, pla / rtl). Among the recommended fixes.
  `threeOnThree` always takes it with it (`applySnesHacks`), as without its old limit a team can fill up in overtime (12 of
  13 such cases reached 7, 0 of 15 with the guard); its earlier version, left as it is, does not.
- **Fewer-skater ROMs, a served player back** (added 2026-12-16 from Match Viewer's bot games; MV-confirmed in the game 2026-12-16: 24 bot games on
  the Genesis and SA-1 3 on 3, 2 on 2 and 1 on 1 builds, never over the build's count after a penalty, overtime too, the
  2 on 2 player taken off by a second minor back at once; three SA-1 5 on 5 games with penalties, returns at once, never
  6 with a goalie in net, pulled goalies as before).
  A penalty takes a skater off only where the position it drops is played: `tmap` goes down by one and SetPlList fills the
  first `tmap` positions of priolist (G, LD, RD, C, LW, RW). In 2 on 2 (LW, C) the first penalty drops RW, so no one
  leaves; but releasepl put the served player on at once at priolist[old `tmap`] (RW), and the team had an extra skater
  until the next whistle (2 on 1 in 1 on 1, 3 on 2 in 2 on 2, 4 on 3 in 3 on 3, also in overtime). Fix: the player goes on
  only where the team's first line in RAM has a player at that position (a ROM for five skaters always fills it); else
  releasepl leaves with `tmap` up by one, as the original, and the player waits on the bench. NHL 94 Genesis: part of
  `fewerSkaterLines` (`hacks.ts`, `FEWER_RELEASE_CODE`), `$12A10` `426B 0034 1770 1000 0035` becomes `jsr` / 2 nop to
  `7400 1430 1000 43EA 016A 4A31 2000 670A 426B 0034 1742 0035 4E75 588F 4CDF 0F0F 4E75` (tmlines `$16A`). SNES: the
  second part of `releaseFix` (`releaseLateCode`): `ldy d1 / lda [a0],y / and #$FF / sta position,x` (file `$F40CB` on
  the 1 MB game, `$F4133` on the SA-1) becomes `jsl` / 6 nop to code that reads GetTeamLines' homelines / awaylines
  (`$1CE4` / `$1D1C` on the 1 MB, `$7CE4` / `$7D1C` on the SA-1) and on the skip drops the `jsl` return and `jml`s to
  `.resta` (29 bytes after the site). A ROM with the first part only is NOSE4Web's earlier version (update on the page).
- **Fewer-skater ROMs, the shootout's shooters** (added 2026-12-16 from Match Viewer's bot games of the suite with a
  shootout after one overtime; MV-confirmed in the game: SNES SA-1 1 on 1, 2 on 2, 3 on 3, SA-1 and 1 MB five-skater
  builds 2026-12-16, shooters from the lists, never a goalie; Genesis 1 on 1, 2 on 2, 3 on 3 2026-12-17, tied games
  and Shootout mode, every attempt one skater against the other team's goalie (objects 1 / 7, 2 / 8, 3 / 9), no
  crash, a winner each time; forced ordinary penalty shots 42, 18 goals, against the fouling team's goalie). InitShooters fills each team's list from the team data's
  first line in ROM (NLC, or Sc1 with `shootoutSc1`), an empty place as player -1. Genesis: the list (`homeshooters`
  `$FFD57A`, RW, C, LW, RD, LD, G words) sent -1 to setplayer, ADDRESS ERROR at `$15B9E` (address `$C26F`) as Start
  Shootout was chosen, on every Genesis 1 on 1, 2 on 2 and 3 on 3 build (Shootout mode too). SNES: the list (8 bytes, G,
  LD, RD, LW, C, RW, ..., rounds 1-5 reading LD to RW, the byte less one) gave the SA-1 1 on 1 its goalies as shooters
  and attempts with no shot (2 on 2 and 3 on 3 played). Fix: after the copy the skaters that are there move to the front
  and repeat over the rest (1 on 1 the centre each round; 2 on 2 C, LW, ...; 3 on 3 C, LW, RD, C, LW on the Genesis,
  RD, LW, C, RD, LW on the SNES); a full line is left as it was. Genesis: part of `fewerSkaterLines`
  (`FEWER_SHOOTERS_CODE`, 66 bytes), InitShooters' `dbf d0,.loop / rts` `$FC5A8` (`51C8 FFF6 4E75`) becomes `jsr`; the
  code drops its return, `jmp`s back to the loop (`$FC5A0`) until it ends, then fixes the list and `rts`s to
  ClearShootout. The Genesis also had a second fault, found by Match Viewer with the list fixed (2026-12-17: still the
  address error at `$15B9E`, address `$BF4B`, the defending goalie's object 11 with roster place `$FF`): NextShooter
  takes the defending goalie to be the team's last object (`BA_Goalie_SCnum` `$D408` 5 or 11), where setpersonel's
  second pass puts them with five skaters; with fewer it fills the objects from the first, so the goalie is in an earlier
  one (1 on 1: 1 or 7) and SetupPenaltyShot gave setplayer the empty last object's newpnum `$FF`. Fix, also part of
  `fewerSkaterLines` (`FEWER_GOALIE_CODE`, 74 bytes): SetupPenaltyShot's loop start `move.w SCnum(a3),d0 / cmp.w
  (BA_Sktr_SCnum).w,d0` `$15936` (`302B 0052 B078 D406`, just past `penaltyShotFixes`' hook at `$15930`) becomes `jsr` /
  nop to code that, on the loop's first pass with gmode2 bit 0 set (byte `$C2FA`), takes this team's object with newpos
  0 as `BA_Goalie_SCnum` when it is the defending team (both SCnums under 6, or both 6 or more), then does the two
  instructions (flags kept through the `rts`). Not in a penalty shot; with five skaters it finds the last object, as
  before. SortCords is `$FFB04A` (`$80` an object; SCnum `+$52`, newpos `+$60`). SNES: part of `seasonShootout` (`shooterListPlaces`), InitShooters' `dec d0 / bpl .loop / rtl` (`$4E05`
  in the 1 MB game, 37 bytes after `SHOOTOUT_LIST`) becomes `jsl` / `rtl` to code that runs the rest of the copy loop
  itself, then fixes the list. A shootout without it is NOSE4Web's earlier version (update on the page). Checked by
  running InitShooters in `tests/cpus.ts` (`tests/fewerlines.test.ts`, `tests/snesshootout.test.ts`).
- **SNES, setpersonel**: no fix needed (Match Viewer: never outside the team in all 4,032 states of six objects). It (`dec d3` / `bpl`) stops at the team's sixth object and keeps the last free one.
  Only NOSE4Web's own `threeOnThree` gave a team at most 6 less its boxed players (two skaters with three in the box):
  since 2026-12-02 `38 E3 01` (sec / sbc 1,s) and `38 E5 d1` in both copies of its count are `EA EA EA` (tested in the
  game by Match Viewer 2026-12-02 on the 1 MB, 2 MB and SA-1 builds: 203 of 308 team restarts had two skaters before, 0 of
  252 after). ROMs with the old code read as an earlier version, with the page's button to bring them up to date.
- **Match Viewer's test** (43F71D6E GLHL, AA7DF1D4 retail, 9BC8AE6E retail with 3 on 3; 6 fight-heavy games a build): the
  old builds wrote 62 of 410 and 24 of 297 substitutes outside the team's objects, each time and only then a team was
  short at the restart (fewest 1 skater); the fixed ones none, all 430 team restarts with `tmap` players, at least 3
  skaters. The sixth object need not be a boxed player's: an empty one ($FF) does it too. Substitutes in boxed players'
  objects play normally. Two served at once come back (`tmap` 4 to 6). With exactly three listed the original checks only
  the second server for release, so two ending together let one out with no man change. `tmap` 7 was only reached by
  forcing it (a boxed player with six on the ice): old 7, new 6, the player on the bench at the next restart. 3 on 3: 23
  forced cases of two to four called, a goalie and three skaters against five.
- An original quirk left alone: with the goalie pulled while two men short, two players both hold the LD position.
- Tests: `tests/skatersfix.test.ts` (runs both loops over every arrangement).

### Referee strictness (`referees`; added 2026-11-19; Genesis NHL 94 tested in the game by Match Viewer 2026-11-19)

Match Viewer, 40 computer games a level (5-minute periods, penalties on except offsides, line changes off): calls a
game (roughing after an injury excluded) original 2.93, very lenient 1.88 (64% +- 9), lenient 2.73 (93% +- 12),
strict 4.13 (141% +- 17), very strict 7.08 (242% +- 27), each within about 1.5 standard errors of the expected 50 /
76 / 144 / 217%; every caller scales (charging/slashing and roughing/cross-checking are each one call named by
HVcount & 2); interference too rare to judge (0.12 a game). SNES and NHL '95 tested since (2026-11-26).


Genesis NHL 94 (`hacks.ts`, Rules, five levels, default `original`). The judgement penalties all roll checkagr
(collide94): d0 = randomd0(((40 - Agr) / 2) x 13), doubled for a pad player and halved within $28 of the puck, and
the caller calls the penalty when d0 is small (holding/hooking after a hold <= 6, tripping after a B-check <= 4,
charging <= 4, roughing <= 3). A call is about (threshold + 1) / range, so the level sets the `mulu.w #$D,d0`
multiplier (word at `$13E32`, after `303C 0028 902B 0073 E208 C0FC` at `$13E26`): very lenient 26 (about 50%), lenient
17 (76%), original 13, strict 9 (144%), very strict 6 (217%). Goalie interference (.ci) rolls randomd0($28 - Agr) <= 4
(`cmp.w #4` word at `$13CAA`, after `303C 0028 902B 0073 6100 D3E0 B07C` at `$13C9C`), so its threshold moves to match:
2, 3, 4, 6, 10 ((t + 1) / 5 of the calls: 60, 80, 100, 140, 220%; a whole threshold can't give 50%). Not scaled: a
penalty on a breakaway, where checkagr replaces the range with 8 / 7 / 4 / 3 (Match Viewer). Every league ROM tried has both at those places; EVO v0.4.0 replaced the
interference roll with a jsr to its own code, so there only the multiplier changes. Offsides, icing, fights and
penalty shots are untouched. Tests: `tests/readings.test.ts`.

NHL '95 (`nhl95hacks.ts`, `referees95`, Rules, same five levels, `REFEREE_TEXTS`): checkagr (penalty95) is d0 =
randomd0(((50 - Agr) / 2) x 13), the same callers; the `mulu.w #$D,d0` word is at `$8997A` (after `303C 0032 902B 0073
E208 C0FC` at `$8996E`), set to NHL 94's 26 / 17 / 13 / 9 / 6. Goalie interference (collide95 .ci) is randomd0($1E -
Agr) <= 5 (`cmp.w #5` word at `$7C4D8`, after `303C 001E 902B 0073 4EB9 0007 C63A B07C` at `$7C4C8`), about (t + 1) / 6,
so 2 / 4 / 5 / 8 / 12 (50 / 83 / 100 / 150 / 217%). NHL_95.bin and the WN95HL's W18 / W18p have both at those places.
Tests: `tests/nhl95hacks.test.ts`.

SNES (`sneshacks.ts`, `referees`, an amount 0-4 = very lenient to very strict, `SNES_REFEREE_TEXTS`, off = 2; Rules):
checkagr is `lda.w #$0014 / sec / sbc.w aggress,x / asl a x4 / sta.b d0`, so (20 - Agr) x 16, doubled for a pad player
and halved near the puck, then jml randomd0. There is no multiplier, so the four `asl a` (`0A0A0A0A`) become a jsl
(withFarCode: bank $9B, $80 or the site's) to 13 bytes (NOPs after the rtl, the same length at every level) that
multiply the 16-bit A by 32 (`asl` x5), 21 (`sta d0 / asl / asl / clc / adc d0 / asl / asl / clc / adc d0`), 11 (`sta
d0 / asl / asl / clc / adc d0 / asl / clc / adc d0`) or 7 (`sta d0 / asl` x3 `/ sec / sbc d0`): 50 / 76 / 145 / 229%
(d0 is the sta's own direct-page operand, $A5, overwritten right after). No hardware multiplier (SA-1). Goalie
interference (checkint .ci) is `lda.w #$0014 / sec / sbc.w aggress,x / jsl randoma8 / cmp.w #$0002 / bcs .rtl`: a call
when the roll is under 2, so only whole steps: 1 / 2 / 2 / 3 / 4 (50 / 100 / 100 / 150 / 200%, lenient keeping the
original's 2 as nearer 76% than 1 is). Both found by their code (`a9140038fd....` + 4 bytes + `85..bd....300206..`; `a9140038fd....22......c9..00b0`),
at $9E:C124 / $9E:BAB2 in the original game (file offsets $F4124 / $F3AB2; +$200 with a copier header), $F416C /
$F3AF2 in nhl94snes_2026 and $F418C / $F3B12 in the SA-1 builds (aggress at $7443 there). Tests: `tests/snesreferees.test.ts`.

### Goalie turning fix (`goalieTurnFix`; added 2026-11-18, tested in the game by Match Viewer 2026-11-18)

Genesis NHL 94 (`hacks.ts`, Fixes, off by default, not recommended) and NHL '95 (`nhl95hacks.ts`, `SWITCHES` /
`AROUND`, Fixes section after `centreDefenceFix`). Found by NOSE4Web and Match Viewer.
AdjustFacingDirection (NHL94Genesis `logic94.asm`; NHL95Genesis `logic95.asm`) turns a computer goalie's facedir one
step toward the puck (skipped for a human goalie, pfjoycon). It is meant never to turn him through the facings into
his own net: when the test runs he takes the step, and if the new facing is in his mask (top goalie `$83` = 7, 0, 1;
bottom goalie, pfgoal set, `$38` = 3, 4, 5) he turns the other way instead. The test only runs when the current
facing is in `btst d1,#$42` = 1 or 6. The top goalie needs it from 6 (and has it); the bottom goalie needs it from 2,
the mirror of 6; facing 1 never needs it. So with the puck going right to left behind the bottom goal line the bottom
goalie turns 2-3-4-5-6, through his net. The fix: `#$44` (2 and 6). Match Viewer in the game: bottom goalie
2-3-4-5-6 before, 2-1-0-7-6 after; the top goalie's mirror case 6-5-4-3-2 on both. Bytes `033C 0042 6700 0022`:
NHL 94 at `$DB86` (byte `$DB89`), once in the ROM and at `$DB86` in every league ROM tried, EVO included (NHL '93 has
it at `$B6A6`); NHL '95, W18 and W18p at `$80444` (byte `$80447`), once. SNES not checked. Tests:
`tests/readings.test.ts` (nhl94.bin and the league ROMs), `tests/nhl95hacks.test.ts`.

### The bottom net's goals: stick fix and shot aim fix (`goalieBladeFix`, `shotScatterFix`; added 2026-11-19, both tested in the game by Match Viewer 2026-11-19)

Genesis NHL 94 only (`hacks.ts`, Fixes, both off by default, not recommended: a league picks). Background: the
commissioner's database of Genesis league games (87,260) shows about 3% more goals at the bottom net (Down) than
the top (Up) once the home edge is taken out (home skates up in periods 1 and 3); more on the power play (7.6%, PP2
14%, not explained). What NOSE4Web and Match Viewer found, all small and all leaning Down:

- How a save works: checkpuckcoll `.ccx` touches the goalie when the puck (z 15 or lower) is inside his body circle
  (radius 15 for a pad-controlled goalie, `.cbg` by Agility for the computer; pad stack wider and offset) or (z 5 or
  lower, Zvel `$200` or less) inside 14 of his stick's hot spot (GetHot, HotList). puckgoalie then works out save odds
  from his glove/stick attributes (`.list`) and the frame (`.list2` / `.list3`) and never uses them: every touch is
  a save (bounce or hold).
- `goalieBladeFix`: HotList (two signed bytes per frame, x then y, world y = -y; at `$A44C8`, found through GetHot's
  `movea.l #HotList,a1` at `$106F4`; EVO moved it to `$1F9400`) is not y-mirrored between the goalie's facing-up
  frames (the bottom goalie) and facing-down ones. E.g. turned toward a shooter on screen-right the bottom goalie's
  blade is 4 to that side, the top goalie's 11. The fix sets frames 407-412 and 428-430 (ready, glove right, glove
  left for up, up-right, up-left; goalie frames are 407 + 3 x facing + kind) to (x, -y) of 419, 421, 420, 416, 418,
  417 and 422, 424, 423: a glove frame takes the other hand's, because the goalie's right hand is on screen-right
  facing up and screen-left facing down. Bytes at frame 407: `00F9 07FC FAF8 04FA 0B01 01F7` -> `01FA 04FB FCFF 0BFC
  03FD 01FB`; at 428: `FAFF FBFA F5FB` -> `F9F9 F9F8 F802`. The sideways frames (facing 2 and 6) serve both nets and
  cannot be mirrored this way. Match Viewer's replays of the same shots against the computer goalie: Down/Up 1.03 on
  retail, 1.00 with the ready frames mirrored and with all 9 (the glove frames never came into those shots); the top
  net's 1,061 results unchanged. In 6 computer games each, holds and pass-outs looked normal (the hot spot is also
  where a held puck sits).
- `shotScatterFix`: doshot's random miss for a shot that is not exact adds up to the adjustment across the screen and
  (capped `$3C`) up and down it, but for a shot at the bottom net (dy negative) `tst.w 4(sp) / bpl.w .ycalc / lsr.w
  #1,d0` at `$C48A` halves the up-and-down one. The fix: the `lsr` (`E248` at `$C492`) -> `nop`. Under 1% of the
  bottom net's goals. Match Viewer, 2026-11-19: in the launch replays wides at the bottom net 8.2% -> 8.6% (goals 147
  -> 146 of 1,063); played through the game's own doshot (25 spots x 9 aims x 4 seeds a net) the top net's 900
  results identical, the bottom net's wides 2.7% -> 2.9% (16 results changed). NHL '95 has the same code at `$84D38`
  (offered there too as `shotScatterFix`, added 2026-11-19, tested in '95 by Match Viewer); the SNES halves too (but the SNES's league records lean Up, 0.976).
- Other end differences found, not offered: rebounds off the bottom goalie are about 5% faster (a `move.b` keeps the
  old low byte); the glass behind the top net is taller (wallcollb `$14BE0`, Ypos `$118`), which stops far shots but
  barely changes goals; the shoulder-save fumble (ghighr/ghighl hold points behind the top goalie) adds Up goals; the
  one-timer target (an A-tap spot pass) never feeds a one-timer; D-pad shot height is fixed to the screen, and flat
  shots knocked away by the stick are not counted as shots (the 0.94 shot count at the bottom net).
- The power play (2026-11-19, league data and captures). The league's bigger Down lean on the power play (PP goals
  1.076, PP2 1.14, raw) is more power plays, not better ones: teams attacking Down draw 5.4% more penalties per
  period (home 1.064, away 1.045, so not a period effect; every type about 1.05; interference 1.125, tripping 1.092),
  while goals per power play lean about 1.03, as at even strength. 1.054 x 1.03 = 1.09; two penalties for PP2:
  1.054^2 x 1.03 = 1.14. Match Viewer: chances for a computer defender to hook (within 30 of the carrier, facedir ==
  vtoa) are even by end (1.006) but hooks per chance are 1.45 in people's games and even in computer-only games
  (0.86), so it is how people play, not code: check4check, Acheck, vtoa and the slot rule (sflags6 bit 5, never set)
  are all even. Interference is mostly goalie interference at the top crease: people stand the bottom goalie deeper
  (24.7 out against 19.4), outside the call's crease window ($EF-$10A). Tripping: people's B pokes (1.18). The camera
  (checkwindow, Vpos -$C8..$100) frames both ends alike in the game. Nothing to offer.

#### NHL '95 and the SNES (2026-11-19; code reads and harness tests, nothing offered yet)

- NHL '95 (no league data): the same as NHL 94 for the y-scatter halving (`$84D38`), unused save odds, the rebound
  `move.b` (`$7C258`), the turn guard (`$80444`), the bottom goalie's stopped-puck quirk (`$803D4`, `$807B4`) and a
  smaller top-glass band (wallcollb `$7A9A0`, Ypos `$110`). HotList at `$137B66` (GetHot's `227C 0013 7B66` at
  `$7C686`; ready 606+f, glovel 614+f, glover 622+f, stickl 630+f, stickr 638+f, crouch 904 + 3 x slot for facings
  0, 1, 3, 4, 5, 7). GetHot negates y unless attribute bit 4, never set for goalies, so every goalie hot spot points up
  the screen: in front of the bottom goalie, behind the top one. Match Viewer's frame sheet: the facing-down stick
  frames draw the blade in front of the spot (so the spot is wrong there); the glove frames' spot is the raised glove
  (height, where a caught puck is drawn). Test variant C mirrors facing-down := (x, -y) of facing-up for the ready,
  crouch and stick-save frames only (18 frames, gloves kept): a model gives Down/Up 1.00 in save mode (retail 1.01-1.05,
  turned ready 1.18). Also new in '95: checkpuckcoll's one-timer reach ($12) is reset to $E by each earlier
  non-one-timer in OOlist order, which should favour one-timers at the bottom net; and the stick test loads
  `move.l #$FFFFDC76,d1` at `$7B6A2` (ChkStickSqP's address, not its value), so the stick reach is a box, not a circle (offered as `stickReachFix`); next to it the skater body test's y check is a
  `move` where a `cmp` belongs, so pucks never hit skaters' bodies (offered as `bodyBlockFix`). Match Viewer, 4 computer
  games a ROM: blocks 16 -> 28 a game with the body fix, quick loose-puck steals 33 -> 20 with the stick fix, goalies
  about the same, nothing stuck.
- The SNES (league 0.976: about 2.4% fewer goals at the bottom net, shots 0.989, penalties even): no stick-art,
  turning or shoulder-save faults like the Genesis's. The y-scatter halving is the same (`$9E:E36D`, about 0.5%). The
  goalie body box (checkpuckcoll_ccx .7, `$9E:98FB`, goalie - puck in [-11, 10]) barely matters in the game. puckgoalie
  `.3x` (`$9E:F1AA`): the rebound keeps puck - goalie unless the goalie's Yvel has the same sign, and a still goalie's
  Yvel 0 counts as positive, so every rebound off a still goalie goes toward -y: out of the top net, back toward the
  bottom goal line (Match Viewer: 85 of 112 bottom rebounds goalward against 55 of 138 at the top; `bmi` -> `bra` at
  file `$F71AF` evens it but also changes the top net). But rebound shots are only about 2% of shots in the captures
  and the bottom net does not lose chances after saves, so it is a small part. The main part is people's aiming: shot
  height is fixed to the screen (shotsets), so people shoot high (d-pad up-diagonals) at the top net and sideways, with
  more one-timers, at the bottom, and the goalie's left/right strengths differ by end. Match Viewer's goal-rate map
  weighted by the captures' per-end aim and shot-type mix gives 0.981 per shot in the slot and circles, against the
  league's 0.987 per shot. Pending at Match Viewer: whether the left/right effect follows the goalie's hand
  (attribute `$0800`), and one-timers by net.

Tests: `tests/readings.test.ts` (nhl94.bin, the 9 frames against their partners, and the league ROMs, EVO included).

### Shots on aim, no bobbles, goalies let shots through (`shotsOnAim`, `noBobbles`, `goalieLetThrough`, `goalieLetThroughRatings`; added 2026-12-22 at the commissioner's request; MV-passed on all three games 2026-12-23)

Options, all off by default, Genesis NHL 94 and NHL '95 (and the SNES, `sneshacks.ts`).

- `shotsOnAim`: doshot's perfect-shot test (highlight; else within 200 and goalie pulled, shootout, or
  randomd0(16 + ShA) > 14; past 200 never; past 250 double scatter) is skipped by making its first branch, `bne.w
  .perf` after `btst #gmhl,(gmode).w`, a `bra.w`: NHL 94 `$C410`, NHL '95 `$84CBA` (`6600` -> `6000`). Every shot
  goes exactly to its shotsets spot. A perfect shot passes about 12-13 from the goalie's centre against his body reach
  of 12-15 (Match Viewer), so scoring is expected to change a lot.
- `noBobbles`: puckstick's pass / loose-puck catch limit (13000 + 350 x Stk; faster pucks deflect at random, the
  bobble) — `move.b stickhand(a2),d1 / mulu.w #$15E,d1` (`122A 0071 C2FC 015E`, NHL 94 `$1523E`, NHL '95 `$7BA6C`)
  becomes a jsr to code that does them and, for a skater (`position(a2)` not 0), sets d1 = `$CD37`, so the `addi.w
  #$32C8` after gives `$FFFF`, past any puck speed. Goalies keep their limit; shots (flat 13000, sf2shot) and
  one-timers are not changed.
- `goalieLetThrough` (0-20, whole percent; 0 off) and `goalieLetThroughRatings`: one part, so never both. puckgoalie's
  `bsr.w ChkShotStat / bsr.w a2touchpuck` (NHL 94 `$154F4`, `6100 DA3A 6100 AC44`; the giveaways hook is the bclr just
  before, `$154EE`) or `jsr` / `jsr` (NHL '95 `$7C1C4`) become a jsr to `docs/asm/letthrough68k.asm` /
  `letthrough95.asm`. Only a shot rolls (sflags2 sf2shot). Out of 9000 against chance x weight: flat weight 90; ratings
  (4 - frame odds) x (48 - rating), the unused save odds (d1 = 15 + glove/stick rating by puck height and side, d0 =
  `.list2` / `.list3` 2-bit odds), so a rating-18 goalie in an ordinary frame (odds 1) gets the chance. NHL '95 has no
  frame odds: weight 3 x (48 - rating). Through: the goalie's nopuck = 16 frames, and puckgoalie returns (no save, no
  shot counted, no sound). The chance and mode are the code's last two words (offset 84 / 86; '95 82 / 84).

Match Viewer's results (2026-12-22/23, computer games on the same seeds unless said):
- `shotsOnAim`: wide shots fall to a fifth or less on every game (Genesis 24 -> 4, World Cup 42 -> 8); NHL '95: all
  964 shots perfect (retail: 56-66% within 192, 5 of 34 at 192-223, none past). Person-aimed shots from fixed spots
  against a set computer goalie, Genesis: wrist shots score LESS (far 6 -> 0 of 2,160, slot 24 -> 12: the exact spot
  is often where the goalie already is), slapshots more (far 12 -> 123, slot 71 -> 94); SNES more everywhere (far
  slapshots 151 -> 404). SNES one-timers (120 retail moments x 8 seeds): goals 55 -> 91.
- `noBobbles`: no skater pass bobbles on any game; bobbles left all have a shot in flight.
- `goalieLetThrough` at 20%: flat 19.4-19.8% through on every game; ratings 15-16%, falling with the goalie's rating.
  About 6 in 10 let-throughs go in; the rest hit the post, go wide or into the side of the net; nothing sticks in the
  goalie. Box scores match the game's counts.

Tests: `tests/hacks.test.ts`, `tests/nhl95settings.test.ts`, `tests/snesaimthrough.test.ts`.

### Organ after a pause (`organResume`)

Two hooks (`organSave`, `organRestore`), both needed for "on":

| Hook | Original | Code |
|---|---|---|
| `$7E38C` (Pausemode `$7E36C`: `btst #0,(sflags).w` after the vblank wait) | `0838 0000 BEF2` | `ORGAN_SAVE`: with interrupts off, marks `$FFF800` empty (`$FFFF`); if the pause is the player's (sfpz) and sflags9 bit 5 is clear and PlayingSong (`$FFCFD8`) is an organ song `$32`-`$55`, keeps its slot's pointer, position, wait, tempo, fraction and running status (22 bytes at `$FFF800`); then the btst |
| `$7E4BC` (after the fade back in, every way out) | `31F8 AC56 AC58` | `ORGAN_RESTORE`: if a song is kept and the driver is on (`$FFFDFC` = `$1234`), puts it back in its slot (or the first free), sending the Z80 the slot's reset and the song's controllers and program changes up to the kept place via SndPutZ80Cmd (`$B4DC`); then the `move.w (Vcount).w,(OldVcount).w` |

Driver slots: SndSeqPtr `$FFFDFE`, SndSeqPos `$FFFE1E`, SndSeqId `$FFFE3E`, SndSeqWait `$FFFE4E`, SndSeqTempo `$FFFE5E`,
SndSeqFrac `$FFFE6E`, SndSeqState `$FFFE7E`. Around checks: `$7E3A0`, `$7E4B6`, `$7E4C2`, `$B4DC` (`ORGAN_AROUND`).
NHL 94's version: `$7D0C` / `$7DC6` (`hacks.ts`), different driver.

### Applying and removing

Each in-place fix: remove = write original, apply = write hacked (`SWITCHES` loop in `applyNhl95Hacks`). Hooked fixes:
`hookedFix` remove erases the code to `$FF` and restores the bytes. Order (`NHL95_HACKS`): `secondAssist` before
`oneTimerAssist` (the one-timer fix takes over a place the second-assist fix calls from; its code then carries the
second-assist check).

### Detecting

`switchState` (around bytes, then hacked = on, original = off), `awareState` (both bytes `$6B` off, both `$6A` on),
`passFixState`, `runawayState` (all 4 hooks + edit together), `organState` (both hooks), `faceoffState`,
`stickState`, `ringState`, `psFixes().detect`, `assist.*.detect`. Anything else: unknown.

### Gotchas

- Name clash: NHL 94's `passFix` is the rocket pass fix; NHL '95's `passFix` is the pass direction fix and its rocket
  fix is `rocketFix`.
- NHL '95 has three fall-end places for the runaway fix; NHL 94 has one.
- NHL '95's speed burst already clears pfdoff (comment above `RUNAWAY_FALL_HOOKS`).
- ppPkFix: a league that set PP/PK ratings around the bug should check them (`MORE.ppPkFix`).

### Files and tests

`src/core/nhl95hacks.ts` (`assist`, `SWITCHES`, `AROUND`, `AWARE_PLACES`, `FACEOFF_*`, `STICK_*`, `RING_*`, `ROCKET_*`,
`VTOA`/`PASS_AT`, `RUNAWAY_*`, `PS_*`, `ORGAN_*`); `src/core/hacks.ts` (`assistFixes`, `PASS_CODE`, NHL 94 places);
`tests/nhl95hacks.test.ts` (assist, rocket, Aggression/comeback/open-net, blind ring, runaway/goalie pull/sniping/penalty
shot, organ, power play/faceoff/awareness/stick-shot, pass direction tests).

### Status

All tested in the game by the NHL94 Match Viewer project: the NHL 94 fixes end with `FROM_94` ("The same fix as in NHL
94; it works on the WN95HL's ROMs too. Tested in the game by the NHL94 Match Viewer project."), `passFix` and
`organResume` with `TESTED` (`Nhl95HacksPage.tsx`).

## 10. NHL '95: room and RAM map

So another editor can avoid clashing with NOSE4Web's NHL '95 features.

### ROM

| Area | Used by | Source |
|---|---|---|
| `$1E0000`-`$1E0F4B` (`NHL95_FIGHT_ROOM` `{start: $1E0000, end: $1E0F4C}`, end exclusive) | fighting patch block, fixed address | `space.ts`, `nhl95fightdata.ts`; section 5 |
| After the last non-`$FF` byte (word-aligned, 4-byte gap; `claimSpace`), else in WN95HL ROMs at the start of the last run of >= `$4000` unused bytes before their tail (`claimBeforeTail`); never over the fight block while it is all `$FF` | all hook code (`placeCode` = `claimSpace95(rom, size, keepMark=true, beforeTail=true, inPlace=true)`); the own SoundBank (`claimSpace95(next, length)`, defaults keepMark and beforeTail true; section 6) | `nhl95hacks.ts`, `nhl95music.ts`, `space.ts` |
| After the last used byte, no tail fallback (`claimSpace95(bytes, size, true, false)`); WN95HL ROMs keep their teams from `$1A7300`, retail's room is unused from `$1A72C0` | **Add roster space**: the teams moved from the first megabyte with `$4000` bytes more (`NHL95_TEAM_ROOM`), once; not for a ROM whose teams are already at or past `$100000` | `expand.ts` (`nextExpansion`, comment above `NHL95_TEAM_ROOM`) |
| After the last used byte, no tail fallback (`claimSpace95(rom, size, false, false)`); retail: at or above `$1A72C0` (the self-check's freed room) | moved logo and banner blocks | `graphics.ts` `claimPictureSpace`; `tests/nhl95banners.test.ts` |
| ROM size | a 512 KB / 1 MB ROM may double; never past 2 MB (save RAM at `$200001`) | `space.ts` `LARGEST_ROM` |
| Header `$18E` checksum, `$1A4` ROM end; `$692` self-check call NOPed | `buildRom`, `openRom` | section 4.2 |
| Hook and in-place sites | sections 5, 8, 9, 11 tables; pointers in section 7 | |

Freed room in the middle is tagged `NOSEFREE` + start address (`releaseSpace`).

### RAM

| Range | Used by | Status | Source |
|---|---|---|---|
| `$FFCC62` word / `$FFCC63` | Fighting row setting (0 Off, 1 On, 2 Arcade) | tested | `nhl95hacks.ts` fighting comment |
| `$FFDD00`-`$FFDFFF` | shot map: the notes (count, pending shot, shooter, last gsp and clock, view, mark `'SM'` at +12, 4 bytes a shot from +16, 184 at most); cleared at each game's start | not yet tested | `shotmap95.asm`; the shot map section |
| `$FFE000`-`$FFE7CF` | box-score QR code's work room; the shot map's screen scratch (cells, counts, text, saved palette, row buffer) while it shows | tested (QR) | `boxqr.ts`, `shotmap95.asm` |
| `$FFE800`-`$FFE879` | fighting patch engine | tested | comment above `SHOOTOUT_MARK` |
| `$FFEA00`-`$FFEA8F` | giveaways/takeaways: `$FFEA00`-`$FFEA05` carrier's and forcer's spots and places, counts at `$FFEA10` and `$FFEA50` (the code clears 32 longs from `$FFEA10`) | tested | giveaways comment, `GT_BODY95`; section 11 |
| `$FFEB00`-`$FFEB03`, `$FFEE66`-`$FFEE69` | giveaways' team totals ("team struct +$2878 / +$287A"; the code uses `lea ($EB00).w` and `lea ($EE66).w` and clears a long at each) (inferred from the code bytes) | tested | `GT_BODY95` |
| `$FFF000`-`$FFF6CF` | season shootout: mark `$FFF000`, team structs `$FFF002`-`$FFF6CD`, ScoreSumbytes `$FFF6CE` | tested | section 8 |
| `$FFEA90`-`$FFEACF` | blocked shots: a byte a roster place, 32 a team, home first (the code clears 16 longs) | MV-tested 2026-11-20 | comment above `BLK_CODE95`; section 11 |
| `$FFEB04`-`$FFEB05`, `$FFEE6A`-`$FFEE6B` | blocked shots' team totals ("team struct +$287C"; `lea ($EB04).w` / `lea ($EE6A).w`) | MV-tested 2026-11-20 | `BLK_CODE95` |
| `$FFF700`-`$FFF73F` | knockdown counts for the injury risk: a byte a player, 32 a team (cleared each game: 64 bytes) | tested | comment above `COUNT_OF_A2_95`, `GAME_CODE95`; section 11 |
| `$FFF750`-`$FFF753` | fight momentum: the winner's team bit (byte `$FFF750`, `$00` / `$40`), the timer word `$FFF752` (game seconds left) | MV-tested 2026-11-20 | comment above `FIGHT95_WINNER_AT`; section 11 |
| `$FFF754`-`$FFF75B` | one fight a game: a bit a roster place, home `$FFF754`-`$FFF757`, visitors `$FFF758`-`$FFF75B` (cleared each game) | MV-tested | comment above `FIGHT95_ONCE_TEST_AT`; section 9 |
| `$FFF7F0`-`$FFF7FF` | the NLC line when no line is chosen: each team's NLC line, 8 bytes, home first (written by SetOriginalLines at each game's start; MV saw it written only at setup) | MV-tested 2026-12-05 | comment above `NLC_LINES95`; section 11 |
| `$FFF75C`-`$FFF777` | late checks start fights: 8 entries of 3 bytes, the next to replace at `$FFF774` (cleared at each drop and period's start) | MV-tested 2026-12-04 | comment above `LATE_HOOK95`; section 9 |
| `$FFF800`-`$FFF815` | organ after a pause: kept song slot (22 bytes) | tested | comment above `ORGAN_SAVE_HOOK` |
| `$FFF820`-`$FFF823` | replay after a goal: the mark (`$4752`), and both teams' goals once the marked one is counted | MV-tested 2026-12-30 | `docs/asm/goalreplay95.asm` |
| `$FFFB5C`-`$FFFC03` | the stack, while the intermission report is up (MV measured `$FFFBD6` at period ends, `$FFFBD2` at a Final after a shootout, `$FFFBAE` in games with 11 fights, `$FFFB5C` on the retail build with fighting merged in, in games with 6 and 14 fights; in play it stays above `$FFFC00`): keep clear | Match Viewer (2026-12-05) | `nhl95intreportcode.ts` |
| `$FFDC84`-`$FFFC03` | the whole range Match Viewer found unused (retail and W18) that these sit in | | same comments |

NOSE4Web's NHL '95 code also reads (does not own) game RAM such as gmode `$BEF0`, gmode2 `$BF00`, sflags7 `$BF02`,
GameFlags `$BF08`, gsp `$C020`, team structs `$C288` / `$C5EE`, OptPlayMode `$CC4C`, and the sound driver's
slot arrays from SndSeqPtr `$FFFDFE` to SndSeqState `$FFFE7E` (section 9, organ).

### All but the NLC line's tested

Every RAM range above but `$FFF7F0`-`$FFF7FF` is used by an option that is now tested in the game by the NHL94 Match Viewer project:
NHL 94's settings and Any skater at any position are documented in section 11 (`Nhl95HacksPage.tsx`: every setting
outside `NOT_YET` ends with `SETTING_TESTED`). Any skater at any position uses no RAM. Clutch time (section 11,
Ratings) only reads game RAM and writes the players' working ratings.

## 11. NHL '95: NHL 94's settings, and Any skater at any position

### What it does (for the player)

NHL 94's statistics, rules, energy, goalie and skating settings, in NHL '95. Each option's plain-words text is in
`NHL95_HACK_TEXTS` (`nhl95hacks.ts`; a function of the choices for a setting) and the longer note in
`SETTING_MORE` / `MORE` (`Nhl95HacksPage.tsx`). Page sections (`NHL95_HACK_SECTIONS`): Statistics (`bodychecks`,
`timeOnIce`, `giveaways`, `blockedShots`, `threeStars`, with the assist fixes of section 9), the rules list (`shootoutInjuries`, `shootoutSc1`, `playoffsRound2`,
`fourthPeriodOvertime`, `penaltySeconds`, `realTime`, `noIcing`, `hybridIcing`, `delayedCalls`,
`bCheckPenaltiesOff`, `injuries`, with section 8's options), Fighting (`fightSeconds`, `fightMomentum`, with section 5's), Energy and
injury risk, Goalies, Skating and the puck, and Edit Lines (`anyPosition`: "Edit Lines lists every skater for every
position, so a defenceman can play forward or a forward defence.").

### Origin and credit

- NHL 94's numbers, switches and hooks (`hacks.ts`) "where NHL '95 has the same instructions at other places: a
  research reading of the NHL95Genesis disassembly, each place's bytes the same in the original game and the WN95HL's
  ROMs (but the injuries, below)" (`nhl95hacks.ts`, comment heading "NHL 94's settings"). NHL 94's credits
  (`hacks.ts` comment above `NumberSite`): goalie hold time clockwise and smozoma; energy, the speed burst, stopping
  and turning wboy, with Tony H; the clocks Brodeur30, smozoma, kingraph and AverageRangersFan.
- The code put in is NHL 94's with NHL '95's addresses: gmode `$BEF0`, sflags7 `$BF02`, OptLine `$CC5C`, OptPlayMode
  `$CC4C`, gsp `$C020`, gameclock `$C022`, PerTimeTotal `$C026`, getpde `$7CAD0`, setpde `$7DBCA`, SetSPA `$8BC9A`,
  tmpde (a player's energy) `$34` (NHL 94's is `$32`) (same comment).
- The test's expected bytes are "the research's (port95: play95_sites, codes95, rules95_hex, nhl95_stats_hex), written
  out here, not taken from the source" (`tests/nhl95settings.test.ts` header).
- The NHL94 Match Viewer project found that the first build of `delayedCalls` changed only one of NHL '95's two tests,
  "changing only the first left the other team never called" (comment above `DELAYED_SITES95`); both are changed now.

### Values, ranges and defaults

`NO_NHL95_HACKS` holds NHL '95's own values, "read from its code"; `NHL95_HACK_RANGES` is NHL 94's `HACK_RANGES`
(`hacks.ts`) for every number. `nhl95BadValue` rejects a number outside its range or not whole, and a choice not in
`NHL95_HACK_CHOICES`.

| Option | Kind | Range | NHL '95's own (`NO_NHL95_HACKS`) |
|---|---|---|---|
| `threeStars` | `'original' \| 'linesOff' \| 'linesOn'` | | `'original'` |
| `bodychecks` | `'off' \| 'on'` ("NHL '95 has no earlier bodycheck counts to keep") | | `'off'` |
| `timeOnIce`, `giveaways`, `realTime`, `noIcing`, `hybridIcing`, `delayedCalls`, `shootoutInjuries`, `shootoutSc1`, `playoffsRound2`, `stamina`, `noSkatingDrain`, `choppyIce`, `anyPosition` | on/off | | off |
| `penaltySeconds` | seconds in the box for a minor | 1-255 | 60 |
| `fightSeconds` | seconds; 0 = off | 0-2047 | 0 |
| `bCheckPenaltiesOff` | `'original' \| 'asPenaltiesOn' \| 'forum'` (`BCHECK_TEXTS`) | | `'original'` |
| `injuries` | `'original' \| 'never' \| 'penaltyOnly' \| 'period' \| 'game' \| 'longFall'` (`INJURY_TEXTS`) | | `'original'` (the WN95HL's ROMs: `'game'`, below) |
| `fourthPeriodOvertime` | seconds of overtime; 0 = off | 0-5999 | 0 |
| `energyDrain` | | 16-999 | 33 |
| `energyRecovery` | | 0-999 | 9 |
| `burstEnergy` | | 0-4096 | 204 |
| `hitEnergy`, `holdEnergy` | energy units (full = `$1000`, `energyText`) | 0-4096 | 0 |
| `injuryBonus` | NHL 94's units | 0-10 | 0 |
| `injuryCap` | NHL 94's units | 1-60 | 10 |
| `goalieHold` | frames (`holdSeconds` = frames / 60); 0 = no whistle | 0-3600 | 140 |
| `diveHold` | frames a goalie who caught the puck in a dive may hold it once up (`holdSeconds`) | 1-3600 | 5 |
| `goalieWidth` | | 0-124 | 36 |
| `goalieOut` | | 0-255 | 231 |
| `goalieLine` | | 0-255 | 170 |
| `goalieDelay` | | 1-128 | 17 |
| `speedBurst` | 0 = the original game's | 0-95 | 0 |
| `turnRate` | | 1-999 | 150 |
| `puckFriction` | | 1-12 | 7 |
| `nlcDefault`, `offPlaysSc1` | on/off | | off |
| `lineBoxSeconds` | seconds; 0 = off | 0-10 | 0 (10 home, 6 visitors) |
| `lineNames` | eight names joined by a vertical bar, 1-3 characters each | | Sc1, Sc2, Chk, PP1, PP2, PK1, PK2, NLC |

The `energyDrain` minimum: "Below 16, a player's endurance bonus ... can outweigh the loss: his energy climbs past full
until a fast skater's speed wraps round to the slowest (Match Viewer, in the game ...)" (`HACK_RANGES` comment).

**The WN95HL's ROMs ship with injuries for the game**: the test "reads %s as the original game but its injuries,
which the WN95HL sets for the game" expects every W18 / W18p choice to equal `NO_NHL95_HACKS` except
`injuries: 'game'` (retail: `'original'`).

### Where it lives: how a number is kept

- `site(at, lead, negative)` (`hacks.ts`): the 16-bit word at `at`, valid only if the bytes just before it equal
  `lead` (the instruction's opcode words). A `negative` site holds minus the value (the other end of the ice).
  `numberPart(sites, original)`: every site must read the same value, else unknown.
- `switchPart(at, original, hacked)`: bytes are the original (off), the hack's (on), else unknown.
- Hooks: `hookTo` places the code (`placeCode`, section 10) then `writeHook` (`jsr` + NOPs, 4.4); `hookTarget` reads
  where a hook calls. A number inside hooked code is read from the code at a fixed offset (`valueAt`, e.g.
  `HIT_VALUE95`), and the code must then equal the code rebuilt with that number.
- `within(part, around)`: the part reads as unknown unless the listed surrounding bytes are NHL '95's.

### Where it lives: statistics

| Option | Place | Original | Hacked |
|---|---|---|---|
| `threeStars` | CalcTeamStarScores `$95C8A` (whole routine rewritten in place) | `STARS95.original` | `starsCode95(assist, shotFor, goal, check, shutout, shotsAgainst)`: `linesOff` (7000, 500, 11000, 500, 16000, 900), `linesOn` (9100, 650, 14300, 650, 20800, 1170); ends `FFFF FFFF FFFF`. The first version (to 2026-11-26) had 4000 / 4500 for a shot faced (`STARS95_EARLIER`): it reads as on, `nhl95ThreeStarsOutdated`, and is replaced at any Apply |
| `bodychecks` | FallDown's `.AddChktoPlayerStats` `$7B164` (16 bytes) | `5268 0010 4240 102B 0066 D0C0 5228 011E` | hook to `CHECK_CODE95`: the same 8 words, then `0839 0000 00FF BEF0 6604 5228 0104 4E75` (adds 1 to the checker's `+$104`, his penalty minutes, "while the clock runs") |
| | the penalty's add to PIM `$8941E` | `D532 0000` | `4E71 4E71` (around: `$8941A` `0640 0104`, `$89422` `0440 0104`) |
| | Player Stats texts `$92B01`, `$92B76` | `PIM`, `Penalty Minutes` | `Chk`, `   Checks For  ` |
| `timeOnIce` | five hooks (`TOI_HOOKS95`): col `$926F2` (12 bytes), title `$92826` (16), head `$927F4` (6), get `$92A32` (6), row `$92980` (8) | `B07C FFFF 6DF0 B07C 0004 6EEA`; `43FA 02DC 7001 D078 D276 4EB9 0007 CB38`; `4EB9 0007 C6E6`; `3400 301F B042`; `7204 4EB9 0007 D154` | each `hookedFix` to its `TOI_CODES95` code; time on ice read from player `+$138`, capped at `$176F`; the page's sort/print variables `$D276`, `$AC40`, `$AC44` |
| `giveaways` | fifteen hooks (`GT_HOOKS95`; entry offsets into the code in `GT_VERSIONS95[0].entries`): puckglue `$7BAB6` (+0), the steals `$7B9E6` and `$7C220` (+4), FallDown's `st (puckc).w` `$7B446` (+8), doshot `$84BE8` (+`$C`), StartGame's `.noso` `$9CA0` (+`$10`), DisplayStats' rows/tables `$922C2` (+`$14`) and `$922D0` (+`$18`), dopass `$84502` (+`$1C`), FallDown's stumble `bsr.w DropPuck / bra.w .hitter` `$7B142` (+`$190`), puckgoalie's `bclr #2,(sflags4).w` `$7C1BE` (`08B8 0002 BEFA`, +`$1B8`), dopass's `.notgoalie` `move.w (puckvx).w,d0 / move.w (puckvy).w,d1` `$846A0` (`3038 B38A 3238 B38C`, +`$1CE`), pucknorm's `jsr (PuckIChk).l` `$8129E` (`4EB9 0008 9ADA`, +`$2AA`, which goes on to +`$250`), a2touchpuck's `move.w (a2),(ltx).w / move.w Ypos(a2),(lty).w` `$8142C` (`31D2 BB82 31EA 0014 BB84`, +`$226`), checkgoal's `st (collflag).w / cmpi.w #$D,OldZpos(a3)` `$7BDD0` (`50F8 BBA6 0C6B 000D 0024`, +`$280`) | as in `GT_HOOKS95` | one code block: `GT_BODY95` (a jump table, then the code; its +0 `bra.w` goes to +`$28E`), then a copy of the ROM's stats table at `$9240E` (15 rows) and of `$924FC` (11 rows), each followed by the row `0010` "Give/Takeaways" `2878 287A`; the two `lea (pc)` words at code +`$182` / +`$18C` point at the copies |
| | scroll limits `$92120`, `$9212E` | `$0070`, `$0030` | `$0080`, `$0040` |

A stats table row is a length word (even, 2-40), that many bytes of label, then two offset words (`gtTable95`).
NHL '95 values the giveaway code uses: puckc `$B3C2`, lastplayer `$BAD8`, gmode `$BEF0`, gmode2 `$BF00`, sflags2
`$BEF4`, sflags3 `$BEF6`, SortCords `$AC62`, team structs `$C288` / `$C5EE`; RAM in section 10. The stumble hook is
"One more than NHL 94: NHL '95's FallDown drops the puck of a carrier who stumbles from a hit ... without the st
(puckc).w the others pass through" (comment above `GT_BODY95`).

**A pass at the net** (added 2026-11-18, tested in the game by Match Viewer on NHL_95.bin and W18.bin; as NHL 94's, section 16): a pass picked up by
the other team after it reaches the goalie or the goal line is no giveaway; picked off before then, it is one (Match
Viewer: "a pass shot has to reach the mouth or the goalie"). The cause word `$FFEA02`: `$FFFF` none, `$FFFE` a pass,
`$FFFD` / `$FFFC` a pass at the net toward the top's goal line (y `$10B`) / the bottom's (`-$10B`) (the passer kept as
carrier at `$FFEA00`), else the forcer's spot. dopass's `.notgoalie` hook (+`$1CE`) marks it when the pass is
released past the blue line (y `$56` toward the net the passer shoots at, pfgoal), 20 or more in front of the goal
line, moving toward it, and its line crosses the goal line within 40 of the middle: `$FFFD` when the puck's y is
positive, else `$FFFC` (`moveq #-3,d0 / tst.w (pucky).w / bpl.s / subq.w #1,d0 / move.w d0,cause`). Carrier and cause
go to `$FFFF` once the pass has got there:
- pucknorm's hook (+`$250`), each frame before PuckIChk: pucky `$10B` or more for `$FFFD`, `-$10B` or less for
  `$FFFC` (only the net it was aimed at; one that crossed and came back out has been seen as it crossed);
- checkgoal's hook (+`$280`): `st (collflag).w`, then the same forgetting as a2touchpuck's (+`$236`), then its own
  `cmpi.w #$D,OldZpos(a3)` (the flags kept for the `blt.w .nod` after the hook's NOPs). The puck under the crossbar
  touching a net, a post hit or the net's front, puts the puck back where it was, which can be short of the line. NHL
  '95's nets (SCnum 12 / 13, display95's object table): y `$112` / `-$112`, x 0; checkgoal's box is x within `$C` +
  the puck's x radius and y within 6 + its y radius (the puck's radius 5 both ways), so the net's front is at y `$10C`
  and the puck touches it from y `$107`, 4 short of the goal line;
- a2touchpuck's hook (+`$226`): its two moves, then, for a goalie (`tst.w position(a2)`, `$34`, 0), a `$FFFD` /
  `$FFFC` cause forgotten. a2touchpuck's callers: puckgoalie (`$7C1BE` is before its jsr), puckstick's `.stdef` (the
  puck off the goalie's stick, which does not go through puckgoalie; the `stickShots` hook there calls a2touchpuck too),
  puckbody's `.hit`, and pucknorm for the carrier;
- puckgoalie's hook (+`$1B8`, every touch, as NHL 94's and Match Viewer's): a `$FFFE` pass's carrier forgotten.

puckglue takes any cause below `$FFFF` as a pass (`cmpi.w #$FFFF,d1 / beq / tst.w d1 / bmi`, code +`$68`; NHL 94 has
`tst.w / bpl / not.w / beq / bra`, the same test). NHL 94's rule with NHL '95's lines (NHL 94: blue `$58`, goal
`$108`); the 20 and 40 as NHL 94's. NOSE4Web's earlier versions are recognised as on (`gtIn95`, `GT_VERSIONS95`;
`nhl95GiveawaysOutdated`), replaced whenever the hacks are applied with giveaways on, and the Hacks page offers "Put in
the current version" for them: 17 November 2026 (63b2559, ten hooks, puckglue testing `$FFFE` alone) and 18 November
2026 (28d6450, thirteen hooks at entries +`$1B8`, +`$1D6`, +`$226`: one mark, `$FFFD`, for either net, forgotten at
either goal line or by the puckgoalie hook alone, so not off the goalie's stick or body nor at a post), and later on
18 November 2026 (02b6053, `GT_BODY95_18B`: all fifteen hooks, the frame at +`$250`, without the stoppage parts below).

**No whistle between** (added 2026-11-18, tested in the game; as NHL 94's, section 16): from the whistle to
the end of the ref's sequence (gmpen, gmode `$BEF0` bit 2) the carrier and the cause `$FFEA00` / `$FFEA02` are
forgotten (`move.l #-1,($EA00).w`) at every pickup, which is not counted (+`$28E`: `btst #2,(gmode).w / beq.w` to
the count at +`$20`; else puckglue's two moves, the forgetting, `rts`), and each frame (+`$2AA`: the same test and
forgetting, then `bra.w` to +`$250`).

**Giveaways with time on ice**: with `giveaways` on, the Player Stats pages are one code block (`GP_CODES95`, with or
without the Time On Ice page) at the five time-on-ice hooks, entries +0 col, +4 title, +8 head, +`$C` get, +`$10`
row (`applyPages95`, `gpPages95`). Giveaways and Takeaways pages come after Penalty Minutes (or Checks For).

### Where it lives: rules

| Option | Place | Original | Hacked |
|---|---|---|---|
| `realTime` | game clock `subi.w` `$7A384` (lead `0478`), penalty clock `addi.w` `$89568` (lead `0678`), shootout clock `subi.w` `$7A3CC` (lead `0478`) | `$0AAA`, `$0018`, `$0AAA` | `$0444`, `$003C`, `$0444` (all three or unknown) |
| `penaltySeconds` | penalty95's `ext.w d2 / mulu.w #60,d2 / bset #13,d2`: the word at `$8942C` (checks `$89428` `4882 C4FC`, `$8942E` `08C2 000D`) | `$003C` (60) | the seconds |
| `fightSeconds` | `.3`'s `move.w d2,tmpdst(a2,d0.w) / andi.w #$EFFF,d2` `$89448` (8 bytes; tmpdst `$68`) | `3582 0068 0242 EFFF` | hook to `0C10 0026 6706 0C10 0028 6608 0242 3000 0042 ssss 3582 0068 0242 EFFF 4E75` (30 bytes; seconds `& $FFF` at code +`$12`; penalties `$26` and `$28` only, section 5) |
| `noIcing` | a2touchpuck's `bset #ifok,(iflags).w` `$81538` (around: `$8153E` `4E75`) | `08F8 0002 BB86` | `6004 0002 BB86` (bra.s to the rts); the forum's `6002 0002 BB86` also reads as on |
| `hybridIcing` | PuckIChk's `bset #ifcgl,(iflags).w` `$89B32` (around: `$89B38` `4E75`) | `08F8 0000 BB86` | `hookedFix` to `HYBRID_CODE95` (end-zone dots y +-`$D7`, SortCords `$AC62`, iflags `$BB86`, AddPenalty `$89140`) |
| `delayedCalls` | checkagr's two tests of the checker's team's delayed-penalty flag: sflags9 bit 2 at `$89A10`, bit 1 at `$89A1E` | `0838 0002`; `0838 0001` | `6000 001A`; `6000 000C` (each a `bra.w` to the rts at `$89A2C`). Around: `$89A14` `BF06 6600 0010`, `$89A22` `BF06 6700 0006`, `$89A28` `303C 007F 4E75`. Both or unknown |
| `bCheckPenaltiesOff` | Bcheck's `bne.w` / `beq.w .checkdir` at `$7AF3C`, `$7AF46` | `original`: `6600 0030`, `6700 0026` | `asPenaltiesOn`: `6000 0030`, `6700 0026`; `forum`: `6700 0030`, `6600 0026` |
| `shootoutInjuries` | NextShooter's `move.w 0(a0,d0.w),(BA_Skater_Offset).w` `$9DD82` | `31F0 0000 D00E` | `hookedFix` to `SHOOTOUT_INJURY_CODE95`: only with the season shootout's mark `$FFF000` set and gsp `$C020` = 3; skips a shooter whose kept team struct (`$FFF002`, tmpdst `+$68`, the visitors' `+$366` on) marks him injured for the game |
| `shootoutSc1` | InitShooters' `movea.l #SaveRAM+2*SRLines,a1` `$9DAB0` | `227C 0020 7C28` (line 1, NLC) | `227C 0020 7C38` (line 2, Sc1). Around: `$9DAAA` `207C FFFF D1A0`, `$9DAB6` to the rts |
| `playoffsRound2` | NewPO's `clr.w (gamelevel $CAAA).w / move.w #7,(bosgames $CAA8).w` `$87A30` | `4278 CAAA 31FC 0007 CAA8` | `21FC 0007 0001 CAA8 4E71` (gamelevel 1). Around: `$87A28` `31C1 CAAC 31C0 CAA6`, `$87A3A` `0C78 0002 CC4C 6700 001C 4278 CAA8` |
| `fourthPeriodOvertime` | ResetClock's `tst.w (OptPlayMode).w / bne.w .set` `$7D4AE` (8 bytes; around: `$7D4B6` `303C`, the `move.w #600,d0`) | `4A78 CC4C 6600 0006` | hook to `4A78 CC4C 661C 0838 0003 BF08 6708 0838 0005 D1A7 6610 0C78 0003 CC54 6608 303C ssss 5C97 4E75 4E75 4E34 bbbb` (`$2C` bytes; seconds at +`$20`; after the code `'N4'` and the row's count before, at +`$2A`) |
| | the Per. Length row's choice count: Game Setup `$85EAD`, Season Setup `$8F786`, and with fighting in, the fighting patch's copy `$1E0E73` (`OT4_FIGHT_COUNT95` = `FIGHT95_CHOICES_AT` + (`$85EAD` - `$85EAA`)) | 3 | 4 (`setPeriodChoices95`; remove writes back the count kept after the code) |

`fourthPeriodOvertime`'s code: in a regular-season game (OptPlayMode `$CC4C` = 0, not a season playoff game:
GameFlags `$BF08` bit 3 with `$D1A7` bit 5) whose `$CC54` is 3 it sets the overtime to the seconds; other lengths and
the playoffs keep theirs (comment above `OT4_HOOK95`). That `$CC54` is the Per. Length choice, the fourth being 3, is
inferred from the code and the page text.

**Injuries** (`INJURY_SITES95`, `INJURY_BYTES95`): six places, FallDown's `btst #gmclock / bne.w` `$7B48A`,
setInjuryType's three tests (`$9F078` sflags13, `$9F088` `.not0`, `$9F0A0` the game's), FallDown's
`jsr setInjuryType` `$7B49C` and `move.w #4,(InjCntDown).w` `$7B4C8`:

| Choice | `$7B48A` | `$9F078` | `$9F088` | `$9F0A0` | `$7B49C` | `$7B4C8` |
|---|---|---|---|---|---|---|
| `original` | `6600 006E` | `6600 0022` | `6600 0012` | `6700 0018` | `4EB9 0009 F012` | `31FC 0004 C016` |
| `never` | `6000 006E` | `6600 0022` | `6600 0012` | `6700 0018` | `4EB9 0009 F012` | `31FC 0004 C016` |
| `penaltyOnly` | `6600 006E` | `6600 0022` | `6600 0012` | `6700 0018` | `4E71 4E71 4E71` | `4E71 4E71 4E71` |
| `period` | `6600 006E` | `4E71 4E71` | `4E71 4E71` | `6700 0018` | `4EB9 0009 F012` | `31FC 0004 C016` |
| `game` | `6600 006E` | `6600 0022` | `6000 0012` | `6000 0018` | `4EB9 0009 F012` | `31FC 0004 C016` |
| `longFall` | `6600 006E` | `6600 0022` | `6600 0012` | `6700 0018` | `6000 005C 4E71` (bra.w .snd `$7B4FA`) | `31FC 0004 C016` |

`longFall` also rewrites SPAinjuryfall (`$7E88`) from its flags word at **`$7E98`** (50 bytes: the flags word, then
two lists of 12 words at `$7E9A` and `$7EB2`) into "a back fall that gets up after 300 ticks" (`FALL95`):

- original: `0303 00E3 0006 00E4 0006 00E5 0008 037A 0006 037B 0006 037C FFFA 00F7 0006 00F8 0006 00F9 0008 037E 0006 037F 0006 0380 FFFA`
- longFall: `0000 00E3 0006 00E4 0006 00E5 0008 00E6 012C 00E7 0008 0041 FFF8 00F7 0006 00F8 0006 00F9 0008 00FA 012C 00FB 0008 0045 FFF8`

Applying `longFall` throws if `$7E98` is not the original ("something else has already changed this ROM's injury
fall"); the six places at `longFall` with the block not changed read as unknown (test "sets the injuries six ways").

### Where it lives: energy and injury risk

| Option | Place | Original | Hacked |
|---|---|---|---|
| `stamina` | setpde's store `$7DBD2` | `3580` | `6002` |
| `energyDrain` | `.sube`'s drain each 128 frames on the ice: word at `$8C1C2` (lead `0440`, subi.w) | 33 | the number |
| `energyRecovery` | the bench's `addi.w`: word at `$7DB62` (lead `0672`) | 9 | the number |
| `noSkatingDrain` | `.sube`'s `tst.w OptLine / bne.w` at `$8C1A8` | `6600` | `6000` |
| `burstEnergy` | burst's `subi.w`: word at `$AA96` (lead `0440`) | 204 | the number |
| `hitEnergy` | FallDown's `.cont2` `tst.w position(a3) / beq.w .chkpos` `$7B14A` (8 bytes) | `4A6B 0034 6700 0034` | hook to `hitCode95(amount)`, or `countingHitCode95(amount)` when `injuryBonus` > 0 (it then also counts the knockdown); the code calls getpde `$7CAD0`, `subi.w #amount`, setpde `$7DBCA`, and returns to `.chkpos` `$7B184` for a goalie hitter |
| `holdEnergy` | holdcheck's `move.w #SPAflail,d1 / jsr SetSPA` `$7B02C` (10 bytes) | `323C 1F68 4EB9 0008 BC9A` | hook to `holdCode95(amount)`, ending `323C 1F68 4EF9 0008 BC9A` |
| `injuryBonus` / `injuryCap` | the roll: FallDown's `cmp.w impact(a2),d0 / bgt.w .snd` `$7B47C` (8 bytes) | `B06A 0032 6E00 0078` | hook to `rollCode95(bonus, cap)` |
| | each game: StartGame's `jsr clearTeamStats` `$9C34` | `4EB9 0000 AE48` | hook to `48E7 8080 41F8 F700 703F 4218 51C8 FFFC 4CDF 0101 4EF9 0000 AE48` (clears 64 bytes at `$FFF700`) |
| | each intermission: PeriodOver's `addq.w #1,(gsp).w / bchg #1,(gmode).w` `$8CB64` (10 bytes) | `5278 C020 0878 0001 BEF0` | hook to `PERIOD_CODE95` (halves each of the 64 counts, then the original two instructions) |

The hit and hold codes take no energy when gmode `$BEF0` bit 0 is set (the clock stopped, inferred from the
bodychecks comment "while the clock runs" on the same test), when OptLine `$CC5C` is non-zero, or when sflags7 bit 4
is set (`CLOCK95`, `ENERGY_TESTS95`).

**Injury risk, scaled x 2.5**: the count of a player's knockdowns is a byte at `$FFF700` + his number (`+$66`), +32
for the team whose player has bit 6 of `+$62` set (`COUNT_OF_A2_95`); the knockdown hook adds 1 (held at 255). The
roll code computes `min(count x bonus, cap)`, then `mulu.w #5,d2 / addq.w #1,d2 / lsr.w #1,d2` (x 2.5, rounded), adds
it to the hit's impact and compares as the original. "NHL '95 rolls 0 to 399 against the impact where NHL 94 rolls 0 to
159, so a bonus and a cap mean what they do in NHL 94: the code adds them x 2.5 ... the same extra chance (bonus /
160) a knockdown" (comment above `COUNT_OF_A2_95`). So the numbers you store are NHL 94's; the test "scales the
injury risk to NHL 95's roll of 0 to 399, and reads NHL 94's numbers back" checks bonus/cap pairs (1,1), (5,25),
(7,33), (10,60) and that `(min(count x bonus, cap) x 5 + 1) >> 1` over 400 is within half an impact of NHL 94's
`min(...)` over 160. The page's chance is `impact / 160 x 100` in 100 (`chance`).

### Where it lives: goalies

| Option | Place | Notes |
|---|---|---|
| `goalieHold` | the hold count's start: word at `$7BB46` (lead `357C`); 0 = no whistle: assgoaliectrl's count down at `$830FA` `9F6B` -> `6002` | stored as frames; 0 is never written to `$7BB46` (`frames === 0` reads unknown). The computer goalie's count (`$7FF5C`) is left as in NHL 94 |
| `diveHold` | puckglue's `move.w #5,temp5(a2)` after `cmpi.w #SPAgdive` (`$1D4E`): word at `$7BB56` (lead `357C` at `$7BB54`) | stored as frames; every goalie (assgoaliectrl and the computer's count both read it); with `goalieHold` 0 a person's goalie has no count at all, so only the computer's is whistled. MV-tested 2026-11-20 |
| `goalieWidth` | `$8B8EA` (lead `0C53`) and `$8B908` (lead `0C53`, negative) | the box a goalie a person controls keeps to without the puck |
| `goalieOut` | `$8B922` (lead `0C6B`) and `$8B92C` (lead `0C6B`, negative) | |
| `goalieLine` | `$8301E` (lead `B27C`) and `$83026` (lead `B27C`, negative) | the line he is whistled past |
| `goalieDelay` | the B-hold count's start (bholdtimer `$FFBB04`, pads 3 and 4 `$FFBB06`): both bytes of the words at `$A1E4`, `$A1EA` (after `31FC`, move.w #$1111) and the bytes at `$83F07`, `$83F11`, `$84115`, `$8411F`, `$84143`, `$8416B` (after `11FC 00`, move.b #$11) | all ten bytes equal, 1-`$80`; original `$11` (17) |

### Where it lives: skating and the puck

| Option | Place | Original | Hacked |
|---|---|---|---|
| `speedBurst` | burst's `lsr.w #7,d0` `$AAAC` | `EE48` | `70nn` (`moveq #n,d0`); 0 = original |
| `turnRate` | words at `$8BB28` (lead `066B`), `$8BB36` (`046B`), `$8BB50` (`066B`), `$8BB5E` (`046B`) | 150 | the number at all four |
| `puckFriction` | `move.w #7,d2` at `$8BBC6`: word at `$8BBC8` (lead `343C`) | 7 | 1-12 |
| `choppyIce` | updateplayers' 76 bytes from the X slowing `$8BBCA` | `CHOPPY_HOOK95.original` | `hookedFix` to `CHOPPY_CODE95`, which returns past them to `$8BC16` |

`puckFriction`: "NHL '95 gives the puck its own ... (1/128 of its speed a frame), where NHL 94's moveq #9,d2 is shared
with every gliding skater; NHL '95's gliders keep their own moveq #9 (`$8BBBA`). So this changes the puck alone"
(comment above `FRICTION_SITE95`; the test checks `$8BBBA` stays `7409`).

### Where it lives: Any skater at any position (`anyPosition`)

| Place | Original | Hacked | Around |
|---|---|---|---|
| SelectLinePlayer (`$952F8`), Edit Lines' list for a slot: `bgt.w .n / add.w d0,d1` at `$95312` | `6E00 000C D240` | `4E71 4E71 4E71` | `$9530A` `0242 0007 B47C 0002` (andi.w #7,d2 / cmp.w #2,d2); `$95318` `4EB9 0008 38F2` (jsr GetPlayerCount) |

The original lists only forwards for a forward slot and only defencemen for a defence one, as NHL 94's (`$83A4`).
"NHL '95 saves a line's raw player bytes (SaveTeamLines $95A90), so unlike NHL 94 nothing else is needed: a defenceman
saved at forward loads as himself" (comment above `SWITCHES.anyPosition`): **no save hooks**. The test changes exactly
6 bytes. `anyPosition(project)` (`src/core/anyposition.ts`) tells the team page's lines that any skater may go
anywhere.

### Where it lives: NHL 94's line options (`nlcDefault`, `offPlaysSc1`, `lineBoxSeconds`, `lineNames`; added 2026-12-04, MV-tested 2026-12-05)

NHL '95 has NHL 94's lines, NLC, line change box and faceoff window, at the same addresses in retail, W18 and W18p.
Team structs `$C288` (home) / `$C5EE` (visitors): tmline `+$16`, tmap `+$24`, tmflags `+$30`, tmlines `+$16C`.
OptLine `$CC5C` (0 On, 1 Off; Auto is 0 with sflags7 bit 4).

**Where the lines come from (not as NHL 94):** SetOriginalLines (`$8A622`) reads the team's eight lines from save RAM
(SRLines, `$3E14 + team * $41`, made from the ROM when the save is made, with a season's trades worked in) when the save
is good, else the team data. On copies lines 2-8 to tmlines (`.copy2` `$8A6BE`), Off and Auto line 1 and lines 3-8 (`.copy`
`$8A66E`). With Off in a Regular Game (sflags11 bit 6) it takes the team data always; with On it has no such test, so a
ROM with new lines and an old save file plays the old ones (from reading the code).

| Option | Place | Original | Hacked |
|---|---|---|---|
| `offPlaysSc1` | `$8A672`, `.copy`'s first line | `22D8 22D8 5048` | `5048 22D8 22D8` (skips NLC, not Sc1; the source of the lines stays). SetupStart makes Auto 0 before a game, so it plays On's copy, as on NHL 94 |
| `lineBoxSeconds` 1-10 | StartFaceoffLineChange `$885EA` visitors, `$885FA` home | `357C 0168 0042`, `357C 0258 0040` (frames: 6 s, 10 s) | seconds x 60 in both; 0 is the original pair |
| `lineNames` | linelist `$8A02C` (7 x `0006` + 3 characters + `00`; SetLCmode follows at `$8A056`) | Sc1 to PK2 | the names, and all eight in `nlcDefault`'s copy. The game's and the line editor's small fonts (`$139E02`, `$1383C6`) have the characters NHL 94's have |
| `nlcDefault` | `$8A6BE` `700D 5048 43EA 016C` | | jsr: keeps line 1 at `$FFF7F0` (home) or `$FFF7F8`, then as before |
| | `$886A0` `4242 6100 1C26` (box time-out) | | jsr: at even strength (tmaps equal) lcfound row A, tmline 0, tmflags bit 5, setpersonel; else lcfound |
| | `$8A2F2` `3540 0016 4EB9 0008 36CC` (lcfound) | | jsr: tmline, bit 5 cleared, setpersonel |
| | `$837A0` `43EA 016C 302A 0016 E740 D2C0` (SetPlList) | | jsr: the kept NLC line with tmline 0 and bit 5 |
| | `$8A386` `43EA 016C E740 D2C0` (getlinee) | | jsr: line 7 is NLC, for the energy bar |
| | `$8A0E0` `B86A 002E 6600 0032 302A 0016` (the closed box) | | jsr and `6600 0030 4E71`: line 7 for a team on NLC |
| | `$88EC6` `3038 C29E 3238 C604` (DrawFaceoffWindow) | | jsr: the two names' lines, 7 for NLC |
| | operands `$88EE8`, `$88EFA`, `$8A104` | linelist | a copy with an eighth name, NLC; the line editor's (`$955E0`) stays |

As on NHL 94, tmflags bit 5 is free (the game uses bits 0-4) and tmline stays 0, so the box, the computer and the penalty
code see Sc1. **Hold A to change lines (`holdALines`) is not needed:** doinput (`$84328`-`$8435F`) counts LineHoldTimer
down from 15 while A is held and then does `jmp SetLCmode` without the dump (sflags5 bit 3), which only letting go early
gives.

Checked by running the ROMs' own routines in a 68000 emulator (Unicorn) on retail, W18 and W18p, W18 with fighting too:
the lines copied (On and Off, save good or not, Regular Game or not), time-outs at even strength, on a power play and
penalty kill, at 4 on 4, lines picked after NLC, the players on the ice, the names and energy drawn, the box's frames, and
the original's hold of A. `tests/nhl95lines.test.ts`.

Played by Match Viewer (2026-12-05, retail, W18, W18 with fighting, and both merged builds): the box runs 240 frames; the
first box of a stoppage run out at even strength gives NLC ("NLC NLC" in the faceoff window), on a PP or PK PP1 or PK1;
Off plays Sc1; On and Auto match the original frame for frame. As in the original game, NHL '95 also opens a box at each
period's opening faceoff that changes nothing (a press or a run-out leaves the line), so a period starts on the line, and
the NLC flag, the last one ended with; and a penalty at even strength can briefly put Sc2 or Sc3 on before its box gives
PK1 or PP1. Pad 1's team sometimes gets a second box in a stoppage, 30-510 frames after the first (the same 240-frame
timer, so StartFaceoffLineChange's): run out, it keeps the line the first left, NLC included. Kept as it is (a second box
should not undo a pick); why the time-out hook leaves it alone, and what the original does there, were not looked into.

### Applying and removing

`applyNhl95Hacks` (4.7): every setting has a step after section 9's (`settingStep`: the part's `remove`, then its
`apply` with the wanted value), in the order of `NHL95_HACKS`: `threeStars`, `bodychecks`, `realTime`,
`penaltySeconds`, `fightSeconds`, `noIcing`, `hybridIcing`, `delayedCalls`, `bCheckPenaltiesOff`, `injuries`,
`shootoutInjuries`, `shootoutSc1`, `playoffsRound2`, `fourthPeriodOvertime` (after fighting, "whose copy of the Game Setup choices it sets too"), the
energy numbers, `hitEnergy` with `injuryBonus` (one hook does both; `injuryCap` has no step of its own), `holdEnergy`,
the goalie and skating numbers, `choppyIce`, `giveaways`, then `timeOnIce` (with giveaways on, `applyPages95` puts in
the shared pages). `anyPosition` is in the in-place switch loop with section 9's. An apply with the original value
writes nothing (`value && ...`, `value > 0 && ...`).

### Detecting

`detectNhl95Hacks`: each setting's `detect`; `undefined` means unknown. Special cases:

- `hitEnergy` / `injuryBonus` / `injuryCap`: the knockdown hook must count exactly when the injury risk is in
  (`hit.counting === risk.bonus > 0`), else both injury numbers read unknown. With all three risk hooks original:
  bonus 0, cap 10. So with a bonus of 0 no cap is written: the Hacks page turns the cap's box off while the bonus is 0
  ("Set the risk above first.") and sets the cap back to 10 when the bonus goes to 0.
- `goalieHold`: frames 0 at `$7BB46` reads unknown; `$830FA` hacked reads 0.
- `giveaways`: the counting code with both scroll limits hacked = on; the pages without the counting code = unknown
  (and then `timeOnIce` too).
- `injuries`: the six places must all match one choice's row; `longFall` also needs its block at `$7E98`.

### Interactions

- Fighting: `fourthPeriodOvertime` sets the patch's copy `$1E0E73`; `fightSeconds` hooks penalty code the patch's
  fights pass through (section 5).
- `shootoutInjuries` reads the season shootout's kept structs (`$FFF000`-`$FFF6CF`, section 8); it does nothing
  without a season shootout.
- `threeStars` scores checks from player `+$11E`, "which NHL '95 counts itself (the bodycheck counts below keep them
  so)"; `bodychecks` puts them in Player Stats in place of PIM.
- `giveaways` and `timeOnIce` share the five Player Stats hooks when both are on.
- RAM: giveaways `$FFEA00`-`$FFEA8F` (and the team totals), injury counts `$FFF700`-`$FFF73F` (section 10).

### Gotchas

- `delayedCalls` needs **both** `$89A10` and `$89A1E`; NHL 94 has one test. One changed reads as unknown.
- A WN95HL ROM reads `injuries: 'game'`; "off" for injuries is `'original'`, which differs from that ROM's bytes.
- Store NHL 94's injury numbers; the code does the x 2.5. Don't pre-scale them.
- Goalie width, out and line each have a negative site; write both or the value reads unknown.
- `puckFriction` in NHL '95 is the puck's alone; NHL 94's moves gliders too.
- `goalieDelay` is ten bytes in eight places; write all of them.

### Files and tests

`src/core/nhl95hacks.ts` (section "NHL 94's settings" to `timeOnIce95`, `SETTINGS95`, `detectNhl95Hacks`,
`applyNhl95Hacks`, `NHL95_HACK_TEXTS`, `NO_NHL95_HACKS`, `NHL95_HACK_RANGES`, `SWITCHES.anyPosition`);
`src/core/hacks.ts` (`HACK_RANGES`, `site`, `readSite`, `writeSite`, `numberPart`, `switchPart`, `BCHECK_TEXTS`,
`INJURY_TEXTS`, `holdSeconds`); `src/core/anyposition.ts`; `src/Nhl95HacksPage.tsx` (`SETTING_MORE`, `MORE`,
`NOT_YET`); `tests/nhl95settings.test.ts` (in-place settings, injuries six ways, hooked rules, energy for hits and
holds, injury risk scaling, bodychecks and time on ice, giveaways with and without time on ice, the extra period
length with fighting, every setting at once, the page shows each as tested); `tests/nhl95hacks.test.ts` ("lets Edit
Lines in %s put any skater at any position, a change in place").

### Ratings (added 2026-11-18, tested in the game by Match Viewer the same day)

NHL 94 Genesis's Ratings group (`GENESIS_HACK_GROUPS`, `hackgroups.ts`) is `wideRatings`, `baseWeight`, `bonuses`,
`hotColdRange` and `clutchTime`. Three are ported; they sit in NHL '95's Ratings section after section 9's four
rating fixes, and are last in `NHL95_HACKS` (applied after `timeOnIce`).

| Option | Kind | Range | NHL '95's own |
|---|---|---|---|
| `baseWeight` | pounds a weight of 0 stands for | even, 102-152 (`WEIGHT_BASES`; not in `NHL95_HACK_RANGES`, `Nhl95NumberHack` leaves it out, `nhl95BadValue` checks it) | 140 |
| `hotColdRange` | | 0-9 (NHL 94's) | 9 |
| `clutchTime` | on/off | | off |

| Option | Place | Original | Hacked |
|---|---|---|---|
| `baseWeight` | the roster screen's AttribWeight `asl.w #3,d0 / addi.w #140,d0`: word at `$8566C` (lead `0640`); Create Player's FieldWeight: word at `$99450` (lead `0640`) | `$008C` both | the base at both (both or unknown; an odd or out-of-range value reads unknown) |
| `hotColdRange` | Create_HotCold_Table `$83E88`'s `move.w #9,d0` before randomd0s: word at `$83E92` (lead `303C`) | 9 | the number |
| `clutchTime` | AttributeCalc's end `$83D34` (10 bytes) | `0243 00FF 4CDF 0207 4E75` | `jmp` (`4EF9`) to `CLUTCH_CALC_CODE95` + 2 NOPs: `0243 00FF 0C78 000F BB12 672C 0C78 0002 C020 6624 0C78 0078 C022 621C 3038 C294 9078 C5FA 6A02 4440 0C40 0001 620A 5643 0C43 001E 6302 761E 4CDF 0207 4E75` |
| | VBlank's clock tick `subq.w #1,(gameclock).w / cmpi.w #61,(gameclock).w` `$7A392` (10 bytes; VBlank saves every register) | `5378 C022 0C78 003D C022` | `jsr` + 2 NOPs to `CLUTCH_TICK_CODE95` (NHL 94's tick code with SortCords `$AC62`, gsp `$C020`, gameclock `$C022`, scores `$C294` / `$C5FA`; the nine rating offsets `$68 $69 $6C $6D $6E $70 $71 $72 $75` are NHL 94's, as `equals.inc` has them) |

- **The base weight is only what the screens show**, as in NHL 94 (`$8E92`): setplayer stores the step x 8 in
  `weight(a3)`, and the collisions add their own 140 (`$7ACE4`, `0640 008C` / `0641 008C`), left alone. NHL '95 has
  no product-code marks (smozROM's are NHL 94's), so `findGame` (`games.ts`) reads the base from `NHL95_WEIGHT_AT`
  (`$8566C`, after `0640`) for both NHL '95 product codes: a base other than 140 gives a variant (`nhl95Variant`,
  cached by product code + base) titled "NHL '95, base weight 144" (or "NHL '95 (34 teams), base weight 144"), the
  same product code and edition, every `'weight'` kind `weightKind(base)`. `applyNhl95Hacks` returns the project with
  `findGame`'s game, and where the base changes restates every weight with `convertWeight` (teams, free agents and the
  season baseline), as `applyHacks` does for NHL 94: the nearest step, up to 4 pounds out. `nhl95WithHacksOf`
  (used by `App.tsx`'s `withAnyHacksOf`) brings the ROM as opened to the work's base weight, as `withHacksOf` does
  for NHL 94, so Reset and comparisons see the same scale. The CSV tables and the website players file write the
  stored steps, as for NHL 94's variants. The page offers NHL 94's "for the season of" year (`baseWeightForYear`).
- **Hot and cold** are NHL 94's: 16 values a player at team struct `+$1A4` (NHL 94 `+$1A2`); AttributeCalc
  (`$83CDE`) adds the first / 3 (signed) to the rating x 5, so 2 or less changes nothing in play. 0 makes every value
  0, which is NHL 94's "no bonuses" in effect.
- **Clutch time** is NHL 94's (section on `clutchTime` in `hacks.ts`). Aggression is attribute `$F` in TempWord2
  `$BB12`. NHL '95's setplayer runs BoostAttribute (`d3 += (30 - d3) / 4`) after AttributeCalc on speed, shot power,
  checking, stick handling and passing, so on those the +3 at a rebuild comes out about +2, while the 2:00 tick adds
  +3 to the stored values.

Not ported:
- `wideRatings` (0 to 15 ratings): smozROM's code replaces NHL 94's overall routine (`$FA9F8`) and formulas whole.
  NHL '95's CalcAttrib / CalcAttribRating (middle95) is a different routine shared with Create Player (its points and
  0-99 scale; a single rating is shown as rating x 18 plus a bonus, clamped at 99), and stick handling is already
  stored 0-15 and folded to 0-6 by StickHandTable in setplayer and CalcAttribRating. Porting would mean new code for
  those screens, setplayer and Create Player, not NHL 94's.
- `bonuses` (hot and cold shown and played): NHL 94's choices change instructions inside NHL 94's routine. NHL '95
  shows the per-attribute values differently (on a single rating through Create Player's path, which also nudges the
  stored value and CreatePoints when it clamps; on the overall as the average of the attributes' values), so none of
  NHL 94's edits apply. "No bonuses" in play is `hotColdRange` 0.
- smozoma's legacy weight fix (`weightFix`) and the weight bug and C-then-B fix (`checkFix`) are not in NHL 94's
  Ratings group (Fixes, and the legacy list), so they are not part of this port; neither is offered for NHL '95.

Tests (`tests/nhl95settings.test.ts`): `IN_PLACE` has the hot and cold range (4, 0) and base weight (144, 102)
bytes; "puts clutch time into %s" (the jmp and its code, the tick hook's code, out byte for byte, one part alone
unknown); "sets the base weight in %s" (the variant's title, kinds, product code, each player within 4 pounds, a
rebuilt ROM reopened as the same game, the website file's steps, back to 140 gives `NHL95` and the original bytes,
`nhl95WithHacksOf`, a project file, odd and out-of-range bases rejected, the two places disagreeing unknown); every
setting at once includes `baseWeight: 152` and `hotColdRange: 4`, and `clutchTime` with the switches; the page test
expects the three to end with the tested line.

### Status

All tested in the game by the NHL94 Match Viewer project, the three Ratings options too (2026-11-18, on NHL_95.bin and
W18.bin: clutch +3 at the 2:00 tick on all 12 players, awareness only at a rebuild (the calc skips only Aggression; the
tick skips awareness too, as NHL 94's), about +2 on NHL '95's five re-boosted ratings at a rebuild; hot/cold range 4
gives -4..3 and 0 all zeros; base weight 144 shows +4 lb, plays frame for frame as the original). The clock hook and
the AttributeCalc jump shift play slightly (NHL '95 steps by vertical blanks since its last step), with no slowdown.
`NOT_YET` in `Nhl95HacksPage.tsx` is for settings not yet played (none since 2026-12-05); a new one
goes there, and in the test's `notYet` list. Every other setting ends with `SETTING_TESTED` ("The same option as in NHL 94; it works on the WN95HL's ROMs too. Tested in the game by the
NHL94 Match Viewer project."), and `anyPosition`'s note ends with it too. The test "shows every option ... each
setting's note ending as tested" checks it. `delayedCalls` with both places: "Match Viewer's retest passed" (commit
aebaeb9).

### Fight momentum and blocked shots (`fightMomentum`, `blockedShots`; added 2026-11-20; both tested in the game by MV 2026-11-20, with the heading fix f07eab7)

NHL 94's two options (section 9's fight momentum, section 17's blocked shots) in NHL '95, the same bytes in
NHL_95, W18 and W18p (tests on the first two: `tests/nhl95momentum.test.ts`, `tests/nhl95blocks.test.ts` assert the hook sites, every
byte of the code and each branch target). Texts: "The team whose player wins a fight gets +2 Agility and +2 Speed for
its skaters for 90 seconds of play." and "Each skater's blocked shots (shots by the other team that hit his body) are
counted and shown on a Player Stats page of their own, and Game Stats shows each team's as Blocked Shots" (the last
part only with giveaways off).

**Fight momentum** (`momentumCode95`, `$9A` bytes; needs `fighting`: `applyNhl95Hacks` refuses it without, and the
page turns it off with fighting):

| Place | Original | Hooked | Code entry |
|---|---|---|---|
| playeracc's agility: `add.b legstr(a3),d2 / asr.w #1,d2` `$8C0C2` (around `$8C0BE` `0642 0060`, `$8C0C8` `C1C2 C3C2`) | `D42B 0068 E242` | jsr | +`$34`: the same, `addq.b #2,d2` before the asr when boosted |
| playeracc's speed: `clr.w d2 / move.b legspd(a3),d2` `$8C120` (around `$8C11C` `303C 1000`, `$8C126` `31C2 BB14 E24A`) | `4242 142B 0069` | jsr | +`$44`: the same, +2 when boosted, at most `$1F` |
| updatepentime's `jsr updatePPTeamTime` `$89578` (around `$8956C`, `$8957E`) | `4EB9 0008 ABB4` | jsr +`$5E` | count `$FFF752` down, `jmp` the original target |
| StartGame's `clr.w (gsp).w / clr.w (ChkCnt).w` `$9CA8` | `4278 C020 4278 C028` | jsr + nop | +`$6E`: the same, then clears `$FFF750` / `$FFF752` |
| the fight engine's knockout `move.w #$FFFF,$44(a3)` `$1E0980` (a3 the winner, just after it marks him Fighting * in the penalty list) | `377C FFFF 0044` | jsr | +`$80`: team bit to `$FFF750`, 90 to `$FFF752`, the move |

The test at +0 (Z set = boosted): timer not 0, the clock running (gmode `$BEF0` bit 0 clear), not a goalie (`$34`),
pflags `$62` bit 6 = the stored bit. NHL '95's playeracc has no crowd boost (NHL 94 adds 2 to both where its
crowd meter is full; '95 took it out), so the +2 goes where the ratings are read. Speed: the MaxSpeed index is
`(speed >> 1) x 4 & $3F`, so 32 would wrap to the slowest; 30 and 31 are the same step, so the cap of 31 slows no one.
updatepentime returns before the jsr while the clock is stopped, so the 90 are game-clock seconds (`$18` frames each
in the original; `realTime` changes that). Detecting: the momentum code at the tick's jsr target (with the target it
jumps on to) and all five places to it: on; the five places original and no code: off; else unknown.

**Blocked shots** (`BLK_CODE95`, `$CE` bytes and the two tables; needs `bodyBlockFix`: in retail NHL '95 the body test
never reaches puckbody, so nothing could be counted; `applyNhl95Hacks` refuses it without, and the page turns it off
with the fix):

| Place | Original | Code entry |
|---|---|---|
| puckbody's `btst #pf3onetimer,pflags3(a2)` `$7BCA8` | `082A 0003 0064` | +0 (`bra.w` +`$10`): the count, the btst's flags returned |
| StartGame's `.noso` `jsr restoreteams` `$9CB0` | `4EB9 0008 3D3E` | +4: clear, `jmp $83D3E` |
| DisplayStats' tables `$922C2`, `$922D0` (giveaways' places 6, 7), scroll limits `$92120` / `$9212E` `$70`/`$30` -> `$80`/`$40` | as giveaways' | +8, +`$C`: copies of the ROM's tables with the row `0010` "Blocked Shots " `287C FFFF`; only with giveaways off |

The count: the hit as puckbody's `.hit` takes it (Zpos `$18` above 8, or d0's low four bits 0), sf2shot (sflags2
`$BEF4` bit 4) set, not gmhl (gmode bit 4), not a shootout (gmode2 `$BF00` bit 0), a2 not a goalie, the shooter
(shotplayer `$BAD6`, spots 0-11, struct `$AC62 + spot << 7`) on the other team; then the team total (`$FFEB04` home,
`$FFEE6A` visitors) and the skater's byte (`$FFEA90 + pnum`, visitors +`$20`, to 255). Player Stats: `GP_CODES95` now
has six blocks (`gv`, `blk`, `toi`): the four with the Blocked Shots page are NHL 94's `GP_CODES` translated with the
same address map that turns NHL 94's two giveaway-only blocks into NHL '95's byte for byte (`$954C` -> `$926E8`,
`$D5AC` -> `$D276`, `$B028` / `$B02C` -> `$AC40` / `$AC44`, the print and sort routines, TOI `+$136` -> `+$138`,
`$E810` -> `$EA10`, `$E890` -> `$EA90`, `$C6CE` -> `$C288`). Pages: Giveaways and Takeaways (if on), Blocked Shots
(BLK), Time On Ice (if on). Detecting as NHL 94's (`blkIn95`, `blockedShots95`); giveaways' detection accepts its
Game Stats places holding the blocks' row.

For Match Viewer: the boost only while the clock runs and only for the winner's skaters; the timer down one a game
second and carrying over an intermission; a second fight handing it on. A block: a skater's body stopping the other
team's shot in flight (not a goalie, not a stick, not his own team's shot); the Player Stats page and the Game Stats
row (giveaways off). As in NHL 94, a low puck whose distance squared has low bits set does not reach `.hit` (no
bounce, no block), and a high fast puck that knocks a skater down counts.

## 12. NHL 94 Genesis: game music (title, end of period, scouting report)

### What it does (for the player)

The Organ songs page's Game music section (`GameMusicSection`, `OrganSongsSection.tsx`) lists NHL 94's three pieces
besides the organ. **Play** is "a rough idea of a piece in the browser, without its drums"; **Export MIDI** saves each
part on its own channel and the drums on the drum channel; **Replace** puts in a MIDI file: "you choose a game
instrument for each of its parts (up to six), its drums play as the game's kick and hit, at most five notes sound at
once, and the piece plays again from the start when it ends ...; a file much louder than the game's music is played
more quietly"; **Put back the original**.

### Origin and credit

The sound driver is `src/sound/sound94.asm` of the Genesis disassembly (`genesismusic.ts` header); the three pieces
are ram94.asm's SngTitle, SngEOP, SngScouting. Match Viewer's play of the first test ROMs gave the end's rest, the
loudness limit, the octave patches and the instrument names (commits a9d8bc6, 553371b; comments on `OCTAVE_BELOW`,
`TYPICAL_VELOCITY`, `GAME_INSTRUMENTS`).

### Where it lives

**SoundStreamTable**: found by `soundTable`: the instruction pair `E540 41F9 aaaaaaaa` (`asl.w #2,d0 / lea
(SoundStreamTable).l,a0`) whose table of `$7B` longs (sounds 0 to `$7A`) are all non-zero, even and inside the ROM.
Songs are `$30`-`$7A`; the organ songs end at `$77` (`LAST_TEAM_SONG`).

| Number | `GAME_MUSIC` name | Where it plays | Length (test) |
|---|---|---|---|
| `$78` | Title music | The title screen and the main menu | 73 s |
| `$79` | End of period music | Between periods, the pause menu and the playoff screens | 78 s |
| `$7A` | Scouting report music | The scouting report | 88 s |

**Stream** (`genesismusic.ts` header, `readSong`): 4-byte events: wait in frames (60/s), status (MIDI-like: `$8x` note
off, `$9x` note on (note, volume; 0 = off), `$Bx` controller (only 7, volume, is read), `$Cx` program, `$Ex` pitch bend;
`$Ax`, `$Dx`, `$Fx` skipped), two data bytes. Status 0 ends the stream; its data word, if below `$8000`, starts a long
loop pointer (`loops`). The three pieces loop (test). Notes are MIDI numbers (60 = middle C, up to 95). The pieces play
on five FM voices shared with the sound effects (header).

In the original pieces (comment above `GAME_MUSIC`; test "reads the title, end of period and scouting report music"):
a channel playing one note throughout on an FM patch is a drum, the kick (patch 20, note 21, channel 6); a sampled
patch (`>= $60`, `isSampled`) is the hit (`$6A`, channel 7).

**Game instruments** (`GAME_INSTRUMENTS`, named as Match Viewer heard them) and their MIDI export programs
(`EXPORT_PROGRAM`, General MIDI program numbers counted from 0):

| Patch | Name | Exported as |
|---|---|---|
| 13 | Bass (plucked) | 38 |
| 14 | Round synth lead, like a whistle (the loudest) | 79 |
| 10 | Synth brass | 62 |
| 4 | Soft pad, like strings | 89 |
| 9 | Warm organ pad | 19 |
| 1 | Clavinet, like an electric piano | 7 |
| 3 | Mellow flute lead | 73 |
| 5 | Buzzy sawtooth lead | 81 |
| 11 (`ORGAN`) | Organ (the organ songs) | 16 |

`patchForProgram(program)`: an exact `EXPORT_PROGRAM` match first, else by family: 32-39 -> 13; 56-63 -> 10; 78-80,
82-87 -> 14; 81 -> 5; 64-77 -> 3; 40-55, 88-95 -> 4; 16 -> organ, 17-23 -> 9; 0-15, 24-31 -> 1; else none.

**Octaves**: patches 5, 13 and 14 "sound an octave below the note written for them (Match Viewer measured each
alone)" (`OCTAVE_BELOW`): export and preview give their notes 12 lower; import writes them 12 higher.

### Export (`gameMusicToMidi`) and preview (`gameMusicTune`)

`channelParts` classifies each channel: patch `NOISE_HAT` (`$7F`, NHL '95's noise, section 13) -> closed hi-hat 42;
sampled or channel 9 -> snare 38; one pitch only -> kick 36; else a tune on `EXPORT_PROGRAM[patch]` (or synth bass 38 /
synth brass 62 by average pitch below 50) with -12 for `OCTAVE_BELOW`. NHL '95's pieces (`edition` 95) are classified
otherwise: see section 13. The MIDI file: format 0, division 60, tempo
1,000,000 microseconds a beat (a tick a frame), tunes on their own channels (channel 9 skipped), drums on channel 9,
velocities as they are ("The pieces' velocities are MIDI's already (the organ songs' are a third of it)"), volume
controllers kept for tunes, a note starting and ending in one frame left out, the track ending at `song.seconds` so
the last rest is kept. `gameMusicTune` drops drum channels and applies the octave shift.

### Replacing from MIDI

1. `readMidi` (format 0 or 1) gives the notes, the track name, `end` (the file's last event, so a final rest counts) and
   each channel's program (`programs`). Events are taken in time order as the file has them; a new note on a key
   already sounding ends the one before (whose own off then ends nothing), and a note whose on and off are at one tick
   is a note of length 0 of its own (a tune's is left out later; a drum's is a hit).
2. `musicParts` lists channels with note count, lowest, highest and average. `defaultPartChoices(parts, programs)`:
   channel 9 = `'drums'`; a channel with a program goes on `patchForProgram`; of the rest, the lowest goes on the bass
   (13) if its average is below 55, there is more than one and the bass is free; the others from the highest down get
   the unused patches in `GAME_INSTRUMENTS` order (not bass or organ); past six tunes (`GAME_MUSIC_PARTS`) `'out'`.
   The page lets the user change each choice.
3. `gameMusicFromMidi(notes, choices, end)`:
   - at most 6 tune parts (else `MidiError`), at least one; each on game channel 0-5 in order, a program change at
     frame 0;
   - drums: MIDI notes 35 and 36 -> the kick, note 21 on channel 6 (patch 20); other drums -> the hit, note 76 on channel
     7 (patch `$6A`), both at most 12 frames; the two program changes added only if a drum sounds; a hit still sounding
     is ended at the next hit's frame, as the driver ignores a key-on while the PCM channel is on with the same patch
     (`sound94.asm` `handle_command_10` `.pcm`: `ble rtscmd10`), so hits closer than 12 frames all play;
   - each part moved by whole octaves (+12 first for 5/13/14), down while its highest is above 95 and its lowest stays
     at least 12, up while its lowest is below 12 and its highest stays at most 95; only a part too wide has single
     notes folded into 12-95 (`LOWEST`, `HIGHEST`); `moved` counts notes not where written;
     why 95: NHL 94's driver (`UpdateChannelFrequencyAndVolume` in the Genesis disassembly's `sound94.asm`) takes the
     octave as note / 12 and shifts it into bits 13-11 of the frequency word, so from note 96 (octave 8) it spills
     out and the YM2612 block is 0: the original scouting music's 96-98 play at about 25-28 Hz, a rumble (measured in
     the game by the NHL94 Match Viewer project);
   - a note is at least 2 frames; the same note on the same channel ends the one sounding;
   - at most 5 FM notes at once (`FM_VOICES`; the hit, a sample, is not counted): rank kick 3 > bass 2 > others 1; when
     full, the weakest held (lowest rank, then lowest note) is cut for a stronger note, and a note no stronger is left out
     (`dropped`);
   - loudness: if the median velocity of the kept notes is over 60 (`LOUD_VELOCITY`), every velocity is scaled by
     44 / median (`TYPICAL_VELOCITY`; "Match Viewer heard Brass Bonanza at 96 to 111 do so [clip]"); `quieter` says so;
   - offs before ons at the same frame; a rest at the file's end becomes a final event with **status `$FF`** (data `FF FF`,
     which the driver skips) at the end frame.
4. `withSong(rom, number, events, name)`: `songBytes` with a loop; a piece NOSE4Web made that it replaces gives its
   room back first (`releaseSpace`); then `claimSpace(rom, size + 1)` (NHL 94's free room, 4.5), even address (room
   at an odd address starts on NOSE's end mark: its first byte, which the song does not cover, is set to `$FF`), table
   entry repointed.

**Stream written** (`songBytes`, the looping custom form):

| Part | Bytes |
|---|---|
| first event | `14 FF FF FF` (a 20-frame wait, status `$FF`, as the game's songs start) |
| events | `wait status d0 d1`; a wait over 255 is split with `FF FF FF FF` events |
| end (game music) | `00 00` then the 4-byte loop address = **its own start + 4** (just after the first event): "the end's data and the next word are the address" |
| end (organ song) | `00 00 FF FF` (no loop) |
| mark | `N4W1` (`4E 34 57 31`), the 4-byte address of the song it replaced, the name (at most 40 characters, non-ASCII as `?`), `00`, a pad byte to even |

`readSong` finds the mark at end + 6 for a looping piece (end + 4 otherwise) and returns `custom: {name, replaced}`.

### Applying and removing

`withOriginalSong(rom, number)` points the table entry back at `custom.replaced` and gives the new stream's room back
(`releaseSpace`: filled with `$FF`, NOSE's end mark moved back; room between other things is tagged `NOSEFREE`), with
the unused byte or two between it and a NOSE4Web song that follows it, so that replacing and putting back leaves the
ROM as it was (test "gives back the room of a song it replaces"). A stream another table entry also points at is left.
Replacing a replaced piece keeps the first `replaced` address, and goes where the old one was. The same holds for the
organ songs (same functions) and for `withSongBytes`. Song `$30` (song 1) is replaced without moving its table entry, which stop_current_song uses to tell songs from sounds: its stream's first 6 bytes become `00 00` + the new song's address (an end event with a loop pointer, followed at once), and the 6 bytes as they were follow the new song's name, for putting it back (MV-confirmed 2026-11-27: start, stop, change, pause with and without organ resume, no other route to $30); game music is allowed by
`isGameMusic`.

**Project files**: `savedSongs` (`projectfile.ts`) saves `customSongBytes` for the organ songs and, for NHL 94 (not
NHL '95), the three `GAME_MUSIC` numbers; `withSongBytes` accepts only bytes with the `N4W1` mark, writes this ROM's
own `replaced`, and repoints the loop to the new start + 4. `withSavedSongs` skips a song the ROM already has,
comparing with the loop address set to 0 (`songBytesWithoutLoop`), so the same piece at another address is not put in
again; a piece that cannot go in has a note of its own ("pieces of game music"). **Compare** (`compare.ts`): a "Game music" group lists each
piece whose events changed (`"<name>", from a MIDI file` or "the game's own again"), on all three games (on the SNES, the pieces NOSE4Web put in).

### Detecting

`genesisSongsSupported` = the table is found. A piece is NOSE4Web's when the mark follows its end.

### Gotchas

- The table pattern must match exactly; otherwise songs cannot be read or changed.
- Keep the loop pointer at start + 4; a piece without it stops instead of looping like the game's own.
- Five FM voices are shared with sound effects; the game's own pieces sound up to nine notes at once (test comment),
  which the console cuts.
- Write 5/13/14 notes an octave above how they should sound.

### Files and tests

`src/core/genesismusic.ts` (`soundTable`, `readSong`, `songBytes`, `withSong`, `withOriginalSong`, `GAME_MUSIC`,
`channelParts`, `GAME_INSTRUMENTS`, `EXPORT_PROGRAM`, `patchForProgram`, `OCTAVE_BELOW`, `musicParts`,
`defaultPartChoices`, `gameMusicFromMidi`, `gameMusicTune`, `gameMusicToMidi`, `customSongBytes`, `withSongBytes`);
`src/OrganSongsSection.tsx` (`GameMusicSection`); `src/core/projectfile.ts` (`savedSongs`); `src/core/compare.ts`;
`tests/genesismusic.test.ts` ("reads the title, end of period and scouting report music ...", "replaces the title
music with a MIDI file ...", "brings a loud MIDI file down ...", "moves a part by whole octaves into range ...", "puts
the game's own title music back in from its exported MIDI file ...").

### Status

Tested in the game by the NHL94 Match Viewer project (`GameMusicSection`'s NHL 94 text ends "Tested in the game by the
NHL94 Match Viewer project."; commit a54165e "NHL 94's game music replaced from MIDI files: tested in the game").

## 13. NHL '95: game music (title, end of period, scouting report)

### What it does (for the player)

The same Game music section (`GameMusicSection`) shows NHL '95's three pieces with **Play**, **Export MIDI**,
**Replace…** (a MIDI file, each of its parts on one of NHL '95's instruments, chosen in a parts table) and **Put back the
original**. Tested in the game by the NHL94 Match Viewer project (loops on the original's frames, every drum hit back, within the driver's limits).

### Origin and credit

sound95.asm's `song` sends songs 0 to 3 to StartSong; where each plays is read from title95.asm, hockey95.asm,
PeriodOver_sp and scout95.asm (comment above `NHL95_GAME_MUSIC`, `nhl95music.ts`).

### Where it lives

Type-3 items in SoundBanks (`findBankItem(rom, SONG, number)`; bank format in section 6), stream format as the organ
songs' (`readNhl95Stream`, section 6).

| Id | `NHL95_GAME_MUSIC` name | Where it plays | Length (test, retail and W18) |
|---|---|---|---|
| 0 | Title music | The title screen, the credits and the main menu | 70 s (to its `$75`; 6 frames after it never play) |
| 1 | (not listed) | "played by nothing"; `readNhl95Music(rom, 1)` is null | |
| 2 | End of period music | Between periods | 65 s |
| 3 | Scouting report music | The scouting report, the playoff screen and the Stanley Cup screen | 70 s |

They "play on the front end's FM patches and two of the sound chip's square-wave voices: patch `$13` is its noise, the
hi-hats".

`readNhl95Music(rom, number)` returns NHL 94-style events (`songEvents`), every note as written (`asWritten`), each
given an off at its length (at least 1 frame), velocities as they are (divisor 1; the organ songs' are divided by 3),
and patch `$13` turned into `NOISE_HAT` (`$7F`); `loops: true`, `custom` for one NOSE4Web made. Its `seconds` run to
where the loop point plays again: loop point frame + `nhl95LoopFrames(events, made)` (to the `$75`, plus `LOOP_LATE`
= 2 for one NOSE4Web made, below); without a loop point, the last event's frame. `readNhl95Song` (organ songs only)
returns null for these ids (test).

`gameMusicTune(song, 95)` and `gameMusicToMidi(song, name, 95)` (the page passes 95 for NHL '95) classify NHL '95's
channels with none of NHL 94's patch tables: its patch numbers are not NHL 94's. The drums are `$15`, `$0E` and the
noise, each (patch, note) its own General MIDI drum note (`NHL95_DRUM_NOTES`, `genesismusic.ts`; a note not in it takes
the nearest one's of its patch):

| Patch | Note | Sounds like (Match Viewer) | GM drum note |
|---|---|---|---|
| `$15` | 0 | kick | 36 bass drum 1 |
| `$15` | 9 | second kick | 35 acoustic bass drum |
| `$15` | 17 / 18 / 19 | low / mid / high tom | 45 / 47 / 48 |
| `$0E` | 51 | thump | 64 low conga (GM has no thump) |
| `$0E` | 55 / 56 / 57 | snare-like crack | 37 side stick / 38 snare / 40 electric snare |
| `$13` (noise) | 108 | open hat | 46 |
| `$13` (noise) | 120 | closed hat | 42 |

The game's own pieces play `$15` 0, 9, 17, 19; `$0E` 51, 55, 57; the noise 108, 120. Every other channel is a tune on
its patch's GM program (`NHL95_EXPORT_PROGRAM`, `$11` 38, `$18` 62, `$1B` 60, `$0D` 12, `$1D` 81, `$1C` 78, `$14` 80;
others synth bass 38 below an average of 50, else synth brass 62), shifted to the octave it sounds at (`nhl95Shift`);
channel 9 is not taken as the drums (the scouting report music plays a tune on it, patch `$14`, 363 notes). Notes still
sounding where the piece loops are cut there in the file and notes after it left out, so that the file is as long as
the loop.

### The driver's limits (Match Viewer's measurements; the comment above `FM_VOICES` in `nhl95music.ts`)

- 6 FM voices, 3 square-wave voices (patch `$14`), the noise (`$13`); on the front end and between periods nothing
  else takes them.
- **One voice per FM patch**: a note on a patch already sounding cuts the note there, even from another channel. So
  each part gets its own patch (`nhl95MusicFromMidi` throws on a patch chosen twice) and an FM part is monophonic.
- No free voice: the new note takes voice 0 and the stolen note never returns. Kept: at most 6 FM patches sounding
  (drums `$15` and `$0E` count), 3 square notes, 1 noise note (`FM_VOICES`, `SQUARE_VOICES`).
- SndPutZ80Cmd queues at most 16 commands a frame; note-ons, note-offs (SndUpdateNotes) and programs each count.
  Kept: at most 14 (`MOST_COMMANDS`), counting the frame where the piece loops (the notes ending at the end plus
  what the loop point sends).
- SndNotes (32 entries, shared with SFX, unchecked): every note is cut before the next on its voice, so a new piece
  never has more waiting than its 10 voices (test: at most 24).
- Waits and lengths at most `$3FFF` frames; the item under 64 KB (`nhl95MusicBytes` throws).

### How a piece is made (`nhl95MusicFromMidi`)

- Instruments (`NHL95_INSTRUMENTS`, each usable once, named from Match Viewer's listening): `$11` Plucked bass, `$18`
  Brass swell, `$1B` Mellow horn, `$0D` Mallet (short notes only: it falls 18 dB in 1 s, 27 dB in 2 s), `$1D`
  Sustained lead, `$1C` Whistle, `$14` Square (plays chords, three notes). `$0B` and `$16` are left out: none of songs 0, 2, 3 plays them (only the unused song 1 has `$16`),
  so how they sound is not known.
- Notes are written as the note heard less the patch's shift (`nhl95Shift`: `$18`/`$1B` +12, `$1C` +24, `$14` +12
  below 46). Each part moves by whole octaves into its patch's range as heard (`soundingRange`: written 12-95, at most
  108 heard; `$14` 46-96); only notes of a part too wide move one by one.
- Monophony per FM patch: of a chord (same frame) the highest is kept, the lowest on the bass; a note that overlaps the
  previous by more than `LEGATO` (3 frames) is dropped where weaker, else it cuts the held note; a legato overlap cuts.
- Drums (MIDI channel 10, `drumFor`): the table above read back, so a piece's own export comes back drum for drum
  (test: every drum moment of each original, with its patch and note); but 35 is the kick (`$15` 0) where a file has no
  36. Other notes: 39 the snare `$0E` 56, toms 41/43 `$15` 17 and 50 `$15` 19, pedal hat 44 and rides 51/53/59 `$13`
  120, crashes and splash 49/52/55/57 `$13` 108; others left out. FM drums 6-24 frames long, the noise 1-4. Of two hits
  at once on one patch the higher is kept (the game itself sounds only one: the title music has 16 such moments, the
  scouting report's 3).
- Past the voices or the commands a frame, the weakest gives way: drums kept first, then the bass, then the higher notes.
- Velocities as in the file, unless its tune median is past 95: then scaled to 78 (the three pieces' tune median;
  each piece's own: title 79, end of period 81, scouting report 75, so matching the target to the piece replaced
  would change little). Match Viewer measured the end of period piece made from the title's export 18% louder (RMS
  3,611 vs 3,071): its velocities are under the original's, so that is the title's busier arrangement, left as is.
- Layout as the game's own pieces: programs at frame 0, `$B0 $74 0` at frame 1 (the loop point: header loop count 1,
  its offset the `$74` event's wait byte, after the 4-byte header), the notes from frame 1, the file's end rest, then
  `$B0 $75 0` (back to the loop point) and `$FF`. `nhl95StreamBytes(events, firstWait, loopAt)` writes the loop table
  and the loop event's status.
- Loop timing: Match Viewer heard the second pass of a piece laid out so 2 frames after its `$75` (1 on W18), where the
  game's own (loop point at frame 0, programs after it) play again in the `$75`'s frame. SndUpdate (sound95.asm) reads
  as taking no time over the jump (it skips the loop point's wait, as it skips the first event's at the start, and goes
  on in the same frame), so the cause is not in that code. The `$75` (and `$FF`) is written `LOOP_LATE` (2) frames
  before the end, and never before the last note begins: the loop period (`nhl95LoopFrames`) equals the MIDI file's
  length (test, each original's export put back). `nhl95MusicLimits` counts the loop point's commands in the frame
  `LOOP_LATE` after the `$75`.
- Defaults (`nhl95PartChoices`): the drum channel the drums; a part with a GM program on the nearest free patch (the
  export gives each patch its own program, `NHL95_EXPORT_PROGRAM`, so a piece's own MIDI file comes back on its
  patches); then the lowest part on the bass, a part of chords (a quarter of its notes overlapping) on the square wave,
  the rest from the highest down. `$0D` is never a default for a part whose median note is longer than 0.3 s
  (`MALLET_LONGEST`); it can still be chosen.

### Applying and removing

`withNhl95Music(rom, number, made, name)` puts the piece in NOSE4Web's own bank (section 6) as a type 3 item with id 0,
2 or 3, marked `N4W1` + name; the bank may now hold ids 0, 2, 3 beside `$32`-`$55` (`isOwnId`). Restore with
`withOriginalNhl95Song` (byte for byte, test). `readNhl95Music` gives `custom` for a marked one. Project files carry
them (`savedSongs` includes ids 0, 2, 3 for NHL '95; `nhl95CustomSongBytes` / `withNhl95SongBytes`); Compare lists
"Game music" changes for NHL '95 too.

### Gotchas

- Ids 0-3 are not organ songs (`$32`-`$55`); don't read them with the organ reader (`readNhl95Music` has its own cache).
- The game's own pieces put two channels on one patch (title `$18` x2, `$14` x2; scouting `$0D` x2): in the game they
  play as one line. A re-import puts the second on another patch.
- The game's own pieces send 15-20 commands in their first frame; a new piece keeps to 14 by putting its programs a
  frame before its notes.
- The hi-hats are on a PSG noise voice, not FM.

### Files and tests

`src/core/nhl95music.ts` (`NHL95_GAME_MUSIC`, `readNhl95Music`, `songEvents`, `NOISE_PATCH`, `NHL95_INSTRUMENTS`,
`nhl95PartChoices`, `nhl95MusicFromMidi`, `nhl95MusicBytes`, `withNhl95Music`, `nhl95MusicLimits`);
`src/core/genesismusic.ts` (`NOISE_HAT`, `nhl95Shift`, `NHL95_EXPORT_PROGRAM`, `gameMusicToMidi`, `gameMusicTune`);
`src/OrganSongsSection.tsx` (`GameMusicSection`, its `nhl95` branch); `src/core/projectfile.ts`, `src/core/compare.ts`;
`tests/nhl95music.test.ts` (the "NHL '95's other music" and "NHL '95's other music from MIDI files" blocks: each piece
back from its own MIDI file on NHL_95, W18's checked to be the same pieces, the limits counted by `nhl95MusicLimits`, a hand-made file, a
crowded file, the bank put back byte for byte, a project file); `e2e/app.e2e.ts` ("replaces its title music with the
scouting report's MIDI file, each instrument once").

### Status

Play, export and replace built; replacement tested in the game by the NHL94 Match Viewer project.

## 14. NHL '94 SNES: game music and the real-sample player

### What it does (for the player)

`SnesGameMusicSection` (`OrganSongsSection.tsx`): "Play plays a piece on the game's own instruments. Export MIDI saves
it as a MIDI file, each of its parts on a track of its own named as the game names it, and the drums on the drum
channel. **Replace** puts a MIDI file of your own in its place: you choose one of the game's instruments for each of its
parts, its drums play on the game's drums, and the piece plays again from the start when it ends (or from the file's loop
marker, as the pieces' own MIDI files have). A part on the organ is played twice, a moment apart, as the playoff music
plays its organ. A piece's own MIDI file keeps each part on its own side and as loud as it was. The console has eight voices for the music and its drums, and each instrument only some of them: where an instrument's voices are all taken,
the drums, then the bass, then the higher notes are kept. Tested in the game by the NHL94 Match Viewer project." Its flow mirrors the Genesis's
(section 12): Replace… reads the file, a table of its parts with an instrument select each ("Bass, one note at a time",
"Brass, up to 3 notes at once", ...; after each instrument of more than one entry in `sides` its sides, "Brass
(left)", "Brass (centre)", "Brass (right)": value `sample:entry`, the part's own entry for its side where it is on one,
else the side's first (the single-voice entries come first); the drum channel "The game's drums: kick, snare, hi-hats, toms, crash"), **Put it
in**, a notice ("The playoff music is now "...", m:ss long, playing again from the start when it ends." or "... from
m:ss (the file's loop marker) when it ends." with "Not as in
the file: ..." for notes left out, past the voices, moved by octaves, or "played on another side of their instrument
where its own voice was taken"), **Put back the original**. Replace is offered
only where `snesMusicReplaceable` (the places below found, and the instruments). Play plays the piece now in place
(`snesMusicPointer`). The SNES organ songs' Play uses the same real-sample player with the game set
(`snesMusicSound(project.bytes, pointer, 'game')`).

### Origin and credit

The SNES disassembly's routines/sound (MusicStart, StepTrack, ReadTrackEvent, StartSoundVoice) and the sound CPU
program `data/tables/SoundDriver.asm` (headers of `snesmusic.ts`, `snesaudio.ts`).

### Where it lives: the pieces

`SNES_GAME_MUSIC` (long pointers, LoROM: `loRomOffset(bank, address)`), "at the same places in every SNES ROM the editor
knows":

| Pointer | Name | Where it plays | Sample set | Parts, length (test) |
|---|---|---|---|---|
| `$8FDD32` | Title music (TitleSong) | The title screen | `menu` (see below) | 13, 88 s |
| `$90C20C` | Menu music (MenuSong) | The main menu, and between periods early in the playoffs | `menu` | 14, 70 s |
| `$93ED31` | Playoff music (PlayoffSong) | The playoff screen, and between periods from the second round on | `menu` | 14, 28 s |

**Song format** (`snesmusic.ts` header, `readSnesMusic`): byte 0 must be 1 (checked; its meaning is not stated), byte 1
the tempo, byte 6 the track count (2-17 accepted), from byte 8 a little-endian word per track (offset from the song).
Ticks: `TempoTick = floor($2760 / tempo)` (MusicStart, DivX8U); SequencerTick adds `$40` to TempoAcc each frame and
steps a tick each time it reaches TempoTick, so ticks a second = `60.0988 x $40 / TempoTick` (`snesTicksPerSecond`;
`readSnesMusic`'s preview frames still count 60 a second). TempoTick is 64 (a tick a frame) for tempos 156 and 157, 65
(64 ticks in 65 frames) for 154 and 155: the title music is 156, the menu music 155, the playoff music 154
(`snesMusicTempo`). `readSnesMusic` also gives `tempo`, `ticks` (the end), `loop` (the first `$E2`'s tick, 0 if none) and
each note's `tick` and `ticks`. A track: variable-length wait (7 bits a byte, high bit = more), then a code:

| Code | Meaning | Data after it |
|---|---|---|
| below `$D9` | note (game music: the MIDI number, kept if <= 127; organ songs: MIDI + 104) | velocity byte, variable-length length in ticks (no note off) |
| `$D9`, `$DA` | end of the song (the first track there stops the music) | |
| `$DB` | the loop's end ("then the stop ($D9): the piece plays again from its loop's start") | |
| `$E7` | text: length byte, that many bytes; the first names the part (EA's names, e.g. `BASS #2`, `HORN (L) #16`) | |
| `$DF` | controller: 7 the track volume (read), `$40` sustain, `$0B`/`$0C` left/right, echo ones (skipped) | 2 bytes |
| `$E5` | pitch bend: MIDI's two bytes (low 7 bits, high 7 bits; `$00 $40` none), read into `part.bends` (`SnesMusicBend`: tick, 14-bit `value`, `entry`, its `range` from the entry's byte `$2F`, `notesBefore`) | 2 bytes |
| `$E2` | the loop's start (MusicStart makes the track's start the loop start; the menu and playoff music set it at tick 96, the title music has none) | 1 byte (`$7F`) |
| `$DC` (instrument), `$DD`, `$DE`, `$EA` | (skipped) | 1 byte |

A track named `drums` plays a drum for each note.

### Export (`snesMusicToMidi`) and preview (`snesMusicTune`)

MIDI **format 1**, division 60, a MIDI tick a tick of the piece: the tempo meta is `round(60e6 / snesTicksPerSecond(tempo))`
microseconds a beat (998,356 for the title, 1,013,955 for the menu and playoff music), so the file runs at the console's
speed and goes back to the same ticks. Track 0 has the name, tempo, a marker `FF 06 "loopStart"` (`MIDI_LOOP_MARKER`) at
the loop's start where it is past tick 0, and ends at the piece's end. Then one track per part with notes, named with EA's track name (`FF 03`). Tunes get channels in order (9 skipped, at most
16) and a General MIDI program guessed from the name (`PROGRAMS`, counted from 0): `bass` 38, `horn|bsec|brass` 61,
`orgn|organ` 16, `apower|dist|chug` 30, `orch` 55, `timp` 47, else 62. The `drums` part goes on channel 9 as General MIDI drums (`SNES_DRUM_GM`, below); a
part of one percussion sound goes there as that drum (`SINGLE_DRUMS`: `crash|crsh` 49, `cow` 56, `hat` 46).
An organ part that only doubles one before it (every note the other's within a tick; the playoff music's `orgn (R) #47`,
102 notes a tick after `orgn (L) #31`) is left out: its line is written once and doubled again when put back. Other pairs
a tick apart (chug, apower, bsec left and right) are kept.
`snesMusicTune` gives NHL 94 Genesis-style events without drum parts (velocity / 3) for the rough preview.

### Where it lives: the sound (`snesaudio.ts`)

**Sample sets** uploaded to the sound CPU before music plays: SPCTitleUpload (TitleSampleList, 15 samples) for the title
music; SPCMenuUpload (MenuSampleList, 16) for the menus and the playoff screen; SPCGameUpload (GameSampleList, 20) for
games, where the organ songs play. Each hands SoundInit an instrument table: MenuSfxTable for the first two, GameSfxTable
in games. Test: the menu set's first 12 samples are the title set's.

**Found by code** (`findSnesSound`, `locate`), so no fixed addresses:

| Pattern | Code | Gives |
|---|---|---|
| `UPLOAD` | the upload routines: `lda #table>>16 / sta SoundTable+2 / lda #table / sta SoundTable / jsl SoundInit / ldx #0 / lda.l list,x / ... / jsl SPCUploadBlock / ... / cpx #(4 x count)` | table, sample list, count; count / 4 = 15 title, 16 menu, 20 game (`COUNTS`) |
| `PITCH` | StartSoundVoice: `asl / tax / rep #$20 / lda.l PitchTable,x / ...` | PitchTable |
| `VOLUME` | StartSoundVoice: `ldx EventData1 / lda.l VolumeCurve,x / and #$FF / cmp #$40` | VolumeCurve |
| `NEED_LENGTH` | StartSoundVoice: `beq / sta InstPtr / cmp #a / beq / cmp #b / bne / lda EventData2 / bmi` | the two organ instruments that play no note of length 0 or with bit 15 set (`needLength`; retail `$DF80`, `$DFB0`; WCOH and SA-1 `$E141`, `$E171`; 2026 `$E1A1`, `$E1D1`) |
| `CLAP` | StartSoundVoice: `lda InstPtr / cmp #clap / bne / lda #$2D` | the clap, which plays 45 ticks whatever its length (`clap`; retail `$E130`, WCOH and SA-1 `$E2F1`, 2026 `$E351`) |

The sample list has a 3-byte long pointer every 4 bytes. Checks: every sample header valid; PitchTable note 69 about
twice note 57 and note 1 above note 0. Any failure returns null, and Play "keeps to the rough preview" (test).

**Instrument table**: a word offset from the table for each entry (`entryAt`: `table + word[table + (2 x index & $FF)]`),
entries 48 bytes:

| Byte | Meaning |
|---|---|
| 0 | the voices it may use (a bit each) |
| 2-3 | tuning (added to the pitch) |
| 4 | transpose (added to the note) |
| `$0A`-`$0B` | gain word |
| `$10`-`$11` | release word |
| `$12`, `$13` | left, right volume |
| `$14` | sample |
| `$15`, `$16` | ADSR |
| `$2A` | priority |
| `$2F` | pitch bend range in notes |

Bytes `$18`-`$21` (vibrato) are 0 in the instruments the music uses. Test values: menu instrument 2 (the bass) = sample
1, transpose 21, tuning 0, voices `$20`; game instruments 11 and 12 (the organ, left and right) = sample 10.

**Sample**: a 4-byte header, loop point then length in bytes, both high byte first (length a multiple of 9), then BRR
blocks (`decodeBrr`: 9 bytes, header bits 4-7 shift, 2-3 filter, 1 loop, 0 end; 16 4-bit samples, high nibble first).
Test: the menu bass is 2160 bytes looping from byte 1818; the kick 1350 bytes, no loop.

**Pitch**: `snesNotePitch` = PitchTable word at `(note x 2) & $FF` ("the index's top bit lost as the game's 8-bit index
loses it"); a note's pitch is PitchTable[note + transpose] plus the tuning; rate = `32000 x (pitch & $3FFF) / $1000`
(`snesPitchRate`). Test: note 69's pitch is `$6BA`. Track 9 is the drums: "each note picks the instrument entry (note -
$2F), and plays at note $3F + its transpose".

**`renderSnesMusic(rom, pointer, set, render = true, trace = false, times = 1)`** (`trace`: `frames`, each frame's eight
voices as the DSP is told them, `SnesVoiceFrame` { sample, pitch, left, right, keyOn, released } or null for a silent one,
an emulator register log's view; `times`: round the loop that many times, `$DB` going back to `$E2`'s place, which is
where the track last went on after a wait, as StepTrack stores TrackPtr): runs the sequencer as SoundUpdate does once a frame
(UpdateSfxVoices, SequencerTick, UpdateVoices, StepTrack, FindFreeVoice, VolumeCurve[velocity], pitch bend `$E5`), then
the DSP per voice: BRR at the pitch rate, ADSR or GAIN after release (GAIN `$9F/$99/$8C/$81` by the release word's high
byte), left/right volume, main volume `$50`. Echo off. The Gaussian interpolation is the hardware's (`SNES_GAUSS`, the
512-entry table from fullsnes, and `snesInterpolate`'s integer sums: three products wrapped to 16 bits, the fourth
clamped, `>> 1`; 2026-11-17, replacing a bell-shaped kernel); key-on delays and the envelope counter's phase are not, so
"close but not to the bit"; vibrato, music ducking and PAL timing left out. Plays
once through (to the loop's end or the stop), voices ring up to 2 s after, at most 10 minutes; music that goes 5 s with
no track stepping and no voice sounding is over too. A tick (`$2760 / tempo`, or `$DD`) of 0 or past `$C0`, which the
sequencer's byte cannot count, makes it null (the rough preview plays instead). The two organ instruments skip a note
of length 0 (or with bit 15 set) before a voice is looked for, and the clap plays 45 ticks, as StartSoundVoice does. Returns `notes` (start,
release, end, voice, track, note, sample, rate, volumes, ADSR), `seconds`, and stereo `Float32Array`s at 32000 Hz.

**`src/snesplayer.ts`**: `snesMusicSound(rom, pointer, set)` renders (null on error or no sound) and keeps the last
renders up to about 20 million samples in all (the newest always); `playSnesSound` plays it as one stereo Web Audio buffer at 32000 Hz, gain 0.8 x volume.

### Applying and removing (`src/core/snesgamemusic.ts`)

**Where the pieces are started** (`snesMusicPlaces`, found by code, so no fixed addresses): `lda #bank / sta p0+2 / lda
#address / sta p0 / jsl MusicStart` (`START`: `a9 bb 00 85 zz a9 lo hi 85 zz-2 22 ...`), a match counting where its
pointer is the piece's own or a piece NOSE4Web put in for it (its mark), and all of them calling one routine. The title
music has 1 (TitleScreen), the menu music 4 (Opening, PeriodOver, ReplayMode, SaveRegsStartHL2) and the playoff music 4
(PeriodOver, PlayoffScreen, ReplayMode, SaveRegsStartHL2). "Already playing?" questions: `lda SongPtr / cmp #low /
beq` (`ad .. .. c9 lo hi f0`, SongPtr from MusicStart's `rep #$20 / lda p0 / sta SongPtr / ldx #0 / ldy #8`): Opening
asks about the menu music (`$C20C`), PlayoffScreen about the playoff music (`$ED31`), so that it carries on rather than
restarting. A piece whose places are not exactly 1/4/4 starts and 0/1/1 questions gets null, and is not offered.

| ROM | Title start | Menu starts | Menu question | Playoff starts | Playoff question |
|---|---|---|---|---|---|
| NHL94.smc, Classic, SDL16 (header-less offsets) | `$EB2AD` | `$DB0B6 $F82FB $F8CFD $F9125` | `$F82EE` | `$DB0A5 $E8C04 $F8CEC $F9115` | `$E8BF3` |
| nhl94_2026.sfc | `$EB443` | `$DB03C $F82FB $F8D3B $F9163` | `$F82EE` | `$DB02B $E8BEC $F8D2A $F9153` | `$E8BDB` |
| nhl94snes_2026.sfc | `$EB443` | `$DB0CF $F82FB $F8D01 $F9129` | `$F82EE` | `$DB0BE $E8BEC $F8CF0 $F9119` | `$E8BDB` |
| nhl94snes_SA1.sfc | `$EB43F` | `$DB03C $F82FB $F8D3B $F9163` | `$F82EE` | `$DB02B $E8BEC $F8D2A $F9153` | `$E8BDB` |

(SongPtr is `$07ED`; `$67ED` in nhl94_2026 and SA-1.) **Writing** (`withSnesMusicBytes`): the old NOSE4Web piece, if
any, is filled with `$FF` (its room given back), the new one goes in `freeSpace` within one bank (`keptBanks` kept out),
each start gets its bank byte (`+1`) and address (`+6`, `+7`), each question the new low word. **Growing**: where no
bank has the room and the ROM is under 2 MB, it is grown with `grownSnesRom` (`src/core/snes.ts`), the same growth the
fighting patch uses (`withSnesFight`): a 2 MB copy, the new part `$FF`, the header's ROM size (`$7FD7`) `$0B`; the
checksum is put right by `fixSnesChecksum` when the ROM is built (a power-of-two size now, so SDL16's is fixed too). The
new banks are `$A0` to `$BF` at `$8000`-`$FFFF`; MusicStart's long pointer (`p0`, bank in `p0+2`) and the tracks' word
offsets reach them as any bank, and a piece is still kept within one bank. The 1 MB ROMs have 6,028 bytes free in one
place (bank `$80`): the playoff music's round trip, 3,440 bytes, fits there alone; the title's 7,238 and the menu's
6,845 grow the ROM, once (the title first: `$A0:E3BA`, menu `$A1:E543`, playoff `$A2:F290`; SDL16, whose data runs into
bank `$A2`, `$A3` to `$A5`), as `freeSpace` takes the end of the largest free run. The fights (`freeBank`, the start of
the first bank with 19,599 bytes unused) then go in bank `$A0` (SDL16 `$A3`) beside the music; with the fights in first
the music goes in the next banks and nothing grows again; the fights out leave the ROM 2 MB when the music is past 1 MB
(their mark's length is used only where all past it is `$FF`). **Put back** (`withOriginalSnesMusic`): the room filled
with `$FF` again and the original pointer and low word written back, so the ROM is the same byte for byte (test); a ROM
grown for the music stays 2 MB, as the Genesis game music leaves it (all three put back = `grownSnesRom` of the ROM as
opened, test). Too little room even so (a piece over 32,767 bytes): "The new music takes N bytes, and the most free room
this ROM has in one place, even grown to 2 MB, is M. ..." (without ", even grown to 2 MB," on a 2 MB ROM; the 2 MB
builds put the pieces in bank `$B5`, SA-1 in `$A4`). The notice after Put it in adds "The ROM grew to 2 MB to make room
for it." where it grew.

**The piece** (`snesMusicBytes`): header `01 tempo 01 00 00 00 count 00`, the tempo byte the replaced piece's own
(`snesMusicFromMidi(..., { tempo: snesMusicTempo(rom, index), loop: midiLoopStart(bytes) })`; 157, a tick a frame, where
none is given), notes put on ticks as `round(seconds x snesTicksPerSecond(tempo))`; a word offset a track, 0. Each
track: `$E7` name (e.g. `Brass (MIDI 5)`; track 9 `drums`), in track 0 a second `$E7` with the mark `N4W1`, the
original piece's pointer in hex and the name; `$DC` entry, `$DF 07` volume; notes (wait, code = MIDI note, velocity,
length) with `$E2 7F` (loop start) at the file's loop marker's tick (`midiLoopStart`: a marker or cue point named
`loopStart`, in seconds through the tempo map; 0 = the start); the wait to the piece's end, `$DB`, `$D9`. A piece's own
MIDI file put back has its tempo byte, end tick and loop tick, so its first pass and each loop after are the original's
to the frame (test, counting TempoAcc's frames). Before, a round trip was tempo 157 from tick 0: the same first pass to a
frame, but each loop of the menu and playoff music 98 frames longer (4,193 and 1,658 against 4,095 and 1,560) (their 96-tick intro played again). Every track is the same
length. Track 9 is always the drums (StepTrack treats it so); empty tracks fill up to it where needed; at most 16.

**Voices** (StartSoundVoice, FindFreeVoice): a note takes a free voice of its entry's mask, else steals one of them (the
entries' priorities are all 0, so a note is never left out by the game). So the import uses only **entries of one
voice**, and plans each voice to hold one note at a time: the game then plays exactly the plan (test: the render's note
count equals the plan's). A note's voice: a free voice of its instrument no other part used in the last 2 s
(`RESERVED`) and that no part of one voice only (the organ, bass, timpani, each drum) wants while the note sounds; else the part's own earlier note cut short (a line's notes on one voice); else any free voice; else a
weaker note cut short (drums 3 plus kick .5, snare .4, cymbals .3, cowbell .25, toms .2, hats .1; the bass 2; others 1,
the higher note winning); else it is left out (`dropped`). The notes are planned twice, with and without keeping off the
one-voice parts' voices (with it, a drum hit is also let go when a one-voice part wants its voice, e.g. the crash on
voice 0 before the organ), and the way that keeps more is taken. **The organ** (`doubled` in the kit: the organ's
multi-voice entry the game's pieces play, entry 31, voices 0-2, L97 R97; less voice 0, its single-voice entry 47's):
each organ note goes on entry 47 a tick late and on entry 31 at its time, on a free voice 1 or 2 (rank 0.5: never cuts
a note, the first given up; kept only where the 47 note is), on tracks `Organ (MIDI n)` and `Organ (MIDI n) doubled`.
FindFreeVoice may still put 31's note on voice 0 when voice 0 is free that tick (the game rotates its search start),
and the 47 note then cuts it a tick later, as in the original (the simulator: original 29 of 102 lost so; a round trip 14
of 101). Round trips (notes the game plays, of the original's): title 1,636 of 1,695, menu 1,548 of 1,554, playoff
703 of 704 (before own files were played as the game plays them, below: 1,635, 1,541, 696; before entries were kept:
1,628, 1,539, 695; before the organ's doubling: 1,628, 1,535, 590).

**Entries kept** (a piece's own MIDI file put back): a part's choice may be one entry (`{ sample, entry }`, one of the
instrument's `sides`: every single-voice entry of its sample, with voice and L/R volumes, then each entry of more voices
the game's pieces play but the organ's 31, `voices` its mask's voices; the range is from the single-voice ones only; `snesEntrySide`: centre where
|L - R| < 20% of the louder, else left or right). Such a part takes its entry's voice where free, or cuts its own
earlier note there; else the instrument's other entries by the rules above (`otherEntry` counts those notes). Its notes
to come are among the one-voice parts' (`needs`). Export writes each track's volume as controller 7 (the `$DF 07`/`$DE`
in force at its first note; a `$DC` sets the instrument's own, written 127); `snesOwnVolumes` (the file has a track
name giving an entry) returns the file's controller 7s (`midiPartVolumes`), and with them `snesMusicFromMidi` keeps
the file's velocities (no scaling to the kit's medians) and uses those track volumes. Width (sqrt of side over mid
energy, L - R against L + R, `renderSnesMusic`), original / round trip before / now, NHL94.smc and nhl94_2026.sfc
alike: title 0.069 / 0.084 / 0.076, menu 0.101 / 0.075 / 0.112, playoff 0.236 / 0.087 / 0.225; L and R RMS within
5% of the original's (before, the playoff's L/R pairs were scaled to the kit's volumes 97 and velocities, against no
`$DF 07` and velocities 89-108 in the game's). Non-drum notes on their original entry: title 451 of 999 (was 407),
menu 689 of 1,027 (401), playoff 485 of 505 (338; its pairs 50/51, 48/49, 45/46 all kept).

**Own files as the game plays them** (`ownVolumes` given, a piece's own MIDI file). The game never moves a note to
another entry: FindFreeVoice looks for a free voice (VoiceState 0) of the entry's mask from VoiceRotor + 1, else takes
the one of the highest state, then age, of no higher priority (every music entry has priority 0), so a note on a
one-voice entry always takes that voice, cutting what sounds there. The planner used to send such a note to another
entry of the instrument where the voice was busy (the playoff's brass at frame 1183 onto centre entry 20 while the
power guitars' long notes held voices 3 and 2, the other brass note left out), which the console then played in the
middle: Match Viewer's 48 frames of brass in the middle. Now in an own file a part on one entry takes its voice for
every note, cutting the note there (of two at one tick the lower track's keeps it: SequencerTick steps the tracks from
the last, so the lower is started last); `otherEntry` is 0 for all three pieces. Its drums go back on the very codes
they were (`kit.ownDrums`, the inverse of `SNES_DRUM_GM`; `ownDrumVoices`: the crash in the middle, 61, entry 14, may
take voice 2 or 3, which the game chooses) and as long as they were (no 3-30 frame clamp). A track volume of 127 is
written as none (`$DC` alone sets the instrument's own; `$DF 07 127` is 127/128 of it).

**Instrument changes** (`readSnesMusic`: each note's `entry`, the track's last `$DC`, and `volume`, the `$DF 07`/`$DE`
then, null after a `$DC`). The game's pieces change instrument inside a track: the menu's "crshbkwd/cow #4, #35"
(4, 35 at 2113, 4 at 4056), its three "bsec ... apower" tracks (no `$DC` until 480, then power guitar 43/42/41 and
brass 17/16/40 by turns, ending on the brass), the title's "HORN (M) #25" (30 at 1632). A note before a track's first
`$DC` is never started the first time through (TrackInst is 0: MusicStart's MusicStop clears it, StartSoundVoice
starts nothing), but `$DB` goes back to the loop start with the last instrument kept, so from the loop start on it is
heard on that one each time round after: readSnesMusic gives it that entry (the bsec tracks' notes 96-480 on the
brass), and -1 to one never heard. Export (`snesMusicToMidi`) writes a MIDI track for each entry a part plays on,
named as the game's where its name gives that entry ('#NN' or '*NN', the first; `snesTrackEntry`), else with
' on #NN' added ("HORN (M) #25 on #30", "bsec (R) #17 apower #43 (M) on #43"), with the volume at its first note;
notes of entry -1 left out. `namedEntry` reads ' on #NN' first; an entry that is no side of an instrument of two sides
or more (the organ's 31; the timpani's 22, orchestra hit's 19, bass's 2) puts the part on the entry's sample
(`kit.entrySamples`); in an own file a part on an instrument of one side but the organ is on that side all the same
(`pinnedOf`). A part of one percussion sound on the drum
channel plays each note as the drum of its entry where the drum track has it (`SNES_DRUM_GM[entry + $2F]`: 14 -> 49,
15 -> 57, 4 -> 52, 21 -> 56, 35 -> 67, new: the right cowbell, 82), else as the part's drum (the hat #32 as 46).

Width, original / before / now (NHL94.smc and nhl94_2026.sfc alike): title 0.069 / 0.076 / 0.078, menu 0.101 / 0.112
/ 0.101, playoff 0.236 / 0.225 / 0.236 (L/R RMS 3,574/3,749 original, 3,573/3,750 now). Frames each sample sounds on
each side (`renderSnesMusic` notes, keyed on to let go, by `snesEntrySide`), playoff original / now: brass left 418 /
418, right 410 / 418, middle 0 / 0 (before 87); crash middle 84 / 83, right 71 / 71 (before right 151); crash played
backwards 11 / 11 (before 0); the rest within 2. Menu: right cowbell 182 / 182 (before 0), crash right 629 / 629,
crash played backwards 71 / 71 frames in all (its sides differ: on the drum track a note takes its entry's own
volume, StepTrack, not the track's 79). Then left as they were (fixed since: **Percussion parts kept**, below): a
percussion part's notes played at the drum track's fixed pitch ($3F + transpose), and at its entry's own volume, not
its track's (the title's 'cowbell #21' at 69 was so about 1.85 times as loud, its quiet hits counted left 12 / centre
372 against 24 / 384).

**Entries of more voices kept** (2026-11-18, after Match Viewer's round 7: the playoff matched, width 0.245 / 0.242,
every sample's sides; the menu's power guitar had lost its left, the title's dist sat right). A part named with an
entry of more voices (the title's dist A #27, dist echo #28/#29, voices 0-1; its HORN (M) on #30, voices 2-3, release
1399 so a let-go voice fades about 24 frames; the menu's apower #41, voices 0 and 4) is pinned to it like a
single-voice one, and each note takes the voice FindFreeVoice would give it (`gameVoice` in the planner): from the
rotating start (`rotorOf`: the note's turn among all the piece's note starts, ticks in order, and within a tick the
tracks from the last, by `trackOf`, the tracks the piece will have: tune parts in channel order, an organ part's
copies next, 9 the drums), the first voice of the mask in state 0 (never used, or let go and faded:
`kit.entryReleases`, `floor(gain / release) + 1` frames from the envelope's sustain level, 0 for a gain-mode entry;
`kit.entryStates` 2 or 1 while it sounds); else the highest state (4, let go, then sounding), then the oldest, the age
read from the voices counted the other way, as the game reads it. The note cuts what is there; in an own file always
(of two at one tick the lower track's keeps it), elsewhere only where the voice is free or holds the part's own note,
else it moves to another entry as before. Its notes are one track (`Distorted guitar (MIDI n)` on entry 27), each
note with its planned `voice`. In an own file every drum also takes its voice as the game gives it (the crash in the
middle, 61, by `gameVoice` over voices 2-3), the same-tick rule by track (drums 9) rather than by rank. NHL94.smc and
nhl94_2026.sfc alike, original / before / now: title width 0.069 / 0.078 / 0.069, notes 1,695 / 1,636 / 1,675 (the
missing ones mostly cut the tick they start); dist (sample 13) centre 4,494 / 1,589 / 4,271, left 149 / 56 / 149,
right 272 / 2,520 / 261; brass centre 1,230 / 742 / 1,285; orchestra hit 310 / 226 / 310; crash centre 627 / 559 /
604; timpani 210 / 282 / 210; cowbell 408 / 432 / 384 in all (two hits lost at the tick of a HORN (L) note on voice 4:
the game's own piece has the cowbell on track 3, stepped after the HORN's 7, ours on the drums' 9, stepped before).
Menu width 0.101 / 0.101 / 0.102, notes 1,554 / 1,548 / 1,550; power guitar left 283 / 0 / 283, centre 495 / 656 /
495, right 699 / 720 / 699; every other sample's sides as the original's but the crash played backwards (above).
Playoff unchanged, byte for byte (0.236, 703 of 704 notes). Test: every sample's frames on each side within 5% (or 3)
for all three pieces, the drum-channel percussion by its total.

**Percussion parts kept** (2026-11-18, after Match Viewer's round 8: title width, brass, menu sample 15 and the playoff
matched; "leftovers only in percussion"). The game's pieces play some percussion on tracks of their own, not the drum
track (9): the title's 'cowbell #21' (entry 21, track volume 69, code 68) and 'crash #14' (14, 97, 61); the menu's
'crshbkwd/cow #4, #35' (4 at 79, 35 at 97, 4 at its own; codes 65-68), 'crash #15' (15, 97, codes 60-63) and 'ohat #32'
(32, sample 6, 97, 63); the playoff's 'xtra crsh #15' and 'crshbkwd #4'. On such a track a note sounds at its code's
pitch and at the track's volume ($DC entry, `$DF 07`); on the drum track each note sets its entry's own volume and
plays at one pitch ($3F + transpose), so going through the drum channel lost both (and the hat went on the drums' 56,
entry 9). **Export** (`snesMusicToMidi`): such a part stays one MIDI track on channel 10 (each note the General MIDI
drum of its entry, as before, so a MIDI player plays it as a crash or cowbell), and the track carries a text event (FF
01, which players do not play) of what the game plays each note with (`SNES_NOTES_TEXT`, `snesNotesText`,
`readSnesNotesText`): `SNES notes #4 v79: 66 66 #35 v97: 68 ... #4 v127: 65`, `#NN` the entry from there on, `vNN` the
track volume (127 the instrument's own), each number a note's code, one per note of the track in order. No controller 7
on channel 10: it would set every drum's volume in a player (channel-wide), and a per-track CC7 or pan there would
fight between the drum channel's tracks; velocity scaling was not used either, as the game's velocity curve and 8-bit
volume products cannot be undone exactly. **Import**: `snesOwnMidi(kit, bytes)` (null where `snesOwnVolumes` is null,
i.e. any file whose track names give no entry) returns `{ volumes, parts, percussion, sequence }`; the page's Replace
and `snesMusicFromFile` pass it as `snesMusicFromMidi`'s last argument (which still takes a volumes Map, as before,
without the rest). `percussion`: each
channel-10 track with such a text whose note count matches; its notes (seconds through the tempo map, `midiSeconds`,
shared with `midiLoopStart`) are matched to readMidi's channel-9 notes (same note, start within 1 ms) and, while the
drum channel's choice is the drums, moved to channels of their own (16 on, one per entry of the part) pinned to their
entry (a part instrument made from `kit.entrySides`, the voices and L/R of every entry 0-51, so the hat's sample 6
needs no instrument in the list), at their own codes and volumes; a part not fully matched stays on the drums.
`parts`: channels whose names are one part's but ' on #NN' (the menu's three bsec/apower parts, the title's HORN (M))
go back on **one track**, as the game's are: a made track's notes may carry `entry` and `volume`, and `snesMusicBytes`
writes `$DC` (and `$DF 07` where under 127) before a note where they change, again after the loop start (the track
comes back there with its last). Without this the menu needed 18 tracks (15 is the most beside the drums). The tracks
take the original's places (a percussion track after the tune track before it in the file: title 0 timp ... 3 cowbell,
4 crash ... 8 HORN (M), 9 drums ...; menu 2 crshbkwd/cow, 3 crash, ..., 10 ohat), so the same-tick rule by track is the
game's. `sequence`: each tune channel's notes in file order, so the notes of one track at one tick go in the game's
byte order (chords rise in the title's tracks, fall in the menu's), which readMidi's sorted notes lose. In an own file
the planner now plans in the game's order (`planOrder`: each tick the tracks from the last, the file's order within a
track, an organ note at its copy's turn) rather than time then pitch, and keeps a note another cuts the tick it starts
(written length 1; the game starts it and the other takes the voice at once, and its start moves VoiceRotor on as
`rotorOf` assumed). Other files are untouched (byte-identical output for the three pieces' notes imported without
names, with and without programs). Results, NHL94.smc, nhl94_2026.sfc and nhl94snes_SA1.sfc alike (and NHL94_Classic,
SDL16, nhl94snes_2026), each rendered note (frame, sample, L, R, rate, frames to let go) of the original against the
round trip through `snesMusicFromFile`: percussion notes differing before / now: title crash 17 / 0 (L/R sums 1,044
against 1,385 before, rate 11,984 against 13,453), cowbell 36 / 0 (4 hits lost before; L/R 759/634 against 1,293/1,059,
rate 10,297 against 7,766); menu crash played backwards 3 / 0 (L/R 157/195 against 205/253), crash 25 / 0 (1,054/1,613
against 1,407/2,133), open hat 20 / 0 (255/281 against 482/482, wrong entry), right cowbell 15 / 0 (261/343 against
347/462), snare 2 / 0; playoff crash played backwards 1 / 0 (rate 12,695 against 9,508), crash 3 / 1 (the drums' crash
at frame 1268 let go at once against a frame later: the organ's copies are planned as before). All notes: title 1,695
/ 1,695, every one as the game's but one dist note (2015, 1 frame against 8); dist centre 4,494 / 4,271 before / 4,487,
brass centre 1,230 / 1,285 / 1,230, all brass sides exact; menu 1,554 / 1,554, every note as the game's; playoff as
before (703 of 704). Tests: `snesmusic.test.ts` (the text written and read; each percussion part on channel 10 with its
text, no controller 7 there), `snesgamemusic.test.ts` (title and menu tracks with the game's entries track by track,
every sample's frames on each side within 5%/3 with no percussion exception, the bsec and crshbkwd/cow parts on one
track each, and for every SNES ROM present each piece's percussion note for note through `snesMusicFromFile`).

**Frame by frame, every time round** (2026-11-18, after Match Viewer's round 9 in Snes9x: menu sample 15 at a steady
$0E41/$1965 where the game bends it up 2 notes; title bass at $05FE where the game slides down to $0359; title crash,
timpani at $050A and dist at $0480 short; the playoff brass right 204 against 200). Our tests compared rendered notes
(start, pitch at key-on, frames to let go) once through, so they missed what changes a voice after its key-on and
what happens only the second time round, which Match Viewer's register log sees. The measure now is the DSP's view each
frame (`renderSnesMusic(..., trace, times)`), every voice, three times round. Causes and fixes:
1. **Pitch bends were dropped.** The driver has one pitch command, `$E5` (StepTrack: bends the track's sounding voices,
   `bend = signed high byte of ((high << 8 | (low << 1 & $FF)) - $4000) << 1`, toward PitchTable[note +/- the entry's
   range, byte `$2F`], linear in pitch; StartSoundVoice bends later notes too; `$DC` and each drum note set it back to 0).
   The title's BASS #2 (250 bends, range 12: down an octave and back each phrase) and dist A #27 (18, the ending) and the
   menu's three apower parts (85, 85, 22; range 2) have them. No portamento or vibrato command exists (the music's
   entries' vibrato bytes are 0), and nothing else moves a pitch. Now: `readSnesMusic` reads them; export writes each as
   a MIDI pitch bend of the game's very two bytes on the track of the entry then, ordered among the notes as the game's
   track has them, with registered parameter 0 (CC 101/100 0, CC 6 range, CC 38 0, then 127/127) where the range is not
   2; `midiPitchBends(bytes)` reads any file's (seconds, channel, 14-bit value, the channel's range then, `first`: before
   the channel's notes at that tick); `snesMusicFromMidi(..., { bends })` gives each made track the bends of its channels
   (every track of a part on more voices), scaled `$2000 + (v - $2000) x fileRange / entryRange` (the same bytes where the
   ranges match), and `snesMusicBytes` writes `$E5` before the notes of its tick where `first` (after a `$DC` it needs),
   else after them. The page and `snesMusicFromFile` pass them.
2. **Notes cut short by the plan were written short.** The planner sets a note's `off` where another takes its voice and
   wrote that as its length. The game cuts it there anyway the first time round, but the second time FindFreeVoice's
   rotating start differs, the note lands on a free voice, and it lets go early: the title's crash 7 at $05FE (1,891
   frames in three rounds against 1,929), timpani 12 at $050A (72 against 97), brass 8, dist 13 at $0480 (1,812 against
   1,856). Now a piece's own file writes each note as long as the file has it (`Planned.end`); other files as before.
3. **The same-key rule** (a part's note ends the same note sounding) is not the game's on an entry of more voices: the
   title's dist A plays note 82 at 2015 and 2016 on voices 0 and 1, both 8 ticks. readMidi also ends the first at the
   second's start; `sequence` now carries each note's length as its track has it (`length`, first off of its key after
   it), and an own file skips the rule.
4. **Drums within a tick**: the drum channel's track kept no order (readMidi sorts by pitch), and the game steps them in
   byte order; a bend takes the tuning of InstPtr, the last instrument the driver read (StepTrack `.6`), so the title's
   bass bent one frame a phrase off ($055D against $05B7). `sequence` now includes the drums' track.
5. **Instrument and volume at the loop.** `snesMusicBytes` set them again at the first note after `$E2`; the game's
   track comes back with its last `$DC`/`$DF 07`. The menu's 'crshbkwd/cow #4, #35' plays its note at 1512 at volume 79
   the first time and its instrument's own after (sample 3: 80/98 against 48/60). Now a track with notes before the loop
   keeps the state on; one with none there (the bsec ... apower tracks, whose `$DC` comes at 480) still sets it.
6. **The playoff organ's copies** (entry 31, voices 0-2) were planned on free voices only, the same-key rule freeing them.
   In an own file each copy now takes the voice FindFreeVoice gives it (`gameVoice` with its own turn, `copyRotorOf`),
   cutting what is there (or cut a tick later by its own note on that voice), on one track before the own notes' (as
   'orgn (L) #31' is before 'orgn (R) #47'). The left-out #47 line has one note shorter than #31's (tick 862, 1 tick
   against 2): export says so on #31's track (`SNES_DOUBLED_TEXT`, `SNES doubled lengths 101:1`, `readSnesDoubledText`;
   `sequence[i].doubled`), and the own note takes that length.
Results (NHL94.smc; NHL94_Classic, SDL16, nhl94_2026, nhl94snes_2026 and SA-1 the same): voice-frames (8 a frame)
differing from the game's over three rounds, before / now: title 2,030 / 0 of 126,728, menu 626 / 0 of 99,080, playoff
1,527 / 0 of 38,232; every track's notes and bends (tick, code, velocity, length) are the game's byte for byte. Before,
per sample, three rounds: bass 1 centred $0359 0 / 384 (the game's 384), $05FE 2,709 / 1,833; power guitar 15 centred
$0E41 396 / 225, $1965 153 / 42, right $0E41 399 / 222, $1965 162 / 51; crash played backwards 3 centred 81 / 131,
right 100 / 50; organ 14 centred 1,895 / 1,970; brass 8 right only (playoff) 1,393 / 1,373. Other files: the four MIDI
files of mv_review_2026-11-17 build byte for byte as before into all three pieces (they have no bends). Test:
`snesgamemusic.test.ts` "plays each piece of %s put back from its own MIDI file frame by frame as the game plays its own,
three times round" (every ROM present), every note as the game's for all three pieces, and a hand-made file's bends.

Match Viewer's round-6 ROMs (mv_review_2026-11-17/round6) were not this round trip: their playoff tracks have
`$DF 07` 97/99/121/89 (the kit's medians) and velocities scaled, as without `snesOwnVolumes`; the renderer gives them
width 0.138, L/R 3,405/3,476 (Snes9x: 0.143, 3,455/3,515), and per-sample frames in step with Match Viewer's (each
about twice its count, a fixed factor between the two ways of counting), so the renderer and the console agree.

The kit (`snesMusicKit`, MenuSfxTable entries 0-51): per
sample the most central entry for each voice. Menu set: Bass voice 5 (entry 2); Brass 4/3/2 (20/17/25); Chugging guitar
0/1/3/2 (18/39/50/51); Orchestra hit 4 (19); Cowbell 4/0 (21/35); Timpani 1 (22); Distorted guitar 3/2/0 (33/34/38);
Organ 0 (47, right side only), doubled on 31 (voices 1, 2); Power guitar 3/2 (42/43); Crash 0 (15);
Crash played backwards 0 (4). The title set the same without the organ and power guitar. Range: the game's own notes
for the sample, an octave more each way, within the pitch table; loudness: each part's median velocity made the game's
median for its sample (Bass 84, Brass 34, ...; drums 53), its track volume the game's median (`$DF 07`).

**Drums** (General MIDI note to drum-track code; code - `$2F` is the entry, checked against its sample): 35/36 -> 48
kick; 37-40 -> 50 snare; 42 (and shakers, tambourine, wood blocks) -> 54 closed hat (voice 6); 44 -> 52 closed hat
(voice 7); 46 -> 56 open hat; 51/53/59 -> 58 open hat; toms 41 -> 53, 43 -> 55, 45 -> 57, 47 -> 59, 48/50 -> 60;
crashes 49/52/55/57 -> 62 (voice 0; 61 has two voices); 56/67/68 -> 68 cowbell (a piece's own file: the very codes,
above). Export (`snesMusicToMidi`) now writes the
drum track's codes as General MIDI drums (`SNES_DRUM_GM`) and ends the first track at the piece's end (its rest kept).

**Defaults** (`defaultSnesPartChoices`): the drum channel drums; a track name giving an entry (`snesTrackEntry`) that
is one of an instrument's `sides` (an instrument of more than one) on that entry, another entry on its sample; else a part's track name as EA names it (`midiPartNames`:
bass, horn/bsec/brass, orgn, apower, dist, chug, orch, timp, cow, crshbkwd, crash) on that sample, so a piece's own
MIDI file goes back on its instruments; else its General MIDI program by family (basses -> Bass, 47 -> Timpani, 55 ->
Orchestra hit, 24-28 -> Chug, 29-31 and leads -> Dist, brass/strings/reeds -> Brass, organs/pianos/pads -> Organ where
the set has it, else Brass); else the lowest (average below 55) on the Bass, the rest Brass, Dist, Organ, Chug by turns.

**Project files**: `songs.snesMusic` (`{ pointer: the original piece's, bytes }`), put back with `withSnesMusicBytes`
(skipped where the same bytes are in place). **Changes**: "Game music" / "Playoff music: "...", from a MIDI file." or
"... the game's own again." (`compare.ts`).

The title music's sounds: TitleScreen calls SPCTitleToMenu (three SPCUnloads drop the title set's last three samples,
then SampleTimp, SampleDist, SamplePlayoffOrgan and SampleAPower are sent, and sndbank = SoundBankMenu) just before
`MusicStart TitleSong`, so the title music plays on the **menu** set (Match Viewer confirmed it in play).
`SNES_GAME_MUSIC` gives it `menu`, for Play, export and the replace kit (whose list then has the Organ and Power guitar
for the title too). `snesaudio.ts` keeps the `title` set. Measured (11.0-12.4 s of the title music, band energies
<1k / 1-2.5k / 2.5-5k / 5-8k / >8k Hz): title set 64.8 / 55.2 / 46.9 / 36.7 / 42.7 dB, menu set 64.9 / 55.2 / 46.9 / 36.9
/ 42.7 dB: the sets sound alike there.

### Gotchas

- Game music note codes are MIDI numbers; organ songs' are MIDI + 104.
- Use the right sample set: all three game music pieces on `menu` (the title music too: SPCTitleToMenu), organ songs on
  `game`.
- TempoTick is `floor($2760 / tempo)`: 154 and 155 are 65, not 64.
- The PitchTable index wraps at `$FF` bytes, as the game's does.
- A percussion part's MIDI track needs its `SNES notes` text (one code per note) to go back on its own track; a file
  edited so that its note count no longer matches puts that part on the drum track, as other files' drums.
- `$DF 07` on a track changes the volume of that track's notes still sounding (`trackVolume`), so a track that changes
  volume on the way does what the game's own does only where its changes come where the game's do (before the note).
- Compare round trips frame by frame and more than once round (`renderSnesMusic(rom, pointer, 'menu', false, true, 3)`):
  a note's start and length once through hide bends, lengths the game cuts the first time only, and the state a track
  carries round its loop.
- A bend adds the tuning of the instrument the driver read last (InstPtr), not the track's: the order of other tracks'
  events within a tick changes a bent pitch.
- `$E2` stores TrackPtr, where the track last went on after a wait, not the place after it: events before it at its tick
  are played again each time round.

### Files and tests

`src/core/snesmusic.ts` (`SNES_GAME_MUSIC`, `readSnesMusic`, `snesMusicTune`, `snesMusicToMidi`, `PROGRAMS`,
`SINGLE_DRUMS`, `SNES_DRUM_GM`, `SNES_NOTES_TEXT`, `snesNotesText`, `readSnesNotesText`, `SNES_DOUBLED_TEXT`,
`readSnesDoubledText`); `src/core/snesgamemusic.ts`
(`snesMusicPlaces`, `snesMusicKit`, `defaultSnesPartChoices`, `snesOwnVolumes`, `snesOwnMidi`, `midiPitchBends`, `snesMusicFromMidi`,
`snesMusicBytes`, `withSnesMusic`, `withOriginalSnesMusic`, `snesCustomMusicBytes`, `snesMusicFromFile`);
`tests/snesgamemusic.test.ts` (places and kit in every ROM, round trips, percussion note for note, a hand-made file with
drums, eight voices, byte-for-byte put back (a 1 MB ROM grown, and a 2 MB one), tempo/length/loop to the frame, the
organ doubled, all three in one ROM grown once, the fights with the music in either order, project file, no room, places not found); `src/core/snesaudio.ts` (`decodeBrr`, `findSnesSound`, `readSnesSample`, `readSnesInstrument`,
`snesNotePitch`, `snesPitchRate`, `renderSnesMusic`); `src/snesplayer.ts`; `src/OrganSongsSection.tsx`
(`SnesGameMusicSection`); `tests/snesmusic.test.ts` ("reads the title, menu and playoff music in %s, and exports each as
MIDI, a track a part"); `tests/snesaudio.test.ts` (BRR filters, sample sets and tables, a ROM whose sound code differs,
a real sample, game music as voice notes, drums and a horn at pitch, an organ song on the game set, render time).

### Status

The real-sample player is a **browser preview, not game-tested**: it imitates the console from the disassembly (and is
"close but not to the bit"); the page text has no "Tested" line. Replacement built (`snesgamemusic.ts`), tested
in the game by the NHL94 Match Viewer project (loops on the original's frames, grown ROMs, put-back, fighting).

## 15. NHL 94 Genesis: in-game banner colours

### What it does (for the player)

Under **Menu banner colours** on a team page, each stripe colour is shown as the in-game banner will draw it
("Top stripe in the game:" and a swatch), with "In the game this shows as grey: the in-game banners share 16 colours
with the crowd, and none is close to this one." when it is far off. **Use this colour in the game too** puts that
colour in arena colour B, with a preview of the lettered in-game banner (`GameBannerColours.tsx`). Undo takes it
back; the user letters the in-game banner again to use it.

### Origin and credit

League feedback (a black and teal menu banner came out grey in the game). Reading the ROM and abdulahmad/NHL94Genesis.

### Where it lives

- The in-game banners (Teamblocksmap, `bannerReferences.game`) are drawn in palette line 1 (their map words' bits
  13-14, kept by `CopyTeamBlockMapData`). During play line 1 is the arena: `setupIceRinkPal` copies the rink map's
  palette lines 0 and 1, the 32 words at `$59924` (`rinkPaletteOffset`; NOSE4Web's `rinkPalette`, 16 to 31). The
  block's own copy of those 16 is never loaded. So `bannerPalette(project, 'game', team)` returns the arena colours
  where `rinkPalette` has 32 (`gameBannersOnArena`, `graphics.ts`).
- The menu stripe colours never reach the in-game banner by themselves: the original banners are fixed pictures.
  Only NOSE4Web's lettering (`letterBanner`, `nearestBannerColour` in `lettering.ts`: nearest of slots 1-15 by RGB
  distance) and image import (nearest of the allowed colours) map them, and that is the grey the league saw.
- The playoff tree draws the same banners with line 1 taken from EASportsBGMap's palette (`$54E24`, palettes at
  +$416 = `$5523A`, a second copy of the arena 16, also the scouting report background). Match Viewer found the tree's
  team blocks take colour 11 from `$55270`; `buildRom` (`writePlayoffTreeArenaColour`, rom.ts) writes the arena's
  colour 11 there too when the ROM's copy matches the arena's. Tested in the game by Match Viewer (2026-11-18) with a
  scratch copy: San Jose teal on the tree, nothing else on that page uses it. The scouting report is not yet checked.
  The arena line's colours 1-15 have eight more copies ($4E2B8, $AF8DE, $B8A2A, $BDB06, $BEE54, $BF102, $BF68C,
  $ED81A), screens unknown; left alone.
- Match Viewer's game test of 21bdc1ed (2026-11-18): San Jose's in-game banner teal on every in-game banner screen
  (pause scoreboard, pre-faceoff, Game Statistics, Scoring and Penalty Summaries, Player Stats, Team Roster, line
  editor, penalty rink, intermission); slot 11 otherwise only New Jersey's stripe and 10-60 crowd pixels; nothing else
  on any screen checked.
- What else uses line 1 during play (decoded from the ROM; `gamebannercolours.ts` header): 1-4 and 7 the frames,
  menus, replay panel; 5-6 replay letters and marker; 8 the score digits (BigFont `$A9A10`); 9 player 1's arrow and
  face-off pad (frames 384-390); 10 pads 3/4 arrows (frames 838-844) and a net/puck in the crowd's colours; 12-13 the
  EA logo, energy bars and the blood (`genesisblood.ts`); 14-15 the referee's face (RefMap2 `$5CF64` line-1 tiles,
  face-off sprites `$A78AE` frames 7-10). Colour 11 (`$020`) is used only by the crowd (rink map rows above the
  replay panel, crowd sprites `$A4B54`), New Jersey's in-game banner, and two pixels of the net/puck frames.
  `SPARE_ARENA_COLOURS = [11]`.
- The change writes one word: `$59924 + 27 * 2 = $5995A` (and the header checksum `$18E`), through `buildRom`'s
  rink colours. Project files carry it as `rinkPalette`.

### Applying and removing

`withArenaColour(project, 11, word)`; Undo or Reset arena colours on the Rink colours page.

### Detecting

`gameBannerColoursShown`: NHL 94 family (`isGenesis94`), 32 rink colours, pictures the editor reads, an in-game
banner set whose map uses line 1. Not offered on the SNES (each team's block has its own 16 colours,
`TeamBlockPalettes`, on every screen) or in NHL '95 (its in-game banners are pictures in colours each screen repeats;
no lettering there).

### Interactions

The Rink colours page edits the same 16. Hacks that repaint the crowd or move sprites into line 1 would need their own
check.

### Gotchas

Changing arena colour B also changes New Jersey's in-game banner green and some crowd pixels.

### Files and tests

`src/core/gamebannercolours.ts`, `src/GameBannerColours.tsx`, `graphics.ts` (`bannerPalette`, `gameBannerLine`),
`lettering.ts`; `tests/gamebannercolours.test.ts`; e2e "shows banner colours as the in-game banners draw them and
gives them a missing one".

### Status

Not yet tested in the game.

## 16. NHL 94 Genesis and NHL '94 SNES: giveaways and takeaways, and the pass at the net

### What it does (for the player)

Counts each player's giveaways and takeaways as the NHL94 Match Viewer project does: the puck carrier changing from
one team to the other with no whistle between. A takeaway for a skater who forced it (a stick steal, or a check that
knocked the carrier down); any other loss a giveaway for the player who lost the puck. Not counted: shots, faceoff
wins, passes between teammates, a pass the other goalie collects, highlights, shootouts. A pass at the net counts as a
shot: picked up by the other team once it has reached the goalie or the goal line, it is no giveaway; picked off before
then (in the slot, say), it is one (Match Viewer: "a pass shot has to reach the mouth or the goalie"). A puck
picked up after the whistle (before the faceoff or the penalty shot) is not counted, and the next one is not counted
against the carrier before the whistle (added 2026-11-18, tested in the game by Match Viewer on all five builds).

### Origin and credit

Match Viewer's definitions and its review of recorded games; the goalie's-touch code at puckgoalie is Match Viewer's.
NOSE4Web's code (comments above `GT_VERSIONS` in `hacks.ts` and `GT_RAM` in `sneshacks.ts`).

### Where it lives: Genesis (`hacks.ts`, `GT_HOOKS`, `GT_VERSIONS`)

One code block (a jump table of `bra.w`, then the code, then copies of the two Game Stats tables with the
"Give/Takeaways" row), hooked by `jsr` (and `nop`s) at: puckglue `$15288` (+0, counts), the steals `$151BC` and `$15548`
(+4), FallDown `$143FA` (+8), doshot `$C340` (+`$C`), StartGame `$77B8` (+`$10`, clears), DisplayStats `$FDE5E` and
`$FDE6C` (+`$14`, +`$18`), dopass `$BC6E` (+`$1C`, a pass: cause `$FFFE`), puckgoalie's `bclr #2,(sflags4).w` `$154EE`
(+`$20`, a goalie's touch forgets the passer of a `$FFFE` pass), dopass's `.notgoalie` `$BDD8` (+`$24`, the pass at the
net), a2touchpuck's first two moves `$1013E` (`31D2 BF7C 31EA 0014 BF7E`, +`$28`) and pucknorm's `bsr.w PuckIChk /
bsr.w ChkOffsides` `$FF86` (`6100 02BE 6100 005E`, +`$2C`; the code calls `$10246` and ends `jmp $FFEA`) and checkgoal's
`st (collflag).w / cmpi.w #$D,OldZpos(a3)` `$14664` (`50F8 BFA0 0C6B 000D 0024`, +`$30`). Scroll limits
`$FDCBC`, `$FDCCA` `$70`/`$30` to `$80`/`$40`.

RAM: last carrier's spot `$FFE800` (`$FFFF` none), cause `$FFE802`, their roster places `$FFE804` / `$FFE805`,
giveaways `$FFE810`, takeaways `$FFE850` (a byte a roster place, 32 a team), team totals at team struct `+$2232` /
`+$2234` (`$FFE900`, `$FFEC64`).

The cause: `$FFFF` none, `$FFFE` a pass, `$FFFD` / `$FFFC` a pass at the net toward the top's goal line (y `$108`) /
the bottom's (`-$108`), else the forcer's spot. puckglue's test (code +`$7C`: `tst.w d1 / bpl forcer / not.w d1 / beq
giveaway / bra pass`) takes every negative cause but `$FFFF` as a pass. The release rule (dopass hook): released past
the blue line (y `$58` toward the passer's net, pfgoal), 20 or more in front of the goal line, moving toward it, its
line crossing the goal line within 40 of x 0 (`muls` / `divs`); it marks `$FFFD` when the puck's y is positive, else
`$FFFC`, the passer kept. The mark is cleared (carrier and cause `$FFFF`) by pucknorm's hook once pucky is `$108` or more
(`$FFFD`) or `-$108` or less (`$FFFC`), each frame of a loose puck, so a pass that crossed the line and came back out
is seen; by the checkgoal hook when the puck touches a net, its top too (a post or the net's front: checkgoal sets
collflag and the puck is put back where it was, which may be short of the line, as the net is at y `$10C`, 2 deep, and
the puck's radius is 5); and by the a2touchpuck hook
when the toucher is a goalie (`position` 0), which covers puckgoalie (it calls a2touchpuck) and the puck off his stick
(puckstick's deflection) or body (puckbody), which do not go through puckgoalie.

**No whistle between** (all three games): after the whistle play goes on until the ref's sequence starts (pucknorm
still runs its collision checks with the clock stopped: `btst #gmclock / bne .end` skips only the still-puck timer),
so skaters can pick up the loose puck; and a penalty shot starts with no faceoff (no sf3fo: `Endfaceoff`'s
`bset #sf3fo` is the only place that sets it, puckglue's `bclr` the only one that clears it). Before this, such a
pickup, or the shooter's, was compared with the carrier before the whistle. The test is gmpen (Genesis gmode `$C2EA`
bit 2, `bset #gmpen` in Stop4Pen, which every stoppage goes through, `bclr` in InProgress as it hands the puck to
puckfaceoff or puckshootout; it is clear during the penalty shot itself, unlike gmclock). Genesis: the jump table's
+0 goes to +`$280` (`btst #2,(gmode).w / beq.w` the count at +`$34`; else puckglue's two moves, `move.l
#-1,($E800).w`, `rts`) and +`$2C` to +`$29C` (the same test and forgetting, then `bra.w` the frame code at +`$23C`). No
new places. Not changed: a pickup in the frame before its whistle (icing is called at the defender's touch, a delayed
penalty at the penalized team's, both by a2touchpuck after the pickup) still counts.

### Where it lives: SNES (`sneshacks.ts`, `gtEnv`, `gtCode`, `giveawayPlaces`)

The places are found by code patterns (`gtEnv`), each a `jsl` to one block in free room (`farRoom`): puckglue,
puckstick's steal, dopass and assdumpin, doshot, FallDown's two drops, StartGame_scout's `jsl Create_HotCold_Table`
(the clear, last in the block), puckgoalie's `.t2 jsl ChkShotStat` (the goalie's touch, `$FFFE` passes), dopass_swing's
`.2 lda puckvx / sta d0` (the pass at the net: as the Genesis, with no divide), a2touchpuck's `ldy a2 / cpy #$0018`
(`touch`, kept last for its `bcc`), pucknorm's `jsl ChkOffsides` (`frame`; the `jsl PuckIChk` before it is hybrid
icing's place) and checkgoal's `lda #$FFFF / sta collflag` (`goal`, the puck in a net's box). RAM at `$7E:FD10` (SA-1 builds: `$40:5500`): +0 carrier object, +2 cause (the same codes), +4
giveaways, +`$6C` takeaways (a word a roster player, the visitors `$34` on), +`$D4` totals, +`$DC` / +`$DE` the carrier's
and forcer's roster places. The pickup: `cmp #$FFFF / beq give / cmp #$8000 / bcs pass`. The pass at the net's mark:
`lda #$FFFD / ldy pucky / bpl / dec / sta cause`. No whistle between (gmode `$15D4` & `$0004`, gmpen, set by Stop4Pen,
cleared by InProgress_exit): two parts after the net's, before the clear (`stopGlue`, `stopFrame`, 50 bytes); puckglue's
and pucknorm's `jsl` go to them: `lda gmode / and #$0004 / bne / jmp` the count, else `ldy a2 / sty puckc / lda #$FFFF
/ sta carrier / sta cause / rtl`; and `lda gmode / and #$0004 / beq / lda #$FFFF / sta carrier / sta cause / jmp` the
frame's part.

### Applying and removing

Genesis: `place` the block, `writeHook` each of `GT_HOOKS`; out: the hooks' original bytes back, the block erased. A
stock 1 MB ROM grows to 2 MB with the counts and their pages. SNES: the `Placed` list of `giveawayPlaces`.

### Detecting

Genesis `gtIn`: the block byte for byte (any of `GT_VERSIONS`, with the ROM's tables), its hooks (the first `hooks` of
`GT_HOOKS`) and the places it has none at as the game has them. Earlier versions: 14 November 2026 (credited the spot),
15 November (no goalie's touch, no pass at the net), 18 November (bfda480: forgot the passer as a pass at the net was
released), later on 18 November (1d24880: no stoppage parts, a pickup after the whistle counted). They read as on;
`giveawaysOutdated` says so, the Hacks page offers "Put in the current version", and any apply with giveaways on puts
it in. SNES: versions 0-4 (`GT_NOW` 4, `GT_NET` 3 the later 18 November one, `GT_WIDE` 2 the first 18 November one);
an earlier one is `earlier` (vault version), replaced when asked.

### Interactions

Time on ice (shared Player Stats pages), hybrid icing (SNES: the `jsl PuckIChk` beside the frame's place; Genesis:
inside PuckIChk, which the frame code calls), the fights and the season shootout (RAM, FallDown).

### Files and tests

`src/core/hacks.ts`, `src/core/sneshacks.ts`, `HacksPage.tsx`, `SnesHacksPage.tsx`; `tests/giveaways.test.ts`,
`tests/snesgiveaways.test.ts`.

### Status

The counts: tested in the game by Match Viewer. The pass at the net as above (reached the goalie, the net or the goal line): tested in the game by Match
Viewer on 2026-11-18 on every system, with both marks, the goalie's stick and the posts. On the retail SNES the
added cycles shift play slightly on identical inputs (the game steps from the beam position); there is no slowdown,
and the SA-1 doesn't drift. NHL '95's version is in section 11.

## 17. NHL 94 Genesis and NHL '94 SNES: blocked shots

### What it does (for the player)

Counts each skater's blocked shots: a shot by the other team that hits his body while it is still a shot (nothing
has touched it since it left the stick). Not counted: a goalie's save, a stick stopping or deflecting the shot, a
shot off a teammate's body (a deflection), a shot that has already hit the boards, a net or anyone, anything in a
highlight or a shootout. Player Stats gets a Blocked Shots page (G, A, Pts, BLK; game stats only) after Giveaways and
Takeaways (if on) and before Time On Ice (if on). Game Stats gets a "Blocked Shots" row with each team's total, **only
with giveaways and takeaways off**: the table takes one more row at most (16), and Give/Takeaways takes it. The counts
start again each game. Option `blockedShots` (Statistics group), off by default, not recommended.

### Origin and credit

The commissioner's definition (shots only, a skater not a goalie, the team that did not shoot); NOSE4Web's code
(comment above `BLK_CODE` in `hacks.ts`). Built 2026-11-19.

### Where it lives (`hacks.ts`, `BLK_CODE`, `BLK_HOOKS`, `GP_CODES`)

- Counting: puckbody (`collide94.asm`, `$153CA`) is reached from the puck's collision check (`.chkbody`) for skaters
  only (position 0 goes to `.chkgoalie`); its `.hit` (`$153E8`) calls a2touchpuck, which clears sf2shot (sflags2
  `$C2EE` bit 4, set by doshot), so a shot counts once. The hook: puckbody's first instruction `btst
  #pf3onetimer,pflags3(a2)` (`082A 0003 0064`) becomes `jsr` code +0, which repeats that test and returns its flags
  (puckbody goes on unchanged), and in between repeats puckbody's own `.hit` test (`cmpi.w #8,Zpos(a3) / bgt`, else
  `d0 & $F` = 0). A block: sf2shot set, not gmhl (gmode `$C2EA` bit 4), not a shootout (gmode2 `$C2FA` bit 0), the
  skater not a goalie, and the shooter (shotplayer `$FFBED8`, the spot doshot writes as it sets sf2shot; spots 0-11)
  on the other team (pflags `$62` bit 6).
- Clear: StartGame's `.noso` `jsr (InitScores).l` (`$77CC`, `4EB9 0001 31F4`) becomes `jsr` code +4: clears the
  counts (keeping d0/a0), then `jmp InitScores`. (Not `$77C0`: the fight momentum hack's place.)
- Game Stats (giveaways off): `$FDE5E` (+8) and `$FDE6C` (+`$C`), the same places and scroll limits (`$FDCBC`,
  `$FDCCA` to `$80`/`$40`) as giveaways' row, code with copies of the two tables and the row `0010` "Blocked Shots "
  `2236 FFFF` after each; the `lea (pc)` extension words at code +`$D2` / +`$DC`.
- Player Stats: the time on ice hack's five places (`TOI_HOOKS`) with a pages block (`GP_CODES`, all from one
  source, `docs/asm/playerstatspages.asm`: `GV`, `BLK`, `FGT`, `TOI` flags; with `BLK` 0 it is the giveaway pages
  byte for byte; the Fights page below). Pages: 5-6 Giveaways /
  Takeaways (with giveaways), then Blocked Shots, then Time On Ice; the blocks page's GetStatColumn column is its page
  number, reading the count byte. The headings: on the blocks page the SOG column's is `' BLK    '` (length `$A`), its
  spaces over the PIM column's, which HEAD skips (as Time On Ice's `'     TOI'` does). The first version's `' BLK'`
  left the page before's heading there (TK, TOI or PIM; MV 2026-11-20): its four codes stay in `GP_CODES` after the
  current ones, recognised, and replaced whenever the hacks are applied (`blockedShotsOutdated` offers it on the page).
  NHL '95's are the same, translated (`nhl95BlockedShotsOutdated`, put in again when blocked shots is asked for on).

RAM: counts `$FFE890`-`$FFE8CF` (a byte a roster place, pnum, 32 a team, home first, to 255); team totals at team
struct `+$2236` (`$FFE904`, `$FFEC68`). Match Viewer found `$FFE000`-`$FFFEBF` unwritten in recorded games apart from
NOSE4Web's own blocks; giveaways ends at `$FFE88F` and its totals at `$FFE903` / `$FFEC67`; the fight momentum hack
uses `$FFF750`-`$FFF753`.

**The ROM bot** (`romBot`, NHL 94 Genesis; `src/core/rombot.ts`; added 2026-12-24; NOSE4Web's builds MV-confirmed in the
game the same day: 74 whole games, every decision as expected, no freezes, late game loops from about 8% to 14-19%; Easy
lost to the game's computer by 0.9 goals a game and Expert won by 4.9 on CDL 12, ROM Bot 3): Match Viewer's patch. The
current one is ROM Bot 4.2 with the Difficulty line's code (2026-12-31, version byte `$87`), in two pieces, each at any even
address: the code, 10,348 bytes (CRC32 `3ABF8DE4`), unchanged but for the level byte, the long at +`$F56`, the goals' address
less the long's own, and the byte at +`$1A8` (the line's place, below); and the goals of ROM Bot 4. The same bot without that
code (2026-12-29, `$86`): 9,926 bytes (`E362D022`), its long at +`$DB0`. ROM Bot 4 (2026-12-27, `$85`; `src/core/rombot4data.ts`, 4.2 as a list of changes to it in `rombot.ts`):
9,144 bytes (`5B1B1A11`), its long at +`$D08`; and 60 goals by people that it follows with the puck, frame by frame, 28,230 bytes (`752B0652`), which may
not lie where the save memory is switched in over the ROM (`$200000` on). In 99 matched games ROM Bot 4 scored 5.90 a game against
the game's computer, and 3.3 scored 4.32. Its average margins there (Match Viewer, full games with the fixes and the speed-up in;
± standard error): Expert +4.92 ± 0.27 (99 games), Hard +3.45 ± 0.35, Medium +2.24 ± 0.40, Easy +0.73 ± 0.35 (33 each); not
measured this way for 3.3 or the SNES bot. ROM Bot 4.2's, 16 games a level: Expert +5.2 ± 0.7, Hard +3.3 ± 0.6, Medium +3.2 ± 0.5,
Easy +0.8 ± 0.6. NOSE4Web's 4.2 builds are MV-confirmed in the game 2026-12-29 (8D58B755, CDL 12 5359B9C5, with fighting, late
checks and the one-skate penalties 0CE615BB): 260,141 decisions as expected, no freezes, late game loops 6.5% to 8.6% with the
speed-up in. Never pair the pieces with those of `$84` (never on the site), which kept its goals another way.
NOSE4Web puts the goals right behind the code, and finds them anywhere. Four versions were on the site before those, one block
each, version byte `$83`: 8,120 bytes (`4435E83A`), which in a shootout took a
parked record for the goalie and almost never scored; 8,126 bytes (`5571AFD8`), whose levels below Expert still seldom did; 8,200
bytes (`49E27652`), which made up for those levels' slower reactions on penalty shots and shootout attempts (goals on CDL 12
against a goalie nobody controlled: Hard 21 of 31, Medium 15 of 37, Easy 13 of 41); and 8,260 bytes (`630A1059`, 3.3), which
always dekes there, with a second deke, and mixes two timings against a person in goal. ROMs with an earlier one read as
having the bot (`romBotOutdated`, `romBotVersions`), and any Apply puts the current one in, or keeps the earlier one where the
current one or what goes in after it has no room (`hackRom`). Room: with the speed-up it needs about 43.4 KB (42.6 for ROM Bot 4). The
recommended fixes and fighting leave that much in all 15 league and original ROMs checked; with nearly every option on, no 2 MB
ROM has it (the box-score QR code alone takes 26.6 KB). Late in a 2 MB ROM the bot can lie over `$1F9A00`, where the fighting patch's save
memory code goes, so `detectHacks` looks for the rest with the bot out. `ROMBOT94` at +0; version
at +8 (the top bit set: the patch; clear: Match Viewer's own ROM, read as unknown and left alone, `romBotOwnRom`); switch
at +9 (1); level at +10 (0 Expert, 2 Easy, 3 Medium, 4 Hard, else as Expert). `$17FE0` `4CDF 030F 4E75` -> `jmp +$C`;
`$799E` `jsr $11FF2` -> `jsr +$CA` (`+$BA` in `$86`, `+$C0` before); `$AD32` `6100 6624 7802` -> `jsr +$AC` (`+$9C`, `+$A2`); `$F5AA`, `$F702`, `$F73A` `B078 C32A` -> `B078
EA02`; `$FBBB0` `4A78 C32A` -> `4A78 EA02`. The block calls `$11358`, `$1135C` (ReadJoy2) and `$11FF2` (PenaltyManager) by
address. It goes in last, so the others' code lies where it did without it. EVO is refused (no Hacks page). The credit
(`ROM_BOT_CREDIT`) is a condition: README, Help, the Hacks page when on, and the hack sheet. Tests: `tests/rombot.test.ts`
(the six CRC32s of Match Viewer's recipe). Taking the bot out by hand with the speed-up in: the speed-up's copy of
updateplayers (+`$924`) calls the bot too, so take the speed-up out first and put it back last.

**The ROM bot's Difficulty line** (`romBotLine`, 2026-12-31, from `$87` on): the last line of Game Setup, Expert, Original (no
bot), Easy, Medium, Hard. The level byte's top bit is set where it is in, and its other bits are then what the line shows at
power on (1: Original, `romBot: 'original'`, only with the line). Ten places of the menu: `$F7520` `6100 01B2 6100 037C` ->
`jsr +$1AA`, nop; `$F75A2` `6100 0130 6100 02FA` -> `jsr +$1C2`, nop; `$F7942` `4A47 6600 0060` -> `jmp +$23A`; `$F7B8E` `31FC 0011
B028` -> `jsr +$292`; `$F80BC` `jsr $11A48` -> `jsr +$2B0`; and five counts, `$F7758`, `$F7762`, `$F777A`, `$F7B44`, `$F7C08`: `3 3 12 10
3` -> `4 4 14 12 4` in the original menu (+`$1A8` is `$12`), `4 4 14 14 4` -> `5 5 16 14 5` below the fighting patch's line (`$14`).
It goes in only where all ten are as one of the two lists has them. The fighting patch is known by some of the same places, so
`fightState`, `fightToolBuild` and `fightBlocked` look at a copy with the line out (`withoutRomBotLine`), and `hackRom` takes the
line out before anything else but the speed-up and puts it back right after the bot. An earlier bot has no line's code: with the
line wanted it is always replaced, or the change refused for room. MV-confirmed in the game 2026-12-31 (8CEC744D original menu,
D895170B with Fighting, late checks and Practice): a whole game at each of the five levels on both, the choice kept after a game and
a console reset, fights and late-check fights. In Practice the bot shoots against One - Visitor; for One - Home it plays goalie only, and only with
Goalies on Manual Control.

**ROMs that are not saved** (`src/core/movedcode.ts`, 2026-12-31): NHL 94 Genesis ROMs built from the disassembly with code
added in the middle, such as Match Viewer's own ROM Bot ROMs up to 4.2 (`EBC97D84`), have the game's code from about `$F7538` to
`$FFFFF` 4 to 50 bytes later (up to 100 in other builds); the rest, rosters and pictures included, lies where the original has
it. A save with nothing changed damaged them (`$F7C96`-`$F7C99`, the New York name's redirect; in 4.2 also `$17C927`-`$17C929`, a
call the speed-up's refresh took for its own). `codeMoved` finds 18 bytes of UserNameEntry (`$FBBC0`) not in their place but
within 1,024 bytes of it; no league ROM checked reads so. Such a ROM opens, a notice says why, the download buttons are off and
`buildRom` throws `MovedCodeError`. The bot's marker is not the test: a bot ROM that moves nothing can be saved.

**Match Viewer's own ROM Bot 4.2 that can be edited** (2026-12-31, 1.5 MB, `E216C975`, version byte 5; `0E0A8B1F` before it had a
menu cursor fault in Shootout and Practice): nothing of the original moved, every change the length of what it replaces. A save
with nothing changed gives the same file. MV-confirmed in the game the same day on two edited copies (CDL 12's teams in it,
ED1EC547; hacks changed, 87CE4823). `$100000`-`$100381` the Difficulty line and added title credits, `$1022D0`-`$10C8D3` NOSE4Web's fixes, `$110000`-`$11950B` the bot (level at `$11000A`: 0
Expert, 1 Original, 2 Easy, 3 Medium, 4 Hard; in play the word at `$FFEAE6`), `$17C000`-`$17D477` the speed-up. Game Setup places:
`$F750E`, `$F7520`, `$F75A2`, `$F7756`, `$F777A`, `$F7942`, `$F7B44`, `$F7B8E`, `$F7C08`, `$F80BE`; fighting's menu line changes
several of them, so `fightBlocked` refuses it (`romBotOwnRom`). The bot reads as `unknown` and stays; the other options go in,
after the bot's end, and the speed-up after them. The title credits' `movea.l` at `$FF290` is `jmp $100222`, whose code ends with
the game's own `movea.l #CreditsPages,a1` (the pointer at `$10025A`) and `jmp $FF296`: `pagesPointerAt` (`credits.ts`) finds it for
the credits' editor and the roster space expansion, which both wrote over the jmp before. A 1.5 MB ROM grows to 2 MB when it needs
to (`claimSpace`). It lacks the save memory switching a ROM past 2 MB needs; nothing but fighting makes one.

**The speed-up** (`speedUp`, NHL 94 Genesis; `src/core/speedup.ts`; added 2026-12-25, among the recommended fixes (the user's
choice, the same day), tested in
the game by Match Viewer that day on three off/on pairs: the same play in 337 of 349 windows of 200 frames, the other 12
parting only where a loop ran past a screen refresh; late game loops with the ROM bot 15.9% to 6.8%, 13.4% to 6.6%, and 17.7%
to 7.6% with six of the eight pieces): Abdul Ahmad's faster copies of eight routines, as Match Viewer's patch version 1: 5,240 bytes at any even
address, no RAM. `SPEEDH94` at +0, version at +8, a bit for each piece in at +9. Each routine starts with `jmp` (then nops)
to its copy: updateplayers `$A9D6` (+$4DE), checkcoll `$138AC` (+$314), checkplcoll `$139A6` (+$26A), checkcx `$13A1A`
(+$202), addframe2 `$167AA` (+$1404), showcrowd `$161D0` (+$AEC), updatereplay `$A8CA` (+$DE), playeracc `$10BC2` (+$1256).
A piece goes in only where the ROM's routine is the original (by CRC32) but for values and calls carried into the copy: the
puck's friction `$AC1D`, the hold timers `$AD04` / `$AD0A`, the tables' addresses at `$AEFC`, `$106F6` and `$167D0`, the energy a
shift takes `$10D42`, and a `jsr` at `$AC1E`, `$AF76`, `$AD32` (the ROM bot's), `$AA3A` or `$AAA0`. So any new option that changes
one of these routines some other way keeps that piece out. The order matters: `hackRom` takes it out first and puts it in last,
`detectHacks` looks for the other hacks with it out, and `buildRom` puts it in afresh (`refreshSpeedUp`), as an edit made since
(a hidden fan, say) may have changed what it copied. Code that finds something by the start of one of these routines must look in
`withoutSpeedUp(rom)`, as the crowd fans (showcrowd) and head bleeding (addframe2) do.
The credit (`SPEED_UP_CREDIT`) is a condition, as the bot's. Tests: `tests/speedup.test.ts`.

Reserved on NHL 94 Genesis (agreed 2026-12-24, 15 bytes more for ROM Bot 3): `$FFEA00`-`$FFEAF4` is for Match Viewer's ROM Bot (a stronger computer
opponent). Keep new options off it, and off its hooks: the end of FigureJoy, periodicevents'
PenaltyManager call (`$799E`), updateplayers' ReadJoy2 call and the instruction after it (`$AD32`-`$AD37`), and the
cont2team tests in ChkGoalies (`$F702`), SetFaceoffComputerLine (`$F5AA`), ReturnGoalies (`$F73A`) and UserNameEntry
(from `$FBBB0`).

**The SNES ROM bot** (`romBot` on the SNES, an amount: 0 off, 1 Easy, 2 Medium, 3 Hard, 4 Expert; SA-1 builds only;
`src/core/snesrombot.ts`, data in `snesrombotdata32.ts`, and 3.1's in `snesrombotdata.ts`; added 2026-12-25; Match Viewer played NOSE4Web's World Cup and 2026-12 builds
that day, all four levels, with and without the season shootout, 3-on-3 overtime and the timing fixes: about 175,000 decisions with
3.1, none wrong, and with two people playing it stays out):
Match Viewer's SNES ROM Bot 4 (2026-12-27): it usually passes before a check lands, tries more one-timers, and no longer takes soft shots
from far out to the side. Four pieces (main 17,527 bytes, CRC32 `C9D12D9B`, version byte 4, goals1 17,877, goals2 17,761, goals3 17,471), each
inside one bank, at any bank and address; 347 addresses in them change with their places. Only main differs from 3.2's and 3.3's, and is
made from 3.2's by the edits in `snesrombot4data.ts`. Earlier ones: 3.3 (2026-12-27) is 3.2 but for three bytes of main (`D3277817`), its
version (+8) and, at +`$1812` and +`$184A` (22 to 34), how clear the way to a teammate has to be for its goalie to pass (the other team got
the puck next 16 times in 100, not 22); 3.2 (2026-12-26, main 16,783 bytes): against a goalie a person has played, it skips its usual deke
on about half its free runs and follows a recorded goal where one fits. A ROM with 3.3, 3.2 or 3.1 (main 16,726 bytes, version
byte 1; the site's first) reads as having the bot, with `romBot` among `vaultVersions`, and any Apply puts the current one in at
the same level (3 passed the puck away at the start of its shootout attempts below Expert, and was never on the site). main: `ROMBOT94` at +0, version +8,
switch +9 (1 on), level +10 (0 Expert, 2 Easy, 3 Medium, 4 Hard). Memory `$40:C000`-`$40:C1EF`. Eight places call main (its
offset): StartGame `$9F:83DB` (+12), FigureJoy `$9D:995B` (+164), DoGameFrame `$9F:863B` (+287, the SA-1 job's address in two
halves), puckfaceoff three times (+189, +194, +221; the third keeps the game's own jump), ChkGoalies (+267), ReturnGoalies
(+277). With Match Viewer's places for the pieces, NOSE4Web's bytes are the same as their six ROMs'. `applySnesHacks` takes the
bot out first and puts it in last, and `detectSnesHacks` looks for the others with it out; it goes back where it was if that
room is still free, else in the smallest free room each piece fits (`smallestRoom`). It goes with every other option the six
builds take, whichever goes in first. Match Viewer's own ROM Bot ROMs have another version: `unknown`, left as they are. The
credit (`SNES_ROM_BOT_CREDIT`) is a condition: README, Help, the SNES Hacks page when on, and the hack sheet. Tests:
`tests/snesrombot.test.ts`.

Reserved on the SNES SA-1 builds (agreed with Match Viewer 2026-12-24; SA-1 builds only): BW-RAM `$40:C000`-`$40:C1FF`
for an SNES ROM Bot. The game runs on the SA-1, which cannot reach `$7E`. MV found `$40:BFFE`-`$40:E67B` never written;
no option of NOSE4Web's uses it, and no code in banks `$80`, `$81` and `$9B`-`$9F` names it by a long address. Keep new
options off it, and off the places a bot that presses pad 2's buttons is likely to need (checked with nearly every
option in, one at a time and together, on `nhl94snes_SA1_2026-12` / `SA1_60fps_league` / World Cup `_20261205`):

| Place | SA1_2026-12 | 60fps league | World Cup |
|---|---|---|---|
| GetNewPresses, pad 2's part (PadRaw2 `$6778`) | `$9B:8481` | same | same |
| updateplayers, the pad to d0-d3 before doinput | `$9F:89C8` | `$9F:89B2` | `$9F:89B2` |
| periodicevents' first four calls | `$9F:8660` | same | same |
| StartGame, counting each team's pads (teampads `$79D0`, cont2team `$7C86`) | `$9F:83DB` | same | same |
| ChkGoalies, `lda teampads,y` | `$9E:D18A` | `$9E:D165` | `$9E:D163` |
| ReturnGoalies, `lda teampads,y` | `$9E:D1CB` | `$9E:D1A6` | `$9E:D1A4` |
| puckfaceoff, `cmp cont1team` and on (CompLine only for a team without a pad) | `$9F:B51F` | `$9F:B509` | `$9F:B4F5` |

Only `manualPullGoalie` comes near: 5 bytes of ChkGoalies, ending 28 bytes before its teampads test, and the 3 bytes at
`$9B:84D8` (`sta $6AA2`), just after GetNewPresses' pad 2 part. With nearly every option in, these ROMs and `nhl94_2026`
keep at least 436 KB of `$FF` in runs of 4 KB or more. The World Cup ROM has no wholly empty bank (its longest run is then
31,381 bytes, `$AB:8000`), nor has `nhl94_2026_classic` (about 21,500 bytes at most in a bank); the others do.

DoGameFrame on these builds does not `jsl updateplayers`: at `$9F:8637` (the same in all four) it gives the SA-1 its
address: `php / rep #$20 / pha / lda #$86A0 / sta $003702 / lda #$9F86 / sta $003703 / pla / jsl` (the routine that starts
the SA-1, whose place differs by build) `/ plp`. MV may run the bot there, just before updateplayers in the same SA-1 job;
the address in the two `lda #` could be the bot's, ending with `jml $9F86A0`. No option changes those 24 bytes.

### Applying and removing

`place` the block, `writeHook` both `BLK_HOOKS`; after giveaways (steps order) so the Game Stats places go to
blocked shots only if they are still the game's. The pages go in at the time on ice step (`putPages`). Out: hooks'
original bytes back, block erased, and if it had the row, the two table places and the limits back.

### Detecting

`blkIn`: the block byte for byte (with the ROM's tables), both hooks, the two table places either both pointing at
it (with the limits hacked: "rows") or neither. Off when both places are the game's and giveaways' state is known (an
EVO build, whose own code is at giveaways' places, reads unknown). Giveaways' own detection accepts its table places
being blocked shots' row.

### Interactions

Giveaways (Game Stats row, shared pages), time on ice (shared pages), bodychecks (page 4 may be Checks For).

### Gotchas

- puckbody's `.hit` for a low puck needs `d0 & $F` = 0 (d0 the distance squared): many low touches never reach
  `.hit` and so are no block. Kept as the game has it; to check in play.
- A high fast puck at a skater makes him fall (FallDown): counted as a block.

### SNES (`sneshacks.ts`: `blockedShotsPlaces`, `blockedShotsShownPlaces`, `blkPagePlaces`; added 2026-11-20)

Three options, as giveaways are split: `blockedShots` (the counts), `blockedShotsShown` (Game Stats row) and
`blockedShotPages` (Player Stats page), the last two needing the first. Every place found by code, in every build.
- Counting: puckbody's first `lda puckz / cmp #8` (`ad....c90800100aa5..290f00f0034c....22`; checkpuckcoll_ccx
  calls puckbody for skaters only) becomes `jsl` + 2 nop. The code repeats puckbody's hit test (puckz >= 8, or d0 & $F
  = 0, as `.t2` is reached), then counts where sf2shot (sflags `$15D8` & `$1000`, doshot's `tsb`; a2touchpuck,
  wallcoll and ChkShotStat clear it) is set, gmode `$15D4` & `$0010` (highlight) and shootoutmode `$1D81` are 0, the
  skater's position is not 0, and shotplayer (`$0D29`, doshot's `stx`; checked against doshot's code) is an object
  below `$18` on the other side of `$0C`. Last it does `lda puckz / cmp #8 / rtl` again for puckbody's `bpl`.
- Clear: StartGame_go's second `jsl LoadTeamLines` (`a9020085..22......6885..af`), skipped when shootoutmode is set
  (PlayShootout runs StartGame_go; the season shootout keeps the counts).
- RAM: a byte a roster place (pnum; visitors `+$1A`), to 255, then team totals words at `+$34` / `+$36`: `$7E:FE40`
  (between the season shootout's fightinj copy `$FE00-$FE33` and NOSE4Web's / McMarkis's fightinj `$FE80`), SA-1
  `$40:5600`. Not yet confirmed unwritten by Match Viewer.
- Game Stats: the giveaways row's code made general (`statRowPlaces`, which gives giveaways' block byte for byte):
  the same places, the row `Blocked Shots` with source `$0010, totals, $FFFF`. So `EXCLUDES` holds it with
  `giveawaysShown`; `detect` reads the other one off, not unknown. A single-number row (kind `$x0`) is read at
  DisplayStats `.t1xx` (`lda [a0] / clc / adc a2 / tay / lda $0000,y / sta d0 / jsl PushNumber / jmp .7`), not at `.5`
  as the a/b rows are, so that `tay / lda $0000,y` is also a jsl to the row's read code (a2 = 0 home, 2 visitors).
  The first version (87d2c57) missed it, so the row showed whatever low RAM held (65535, or 0 on SA-1; MV
  2026-11-20): recognised as an earlier version (`earlier` places, `VAULT_VERSION_NOTE`), put in again on request.
- Player Stats: a page chained on what the four places call (the game's code, the time on ice page's, the giveaway
  pages' or McMarkis's), the block starting with a note (`N4WB`, then the places' bytes inverted, so that the code in
  it is not found by the other pages' patterns). Original layout: column 6, or 8 after the giveaway pages; with the
  time on ice page after it, that page is called with statcolumn / d0 / A one less (`dec` / `jsl` / `inc`), so the
  order is GV, TK, BLK, TOI. McMarkis's builds: after the last page (his, or the giveaway pages'). The plain compare
  is emulated (`cmp #5` sets carry, else no swap); McMarkis's returns Z clear to swap. The title before it gets "]"
  (Penalties', Takeaways', or McMarkis's last shortened by `MC_LAST_TITLES`). `detect` and `applySnesHacks` read and
  change the giveaway and time on ice pages with the page taken out (`withoutBlkPages`, `BLK_CHAINED`), putting it
  back after.

### Files and tests

`src/core/hacks.ts`, `HacksPage.tsx`, `HelpPage.tsx`, `hacksheet.ts`, `hackgroups.ts`; `tests/blockedshots.test.ts`.
SNES: `src/core/sneshacks.ts`, `SnesHacksPage.tsx`; `tests/snesblocks.test.ts`.

### Status

Tested in the game by Match Viewer on all three games (2026-11-20).

### Posts (NHL 94 Genesis, `posts`; added 2026-12-14 at the commissioner's request, as McMarkis's SNES builds count them; MV-confirmed in the game 2026-12-14: D295E7CE, DB4A394D, 66570A12; placed test 76 deflections (64 posts, 12 crossbar) each counted once, right team 336 of 336, non-skater lastplayer 0 of 140, none with the clock stopped, a highlight or a shootout; 24 computer games; counts cleared each game; Game Stats 16-18 rows (12-14 penalties off) scrolled down and up pixel-consistent, arrows right; QR section $13 = RAM)

Attribution (MV): lastplayer is also set by dopass, puckstick and puckgoalie, so a pass off the post, or a puck knocked
off a stick onto a post, counts for that player's team (one of the two frame hits in 24 computer games). Kept, as the
SNES count works the same way; a shots-only count (shotplayer with sf2shot) would miss shots deflected on the way.

Each team's shots off the post or the crossbar, a Posts row in Game Stats after Shots, the counts in RAM for
save-state readers and in the box-score QR code (tag `$13`, a word a team, home first, right after the periods).
Source `docs/asm/posts68k.asm` (`POSTS_CODE`, then two tables each ended by a 0 word: with penalties, without).

- Count: checkgoal's `.deflectsf` (`$14724`, `6100 E80A 3F3C 0025`: `bsr.w ChkShotStat / move.w #$25,-(sp)`, the
  post sound; also reached for the crossbar, `Zpos` = `$D`) becomes `jsr` +0 + nop. The code calls ChkShotStat
  (`$12F30`; the game already counts a post as a shot on goal, and still does), then, with the clock running (gmode
  `$FFC2EA` bit 0 clear), not in a highlight (bit 4) or a shootout (gmode2 `$FFC2FA` bit 0), adds 1 for the team of
  lastplayer (`$FFBEDA`, an object number 0-11: the last player to shoot (doshot), pass (dopass), or lose the puck
  to a steal or a check; not changed by a deflection off a body, a stick or the goalie, so a deflected shot counts
  for the shooter's team; pflags `$62` bit 6 = visitors). Last, the pushed word goes under the return address
  (`subq.l #2,sp / move.l 2(sp),(sp) / move.w #$25,4(sp) / rts`).
- RAM: a word a team at team struct `+$2238`: home `$FFE906`, visitors `$FFEC6A` (`POSTS_RAM`), past blocked shots'
  totals. Cleared at StartGame: `$7746` (`42B8 DEA4 42B8 DEAC`, the first two clr.l of StartGame) becomes `jsr` +4
  + nop, which does those two clears and the counts. (`$778C`-`$77D8` are all other hacks' places.)
- Game Stats' rows are on plane B (map 2, priority), 64 x 32 cells: 16 rows of 2 cells at most, the window plane
  (map 3, full screen) covers all but screen lines 72-215 (the stats box, drawn without priority). With the scroll
  `s` (VertLineScrolling `$FFD5AE`; VSRAM = `s - $50`), row `r` shows at screen line `16r - s + 80`. The posts code
  takes DisplayStats' two table places (`$FDE5E` +8, `$FDE6C` +`$C`: both pick the table by OptPen `$FFD056`, so the
  second, reached only with OptPen 0, does what the first did): d6 = min(rows, 16) - 1, a1 = its table, and the
  scroll limit matchupvis `$FFD59E` = (rows - 8) * 16 (retail: `$70` for 15 rows, `$30` for 11). The game's empty
  StatScrollRow (`$FDD92`, called as a scroll up starts, VertLineScrolling already moved 2) and StatScrollRowEnd
  (`$FDD9C`, a scroll down) each have their first 6 bytes (`3638 D5AE E84B`) made `jsr` +`$10` / +`$14`: with more
  than 16 rows, the row about to show (row t - 1 up, t + 9 down, t the top row before the move) is drawn in its
  place, printy = (row mod 16) * 2: printz `CC_Font2Pri,0,0` as DisplayStats, 40 spaces over the line, then
  DisplayStats' own `.row` (`$FDE74`) with d6 = 0, which prints the row and returns through its dbf / rts. All
  registers kept; d3 = the scroll / 16 as the game's left it. Visible rows at top row t: t to t + 8; drawing t + 9
  overwrites row t - 7, drawing t - 1 row t + 15, neither shown.
- Tables: the ROM's two (as giveaways reads them at `$FDFAA`, 15 rows, and `$FE098`, 11), with `0008` "Posts "
  `2238 FFFF` after the first row of offsets `0000 FFFF` (Shots), then giveaways' and blocked shots' rows when those
  are on, both together (16 + 1 rows past the game's limit). Giveaways' and blocked shots' detection accept their
  table places held by the posts code (`postsOwns`); with giveaways off, the posts code puts the scroll limit
  immediates (`$FDCBC`, `$FDCCA`) back, as it sets the limit itself and blocked shots reads them back when its row is
  not shown.
- Steps: after giveaways and blocked shots (removed after them, so their removal finds their places), before the
  box-score QR code (which carries the posts when this is on).
- Tests: `tests/posts.test.ts` runs the code in `tests/m68k.ts`: counts and the stack, the whistle / highlight /
  shootout / no-player cases, the StartGame clears, the tables (18 rows with penalties and all three rows, 14
  without), and which row is drawn where for each scroll.
- For Match Viewer to check in the game: posts counted for the right team (shots, deflections, the crossbar), none
  after the whistle; Game Stats with 16, 17 and 18 rows (posts with giveaways, blocked shots, both): every row right
  scrolling down and back up, nothing over the header or under the box, the arrows; penalties off (14 rows); the
  counts cleared each game; the QR code's posts.

### Faceoffs on the painted dots and Long names fit (NHL 94 Genesis, `paintedDots`, `longNames`; added 2026-12-15; MV-confirmed in the game 2026-12-15 on F72F5928, 7BDE7C8B, 29260AD8, 99CF4214: the paint measured at x ±72, y ±72 and ±208, the puck centred on each new spot; 8,372 stoppage trials per ROM follow the game's rule with the new numbers, the faceoff/hybrid build always on a dot; faceoffs decided as before in 4 games a build; penalty lines and goal-box names as designed, inside the frame, nothing left behind; names that fit pixel for pixel as the originals; no lag added. A save state from a ROM with another roster layout cannot be loaded into a renamed build: an address error at $12D18, from the state)

Both flaws were found by Abdul Ahmad's NHL94Genesis project (its `fospots` and `penname` mods; the repository has no
licence, so NOSE4Web's code is its own, written from the disassembly).

- `paintedDots`: a rink picture pixel (x, y) is game (x - 192, 368 - y), and the paint has its end-zone dots at
  x ±72, y ±208 and its neutral-zone dots at y ±72; the code uses 70, 206 and 65. The numbers change in place:
  Stop4Pen's `.xspot`/`.yspot` words in the `$12504` block (`PAINTED_SPOTS` $1250A, $12512, $12516, $1251E,
  $1252A, $1252E, $12542, $12546; the 40-pixel `.ygive` compares $A6/$FF5A stay) and limitfo's `-.nuy`, `.nuy`,
  `.nux` ($125BE, $125D0, $125D6; the option is recognised by the 26 bytes from $125BE). Faceoffs on the dots
  hooks over the `$12504` block, so it has a painted form of its code (`paintedCode(FACEOFF_CODE)`: 206 → 208,
  moveq 70/65 → 72), and so has Hybrid icing (its line across the dots, `363C 00CE` → `00D0`). Step order:
  `faceoffFix`, then `paintedDots`, which writes the block only when it is still the original. Not offered on
  the EVO builds (their limitfo differs).
- `longNames` (`docs/asm/longnames68k.asm`, 154 bytes, three entries): UpdatePA's `bsr.w GetPlayerName / move.w
  (a1),d0` at $12628 (6 bytes, a jsr) shortens a penalty-line "NN First Last" over 22 characters (length word over
  24) with the game's own FormatPlayerNumInitial $18AE8 ("NN F. Last"), then FormatPlayerName $18B26 ("NN Last"),
  then a length word of 24. ShowGoalBox's three `bsr.w FormatPlayerName / bsr.w print` ($18980 the scorer, $189D2
  and $189F8 the assists; jsr + nop) cut "NN Last" to 13 columns (17 for a goalie scorer, slot under
  scorergoalies $FFBF48, who gets no count) with a full stop, then `jmp print` ($11BA4). `print` counts by the
  length word, and 0 pad bytes print nothing. GetPlayerNumInitial's skip-to-space loop needs a space in the name;
  the game's own injury box has the same need, so no league name lacks one.
- Tests: `tests/longnames.test.ts` (the ROM's own name routines on the test CPU with made-up rosters; both in and out
  on league ROMs), `tests/faceoff.test.ts` (the painted faceoff code).

### Shot map (NHL 94 Genesis, `shotMap`; added 2026-12-15 at the commissioner's request; MV-confirmed in the game 2026-12-15 (second trial A5787204, 422F813D, F85BEC75, 4DEDA5D5; with posts A3EF5C34): screen, views, leaving, shots on goal and goals matching Game Stats in 12 + 6 games, empty map after a new game or reset, QR code with it; with posts both counted and cleared, 11 scripted post shots shown as saves and counted by Game Stats)

Every shot noted where it was taken, and a "Shot Map" item at the end of the menus between periods and after the
game (Intermission's `.sslist` slots 1-4 and 6-9, regular season and playoffs; not the game's start) and, since
2026-12-19, of the pause menu (below) that draws them on a rink: goals (red discs), saves (black squares), missed (purple crosses), blocked (orange rings), with a key, a
row of counts for each team (goals, saves, missed, blocked, shots on goal = saves + goals) and the team initials.
The visitors shoot to the left, the home team to the right, whichever way they shot in the period. Left / Right steps
through All periods, 1st, 2nd, 3rd and Overtime (a period once played or once a shot was noted in it, overtime once a
shot was), wrapping; A, B, C or Start
goes back. Source `docs/asm/shotmap68k.asm` (bytes `src/core/shotmap68k.ts`); `src/core/shotmap.ts` makes the rink
picture (320×224, tiles deduplicated with mirror flips), a 5×7 font, the colours and the 48-byte Params.

- MV's first trial (2026-12-15, 19 computer games on retail and CDL 12, with and without QR): marks within 2 pixels
  of the shooter, the sides right in every period and overtime, goals matching Game Stats in all 19, views and
  wrapping right, leaving returns to the same menu item and the next period unchanged, `$FFED00-$FFEFFF` unwritten
  on every league ROM checked (other NHL 94 options stop at `$FFEC6B`), drawing 184 shots takes 16 frames. Fixed
  after it: the window, goalie touches, the StartGame clear (below).
- Hooks (`SHOTMAP_HOOKS`, all `jsr` to the code; none used by another option):
  - doshot `$C346` `0C6B 092E 0058` (`cmpi.w #$092E,$58(a3)`, right after `bset #sf2shot`; giveaways owns the
    bset at `$C340`): a new shot, kind missed, where the shooter (a3) is; it is the "pending" shot.
  - ChkShotStat `$12F44` `08B8 0004 C2EE` (`bclr #4,sflags2`, followed by `bne.w .Cwdupdate`, so the code ends with
    the same bclr to leave Z as it was): with sf2shot set, the pending shot becomes a goal (sflags4 `$FFC2F4` bit 0)
    or a save, if its shooter is shotplayer (`$FFBED8`); else a new one at shotplayer's object.
  - `.foundplayer` `$12FB4` `302A 0052 6000 0016` (`move.w SCnum(a2),d0 / bra.w .addShot`) becomes `jsr` + `6014`
    (`bra.s .addShot`): a goal credited to its scorer without a shot (a tip), noted where the scorer is.
  - a2touchpuck `.same` `$101A4` `08B8 0004 C2EE`: a skater of the other team touching a pending shot makes it
    blocked (body or stick); their goalie or a teammate (a tip) leaves it missed. Then the same bclr. The goalie
    case was a save in the first trial; MV found (2026-12-15) that the original bclr here means ChkShotStat never
    counts a shot the goalie touches with sf2shot still set (25 in 19 games, 16-23 frames after the shot), so those
    saves put the map's shots on goal 1-2 above Game Stats'.
  - StartGame `$774E` `42B8 DEA8 42B8 DEB0` (clr.l homedirpresses / awaydirpresses; posts has the two clr.l at
    `$7746`) becomes `jsr` + nop: the code does them and zeroes the count, so a new game (or one after a reset)
    starts with an empty map. Without it (first trial) the last game's map showed until the new game's first shot.
- Not noted with the clock stopped (gmode `$FFC2EA` bit 0), in a highlight (bit 4) or a shootout (gmode2 `$FFC2FA`
  bit 0). A post shot goes through ChkShotStat (the game counts it as a shot on goal), so it shows as a save.
- RAM `$FFED00-$FFEFFF` (`SHOTMAP_LOG`): count, pending (-1 none), pending shooter's SCnum, gsp and clock at the last
  note, view, mark `'SM'` at +12; from +16 four bytes a shot: x (screen pixels, word), y (byte), info (bits 0-1 kind:
  0 missed, 1 save, 2 blocked, 3 goal; bit 2 visitors; bits 3-4 period, gsp 0-3). 184 shots at most. A new game is
  seen when the mark is wrong, gsp drops, or gsp is 0 with more time on the clock than the last note. The screen
  uses `$FFE240-$E7FB` while it shows (cells `$E240`, counts `$E7E4`, text buffer `$E7F4`) and `$FFF900-$F97F` (the
  saved palfadenew). Until the review of 2026-12-15 it used `$FFE000-$E7FF`, where smozROM's plus-minus log (14 bytes
  a goal from `$FFDEF6`; the scoring summary stops at 60 goals, so the log ends by `$FFE23E`) reaches from a game's
  20th goal: opening the map then wiped those entries. The QR code moved likewise (NHL 94 only, `$FFE240-$E743`);
  ROMs with the old RAM (`SHOTMAP68K_V1`, a QR buffer of `$FFE000`) are recognised and offered the current version.
- Blocks (the review of 2026-12-15, the user's decision): only a body stop, as Blocked Shots counts them: `Touch`
  marks a pending shot blocked only when a2touchpuck's caller (24(sp) past its own return and five saved registers)
  is puckbody's `.hit` (`bsr.w a2touchpuck` at `$153E8`, returning to `$153EC`; the same in every NHL 94 ROM).
  a2touchpuck pushes nothing before its `bclr`; the hooks before it there (giveaways' at `$1013E`, the regain-assist
  fix's, which swaps its return address for `$101A4`) leave the stack balanced. A stick or catch by an opposing
  skater leaves the shot missed.
- Stick shots (`stickShots`): its code clears sf2shot itself and goes to ChkShotStat's `.addShot`, past the bclr the
  map hooks, so its saves stayed missed on the map. With both on, the stick code's `bclr` (its `+22`) is a `jsr` to
  the map's `Count` (which does the same test and clear and leaves Z the same); the shot map writes it and takes it
  out (`stickIn`, `STICK_BCLR`). A ROM with both but the `bclr` is offered the current version.
- Position: object x / y (`+0`, `+$14`), negated unless pfgoal (`$62` bit 7: shooting at the top goal), halved,
  negated again for the visitors (bit 6); screen x = 160 + y/2, y = 108 + x/2.
- The screen: SetupScreen (`$9BD8`, d0 `$D`, d1 `$16`), the tiles from tile `$A0`, plane B the rink, the window the
  marks (a tile per 8×8 cell, read-modify-write in VRAM, up to tile `$257`) and the words; plane A not touched (see Pause menu below). The menu
  leaves VDP register 18 at `$1C`, the window over all 28 rows, which hides plane A (MV, 2026-12-15: the first
  trial drew on plane A and showed an empty rink), so drawing on the window needs no register change; palette lines 0-1 (also
  written to palfadenew `$FFBD28`, put back on leaving); the stats screens' pad read `$A41E`, frame wait `$80BA`;
  ExitStatsScreen `$9CD8` to leave.
- Pause menu (added 2026-12-19 at the commissioner's request; MV-confirmed in the game 2026-12-19, 274391A6 and
  D53662E7: 89 pauses in play and 20 in penalty shots, plane A as after Game Stats each time; pads 3 and 4 not
  tested. NHL '95's map overwrites plane A too, but the game puts it all back before play resumes: 92 pauses): Shot Map is also last in the
  menu of a pause during play. Pausemode's lists: Pausemode_mlist (`movea.l #,a0` at `$7D1A`) and, once the pausing
  team's timeout is used, PauseText2 (`$7D42`, and TimeoutMenu's `move.l #,(menulist).l` at `$9D82`); all three point to
  copies. A shootout's list (PauseMenuItems, `$7D2E`) is left alone. A ROM with its own code at one of the three
  keeps its pause menu and has the map between periods only (no league ROM tried; the EVO builds have a `jsr` at
  `$7D1A`, but NOSE4Web offers them no hacks at all). The engine (HandleMenuInput,
  Pausemode_Pmenu) has no limit on items; the first list now has 17. Views now gives any period with a shot noted
  its view (as NHL '95's), so the period being played can be picked in a pause; same length, 12 bytes changed
  (`SHOTMAP68K_V2` is the code before, recognised and offered the current version). MV's first trial (2026-12-19):
  ShowMap blanked plane A with the font's blank tile (`$D2`), which is ice again in play, so after resuming the rink
  was covered by grey stripes (Game Stats leaves plane A alone). The `bsr.w Blank` (code + `$298`) is now two nops.
  Filling with tile `$7FF` instead is no good: the game keeps graphics in plane A's off-screen columns.
- Menu: a block of `NOSESMP2` (`NOSESMAP` in the first two versions, without the pause menu's lists), its length, the
  8 slots' original lists and the pause menu's two (0 if left alone), then a copy of each distinct list with
  "     Shot Map     " added. The QR code's menu item goes on top (the `shotMap` step comes before `boxScoreQr`, and
  its remove takes the QR item out first; the QR step puts it back).
- Tests: `tests/shotmap.test.ts` (the code in `tests/m68k.ts` with a VDP that reads back: positions, kinds, the
  clock / highlight / new-game / cap cases, the drawing, period stepping, palette restore; then nhl94.bin on and off,
  with the QR code in both orders, and every league ROM).
- For Match Viewer to check in the game: the marks where the shots were taken for both teams in each period; goals,
  saves, missed and blocked right; nothing after the whistle or in a highlight; counts against Game Stats' shots;
  stepping through the periods and overtime; the menu and the game after leaving the screen (palette, music); QR
  code on and off; a new game starting empty; `$FFED00-$FFEFFF` free on league ROMs.

#### Shot map in NHL '95 (`nhl95hacks.ts` `shotMap`; added 2026-12-15; MV-confirmed in the game 2026-12-15: all ten checks on NHL_95, W18, W18 QR, W18p QR (window register 18 = $1C, so the window is what shows; `$FFDC84`-`$FFDFFF` never written on unchanged ROMs; counts equal Game Stats in six games incl. overtime and a 167-entry playoff game; leaving from 22 states; 184 shots all drawn); the pause-view change (9dc2d57: last view = max(min(gsp, 3), each noted shot's period + 1), so a pause during play shows the period being played once it has a shot) rechecked on 06CF8B54 and D8618AA1)

The same code at NHL '95's places: `docs/asm/shotmap95.asm` (bytes `src/core/shotmap95.ts` `SHOTMAP95`, blob from
`shotMapBlob(at, NHL95_SHOTMAP)`). Same retail bytes in NHL_95, W18 and W18p.

- Hooks (`SHOTMAP_HOOKS95`): doshot's `cmpi.w #SPAshotb,SPA(a3)` `$84BEE` `0C6B 176E 0058` (giveaways has the bset
  at `$84BE8`); ChkShotStat's bclr `$8ABEE` `08B8 0004 BEF4`; `.foundplayer` `$8AC5E` `302A 0052 6000 0016` (jsr +
  `6014`, `.addShot` `$8AC7A`); a2touchpuck `.same` bclr `$81492` `08B8 0004 BEF4` (the regain-assist fix jumps
  there, fine); StartGame's `jsr (ReadJoy1).l` `$9BF2` `4EB9 0007 A4B0` (the code empties the notes and jumps on to
  ReadJoy1; other '95 options use `$9C34`, `$9CA0`-`$9CB6`).
- RAM: gmode `$BEF0`, gmode2 `$BF00`, sflags2 `$BEF4`, sflags4 `$BEFA` (bit 0 set by goal95's scoring, as in 94),
  gsp `$C020`, clock `$C022`, shotplayer `$BAD6`, SortCords `$FFAC62`, team structs `$FFC288` / `$FFC5EE`. The notes
  at `$FFDD00`-`$FFDFFF` (768 bytes, the log needs 752), in the room MV found unused and clear of NOSE4Web's other
  '95 RAM (section 10); the screen's scratch `$FFE000`-`$E7CF` as the QR code's (row buffer `$FFE780`).
- Screen: SetupScreen `$9C5B8` with d1 `$18`, ExitStatsScreen `$8546E`, pad `$7A6AA`, frame wait `$7C6BE`,
  palfadenew `$FFB942`, VSCRLPM `$FFAC00` (the QR code's). Drawn on the window, then the window's 28×40 cells copied
  to plane A (`Mirror`), as NHL '95's window register while the stats screens show is not known (NHL 94's covers
  the screen, MV); plane B the rink.
- Menu: no menu between periods in '95: the pause menu shows at each break and at the end, and its STATS tab lists
  StatsMenus `$7F48A` + menuitemoffset (0 regular, `$74` playoffs, `$F0` season games, `$66` shootout / Practice
  Mode; set by SetStatsMenuItems `$7E748` each time). Its `move.l #StatsMenus,(menulist).l` `$7E7A8` (the QR code's
  hook too) becomes `jsr` to `docs/asm/shotmapmenu95.asm` + 2 nops: it does the move (or calls the QR code's own
  code there, `Prev`), then looks up StatsMenus + menuitemoffset in its pairs (the three lists, and the QR code's
  three copies when it is in) and points menuitemoffset at the copy with "    SHOT MAP    " added (before QR CODE
  where that ends the list). So SHOT MAP shows at every break, after the game and in a pause; with the QR code,
  "SHOT MAP, QR CODE" after the game. Steps: `boxScoreQr` before `shotMap`; the QR code's remove takes the shot map
  out first (`qrMenu95Remove`), and `qrMenu95Base` sees through the shot map's code to the QR code's.
- Review fixes (2026-12-16): (1) blocked only by the body, as the Blocked Shots option counts: `Touch` marks a
  shot blocked only when a2touchpuck's return address (24(sp) past Touch's return and movem) is puckbody's `.hit`
  `$7BCCC` (its `jsr (a2touchpuck).l`; the same in NHL_95, W18, W18p and the league set; a2touchpuck pushes nothing
  before the bclr, and giveaways' `$8142C`, the assist fixes' `$81476`/`$82F28` and the regain fix (which swaps its
  return address to `$81492`) all leave the stack as they found it); a stick or catch by the other team leaves the
  shot missed. Retail '95 never reaches puckbody without `bodyBlockFix` (pucks pass through skaters), so the map has
  blocks only with that on, as the Blocked Shots option. (2) Stick saves: "Count stick deflections as shots"
  (`stickShots`) clears sf2shot itself (its code's bclr at offset 22) and jumps to `.addShot`, past the Count hook, so its saves stayed missed. With both in, that
  bclr becomes `jsr` to the shot map's Count (`stickLink`; Count tests and clears the flag itself and leaves Z as the
  bclr would, for the stick code's beq). The shot map's apply links (its step comes after the stick's), both removes
  unlink first, and the stick's detect recognises the linked form. (3) `nhl95BoxScoreQrOutdated` sees through the
  shot map's list code (Prev 0) to tell an earlier QR code without the QR CODE item.
- Tests: `tests/shotmap.test.ts` runs the '95 code through the same CPU tests as 94's (plus the plane A copy and
  d1 `$18`), and runs the ROMs' own SetStatsMenuItems on the test CPU for the tab's items at gsp 1-4, alone and with
  the QR code in both orders; the stick link in either order and out, and the earlier-QR case;
  `tests/nhl95alltogether.test.ts` with every option.

### Shot map (NHL '94 SNES, `shotMap`; ported from the Genesis 2026-12-15; MV-confirmed in the game 2026-12-15: first trial 11 games on five builds passed RAM, screen, leaving, counts, new game, QR and SA-1, with two problems fixed in 46e2ce2 (a goal with no note to turn now noted as a bit-5 goal at the scorer or puck; ChoosePauseMenu's clamp so the list comes back with Shot Map shown); second trial passed incl. forced tips and goals soon after a save; shootout build 2C0FB7AC: nothing noted in the shootout, the winner's extra Game Stats goal is not on the map, the shootout menu has no Shot Map)

The same notes and screen as the Genesis's, with "Shot Map" last in the pause menu's lists 0 (between periods, and in
play with no time-out left), 5 (a pause with a time-out) and 1 (game over). B, Y, A, X or Start goes back. Offered on
the 1 MB game and the builds with its code (NHL94.smc, Classic, SDL16, 2on2, pond hockey, the World Cup ROM) and
McMarkis's 2 MB LoROM and SA-1 builds; otherwise `notOffered` (any build whose RAM layout `shift()` cannot place).
Source `docs/asm/shotmap65816.asm` (asar 1.91, `-DSA1=0|1`, assembled at `$80:8000` and `$81:8123` to find the
words and banks to move; bytes `src/core/shotmap65816.ts`); `src/core/snesshotmap.ts` makes the rink (256×224),
the tiles (4 bits a pixel, mirror flips), the colours (BGR555 of the Genesis's) and fills Params; `sneshacks.ts`
(`shotMapSites`, `shotMapApply`, `shotMapRemove`) finds the sites and writes the menu.

- Hooks (each a `jsl` to the code, then `nop`s), found by the code around them: doshot's `lda #sf2shot / tsb sflags`
  (after `lda #1 / sta 1,s`; retail `$9E:E241`), ChkShotStat's first `lda #sf2shot / trb sflags` (retail `$9E:F213`;
  the code does the trb last, so the `bne` after sees its Z), a2touchpuck's `lda #sf2shot / trb sflags` (before `jsl
  a2offsides / ldy a2`), Goal's `jsl ChkShotStat` (the one followed by `jsl freezewindow / lda #$1E / sta`; the code
  sets a goal flag and calls ChkShotStat itself), ScoutingReport's `lda #1 / sta.l matchupphotos` (each game's start:
  the notes are cleared there). Blocked shots' and stick shots' own searches take the hooked forms too.
- Kinds: doshot notes a missed shot; ChkShotStat (sf2shot, clock running) makes it a save, or a goal with the flag; a2
  touching a pending shot: the body of a skater of the other team (object `$0C` up visitors, position not 0) blocked,
  a teammate, the goalie, or another skater's stick or catch leaves it missed. Body only since 2026-12-16 (the user's
  choice, as the Blocked Shots option counts a block): a2touchpuck pushes nothing before the hooked `trb`, so in
  Touch (after `phx / phy`) `8,s` is the low word of a2touchpuck's caller's return address, compared with Params+24
  (`P_BODY`): puckbody's `.t2` `jsl a2touchpuck` + 3, found by blocked shots' pattern (`lda puckz / cmp #8` or its
  jsl / nops, then `bpl / lda d0 / and #$F / beq / jmp`; the jsl at +18; one per build, its return word unique
  among the 6 jsl to a2touchpuck in all 13 test ROMs). Giveaways' `rtl`, the second-assist `rts` and the regain-assist
  `pla / jmp` inside a2touchpuck all leave the stack as it was. A goal with no shot pending (a tip): lastplayer's,
  uncounted (info bit 5), if they are of the scoring team (pfgoal of object 0 against pucky's sign); else the scoring
  team's last note within 3 seconds and in the same period (gsp = `L_GSP`, the period Add kept with it; review
  finding 2026-12-16) becomes the goal (a save stays counted); else (MV's first trial, 2026-12-15: a visitors' goal last touched
  by the home goalie, their last note 2:08 before, was missing) an uncounted goal for the scoring team where its
  credited scorer is (tmtouch1 `$179A`/`$179C`, a roster number, matched with pnum `$12A3,x` among the team's
  objects), or where the puck is (object `$1C`). Shots column = saves + goals − uncounted, as Game Stats counts.
- Pause menu window (MV's first trial): Pausemode_menu calls ChoosePauseMenu each time the in-play menu comes back
  from an item (lists 0 and 5; the game-over list does not), and its clamp `lda psfirst / clc / adc #5 / cmp
  pmenucount / bcc / dec psfirst` moves a window on the last five items one up, so Shot Map (last, the cursor on
  it) came back under the box (Other Scores comes back the same way). The option makes it `adc #4` (ROM: the
  `SM_CHOOSE` match + 31): the window moves only when it would run past the end (list 5 shortened to list 0).
- RAM: the notes at `$7E:EA00-$ECFB` (LoROM builds) or `$40:5D00-$5FFB` (SA-1 BW-RAM; MV: `$40:46F4-$60FF` never
  written): count, pending, shooter, gsp, clock, `SM` mark, goal flag; 184 shots of 4 bytes (x word, y byte, info:
  kind bits 0-1, visitors bit 2, period bits 3-4, uncounted bit 5); last note and clock, work words. The screen's
  work in `$7F:2780-$37FF` (MV: the stats pages' scratch, `$7F:2780-$74FF`).
- Screen (after StatsReport's start / SetupScreen, as the QR code's item): mode 1, BG2 the rink (map `$0400` words),
  BG1 marks and text (map 0), both characters at `$2000` words (rink tiles, font, then marks' tiles up to 512),
  palettes 0 (rink) and 1 (marks, text), TM `$03`; leaving goes through ExitStatsScreen, which redraws the game's
  screen.
- Menu: the code's block ends with a record of the three lists' original handlers, texts and counts (30 bytes), the
  copies with Shot Map added, and the item (PauseGameStats' shape: A or B opens, else PauseMenuPoll). The QR code's
  copies go on top: `applySnesHacks` takes the QR code out before the shot map changes and puts it back after. The
  code goes in the smallest free run that fits, leaving the big ones for the QR code (26 KB in one bank); a 1 MB ROM
  without room grows to 2 MB.
- Versions: the first (15 December 2026, 55077f0; any opposing skater's touch a block, no period check) is kept as
  `src/core/shotmap65816v1.ts`; `snesShotCodeVersion` recognises it, `detectSnesHacks` lists it in `vaultVersions`
  (the page's "earlier version" note and button), and `applySnesHacks` takes it out and puts the current one in on any
  apply that keeps the map on.
- Tests: `tests/snesshotmap.test.ts` (the code in `tests/cpus.ts`'s Snes, which reads `n,s` from its stack; both
  layouts: kinds, positions, tips, body stops against a stick or a catch, a deflection in a later period, the clock /
  highlight / shootout / new-game / cap cases, the screen's text, counts and marks, period stepping; then the test
  ROMs on and off, with the QR code and with stick / blocked shots in either order, Params' body address, and the
  first version recognised, replaced and taken out byte for byte).
- For Match Viewer to check in the game: as the Genesis's list, plus the pause menu item in play (with and without a
  time-out left), the rink and scoreboard after leaving, the RAM above on each build.

### Playoff totals of the extra stats (NHL 94 Genesis, `playoffTotals`; added 2026-12-28; MV-confirmed in the game 2026-12-29)

Match Viewer, 2026-12-29 (155276A2, C886F0CB against 3316BE21, DA869192): four best-of-sevens and two single-game
playoffs, every total the sum of the games, through overtime, resets, a new playoff over an unfinished one and saves
moved between ROMs. The writes leave about 30 moments of about 0.2 ms with a wrong checksum (5.6 ms in all; the game's
own save has one of about 60 ms). One rare case is left: a playoff game that adds nothing to the game's own totals (no
shot, goal, penalty or check) keeps the same tag, so a reset before its save counts that game's extra stats twice.

Playoff Stats gets Player Stats' extra pages that are on (Giveaways, Takeaways, Blocked Shots, Fights, Time On Ice),
added up over the playoff for the user's team and kept in the save memory. `src/core/playofftotals.ts`, assembled from
`docs/asm/playoffstats68k.asm`; tests `tests/playofftotals.test.ts`.
- **The game's own save memory**: 8 KB at the odd bytes from `$200001`. `ReadSRAM` `$1A244` / `WriteSRAM` `$1A1E4` (a0
  RAM, d0 save byte, d1 bytes), `MakeSRAMChecksum` `$1A206` (uses `$FF0000-$FF1FFF`, the replay buffer). Byte `$1FFF` is
  the sum of bytes 0-`$1FFD`, `$1FFE` its complement; if they are wrong the game clears it all at power-on
  (`InitSaveRAM` `$1A050`). The original's blocks end at `$E20`, then its line data and playoff at `$1EF6-$1FF5` (a copy of
  RAM `$FFD076`: passbits `$FFD088`, the packed playoff totals `$FFD0DC-$FFD173`). NOSE4Web's fewer-skater lines are at
  `$1EC0-$1EE1`, these totals at `$1C00-$1E7F`.
- **The game's own playoff totals**: `AddPlayoffTeamStats` (`$182A2`) adds goals, assists, shots and penalty minutes at
  the end of a playoff game, in RAM; `EncodePW` (`$180FC`, from GameOver, after the end-of-game menu) saves them with the
  playoff. So a reset in that menu undoes the game.
- **Two slots** of `$140` bytes (`$1C00`, `$1D40`): a tag, 4 bytes of 0, then 26 roster places of 12 bytes (words:
  giveaways, takeaways, blocked shots, fights; long: seconds on the ice). The tag is a hash of the packed totals as they
  are with those games in. At the end of a playoff game the new totals go to the slot that does not go with the saved
  playoff, so either outcome (saved, or reset first) finds its own. A new playoff (`OptPlayMode` 2 or 3) starts from
  nothing. No slot with the right tag (a game played on a ROM without the option): zeros, and the next game starts again.
- Every 12-byte write is followed at once by the checksum, worked out from the bytes that change, not by
  `MakeSRAMChecksum`: the time a power-off could leave it wrong is short, and the replay buffer is not touched. A slot
  has no tag while it is written.
- Places: the time on ice hack's five (`TOI_HOOKS`, the pages' code for game stats too), the end of a period's
  `$172A8` (14 bytes), and Playoff Stats' `moveq #1,d7` / `bsr.w PlayerStatsList` at `$944E`. d7's high word carries the
  slot to the pages (the game tests its low word only). No RAM of its own (`statsbuffer` `$FFCD96` for a moment).
- After the code: the pages' kinds, the last page's number, the titles (`playoffTotalsCode`), so one code does every mix.
- Playoff times go past 99:59 (`1680:00` at the most); the sort gets them as longs, past its `ext.l`.

### The Fights page (NHL 94 Genesis, `fightsPage`; added 2026-12-10; MV-confirmed in the game 2026-12-10: counts for both teams incl. draws and goalies, other penalties not counted, page order and arrows, Playoff Stats unchanged, 12-13 frames with a full 59-entry Penalty Summary)

A Player Stats page (G, A, Pts, FGT; game stats only) after Blocked Shots and before Time On Ice: each player's
fights this game, counted from the Penalty Summary log when shown, so nothing runs in play and no RAM is used.
- The source of all the pages' codes is now in the repository, `docs/asm/playerstatspages.asm` (SNASM68k, flags `GV`,
  `BLK`, `FGT`, `TOI`; the command is in its header). The earlier source was lost; this one was written from the
  codes and gives the six current codes without fights byte for byte. `GP_CODES` entries carry `fgt`; the eight with
  it follow the current six.
- Pages: 5-6 Giveaways / Takeaways, then Blocked Shots, Fights, Time On Ice, each when on; a page's GetStatColumn
  column is its page number. Fights' heading `' FGT    '` (length `$A`) clears the PIM column's, as Blocked Shots'.
- The count (`getfgt`): PenSum (`$FFC5DE`, `PenSumLength` `$FFC5DC`; 4 bytes an entry: time word, penalty byte with
  bit 7 for the visitors, pnum) entries for the player (pnum = GetStatColumn's d0) on their team (a2 `$FFFFC6CE`
  home, else visitors) whose penalty is `$26` (Fighting) or `$28` (Fighting *, the winner's). Every fight's two
  majors are logged at `.Sa` (draws too, MV 2026-12-09), so it is the number of fights. Uses d1, d3, a1 (as the
  game's ReadStatColumn does) and keeps d4, the selection sort's best so far.
- The log holds 59 entries; past that the last is overwritten, so later fights may be missed, as the Penalty Summary
  misses them. The sort calls it about n²/2 times (n players), each a pass over the log: well under a second.
- Detection: known when the time on ice step knows the pages (`timeOnIce.detect`), on when the pages' code has
  `fgt`. The pages go in at the time on ice step (`putPages`). The Hacks page offers it with fighting on;
  `nhl94Rules` turns it off with fighting.
- A league site can work out the same count from a save state's PenSum.
- Tests: `tests/fightspage.test.ts` (the count run in the 68000 interpreter for every mix; in and out of nhl94.bin).
- Tested in the game by Match Viewer 2026-12-10 (see the heading).

### Even-up calls (NHL 94 Genesis, `evenUpCalls`; added 2026-12-11 from a wild-ideas round)

- What: after two or more calls in a row against one team, the referee calls that team about a third less often
  and the other team about half again as often, until the other team is called. An option (Rules, after referee
  strictness), off by default.
- Where: checkagr (abdulahmad NHL94Genesis `collide94.asm`), the roll behind holding, hooking, tripping, charging
  and roughing. Its `btst #pfjoycon,pflags(a3)` at `$13E34` (just after the referee multiplier's `mulu.w #13,d0`
  at `$13E30`, which `referees` changes) becomes a `jsr` to 168 bytes of added code (`EVEN_UP_CODE`, source
  `docs/asm/evenup.asm`, SN 68k). The code changes d0, the roll's range (a call when the roll is small): x 3/2
  for a player of the team the run is against, x 2/3 for the other team's; then it does the `btst` and returns,
  so checkagr's `beq` sees the same flags. Goalie interference (its own roll at `$13CA8`) is not changed.
- The run is read from the Penalty Summary log (PenSumLength `$FFC5DC`, PenSum `$FFC5DE`, 4 bytes an entry:
  period time word, penalty byte with bit 7 for the visitors, pnum) from its end. Entries at the same second for
  the same team are one call (a minor and its misconduct). A call on the other team ends the run (a fight logs
  both fighters, so it ends it too); if that call is at the same second as the last one counted, that one was
  matching penalties and is not counted either. A call reaches the log only at the whistle (Match Viewer,
  2026-12-11), so one still pending (DelayedPen `$FFC300`, the referee's arm up: bit 1 home, bit 2 visitors)
  is taken as the latest call; one pending for each team counts as matching penalties (no run). No RAM of its
  own; the log is cleared at each game's start.
- Tests: `tests/evenupcalls.test.ts` (the code run in the 68000 interpreter over made-up logs; in and out of
  nhl94.bin with referee strictness).
- Tested in the game by Match Viewer 2026-12-11 (v2): every roll's d0 as the rule gives (set cases, pending calls,
  6,300 rolls in one CDL game). Whole games, computer against itself, 5-minute periods (165 off / 165 on): after
  two in a row, the next call went against the same team 51% off, 33% on (the weights alone give 31%); calls a
  game unchanged within noise (930 off, 895 on); the difference between the teams and runs of three or more fell
  wherever there were enough calls (very strict referee, with and without calls during a delayed penalty, CDL
  Season 12). At the original referee a game has only about 3 calls, so the effect is small there.
- NHL '95 (`nhl95hacks.ts`, `evenUpCalls95`; added 2026-12-11): the same code (`evenUpCode(0xc196, 0xbf06)`) with
  NHL '95's addresses: PenSumLength `$FFC196` (PenSum after it, the same entries) and the pending calls in sflags9
  `$FFBF06` (bit 1 home, bit 2 visitors). Hook: checkagr's `btst #pfjoycon,pflags(a3)` at `$8997C`, after
  `mulu.w #$D,d0` at `$89978` (referees changes its immediate). Tested in the game by Match Viewer 2026-12-11
  (a third call in a row against one team 12-16 points less often). The sflags9 bit outlives the log entry by
  116-267 frames with play stopped, so a call counts twice then; no roll happens then, so it was left.
- SNES (`sneshacks.ts`, `evenUpPlaces`, `evenUpCode65`; added 2026-12-11): checkagr (abdulahmad NHL94SNES
  `checkagr.asm`) ends 56 bytes in with `jml randomd0`, which every branch before it reaches; it becomes a `jml` to
  new 65816 code (259 bytes, A and X 16-bit, x the player who may be called, d0 the range) that ends with the
  game's own `jml randomd0`. Same rule; x 2/3 is d0/2 + d0/8 + d0/32 + d0/128 (no divide on the SA-1). The log:
  PenSumLength `$163C` counts entries (not bytes), PenSum `$163E`, 4 bytes an entry (time word, player byte with
  bit 7 visitors, penalty byte), `$41` entries and then no more are kept, so a full log is not read. Pending calls:
  when gmode `$15D4` has gmpendel (8), the PenBuf words at `$15DE` (penalty number, object with bit 7 once called;
  0 ends, `$34` pruned, below `$14` a stoppage such as a whistle, icing, offside or goal, skipped; objects 0-5 home,
  6-11 visitors, the puck 14 skipped); several pending for one team count as one call, as on the Genesis. The
  player's team: the byte at pfteam,x (`$1503`). RAM `$6000` further on in the SA-1 builds. Works with referee
  strictness (which changes the x16 earlier in checkagr). Tests: `tests/evenupcalls.test.ts` (the code run in
  `tests/mini65816.ts` on the original game; in and out of eight SNES ROMs). Tested in the game by Match Viewer
  2026-12-12: 20,238 rolls checked; in whole computer games on retail, SA-1 and World Cup a third call in a row
  against one team fell from 46.4% to 34.8% (11.6 ± 4.6 points), calls a game about level.

## 18. All three games: the Real NHL season page (rosters from real seasons)

### What it does (for the player)

The Real NHL season page (`RealSeasonPage.tsx`) fills a ROM's teams with a real NHL season's players, 1967-68 on,
rated from that season's stats: rosters (the most games for each team), new lines, team names, the Offence and
Defence ratings from goals for and against, and from 1977-78 the power play and penalty kill ratings. A choice fills
the All-Star teams with the season's best of each conference. Or it re-rates the players a ROM already has, matched by
name ("Re-rate the players this ROM has", `rerateByName`). It is offered for games whose players have the original
game's attributes (`seasonBuilderSupported`; not NHL 94 EVO, whose overall is an estimate).

### Origin and credit

The stats are the NHL's public stats service (api.nhle.com, api-web.nhle.com), fetched by `scripts/fetch-seasons.mjs`
into `public/seasons/` (one file a season, `index.json`, `franchises.json`); conferences by `scripts/conferences.mjs`
(also `scripts/fetch-conferences.mjs`, which adds them to the files already there). The rating weights were fitted to
EA's own ratings of the 1992-93 season (the original NHL 94's), then changed by hand (2026-11-22). Match Viewer
play-tested the ROMs (2026-11-22/23: 52 computer games).

### Where it lives (`src/core/seasonbuilder.ts`)

- **Season files.** `{ season, teams: [{ code, location, name, franchise, record, special, conference, skaters,
  goalies }] }`; players as arrays (`SKATER_FIELDS`, `GOALIE_FIELDS`); `record` = W, L, T, OTL, GF, GA; `special` =
  [PP, PK] fractions or null before 1977-78; `conference` 'East' / 'West' (Eastern / Western from 1993-94, Wales /
  Campbell 1974-75 to 1992-93, the East and West divisions before; 2020-21 had none, so each team keeps its 2019-20
  one; standings on 1 March, matched by code or full name: the Cleveland Barons are CBN in the standings, CLE in the
  stats); a player's `stint` is the team's order among that player's teams that season. `parseSeason` reads one.
- **Standings, not totals.** Each stat becomes the player's standing among that season's chosen players of the same
  kind (forwards, defencemen, goalies): 0 lowest, 1 highest (`standing`). Per-game rates are drawn toward the group's
  average for few games (`rates`, 20 games); games count up to 70 % of the most (`skaterRaw`, `goalieRaw`).
- **Scores and values.** Each attribute's score is a weighted sum of standings (`WEIGHTS`, per F / D / G; `c` a
  constant; `count` how many of the original game's players have each value). `shareOut` gives the values in those
  proportions. Then, at the top (`rateGroup`): every player whose score reaches the lowest score that earned the top
  value in 1992-93 (`TOP_SCORE`) gets it, however many do; and the season's leader in the attribute's main stat (the
  largest weight >= `LEAD_WEIGHT` 1.2, games left out; `mainStat`, `leaders`) always gets it (Gretzky's 163 assists in
  1985-86 = Pas 6).
- **Hand changes to the fit (2026-11-22).** Agility: height and weight 0 (Weight already slows a heavy player in the
  game), age -0.15; Speed: age -0.1; age 0 for OfA, DfA, ShP, StH, ShA, Pas.
- **Defencemen's offence (`offenceAsForward`, 2026-11-22).** EA rated no defenceman above 4 in Offensive Awareness, so
  `WEIGHTS.D.OfA.count` stops at 4. Each defenceman is also rated against the forwards (`rateAgainst(fAll.group, ...)`):
  a forward's value above 4 replaces theirs; leading the forwards in the main stat (assists) gives the top value.
  Results: Orr 6 (six seasons), Karlsson 6 (2015-16, the league's assist leader); Coffey 5 (1983-86), Potvin 5
  (1978-79), Green 5 (2008-09), Makar 5 (2021-22, 2024-25). 1992-93: none above 4, as EA.
- **Players outside a group** (too few games to make a roster, or defencemen rated as forwards): `rateAgainst` gives
  each the value of the group's player with the highest score not above theirs, or the top value if their own score
  reaches `TOP_SCORE`; never a leader's (margin `Infinity`), as a leader's top value is for their stat, not their score
  (without that, Giordano got a 6 in 2015-16).
- **The overall cap (`capped`).** At most 100 for a skater (Lemieux's), 98 for a goalie (Belfour's): the highest
  attribute comes down a step at a time, ties to the one least above what its value needs (`Rated.margin`); Roughness
  and Aggression are kept.
- **Names (`gameName`, `nameCase`).** Plain letters, 19 at most (longer: first initial); Mc / O' / D' plus a capital,
  Mac only for `MAC_NAMES`; `SPELLED` fixes the NHL's misspellings (Mcllwain).
- **Rosters (`rateSeason`).** A traded player goes to the team with the most games or the last one (`traded`); each
  team's goalies, forwards and defencemen with the most games (2 / 15 / 8 by default). The starting goalie: most
  games, ties to the better overall rating (Irbe ahead of Hackett, San Jose 1992-93; added 2026-11-23). Weight,
  hands and fighting (penalty minutes and size, `handedFighting`) come from the player.
- **Placement (`defaultPlacement`).** Same full name, then franchise (`franchises.json`: the Atlanta Flames go where
  the Calgary Flames are), then nickname; the rest in order to the teams left, never to the All-Star teams
  (`isAllStar`: "All Star(s)" in the names).
- **Into the ROM (`applySeason`).** Rosters, `buildLines` for every line, names (`names` option), room made with
  `expandTeamSpace` or the fewest-games skaters left out (down to 18), then Offence / Defence / PP / PK shared out by
  rank from the values the placed teams had (`projectTeamRatings`, `setTeamRating`; which half of the PP / PK byte is
  which follows the PP / PK fix).
- **All-Star teams (`allStars` option, `allStarSlots`, `allStarRoster`; added 2026-11-23, off by default).** The ROM's
  All-Star teams with no season team put in them, East by "East" / "Wales" in the names, West by "West" /
  "Campbell", else the first East and the next West. Each takes the best goalies, forwards and defencemen of that
  conference's season teams by overall rating, as many as the other teams get (`ownNumbers` for shared numbers), new
  lines, and keeps its names and team ratings.
- **Offer only these teams (`src/core/seasonmenu.ts`: `offerOnly`, `offersOnly`; added 2026-11-25).** After a
  bring-in: `withTeamOrder` puts the placed slots first (in slot order), then All-Star teams (`isAllStarTeam`), then
  the rest; `menuTeams.offered` = placed + All-Stars (team menu lines past it set to the last offered, as Game
  settings does); `leagueDraws` over the placed teams only. Refuses with `teamMoveRange`'s reason, or where the ROM
  has no `menuTeams`. Retail + 1987-88: 21 teams + 2 All-Stars offered, Check ROM clean (tests/seasonmenu.test.ts).
  The page also notes placed slots at or past `menuTeams.offered` before the bring-in (CDL Season 12 placed New
  Jersey and Washington at 27/28 of 24 offered).
- **That season's rules (`src/core/erarules.ts`: `eraRules`, `eraDraft`; added 2026-11-23).** By the season's first
  year: before 2005 a tie after one overtime (Genesis `seasonTies` 'tie', SNES `seasonOvertime` and `seasonShootout`
  off, NHL '95 its three tie choices off); from 2005 a shootout after one overtime plus `nhlShootout`; from 2015
  `threeOnThree` in the regular season only (Genesis 'season', SNES amount 1, '95 `threeOnThree`, not
  `threeOnThreeAll`), and from 1999 to 2014 4 on 4 ('season4', 3, '95 `fourOnFour`). Before 2005 `nhlShootout` is left
  alone (it also plays Shootout mode). The games always play an overtime, so pre-1983-84 is as near as they go. Overtime
  length is not touched.
  `eraDraft` makes a Hacks-page draft (`base`/`wanted`, SNES `amounts`) put in with `applyHackDraft`; choices whose
  code the ROM has changed (`unknown`, SNES `notOffered`) are left out and named.

### Gotchas

- The season files are public data, committed; re-running the fetch rewrites them all (keys in the order above).
- `rateAgainst` must never copy a value from a leader (see above).
- The All-Star players also stay on their real teams (as in the original game's All-Star teams).
- Computer play doesn't show passing well: in MV's games Gretzky (Pas 6) led Edmonton in goals, not assists; the
  computer's centres shoot rather than pass.
- A season with fewer teams than the ROM leaves the rest as they are (1985-86: retail's Anaheim, Florida, Ottawa,
  San Jose, Tampa Bay).

### Files and tests

`src/core/seasonbuilder.ts`, `src/RealSeasonPage.tsx`, `scripts/fetch-seasons.mjs`, `scripts/conferences.mjs`,
`scripts/fetch-conferences.mjs`, `public/seasons/`, `src/core/erarules.ts`, `src/core/seasonmenu.ts`; `tests/erarules.test.ts`, `tests/seasonmenu.test.ts`, `tests/seasonbuilder.test.ts` (season files, names, rosters,
leaders, defencemen's offence, goalie ties, EA's 1992-93 ratings given back, placement, All-Stars, re-rate),
`e2e/app.e2e.ts` ("fills the teams from a real NHL season").

### Status

Built 2026-11-21 (a8e97f3), ratings changed 2026-11-22 (85c6cef, 65dbf26), All-Stars and goalie ties 2026-11-23
(b686800). Match Viewer play test 2026-11-22/23: all ROMs play; stars lead scoring; Genesis 1992-93 like retail.
SNES 30 paired games 2026-11-23: goals 2.40 against retail's 3.00 (standard error 0.35), shots alike; the earlier
gap was noise. Season rules added 2026-11-23.

## 19. NHL 94 Genesis: the Stanley Cup screen

### What it does (for the player)

Game settings, Pictures, **Stanley Cup screen**: a background and a cup of the league's own on the playoff tree, as PNGs,
each with Export, Import and Put back. The screen shows in every round of the playoffs. The matchup screen and the others
keep their background. (`CupScreenSection.tsx`, HelpPage `help-settings`.)

### Origin and credit

Measured by the NHL94 Match Viewer project on retail; the code is the NHL94Genesis disassembly's (`PlayoffScreen`,
setup94.asm; `DrawPlayoffSprite`, ui94.asm; `dobitmap`, middle94.asm; `AddSmallFont` / `AddTeamBlock`, print94.asm).

### Where it lives

Background: `EASportsBGMap` `$54E24`, the Game Setup background's format (long palette offset `$416`, long size and map
offset `$496`, tile count word, tiles, 64 colours, 40, 28, 1120 map words), its 64 tiles packed (count word `$8040`).
Seven operands hold its address: `$870E`, `$9C52`, `$9C84`, `$173D8` (PlayoffScreen), `$FB0EA`, `$FC99C`, `$FCD4C`
(line editor, two stats screens, this screen, the Name Entry screen for User Records, shootout setup, matchups).
Only `$173D8` is changed.

| Tiles, in loading order | First, retail | Count from |
|---|---|---|
| In-game banners (`AddTeamBlock`) | 2 | `Teamblocksmap+8`, operand `$11F24`: 501 |
| Small font (`AddSmallFont`) | 503 | `SmallFontMap+8`, operand `$11F0A`: 94 |
| Arrows | 597 | `Arrowsmap+8`, operand `$173C0`: 6 |
| Background | 603 | 64 in retail, at most 661 |
| Cup | after it | 144 |
| Window's map (`$B000`) | 1408 | |

The limit is 1408 - 144 - 2 - banners - font - arrows, worked out from the ROM (`playofftree.ts`,
`treeBackgroundRoom`). **The 30-team ROMs' banners have 660 tiles, so their limit is 502, not 661.**

Palette: `dobitmap` with d5 = 3 copies the picture's rows 0 and 1, the map drawing in row 3 (its words' row 0 xor
`$6000`). The loop at `$17400` then moves row 0 to CRAM row 3, copies row 1 to CRAM row 2, and puts the cup's 16 colours
in CRAM row 0.

| CRAM row | Holds | Drawn with it |
|---|---|---|
| 0 | the cup's palette | the cup; colour 0 is the backdrop |
| 1 | the picture's row 1 | banners, small font (round title, series scores), arrows |
| 2 | the picture's row 1 again | the banner of the team being played as (`potreeteam`), colour 1 blinking (`waitxc1`) |
| 3 | the picture's row 0 | the background; "Press [ or ] to page" with colours 1 and 2 |

So a picture keeps all of row 1 and row 0's colours 1 and 2, and has 3 to 15 of its own. See-through pixels of the
background show the **cup's** colour 0 (retail `$600`), not the picture's (`$400`): the preview, the export and the
import's colour matching use that, and an imported cup keeps the ROM's colour 0.

Cup: `StanleyCupSprite` `$F3098`: long palette offset `$120A` (the screen copies 16 colours), long frame list offset
`$128A`, tile count 144 (not packed), tiles from +10. `DrawPlayoffSprite` draws frame 1: ten sprites (eight 4 x 4 tiles,
two 4 x 2), 64 x 144 pixels, tiles down the columns, CRAM row 0. Two operands hold its address: `$173F6` (PlayoffScreen:
palette and tiles) and `$FED32` (`DrawPlayoffSprite`, called only from PlayoffScreen), so the cup shows nowhere else.

### Applying and removing

Each goes in free room (`claimSpace`), or where the league's one already is if it fits, and its pointers are changed.
The background is written with plain tiles, its palette and map at the end of the room it has, so that a smaller one in
a bigger one's place still names all of it. Putting back gives the room back (`releaseSpace`).

### Detecting

`treeCodeInPlace` compares the code round `$173B6` to `$1741B` and `$FED2A` to `$FED49`, addresses left out. The
background is the league's own where `$173D8` differs from `$870E`; the cup, where it is not at `$F3098`. The EVO ROMs
load the banners another way: there only the cup is offered.

### Interactions

- In-game banners: beside a background of the screen's own, `gameBannerMost` (`graphics.ts`) holds them to the tiles it
  leaves. Banners changed but not yet built are counted at import (`cupBackgroundRoom`).
- The arena colour a banner may change (section 15) is written to the original palette's row 1 at `$55270`; `buildRom`
  writes it to the league's background's copy too.
- A project file's background takes the ROM's row 1.

### Gotchas

- `HiScoreScreen` (the splash screen) reads its first picture at `StanleyCupSprite + $12E0` through its own operand
  `$FEDD4`, and the cup is exactly `$12E0` bytes: never write over the original cup or past it.

### Files and tests

`src/core/cupscreen.ts`, `src/core/playofftree.ts`, `src/CupScreenSection.tsx`; `screenset.ts`
(`stanley_cup_background.png`, `stanley_cup.png`), `projectfile.ts` (`cupBackground`, `cup`), `compare.ts`;
`tests/cupscreen.test.ts`, `e2e/app.e2e.ts` ("replaces the Stanley Cup screen's background and cup").

### Status

Built 2026-12-02. Tested in the game by Match Viewer 2026-12-02 (68C58FF3 and D224B832 retail, 9946F63E GLHL with 627 of
its 630 tiles): background and cup match the PNGs pixel for pixel in rounds 1-4 (the round set in RAM), the banners,
font, arrows and page text are as before, the GLHL's cup ends at tile 1404, and 144 pictures of the other screens a
build are identical.

### The cup in the game (`cupframes.ts`)

After the final, `assstanley` (logic94) sets `SPAstanley`: frames `SPFcup` 217-224, one per facing direction, drawn by
`addframe2` from the sprite header's frame table (pieces: x, y, first tile, attributes; size in the low byte, columns
`(b>>2)&3`+1, rows `b&3`+1, tiles down the columns; the first piece is on top). The cup is in palette line 0 (the
rink palette's first 16, the ice colours), one piece in line 1 (arena), the player in line 2 (line 3 for the visitors).
In retail the frames use tiles 2134-2215; 2209 is also in goalie frames 674, 690 and 728, so it is never written.
Frames 218/224, 219/223 and 220/222 mirror each other and share tiles (2149 also 218 and 220).

The section exports the 8 frames side by side and, on import (same size only), writes only the pixels that differ
from the frames now: a colour goes into the first piece with a pixel there (else the first piece covering it),
nearest among that piece's line 1-15; see-through clears every piece under it. Before the first change the original
81 tiles are kept in free room behind `NOSECUPF` (count, tile numbers, bytes) for Put back and to mark the frames as the
league's own. Project file key `cupFrames` (the 81 tiles). Tests: `tests/cupframes.test.ts`. Built 2026-12-15; Match Viewer
confirmed it in the game 2026-12-15 (frames 217-224 change, every other sprite frame and screen identical).
From the review of 2026-12-15: two of Clockwise's records lie in these tiles (records 1080 at `$6EF8C`, tile 2184, and
1081 at `$6F0DF`, tile 2194), so Put back with Clockwise on keeps Clockwise's bytes (and NOSE4Web's sprite tape) there,
or Clockwise read as Off; an import is read with the colours of the team shown, or of the team whose colours change
the fewest pixels (the export's team, most likely), and the message names it. Put back leaves a ROM grown for the
backup at 2 MB, as other options that grow a ROM do.

## 19b. All three games: the box-score QR code

### What it does (for the player)

After the game, on Player Stats, a button (C on the Genesis, X on the SNES) blanks the screen and shows the box score as
a QR code. A phone camera, a screenshot or a pasted text opens it on NOSE4Web's Box scores page (`BoxScorePage.tsx`),
which shows the score, periods, team stats, the summaries and every player's line with names from the open ROM, and
saves CSV or JSON. Any button goes back (through the game's own Player Stats exit). The option: `boxScoreQr` in
`hacks.ts`, `nhl95hacks.ts` and `sneshacks.ts`. Leagues on real hardware or phone emulators can send a game without a
save state.

### Origin and credit

The commissioner's choice (wild ideas, 2026-12-12): all three games, a NOSE4Web decoder page, as much as fits including
NOSE4Web's own counts. Match Viewer read the stats RAM, the screens and the free room, and tested the trial builds.

### The code's text and format (`boxscore.ts`, `qr.ts`)

- QR version 21, level M, mask 0 (101 modules, 2 pixels each: 202 lines), alphanumeric mode: `NOSE4WEB:` then the bytes
  in base45 (RFC 9285). 684 bytes fit (`BOX_CAPACITY`).
- The bytes: `B` `S`, format 1, then zero-run packed (a 0 then the run's length): the game (0 NHL 94, 1 NHL '95, 2 the
  SNES), the ROM's checksum word (Genesis header `$18E`, SNES `$00:FFDE`, high byte first), home and away team, then
  sections: tag, 16-bit length, data. Fixed sections are `length` bytes from home then as many from away; logs are an
  entry count then entries. Tags: 01 goals, 02 assists, 03 shots, 04 PIM, 05 checks, 06 time on ice (words), 07
  giveaways, 08 takeaways, 09 blocked shots, 0A checks taken (NHL 94 with bodycheck statistics), 10 team stats, 11
  goals and shots by period (Genesis), 12 team extras, 20 scoring summary, 21 penalty summary.
- Room: a section goes in only if it fits packed at its worst (every byte twice); a log keeps its first entries that
  fit, its count then the entries kept. The reader (`readBoxScore`, `cut`) compares the summaries with the goals by
  period and the team's penalties and says what was cut; Genesis time on ice missing is said too. Match Viewer
  (2026-12-12): all present up to 20 goals and 20 penalties; at 30 + 30 time on ice goes; at 40 + 40 the penalty summary
  is cut.
- What the ROM collects is a list NOSE4Web writes (`specRecords`, 14-byte records): `genesisBoxSpec` / `snesBoxSpec`
  with `BoxExtras` for the counts that are in the ROM as it is built (giveaways, blocks, bodychecks). So the option goes
  in after those (Genesis: its step after blocked shots; SNES: out first and back in last in `applySnesHacks`, as the
  fights).

### How the ROM draws it

The game's code packs the box score at buffer offset 472, writes the data codewords from 0 (mode, count, base45 in
11-bit pairs, terminator, pad EC 11), then Reed-Solomon over GF(256) (poly $11D, tables in the ROM) for 17 blocks of 42
+ 26. A render table NOSE4Web makes (`renderTable`) gives each module of each tile in drawing order: buffer byte x 8 +
bit, bit 14 = mask invert, $8000 / $8001 fixed white / black. Four one-bit pictures share each 4bpp tile, one per bit,
shown through four palette lines (black where the line's bit is set), so the 26 x 26 cells take 169 tiles and a blank.

- Genesis (`docs/asm/boxqr68k.asm`, `BOXQR68K`): hook NHL 94 `$9508` (a `jsr` to the menu's joypad read), NHL '95
  `$9269A`; RAM NHL 94 `$FFE240-$FFE743` (clear of smozROM's plus-minus log; `$FFE000` until the review of
  2026-12-15, recognised and offered the current version), NHL '95 `$FFE000-$FFE503`; tiles `$A0-$149`; a 28 x 28 map on plane B from column 6, the window over plane A,
  palettes 0-3. Leaves through ExitStatsScreen. Gate: C, gsp = game over, period 4, not Playoff Stats, gmhl (bit 4 of
  gmode's FIRST byte, `btst #gmhl,(gmode).w`) clear. The first version (2026-12-12, `BOXQR68K_V1`) tested `1(a0)`,
  gmode's second byte, so a highlight's stats were not kept out; found by a review 2026-12-14, fixed at code + $23
  (`0828 0004 0000`), V1 recognised as on and earlier (`boxScoreQrOutdated`, the Put in the current version button).
- NHL 94 end-of-game menu (added 2026-12-14, the commissioner's request; `docs/asm/boxqrmenu68k.asm`, `QR_MENU_CODE`
  in `hacks.ts`; MV-confirmed 2026-12-14 on retail, CDL 12 and an all-hacks build: last of 12 items in the regular and
  playoff menus, decodes in full, stats pages pixel-identical after it, after the stars in season, playoff and season
  shootout games, none in Shootout mode; only the pad sfpj names leaves it, which the pause and menu loop sets to the
  pad that last pressed there). Menus are item lists (`String` = a length word then the text; control
  strings `0004 FExx`, items `0014` + 18 characters + a long routine, ended by `0004 FF00`). Intermission picks its
  list from `.sslist` (`$131CC`, 10 longs after Intermission's rts at `$131CA`): gsp 4's ExitGameText `$19D60`
  (pointer at `$131DC`) and ExitGameTextPO `$19E74` (`$131F0`). With the QR code on (where those two lists parse
  and SetupScreen `$9BD8`, ExitStatsScreen `$9CD8` start as retail's), NOSE4Web places the code (`bra.w menu`,
  `bra.w after`), ShowCode's address (BOXQR68K + `$42`), the two lists' original addresses and copies of both lists
  with `     QR Code      ` last, and points `.sslist` at the copies. menu: `moveq #$D,d0 / moveq #$16,d1 / jsr
  SetupScreen` (as PlayerStatsList: 40 cells, the scroll table at 0), ShowCode, `jmp ExitStatsScreen` (its rts goes
  back to the menu, as every stats screen). "QR code after the game" (`boxScoreQrAfter`, needs the QR code):
  Intermission's `jsr UpdateRecords` (`$130F6`, `4EB9 000F9CDE`), which runs only at gsp 4, becomes `jsr after`:
  UpdateRecords, then, unless gmode2 (`$FFC2FA`) bit 0 (a Shootout mode game; a season shootout clears it before its
  Final), every register kept, menu. So the order at the end of a game is the three stars, the QR code (any of A, B,
  C, Start), then the menu with the intermission report, the other scores and the highlights. The QR code's remove
  also restores the after hook (its step comes after the QR code's so it can find the code).
- NHL '95 end-of-game menu (added 2026-12-14; `docs/asm/boxqrmenu95.asm`, `QR_MENU95_CODE` in `nhl95hacks.ts`,
  MV-confirmed in the game 2026-12-15 on all four builds, season shootouts not tried; the same in retail, W18 and W18p). '95 has no end-of-game menu: at game over Intermission
  ($9FD2) runs the pause menu. Its STATS tab shows menulist ($FFCAE2) + menuitemoffset ($FFCAEA, long): StatsMenus
  `$7F48A` + 0 (regular), $74 (playoffs, sflags10 bit 0), $F0 (season games, GameFlags bit 3), $66 (shootout or
  Practice: empty). Lists: `0004 FE00`, `0006 FE00 F901`, items `0012` + 16 characters + a long, `0004 FF00`. The
  menu compares menulist with StatsMenus ($7E678, $7EA78) to know the tab, so menulist stays; SetStatsMenuItems'
  `move.l #StatsMenus,(menulist).l` at `$7E7A8` (10 bytes) becomes `jsr code+4` + 2 nops: the same, then at gsp 4
  ($FFC020) offsets 0 / $74 / $F0 become copy - StatsMenus (copies of the three lists with `    QR CODE     ` last), so
  pauses during play never have it. The item: `moveq #$D,d0 / moveq #$18,d1 / jsr SetupScreen ($9C5B8)`, ShowCode,
  `jmp ExitStatsScreen ($8546E: forceblack, jmp DrawMenuScreen)`. After the game: Intermission's `jsr UpdateRecords`
  (`$9FE2`, `4EB9 0009C01A`, only at gsp 4) becomes `jsr code+8`: UpdateRecords; not with gmode2 ($FFBF00) bit 0 or
  sflags9 ($FFBF06) bit 7 (Practice); every register, smallfontchars ($FFAC16, which Pausemode keeps from its start)
  and sflags12 ($FFBF0E) kept, sflags12 bit 0 set meanwhile (ReadMenuJoy then reads any team's pad), SetupScreen,
  ShowCode, forceblack, rts: not ExitStatsScreen, whose DrawMenuScreen would draw the last pause's menu; Pausemode
  draws its own screen next. Layout: code 178 bytes, show (+$B2), the three copies' addresses (+$B6), the copies.
- SNES (`docs/asm/boxqr65816.asm`, `BOXQR65816`): PlayerStatsScreen_loop's `jsl ProcessInputWithRepeat` (`$9C:864C`
  retail, `$9C:868C` 2 MB builds) becomes `jsl` the code's Hook; jml trampolines to ProcessInputWithRepeat, WaitFrame,
  ReadPads, getpzjoy, forceblack, ScreenOn and PlayerStatsScreen_exit, all found by their code (`findSnesQrSite`). Gate:
  X ($0040, in d1 $A9), gsp `$1630` = 4, gmode `$15D4` bit $10 clear (SA-1: +$6000). forceblack, mode 1, BG1 only
  (TM $01), tiles at VRAM word $2000, map at 0 (columns 2-29), CGRAM written directly; buffer `$7F:2780`, variables
  `$7F:2D00`. Assembled at `$80:8000` and `$81:8123`; the differences give the words and banks to move
  (`SNES_WORDS`, `SNES_BANKS`), so the code and its tables go anywhere in one bank (`freeSpace`); a 1 MB ROM grows to 2
  MB (`grownSnesRom`), the code then in bank `$A0`.
- SNES game-over menu (added 2026-12-14; `snesQrMenuSite` and `qrMenuCode` in `sneshacks.ts`; MV-confirmed 2026-12-14
  on retail, 2 MB and SA-1: 16th item scrolls, decodes 7/7, B/Y/A/X/Start back to the menu, stats pages
  pixel-identical after it, none in a pause during play, after-the-game order stars / code / menu with the report,
  waits for controller 1 with no team; a season shootout after period 3 MV-confirmed on 3498DF3C: shootoutmode is 0
  again by then, so the code comes after the shootout and the full menu has QR Code; found in retail, Classic, SDL16, the 2 MB and SA-1 builds, the World Cup and pond hockey builds).
  Pausemode_menu at gsp 4, not in a shootout: `lda #$000F / sta pmenucount / lda #1 / sta pmenulist` (count byte
  `$9F:E146` retail, `$9F:E188` 2 MB, `$9F:E25A` SA-1); a shootout's lists are 3 and 4, so no item there. List 1 is
  PauseMenuHandlers+132 (15 long pointers; list 2 follows at +192, so the list cannot grow in place) and
  PauseMenuItems+429 (records: a length word, 2 + characters, then the text; "Exit Game", "Instant Replay", ...,
  "Crowd Level"). PauseMenuPoll and SetupPauseScreen load each list as `lda #bank / sta a0+2 / lda #address / sta a0`,
  six in a row 12 bytes apart (+0, 64, 132, 192, 228, 252 and +0, 210, 429, 626, 732, 808); the third of each
  (bank at +1, word at +6) points at NOSE4Web's copies, and the count becomes 16 (list 0 has 16 already). The item's
  handler is built from PauseGameStats' (`lda d1 / bit #$8080 / bne / jmp PauseMenuPoll / jsl StatsReport / jsl
  ExitStatsScreen / bra PauseSubmenuDone`, list 1 entry 2): `jml` to PauseMenuPoll without A or B, else StatsReport's
  first 18 bytes (`lda VisTeam / sta.l setupvis / lda HomeTeam / sta.l setuphome / jsl SetupScreen`), `jsl ShowCode`
  (BOXQR65816 + $89), `jsl ExitStatsScreen` (rebuilds the rink, FadeIn, ScreenOn), `jml PauseSubmenuDone`. After the
  game: PeriodOver's `jsl ResetClock / jsl UpdateScores / jsl Intermission` (after the three stars, which InProgress
  shows), the third becomes `jsl AFTER`: at gsp 4 and shootoutmode `$1D81` (word) 0, sfpj `$0AC6` (Intermission sets
  it later, to minus a team) is saved and set to the first pad with a team (cont1team `$1C84`, index x 2; 0 with
  none), the show, ExitStatsScreen, sfpj back, then `jml Intermission` (SA-1: these variables +$6000; all are read
  from the code around them). The test's CPU reads direct page operands
  without D, so its test also puts d1 at `$00A9` for the SA-1 builds (D = $3000 there). Layout: item 23 bytes, AFTER
  54, show 23, the original lists' addresses (2 longs), the handler copy (16 longs), the text copy.

### Detecting

Genesis: the hook's `jsr` target holds the code (`genesisQrTarget`). SNES: the loop's `jsl` goes to the code's Hook,
whose bytes match but for the moved words (`snesQrTarget`). Off: the game's own call.

### Gotchas

- SA-1 builds: the direct page is `$3000` (d1 at `$00:30A9`; the code adds `tdc`) and the scoring summary is in bank
  `$40` (`$40:313A`), not `$7E`. Both missed by the first SNES build; found by a code review, 2026-12-12.
- 65816: `inx` sets N and Z, so a test of a table entry must come before it or redo the flags (the first SNES build
  read the fixed modules from buffer byte 0 and passed only with lucky data; the tests now use a game with few stats).
- NHL '95's Player Stats uses tiles in `$A0-$149` (Match Viewer): harmless, as the code leaves through ExitStatsScreen,
  which reloads them.
- NHL 94 with bodycheck statistics keeps no PIM (the game's add is NOPed): PIM is only in the penalty summary; checks
  given are at PIM's place, checks taken at the game's checks.
- The SNES's per-player bodycheck counts are at `$168E` / `$16C2` (the league site reads them there).

### Files and tests

`boxqr.ts`, `boxscore.ts`, `qr.ts`, `BoxScorePage.tsx`; `tests/boxqr.test.ts` runs the 68000 and 65816 code
(`tests/m68k.ts`, `tests/cpus.ts` with video port hooks) from each hacked ROM and reads the drawn screen back as a QR
code; `tests/boxscore.test.ts`, `tests/qr.test.ts`.

### Status

Built 2026-12-12. Genesis tested by Match Viewer 2026-12-12 (BCADECD2, DB47E16F, A79F0B75, 7092A8D4): every code
decodes, every section equal to RAM, nothing stray on screen, the menu after it pixel for pixel as without, C elsewhere
does nothing, about 1 second from the press. SNES tested by Match Viewer 2026-12-12 on six builds (001A21A5, 4BE28AEE,
37E04D7D, 698E249C, 355D959B, 48CFF85F; 90 games): every code opened by X and equal to RAM, nothing at a pause or an
intermission, the screen after it as without, about 2.5 seconds (frames 150-158) from the press; B, Y, A, X or Start
leaves. The rebuilt NHL 94 bodycheck build (197C6D67) too: section $0A is checks taken.

Match Viewer's checks on the `cut` note (2026-12-12, 100 Genesis and 90 SNES games): the summaries and the team totals
always agreed: overtime goals, fights (both majors, instigator, misconducts) and penalty shots (in neither) included.
A season shootout puts the summaries back as before it and adds 1 to the winner's score only, so the note stays quiet
(the score is one more than the goals by period). The note fires when the game's own log is full: Genesis scoring 60,
penalties 59; SNES penalties 65, scoring 100. The SNES team penalties words are `$174A` (home) and `$174C` (away).

A whole section left out (no room at its worst) leaves no mark; the page says so once the code is within 107 bytes of
full (`BoxScorePage`, `full`).

## 20. Feature status

"Game-tested" follows the page texts ("Tested in the game by the NHL94 Match Viewer project" vs. "Not yet tested
in the game"). For NHL 94 Genesis and SNES, each option on `HacksPage.tsx` / `SnesHacksPage.tsx` carries its own
line; check there.

### NHL '95 Genesis

| Feature | NOSE4Web files | Game-tested? | Documented here? |
|---|---|---|---|
| Rosters, ratings, lines, team names, team and rink colours, playoff draws, period lengths, rules, menu defaults | `team.ts`, `attributes.ts`, `settings.ts`, `games.ts` | Checked against the game by Match Viewer (HelpPage) | No |
| Menu logos, centre-ice logos | `graphics.ts`, `games.ts` (`NHL95.graphics`), `pictureset.ts` | Yes (HelpPage) | **Yes (7)** |
| Banners (menu, in-game, pause), more room | `graphics.ts`, `games.ts` (`bannerReferences`, `gameBannerRoom`) | Yes (HelpPage) | **Yes (7)** |
| Organ songs and team songs | `nhl95music.ts`, `teamsongs.ts` | Yes | **Yes (6)** |
| Fighting (+ power-on setting) | `nhl95fightdata.ts`, `nhl95hacks.ts` | Yes | **Yes (5)** |
| Room and RAM map | `space.ts`, `nhl95hacks.ts`, `nhl95fightdata.ts` | n/a | **Yes (10)** |
| Overtime until a goal, season shootouts, NHL shootout | `nhl95hacks.ts` | Yes | **Yes (8)** |
| 3 on 3 overtime | `nhl95hacks.ts` (`OT3_*`) | Yes | **Yes (8)** |
| Fixes: assists x3, aggression, comeback, rocket pass, open net, blind ring, runaway, goalie pull, sniping, penalty shot x2, pass direction, ppPk, faceoff, awareness, stick shots | `nhl95hacks.ts`, `hacks.ts` | Yes | **Yes (9)** |
| Computer centres' defence fix | `nhl95hacks.ts` (`SWITCHES.centreDefenceFix`), `hacks.ts` | Yes | **Yes (9)** |
| Goalie turning fix | `nhl95hacks.ts` (`SWITCHES.goalieTurnFix`), `hacks.ts` | Yes | **Yes (9)** |
| Bottom net shot aim fix | `nhl95hacks.ts` (`SWITCHES.shotScatterFix`), `hacks.ts` | Yes | **Yes (9)** |
| Stick reach fix, skaters block the puck ('95's own bugs) | `nhl95hacks.ts` (`SWITCHES.stickReachFix`, `bodyBlockFix`) | Yes | **Yes (9)** |
| Organ after a pause | `nhl95hacks.ts` (`ORGAN_*`) | Yes | **Yes (9)** |
| Any skater at any position | `nhl95hacks.ts` (`SWITCHES.anyPosition`), `anyposition.ts` | Yes | **Yes (11)** |
| NHL 94's settings: three stars, bodychecks, time on ice, giveaways, real-time clock, penalty time, fighting penalty time, no icing, hybrid icing, delayed calls, B-checks, injuries, shootout injuries, extra period length, energy and injury risk (9), goalie (5), skating/puck (4) | `nhl95hacks.ts`, `hacks.ts` (`HACK_RANGES`) | Yes | **Yes (11)** |
| Game music (title, end of period, scouting report): play, export, replace from MIDI | `nhl95music.ts` (`NHL95_GAME_MUSIC`, `readNhl95Music`, `nhl95MusicFromMidi`, `withNhl95Music`), `genesismusic.ts` | Yes | **Yes (13)** |
| Fight momentum (with fighting), blocked shots (with the body fix) | `nhl95hacks.ts` (`momentumCode95`, `BLK_CODE95`, `GP_CODES95`) | Yes | **Yes (11)** |

### NHL 94 Genesis

| Feature | NOSE4Web files | Documented here? |
|---|---|---|
| Rosters, ratings, lines, team colours, settings | `team.ts`, `attributes.ts`, `settings.ts` | No |
| Logos, banners, lettering, photos, score logos, splash, menu picture, announcer, credits | `graphics.ts`, `pictureset.ts`, `lettering.ts`, `photos.ts`, `genesisscorelogos.ts`, `splash.ts`, `menupicture.ts`, `announcer.ts`, `credits.ts` | No |
| Organ songs and team songs | `genesismusic.ts`, `teamsongs.ts` | No |
| Game music (title, end of period, scouting report): play, export, replace from MIDI (tested in the game) | `genesismusic.ts` (`GAME_MUSIC`, `gameMusicFromMidi`, `gameMusicToMidi`), `OrganSongsSection.tsx` (`GameMusicSection`) | **Yes (12)** |
| In-game banner colours: stripes as the in-game banners show them, arena colour B for a missing one | `gamebannercolours.ts`, `GameBannerColours.tsx` | **Yes (15)** |
| Giveaways and takeaways, the pass at the net | `hacks.ts` (`GT_VERSIONS`, `GT_HOOKS`) | **Yes (16)** |
| Blocked shots (tested in the game by MV 2026-11-20) | `hacks.ts` (`BLK_CODE`, `BLK_HOOKS`, `GP_CODES`) | **Yes (17)** |
| Stanley Cup screen: background and cup of the league's own (tested in the game 2026-12-02) | `cupscreen.ts`, `playofftree.ts`, `CupScreenSection.tsx` | **Yes (19)** |
| The cup in the game: the 8 frames of a player skating with it, redrawn in place (tested in the game) | `cupframes.ts`, `CupScreenSection.tsx` | **Yes (19)** |
| Hacks (fixes, statistics, rules, energy, goalies, skating, ...) | `hacks.ts`, `hackgroups.ts` | No |
| Computer centres' defence fix (tested in the game) | `hacks.ts` (`centreDefenceFix`) | **Yes (9)** |
| Goalie turning fix (tested in the game) | `hacks.ts` (`goalieTurnFix`) | **Yes (9)** |
| Bottom goalie's stick fix, bottom net shot aim fix (both tested in the game) | `hacks.ts` (`goalieBladeFix`, `shotScatterFix`) | **Yes (9)** |
| Goalie hold after a dive catch (`diveHold`, added 2026-11-20; MV-tested 2026-11-20 with a goalie on a pad: the whistle comes hold + 1 frames after he gets up, 47 frames after the catch in 94 and 56 in 95): puckglue's `move.w #5,temp5(a2)` after `cmpi.w #SPAgdive,SPA(a2)` (bytes at `$1530C`: `357C 008C 0048 0C6A 02F4 0058 6600 0008 357C 0005 0048`); the 5 is the word at `$1531E` (lead `357C` at `$1531C`), frames counted once the dive animation ends. Every goalie; with `goalieHold` 0 (`$D4C6` `9F6B` -> `6002`) a person's goalie is never counted, so only the computer's is whistled. 1-3600 | `hacks.ts` (`diveHold`), `tests/divehold.test.ts` | Yes (here) |
| Fighting (chaos, MIT) | `fight.ts`, `fightdata.ts` | No |
| Plus-minus log and three stars, NOSE4Web's versions of smozROM's (2026-11-25, after MV's chunk 2): plus-minus (log at `$FFDEF6`, 14 bytes a goal: flag byte, bit 7 away goal, low bits 2 even / 3 a side short, bit 6 penalty shot; then the 12 roster places on the ice; length in bytes at `$FFDEF4`) skips goals in a highlight (`btst #4,$C2EA` gmhl, at the start of its `$1494A` code), and its clear in clearTeamStats (`$17136`, now a `jsr` + 12 nops after the `movem.l (sp)+,a1-a3`) clears the two team structs, then the log unless the caller is StartHL2 (`cmpi.l #$135D8,8(sp)`: past the two goalie words clearTeamStats pushes). smozROM's cleared the log for an intermission highlight too, and logged its goal. Three stars: a shot faced 900 / 1,170 (smozROM's 4,000 / 4,500: a goalie first star in all 11 MV games), and the check term (+`$102`) weighs 0 unless bodycheck counts are in (`$12302` = `4E71 4E71`), as +`$102` is penalty minutes otherwise. smozROM's versions read as on (`plusMinusOutdated`, `threeStarsOutdated`) and are replaced at any Apply; `applyHacks(..., true)` writes them, for the smozROM hash test | `hacks.ts` (`PLUS_MINUS_CODE`, `CLEAR_CODE`, `starsFor`), `tests/starsplusminus.test.ts` | Yes (here) |
| Real NHL season: rosters and ratings from a real season, All-Star teams, re-rate by name | `seasonbuilder.ts`, `RealSeasonPage.tsx`, `public/seasons/` | **Yes (18)** |
| Clockwise's sprite edit (`clockwiseSprites`, added 2026-11-20, MV-tested 2026-11-25; Looks and sound): Clockwise's IPS from the NHL94 forum, pixels only, 3,498 records in the sprite tiles (`$5DE91`-`$9E0FB`; Spritetiles is `$5DE84`, from addframe2's `addi.l #Spritetiles`), the IPS's five header records (title, checksum) left out. Each record alone: apply writes Clockwise's bytes only where the ROM has the original game's, remove writes the original back only where it has Clockwise's, anything else is the league's own art and stays; and every record in a sprite tile (32 bytes from `$5DE84`) holding such league art is left alone both ways (CDL Season 12's nets have, in tile 3886, a record equal to Clockwise's, which off turned original; MV 2026-11-21). Where a ROM had some of Clockwise's records before it went in (NHL2008, nhl94juiced, capitalism2), apply places a block `NOSECLW1` + one bit per record (set: had it before; 446 bytes) and remove keeps those, then erases the block; no block where none were. hackRom also takes head bleeding out and puts it back last at every apply, so other hacks' code doesn't move past it on the next apply. Detect: on when no record is original and one or more are Clockwise's, otherwise off (undefined only for a ROM too short); hackRom takes it out only when the ROM reads on, so a partly patched ROM keeps its part. League ROMs: GDL Season 4 has it all; CDL family 3,449 original / 1 patched / 48 own art; NHL2008, capitalism2, juiced 122 patched. No overlap with the fighting patch (its frames, frame table and the colours at `$9E6A4` lie elsewhere; tiles stay put), head bleeding (tiles at the ROM's end) or goalieBladeFix (HotList). NOSE4Web's additions in Clockwise's style (added 2026-11-20, worked out by Match Viewer with Clockwise's rule: tape = colours 13/14 to 2 at the blade end; eye = a grey face pixel with 5+ skin neighbours to 2), in and out with it, not part of its detection (a ROM made before them reads on and gets them at the next apply if it has any of them, `hasNoseTape`; one with none, Clockwise's own patch as GDL Season 4, gets them only when the edit is turned on: hackRom leaves the edit alone while it stays on there, 2026-11-23): (1) chaos's fight frames 846-869, 38 bytes in 28 records at the patch's fixed offsets `$9E7B4`-`$A0351`, per record, wherever the ROM has chaos's fight frames (`fightFrames`: the patch's frame bytes from `$9E726`, 7,390 bytes, but for the tape's and at most 32 others), so also where the patch was put in by chaos's own tool, whose builds fightState does not know (2026-11-26: GLHL, menu inside the patch at `$20915A`, OptFight still `$FFDF00`, menu code 22 bytes on); a second `clockwiseSprites` step right after `fighting` in hackRom (withoutFight restores the patch's originals, so the tape goes with it); fightState accepts the patch's or the tape's bytes there (`tapedBytes`). (2) The faceoff close-up FaceOffSprites, found from checkfo (`movea.l #anim,a2; adda.l 4(a2),a2; add.w d4,d4; move.w 2(a2,d4.w),d5`, unique; the tiles are loaded by two `movea.l #anim+8,a2` before DecompressGraphicsPlain at `$FB2C` and `$16D00`, never moved): anim +4 long = frames' offset, +8 count word (bit 15 = packed), tiles from +10. The tape is on the toe end of each centre's stick, stopping 2 pixels short of the toe in every frame (2026-11-26, after a league member found the tape to the toe looked broken as the blade moves: 23 records, 39 bytes changed). Plain (`$00B3`, CDL family at `$11EA88`): the 23 records at tiles + offset, per record. Packed (`$80B3`, retail `$A78AE`, stream ends exactly at the frames, `$A878A`): 46 changes to the packed stream (473 bytes), all or none, made by re-encoding at the same length only the stretches of ops around the changed bytes (an optimal parse of EA's ops, forward and backward copies, padded to the stretch's length; a backward copy only as far as the game's 256-byte ring still holds: d + 2(k-1) <= 256, as the game reads past it the bytes just written, which genesisunpack.ts now does too; the earlier tapes' streams broke this, and the game cleared 2 and 4 of their stick pixels: MV 2026-11-26), so the ROM keeps its size and comes back byte for byte; checked after writing by unpacking (`genesisunpack.ts`, a port of DecompressGraphics/DecompressBytecode; retail unpacks to CDL's plain tiles exactly). The first version (15dfee5, whole blades: 81 bytes in 27 records, packed 149 bytes in 29 runs, `FACEOFF_TAPE_FIRST` / `FACEOFF_PACKED_TAPE_FIRST`) and the second (88c8168, to the toe: 50 bytes in 22 records, packed 221 bytes in 19 runs, `FACEOFF_TAPE_TOE` / `FACEOFF_PACKED_TAPE_TOE`) are taken out first whenever the tape goes in or out, so older ROMs get the current tape. `clockwiseOutdated` (an earlier faceoff tape, or chaos's fight frames without the tape) shows the Hacks page's Put in the current version. Data in `tapedata.ts` | `clockwise.ts`, `clockwisedata.ts` (generated), `tapedata.ts`, `genesisunpack.ts`, `tests/clockwise.test.ts` | Yes (here) |
| Replay after a goal (`goalReplay`, built 2026-12-21 from Match Viewer's reading of ReplayMode; MV-passed 2026-12-21): after a goal the instant replay plays the last 220 records once, by itself; a new A, B, C or Start on any pad (3 and 4 only with 4-Way Play) stops it. Mark: a jsr over Goal .7's `btst #0,(gmode).w` at `$1481E` (`0838 0000 C2EA`; the code redoes it for the branch after) sets `$FFFD00` = `$4700` + both teams' goals once this one is counted (`$FFC6DA` + `$FFCA3E` + 1) only on Goal's normal path (not a penalty-shot or shootout goal, not in a highlight: gmode bit 4). Play drops a mark whose goals are not the score, and any mark in a shootout or Practice (gmode2 `$FFC2FA` bit 0): StartGame never clears it, so one left by a game quit in a goal's celebration would replay at the next game's first whistle, as in the first version (mark `$4752` alone, live 2026-12-21 to 2026-12-30, `GOAL_REPLAY_CODE_FIRST`, `goalReplayOutdated`; Match Viewer saw it after the console's Reset and after a demo ended with a button, as NHL 94's pause menu cannot quit a game in play; the second version MV-passed 2026-12-30). It goes with `replaydelay` `$A` and `sf2drec` as Goal has them. Play: a jsr over InProgress .4's `bclr #6,(BA_PS_flags).w` at `$123BC` (`08B8 0006 C2F2`): with the mark, Pausemode-style (window `$9100`/`$921C`, ReplayMode's own pieces, ReplayMap read from ReplayMode's operand at `$A006`), rewinds 220 records (buffer 458 = ~9.2 s), plays until done or a press, then Pausemode's ending (`sfhor`: ReloadRefHorTiles + SetHor, else ClrHor), window `$9100`/`$9200`, registers kept. 27 routine starts checked (`GOAL_REPLAY_AROUND`). Next to the fight misconduct's hook at `$123B2` (no overlap). No sound effects are replayed; the song goes on | `goalreplay68k.ts`, `docs/asm/goalreplay68k.asm`, `hacks.ts` (`goalReplay`), `tests/goalreplay.test.ts` | Yes (here) |
| Replay after a goal, SNES (`goalReplay`, an SNES hack, built 2026-12-30; MV-passed 2026-12-30 on five ROMs; known and kept: after an After Whistle fight the replay shows the fight, since recording goes on during it, and START held for more than about half a second skips the replay and then opens the pause menu): as on the Genesis, in every build (places found by code, addresses read from ReplayMode's own). Three places (retail offsets): Goal's `lda #$1E / sta replaydelay` (`$F735F`; the SA-1 runs it on those builds) marks the goal, `$4752`, with the goals there will be after it (not in a highlight, a shootout or on a penalty shot); InProgress_exit's `lda #gmpen / trb gmode` (`$F36B8`), with the mark and that score, and not in a shootout (shootoutmode `$1D81`; the first version, live 2026-12-30, lacked this test, so a mark left by a game quit after its first goal fit a shootout's first goal and it was replayed; the second version MV-passed 2026-12-30 on five ROMs), sets `$4753` and skips the exit's 16 other bytes for that step, so the replay comes before the faceoff's first step can end the period; Gameloop's `jsl demoread` (`$F85F4`) then plays it: suba4 back 264 frames' worth of records, ClrHor, then adda4 / SprSort / SpriteFrameStart / setvideo / SpriteFrameEnd a record, each for its frames (Vcount), `sf2replay` on, no sounds, until the last record or a new press on any of five pads; then the last record, rostnum and position (`$13C3`, `$0F43`, 12 each), Hpos, Vpos and timestep back, and ClrHor. updatereplay stops recording 30 steps after a goal, so the buffer (300 records) ends with it. RAM: `$7E:EFF4`-`$EFF7` (LoROM), `$40:A004`-`$A007` (SA-1). The shot map's search takes either form of Goal's code | `sneshacks.ts` (`goalReplayPlaces`), `tests/snesgoalreplay.test.ts` | Yes (here) |
| Replay after a goal, NHL '95 (`goalReplay` in `nhl95hacks.ts`, built 2026-12-30; MV-passed 2026-12-30 on five ROMs; known: after an overtime winner's replay the GOAL box with the scorer does not come back, and holding START only ends the replay): as in NHL 94, on NHL_95 and the WN95HL's ROMs (the same addresses). Mark: a jsr over Goal .6's `btst #0,(gmode).w` at `$8C382` (`0838 0000 BEF0`; penalty-shot and shootout goals branch past it), not in a highlight or in Practice (sflags9 bit 7): `replaydelay` `$A`, `sf2drec`, `$FFF820` = `$4752` and `$FFF822` = both teams' goals once it is counted, so a mark left by an ended game is dropped; the play drops any mark in Practice or a shootout (gmode2 `$FFBF00` bit 0), whose first goal could fit the score (as in Match Viewer's trial 1). Play: a jsr over InProgress .exit's `bclr #6,(BA_PS_flags).w` at `$894E0` (`08B8 0006 BEF8`), just after the overtime options' recount hook (`$894C6`-`$894D5`): ReplayMode's pieces without its sound driver restart, 220 records back (buffer 448, `$62` bytes each), any new A, B, C or Start on any pad ends it, then RestoreGameScreen as Pausemode's ending does; smallfontchars, sflags, disflags and registers kept. ReplayMap and ReplayIconMap are read from ReplayMode's operands (`$8D6FE`, `$8D70E`). ReadJoy4 is at `$7A50C` | `goalreplay95.ts`, `docs/asm/goalreplay95.asm`, `nhl95hacks.ts` (`REPLAY_*`), `tests/nhl95goalreplay.test.ts` | Yes (here) |
| Practice mode (`practiceMode`, built 2026-12-21 with Match Viewer's map of the shootout and menu; versions 1 and 2 MV-passed 2026-12-21; version 3 of 2026-12-22 awaits MV): Play Mode 5, "Practice", an endless shootout in which the home team always shoots, its 5 shooters in turn (`homeshootnum` `$FFD586` wraps at 5); One - Home shoots, One - Visitor plays goal, Two - Head to Head. Menu: every `cmpi.w #4,(OptPlayMode).w` (`0C78 0004 D048`) in the menu, UpdatePlayoffLevel, TeamIcons and EncodePW is followed by `beq.w` (made `bge.w`, 16 sites) or `bne.w` (made `blt.w`, 8 sites; list `PRACTICE_FLIPS`), so 5 acts as 4 and never as a playoff mode; both OptionLimits tables' first word 5 -> 6, found through `genesisOptionLimits` (the fighting patch points them at its menu's copies, so Practice goes in after fighting; the patch's change at `$F7562` holds the `$F757A` flip, skipped in `fight.ts` SKIPPED). ChangeOption: a jsr at `$F7952` (`3038 D048 D042`) to the code's own save/restore (`OptUserRec`/`OptPen`/`OptLine` saved going from a game mode into 4-5, put back coming out, kept between them), `$F7958` `6A00 0006` -> `6000 0020`, `$F7990` `6600 0014` -> `6000 0014`. The values print: Practice's line 0 text by a JMP over `jmp print` at `$F7BF4`. SetupStart: `$F8480`'s `bne` made `blt`, so 4 and 5 both take the shootout path (`move.w #0,(OptPlayMode).w` at `$F848A`; mode 0, gmode2 bit 0). Version 3 (2026-12-22): the jsr is at `$F847A` (`31F8 D048 D074`, `move.w (OptPlayMode).w,(TempOptPlayMode).w`, which every mode passes; the code does that move itself) and clears `$FFFD02` at every game start, setting it to `$5052` only for Practice (with One - Visitor also clearing both goalie modes, `$FFD05A`/`$FFD05C`, so the person plays goal); End Practice clears it too. Versions 1 and 2 hooked `$F848A`, reached only by modes 4 and 5, so a season game's shootout (season ties, through `$F3DC`) after a practice in the same session ran as an endless practice; they are read as on and replaced (`PRACTICE_VERSIONS`). Counting: a jsr over EndPenaltyShotPlay's `jsr (CountShootoutGoals).l` at `$F3DC` (the NHL shootout hooks CountShootoutGoals' first test at `$FC51A`): in Practice only the next shooter, no rounds, no end. Pause: Pausemode's `movea.l #PauseMenuItems,a0` at `$7D2E` becomes a jsr picking, in Practice, a copy of the ROM's list (after the code, `genesisMenuList`) with "  End Practice    " added, whose handler turns the window off, clears `sfpz` and jumps to ExitToOpening (`$172E4`); the original list address is kept in the code's last long (`PRACTICE_ORIG_LIST`) for remove. RAM `$FFFD00`/`$FFFD02`: below the stack, unwritten in MV's recordings. Opening2 clears `$FFB000`-`$FFD03E`, not OptPlayMode, so Practice stays chosen | `practice68k.ts`, `docs/asm/practice68k.asm`, `hacks.ts` (`practiceMode`), `fight.ts` (SKIPPED), `tests/practice.test.ts` | Yes (here) |
| Practice mode, SNES (`practiceMode`, an SNES hack, built 2026-12-30; MV-passed 2026-12-30 on five ROMs, with 112 goals in a row on each; known: the game shows a score's last two digits only, and a normal Shootout left with Exit Game turns Line Changes off, as in the original game): the same idea with nothing in the menu's tables moved. OptPlayMode stays 4 (Shootout) and Practice is a mark, `$5052` at `$7E:EFF8` (LoROM) or `$40:A008` (SA-1), which means nothing in any other mode (a season game's shootout has mode 0). One block of code, three hooks, all found by code in every build: (1) PlayShootout's `A9 0100 8D shootoutround 64 A9` before its loop (after Pausemode; retail `$4849`), 8 bytes to a jsl and nops: with the mark, an endless loop of `jsl .t1` with a2 0, a1 2, shootoutdecider 0 and shootoutround 1-5 round and round, goaliemode2 (`$1C92`) set to 1 so the visitors' pad has the goalie; else the three instructions and back, so the three-round shootout's own change just after it still holds. (2) setoptions' `A5 B1 97 91` (lda d3 / sta [a2],y, after the step d2 is wrapped; retail `$EA91A`): stepping line 0, Practice comes between 4 and 0 both ways, and any other step clears the mark. (3) setoptions' `jsl print` of a value (retail `$EAA50`): line 0 with mode 4 and the mark prints "Practice". The game's own pause menu leaves it: Exit Game goes to Opening2, which resets the stack. PlayShootout sets OptLine 0 and puts it back only at its own end, so the loop reads the pushed setting (4,s) into `$7E:EFFA` / `$40:A00A` (+`$5060`) and hook 2 puts it back when the setup screen is next drawn. ScoreSum stops at 100 goals by itself. The shootout injuries option's search for PlayShootout's `jsl StartGame_go` takes either form of hook 1's place | `sneshacks.ts` (`practicePlaces`), `tests/snespractice.test.ts` | Yes (here) |
| Line Changes kept after a shootout, SNES (`shootoutLinesFix`, an SNES hack, among the recommended fixes, built 2026-12-30; MV-passed 2026-12-30 on four ROMs; the kept word survives a reset, but the game's start-up code clears it within 17 frames, before Game Setup): retail's PlayShootout pushes OptLine, sets it 0 and pulls it only at its own end, so a shootout left early left Line Changes Off. Its `A9 0000 8F OptLine` (retail `$4821`) becomes a jsl and 3 nops to code that also keeps the setting +`$5060` at `$7E:EFFA` / `$40:A00A` (the practice mode's word, same value). The two `jml Opening2` that leave a game early, PauseExitGame's (retail `$FE75A`) and demoread's (any button while no pad plays), go by code that puts it back where shootoutmode (`$1D81`) is on. Not done in Opening2 itself, which power-on also runs | `sneshacks.ts` (`shootoutLinesPlaces`), `tests/snesshootoutlines.test.ts` | Yes (here) |

### NHL '94 SNES

| Feature | NOSE4Web files | Documented here? |
|---|---|---|
| Skip the EA intro (`skipEaIntro`; changed 2026-12-25 after Match Viewer's finding, MV-confirmed in the game the same day: 60B7094B, DBDBDCC2, 3D6507F5; title about 5 s after power-on instead of 18, Game Setup identical, the pucks' paths differ as the logo's loop draws random numbers too): the logo's routine (original game `$9F:F436`, called at `$9F:8289`; `$F552` / `$F57C` in the SA-1 builds) sets up the screen and font, which the title needs, then draws the logo from its `jsr` at +$37; that `jsr` ($20) becomes `rtl` ($6B). The earlier version took the call out (`EA EA EA EA`), which garbles the title's text unless the flying pucks are skipped too; still read as on, and replaced when asked | `sneshacks.ts` (`eaIntro`), `tests/snesintro.test.ts` | Yes, this row |
| Rosters, lines, team names, ratings, colours, settings, menu, rink | `snesteam.ts`, `snessettings.ts`, `snesmenu.ts`, `snesrink.ts`, `snesplacenames.ts`. The banner names (TeamPlaceNames: a word address a team, then the names) have 261 bytes at file $E1681 in the original game, all used; the bank's free room is the rosters'. Since 2026-12-31 names never go into the teams' main room (before, names grown after the rosters had overflowed were written there and then over), and where they do not fit, teams with the same name (the two New Yorks) share one copy. MV-confirmed in the game 2026-12-31 (107723BE): the three routines that read the names all go through the pointers, so names can move within the space | No |
| Logos, centre ice logos, name blocks, photos, score logos | `snespictures.ts`, `huffman.ts`, `lz.ts`, `snesblock*.ts`, `snesphotos.ts`, `snesscore*.ts` | No |
| Songs and team songs | `snesmusic.ts`, `snessongs.ts` | No |
| Game music (title, menu, playoff): play on the real samples (browser preview, not game-tested), export | `snesmusic.ts` (`SNES_GAME_MUSIC`, `readSnesMusic`, `snesMusicToMidi`), `snesaudio.ts`, `snesplayer.ts` | **Yes (14)** |
| Giveaways and takeaways, the pass at the net | `sneshacks.ts` (`gtEnv`, `gtCode`, `giveawayPlaces`) | **Yes (16)** |
| Hacks, fighting (McMarkis) | `sneshacks.ts`, `snesfight.ts`, `snesfightdata.ts` | No |
| Fights: a fighter a pad already has keeps it (McMarkis's 6bad7565; added 2026-12-03, MV-confirmed in the game the same day, 2BAC6485: four fights each with pads 1 and 3 against 2 and 4, pads 1 and 2 on one team, and one pad a team; a teammate who picks up the puck just before the fight still takes the pad, as the game always does, and the fighter then goes to the first pad): F_givepad (the fight block's `$C56A`, 46 bytes) gave each fighter to the first pad of their team (cont1team `$1C84`), taking them from pad 3 or 4, or from pad 2 with both pads on one team. Now `lda playerpad,x ($19D4) / bpl rts` comes first, in the same room (`GIVE_PAD`). The block before it is recognised as an earlier version (`OLDER`, `vaultVersions`), also with the injury risk chained on the fights | `snesfight.ts`, `tests/snesfightpads.test.ts` | No |
| Real NHL season (as on the Genesis) | `seasonbuilder.ts`, `RealSeasonPage.tsx` | **Yes (18)** |
| Fighting penalty time and McMarkis's fight pairing (`fightTime`; `fightTimePlaces`, `syncFightPairing`): InProgress's `clc / adc d0 / tay` (after `lda a2 / beq / lda #$34`) becomes a jsl to code that, for penalties $2A and $2C, puts the set time ORed with $2000 into d2. McMarkis's FightCoincidental (in his 2 MB and SA-1 builds and NOSE4Web's 1 MB fights) pairs the two fighters' majors only at a box time of exactly 5:00: `lda d2 / cmp #$212C / bne / phx / sty / ldx #$34`, then `and #$07FF / cmp #$012C / beq`. After every apply, `syncFightPairing` works out a fight's time: the fight time if it is on, else the fight's minutes in the ROM's penalty list (the SNES World Cup league's are 2) x the penalty time's seconds a minute. At 5:00 the routine is McMarkis's. At any other time its first 54 bytes become NOSE4Web's form (`snesfightpairing.ts`, 2026-12-03, MV-confirmed the same day: 24 fights in 288 runs on two ROMs), which tests the penalty, `lda [a0] / and #$00FF / sec / sbc #$2A / cmp #3 / bcs rtl`, and looks in the other team's tmpdst for d2's time, `lda tmpdst,x / eor d2 / and #$C7FF / beq`; its second part, from offset 54, marks the two as before. To 3 December 2026 NOSE4Web only changed the two times, so with 2-minute fights two minors, one a team, at one whistle paired too (5 on 5, not 4 on 4); any apply replaces that. InProgress takes the last called first, so the fighters come before an instigator, called before them. In SA-1 builds work RAM is in BW-RAM, bank `$40` (McMarkis's fightinj at `$40:E74E`): search there, not `$7E` | `sneshacks.ts` | Yes (here) |
| Blocked shots: counts, Game Stats row, Player Stats page (`blockedShots`, `blockedShotsShown`, `blockedShotPages`; added 2026-11-20, tested in the game by MV 2026-11-20) | `sneshacks.ts` (`blockedShotsPlaces`, `blockedShotsShownPlaces`, `blkPagePlaces`) | **Yes (17)** |
| Fights 4 on 4 (`fightsFour`; added 2026-12-03 at the user's request; Match Viewer, in the game the same day, 75 fights in 1,485 runs: 430 of 432 goals and the player counts right, the rest the original's own (a delayed penalty pending, a player called twice before one whistle); those runs had a substitute for hurt fighters on the SNES too, and their SNES "line change" cases never started a change in play, so do not count (Match Viewer's correction). Then with real line changes, a player on the ice twice: World Cup 77CE524F 0 of 84 runs, SNES 0EC9BD99 0 of 144, Genesis 427A9351 0 of 165 (7 of 150 before the fix below), NHL '95 861134E3 0 of 150; the SNES last shift ends at a line change 2 to 8 game seconds after they come out (24 of 33) or the next whistle (9), typically 11 to 16 game seconds, 39 at most; a change 1 second after misses them. Two rare leftovers: SNES, a second line change starting on the exact frame the hurt fighter steps off at the first can give one extra shift (7 of 18 fights when aimed at, never a frame or two either side); Genesis, in 1 of 165 runs no substitute came out, so the team was a skater short for about 21 game seconds, to the next whistle): each team a skater short while its fighter sits, at any length of fight. SNES (McMarkis's builds' fights and NOSE4Web's): FightCoincidental's `bne` after `lda d2 / cmp #time` becomes `bra` (file `$1C3659` on the 2 MB and SA-1 builds; with fights not 5:00, the `bcs` at `$1C3660`, see the fight pairing above), so no two are paired. A player hurt in the fight (`fightinj`) comes out for one last shift, at the user's request (2026-12-03; a substitute came out for them in the first versions): releasepl puts them on the ice as anyone, and FightInjuredKeep, the same frame, makes their tmpdst `$FFFC`, so the next setpersonel (a line change or faceoff) takes them off for good; one let out by a goal is out at once, and one who takes another penalty in that shift serves it and has one shift more. This is the fights' own code: a ROM whose short fights never paired (the World Cup league's) does the same without the option. NHL 94 Genesis: the pairing's `bcc.s` a `bra.s` (`$12292`: `6406` -> `6006`); InProgress_ap's test of bit 12 (`$123FA`, `0832 0004 0066 6600 000C` -> `343C 07FF C472 0066 670A`) so a hurt fighter counts until their time has run out; updatepentime_ut's `move.w #$1000,tmpdst` (`$1297E`) a `jsr` to code that does the same with the substitute (SetPlList `$15832`, releasepl `$129D2`, PlList `$CF14`). The substitute is no one a line change is bringing on already (`newpnum` of one of the team's six objects from `tmsort`): they are on the bench until the other player is at the door, and were on the ice twice (Match Viewer, 1 of 15 Genesis runs with a change 3 seconds before the time ended). All three: PenGoalStuff let out the first non-coincidental player of the box list, in the order they went in, and a fighter goes in before the teammate serving the instigator's minor (InProgress takes the last called first), so with 5-minute fights a goal let out the fighter and the instigating team later had a power play; with the option, the one with the least time left (the first at the same time). SNES: the loop's `ldy a0 / lda tmboxlist,y` (file `$F39ED` retail, `$F3A4D` SA-1) becomes `jsl` / nop; NHL 94 `$1286C`, NHL '95 `$8C65C`: `4242 1418 6B00 002C` -> `jsr` / `6B2A`, the code of `fourGoalCode`. All three, with three in the box: two penalties run at once and the third waits, but updatepentime let a skater out whenever the second one's time ended, even alone (a minor behind a 5-minute fighter), and PenGoalStuff always added one, so a team with two still off played one short until the next penalty whistle (Match Viewer found the first); with the option, a skater only where tmap is less than the recount (6 less those serving, not under 4) would make it. NHL 94 `$12952` and `$1288A`, NHL '95 `$895F0` and `$8C67A` (`FOUR_OWED`, `fourGoalOwedCode`); SNES the `jsl releasepl` in updatepentime (file `$F4018` retail, `$F4080` SA-1) and the goal's `ldy a1 / lda tmap,y` (46 bytes after its first place). NHL 94, a hurt fighter ($1000 and time left): a goal lets them out like anyone (out for the game, `andi.w #$1000` at `$12874`), and the power play clock counts their time (GetLowestPen, `$12A3E` and `$12A68`), where `fightpairing.ts`'s 5-on-5 versions pass over them. NHL '95: the goal, the three-in-the-box places and the pairing (`$893AC`), as its fights injure no one; its pairing by the penalty at other than 5 minutes is also new (`syncFightPairing95`) | `sneshacks.ts` (`fightsFourPlaces`), `hacks.ts` (`fightsFour`), `fightpairing.ts`, `tests/fightsfour.test.ts` | **Yes (9, Fights 4 on 4)** |
| Fight momentum (`fightMomentum`; added 2026-11-20, tested in the game by MV 2026-11-20): with NOSE4Web's fights or McMarkis's builds' own | `sneshacks.ts` (`fightMomentumPlaces`, `fmCode`), `snesfight.ts` (momentum site skipped) | **Yes (9, Fight momentum)** |
| Computer centres' defence: the SNES code is right at both ends, no option | (none) | **Yes (9)** |
| Late checks start fights (`lateCheckFights`, SNES; added 2026-12-04, tested in the game by Match Viewer the same day), with instigator amounts 3-5 by the clock: in the section on late checks | `sneshacks.ts` (`lateCheckPlaces`, `lateCode`), `tests/sneslatefights.test.ts` | **Yes (9, Late checks start fights)** |
| Instigator penalties (`instigator`, SNES; added 2026-12-03; Match Viewer, in the game the same day: every 681 of 681 fights, never 0 of 632, the patch's rule 0 of 234 on 1 MB, 106 of 494 on 2 MB, 131 of 480 on SA-1; always the first teammate who can, never two): an amount, 0 as in the fights, 1 every fight, 2 never. The 1 MB game's check animations are `$F27A` shoulder left, `$F2AC` shoulder right, `$F2DE` hip left, `$F310` hip right; NOSE4Web's fights test `$F27A` / `$F310` for a shoulder check (the patch's slip, left as it is: a check locks its player, and checkfight wants both fighters unlocked, so hardly any fight starts in one), and the code for every fight tests `$F27A` / `$F2AC` (corrected 2026-12-04). McMarkis's 2 MB and SA-1 builds, SetInstigator (`lda.l OptPen / beq .rtl`; a fighter in a shoulder check gives their team the minor; else `lda #4 / jsl randoma / cmp #0 / bne .rtl`, 1 in 4, the more willing one's team): every = the `bne` (`d03f`) to NOPs, never = the `beq` (`f065`) to `bra`. NOSE4Web's 1 MB fights, F_SetInst (called for each fighter in turn; only X in a shoulder check, no 1 in 4): never = `lda SPA,x` to `bra .rts` (`804f`), every = its `lda / cmp` (6 bytes) to `jsl` / `bra .rts`, the code in bank `$9B` or `$80` doing as SetInstigator without the roll, out with penalties off or a `$2E` in PenBuf already, then AddPenalty2 (`$9E:B88A`) for the first teammate on the ice, not a goalie, hurt or with a penalty. The 6 bytes are not compared by snesfight.ts (`ONCE_SITES`) | `sneshacks.ts` (`instigatorPlaces`, `instigatorCode`), `tests/snesfightoptions.test.ts` | Yes (Genesis: section on late checks) |
| Fight injuries (`fightInjuries`, SNES; added 2026-12-03; Match Viewer, in the game the same day, with Checking held at 60 so that the loser is always hurt in the patch: 267 of 268 fights with a winner, half 136 of 287, a quarter 86 of 363, never 0 of 322): an amount, 0 as in the fights, 1 half, 2 a quarter, 3 never. FightFall hurts the loser when random(60) is at most the winner's Checking in play (low to high 0-15): the range `lda #$3C` becomes `$78` or `$F0`; never = the branches to the injury out (`f0059003` to 4 NOPs in McMarkis's builds, `f0021031` to 2 NOPs / `bra` in NOSE4Web's fights) | `sneshacks.ts` (`fightInjuryPlaces`), the same tests | Yes (Genesis: its own section) |
| B-checks with penalties off (`bCheckPenaltiesOff`, SNES, among the recommended fixes; added 2026-12-03; Match Viewer, in the game the same day: 58 to 60 of 60 trip at every rating, against 1, 19 and 42 of 60 at low, even and high Checking without it; with penalties on the work RAM is the same): Bcheck's `lda.l OptPen / bne .1` (`d019`, `$F3C38` in the original game) becomes `bra` (`8019`), so a person's B-check skips the Checking against Agility roll with penalties off too. Found by its code, once in every build | `sneshacks.ts` (`RELOCATED.bCheckPenaltiesOff`), the same tests | Yes (Genesis: `bCheckPenaltiesOff`) |
| Penalty freeze fix (`penaltyFreezeFix`, an SNES hack, among the recommended fixes; added 2026-12-03 from Match Viewer's report of a game stopped for good on the World Cup ROM 2E8759F1; MV-confirmed: play goes on from all 11 saved states; 70 whole computer games finished, with fights, penalties, breakaways and goals a game as before; a goal with a penalty waiting on each team, the scoring team's called first, no fight, froze the original game 24 of 24 times and the fixed ROMs 0 of 64, and the other order, one penalty or none froze nothing; a goal as a fight is called froze 15 of 29 before and 0 of 26 after. Left as it is: an SNES goal just after the call voids only the scored-on team's fighter's penalty, so the scoring team plays a skater short. Genesis: no freeze, a goal 1 to 4 frames after the call counts and wipes out both fighters' penalties; NHL '95: no freeze, no goal counted once a fight is called): a goal makes the scored-on team's unserved PenBuf entries voids (`$0034`, PenGoalStuff; the Genesis has none, its goal clears PenBuf or leaves it). InProgress takes the last entry: after the goal's (`$0E`), with an entry of the scoring team before the void (`002A 0034 000E`), the void is last, has no `$8000`, and is taken as object 0 still on the ice, every frame. Possible in the original game with a penalty waiting on each team; a fight calls one on each in its first step, before Stop4Pen stops the clock in the next, and the puck's own step (checkgoal, Goal) comes after the players'. Goal also puts assscore (8) over the fighter's afight (`$1D`) and freezewindow moves the fight spot. Two places: InProgress's `tay / lda position,y` (`$F34E8` in the original game) becomes `jsl` to code giving `$FFFF` for a void, so its `bmi` clears it; the fight check's `ora / ora` of the modes before its `bne` out (NOSE4Web's block, which snesfight.ts does not compare there, or McMarkis's checkfight) becomes `jsl` / nops to code that goes out too with the puck within 32 of the middle and 244 to 283 up or down the rink (nets at 268). In bank `$9B` or `$80`. With no fights in the ROM only the first; it comes out while NOSE4Web's fights change and goes back | `sneshacks.ts` (`penaltyFreezePlaces`), `tests/snespenaltyfreeze.test.ts` | Yes (here) |
| Line changes after a penalty shot (`penShotLineFix`, an SNES hack, not among the recommended fixes; added 2026-12-04 from Match Viewer's World Cup report (77CE524F, and 2E8759F1 on 30 November): after a penalty shot, nobody got the line box until the next whistle; MV-confirmed 2026-12-05: the box at the faceoff after the shot 11 of 11, 12 of 12 and 11 of 11 on the original + fix, the SA-1 + fix and the World Cup file C9286066, goals and misses, either team shooting, never before or during the shot; 0 of 12 on both controls): puckfaceoff (`.t2xx`) skips the line boxes and the computer's line while `lda penshot / ora penshotlive` is not 0. SetupPenaltyShot sets `penshotlive` (`$1E9D`) and only puckfaceoff's `.9` clears it, so at the faceoff after the shot (EndPenaltyShotPlay has cleared `penshot`, `$1E9B`) the box was skipped again. The `ora` becomes three nops (`$FB3CF` in the original game; found by `ad9b1e 0d9d1e f003 4c`, the variables moved as the build has them). puckfaceoff2's own test of the two (the faceoff window's line names, `bne`) runs after `.9` and is left alone. The Genesis has no `penshotlive`. Same report: the L+R goalie pull (`manualPullGoalie`) plays sound 5, the beep updatepwrplay plays in a power play's last 5 seconds; the user chose to keep it (2026-12-04) | `sneshacks.ts` (`penShotLinePlaces`), `tests/snespenshotlines.test.ts` | Yes (here) |
| Stars fix for teams of 26 (`starsFullTeamFix`, an SNES hack, among the recommended fixes (the user, 2026-12-05); added 2026-12-05 from a World Cup game, Canada 5 Russia 2 with all three stars Russians (Russia and Slovakia have 26 players there; also the 10-0 game of 2026-11-21, by MV's reading); MV-confirmed 2026-12-05: the same seeded games on C9286066 and A5A4B030, Slovakia or Russia at home: without the fix every star the home team's, even in 0-1 and 1-4 losses; with it the formula's top three of all 52 slots every game; USA (25) at home the same stars on both): ShowThreeStars scores X 0-25 (home), then 26-51 (visitors). Its `.16` after each player: `plx / inx / lda starplayerend / cmp #$1A / bpl .1xxx / cpx #$1A / bmi .1xxx`, then GetPlayerCount for the visitors and `starplayerend` = their count + 26. Until the switch `starplayerend` (`$1E21`) is the home count, so with 26 home players the `bpl` skips it: no visitor is scored and all three stars are the home team's, whatever the score. The `lda / cmp / bpl` (8 bytes, from `$E1E90` in the original game) become nops and the `bmi` a `bne` (same target): the switch is made when X is 26. Same bytes in every build (the variable moved as the build has it). NOSE4Web's `threeStars` changes only `.17`, the scoring. The Genesis scores each team separately (CalcTeamStarScores) and has no such limit | `sneshacks.ts` (`starsFullTeamPlaces`), `tests/snesstars26.test.ts` | Yes (here) |
| Timeouts rest both teams (`timeoutBothTeams`, an SNES hack, the commissioner's choice 2026-12-08, among the recommended fixes; MV-confirmed 2026-12-09 on retail, nhl94_2026 and World Cup: all 52 players to $1000 whichever team calls it, injured/out keep tmpdst, nothing else changes): the Genesis games' TimeoutMenu (94 `stats94.asm`, '95 `pause95.asm`) calls RestoreTeamEnergy for the home team, then the visitors; the SNES TimeoutMenu (`$9F:E431` retail) calls `reenergizeteam` only for a2, the team that called it. Both give every player `tmpde` `$1000` (injured ones too; neither moves anyone, as each routine's skip or bench test needs two `tmpdst` values at once) and allow one timeout a team a game (Genesis `tmftimeout`, SNES `tmtimeouts` `$17E2`). After `ldy a2 / lda tmtimeouts,y / dec / bmi / sta tmtimeouts,y` (pattern `a4(..)b9(....)3a30..99(....)22......a5`, the tmtimeouts word as the build has it; a2 `$91` in every build), the `jsl reenergizeteam` becomes a jsl to `lda a2 / pha / stz a2 / jsl reenergizeteam / lda #2 / sta a2 / jsl reenergizeteam / pla / sta a2 / rtl` (22 bytes): TimeoutMenu reads a2 after. Found in the original game, Classic, SDL16, McMarkis's 2 MB and SA-1 builds and the World Cup ROM | `sneshacks.ts` (`timeoutPlaces`), `tests/snestimeout.test.ts` | Yes (here) |
| Computer goalie save fix (SA-1) (`sa1GoalieFix`, an SNES hack, among the recommended fixes; added 2026-12-03 from McMarkis's 7afcd305; MV-confirmed the same day: of 480 pucks a ROM, 119 or 120 of every 120 moving right were placed at the boards before, and every crossing is within 5 units of retail after; whole computer games, 30 a ROM: save moves on shots moving right retail 96%, before 0%, after 93 to 94%, moving left 93 to 96% throughout; goals a game, each +- about 0.3: retail 3.53, SA-1 2.17, with the timing fixes 2.50, with this 2.97, with both 2.67, with McMarkis's own fix 2.67, so the fault did not add goals; over 100 games retail 3.17 +- 0.16 and with both 2.92 +- 0.15 (the 70 new ones 3.01 and 3.03), so no gap shown. Breakaways and penalties were also counted higher than retail's (3.99 against 2.69, 3.71 against 2.74), but the SA-1's games were longer: for equal playing time the breakaways are within chance (see sixtyFpsFixes, part 9). MV's earlier SA-1 counts of goals, saves and one-timers were affected by the fault, those of steals, checks, penalties, energy and animations not): the SA-1 builds' SA1Mul16U (`jsr SA1MulU16 / sta r2 / stx r2+2 / ply / rtl`, bank $A0; file `$1025A8` in nhl94snes_SA1, SA1_Original and the World Cup ROMs, `$102CB5` nhl94_2026, `$1025CC` SA1_60fps_league, `$102CDB` his build of 2026-12-02) leaves the product's low word in A, where Mul16U leaves the high word, carry clear. Only pucknorm's goal line crossing uses A (`jsl Mul16XS / adc puckx`, into puckcross): for a puck moving right it came out far wide (the +-136 clamp), so assgoalie made no save animation and did not move across. McMarkis, 4 games each, saves tried on shots that reached the computer goalie: retail 75%, before 33%, after 88%. In every SA-1 build from 2026-10-19 to 2026-12-02. The `sta r2 / stx r2+2` becomes `jsl` to `85 08 86 0A 8A 18 6B` (with `txa / clc`). Not offered on other builds, or with his own `8A 18` in place | `sneshacks.ts` (`sa1GoaliePlaces`, `ownSa1Goalie`), `tests/snessa1goalie.test.ts` | Yes (here) |
| Open net shot fix (tested in the game 2026-11-19: 37 open-net computer shots replayed, aim 0 -> 8, over the bar 1 -> 0, goals 12 -> 14): shotdiradj (`$9E:DFF7`, aims computer shots only) does `ldx a3 / stz d0` at `$9E:E094` (`A6 95 64 A5`) before its sightline test, so an open net gets aim 0 (high middle); jsl to `A6 95 A9 0800 85 A5 6B` sets 8 | `sneshacks.ts` (`openNetPlaces`), `tests/snesopennet.test.ts` | Yes (here) |
| Real-time clock (`realTime`, added 2026-11-19; MV-tested 2026-11-20: minors 119-120 clock seconds, power-play time and time on ice in clock seconds, penalty shots and the shootout start at 2500): Gameloop (`$9F:85B4`) and the highlights' copy (SaveRegsStartHL2, `$9F:9051`) take `sec / sbc #$0AAA` from gameclock+2 each frame (24 frames a game second); real time makes both `#$0444` (60 frames). Box time is in game-clock seconds, so it follows; the penalty shot's 1000-frame pstimer is left as is. Found by pattern `ad....f0..ad....38e9....8d....b0..ce....` (exactly 2) | `sneshacks.ts` (`RELOCATED.realTime`), `tests/snesrules.test.ts` | Yes (here) Also (2026-11-20, from MV play): updatepentime's own penalty second, `adc #$0018` reloading Penaltytimer (retail file `0xF3F66`; pattern `ad(....)38e5..8d(....)10..69..008d(....)a92000`, same address thrice), becomes `$3C`; the same tick counts attack-zone, power-play and time-on-ice seconds. A ROM with only the clock bytes (the first version) reads on as an earlier version and is updated. And the penalty shot limit: SetupPenaltyShot's `lda #1000 / sta pstimer` (retail file `0xFB062`, pattern `a901008d....a9....8d....22......6b`) becomes 2500, as the Genesis's game-time limit grows 2.5x. Each later place, missing where the clock is in, reads as an earlier version. |
| No icing (`noIcing`, added 2026-11-19, MV-tested 2026-11-26; Genesis TheTome): a2touchpuck arms icing at its end with `lda #ifok / tsb iflags / rtl` (`$9E:C5E9`, `A9 0400 0C F10C 6B`); `A9 0000` arms nothing, so PuckIChk, updateplayers' wave-off and assgoalie never see icing. No NEEDS/EXCLUDES with `creaseIcing` / `hybridIcing` (as on the Genesis): they simply have nothing to do | `sneshacks.ts` (`RELOCATED.noIcing`), `tests/snesrules.test.ts` | Yes (here) |
| Three stars (`threeStars`, SnesAmount 0 original / 1 improved for line changes off / 2 for on; MV-tested 2026-11-20 at 900 / 1170: goalie first star 9 of 20, as the original): the SNES has its own Stars of the Game box (ShowThreeStars, bank `$9C`, called from InProgress for one entry of its penalty list, record `$D434`); its `.17` (`$9C:9EC5` retail, `jsl`'d once per player, X 0-51) scores one player. Its first 5 bytes `64 91 A9 0200` (stz a2 / lda #2) become `22 llllll 6B` (jsl new code / rtl). The new code redoes .17 with the Genesis option's weights (hacks.ts `starsCode`): margin; skater: .17's overtime-winner bonus `$B71B0`, goals, assists, shots, checks given (NOSE4Web's bodycheck counts `$168E+s`,x, or the 2 MB builds' own pchf `lda.l`,x, found from ClearPlayerChecks); goalie (X below stargoalieend) only with a shot faced: (shots - 1 if behind) x SA + assists x A/2 + shutout bonus when he and his team let in none, else - GA x 11000; then .17's .3xx packing, rtl. Mul16U (A x X into r2) is the game's, read from .17. Works on all six test ROMs | `sneshacks.ts` (`threeStarsPlaces`, `SNES_STAR_TEXTS`), `tests/snesthreestars.test.ts` (65816 interpreter vs the Genesis formula) | Yes (here) 2026-11-20 (MV play: a goalie first star in all 28 games with the Genesis weights): a shot faced weighed 1500 / 1700 (MV: goalie first star 16 of 20); MV rescored those games (800 matches the original's share, 1000 a little more), so it now weighs 900 (choice 1) / 1170 (choice 2); code with 4000 / 4500 or 1500 / 1700 reads as an earlier version. |
| Goalie settings (`goalieHold`, `goalieWidth`, `goalieOut`, `goalieLine`; added 2026-11-19; hold, width and out MV-tested 2026-11-20; Genesis `goalieDelay` not ported, the SNES has its own goalie button). Hold: puckglue's `lda #$008C / sta temp5,y` (`$9E:9AD9`; a dive catch gets 5) is the frames; 0 (no whistle) hooks assgoalie .15 `BD 8310 38 E5C1` (`$9E:D4A0`, lda temp5,x / sec / sbc d7) with a jsl to code that skips the countdown for a person's goalie (playerpad,x >= 0) while temp5 > 5, so the whistle line (stz temp5) and dive catches still whistle; the computer's counts as before. Line: `cmp #$00BB / bpl / cmp #$FF45 / bmi` (`$9E:D488`, +-187; holding nearer centre is whistled at once), at most 210 because a computer goalie reaching it is always 211+ out. Range: assgoalie .2's box (x within 48 of the middle, depth >= 228) clears goalieflags bit 1; with it set a person's goalie without the puck has no pad control (doinput .13) and is skated back to his net. `BD 550D C9 D0FF` (`$9E:D368`) and `85 00 C9 E400` (`$9E:D381`) become jsls to code that uses the new width / distance only for a person's goalie (the computer's reads the bit for saves); assgoalietopuck's copy (computer only) untouched. Found by code patterns (`goalieEnv`); works on all six test ROMs, SA-1 RAM read from the code. goaliePoke's puckglue pattern now wildcards the 140 | `sneshacks.ts` (`goalieEnv`, `goalieHoldPlaces`, `goalieWidthPlaces`, `goalieOutPlaces`, `goalieLinePlaces`), `tests/snesgoalies.test.ts` | Yes (here) MV play (2026-11-20): the range can only shrink, as updateplayers also clamps every goalie without the puck to x within 43 and depth 229+ (cmp #$FFD5 / #$002C, #$00E5 / #$FF1B), so ranges are width 0-48 and distance 228-255. A non-zero hold time changes the computer's goalie too (keeps it ~250 frames at 300). |
| Posts for the right team (`postsFix`, added 2026-11-21; MV-tested 2026-11-21: 18 posts in 6 computer games on LoROM 2 MB and SA-1, all to the shooter's team on a shot, to the toucher's after a touch; McMarkis's 2 MB builds only, elsewhere `notOffered`): those builds count posts (tmposts `$7E:E7F0` / SA-1 `$40:E7F0`) in PostCount, from checkgoal's post branch (the post sound). It credits lastplayer's team (`ldx lastplayer / cpx #$0018 / bcs / lda pfteam,x`), but lastplayer (`$0CF3` / `$6CF3`) holds a player number (stored after lsr a), not an offset, so it read the player at half the number (MV: all of Finland's posts went to the Czechs). The ldx / cpx (6 bytes) becomes `jsl` + 2 nop to `lda lastplayer / asl a / tax / cpx #$0018 / rtl`. Pattern `ad....d020da` + `ae....e01800` + `b016bd....f005a20200`; found in nhl94snes_2026, nhl94_2026 and the SA-1 builds. A puck off the net's side or back is no post in the game (no post branch) and stays uncounted | `sneshacks.ts` (`RELOCATED.postsFix`), `tests/snesposts.test.ts` | Yes (here) |
| Goalie hold after a dive catch (`diveHold`, SnesAmount, off 5, 1-3600 frames; added 2026-11-20, MV-tested 2026-11-20 (whistle at 33 frames on 30; the count waits for pfalock, 150 frames after a dive)): puckglue's `lda #5` after `cmp #SPAgdive / bne` (pattern `a491a9....99....b9....c9....d006a9....`, once in every build; retail `$9E:9AE7`, file `0xF1AE7`, the word at `0xF1AE8`; Classic/SDL16 `0xF1CE8`; SA-1/2026 builds `0xF1AF3`). goalieEnv's pattern now leaves this word open, so the other goalie settings still find their places with it changed. With `goalieHold` 0 the assgoalie .15 hook leaves a person's goalie's count alone while above 5, so a dive hold over 5 is never whistled for him; the computer's goalie counts it down | `sneshacks.ts` (`diveHoldPlaces`), `tests/snesdivehold.test.ts` | Yes (here) |
| Skating and the puck (added 2026-11-19, MV-tested 2026-11-26; Skating and the puck group, choppyIce moved there from Rules as on the Genesis), amounts (`SnesAmount`), found by code in every build. `turnRate` (off 112, 1-225): stopna's `lda #$0070 / clc / adc legstr,x / ldx timestep / jsl Mul8U` (`$9E:A55E` retail, `A9 7000`), the operand becomes the number; Mul8U is 8-bit, so number + a goalie's doubled legstr (30) < 256. `speedBurst` (off 0, 1-95, same scale as the Genesis: push x dirtab 200): burst's `jsl Mul16U` (`$9E:8228`, energy x $233 >> 16, 35 at full) becomes jsl to `A9 nn00 85 0A 6B 5C <Mul16U>` (r2+2 = the push; the jml is never run, it keeps the address). `puckFriction` (off 9, 1-12, the Genesis's scale: 1/2^n of speed a frame; SNES .22 table $FF a 2-frame step = n 9): updateplayers' `lda.l .22-1,x` (`$9F:8774`, `BF 6E8B9F`) becomes jsl to 41 bytes: `lda.l own table-1,x / pha / lda gameframes / and #mask / beq keep / pla / pla / sep / pla / rep / tyx / jml .10 / keep: pla / rtl`, then the 10-byte table (n < 9: 256 x (1 - 2^-n)^t; n > 9: the original), the lda.l operand and n; n 10-12 skip .1xx's slowing on all but 1 update in 2, 4, 8 (gameframes `$1D6D`, `$7D6D` SA-1, read from Gameloop's `inc`). Choppy ice (hooks .1xx) adds on top. | `sneshacks.ts` (`turnRatePlaces`, `speedBurstPlaces`, `puckFrictionPlaces`), `tests/snesskating.test.ts` | Yes (here) |
| Genesis fixes the SNES does NOT need (Match Viewer's reading, 2026-11-19): pulled-goalie sniping (doshot `$9E:E220` has no goalie test), computer goalie pull (CPgoalie `$9E:D130` already pulls at 1 or 2 behind), rocket pass (dopass `$9E:E9BF`: speed from distance), gliding skater, repeated checks (FallDown `$9E:9B52` has no pair test), crowd bonus (crowd never affects play), Aggression wrap (checkagr `$9E:C124` is 16-bit), five-hole blind spot (checkpuckcoll_ccx `$9E:97DD`), penalty shot foul names (no table), one-timer assist; '95's stick reach and body y bugs are right on the SNES | (none) | Yes (here) |
| Shot map (`shotMap`, added 2026-12-15, ported from the Genesis; not yet tested in the game) | `sneshacks.ts` (`shotMapSites`, `shotMapApply`), `snesshotmap.ts`, `shotmap65816.ts`, `docs/asm/shotmap65816.asm`, `tests/snesshotmap.test.ts` | Yes (here) |

### Editor-wide tools (added 2026-11-26)

| Feature | NOSE4Web files | Game-tested? | Documented here? |
|---|---|---|---|
| Music editor: `Edit…` on every organ song and piece of game music that can be replaced, all three games. `EditedMusic` (readMidi's notes in seconds, end, loop marker, programs, pitch bends, each channel's track name) edited on a canvas piano roll, written back as a format 0 MIDI file (one track, 960 a beat at 120 a minute, so a frame is 32 ticks; one track keeps the order of notes that start together, which format 1 tracks by channel did not, and which the Genesis game music's conversion depends on), and put in through the section's own Replace path. A SNES game piece's track names (EA's part names) go beside the file, so its parts get their own instruments and sides; its own volumes and percussion tracks do not. `crowded()` marks where more notes sound at once than go in (organ 4, NHL '95 7; NHL 94 game music 5 with the kick; NHL '95 one note a part; SNES 8 voices with drums). Play converts as Replace does (SNES: the ROM built in memory and played on its own instruments). An unedited piece goes in exactly as its own MIDI export would | `midiedit.ts`, `MusicEditor.tsx`, `OrganSongsSection.tsx`, `tests/midiedit.test.ts` | MV 2026-11-26: organ songs on all three; SNES playoff instruments after the track-name fix | Yes (here) |
| Each home team's rink colours (NHL 94; added 2026-11-27, MV-confirmed in the game 2026-11-27 incl. the SetHor/ClrHor build 8FC61E65): setupIceRinkPal (`$16C96`: `movea.l #Rinktilelist,a0; adda.l (a0),a0; moveq #$F,d0; movea.w #palfadenew($BD28),a1; move.l (a0)+,(a1)+; dbf; rts`, the only routine copying the rink palette) gets `jmp` to a copy of itself that then, by HomeTeam (`$C330`) x 4, sets line 0 colour 5 (palfadenew+10: boards trim, bench and box edges) and 9 (+18: red markings) from a table, $FFFF keeping the rink's. MV: every other colour of lines 0-1 is shared (fonts, box frames, EA logo, crowd sprites). Highlights show the highlighted game's home team's colours (StartHL2 sets HomeTeam). MV 2026-11-27 (first build B446AC6C passed in play): colour 5 is also the horizontal scoreboard's frame, clock box border, top trim and glass supports, so SetHor's `bset #sfhor,(sflags).w` (`$12B98`) and ClrHor's `bclr` (`$12B44`), each right after the routine's `movem.l d0-d7/a0-a6`, become `jsr` to code that does the bset / bclr and puts the rink's own 5 and 9 (from Rinktilelist) or the team's back in palfadenew; every call comes between a fade to black and the fade in, so palfadenew is enough | `arenacolours.ts`, `ArenaColoursSection.tsx`, `tests/arenacolours.test.ts` | Yes | Yes (here) |
| Intermission report (NHL 94; MV's routine, version 3 2026-11-28, v3 MV-confirmed 2026-11-28 on NOSE4Web's builds: forced cases, 'scored 2 in the 3rd' before overtime and at a regulation Final, nothing stale between playoff overtimes; version 1's NOSE4Web builds MV-confirmed 2026-11-28: retail 4E201C60 same lines as MV's build over 7 period ends, CDL 12 with every hack A5025AE4: 26 intermission menu screens pixel-identical to a control, only the box differs; not tested: Playoffs mode): `hacks.ts` intermissionReport. Intermission's `bsr.w GetShifter; move.w d1,(TickerNum).w` at `$1315C` (`6100512C 31C1CF2C`) becomes `jsr` + nop to MV's position-independent routine (`intreportcode.ts`, v3 1,978 bytes, CRC32 27D0DE19; source intreport94.asm in MV's repository; MV's v3 test ROM B18982D8 has it at $100000, NOSE4Web places it in the ROM's free room, $FFAC6 in retail), which shows up to two pages (three since 2026-12-14: NOSE4Web's six-facts change, the commissioner's choice, sets MV's v3 `moveq #1,d6` at code +$22 to `moveq #2,d6`; IntReport collects up to 20 facts and IR_Best takes the best left for each line, so no other change is needed; v3 with two pages is recognised as an earlier version and replaced; MV-confirmed 2026-12-14 on 722B2852: 7 period ends, 2 facts 1 page, 3-4 facts 2 pages, 5-6 facts 3 pages, START, the ticker after and the pause menu as before; NHL '95 and the SNES stay at two. Shorter lines, 2026-12-14, MV-confirmed 2026-12-14 with 13-letter names (every line whole): IR_Line cuts a line at IR_WIDTH = 24 characters, so "BOS outshooting DET 20-10" showed "20-1" (a league's report). NOSE4Web rewrites the template table (+$654: 18 offset words, then the texts, code at +$7BA follows, so they are rewritten in place, the rest 0): 'Hat trick: {5}', '{5}: 2 goals', '{5} {3} for {3}', '{1} outshoots {2} {3}-{4}', '{1} outhits {2} {3}-{4}' in place of 'Hat trick for {5}!', '{5} has 2 goals', '{5} stops all {3}', 'outshooting', 'outhitting'; each fits with 3-letter teams, two-digit numbers and a 13-letter last name. The six-fact code with the old wording is recognised as earlier. The SNES's lines hold 26, so only its hat trick can lose its '!'; NHL '95 wraps) of two-line facts from the team stat blocks in the ticker box (192 frames a page, turning by itself; START skips report, ticker and highlights; other buttons work the pause menu through waitxsr (Up / Down, C picks) and do not turn the page, a menu choice that ends the screen skips like START; not at gsp 0 or in a shootout) and ends with the two replaced steps. It calls GetGoalieCount $9F40, waitxsr $111D0, Framer $119B8, print $11BA4, ClearTickerArea $134D8, SetTickerAreaPosition $134E4, GetShifter $1828A, GetPlayerNamePointer $18BC8 by absolute address, so detect requires each to start as retail's (all league NHL 94 ROMs on hand do; EVO hooks $1315C itself, so it is not offered there). Stack frame only, no RAM of its own. Version 2: the period word is 'the 1st' / 'the 2nd' / 'the 3rd' / 'overtime' (a playoff game keeps gsp 3 through every overtime, so the 3rd reads as overtime once either team's overtime slot, word 3 of tmPerShots / tmPerGoals, has a shot or a goal; a regular-season tie after overtime, gsp 4, too), and 'X scored N in the <period>' reads the per-period goals as words (v1 read bytes from tmPerGoals+1: the 2nd never showed, the 3rd used the 2nd's). Version 3: one period index (IR_PerIdx) for both the 'scored N in <period>' fact and the period word: gsp 1-2: gsp - 1; gsp 3 or 4: overtime if either team's overtime slot has a shot or a goal, else the 3rd (v2 never showed 'X scored N in the 3rd' at the Final of a game won in the 3rd, and between playoff overtimes printed the 3rd's goals as 'overtime'). Versions 1 (1,934 bytes, `INTERMISSION_REPORT_CODE_V1`) and 2 (1,986 bytes, CRC32 737F4E5E, `INTERMISSION_REPORT_CODE_V2`) are recognised as on and `intermissionReportOutdated` (the Hacks page's put-in-current button); any apply removes the earlier one ($FF) and places v3 (retail: $FFAC6 again); off restores the hook from any | `hacks.ts`, `intreportcode.ts`, `tests/hacks.test.ts` | Yes | Yes (MV) |
| Intermission report (NHL '95 Genesis; added 2026-12-04; NOSE4Web's own routine with the facts, scores and words of MV's version 3 for NHL 94): `nhl95hacks.ts` `intermissionReport95`, `nhl95intreportcode.ts` (1,980 bytes, CRC32 590055EE, position independent), Statistics group, off by default. NHL '95 has no ticker, other scores or highlights between periods: Intermission (`$9FD2`) sets sflags12 (`$FFBF0E`) bit 0, calls the pause menu (Pausemode `$7E36C`) and clears the bit (`$A008`). Hook: Pausemode, after `jsr Pausemode_top` (`$7E3CC`), the first `move.l #$708,(pausetimeout).w` (`$7E3D2`, `21FC 0000 0708 DBB4`; the one at `$7E3EC` stays) becomes `jsr code; nop`, and the code ends with it. Offered where the bytes around the hook, Intermission's end and the starts of the seven routines called are retail's (retail, WN95HL Season 18 regular and playoff). Not shown with sflags12 bit 0 clear (a pause in play), in a shootout (gmode2 `$FFBF00` bit 0), in Practice Mode (sflags9 `$FFBF06` bit 7) or at gsp 0. The text goes in the menu's box (18 x 12 characters from x `$B`, y `$B`; ClearMenuBox `$7F020`, printsmall `$7C6E6`, centred on x `$14`): the title in yellow on row `$C`, fact 1 on rows `$E` and `$10`, fact 2 on `$13` and `$15`; a fact of over 18 characters goes on two rows at a break set in its template (code 9). Two pages at most, 192 frames each (vcountwait `$7C6BE`, ReadMenuJoy `$7A6AA`: START ends it, A, B or C turns the page, a button already down counts for nothing), then ClearMenuBox, RedrawMenu `$7E540` and repeatdelayframes (`$FFAC5A`) = `$19` so a held button does not work the menu. Team structs `$FFC288` / `$FFC5EE`, size `$366`: NHL 94's offsets up to `$1E`; tmgoals `$B6`, tmpshots `$EA`, period goals `$344`, period shots `$34C`, shorthanded goals `$358`, breakaways `$35A`, breakaway goals `$35C`, one-timer goals `$360`. Goalies and names by the game's GetGoalieCount `$7CB4E` and GetPlayerNamePointer `$7CEE0` (a season's rosters too). Period: gsp - 1; at gsp 3 or 4 the 3rd, or overtime when sflags7 (`$FFBF02`) bit 1 is set and a team has a shot or goal in the overtime slot or the game is tied (a shootout straight after the 3rd sets the bit too). Stack only (264 bytes and the registers), no RAM of its own | `nhl95hacks.ts`, `nhl95intreportcode.ts`, `tests/nhl95intreport.test.ts` (runs the code, `tests/m68k.ts`) | Yes (MV, 2026-12-05, six builds: 86 of 86 reports right in 24 games, two with 11 fights; nothing before a shootout, "Before Overtime" before 3 on 3 and playoff overtimes, "Final" after; none in ordinary pauses, Shootout mode or Practice; pages 188-192 frames, held buttons cut none short; every skater's name on retail, W18 and W18p, traded players included. Created players and the organ not tried) | Yes |
| Intermission report (NHL '94 SNES; MV's routine intreport94s_patch.asm, version 3 2026-11-28, v3 MV-confirmed 2026-11-28 (SNES builds equal MV's assembly at NOSE4Web's placement byte for byte; forced cases on Genesis, SNES retail and SA-1; season shootout stats as before) (v3 played by MV in its own builds on NHL94 and nhl94snes_SA1); version 1 tested in the game by MV on all 7 ROMs below: forced case on each, whole computer games on 4; version 1's NOSE4Web builds MV-confirmed 2026-11-28 after the 24-bit fix: all nine test ROMs equal MV's assembly at NOSE4Web's placement, forced case on all nine, a season-shootout game on SA-1 with stats restored right. First NOSE4Web build froze at a period's end: the five 24-bit fields got the bank but not the +(A-$8000) offset): `sneshacks.ts` intermissionReport, `snesintreportcode.ts`. Off by default, Statistics group. Two hooks, same sizes as replaced: Intermission's `jsl Intermission_ticker` (hookA) becomes `22 <code>`; IntermissionTick's `lda demoflag / beq IntermissionTick_done` (hookB, `AD 2F0D F0 22`; `AD 2F6D F0 22` on SA-1) becomes `5C <code+$40> EA`. Up to two ticker pages of two-line facts (Genesis scores/wording), $150 frames a page, the pause menu live; not before the game or in a shootout. Three embedded variants, each MV's asar output at `$A0:8000` (v3 2,400 bytes): the 1 MB game (retail, Classic, 2-on-2, pond hockey; hookA `$9F:A2E6`, hookB `$9F:A393`; CRC32 332ECD37), McMarkis's 2 MB LoROM nhl94snes_2026 (`$9F:A2F5` / `$9F:A3A2`; 42869B32), SA-1 nhl94_2026 (`$9F:A34F` / `$9F:A3FC`; 74F35B92; nhl94snes_SA1 differs only in NewTicker3Pos, AE77E232). tests/snesintreport.test.ts checks the placed code by that routine CRC once moved back to $A0:8000 (code fields, bank bytes and the SA-1 RAM move undone). A build is recognised when MV's patterns (Intermission_ticker, IntermissionTick past its first test, Intermission, print, Framer, GetGoalieCount and GetPlayerNamePointer with the team bank) fit at that variant's addresses and the team table's entry bank is its TEAMBANK ($9C / $A1 / $A1); NewTicker3Pos is found by its record (`0500..0217 0500..0217 1C00` + 26 spaces) once in bank $9C and written at +$A6. Placed with `farRoom` (bank $9B, $80, then $9F: one bank); relocated by MV's lists (v3's relocations.txt: 70 16-bit code fields + (A-$8000), 5 24-bit fields + (A-$8000) and the bank byte, the last now at $388; 204 RAM fields at new offsets; NewTicker3Pos still at +$A6, IR_Tick still at +$40; each list checked against all seven bins); placed at $9B:F6A0 (the free room's end, $9C:0000; v2 was at $9B:F695, v1 $9B:F6C0); off restores the hooks and $FF. RAM: $7E:EF00-$EF6B (LoROM) as MV built it; on SA-1 MV's $40:4800-$486B is inside the season shootout's saved-state block ($40:4810 up), so NOSE4Web moves it to $40:5700-$576B (MV's 204 RAM fields + $F00; between blocked shots' $40:5600-$5637 and the shootout fightinj copy $40:5800; MV measured $40:46F4-$60FF never written by the game). Offered too on ROMs whose code is as these builds' (SDL16, the 1996 World Cup ROMs, nhl94_SA1_Original, nhl94_2026_classic); elsewhere (SA1_60fps_league: code moved) `notOffered`. Version 2: the period word is 'the 1st' / 'the 2nd' / 'the 3rd' / 'overtime' (the 3rd reads as overtime once either team's overtime slot of the per-period stats has a shot or a goal). Version 3: one period index (IR_PerIdx) for the 'scored N in <period>' fact and the period word (gsp 1-2: gsp - 1; gsp 3 or 4: overtime if either team's overtime slot, tmPerShots / tmPerGoals + 12 / + 14, has a shot or a goal, else the 3rd), so the 3rd's fact shows at the Final of a game won in the 3rd and nothing stale shows between playoff overtimes. Versions 1 (2,368 bytes; routines D0705B89 / 9EF78B70 / 20138CE9 / 88C9C4A6; field lists `*_V1`, 24-bit fields ending $38E) and 2 (2,411 bytes; 6E2D052A / 6DAB392F / E58144D9 / CA7B65F5; field lists `*_V2`, 24-bit fields ending $3AC) are recognised where hookA calls them (relocated for their room, with the SA-1 RAM move; `snesIntermissionCode(..., version)`): on, with the code place marked `earlier`, so it is in `vaultVersions` and the Hacks page offers NOSE4Web's version; `applySnesHacks(p, { intermissionReport: true }, true)` takes the earlier one out ($FF) and places v3 (same room's end in a ROM with nothing after it); off restores the ROM byte for byte from any | `sneshacks.ts`, `snesintreportcode.ts`, `tests/snesintreport.test.ts` | Yes (MV, its own builds) | Yes |
| Goal sounds (NHL 94 and NHL '95; added 2026-11-28, MV-confirmed 2026-11-28: 94 76EE874B, '95 AFB0F984, 32 goals both gmdir, penalty shots, '95 shootout; goal songs unchanged): checkgoal's siren, `move.w #SFXsiren,-(sp); bsr.w sfx` (NHL 94 `$1484A`, sfx `$11132`) / `jsr (sfx).l` (NHL '95 `$8C3B0`, sfx `$677AC`), found between the vblank wait (`b078....67fa301f`) and `jsr (freezewindow).l; addi.w #$1F4,(Crowdlevel).w`, becomes `jsr` code + nop (NHL '95 two). The siren plays before the scorer is known, so the code works it out as checkgoal does just after: home scored when `tst.w Ypos(a3)` is not negative XOR `btst #gmdir,(gmode).w` (gmode read from that btst: NHL 94 `$C2EA`, NHL '95 `$BEF0`; freezewindow does not touch a3). Code (62 bytes): `movem.l d0/a0,-(sp); tst.w $14(a3); bpl.s .up; btst #1,(gmode).w; bne.s .home; bra.s .away; .up btst #1,(gmode).w; beq.s .home; .away move.w table+64(pc),d0; bra.s .play; .home move.w (HomeTeam).w,d0; add.w d0,d0; lea table(pc),a0; move.w (a0,d0.w),d0; .play move.w d0,-(sp); jsr (sfx).l; movem.l (sp)+,d0/a0; rts`, then 32 home words and the visitors' word. Choices: siren $0, end of period horn $4, crowd cheer $B, none $FFFF (sfx skips a negative number, both games). Penalty shot and shootout goals come through the same place. MV: both games also start their own crowd cheer at every home goal (not controlled here; retail visitors' goals get the siren alone), so home 'none' = that cheer only; horn + cheer ~1.7x the siren's loudness; '95's siren (driver $26) stops a playing song, others don't, but the goal code stops the song a frame earlier anyway | `goalsounds.ts`, `GoalSoundsSection.tsx`, `tests/goalsounds.test.ts` | Yes | Yes (MV) |
| Pre-game songs (NHL 94 and NHL '95; added 2026-11-27, MV-confirmed in the game 2026-11-27: NHL 94 55ACEF90, NHL '95 D64C6B0B, organ $32 and $37): ScoutingReport's `move.w #song,-(sp); jsr (song).l` (NHL 94 `$FCC86`, $7A; NHL '95 `$9F5E4`, song 3, found by the bytes around them) becomes `jsr` code + two nops; the code: `movem.l d0/a0,-(sp); move.w (HomeTeam).w,d0; add.w d0,d0; lea table(pc),a0; move.w (a0,d0.w),d0; bpl.s +6; jsr (p_turnoff).l; move.w d0,-(sp); jsr (song).l; movem.l (sp)+,d0/a0; rts`, a word a team for 32 teams ($FFFF: silence, as song() skips a negative number); in a ROM with more teams, since 2026-12-31 (MV-confirmed in the game 2026-12-31 on all 34 teams: slapshot67 v1.1 6712CA8C, v1.0 4B6D08E2, W18 88CA3E80), a word with their number, then a word for each (the lea reaches 2 further), as the team rink colours' table too (`arenacolours.ts`; MV: the small referee picture of a delayed call is drawn with colours 5 and 9, so it takes the team's colours). W18's Game Setup offers only teams 0-28; with 31-33 put in memory as the home team its matchup screen breaks after 12-18 s and 32 and 33 never reach play, in the original too. MV 2026-11-27: on NHL 94 a negative number left the Game Setup title music playing, so silence first calls p_turnoff (`$1A264`, all sound off, saves its registers); NHL '95's driver restart (SoundCmd 7) before the hook already stops it, so there that jsr is 3 nops. NHL 94 organ songs play once (17-25 s). NHL '95 (MV 2026-11-27): ScoutingReport loads only patch list 0 (front end); organ songs ($32-$38) need patch $19 (and $0C for $32/$35), only in list 1, so they ran silent; its code (56 bytes, MV's tested fix) loads list 1 first for a song $32 and up (`move.w #7,d0; move.w #1,d1; jsr (SoundCmd).l`, SoundCmd `$676D8`, read from the jsr just before the place), saving d0-d2/a0-a2; list 1 on top of list 0 leaves out patch $49 (an effect), unused there. Game music loops until the game start's music (MV-checked on both) | `pregamesongs.ts`, `PregameSongsSection.tsx`, `tests/pregamesongs.test.ts` | Yes | Yes (here) |
| SNES Game Setup background (retail and 32-team SA-1 builds; added 2026-11-27, MV-confirmed in the game 2026-11-27: 3D5CA98C, FB76D82D): setoptions/SetupScreen draws BG2 (mode 1) as MenuBack (shared with other menus: MenuBackTiles LZ from char 0, MenuBackMap with palette 3 added, word bits giving rows 3/4; MenuBackPalette's 32 colours to rows 3-4) with SetupBackTiles (Huffman, char 104 = backchars on) and SetupBackMap (6-byte header 32/28/$308, then 896 words; a non-zero word gets backchars + palette 2, so $0400/$0800 give rows 3/4; 0 keeps MenuBack) over it; SetupBackPalette's first 16 colours are row 2, colour 0 the backdrop $3568. Room: chars to $1FF (VRAM $1680-$2FFF), 408 tiles with tile 0 unused; rows 2-4 never change on the screen. The loaders (`lda #bank; sta; lda #addr; sta`) are found after setoptions' `cmp #setupvis; bcs; jmp; sbc; sta.l` (retail $EDC1F, SA-1 $ED1BB/$ED1BF) and repointed to packed copies in free space (ROM grown to 2 MB if needed). Logo boxes (cols 1-7, 24-30, rows 1-7) and team name blocks (row 11, cols 1-9, 22-30) always cover BG2 | `snessetuppicture.ts`, `SnesSetupPictureSection.tsx`, `tests/snessetuppicture.test.ts` | Yes | Yes (here) |
| Title screen picture (NHL 94 and NHL '95 Genesis; added 2026-11-27, MV-confirmed in the game 2026-11-27: 7DDE850F, 4D676BFD): TitleScreen (title94.asm / title95.asm) draws TitleScreenImg (jim format as GameSetUpMap, 32 x 28, uncompressed; NHL 94 `$4E45C` 526 tiles, NHL '95 `$18DAA8` 1013) with `movea.l #TitleScreenImg,a0` twice (NHL 94 `$FF10C`, `$FF13E`; NHL '95 `$A1374`, `$A13A6`): rows 0-22 into the window, 23-27 on plane B under the credits (heights hard-coded). Tiles from 0, then NHL 94's shield (40), NHLPA logo (39), lettering (151) and the font (94) below plane B at tile $500: room 956 (NHL '95: lettering 76, room 1110), more than 896 cells. Palette: rows 0-3 from the picture, row 3 then the lettering's (TitleImg, `$FF1D4` / `$A13E4`), colour 0 black; row 1 shared with the shield/logo/lettering/credits (credits row 1 colours 1, 13): a picture sets rows 0, 2 and row 1's 11, 12, 14 (NHL '95: all but 1, 7, 13), and may draw squares in row 1's and row 3's fixed colours. A new picture goes in free room with both pointers changed. A logo of the league's own (2026-11-30, `titlePictureWithLogo`): a PNG up to 240 x 176 (the credits roll over rows 184-223) painted into the picture, its alpha-under-half pixels showing it, then the whole picture fitted again as an import; centred on the shield's slot (48 x 56 at x 8, y 8), the NHLPA logo's (x 200) or the screen's middle, at y 8. The shield and NHLPA logo draw in the picture's rows 0-1 and slide in over that spot, so the user turns the one it replaces off (Hacks page); MV saw no reason to give a logo its own image. No game code changed | `titlepicture.ts`, `TitlePictureSection.tsx`, `tests/titlepicture.test.ts` | Yes | Yes (here) |
| The title lettering of the league's own (NHL 94 Genesis; added 2026-11-29, MV's reading; MV-confirmed in the game 2026-11-30, 987BEEAB: typed "GLHL HOCKEY 26", 99 tiles at `$FFAC0`, rows 16-18, credits font from tile 665, nothing past `$4FF`): `titlelettering.ts` replaces TitleImg in free room and points the `movea.l` at `$FF1D4` (operand `$FF1D6`) at it, in TitleImg's layout: a long to a 4-line palette (only line 3 copied, d5 = 8: its 15 colours at offset `$60`), a long to the map (30 x 6), the tile count and the tiles from +8. Map words in line 3 with the priority bit clear (dobitmap XORs printz's attribute, which sets it). Typed text (`letteringText.ts`, the browser's bold fonts, as the original is drawn: letters filling the 48 rows, squeezed across down to a third before they are made smaller, the seven reds dark at the top and bottom and $00E across the middle, a white edge, a black outline and a black shadow 2 down and right, in the lettering's colours; the first build's, smaller with a light-to-dark shading, a league user found small, 2026-11-30), drawn in the pixel editor, or a PNG of 240 x 48 with up to 15 colours of its own. New colours refit a title picture drawn partly in row 3, and the "No NHL Hockey 94" v2 copy in the shield's row 3 follows. Project files: `screens.titleLettering`, applied before the title picture, without a refit | `titlelettering.ts`, `letteringText.ts`, `TitlePictureSection.tsx`, `projectfile.ts`, `tests/titlelettering.test.ts` | Yes | Yes (MV) |
| No NHL shield, no NHLPA logo on the title screen (NHL 94 Genesis; added 2026-11-29, MV played the four combinations against retail; NOSE4Web builds MV-confirmed in the game 2026-11-30: no NHLPA 987BEEAB, no shield with no lettering 1A2EDED9, whose row 3 is then the title picture's unused green filler): their blocks, `$FF170-$FF19B` (printz 1,1; `$52DAA`, d5 = 8) and `$FF19C-$FF1C7` ($19,1; `$5338C`, d5 = 0), each skipped by `6000 002A`. Later images take lower tile numbers; timing, slide-in and credits as retail. dobitmap's d5: bit n copies palette line n of the image's own palette. With the shield and the lettering both off, row 3 keeps the title picture's own | `hacks.ts` (`noTitleShield`, `noTitleNhlpa`) | Yes | Yes (MV) |
| Title credits' colours (NHL 94 Genesis; added 2026-12-13, a league's request; MV-confirmed in the game 2026-12-13: `01D0` 65C29F61, `0100` 75267E4C, `0FD0` 0C7ADC74, every letter and edge pixel as chosen on retail's frames, the edge 0 showing the picture, all other small-font screens unchanged over 79,840 frames): the credits print in the small font (`SmallFontMap+8`, `$AAC5A`), loaded at `$FF204` by `movea.l` then `jsr DecompressGraphicsWithRemap` (`$1172C`), whose colour table follows the jsr inline at `$FF210`: a nibble per font colour, `0D10 4567 89AB CDEF` on retail. The font's colour 1 is a letter's body, 2 its one-pixel edge; printed in palette row 1 (CC_Font1Pal1), so retail's credits are row 1's colour 13 ($000, black) edged in colour 1 ($EEE, white). Other screens load the same font with tables of their own (in game `4343 4567`, options `0FC0 4567`, scouting `0A23 4567`, records `9123 4567`), so the title's table changes the credits only. The two choices are the table's nibbles: the letters' colour (low nibble of `$FF210`, 1-15) and the edge's (high nibble of `$FF211`, 0-15; 0 is see-through, no edge); the Hacks page lists row 1 of the title screen's palette as it shows, with a preview. 13 of the 15 league ROMs on the test PC have `0EF0` (row 1's 14 body, 15 edge; their own title palettes, 14 often $EEE), read as 14 and 15 and kept. A title picture keeps whichever row 1 colours the table names (`titlepicture.ts`, `row1FreeOf`; before 2026-12-13 a picture took 14 for itself on those ROMs and recoloured the credits' letters) | `hacks.ts` (`creditColour`, `creditEdge`), `titlepicture.ts` | Yes | Yes (MV) |
| Arena animations (NHL 94 Genesis; MV 2026-11-29): ArenaAnims `$FE364`, 8 animations of 8 bytes (frame list, sprite list). 0: home hat trick (ShowGoalBox), hats thrown onto the ice; 1 and 2: faceoff pick, a man walks down and bangs on the top glass, left or right of centre; 3: faceoff pick, fans cheering all round the top end; 4: never started; 5: faceoff pick, fans walking to their seats; 6: a faceoff left of centre (fox <= -$40, foy <= $C0), bench players standing, looping; 7: FallDown into the left boards near the benches, once. FaceoffAnims (3,5,3,1,5,2,3,3) via RandomFaceoffAnim; EndArenaAnim at the puck drop, which waits $10E frames for 0, 1, 2, 4 and 5. Entries as CrowdSprites', on the rink picture's pixels; x + $4000 skips them. Never drawn in replays or on the side-on view. No fans in the stands v2 also changes `$FD78A` `4A78 D6B4 6B00 0108` to `0C78 0006 D6B4 6D5C` (cmpi.w #6 / blt.s to the rts at `$FD7EE`), so only 6 and 7 draw. Show the fans lists animations 0-5's pieces as fans (61 on retail, each list on its own). MV-confirmed in the game 2026-11-30: v2 (987BEEAB) drew no crowd or stands animation in play, celebrations, replays or the intermission, animations 1 and 3 ran and drew nothing, the bench's 6 still drew; hiding over the Outdoor theme (1A2EDED9) hid 719 arena entries (all of 1-5, 67 of the hat trick's 113), none ever drawn; the hat trick's 46 kept entries (hats from frame 7, over unchanged glass and ice) are fine as they are. Rink themes leave the benches and penalty boxes alone since (MV found 768 pixels of snow in the benches' left column under animation 6) | `crowdfans.ts`, `hacks.ts` (`noFans`, `noFansOutdated`), `tests/crowdfans.test.ts` | Yes | Yes (MV) |
| No "NHL Hockey 94" on the title screen (NHL 94 Genesis; added 2026-11-29, MV-confirmed in the game 2026-11-29): TitleImg is the whole "NHL HOCKEY 94" lettering, 151 tiles in a 30 x 6 map at column 1, row 14 as priority cells on plane B, its palette in row 3. It slides in by plane B's line scroll on screen lines 0-177; there are no sprites on the title. Retail's block from the jsr printz (CC_Font2Pri,1,$E) at `$FF1C8` through TitleImg's jsr dobitmap (d5 = 8) ends at `$FF1F4`; `6000 002A` (bra.w `$FF1F4`) at `$FF1C8` skips it. MV's title check against retail: same frames for the title (907-3428), Game Setup, the demo and a reset; the registers, the line scroll, the shield, the NHLPA logo and the credits pass. Side effects: the credits' font loads at tile 605, not 756 (dobitmap no longer advances d4), and prints the same; row 3 keeps the shield picture's palette, which nothing draws in. A same-size replacement through the same block would be safe (MV's reading, not played): up to 581 tiles (the font follows and must end below `$500`, plane B at `$A000`), map rows 0-21 (the line scroll stops after line 177), 32 columns at most, its 16 colours in row 3 with colour 0 see-through. Version 2 (2026-11-29, MV-confirmed C0CE8629): without TitleImg, row 3 kept the NHL shield's ($52DAA, d5 = 8), whose row 3 is filler, all $0E0, so a league's title picture drawn partly in row 3 showed bright green squares. The shield's row 3 now takes TitleImg's row 3 (the shield draws in row 1 only), so the screen's row 3 is as with the lettering. Version 1 (branch only) reads as on and earlier (Put in the current version) | `hacks.ts` (`noTitleLettering`, `titleLetteringOutdated`), `tests/hacks.test.ts` | Yes | Yes (MV) |
| Whole Genesis rink, import on NHL '95 (added 2026-11-27, MV-confirmed in the game 2026-11-27, D01E2B17: patches show, reverse identical, logo/EASN/energy/crowd/sprites/fonts tiles identical, priority as retail; MV's measurements 2026-11-27): Rinktilelist `$C4A7C` (468 tiles, palette `$C8506`, map header 48 x 85 at `$C8586`, cells from `$C858A`), all 85 rows shown, no kept cells but the centre ice logo's (last 24 tiles, rows 42-45, cols 21-26); the reverse angle replay is RevRinkTilelist `$16060E`, a bare 48 x 85 map (header there, cells from `$160612`) over the same tiles (found after updatescroll's `movea.l #Rinktilelist,a0; adda.l 4(a0),a0; blt; btst #4,(sflags4).w; beq.w; movea.l #RevRinkTilelist,a0`). `importGenesisRink` takes every map over the tiles together: the edited one from the picture, the other from its own drawing, so the tiles serve both. The rink uses all 444 non-centre tiles, so an edit can only reuse or replace squares (6 more tiles fit in VRAM, but only by moving Rinktilelist; not done) | `genesisrink.ts`, `GenesisRinkPicture.tsx`, `tests/genesisrink95import.test.ts` | Yes | Yes (here) |
| SNES rink import and editing (retail and 32-team builds; added 2026-11-27, MV-confirmed in the game 2026-11-27 on 4 ROMs incl. 68 extra tiles): IceRinkTiles (LZ, 613 tiles) and IceRinkMap (LZ, 48 x 113) re-packed into free space (retail grows to 2 MB), every `lda #bank; sta $0E; lda #addr; sta $0C` of each repointed (tiles: setupice's and the reload's, retail `$FB6F7`/`$FE7AD`, 2026 `$FB797`/`$FE8C1`; map: BuildRinkMap's, `$DC1D5`/`$DC15B`). Kept: rows 85-112 (pause scoreboard rink, replay icon whose tiles must stay >= 256), logo cells (rows 43-48, cols 20-27: both builds' placements), tiles 0-65 and every cell showing 1-65 (showcrowd animates them), each cell's palette row, priority and place. Tiles may grow by 85 (MV: 95 would end exactly at $5FFF on 2026; at +68 the tightest moment, pause item 4, reached $5E4F, 27 tiles spare) | `snesrink.ts`, `SnesRinkEditor.tsx`, `tests/snesrinkimport.test.ts` | Yes | Yes (here) |
| Each home team's crowd colours (NHL '95 and SNES; added 2026-11-27, MV-confirmed in the game 2026-11-27): the rink-only colours there are crowd shirts. NHL '95: setupIceRinkPal (`$7D6F0`) jmp to a copy that sets palfadenew line 1 colours 14, 9, 8, 6 (`$B97E`, `$B974`, `$B972`, `$B96E`) from a table by HomeTeam (`$BF54`), 14-byte blocks (the first build put them 12 apart and hung the game). Since 2026-12-22 the rts is followed by a word with the table's team count (at least 32, every team the ROM has: W18 has 34; `lea` offset `$3E`), then 8 bytes a team; the first version had no count (`lea $3C`) and 32 teams, so W18's teams 32 and 33 read the end tag and the goal-sound code after it (MV); it is read as 32 teams and replaced whole. SNES: setplayercolors' `jsl SetTeamColors` (retail `$FB901`, 2026 `$FB9A9`) jsl's to code calling it then writing palette 1 colours 24-27 into both `$7E35F4` and `$7E36F4` by HomeTeam (`lda.w`); covers setupice, ExitStatsScreen, StartHL2. Two colours a team (each with a darker shade), from the banner (NHL '95 stripes; SNES block ramps' colours 7 and 8) or chosen | `crowdcolours.ts`, `CrowdColoursSection.tsx`, `tests/crowdcolours.test.ts` | Yes | Yes (here) |
| Side-on scoreboard ads (NHL 94 and SNES; added 2026-11-27, MV-confirmed in the game 2026-11-27: 17E6CA14, 4C6FACD4, A78E79ED). NHL 94: IceRinkHorMap (`$BC05C`, jim, 212 raw tiles, 32 x 28 map in lines 0-1, its 64 colours never loaded: SetHor's dobitmap has d5 = 0, so it draws in the rink's palette lines 0-1) pointed to by SetHor's `movea.l #IceRinkHorMap,a1` (`$12BBC`) and `movea.l #IceRinkHorTiles,a2` (`$12BC6`, header + 8); room 454 tiles (ClrHor reloads the vertical rink's after); shown whole rows 0-1, 6-11, 18-27 (boards/glass ~17-21), rows 2-5 under the team blocks/scores/clock, the menu box rows 12-17 cols 5-26, ticker rows 23-27 cols 3-28, penalty bar row 11. A new picture goes in free room, both pointers changed. NHL '95 has no side-on picture. SNES: SetHor_rink shows the rink map's rows 85-112, columns 0-31; a 904-row rink picture may change them (replay icon rows 85-92 cols 32-39 kept; crowd cells drawn over stop animating). In-app editors (2026-11-28): NHL 94 Edit the side-on scoreboard… (PixelEditor, each stroke through withHorBoardImage, fans over changed squares hidden); SNES Edit the pause side view… draws rows 680-903 and puts them in as the whole 904-row picture | `horboard.ts`, `HorBoardSection.tsx`, `snesrink.ts`, `tests/horboard.test.ts` | Yes | Yes (here) |
| Rink themes (NHL 94; added 2026-11-27, MV-confirmed in the game 2026-11-27, v3 2F0EBBAA / EB695F19): `rinkthemes.ts` redraws the stands (squares neither ice, by look: see-through or every channel >= 180, nor within two of it, nor the benches' and penalty boxes' cells (`teamAreaCells`; the bench players' standing-up animation draws over the benches' left column; 2026-11-30, not yet tested in the game), and reachable from the picture's edge, so nothing the boards enclose) of both rinks and the side-on scoreboard's crowd (its rows 12-17 squares in line 1) as Outdoor (snow, pines) or Empty arena (seats, stairs), through the rink import (NHL '95's shared maps at once) and the side-on import. Not offered on NHL '95 (its stands are thin strips). No fans in the stands (`hacks.ts` noFans, MV's patch): showcrowd's `move.b (Crowdframe).w,d0` at `$16216` becomes `rts` (`1038 B89A` -> `4E75 B89A`): no crowd sprites (the goal celebration's and the side-on scoreboard's too); boxed players, crowd level and noise stay; games play out differently after a few hundred frames (beam-position randomness) | `rinkthemes.ts`, `hacks.ts`, `tests/rinkthemes.test.ts` | Yes | Yes (here) |
| The bench players' shadows colour (NHL 94; added 2026-11-28, MV-confirmed 1AB3BBEF: exactly the 290 colour-2 pixels a rink changed, nothing else): the benches are rink cells on the team lines (2 home rows 47-58, 3 visitors rows 30-41; columns 4-5, the reverse rink mirrored in 42-43). Colour 2 there is the black shadow wedges at the seated players' legs ($000 in every retail team; MV first read it as the floor, but the floor is transparent, the backdrop $EE8; some league ROMs give a team another colour 2, e.g. IDL5 team 0 home $222, so that bench's shadows differ). `readBenchFloor` takes the floor pixels from the ROM as opened (colour 2 there; not offered where the benches have been redrawn), offers the colours every team has the same home and away (retail 1, 2, 6, 7, 14, 15) and names teams whose floor colour differs; `withBenchFloor` repaints those pixels on both rinks. A first try repainted the 2 pixels at column 4 x 0-1 (team colours 8/9/11/12): MV found those are the players' jersey edges, so it was dropped. SNES (floor 2, $0000 in every team) and NHL '95 (floor 1) need nothing | `genesisrink.ts`, `GenesisRinkPicture.tsx`, `tests/benchfloor.test.ts` | Yes | Yes (MV) |
| Painting bench squares (NHL 94/95 Genesis rink import and editor strokes; 2026-11-29): a team-line cell (bench players) whose picture changed used to stay on its team line, so the paint took each team's colours (league user: the painted floor changed with the teams). Now (`importGenesisRink`, `choice.shared` = `sharedTeamColours(teams)`): if every changed pixel is exactly a colour all teams share (retail team colours 1, 2, 6, 7, 14, 15; paintable from the rink palette: $000, $222, $66A), the cell keeps its team line, unchanged pixels their indices; otherwise it moves to rink line 0/1 (best fit) and is listed in `movedToRink`, and the editor says so. MV (2026-11-29, 8399A43A, 4 pairings, goals, replays, intermissions, OT): the game never rewrites palette bits on bench cells (plane B = ROM map words throughout), the strip stays as painted; the side effect is that the seated players' pixels in moved cells lose their team colours (jerseys 11-13, pants 3, trim 4/5/8-10 to fixed rink colours). The shared-colour path is MV-confirmed (34CDD587: only the 154 strip pixels change, jerseys/pants/trim keep team colours in 4 pairings; note $66A reads as pinkish brown, the players' skin shadow). Reverse angle: the reverse rink (own tiles in 94, at $B518A) has the benches mirrored to columns 42-43 with the team lines swapped (home line 2 on rows 30-41, visitors line 3 on 47-58), and both benches show the same tiles 257-277. A play picture flipped for the reverse (a league user's workflow) shows each bench in the other team's colours, so a team-line cell is read in its own line or else the other team line, keeping the original colour numbers (`inTeamLine`); MV-confirmed 78B7B401 (2026-11-29: the reverse rink's 76 team-line bench cells, 50 on line 2 and 26 on line 3, match retail pixel for pixel; 4 pairings in the replay, plane B exact). A grey bench floor is not possible on the team lines: MV counted every index 1-15 of lines 2 and 3 drawn by the skater sprites in play; the least used, index 6 ($88C in every team), is the face highlight of every skater and seated bench player, and some team art (MTL centre-ice logo outline); next least are 1 ($222) and 5 (team-specific). So the floor in front of the bench players stays see-through (it shows the backdrop, the ice colour) or a shared colour | `genesisrink.ts`, `GenesisRinkPicture.tsx`, `tests/benchfloor.test.ts` | Yes | Yes (MV) |
| Copy the benches from another ROM (NHL 94 Genesis; 2026-11-29): `withBenchesFrom(rom, source, palette)` copies both benches (play columns 4-5, reverse 42-43; rows 30-41 and 47-58) from another NHL 94 ROM as tile pixels plus palette line, by colour number, through `importGenesisRink` with `choice.squares` (given squares, room made as for a stroke, 'keep-new'). A picture cannot restore benches on an edited ROM: its bench pixels are that ROM's team colours. MV-confirmed 181D4412 (league ROM GLHL_1_1 with retail's benches: bench pixels exactly retail's numbers and lines, nothing else on either rink changed, 6 pairings in play and the reverse angle, players in team colours again). The shadows choice reads its shadows from the ROM just after a copy. With "and the penalty boxes" ticked (`boxes`, off by default) it copies the penalty boxes too (play columns 42-43, reverse 4-5; rows 38-42 and 49-53; retail has them on the team lines, the seat team colour 14 $48C, the floor see-through). Copying them always, for a few hours on 2026-11-29, brought the original game's orange seats on ice over a league's own grey boxes | `genesisrink.ts`, `GenesisRinkPicture.tsx`, `tests/benchfloor.test.ts`, `e2e/app.e2e.ts` | Yes | Yes (MV, benches) |
| The benches' floor colour (NHL 94 Genesis; added 2026-11-29, MV-confirmed in the game 2026-11-29: 04763CAD, three games, 1.6 million floor pixels all on the floor). The floor is see-through (the backdrop, the ice's $EE8; the ice itself is see-through too, so the backdrop cannot change; plane A never scrolls in play; no team colour is free: 6 is every face's highlight). So sprites draw it. `$15F00` setvideo's `jsr Crowd_Noise` becomes a jsr to added code that calls Crowd_Noise, then adds the floor's sprites last (after the referee and the arena animation, so everything draws in front and only the floor waits on a full list: d6 = $40). It skips them on the side-on view (sflags `$C2EC` bit 7) and uses the reverse rink's list in a reverse angle replay (sflags4 `$C2F4` bit 4). Placement is AddArenaAnimSprite's: x + $40 − Hpos (`$BD1C`), y − $80 + Vpos (`$BD18`), on-screen only. `$16AFA` setupice's `bsr.w setupTeamBlocksMap / move.w d4,(ExtraChars).w` becomes `jsr` (+ nop) to code that does both, then writes the tiles to VRAM `$D000` (tile $680) through the data port. MV found $680-$693 untouched in play, the penalty's side-on view, both replays and all 14 pause items; the period end clears VRAM and setupice runs again; the reverse angle and the stats screens reload through ReloadRinkGraphics, not setupice, without touching `$D000`. Floor pixels are the see-through ones of the bench squares, on pixel rows with some bench drawn. Pieces are at most 4 squares down, as wide as needed; a piece repeated or mirrored reuses tiles. Retail: 6 sprites per view (16x32, 8x32, 16x32 per bench), 20 tiles. Room for 12 sprites per view and 96 tiles (`$D000-$DBFF`). Rebuilt from the rink in `buildRom`. Costs no frames (0.972-0.974 game frames per frame, as without). Faceoff close-up: about 6.7% of the floor's pixels missing on its frames (list full). Replay transitions: 2 frames entering the reverse angle and about 40 leaving a replay can misplace it (Hpos/Vpos jump before the scroll), while the screen is black or fading. On the reverse-angle switch's first frame (black, the reverse tiles not yet loaded) no floor is drawn. The penalty's side-on view draws none; the floor's and the boxes' tiles survive it, and the floor is back right after (MV, 3D80222E). Project files keep it as `screens.benchFloor`. The floor's room in the sprite list (2026-11-30, MV's design from a league user's clip; MV-confirmed in the game 2026-11-30: glhl_floor_cap CDEC93E6 and nhl94_floor_cap 2F453340, the floor drawn through animations 6 and 7 (league board-check copy 2,723 of 2,730 and 171 of 171 sprites, retail 5,347 of 5,354; the few short frames far below the cap, as on frames without an animation), only visitors' bench pieces left out when the list was full (45 in 45 frames), $FFF9A0 free on the league build): setvideo's routines stop at $40 in d6 (63 sprites; the VDP's 64 is never reached), the floor is listed last, and with the bench animation's two biggest frames (27 and 30 pieces; animations 6 and 7 play the same ten frames of `$ED1B0`) and 35 other sprites the whole floor went for about 20 frames. `jsr AddArenaAnimSprite` at `$15EF2` now calls code (`CODE_CAP`, its own block) that counts the floor sprites on screen this frame with the floor code's lists and test (none on the side-on screen) and stores `$40` less that at `$FFF9A0` (`move.w d0,($F9A0).w`; MV: `$FFE000-$FFFEBF` never written), then `jmp`s on; the caps `cmp.w #$40,d6` (`BC7C 0040`) of AddArenaAnimSprite (`$FD7F6`, `$FD886`) and showcrowd (`$1625A`, `$162EA`) become `cmp.w ($F9A0).w,d6` (`BC78 F9A0`). showzam's (`$16178`, `$161BC`) come before and stay; showref has none. Only where all five places are the original game's; put in with the floor, taken out with it, and added to an older floor as the ROM is built where there is room without growing it (`greyFloorCapped`). A full frame then loses up to 6 small pieces of the visitors' standing players instead of the floor. The penalty boxes' floor too (2026-11-30, "and the penalty boxes' floor"; MV-confirmed in the game 2026-11-30, C67733A3 and 4E56A84A: 693 floor pixels a box, all on see-through pixels, in both angles' maps; 2.29 million box-floor pixels in play during penalties and 104,703 in the normal-angle replay, none uncovered; the boxed players in front; tiles $694-$6A7 kept through play, pauses, replays and period 2 (VRAM cleared and reloaded at the period end, as before); the cap held with 10 floor sprites; a league build with solid boxes plays as before; a league user's boxes, copied back from the original game, showed the ice): the colour word's bit 15 (`BOXES_BIT`; a floor made before has it clear) adds the boxes' see-through pixels (play columns 42-43, reverse 4-5, rows 38-42 and 49-53; the wall rule's outside pixel on the stands' side, column 44 or 3) to the same lists and tiles, in the same colour; retail takes 10 sprites a view (12 the most), else the benches' only (`withGreyFloor(rom, colour, true)` refuses). Kept through a colour change, a picture's painted floor and a rebuild; project files: `screens.benchFloorBoxes` | `greyfloor.ts`, `GenesisRinkPicture.tsx`, `rom.ts`, `projectfile.ts`, `tests/greyfloor.test.ts` | Yes | Yes (MV) |
| Rink picture import safeguards (NHL 94 Genesis; review of 2026-11-29). (1) `choice.hold` (the Rink page's "Keep this ROM's benches and penalty boxes", ticked by default; not the zip import, which carries a league's look to another ROM): the benches' and penalty boxes' cells stay as the ROM has them where the picture shows them with the see-through pixels of the original game's (`ORIGINAL_TEAM_AREAS`, a 32-bit FNV-1a hash of each square's see-through shape) or this ROM's; squares drawn otherwise go in (2026-11-30: a league user's grey penalty boxes were put back clear). (2) Team-line squares of a picture made in other team colours (another ROM's export, or the teams' colours changed since): for each team line and colour number, the colour most of the picture's pixels there show is taken as that number's; a square that is those colours pixel for pixel is the ROM's own, kept by colour number. Only where two or more of a line's colour numbers differ from the page's: one colour repainted all over (every shadow, every box seat) is a repaint and goes in. (3) A changed team-line square is fitted exactly to its own line or the other first, and only then with the shared team colours (a team whose own colours equal the shared $000/$222 had kept its own line by them, its players' pixels stuck at those). (4) The reverse rink's rows from 85 down are never taken from a picture (a flipped full-height play picture put the play rink's hidden rows there, mirrored). (5) Make it fit never merges team-line squares. (6) The zip import hides the fans over stands it changes, as the Rink page does. (7) `choice.floor` (pictures on the Rink page and the zip import; not strokes in Edit the rink): a bench square (`teamAreaCells` without the boxes) whose only change is its see-through pixels painted in one rink colour (lines 0-1, matched within `NEAR_COLOUR`), at least three in four of them (a stray pixel or two on the floor is not a painted floor; the review of 2026-11-30), the rest as before (a team-line square: in either team line's colours or the picture's own; a rink-line square: its own line), stays the ROM's square, and the most common such colour becomes the benches' floor (`withGreyFloor`; `RinkImport.floor`). A league user's floor painted $666 had moved those squares to the rink's lines, the floor coming out $444 and the players a shade off (2026-11-30; the GLHL ROM: $666 -> $444, $AAA -> $888, every non-shared grey). A colour every team shares (retail $222) keeps its team line as before. Found by a code review plus a league user's penalty boxes lost to a picture. MV-confirmed in the game 2026-11-29 (3D80222E): the league ROM (benches restored) with the original game's picture plus an ad, imported for both rinks (the reverse one flipped) with (1) on. The 68 kept squares (48 bench, 20 box) matched the league ROM exactly on both rinks, map words and pixels. The league's grey and yellow boxes and the team-coloured seated players, top ones included, showed in play and both replay angles. The bench floor was exact (3.3 million pixels). The reverse map's rows 85-112: only the replay icon (rows 85-88, columns 32-39) is read from them, by ShowReplayIcon in a reverse replay; the three stars box always uses the play map; the camera shows rows 0-84 only | `genesisrink.ts`, `GenesisRinkPicture.tsx`, `screenset.ts`, `tests/benchfloor.test.ts` | Yes | Yes (MV) |
| Fans in the stands, one by one (NHL 94 and NHL '95; added 2026-11-28 from MV's reading; MV-confirmed in the game 2026-11-28 on both games: nhl94 outdoor ABA3F2A1, block A8FDCE2E, three E8363A4B, NHL '95 block F1E9CBDF, no hidden entry ever drew; the first NHL 94 build missed frames 14-18, the first NHL '95 build read the size from the wrong byte): showcrowd's sprites from CrowdSprites, found by `movea.l #CrowdSprites,a1; adda.l 4(a1),a1; move.w (Hpos).w,d4` (`227C xxxxxxxx D3E9 0004 3838`, NHL 94 at `$161DA` -> `$A4B54`, table `$A5A9E`; NHL '95 at `$A0C02` -> `$18B628`, table `$18C932`); frame f's entries from table + word f to table + word f + 1 (the table's length is word 1), 8 bytes: NHL 94 x, y, tile, attribute (size in its low byte), NHL '95 y, size, tile, x; size bits 3-2 width - 1, 1-0 height - 1 in 8-px squares; x and y signed (NHL '95 has pieces at y -5) and equal to the rink picture's pixels (drawGenesisRink), NHL 94's side-on frames to readHorBoard's. Fan frames: NHL 94 1-18 (steps; 14-18 the big ones, 76-80 entries, missing from MV's first listing, so the first build left fans drawing there: fixed 2026-11-28) and 19-25 (loud), side-on the same + 31; NHL '95 1-11. Never touched: penalty boxes (94 26-31 and 57-62, 95 12-17). A fan = entries whose boxes overlap, across frames (union-find): retail 102 (NHL 94, as MV counts), 59 (NHL '95, W18; its size is the low nibble of the size word's HIGH byte, the low byte being 0: the first build read the low byte, every piece 8x8, 85 fans, and left parts of hidden fans showing), side-on 8 groups; EVO v0.4.0 has 88 (some entries moved). Hidden: x + `$4000` (showcrowd's window check is a signed compare, window never past x `$200`, so it skips it, and the x comes back from the ROM alone); MV's `$7FFF` (or any far x) is read as hidden, shown again only from the ROM as opened. Auto-hide: after an import, a stroke (not the squares it merged elsewhere), Make it fit, a theme or a side-on picture, every shown fan whose box touches an 8 x 8 square whose drawn pixels changed (before vs after) is hidden; Show the fans on the rink picture (play view) and the side-on picture boxes them, a click hides or shows one. Project files: `screens.fans` {hide, show} as [frame, entry] pairs against the ROM as opened; Compare: "Fans in the stands". Put back the original rink restores the rink's x words as opened; the side-on's Put back the original shows its fans. No fans in the stands (noFans) is separate and hides them all | `crowdfans.ts`, `FansPicture.tsx`, `GenesisRinkPicture.tsx`, `HorBoardSection.tsx`, `tests/crowdfans.test.ts` | Yes | Yes (here) |
| Rink tools (2026-11-27, tool only or through the tested import): Make it fit (`importGenesisRink(..., fit)`: where a picture needs too many squares, the squares that differ least from another, times the places showing them, are swapped for the closest, lazily re-costed; until 2026-11-28 only the squares the picture adds went first, which changed what users drew (a hand-placed crowd), so since then fit=true takes the plain cost order, the rink's own and NHL '95's other map's squares included (near-identical boards/ice squares merge less visibly). Optional 7th argument `{ keep, allow }`, cells of this view (indices or {x,y} corners): a square shown in a kept cell is never swapped (everywhere, the other map too); with `allow`, only squares shown in allowed cells may go; if too little can go, RinkImportError with `over` = how many more must go ("Choose N more squares that may be merged" with allow). `at`/`places`/`pixels` count only visible changes (colour distance > 0). The page previews it (`RinkFitPreview.tsx`, 2x, clickable): Pick for me (yellow swaps, click to keep exact, green; Keep none) or I'll choose the squares (click to allow, blue; Pick for me's swaps tinted as hints); Put it in commits the previewed result, Cancel drops it); the drawing guide (`genesisRinkGuide`: grid, the band within two squares of the ice bright, centre logo block red); Edit the rink (PixelEditor, each stroke an import with fit 'keep-new': where there is no room, as on NHL '95 (444 of 444 squares used) or after a few new squares on NHL 94 league ROMs (CDL 366 of 371), the rink's own nearly matching squares are merged first so the stroke stays as drawn; every changed place (`RinkImport.at`) is outlined in yellow on the page and in the editor until hidden, or until Undo, Redo or any other change (the outlines belong to the ROM their change made); a stroke needing more than 16 merges (`MOST_MERGED`) is refused. See-through (colour 0) never matches a solid colour in the costs (W18's colour 6 is the backdrop's $EEE: a stroke once merged them unseen) (2026-11-28, the league's report that editing needed an import with Make it fit first); Copy/Stamp, copies snapped out to the 8 x 8 grid, stamps through afterStroke); a fixed palette for every rink file (rink's own colours, teams 0 and 1 on the benches, no per-team trim; SNES `snesRinkFileColours`), so files round-trip whatever teams the page shows; the branding pack (`screenset.ts`: Picture files' screens/ folder, each screen through its own page's import, files matching the ROM skipped); project files keep the Genesis rinks' tiles and maps (`genesisRinkBytes`); a cell in the rink's own lines (0 or 1) takes whichever of the two its pixels fit better, tie keeps its own (2026-11-28, the user's "zombies": people stamped over a line-0 boards cell lost their skin and clothes colours, which only line 1 has; team lines 2/3 and priority stay; the SNES import does the same between its rows 0 (boards, ice) and 1 (crowd), the same layout. SNES crowd animation (MV 2026-11-28): the game rewrites crowd tiles 1-65 in video memory, so any cell naming one animates; the import keeps those tiles but, since 2026-11-28, lets a cell the picture changes take a square of its own (no longer animating), leaving unchanged ones as they were; MV-confirmed 2026-11-28, NHL94_crowd_painted_over 2374D32D: painted cells still, the rest animates) | `genesisrink.ts`, `PixelEditor.tsx`, `screenset.ts`, `projectfile.ts` | n/a | Yes (here) |
| Whole Genesis rink, import (NHL 94; added 2026-11-27, MV-confirmed in the game 2026-11-27 (play and reverse, logos, replay icon, stars box, priority, ~140 reloads); MV's reading 2026-11-27): `importGenesisRink(rom, view, image, palette)` puts a 384 x 680 or 904 picture back into Rinktilelist (`view` 'play') or RevRinkTilelist ('reverse', found from updatescroll's `movea.l #RevRinkTilelist`) in place: the tile count stays (the EA logo at EASNcset and the faceoff close-up follow in VRAM, 2 tiles to spare; the reverse's must not pass the rink's); the last 24 tiles (home centre-ice graphics, loaded by setupice/ClrHor/ReloadRinkGraphics) and the 24 centre cells showing them (`isCentreIce`: columns 21-26, rows 44-47, NHL '95 42-45) are kept, and no other square may use those tiles (until 2026-12-31 a plain colour 3 square got one and could not be changed again), as are the replay icon (cols 32-39, rows 85-88) and on 'play' the three stars box (cols 13-18, rows 91-94) and any rows the picture leaves out; each cell keeps its palette line and priority bit (rows 78-84 boards/glass etc.), its pixels matched to that line (a see-through pixel is colour 0); squares deduplicated with flips; tiles of kept cells pinned. Too many squares: RinkImportError. Changes are ROM bytes (project files carry them in their patch) | `genesisrink.ts`, `GenesisRinkPicture.tsx`, `tests/genesisrinkimport.test.ts` | Yes | Yes (here) |
| Whole Genesis rink, export: `findGenesisRink` from setupIceRinkPal (`movea.l #Rinktilelist,a0; adda.l (a0),a0; moveq #$F,d0`; `$5605A` in NHL 94). Header: palette offset long, map offset long, tile count word (plain), tiles; palette 2 lines; map: width word (48), height word (113, NHL '95 85), cell words as the VDP has them. Lines 2/3 are the teams' (bench players). CDL Season 12 counts 456 tiles, the last two reading the palette's bytes, as the game does. The crowd, boards and benches are all in this map. Import: see the rows above | `genesisrink.ts`, `GenesisRinkPicture.tsx`, `tests/genesisrink.test.ts` | Not needed (read-only) | Yes (here) |
| Search box (website only): pages and their sections, this ROM's hacks, teams, players, and every paragraph of Help, Walkthroughs and the FAQ; a result is gone to, its tab or fold opened and it outlined. A new section needs a line in `PAGE_SECTIONS`; a hack is found by its place in the groups | `search.ts`, `src/searchindex.tsx`, `src/SearchBox.tsx`, `src/places.ts`, `tests/search.test.ts` | Not needed | Yes (here) |
| Logos of any size: cropped to the drawn part, shrunk by area average, never enlarged, colours reduced to what the picture may use; a picture at its exact size goes in pixel for pixel. Banners: bigger in the same shape only | `fitpicture.ts`, `anysizelogos.ts`, `tests/fitpicture.test.ts` | Not needed | Yes (here) |
| Note after renaming a team: which of its pictures still show the old one; NHL 94 Genesis letters the banners with `letterSeasonBanners` | `src/RenamedNote.tsx` | Not needed | Yes (here) |
| Real NHL season banners: a season's team placed in another city's slot (location differs) gets its banners lettered with its city on NHL 94 Genesis (`letterBanner`, as the team page's Banner lettering), giving the pictures more room once (`expandPictureSpace`, retail 1 MB to 2 MB) and only keeping it if the lettering then fits; banners shared with another team are left. Notes name teams still with another city's banners (SNES) or another team's logo | `seasonbanners.ts`, `seasonbuilder.ts` (`applySeason`), `tests/seasonbanners.test.ts` | Awaiting MV (nhl94_1987_88_v2.bin) | Yes (here) |
| Page error boundary: each page in `PageErrorBoundary`, keyed by page and by ROM opened; shows the error with Try again and Copy the details, or, for a module that failed to load after a site update, Reload | `PageErrorBoundary.tsx`, `App.tsx` | n/a | Yes (here) |
| SNES energy options on a later SA-1 60 fps build: playeracc's drain there is `lda frames / and #$7F / cmp dp / bcs`, where earlier builds have `and #$3F / bne`; `findDrain` knows both (the skip branch 2 bytes later, everything after it moved 2 bytes), so knockdown and hold energy, injury risk and skating costs no energy are offered there | `sneshacks.ts` (`DRAINS`, `findDrain`), `tests/snesdrain60.test.ts` | Same code paths as tested; build not MV-played | Yes (here) |
| Line names (`lineNames`, NHL 94 Genesis; added 2026-11-30 at a league's request, MV's reading; MV-confirmed in the game 2026-11-30, 067F7FD5 (names alone) and 560D7FBE (with the NLC copy, 8th "Def"): open and closed boxes, energy bars, faceoff windows, Edit Lines, a time-out at 4 on 4; Edit Lines reads linelist and the boxes the copy, so both hold the same seven): a setting of eight names joined by `|` (Sc1, Sc2, Chk, PP1, PP2, PK1, PK2, then NLC's). linelist (`$191A6`, 7 x `0006` + 3 characters + `00`; PlayerPositionText follows at `$191D0` (then PerLabels), read by its own address, so it cannot grow) rewritten in place, and the NLC copy's 8 entries where `nlcDefault` is on (`nlcListIn` takes any valid 8th entry); applied after `nlcDefault`, so re-applying the hacks keeps the NLC name. Readers: only the absolute operands `$8610` (DrawLineIcon, Edit Lines' "Sc1 Line"), `$B996` (SetLCmode2), `$FBF0` and `$FC00` (puckfaceoff2). Each name prints exactly 3 cells, padded with spaces: the closed box draws the energy bar where the name ends and steps back 5, the faceoff window adds 4 after the first name; a `00` in a name moves the rows a column left, a 4th letter runs past the frame (MV played both). The small font (`$AAC52`) draws A-Z, a-z, 0-9, space and `! " ' ( ) , - . / : ? _` (O and 0 one tile); `# $ % * + ; < = [ ] { }` draw marks, `& > \ | ~` and the backtick blank, `@` a black cell, `^` skips a column, `$12-$19` small marks, `$80-$FF` control codes or a jump through code bytes (crash). Checked only where the names change (`LINE_NAME_CHARACTERS`, not only spaces). Team Roster's page titles ("{  Scoring  1  }" ... at `$8CC6`, 16 bytes each) are separate and not changed | `hacks.ts` (`lineNames`, `lineNamesOf`), `HacksPage.tsx`, `tests/hacks.test.ts` | Yes | Yes (MV) |
| Hold A to change lines and keep the puck (`holdALines`, NHL 94 Genesis; added 2026-12-03 at a league's request; MV-confirmed in the game the same day, 62D5A28A and GLHL 564E55CF, all four pads, the goalie, stoppages with the box open, Off, Auto and penalty shots; one difference: A held from before the puck arrives dumps as the pickup ends in retail, and here does nothing until a new press, line changes Off too; A was down at 8 of 6,259 pickups in 38 games between people): doinput_ispc sets aholdtimer (`$FFD41E`, a byte a pad; pads 3 and 4 swapped in) to 15 at a press of A; released: dump (sflags5 bit 3, setpassmode `$BC06`); held to 0: dump and SetLCmode (`$B8F2`) together. `$B788`-`$B7FB` is rewritten in place (68 bytes and nops): at 0 SetLCmode alone with line changes On (OptLine `$D058` 0, sflags7 bit 4 clear) and no penalty shot (BA_PS_flags bit 2), else the dump; a count of 0 acts on nothing, so letting go after the box opened, or after picking its A row, dumps nothing. lineinput, setpersonel and check4bench (the carrier and players on pads stay on) are NHLPA 93's. The SNES has the box on Select, the puck kept. EVO has other code there. The computer's chk4lc still shoots the puck away (CompShoot) | `hacks.ts` (`holdALines`), `HacksPage.tsx`, `tests/holdalines.test.ts` | Yes | No |
| Line changes Off plays Sc1 (`offPlaysSc1`, NHL 94 Genesis; added 2026-11-30 at a league's request, MV-checked patch; MV-confirmed in the game 2026-11-30, 6C9D36C6: with Off both teams, the computer's too, on Sc1 all game, in period 2 and with the visitors (LA, the computer's) short-handed (the home team never played short-handed), the unpatched copy on NLC; On and Auto gave the same counts as the unpatched copy (each team's line and man advantage, every 4th frame, two periods), Auto playing Sc1 in both; Edit Lines with Off shows "Sc1 Line" over Sc1's players (retail showed that label over NLC's); a save's first line is Sc1): CopyTeamLines (`$171CE`, also the in-game Edit Lines' "Set Original lines") copies the team data's lines 2-8 (Sc1 first) to tmlines when OptLine is 0 (On), else NLC and lines 3-8. `tst.w (OptLine).w / beq.w $171F4` (`4A78 D058 6700 0020`) becomes `btst #1,($D059).w / beq.s $171F4` (`0838 0001 D059 671E`): On (0) and Off (1) copy lines 2-8, Auto (2) NLC + 3-8; SetupStart turns Auto into 0 (sflags7 bit 4) before a game anyway (MV). With Off nothing changes tmline (0), so Sc1 plays all game, both teams. MV: the goalie comes from tmgoalie, never a line's G byte; sublist substitutes look across tmlines (line 0 now Sc1's players); Edit Lines with Off edits line 0 (now Sc1) and EncodeTeamLines saves it; no shootout code reads tmlines (NOSE4Web's season shootout takes the game's shooter lists) | `hacks.ts` (`offPlaysSc1`), `HacksPage.tsx`, `tests/hacks.test.ts` | Yes | Yes (MV) |
| Genesis 94 shootout shooters from Sc1 (`shootoutSc1`; 2026-12-01, a league's request, MV's reading): homeshooters / awayshooters (6 words each) are filled only by InitShooters, called only from ClearShootout (the main menu's Shootout mode through SetupStart, and NOSE4Web's season shootout, so also the three-round shootout and the injured-shooter skip). It reads the team data's line 1 in ROM (NLC) at tmdata + LineSets, never tmlines, its first 6 slots (G, LD, RD, LW, C, RW) stored in reverse. At `$FC59C` (after adda.w LineSets(a1),a1 `D2E9 0006`) move.w #5,d0 `303C 0005` becomes moveq #5,d0 / addq.w #8,a1 `7005 5049`: line 2, Sc1, for every shootout. The ROM's Sc1, not lines edited in the game; tmlines would not do, as Shootout mode runs ClearShootout before the game's lines are set up | `hacks.ts` (`shootoutSc1`), `HacksPage.tsx`, `tests/hacks.test.ts` | Yes | Yes (MV, F0932CC9: Game Setup's Shootout lists exactly each team's data line 2 in RW, C, LW, RD, LD, G order, and Shootout SetUp still edits them; a season shootout build with the same 4 bytes takes Sc1 too) |
| Genesis 94 playoffs from round 2 (`playoffsRound2`; 2026-12-01, a league of 10 teams, MV's reading): MakeTree copies the draw row's 16 teams to potree and derives 15 winners by WinBits bits (round 1 0-7, round 2 8-11, semifinal 12-13, final 14); everything after runs from gamelevel (the round's gstruct, FigureJoy, ResolveGames, the password, the tree screen, the ticker's round, InitScores, the crowd's excitement). NewPO's clr.w (gamelevel).w / move.w #7,(bosgames).w at `$17D52` (`4278 CEEC 31FC 0007 CEEA`) becomes move.l #$00070001,($CEEA).w / nop (`21FC 0007 0001 CEEA 4E71`): gamelevel 1. Each draw holds its 8 teams twice, side by side (A A B B ... H H), so any WinBits bit picks the team; Team 1's first slot is even, so the user's team always goes on. Never fill the losing slots with other teams: Team 1 found in one leaves FigureJoy no game (gamenum -1) and EncodePW ends the playoffs. Cosmetic: the tree screen's earlier pages show round 1 with each team twice, no scores. NOSE4Web: Game page "Fill the draws for round 2" (`round2Draws`, 8 of the menu's teams per draw, every team in one); the check accepts such draws only with the hack in (`playoffsFromRound2`, `isRound2Draw`). A menu team in no draw still freezes new playoffs (teamsMissingFromDraws). The Game settings button shows only where the option can go in (`playoffsRound2Offered`; EVO has other code at `$17D52`). The ticker calls the first round "Quarterfinal", the tree "Quarterfinals" | `hacks.ts` (`playoffsRound2`), `menuteams.ts`, `check.ts`, `SettingsEditor.tsx`, `App.tsx`, `HacksPage.tsx`, `tests/hacks.test.ts` | Yes | Yes (MV, F0932CC9: New Playoffs entered by the pad for Team 1 = 0-9 at three seeds each, every tree right, Team 1 always at an even slot; best of 7 and single games played to the final; Continue Playoffs after a reset restores everything; the tree's round 1 page shows each team twice, as expected) |
| Other scores from the league's teams only (`menuTeams.otherScores`; NHL 94 Genesis and SNES; added 2026-12-02 at a league's request), for 4 to 17 teams in the menu. InitializeGameStructures makes 8 games of 16 teams, none twice, none of the two playing, picked below a count; with under 18 teams to pick from it never ends. Now it makes (teams - 2) / 2 games, picked below the menu's count. How many are shown comes from GetShifter (d1 = games - 1 by the saved playoffs' round, 8 / 4 / 2 / 1, in a regular game too), which says no more than that outside the playoffs. Genesis: `$18018` moveq #7,d2 becomes #games-1, the count at `$18033`; GetShifter's end `$1829C` (`5341 201F 4E75`) becomes bra.w to `$17BE4`, the unused PickStartingGoalie's first 20 bytes: subq.w #1,d1 / tst.w OptPlayMode (`$D048`) / bne / cmp.w #games-1,d1 / ble / moveq / move.l (sp)+,d0 / rts. Regular games, demos and shootouts are play mode 0 there (SetupStart). SNES: cpx #16 becomes games x 2; the marking of a team (71 bytes at InitializeGameStructures + 77) is written in 49, and the step takes the 22 left; GetShifter is written in the same 30 bytes ending in jml to it; play modes 1 to 3 are the playoffs. With 4 or 5 teams there is one game, which the ticker shows and the Other Scores screen does not (it lists none when the round has one) | `otherscores.ts`, `menuteams.ts`, `SettingsEditor.tsx`, `tests/otherscores.test.ts` | Yes | Yes (MV, 2F029024, 33B9C8A7, CD0B1DCE, D288B3CA, 53F3D246, 19E5FF53: league teams only, none twice, in regular games, after a demo and in shootouts. Genesis playoffs played to the Cup, and regular games after playoffs saved at rounds 2, 3 and the final. SNES: playoff round 1 played, later rounds and a regular game after saved playoffs by the code only. The SNES ticker can show nothing in an intermission, the original's rule: it skips games that are over or have a highlight waiting) |
| Penalty minutes and checks on the player cards (`cardStats`), and the line title there (`cardLineTitle`) (NHL 94 Genesis; added 2026-12-02 at a league's request). PrintGoalsAssists' last jsr printsmall (`$FAD78`) becomes jsr to code that prints two more rows as the game prints Assists: PIM from the team structure's + `$102` and Checks from + `$11C`, a byte a player (GetCardTeam `$FAF50`, AppendNumber `$F998E`). With Bodycheck statistics `$102` holds the checks given and penalty minutes are not kept: one row, Checks from `$102`. The title is PrintStartingLine's 13 letters at `$FA97A` ("Starting Line"), over the ROM's first line, NLC | `hacks.ts` (`cardStats`, `cardLineTitle`), `HacksPage.tsx`, `tests/hacks.test.ts` | Yes | Yes (MV, 2F029024, 33B9C8A7, CD0B1DCE: 678 digits read, all right, and the same as Player Stats; `$11C` is checks given, or with Bodycheck statistics `$102` given and `$11C` taken. Saved states leave out save memory: opening Player Cards from one in a fresh emulator stops with ADDRESS ERROR, in the original too) |
| The NLC line when no line is chosen (`nlcDefault`, NHL 94 Genesis; added 2026-11-30 at a league's request, MV's patch the same day; MV-confirmed in the game 2026-11-30, F184D092: a full game with pad 1 at home, time-outs at even strength gave NLC (and kept it), on a PP or PK gave PP1 or PK1 and cleared the flag, A after NLC gave the real Sc1 and B Sc2, NLC carried into periods 2 and 3, the closed box read "A NLC" with an energy bar and the faceoff names "Sc1 NLC"; pad 2 on the visitors and the bar's value not checked): with line changes On, a user who lets the faceoff line change box run out at even strength (the two teams' tmap equal) gets the team's NLC line (team data line 1, left out of tmlines with lines On: CopyTeamLines) and the faceoff screen prints "NLC". A team on NLC has tmflags (+$30; $C6FE home, $CA62 visitors) bit 5 set (bits 0-4 the game's; the structs are cleared each game) with tmline 0 (Sc1's slot), so getlchoice, CompLine and the penalty code see Sc1; the flag counts only while tmline is 0. Hooks (jsr + nops; code in free room): `$F69C` (`clr.w d2 / bsr.w lcfound`; even strength: lcfound row A, then tmline 0, the flag and `jmp setpersonel` `$15788`; otherwise `jmp lcfound` `$BB06`; d2 is cleared BEFORE the compare, as clr.w sets Z: MV's draft had it after), `$BB2C` (lcfound's `move.w d0,tmline(a2) / jsr setpersonel`, clearing the flag where a line is set, not at lcfound's start, which returns early for a row with no line), `$1584C` (SetPlList's line: tmdata `$1E(a2)` + the team data's LineSets word at +6 for a flagged team on tmline 0), `$12EB8` (getlinee: line 7 is the NLC line, for the closed box's energy bar), `$B974` (SetLCmode2's closed row: 7 for a flagged team; its bne.w moved to `$B97A` `6600 002C`, still to `$B9A8`; `$B980` is a branch target), `$FBD0` (puckfaceoff2's two names). linelist (`$191A6`, 7 strings of 6 bytes; the position names follow, so it cannot grow) copied to free room with `0006 4E4C 4300` as the 8th, the movea.l operands at `$B996`, `$FBF0`, `$FC00` pointed at it (the line editor's `$860E` stays). On a PP/PK a time-out presses row A as before. NLC carries over an intermission (SetupTeamForIntermission sets tmline 0 at even strength; MV offered a hook at `$1306C` to drop it, not used); the next box decides. The in-game Edit Lines cannot change NLC | `hacks.ts` (`nlcDefault`, `NLC_HOOKS`), `HacksPage.tsx`, `tests/hacks.test.ts` | Yes | Yes (MV) |
| NLC in Edit Lines (`nlcEdit`, NHL 94 Genesis; added 2026-12-29 at a league player's request, the layout theirs; needs `nlcDefault`, else it is left out; MV-confirmed in the game 2026-12-29, 399230D7 and 58DEFE44): with line changes On the editor shows NLC to the left of PP1 and PP2. Each team's NLC line is kept at RAM `$FFF840`-`$FFF84F` (8 bytes a team, home first; Match Viewer found `$FFE000`-`$FFFEBF` unwritten but for NOSE4Web's blocks), copied from the ROM by CopyTeamLines (each game's start and Set Original lines; hooks at `$171F4` for On and `$171D6` for Off; SetupStart makes Auto On, sflags7 bit 4 set, before a game's copy, and Auto never plays NLC, so editing it there changes nothing: MV, 2026-12-29). An edit lasts one game: Save Team Line's block has no room. StartHL2's `jsr clearTeamStats` (`$135D2`) goes through the block, which keeps the 16 bytes on the stack: another game's highlight sets up its own teams, and the game's own save and restore does not reach them (Match Viewer, 2026-12-29). `NLC_EDIT_CODE` (386 bytes, `docs/asm/nlclines68k.asm`) is one block: `$837E` (the cursor's move, LineCursorTable no longer read: a table of 4 bytes a line for up, down, left and right, places from the ROM's `$82F2` and LineIconPosTable so fewer skaters fit), `$857E` (the lines drawn together), `$85F2` (NLC at Sc1's place), `$863E` (its players), `$889C` (SetLineSlot). In place: `$8566` `7A06`->`7A07`, `$85EA` `1818`->`9898`, PP1's x `$87B0` 4->16, PP2's `$87B6` 16->28, linelist's operand `$8610` to `nlcDefault`'s copy. The ends of `nlcDefault`'s two readers and `nlcRoster`'s (`226A 001E D2E9 0006 4E75`, `NLC_TAIL`) become `jmp` to the block's start / `nop` / `nop`, which gives the RAM line with line changes On, else the ROM's | `hacks.ts` (`nlcEdit`, `nlcHooked`, `nlcTails`), `HacksPage.tsx`, `tests/nlcscreens.test.ts` | Yes | No |
| NLC in Team Roster (`nlcRoster`, and its title `nlcRosterTitle`; NHL 94 Genesis; added 2026-12-29 at a league player's request; MV-confirmed in the game 2026-12-29, 557074D3, 656EBD4E, C08F426E and 6ABC8571): TeamRosterScreen's pages are SelectedPlayerIdx (`$FFD5B2`) 0 goalies, 1-7 the lines, `$80` pixels each. NLC is page 4, before PP1, and PP1 to PK2 are 5-8; it is always from the team data's line 1 (or `nlcEdit`'s copy). The scroll limit `$8B14` `B07C 0380`->`B07C 0400`, the last page with five rows `$8C78` `0C78 0005`->`0C78 0006`, and `NLC_ROSTER_CODE` (118 bytes, `docs/asm/nlcroster68k.asm`) from `$8BBA` (the title), `$8C66` (the line) and `$89B4` (the page it opens on: the team's current line, NLC when `nlcDefault`'s flag, `$30` bit 5, is set on line 0). The title is 14 characters, centred, at +`$67`, between the arrows `{` and `}`; the game's own titles are 16 with theirs. The first version (94 bytes, live 2026-12-29, MV-confirmed) had NLC last, as page 8, "No Line Changes", from `$8BBA`, `$8C66` and `$8C78`, with PK2's title's last character `$8D4D` ` `->`}`; it is recognised and brought up to date when hacks are applied. The sites leave Edit Lines for fewer skaters' own bytes alone | `hacks.ts` (`nlcRoster`), `HacksPage.tsx`, `tests/nlcscreens.test.ts` | Yes | No |
| Line change box time (`lineBoxSeconds`, NHL 94 Genesis; added 2026-11-30 at a league's request, MV's reading; MV-confirmed in the game 2026-11-30, A41167BC and 6EF29943 at 4 s: 41 of 46 untouched boxes timed out at 240 frames, home and visitors, with and without the NLC time-out; the other 5, after penalties, at 213 frames, as retail's first count after a penalty takes 27-28 frames at once (retail 333 for 360); B pressed 60 frames in closed the box on that frame, 34 boxes): StartFaceoffLineChange stores frames in the puck object's temp1 / temp2, `move.w #$258,$40(a2)` (home, immediate `$F604`, 10 s) and `move.w #$168,$42(a2)` (visitors, `$F5F4`, 6 s); UpdateFaceoffLineChangeTimer subtracts the frames gone by and at zero, box still open, takes row A (`clr.w d2 / bsr lcfound`, or NLC with `nlcDefault`). Nothing else reads them (box drawing, energy bar, SetFaceoffComputerLine don't); a team without a pad gets -1 (no timer). MV measured 600 frames (10 s real, 25 game seconds). The setting 1-10 writes N x 60 into both; 0 is the original pair. NHLPA '93 (`$C1A0` / `$C190`) and NHL '95 have the same 10 s / 6 s | `hacks.ts` (`lineBoxSeconds`), `HacksPage.tsx`, `tests/hacks.test.ts` | Yes | Yes (MV) |
| NHL '95 line options (`nlcDefault`, `offPlaysSc1`, `lineBoxSeconds`, `lineNames`; added 2026-12-04): NHL 94's four, for retail, W18 and W18p; the places are in section 11. `holdALines` is not offered: NHL '95 already opens the box from a held A and keeps the puck | `nhl95hacks.ts` (`NLC_PARTS95` and the parts by it), `Nhl95HacksPage.tsx`, `tests/nhl95lines.test.ts` | Yes | Yes (MV, 2026-12-05: retail, W18 and the merged builds; see section 11) |
| SNES line change box time (`lineBoxSeconds`, an SNES amount; added 2026-11-30 at the user's request, ported from the Genesis): puckfaceoff (abdulahmad NHL94SNES `puckfaceoff.asm`) gives a pad's team its box timer as `lda #$0168 / sta temp2,y / txa / lsr / sta temp4,y / bra` (visitors) then `lda #$0258 / sta temp1,y / txa / lsr / sta temp3,y` (home), counted down by d7; at zero, box open, `stz d2 / jsl lcfound` takes the first row; the faceoff waits for both. Found by `LINE_BOX_SITE` (`a9....99....8a4a99....80..a9....99....8a4a99`), once in every build checked: NHL94.smc / Classic / 2on2 `$FB4F7` and `$FB504`, nhl94snes_2026 `$FB51D`, SA-1 and nhl94_2026 builds and the 1996 World Cup `$FB597`, SA1_60fps_league `$FB5AB`, SDL16 `$FB6F7` (temp1 `$1003` in LoROM, `$7003` in SA-1); NHLPA '93 has the same code at `$264E`. The home timer runs twice as fast: pucknorm_move, called by puckfaceoff every frame, counts down the same word (the puck's temp1) for its every-5-frames wait, so the original home box lasts 300 frames (5 s real) and the visitors' 360 (6 s). 1-10 writes N x 120 to home and N x 60 to visitors; 0 is the original pair. MV-confirmed in the game 2026-11-30: N x 60 on both gave home 120 frames and visitors 240 at 4 s; `$01E0` home timed out at 239-245 frames (retail and SA-1); the faceoff follows (the game's own 180-307-frame wait), a pick closes the box the next frame (34 of 34), penalty faceoffs ~28 frames shorter as in the originals | `sneshacks.ts` (`lineBoxPlaces`), `SnesHacksPage.tsx`, `tests/sneslinebox.test.ts` | Yes | Yes (MV) |
| SNES NLC line when no line is chosen (`nlcDefault`, an SNES hack; added 2026-11-30 at the user's request, Match Viewer's SNES patch, which MV played on its own builds: every even-strength time-out turned NLC on, a PP time-out gave PP1 and cleared it, B over NLC gave Sc2 / PP2, the closed box shows "Y NLC" with its bar and the faceoff window "Sc1 NLC"): as the Genesis's. With line changes On, LoadTeamLines copies lines 2-8 and leaves NLC (line 1, the team record's offset word +$0C) out. The flag can't be a tmflags bit (puckfaceoff2 writes $0004 over all of tmflags at each faceoff), so it is a word a team in free RAM: `$7E:EFF0-$EFF3` (LoROM), `$40:A000-$A003` (SA-1), never written by the originals in whole games (MV); no NOSE4Web hack uses them (the intermission report has `$7E:EF00-$EF6B`, the shootout `$7E:F0F0` up, SA-1 `$40:4800-$5FFF`). Hooks (tmline stays 0): puckfaceoff's time-out `jsl lcfound` -> TimeOut (even strength: row A, then line 0, the flag, setpersonel); lcfound's `sta tmline,y / lda #$FFFF` (clears the flag); SetPlList's `lda tmline,y / asl x3 / sta d0 / adc a1 / sta a1` (with the flag, the NLC line); getlinee's `lda d0 / asl x3 / adc a1 / sta a1` (line 7 = NLC, the energy bar); SetLCmode2's closed row `lda tmline,y / sta d0` and puckfaceoff2's `inc printx / dec printy` (show line 7); LoadTeamLines' `lda.l OptLine` (clears the flag at game start); linelist's three readers re-pointed to a copy with an 8th name. $133 bytes of code, generated in TypeScript (`nlcCode`) from MV's nlc_snes_source.asm and per-build data (`NLC_BUILDS`: retail $9F:B5C1 / $9F:E02E / $9F:D5BD / $9F:DF3A / $9F:D392 / $9F:ADF9 / $9B:9377, reads $9F:AE02 / $AE20 / $D3C0, list $80:D6BE; 2 MB and SA-1 likewise), placed in unused room in bank $9B, $80 or $BF; matches MV's three assembled test builds byte for byte at MV's places ($9B:FC00, $BF:F000). A build is known by the original (or hacked) bytes at every hook; the team records' bank (SetPlList) is read from the team table. Offered on the 1 MB game and its edits (Classic, organ, 2-on-2, pond hockey, SDL16), the 2 MB build, the SA-1 builds (32-team, World Cup); not on SA1_60fps_league (its list and readers are elsewhere) | `sneshacks.ts` (`nlcPlaces`, `NLC_BUILDS`, `nlcCode`), `SnesHacksPage.tsx`, `tests/sneslines.test.ts` | Yes | Yes (MV, 2026-11-30: NOSE4Web's builds 0C70507C / EBF83BD2 / B5189DA3, code at $9B:FECD equal to MV's own assembly there; even-strength time-outs gave NLC (1969/1970, 1718/1719, 220/221 samples), PP and PK time-outs PP1 / PK1 with the flag cleared, B over NLC Sc2 / PP2) |
| Shootout shooters from Sc1 on the SNES and NHL '95 (`shootoutSc1`, 2026-12-04, read from the disassemblies): both games fill the starting list from NLC too. SNES: InitShooters (called only by PlayShootout, so Shootout mode and the season shootout) copies 8 bytes from the team's record at its offset word +`$0C` (line 1); `ldy #$000C` -> `ldy #$0006` (byte `$4DED` in retail), the word LoadTeamLines uses for line 2, Sc1. Found by `a4..a9..0085..b9....85..a0..001877..85..a90700 85..e220a7..87`, once in every SNES ROM here. NHL '95: InitShooters reads save RAM's lines (SRLines `$3E14`, `$82` a team on the bus), set 1 = NLC; `movea.l #$207C28,a1` at `$9DAB0` -> `#$207C38`. SRLines follows trades; the game's Edit Lines saves elsewhere. No RAM or ROM room used | `sneshacks.ts` (`shootoutSc1Places`), `nhl95hacks.ts` (`shootoutSc1_95`), `tests/shootoutround2.test.ts` (the routine run for every team, `tests/cpus.ts`) | Yes | Yes (MV, 2026-12-05, SNES 1 MB, 2 MB, SA-1, NHL '95 retail and W18: the shootout lists each team's Sc1, goalie first; injured shooters skipped on the SNES, and on NHL '95 the game and box marks skipped, the period mark still shooting; three rounds, early end and sudden death on all five) |
| Playoffs from round 2 on the SNES and NHL '95 (`playoffsRound2`, 2026-12-04): as on the Genesis, NewPO starts the round at 1 and each draw holds 8 teams twice. SNES: `lda #0 / sta.l playoffRoundIdx` -> `lda #1` (one byte, `$E992A` in retail; found by `a5..8f......a9..008f......a907008d....af......c90200f0`, once in every SNES ROM here); the password holds the round (0-3). NHL '95: `$87A30` (see section 11's table); the saved playoffs hold it, and a season's own playoffs never use NewPO. MakeTree builds the tree from the ROM's draws each time, so changing the draws changes playoffs under way, in all three games. Check ROM also objects to draws not in pairs with the option on. NHL '95 has no Teams in the menu, so the fill button uses every team but the All-Stars. No RAM or ROM room used | `menuteams.ts` (`snesRound2Place`, `ROUND2_95`), `sneshacks.ts`, `nhl95hacks.ts`, `check.ts`, `tests/shootoutround2.test.ts` (NewPO, EncodePW, the password or save and MakeTree run through whole playoffs, single games and best of 7, for ten Team 1s) | Yes | Yes (MV, 2026-12-05, the same five ROMs: 30 SNES and 20 NHL '95 New Playoffs draws right, every series from 0-0; best of 7 and single games to the Cup; a loss ends the playoffs; SNES passwords and NHL '95 Continue Playoffs restore the tree, round, games and wins. One W18 crash late in a long losing run was W18's own bug, not this option (MV, 2026-12-06): in season and playoff games GetRosterNameTail (trade95.asm) takes any roster id `$1Exx` as a created player and the team as `id >> 8 & $1F`, safe for retail's 28 teams but not W18's 34. Team 30's players are read from SRCreatedPlayers (wrong names, numbers and ratings; a large first word there is taken as a name length, and the copy at `$7D234` overwrites work RAM from `$C000`, here at the three stars), and teams 32 and 33 read as teams 0 and 1. Any season or playoff game with those teams, round 2 or not. On the SNES, New Playoffs after finished playoffs keeps the old WinBits until the first result: the original NewPO never clears WinBits either, and ResolveGames replaces each round's bits when it ends) |
| SNES line changes Off plays Sc1 (`offPlaysSc1`, an SNES hack; added 2026-11-30, MV's reading and test builds): LoadTeamLines' `lda.l OptLine / bne` -> `bra` (`D0 33` -> `80 33`; file $D937B retail, $D938E 2 MB, $D92C9 SA-1), so Off copies lines 2-8 as On does. Found by `afc634....33` (or, with the NLC line in, its jsl there to code starting `phx / ldx a2 / lda #0 / sta.l`), once in every SNES ROM here. MV: retail and SA-1 played Sc1 with Off; the 2 MB build's NLC equals Sc1 for all 32 teams, so no difference until one changes; with Off, Edit Lines still labels line 0 "Best Line" | `sneshacks.ts` (`offPlaysSc1Places`), `SnesHacksPage.tsx`, `tests/sneslines.test.ts` | Yes | Yes (MV, 2026-11-30, NOSE4Web's builds: with Off, line 0 Sc1 for both teams and Sc1 on the ice; with NLC in, LoadTeamLines reads `22 C8 FF 9B 80 33`, the jsl still clearing the flag) |
| SNES line names (`readSnesLineNames`, `withSnesLineNames`; added 2026-11-30, MV's reading): linelist (`%String` "Sc1"..."PK2", each a length word 5 and 3 characters) is read only by the line change box (SetLCmode2) and the faceoff window (puckfaceoff2, twice), each `lda #bank / sta a1+2 / lda #list / sta a1` then Fprint; Edit Lines prints LineMenuNames / BestLineNames and Team Roster RosterLineNames. Not at a fixed place ($80:D6BE retail, $80:D6C6 2 MB, $80:D86C SA-1) and followed by the period labels, so names are changed in place, exactly 3 characters (padded with spaces). Found as the one list read by exactly three readers; with the NLC line in, its copy (8 names) gets them and the original the first seven, so they stay when NLC comes out. The small font draws A-Z a-z 0-9 space ! " ' ( ) , - . / : ? as themselves (0 and O alike); $ is ©, * a tick, < a bar, [ ] { } arrows, @ blank, & ~ and control codes nothing. Not an Apply hack: the SNES Hacks page's "Put in these names" changes the ROM at once; on the hack sheet under Edit Lines and controls when not the original | `sneshacks.ts`, `SnesHacksPage.tsx`, `hacksheet.ts`, `tests/sneslines.test.ts` | Yes | Yes (MV, 2026-11-30: "Ln1" / "Ln2" / "NLC" in the closed box and the faceoff window on all three builds) |
| SNES puck friction fix for the SA-1 builds (`puckFrictionFix`, an SNES hack; added 2026-11-30 at Match Viewer's request, from 8 recorded World Cup games: a sliding puck kept 0.788 of its speed a second on the SA-1 builds (2E8759F1, 216B4903) against 0.882 on the LoROM ones): the SA-1 runs a game step every frame (timestep 1) and updateplayers' gliding table .22 starts `$FF, $FF`, so the puck lost 1/256 a frame, twice the original's 1/512. The `and #$FF / sta d2` after the `lda.l .22-1,x` (gliding objects only; .21, the skaters', has its own) becomes `jsl / nop` to 35 bytes that do them, then with d2 `$FF` and X (timestep) 1 and gameframes (gameloop's step count, cleared at each faceoff) having the tested bit set, drop the jsl's return, `tyx`, `jml .10` (skipping .1xx's two multiplies, as puckFriction's own skip). The bit follows the ROM's puck friction: 1 at 9 (off), `1 << (n-9)` at 10-12 (puckFriction already lets only 1 step in 2^(n-9) through, by the low bits; the next bit up halves that), 0 under 9 (their own per-frame tables; 8's first entry is `$FF` too, so it must not skip). So applySnesHacks takes the fix out and puts it back whenever puck friction changes (`frictionChanges`). Found through `frictionSite` (puckFriction's pattern, now also with the fix's jsl in place of the and / sta); choppy ice's hook (.1xx) is separate. Offered only where the game's variables are moved by `$6000` (the SA-1 builds; `shift`), else not offered. Timestep on the SA-1: gameloop sets it from the frames gone by (`lda Vcount / sec / sbc OldVcount / sta $C1 / sta timestep`, file `$F8564`, and a second loop at `$F9056`), so above 1 when a step runs long; a routine at file `$FE2A4` sets it to 2; the fix acts only at 1, and at 2 the table's `$FF` is already right | `sneshacks.ts` (`puckFrictionFixPlaces`, `frictionSite`, `frictionNow`), `SnesHacksPage.tsx`, `tests/snesfrictionfix.test.ts` | Yes | Yes (MV, 2026-11-30, 34F0B622 / 11112955 / 7A7829CD: placed slides kept 0.887-0.888 a second (theory 0.889; originals 0.786-0.789, retail 0.867-0.873); computer games 0.887 / 0.886 (originals 0.784 / 0.783, retail 0.879); puck in the air 1.000; skater speeds unchanged; loose distance per release speed 4.25 to 4.91 (retail 5.03); timestep 1 every frame in play, alternating 1 and 2 in the replay (fix idle), the first step after a pause 31-34; choppy ice ramps 0.886 to 0.862. Not tested: puck friction 9-12 with the fix) |
| SNES 60 fps timing fixes for the SA-1 builds (`sixtyFpsFixes`, an SNES hack; one option on the pages, "SA-1 timing fixes", with `puckFrictionFix` as its part: `SNES_PART_OF`, `snesHackShown`, merged 2026-12-01 at the user's request; the part shows alone only in a ROM that has it without the whole; the faceoff swing SPAfaceoff left out of the animation part 2026-12-01 (MV: retail faceoffs run mostly at timestep 1, the swing 21-24 frames, median 22-23; the fix gave 25, the SA-1's own 22; the hook's code tests lda SPA,x / cmp #SPAfaceoff, found from faceoffinput, and the morning's version without the test is recognised as earlier and updated); added 2026-11-30 at the user's request, from an audit of the SA-1 source and the original disassembly; McMarkis's own `docs/FPS60_FRAME_AUDIT.md` lists most, unfixed but for the energy roll): the SA-1 runs a game step every frame (timestep 1, `$6ADB`; gameframes `$7D6D`, counted a step at a time by gameloop, cleared at faceoffs), the original mostly every 2 frames, so once-a-step counts and rolls ran twice as often a second. Parts (file offsets in nhl94snes_SA1 / nhl94_2026 / SA1_Original / the World Cup ROMs; SA1_60fps_league a few bytes on): (1) animations: updateanim takes timestep off SPAcnt and, below 0, goes to the next frame and loads its delay D at `.3x: sta SPAcnt,x` (`$F2500`); a frame lasted 2 x (D/2 + 1) frames in the original (2 a step), D + 1 at timestep 1. The store becomes `jsr` to 20 bytes in updateanim's own bank ($9E) that store D with bit 0 set at timestep 1, so each frame lasts (D or 1) + 1 = 2 x (D/2 + 1) frames timed from its own start (the first version, a game-wide 2/0 alternation on gameframes parity at the `sec / sbc`, ended frames begun on an even step a frame early: MV, faceoff swing 6 a step against retail's 6-7; MV passed it otherwise: pass 34, fall 138, sweep 22, stumble 42.5, upended 154, one-timer 24 frames vs retail 34 / 137 / 21 / 43 / 152.5 / 24); (2) skating energy, playeracc `lda frames / and #$3F / bne` (`$F2890`): `#$7F` where the ROM has that form (McMarkis's fixed `and #$7F / cmp d7 / bcs`, as in SA1_60fps_league, left alone; findDrain knows the new form); (3) check4check's two `randoma(d0) < 4` rolls a step: the second's `cmp #$0004` becomes `cmp #$0000` (`$F21A2`), one roll a frame; (4) puckstick's steal `jsl randoma / cmp #3 / bcs` (`$F76C6`): jsl to code that gives no steal on odd steps at timestep 1, half the odds (MV, 2026-12-02, 25 whole computer games a build, LA at Montreal, a minute with the clock running: retail 1.27 +-0.09 steals a minute, unfixed 1.94 +-0.11, half the odds 1.13 +-0.08, McMarkis's range 1.5 times as long, b856c2fa, 1.43 +-0.11; rolls 15.0 / 24.4 / 26.6 / 26.7; McMarkis's own count had retail 2.33 and 31 rolls, with pad 1 left on the home team at Player Select, idle, as McMarkis confirmed: MV had 2.79 and 31.9 that way); (5) the loose puck whistle, pucknorm's temp2b reloads `#$78` (`$F5D3A`, `$F5E3B`): `#$F0`, 4 s; (6) assbreakaway .4's shoot rolls `and #$0F80` / `#$0600` (`$F659C`, `$F65A8`): `#$0FC0` / `#$0700`; (7) the carried puck, pucknorm's quarter of the gap a step (`lsr / lsr / bit #$2000 / beq / ora #$C000`, `$F5D8A`, `$F5DA5`): jsl to code giving 0 on odd steps at timestep 1, else the quarter (McMarkis's way; before 2026-12-02 1/8 + 1/128 a frame, which in whole pixels left up to 7 on one side against 3). The versions before are recognised as earlier and updated. McMarkis's builds since 2026-12-01 (main d766e19d) have their own fixes in the source, seen by his step between updateplayers' `sta d2` and `.1xx` (`ownSa1Timing`, `cpx #1 / bne / lda gameframes / lsr / bcs / tyx / bra`): both options are then not offered, `puckFriction` takes other code there (`ownFrictionCode`, which goes to `.1xx` or `.10` itself), and `penaltyShotFixes` finds his whistle count (`STILL_BEFORE_OWN`); MV, 2026-12-02, on his build EC8ABAAB: penalty shots wrongly retaken 57 of 60 (stopped puck) and 7 of 27 (net knocked off) before the fix, none after; a loose puck keeps 78% of its speed a second at friction 8, 89% unchanged, 94% at 10; (8) StopNA's halving of a pad goalie's speed (`$F2573`): jsl to code that leaves on odd steps at timestep 1; (9) added 2026-12-04 at the user's request, collisions between players: checkplcoll's `lda pflags,x / bit #$8000` (`$F1488` in SA1_Original) becomes `jsl` / 2 NOPs to code that comes back with A 1 (so its `bne` leaves) on odd steps at timestep 1. A step of contact adds at least 5 to impact, drained by d7, and a hit's force (relative speed times distance) is higher caught a frame sooner. MV-confirmed the same day (0ED3B140, and D30876E4 for the World Cup build), 70 computer games each (`snes_breakaway_check.py`), for equal playing time (MV's start states give the original's first period 3:14-4:04 on the clock and the SA-1's about 4:57, so its plain per-game counts make the SA-1's gaps too big): falls 45.6 +-0.9 a full game in the original, 58.2 with parts 1-8, 46.6 with this; checks 48.5 / 56.5 / 43.7 (about 10% under); penalties 2.78 / 3.54 / 3.24; breakaways 2.71 / 3.16 / 3.08 and goals 2.30 / 2.54 / 2.68 (within chance, +-0.2); interference 0.79 / 1.49 / 1.35 and falls at a goalie 5.0 / 7.1 / 7.3: still high with part 9 alone, so (10), the step back, added later the same day: checkcoll's `.t3` (`lda SPA,x / cmp #SPAboardfront / bcs / lda OldXpos,x / sta Xpos,x / lda OldYpos,x / sta Ypos,x / rtl`) puts a player who touched another back where they were a step before, which at timestep 1 is half as far, so the two stayed in touch about twice as long (frames of contact a full game, original / part 9 / with this: skaters 4,773 / 8,219 / 5,054, with a goalie 368 / 842 / 459). Part 9's code keeps each player's OldXpos, OldYpos and gameframes on the step it skips (BW-RAM `$40:5850`, `$40:5868`, `$40:5880`, a word for each of the 12 objects, X under `$18`), and `.t3`'s twelve bytes become `jsl` / 8 NOPs to code that on the step after puts the player back there, 2 frames; on any other step, as the game does. 24 computer games (trial 46D4EBCA, the same code put elsewhere in the ROM): interference 0.79 +-0.18 a full game, falls 46.3, checks 44.0, penalties 3.22; MV-confirmed the same day (6EC086FE, 70 computer games, a full game): interference 0.91 +-0.12, penalties 2.86, falls 46.9, breakaways 2.97, goals 2.38, all within chance of the original; checks 44.9 +-0.8, 7% under it (3 standard errors); contact (24 more games, original / part 9 / with this) skaters 4,667 / 8,476 / 5,195, with a goalie 401 +-41 / 677 / 508 +-53, falls at a goalie 5.0 / 7.3 / 6.3 +-0.5; nobody skated through anybody in 3,196 set-up meetings; nothing else writes `$40:5850`-`$40:5897`, and of 12,929 times a player was put back none was from more than 10 units away, through 92 faceoffs and 75 changes. Not played on the World Cup build. Skaters went through each other in 2 of 3,569 set-up meetings (original 2 of 3,263); bursts, holds, hooks and checks after the whistle work as before. World Cup, 70 games each, all finished: fights 1.55 to 1.37 +-0.06 a full game (may be chance), falls 50.6 to 41.8, checks 48.9 to 39.7. Tried and left out: the impact floor alone (2 and 3 in turn: falls nearly as high), and playeracc on even steps at d7 2 as well (neither penalties nor interference came down). A ROM with parts 1-8 or 1-9 only is recognised as an earlier version and updated on request (or when the puck friction setting changes). The code of parts 4, 7, 8, 9 and 10 in one run of free room, bank $9B then $80. MV, first version (758C45FD, 82B47910), passed: animations (above), energy -14.0/s (retail -14.2, unfixed -22.5), check4check (assnearest's .9 reaches it every step), the still-puck whistle 242 frames (retail in loaded play runs 2 frames a step 85-90% of the time: 4 s), the carried puck (about the same distance, a little further back), the pad goalie frame for frame; steals and breakaways too little data. Dropped after MV's tests: pspuckback's limit (retail runs a penalty shot at timestep 1 throughout, ending at 48 frames there too; doubling made 96); assnearest .8's chase and asswingo / asscentero's new spots (their rolls sit behind the assignment timer temp1, counted down by d7 and reloaded from aioff / aidef, so already real time: halving gave 14.4 chases a minute against retail's 23.6). Shots, closed (MV, second version): logged at doshot, the arithmetic is the same on every build (a forehand, Shot Power 12, full energy, 19 in gives 88 out); the first version's gap was the test setup (each 2 MB build's own start states gave other shooters, Shot Power 8-15 and lower energy, and more backhands). The windup's top passspeed: retail 37, unfixed 35, fixed 39; computer games' median shot speeds alike. The earlier reading: full-power shots measured slower with the first version (60 placed shots, A held 4 / 12 / 24+ frames: retail 12,136 / 17,320 / 23,921; SA-1 unfixed 10,702 / 15,041 / 19,756; fixed 9,068 / 12,974 / 18,705). Speed per frame held is 648 / 542 / 488 and the intercept over it about 15 in all three, so passspeed (15 + d7 a step in ShotMode while SPAnum < $10) grows a frame at a time in every build and the windup is not the cause: it is a factor on doshot's speed (passspeed x (makepde(shotspd) + 20) x $2570, makepde the rating scaled by the shooter's energy tmpde; a backhand, SPAshotb, takes a quarter off: 0.75, as the fixed build's 488 / 648). Left out until part 9: checkplcoll's impact build-up and the checkint / checkcheck / checkfight rolls on contact (MV measured build-up in sustained contact at 120/s retail, 148-155 unfixed, 168-170 fixed, contact a median 2 frames in all); noturn0's first turn step (at most a frame); asspassrec's 50% one-timer request (no real difference); the replay length, camera, crowd and third-period song (not play). Needs `puckFrictionFix` (NEEDS: the page turns it on with the fixes) | `sneshacks.ts` (`sixtyFpsPlaces`, `sixtyEnv`, `DRAINS`, `NEEDS`), `SnesHacksPage.tsx`, `tests/snessixtyfps.test.ts` | Yes | Yes (MV, second version 561DDB85 / C95421A9: animations match retail at 2 frames a step; the faceoff swing (SPAfaceoff at $F600; $F62A is SPAfaceoffr, the computer's 1-in-8 reverse pull) 25 frames against retail's usual 22-23, so left out since; energy -14.7/s against -14.2; checks 15.1/min against 16.2; chases 22.1 against 23.6; 2026-12-02, D9DF0AE7 / 4137EB22: the new carried puck's median distance from the carrier 15.3 against 15.8, at rest within 0.4 on average and 2.3 at worst; the rest as before) |
| Fight majors paired by the penalty, and a hurt player's box time ended (`syncFightPairing` in `fightpairing.ts`, NHL 94 Genesis; 2026-12-02, replaces the row below; the GLHL's "30-minute power plays"): the GLHL made an injury's Roughing (`$12`) 4 minutes, as its fights are, so the row below's rule left the byte at 5 and nothing paired. Five places, in the original's bytes, on every save of a ROM with fighting in or whose `$26` / `$28` are not 5 minutes (else the original's bytes go back; all left alone if one has other code): `$1228C` (14 bytes) `72DA D200 5701 6406 08F8 0005 C2F6` sets the pairing bit for penalties `$26` and `$28` alone (moveq #-$26,d1 / add.b d0,d1 / subq.b #3,d1 / bcc); updatepentime_ut `$12900` `0832 0006 0066` -> `7450 C432 0066`, so a hurt player (bit 12) counts down as the coincidental do and ends at `$1000`, off the list; GetLowestPen `$12A42` `0802 000E 66EE` -> `B47C 1000 64EE`, the power-play clock passes over hurt, coincidental and just-called times; PenGoalStuff `$12874` `0831 0006 2066` -> `7050 C031 2066`, a power-play goal does not let a hurt player out. `Fighting` and `Fighting *` must still have the same minutes to pair. GetLowestPen's second loop, the power-play team's own list, `$12A68` `0833 0006 2066` -> `7250 C233 2066` (MV's: a hurt player first in it stopped the loop early, the clock showing 1:58 for 3:57; d1 is free, its one caller being updatepwrplay `$12AFE`). MV, 2026-12-02, on the first four places (E57E41F9 before, 4DFFF6DF after, CE51C3CE retail): before, 0 of 29 fights paired and a hurt loser's word ran past `$1000` (the clock draws such times 10 minutes low: 67:41 as 57:41; 51 to 57 minutes seen, not 30); after, 67 of 67 (league, all in play) and 14 of 14 (retail, 9 after the whistle) paired, 4-minute Roughing normal and unpaired, hurt players' words ended at `$1000` with minors too, a power-play goal let out the right player, minors, two at once and 5-on-3 as before. The fifth place: right in MV's four runs on a patched copy. With three or more counted players in one box the clock can be wrong, the original's own formula | `fightpairing.ts`, `settings.ts`, `SettingsEditor.tsx` (note), `tests/settings.test.ts` | Yes | Yes (MV) |
| Earlier version, replaced on the next save: fight majors paired at the fights' minutes (NHL 94 Genesis; added 2026-11-30 after a league's report, MV's finding): InProgress pairs two equal box times as coincidental only at `cmp.b #5,d2` (`$1228C`, minutes byte `$1228F`). A ROM whose Fighting / Fighting * (penalties `$26` / `$28`) are not 5 minutes paired nothing: two healthy fighters left both teams short; a fighter hurt by chaos's patch keeps its `$1000` bit so does not count, leaving the other team a power play for the winner's whole major (the league's "4-minute power play with nothing in the summary": the winner's Fighting * is the entry), and afterwards the hurt fighter's word counts down through `$1000` to `$0FFF` (4,095 s) and keeps his team short from the next recount until a power play goal or the game's end. No injury roughing is involved (chaos's patch calls setInjuryType itself and never reaches FallDown's roughing `$1448C`). `writeSettings` sets the byte to the fights' minutes when both are equal and no other penalty has as many (else minors would pair too); 5 always. MV played the one-byte change on the league build: every fight major paired, the hurt fighter's word ended at `$1000`. MV-confirmed in the game on NOSE4Web's build 2026-11-30 (6EF29943, as built and with penalty time 120 / fight time 5:00, losers hurt and not): all 37 fights paired ($612C / $612C, $60F0 at 4:00; hurt $712C against $612C), strength matched the counted penalties, hurt fighters' words reached `$1000` and left the box list, no stray power play; the power plays left were logged penalties, mostly Fight Instigator. A NOSE4Web save also NOPs the checksum-check jsr at `$300` and clears `$FFAC0` (as every save) | `settings.ts` (`syncFightPairing`), `SettingsEditor.tsx` (note), `tests/settings.test.ts` | Yes | Yes (MV) |

### Planned / not built

- (none: the rink import on all three games, per-team rink and crowd colours and pre-game songs are built; see the rows
  above.)

## 21. How to extend this document

Add one section per feature per game, numbered after the last feature section, and add a "Yes" in section 20.
Copy this template; cite file and function names for every fact and mark inferences.

```markdown
## N. <Game>: <feature>

### What it does (for the player)
### Origin and credit
### Where it lives            (addresses as $XXXXXX / $FFxxxx, original and new bytes, table formats)
### Applying and removing
### Detecting                 (off / on / unknown rules; older or third-party versions)
### Interactions              (other options, free room, RAM, menus)
### Gotchas
### Files and tests
### Status                    (game-tested? quote the page text)
```
