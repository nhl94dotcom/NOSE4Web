import { SNES_FIGHT_BONUS_DEFAULT } from './core/snesfight'
import { HitsTable } from './HitsTable'
import { snesCodeInPlace } from './core/snes'
import { clockTime, penaltyLengths } from './core/penaltytime'
import { SNES_HACK_GROUPS } from './core/hackgroups'
import { SNES_ROM_BOT_CREDIT, SNES_ROM_BOT_TEXTS, snesRomBotMarker } from './core/snesrombot'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { layOnSnes, snesAmountsFor, type HackDraft } from './hackdraft'
import { PageHelp } from './PageHelp'
import { PendingBar } from './PendingChanges'
import type { RomProject } from './core/rom'
import { CopyHacksButton } from './CopyHacksButton'
import { HackShortcuts } from './HackShortcuts'
import { HacksIntro, OvertimeLengthLink, RECOMMENDED_TITLE } from './HacksIntro'
import { hackSheetDiscord, hackSheetHtml, pictureItems, snesHackSheet, snesHackSummary, withPictures } from './core/hacksheet'
import { NumberField } from './NumberField'
import { NumberBox } from './NumberBox'
import { holdSeconds, menuLineChanges } from './core/hacks'
import {
  applySnesHacks,
  detectSnesHacks,
  SNES_HACK_TITLES,
  SNES_HACKS,
  snesHacksCopiedFrom,
  snesHacksForDiscord,
  snesHackInPlaceOnly,
  withRecommendedSnesFixes,
  recommendedSnesAmounts,
  RECOMMENDED_SNES_FIXES,
  withSnesHackChoice,
  RECOMMENDED_SNES_HIT_ENERGY,
  RECOMMENDED_SNES_HOLD_ENERGY,
  SNES_AMOUNT_OFF,
  SNES_INJURY_TEXTS,
  SNES_REFEREE_TEXTS,
  SNES_INSTIGATOR_ORDER,
  SNES_INSTIGATOR_TEXTS,
  SNES_FIGHT_INJURY_TEXTS,
  SNES_SHOOTOUT_TEXTS,
  SNES_THREE_ON_THREE_TEXTS,
  SNES_STAR_TEXTS,
  snesAmountText,
  SNES_AMOUNT_RANGES,
  RECOMMENDED_SNES_INJURY_BONUS,
  SNES_AMOUNTS,
  SNES_HITS_ONLY,
  SNES_LINE_NAMES,
  SNES_PART_OF,
  snesHackShown,
  readSnesLineNames,
  snesLineNamesOf,
  withSnesLineNames,
  type SnesAmount,
  type SnesHack,
  type SnesHackChoices,
} from './core/sneshacks'

const HITS_ONLY_HACKS: SnesHack[] = ['hitEnergy', 'holdEnergy', 'noSkatingDrain', 'freeBurst', 'energySpeed']
const RECOMMENDED_AMOUNTS: Record<SnesAmount, number> = {
  hitEnergy: RECOMMENDED_SNES_HIT_ENERGY,
  holdEnergy: RECOMMENDED_SNES_HOLD_ENERGY,
  injuryBonus: RECOMMENDED_SNES_INJURY_BONUS,
  // Not a recommendation: the original game's.
  penaltyTime: 60,
  // McMarkis's default bonus.
  fighting: SNES_FIGHT_BONUS_DEFAULT,
  // Not a recommendation: the original game.
  injuries: 0,
  referees: 2,
  seasonShootout: 0,
  threeOnThree: 0,
  // Not a recommendation: a fighting major's 5:00.
  fightTime: 300,
  // Not a recommendation: the original game's.
  threeStars: 0,
  // Not recommendations: the original game's.
  goalieHold: SNES_AMOUNT_OFF.goalieHold,
  diveHold: SNES_AMOUNT_OFF.diveHold,
  goalieWidth: SNES_AMOUNT_OFF.goalieWidth,
  goalieOut: SNES_AMOUNT_OFF.goalieOut,
  goalieLine: SNES_AMOUNT_OFF.goalieLine,
  // Not recommendations: the original game's.
  speedBurst: SNES_AMOUNT_OFF.speedBurst,
  turnRate: SNES_AMOUNT_OFF.turnRate,
  puckFriction: SNES_AMOUNT_OFF.puckFriction,
  lineBoxSeconds: SNES_AMOUNT_OFF.lineBoxSeconds,
  // Not recommendations: the fights as McMarkis made them.
  instigator: 0,
  fightInjuries: 0,
  // Not a recommendation: the original game, every shot at the body stopped.
  goalieLetThrough: 0,
  // Not a recommendation: the game's own computer team.
  romBot: 0,
}
// The amounts whose button puts back the original game's.
const ORIGINAL_BUTTON: Partial<Record<SnesAmount, string>> = { penaltyTime: 'Use the original 60', speedBurst: "Use the original game's", turnRate: `Use the original ${SNES_AMOUNT_OFF.turnRate}`, puckFriction: `Use the original ${SNES_AMOUNT_OFF.puckFriction}`, lineBoxSeconds: "Use the original game's", goalieLetThrough: 'Off, as the original game' }
const SKATING_TEXT: Partial<Record<SnesAmount, (value: number) => string>> = {
  speedBurst: (value) => (value === 0 ? "the original game's push, which depends on the player's energy." : `the push for every player, tired or not (the original gives a fresh player 35).`),
  turnRate: (value) => (value === SNES_AMOUNT_OFF.turnRate ? 'the original game.' : value > SNES_AMOUNT_OFF.turnRate ? 'stops sooner than the original game.' : 'a longer, sliding stop than the original game.'),
  puckFriction: (value) => (value === SNES_AMOUNT_OFF.puckFriction ? 'the original game.' : value < SNES_AMOUNT_OFF.puckFriction ? 'the puck slows faster than in the original game.' : 'the puck slides further than in the original game.'),
  lineBoxSeconds: (value) => (value === 0 ? 'seconds: off, 5 for the home team and 6 for the visitors.' : 'seconds for both teams.'),
  goalieLetThrough: (value) => (value === 0 ? '%: off, every shot at the body stopped.' : "% of shots that reach a goalie's body go through them."),
}
// The goalie settings, a number each as on the Genesis's page: the hold time in seconds, the rest in the game's units.
const GOALIE_AMOUNTS: SnesHack[] = ['goalieHold', 'diveHold', 'goalieWidth', 'goalieOut', 'goalieLine']
const goalieOriginal = (hack: SnesAmount) => (hack === 'goalieHold' || hack === 'diveHold' ? `${holdSeconds(SNES_AMOUNT_OFF[hack])} seconds` : String(SNES_AMOUNT_OFF[hack]))
const FULL_ENERGY = 0x1000
const isAmount = (hack: SnesHack): hack is SnesAmount => (SNES_AMOUNTS as SnesHack[]).includes(hack)
// An energy amount as units and as a share of full energy.
const energyShare = (units: number) => (units === 0 ? 'Off: none taken.' : `${units} of ${FULL_ENERGY}: ${Math.round((units / FULL_ENERGY) * 1000) / 10}% of full energy.`)
// The injury risk: what it adds to a hit that can injure, at most.
const riskShare = (bonus: number) => (bonus === 0 ? 'Off.' : `After five knockdowns, a hit that can injure is about ${Math.round(((bonus * 5) / 300) * 100)} in 100 more likely to.`)
const amountText = (hack: SnesAmount, value: number) =>
  SKATING_TEXT[hack] ? SKATING_TEXT[hack](value) : hack === 'penaltyTime' ? `seconds for each penalty minute: ${penaltyLengths(value)}.` : hack === 'fightTime' ? (value === 0 ? 'seconds: off, a fight is a usual 5-minute major.' : `seconds in the box for each fighter: ${clockTime(value)}.`) : hack === 'injuryBonus' ? riskShare(value) : energyShare(value)

interface Props {
  project: RomProject
  // The ROM's name, for the Discord post.
  name: string
  onChange: (project: RomProject) => void
  // Choices made here earlier and not applied, kept by the app while other pages were shown (PendingChanges.tsx).
  kept?: HackDraft | null
  onKeep?: (draft: HackDraft | null) => void
}

// Whether the hacks whose texts were written before every text said so are tested in the game, by Match
// Viewer's notes of 21 November 2026 (true: tested; false: not yet). The text gets the line to match.
const TESTED_SNES: Partial<Record<SnesHack, boolean>> = {
  yButtonFix: true,
  penaltyShotFixes: true,
  faceoffFix: true,
  holdEnergy: true,
  noInterference: true,
  hotColdFix: true,
  ppPkFix: true,
  defenceControl: true,
  oneMinutePenalties: true,
  thirtySecondPeriods: true,
  noPenaltyShots: true,
  noGoalPosts: true,
  skipEaIntro: true,
  skipPucksIntro: true,
  romBot: true,
}
const testedLine = (tested: boolean | undefined) =>
  tested === undefined ? '' : tested ? ' Tested in the game by the NHL94 Match Viewer project.' : ' Not yet tested in the game.'

const ABOUT: Record<SnesHack, ReactNode> = {
  hotColdFix: (
    <>
      Before each game the SNES makes every player a little hot or cold in each rating, but a bug puts about half of
      every player's ratings at the maximum, 15, whatever they are in the ROM. This fixes it: hot and cold move a rating
      a point or so either way, and the ratings you set are the ones that play. It changes how every game plays, so try
      it before a league uses it. Without the bug every player plays lower than people are used to, so it suits a league whose ratings are set higher. It is not among the recommended fixes.
    </>
  ),
  ppPkFix: (
    <>
      The game is meant to add a team's power play rating to its players on the power play and take its penalty kill
      rating off them on the penalty kill, but it reads the two the wrong way round. The original rosters were made for the
      intended way, so in play Anaheim, meant to be weak at both, has the best power play and penalty kill. This makes
      the game read them as intended, so rosters play as their makers meant, and the team page shows them that way too.
      A league that set these ratings by what the editor showed before the fix should check them after it.
    </>
  ),
  defenceControl: 'Turns defence control on for both teams at the start of every game, where the original game starts with it off. Not a fix, but among the recommended hacks, as leagues play with it on.',
  oneMinutePenalties: 'Makes every minor penalty one minute long instead of two.',
  thirtySecondPeriods: 'Adds a 30-second choice to the period lengths on the main menu, after 20 Minutes. It is in the original game, but hidden.',
  noInterference: 'Interference is never called.',
  noFlips:
    "No flip passes. Y with the puck, which flips it high down the ice, does nothing. Y still holds without the puck and picks a line in the line change box. The computer no longer flips the puck out of its end: it shoots, passes or skates instead. Tested in the game by the NHL94 Match Viewer project.",
  referees:
    "How often the referee calls the penalties that are their judgement: holding, hooking, tripping, charging, roughing and goalie interference. A player's Aggression still counts as before, for people's players and the computer's alike. Goalie interference can only change in whole steps: half as often when very lenient, as before when lenient, one and a half times as often when strict, twice when very strict. Offsides, icing and the other calls are unchanged. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  evenUpCalls:
    'An option, a matter of taste: the referee evens things up, as on the Genesis. After two or more penalties in a row against one team, that team is called about a third less often and the other team about half again as often, until the other team gets a penalty. A minor and its misconduct count as one call, and a fight or matching penalties end the run. It changes holding, hooking, tripping, charging and roughing, not goalie interference. Works with referee strictness, and on the SA-1 and 32-team builds. Tested in the game by the NHL94 Match Viewer project.',
  lockedChangeFix:
    "Pressing B on defence sometimes does nothing at all: no switch and no poke. Right after a check or a speed burst your own skater is usually the one best placed for the puck, so B picks that skater, but they cannot poke until the move ends, and the press is lost. It happens often during a burst and nearly always during a check. With the fix B passes over your skater while they are busy and switches to the next best one, as on the Genesis. The one trade-off: right after a missed check you get a teammate rather than a poke. Found by a league member and the NHL94 Match Viewer project. Among the recommended fixes. Tested in the game by the NHL94 Match Viewer project.",
  openNetFix:
    "When the goalie is out of position, a computer player's shot at the open net is aimed just under the crossbar, where it often goes over. With this it is aimed at the middle of the net. People's shots follow the D-pad as before. The same bug as on the Genesis, found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  releaseFix:
    "With three or more of a team's players in the penalty box, a player can come out when the team already has six on the ice. In the original game that player often takes the place of a net, and the team has seven. With this they go to the bench instead. It matters most with fighting on. In a ROM with fewer skaters (such as 2 on 2), it also stops a team getting an extra skater after a penalty: a player whose penalty ends comes back on only if their team is short of the ROM's number of skaters, otherwise at the next whistle. 3 on 3 or 4 on 4 overtime always turns it on. Among the recommended fixes. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  lockedDefenceFix:
    "With defence control on, L and R take the left and right defenceman, but not while your skater is busy (checking, bursting, down on the ice, hooking or holding): the press is lost, though B and X still work. With the fix L and R work while they are busy too. A defenceman another player controls, or one in the penalty box or hurt, still cannot be taken. Found by a league member. Among the recommended fixes. Tested in the game by the NHL94 Match Viewer project.",
  shotFix:
    "Now and then a player winds up a shot and swings with the puck, but no shot comes. It happens when an opponent's stick knocks the puck loose during the wind-up and the shooter gathers it again: the game forgets they were shooting. With this, a person's player who gets the puck back during their wind-up keeps shooting (a computer player has already given up the shot by then, so theirs is as before). A hold or hook during the wind-up still spoils the shot, as in the original game. It can be used with the one-timer fix below. Found by the NHL94 Match Viewer project. Among the recommended fixes. Tested in the game by the NHL94 Match Viewer project.",
  oneTimerFix:
    "Now and then, rarely, a player calls for a one-timer, starts their swing, and then has the puck without ever shooting. If the pass is a little late, a teammate touches it on the way, or B is pressed, the game stops waiting for the pass but leaves the swing playing, and the player carries the puck through it with no shot. With this, a player still winding up when the wait ends goes back to skating, so they take the puck as from any pass and can shoot it; a one-timer that connects is as before. Found by the NHL94 Match Viewer project. Among the recommended fixes. Tested in the game by the NHL94 Match Viewer project.",
  shootoutInjuries:
    "For use with A shootout for tied regular-season games: a skater injured for the game takes no shot in it, and the next healthy player on the team's shootout list shoots instead, even if they were picked on the shootout screen. (Injuries for the period are over by then.) If all five are out, the listed players shoot as before. Shootout mode from the main menu is unchanged. A player hurt in a fight is kept out too, even while their fighting major has time left, on McMarkis's builds and with NOSE4Web's fighting (apply the hacks again to update a fighting ROM made before 13 November 2026). Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  creaseIcing:
    'As on the Genesis: a puck that crosses the goal line within the width of the crease is not icing (in the original SNES game it is). From the NHL94 Match Viewer project. Among the recommended fixes. Tested in the game by the NHL94 Match Viewer project.',
  hybridIcing:
    "An option: hybrid icing, the rule the NHL has played since 2013, as on the Genesis. The original game plays touch icing: once the puck crosses the goal line, icing is called if a defender touches it first and waved off if an attacker does. With this on it is decided as the puck crosses: if an attacker is nearer to the end-zone faceoff dots than every defending skater, it is waved off and play goes on; otherwise, a tie included, icing is called right away. Goalies do not count, and only distance counts, not speed. The SNES game's own rules stay: a short-handed team never ices, and icing is waved off early when a defending player, the goalie too, is close to a slow puck along the ice. With No icing within the crease on too, a puck that crosses within the crease's width is not icing at all. Tested in the game by the NHL94 Match Viewer project.",
  noSkatingDrain:
    'With line changes on, skating costs no energy. Players then tire only from hits and holds (if those are set) and speed bursts, and rest on the bench as usual. With Speed bursts cost no energy too, only hits tire a player. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.',
  energySpeed:
    "With line changes on: how much a tired skater slows. In the original game even a skater with no energy left keeps more than half their speed; with this on, energy takes all of it, as on the Genesis, and an empty skater skates at the slowest speed there is. With Energy from hits only, an average skater is then about 14%, 29% and 43% slower after one, two and three knockdowns, where the original gives 8%, 14% and 22%. It needs Skating costs no energy, which turns on with it: goalies never go to the bench, so skating would otherwise slow them more than in the original game. Line changes Auto keeps everyone at full speed. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  seasonOvertime:
    'A regular-season game still tied after its overtime plays another overtime, and another, until someone scores, as a playoff game does, instead of ending in a tie. Each overtime is the regular season\'s 5:00; playoffs are as before. As on the Genesis, where the NHL94 Match Viewer project found it. Tested in the game by the NHL94 Match Viewer project.',
  threeOnThree:
    "3 on 3, as today's NHL plays overtime: each team has its goalie and its current line's LW, C and RD. A penalty gives the other team a skater more: 4 on 3, or 5 on 3 with two penalties. When a penalty ends the teams play 4 on 4 until the next whistle, then 3 on 3 again. 4 on 4, as the NHL played it from 1999 to 2015: the LD plays too. A penalty makes it 4 on 3, or 5 on 3 with two; one on each team makes it 3 on 3. With either, a team always has at least three skaters, the Return from the penalty box fix turns on, and the players come from whichever line is on, with line changes on or off. Choose one of the two “in the regular season” settings to keep playoff overtime 5 on 5, as the NHL does. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  seasonShootout:
    "A regular-season game still tied is settled by the game's own shootout, as in Shootout mode: after one 5:00 overtime, or straight after period 3 with no overtime. It opens on the shootout's menu (A or B on Start Shootout begins it), then five shooters a side, and one each after that until a team is ahead. The winners get one goal more on the scoreboard (a 1-1 game won in the shootout ends 2-1), but no player is credited with it, and the stats and scoring summary are as they were at the end of play. The Stars of the Game then show for 3 seconds, picked from the game's stats, not the shootout's. For a save state with the whole game's stats, wait for the winner's banner to go and the game-over screens to begin. Playoff games still play overtime until a goal. It cannot be on with Overtime until a goal in the regular season. The menu's Exit Shootout line is locked here, as it would throw the whole game away. (As in any game, with the computer playing both teams, any button but START ends the game.) Works in every build, and on McMarkis's 2 MB builds it keeps their own checks, posts and time on ice. On the 2 MB builds a shootout with the computer playing both teams freezes at its first round, as their own Shootout mode does; with a person on a team it plays normally, as in every league game. In a ROM with fewer skaters (such as 1 on 1), the shooters are the skaters the first line has, taking turns (in 1 on 1, the centre every time). Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  injuries:
    "In the original game a hit that knocks a puck carrier onto their back while the clock runs can injure that player: out for the rest of the period, or 1 time in 7 for the rest of the game. Never: the hit is only a fall, and the puck still comes loose. The penalty, but no injury: the hit is still called (roughing with penalties on, a stoppage with them off), but the player lies down and plays on after the faceoff, with no injury box. Every injury for the period, or for the game: every injury lasts that long. A long fall instead: the player stays down about 5 seconds (an ordinary fall is under 2), then gets up and plays on, with no injury and no penalty. Found by the NHL94 Match Viewer project, as for the Genesis. Tested in the game by the NHL94 Match Viewer project.",
  fightMomentum:
    "With fighting on (NOSE4Web's, or the fights of McMarkis's 2 MB and SA-1 builds): the team whose player wins a fight gets a lift, +1 Agility and +1 Speed for its skaters (not the goalie) for 90 seconds of play, the Genesis's +2 on the SNES's smaller rating scale. A skater already at the top speed gains no speed. The 90 seconds run only while the clock does, and carry over an intermission; another fight gives the lift to its winner's team and starts them again. Tested in the game by the NHL94 Match Viewer project.",
  fightsFour:
    "With fighting on (NOSE4Web's, or the fights of McMarkis's 2 MB and SA-1 builds): what a fight leaves on the ice, however long its penalty is. Off: each fighter's team puts in a substitute and play stays 5 on 5. On: neither team does, so play is 4 on 4 until the two come out of the box. Either way a player hurt in the fight is out for the game (with this on, they come out of the box for one last shift, to the next line change or whistle), and an instigator penalty leaves that team one more skater short. With this on, a power-play goal lets out the player with the least time left, so it ends a minor before a fighter's longer penalty. In some ROMs fights leave both teams a skater short only because the fighting penalty was changed from 5 minutes; Off puts that right too. Tested in the game by the NHL94 Match Viewer project.",
  instigator:
    "With fighting on (NOSE4Web's, or the fights of McMarkis's 2 MB and SA-1 builds): which fights give an extra minor to the team of the player who started it, served by a teammate. As in the fighting patch: about 1 fight in 4 in McMarkis's builds, and almost none in NOSE4Web's fights. In every fight: each one does, as long as a teammate on the ice can serve it, so expect more power plays. Never: a fight gives only the two fighting penalties. The three choices with \"after the whistle\" go with Late checks start fights (and with McMarkis's menu choice of fights after the whistle). Tested in the game by the NHL94 Match Viewer project.",
  fightInjuries:
    "With fighting on (NOSE4Web's, or the fights of McMarkis's 2 MB and SA-1 builds): how often the loser of a fight is hurt and out for the game. In the fighting patch it is more likely the higher the winner's Checking, from about 1 fight in 60 to about 1 in 4. Half and a quarter as often keep that, only rarer. Tested in the game by the NHL94 Match Viewer project.",
  bCheckPenaltiesOff:
    "With penalties off, the original game lets your B-check from behind trip a player only after an extra roll of your Checking against their Agility, so many miss; with penalties on there is no such roll. With this on, B-checks trip the same either way. It changes nothing with penalties on, as leagues play. The same fix as on the Genesis. Tested in the game by the NHL94 Match Viewer project.",
  fightOnce:
    "With fighting on (NOSE4Web's, or the fights of McMarkis's 2 MB and SA-1 builds): a player who has fought cannot fight again that game. A hard hit with that player stays a hit. Tested in the game by the NHL94 Match Viewer project.",
  lateCheckFights:
    "With fighting on (NOSE4Web's, or the fights of McMarkis's 2 MB and SA-1 builds): a player who checks the same opponent twice after a whistle starts a fight with them. The game allows only a few seconds after the whistle, so the second check has to come quickly. Both get fighting majors, and an instigator minor may be given, about 1 time in 4 unless Instigator penalties says otherwise. It never happens after the horn that ends a period, in overtime, shootouts or penalty shots, or with a goalie, a player already given a penalty, an injured player or one skating to the bench or the box. Tested in the game by the NHL94 Match Viewer project.",
  fighting:
    "McMarkis's port of the NHLPA '93 SNES fights to NHL 94, built in with their permission. A fight can start after enough hard checks between two opponents whose fighting ratings (the second half of the H/F column) are high enough: they drop their gloves and fight, with A for a high punch, B for a low one and Y to grab, until one goes down. A player someone already controls stays with them for the fight, with three or four controllers too (McMarkis's fix, added 3 December 2026). Both get a fighting major, and the two majors offset, so neither team gets a power play. In the few fights that start in a shoulder check, a teammate of the checker also serves an instigator minor, which does give the other team one (Instigator penalties can change this). The time in the box follows Fighting penalty time and Penalty time. The loser can be hurt, more likely the higher the winner's Checking rating (from about 1 fight in 60 to about 1 in 4), and then serves their major and stays out for the rest of the game. The bonus: a player needs a fighting rating of 10 or more to fight, and the bonus is added to every player's. The NHL 94 rosters rate fighters about 2 lower than NHLPA '93's, so the default is McMarkis's 2; 0 leaves the ratings as they are, so only the toughest players fight, and a higher bonus makes fights more common (at 8 nearly anyone can). It grows a 1 MB ROM to 2 MB; taking it out gives the ROM back as it was. For ROMs built on the original game, not the SA-1 builds. A ROM with NOSE4Web's earlier fighting is updated when the hacks are next applied. Tested in the game by the NHL94 Match Viewer project.",
  fightTime:
    "For leagues that play with fighting: how long a fight keeps each fighter in the box, in seconds of the game clock, whatever its five minutes and Penalty time would give. 0 is off: a fight is a 5-minute major like any other. Only the time in the box changes: the fight still counts as 5 penalty minutes in the statistics, and there is still no power play, as both get the same time. Works with McMarkis's builds' fights and NOSE4Web's. At most 2047 seconds (34:07). Tested in the game by the NHL94 Match Viewer project.",
  penaltyTime:
    "How long a penalty keeps a player in the box. Each penalty has its minutes (2 for a minor, 5 for a major, and so on, which you can change one by one under Rule messages on the Game settings page). This sets how many seconds of the game clock each of those minutes lasts: at 60, as in the original game, a minute is a minute; at 30 every penalty lasts half as long. It suits a league that plays short periods: with 5-minute periods, 30 makes a minor 1:00. Only the time in the box changes: the penalty minutes in the statistics, which penalties are called, and a power-play goal letting a player out early are all as before. It goes with One-minute penalties, which halves the minors' minutes. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  goaliePoke:
    "Among the recommended fixes, from a community report that the goalie's poke check (X) seems useless. In the original game the poke only reaches a puck on the ice when the goalie holds their stick out to the side, so a poke straight up or down the ice, the way the goalie usually faces, never touches it, and its reach is short. With this on, the poke reaches the ice whichever way the goalie faces, about three times as far (as far as a skater's steal), and knocks the puck loose. It still cannot knock down a raised shot, and the goalie's stance and stick saves are as before. It also fixes a poke straight up the ice, which in the original game never stretches out fully. Computer goalies poke too. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  goalieHold:
    "How long a goalie may hold the puck before the whistle. The original game allows 2.33 seconds. A longer time is for every goalie, so the computer's also keeps the puck longer before passing it. Put 0 for no whistle for a goalie you control; the computer's goalie is whistled as before. Even with 0, holding the puck past the whistle line below is whistled at once, and a catch in a dive follows the next setting. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  diveHold:
    "How long a goalie who catches the puck in a dive may hold it after getting up, before the whistle. The original game allows only 0.08 seconds, so you must pass or drop the puck at exactly the right moment to keep play going; a longer time gives you a chance. Every goalie, the computer's too. With 0 (no whistle) in the goalie hold time above, a goalie you control is not whistled for it at all once this is longer than 0.08 seconds. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  goalieWidth:
    "How far a goalie you control may go, without the puck, to either side of the middle of the ice. Past it the game takes the goalie over and skates them back to their net. A smaller number keeps the goalie nearer the middle; the original game has 48, and the game never lets the goalie go wider than that, so this can only narrow it. The computer's goalie is as before. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  goalieOut:
    "How near centre ice a goalie you control may come without the puck, as their distance from it, so a larger number keeps the goalie nearer their net. Past it the game skates them back to their net. For scale, the goal line is 264 from centre ice; the original game has 228, and the game never lets the goalie come farther out than that, so this can only hold them back. At 255 the goalie can hardly leave the net. The computer's goalie is as before. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  goalieLine:
    "The line a goalie you control may not carry the puck past without a whistle, again as a distance from centre ice, so a smaller number lets them go farther; the original game has 187, and 0 lets them go anywhere. At most 210, just outside their crease. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  freeBurst:
    'With line changes on, a speed burst (the A button without the puck) costs no energy, where in the original game each costs 5% of full energy. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.',
  noPenaltyShots: 'A foul on a breakaway is judged like any other foul: it may be called as a minor, but is often not called at all. It is never a penalty shot.',
  noGoalPosts: 'A puck that reaches the net between the posts is always a goal: it never rings off the post or the crossbar.',
  skipEaIntro: 'Starts the game without the EA logo.',
  barrPick:
    "An option, from a league member’s idea. Before each game every player is rolled a little hot or cold, and on the matchup screen Ron Barr names the team that came out hotter (“Lately ... has been playing well”), but only when the gap is wide, so not every game has the line. With this on Ron Barr names the hotter team every game, so the pick changes from game to game and the team picked has the better form that night. With a wide gap the line still says “extremely”, and on an exact tie the home team is picked. The line is the hotter-team line of Ron Barr’s text on the Game settings page, so a league can reword it as a pick, such as “{hotter team has} Ron Barr’s pick tonight.” ({hotter team has} gives the team’s full name and “has”, as in “NY Rangers have”.) Tested in the game by the NHL94 Match Viewer project.",
  barrCoin:
    "An option, instead of the one above: Ron Barr names a team every game by a coin flip, home or visitors alike, whatever the teams’ hot and cold rolls, so about half the time the team named came out colder. The line never says “extremely”. Turning one of the two on turns the other off. It uses the same line of Ron Barr’s text, so the same wording works. Tested in the game by the NHL94 Match Viewer project.",
  skipPucksIntro: 'Starts the game without the flying pucks. They are the title screen, so the NHL 94 title, the NHLPA logo and the copyright line do not show either.',
  intermissionReport:
    "Between periods and at the end of the game, before the ticker and highlights, the ticker box shows up to two pages of facts about the game: the four that stand out most, from scorers, a goalie who has stopped every shot, shots, the power play, faceoffs, hits, breakaways, one-timer and short-handed goals, passing and the score. The pages turn by themselves, as the ticker's do, and the menu works as usual meanwhile. Not shown in a shootout. For the original 1 MB game (and the Classic, 2-on-2 and pond hockey ROMs made from it) and McMarkis's 2 MB and SA-1 builds. Match Viewer's routine. Tested in the game by the NHL94 Match Viewer project.",
  organResume:
    "Pausing the game stops the organ, and it stays quiet after the pause until the next song starts. With this on the organ carries on with its song from where it was. The bit of the song that faded out as the pause began is heard again, and a note that was sounding comes back at the song's next note. Tested in the game by the NHL94 Match Viewer project.",
  goalReplay:
    'After a goal the instant replay shows the last few seconds before it, once, then the game goes on to the faceoff. Any button on any controller skips it. There is no replay after a penalty shot or shootout goal. If players fight after the whistle, the replay shows the fight instead of the goal. As on the Genesis. Tested in the game by the NHL94 Match Viewer project.',
  practiceMode:
    "Adds Practice to the Play Mode list on the Game Setup screen. It works like the shootout, but the home team shoots every time, each shooter in turn, and it never ends. Take the home team to shoot against the computer's goalie, or the visitors to play goal (you control the goalie whatever the Goalies setting). With two players, one shoots and one plays goal. To stop, pause and choose Exit Game. The score shows only its last two digits, so 100 goals shows as 0. As on the Genesis. Tested in the game by the NHL94 Match Viewer project.",
  shootoutLinesFix:
    'Among the recommended fixes. In the original game, leaving a Shootout before it ends, with Exit Game in the pause menu, turns Line Changes off for the next game. With the fix the setting stays as it was. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.',
  realTime:
    "The original game's clock runs two and a half times as fast as a real one, so a 5-minute period takes 2 minutes to play. This makes the game clock count true seconds, and penalty time with it. Periods then last as long as they say, so choose shorter ones in the game's options. The time limit on a penalty shot grows with it, from about 17 to about 42 seconds. As on the Genesis. Tested in the game by the NHL94 Match Viewer project.",
  noIcing:
    "Icing is never called: a puck shot from a team's own half and over the goal line plays on, and the goalie plays it as any loose puck. With this on, No icing within the crease and Hybrid icing have no effect. As on the Genesis, from TheTome's forum post. Tested in the game by the NHL94 Match Viewer project.",
  extraAttackerFix:
    "In Edit Lines, picking a line's extra attacker for one of its positions puts that player in both places and drops the player they replaced, so the line is a skater short. With the fix the two swap, as they do for any other move within the line. McMarkis's fix from NHL94SNESVault. NOSE4Web's version also fixes the penalty-kill lines, which the Vault's misses (found by the NHL94 Match Viewer project). Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  yButtonFix:
    'A skater who has been knocked down, or is falling into the boards, being held or otherwise tied up, can still hook or hold with Y, where every other button does nothing until they are free. With the fix Y waits too. (NHL94SNESVault has a fix for a skater knocked down; this covers them all.) Players are used to the original, so it is not among the recommended fixes.',
  comebackFix:
    'A team tied or behind late in the third period is meant to get a boost (+2 Offensive Awareness, +2 Checking and more passing and shooting), but a bug gives it in the first half of the period instead of the second. This makes it come when it should. Overtime is not affected. As on the Genesis. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.',
  awarenessFix:
    "Among the recommended fixes. A computer skater decides what to do next at intervals set by their awareness. Computer skaters use Offensive Awareness when their team has the puck and Defensive when it does not, but in the original game computer wingers and centres use Defensive on offence too. Whether that was meant is not known. With this on they use Offensive, like the others. A small change. As on the Genesis. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  secondAssist:
    "The game gives a goal's assists to the last two other players of the scoring team to touch the puck, but when the scorer touched it twice among them, as in a give-and-go (C passes to A, A to B, B back to A, who scores), it drops C's assist and credits only B. With the fix C gets the second assist, as on the Genesis. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  regainAssist:
    "When a player loses the puck to an opponent, wins it back themselves and passes to a teammate who scores, the original game forgets their touch, so they get no assist. With the fix they get it. It comes up in about 1 goal in 30. It works with or without the second-assist fix, in every build. Among the recommended fixes. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  stickShots:
    "A hard shot the goalie knocks away with their stick or glove, too fast to catch, is not counted as a shot on goal in the original game; only one the goalie catches or stops with their body is, so those go missing from the totals. With this on they count once, for the shooter and their team and against the goalie. On the SNES this covers hard high shots off the goalie's stick or glove as well as low ones, more than on the Genesis: up to about 4 more shots on goal a game. Only the statistics change. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  bodychecks:
    "Counts each player's bodychecks in a game, the checks they give and the checks they take; the game itself counts only each team's. A check counts as in the team count: one that knocks a player down while the clock runs. McMarkis's hack from NHL94SNESVault, unchanged, so nhl94online.com can read the counts from save states (for leagues on the updated NHL94 Classic ROM and those built on it); ROMs that already have it, such as NHL94_Classic and SDL16, show it as on. One catch, kept so the website can still read them: in a game with more than 20 penalties, the counts and the later penalties in the penalty summary get mixed up. Not offered on McMarkis's 2 MB and SA-1 builds, which count each player's checks themselves. Tested in the game by the NHL94 Match Viewer project.",
  timeOnIce:
    "Counts each player's time on ice, as the Genesis game does: each second of the game clock, everyone on the ice, goalies included, gets a second, up to 99:59. Time on ice in Player Stats shows it, and nhl94online.com and other save-state readers can read it as they do in McMarkis's 2 MB and SA-1 builds. It starts at 0 each game and is kept through a season shootout. McMarkis's code, adapted with their permission. Only for ROMs laid out like the original game, as McMarkis's own builds count it already. Tested in the game by the NHL94 Match Viewer project.",
  clutchTime:
    "An option, from a community idea: in the last 2:00 of the third period, with the score tied or within one goal, everyone on the ice, both teams and the goalies, plays half a rating point better at everything but aggression, so the end of a close game is sharper. Not in overtime. A goal that makes it a two-goal game ends it at the next faceoff, and one that brings a game back within a goal starts it there. Players already at the top of a rating gain nothing in it. The 2:00 is the same at any period length, so with periods of 2:00 or shorter the whole third period is clutch time. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  speedBurst:
    "The push a speed burst (A without the puck) gives. Put 0 for the original game's, which is 35 for a fresh player and less for a tired one (with line changes off nobody tires, so it is always 35). Any other number is the push for everybody, tired or not: 1 as good as takes it away, 17 is about half the original's, and much over 64 can send a player who bursts twice the wrong way. What a burst costs in energy is as before (see Speed bursts cost no energy). Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  turnRate:
    "How quickly a skater stops and turns when they reverse. A larger number stops them sooner; a small one gives a long, sliding stop. Each player's leg strength rating adds a little more (0 to 15). The original game has 112; the most you can set is 225. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  puckFriction:
    "How fast the puck slows down on the ice, on the same scale as the Genesis setting. A smaller number slows it faster: 8 slows it twice as fast as the original 9, and 10 half as fast. At 8 a loose puck keeps about 78% of its speed each second, where at 9 it keeps about 88%. A player gliding to take a pass slows the same way, as the game uses this setting for them too. Choppy ice, below, adds to it as before. It does not apply to a puck in the air. From chaos's forum post. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  sa1GoalieFix:
    "Among the recommended fixes. On the SA-1 builds (McMarkis's, and those made from it such as the World Cup ones), a goalie the computer plays often stands still for a puck moving to the right and makes no save: the game works out far too wide where the puck will cross the goal line. With this it is worked out as in the original game. Found by McMarkis, from a player's report. Only for the SA-1 builds; those McMarkis makes from 2 December 2026 have the fix already. Tested in the game by the NHL94 Match Viewer project.",
  penaltyFreezeFix:
    "Among the recommended fixes. The game can stop for good when a goal goes in at the very moment a fight starts: the players skate on, but the clock never runs again. The same can happen without fights, though very rarely, when a goal is scored with penalties waiting on both teams. With this on, play goes on. A fight also no longer starts while the puck is at a net, so a goal there counts as usual and the hit is just a hit. Works in every build. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  penShotLineFix:
    "With line changes on, in the original game nobody gets the line change box at the faceoff after a penalty shot, scored or missed, and the computer keeps its line too: both teams play on with the lines they had before the shot until the next whistle. With this on, the box comes up at that faceoff as at any other. The faceoff before the shot is as before. Works in every build. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  timeoutBothTeams:
    "Among the recommended fixes. In the original SNES game, a timeout gives full energy only to the team that calls it. On the Genesis it rests both teams. With this on, it rests both teams on the SNES too. Each team still has one timeout a game. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  shotsOnAim:
    "Every shot goes exactly where it is aimed, from any distance. In the original game a shot is exact only now and then, more often for a shooter with high Shot Accuracy, and never from far out; otherwise it strays, farther for a long shot. With this on, Shot Accuracy no longer matters, and more shots go in, slapshots and one-timers most. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  noBobbles:
    "Skaters catch every pass or loose puck that reaches their stick. In the original game a puck faster than a skater can handle, by their Stick Handling, bounces off their stick. Shots that hit a skater's stick and goalies are as in the original game. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  goalieLetThrough:
    "In the original game a goalie stops every shot that reaches their body, except a high puck while they are diving. This lets a share of the shots they would stop, the per cent you set, go through them, as a real goalie sometimes lets in a shot they should stop. 0 is off. Shots their stick stops are not affected. The same for every goalie, unless the next setting is on. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  romBot:
    "In a one-player game, a much better opponent takes the computer's team. It follows goals people scored in recorded games, looks for one-timers, dekes and takes over its own goalie. Every level is the same bot with the same players and ratings; the easier ones react later and take over their goalie less often. It plays in playoff games, overtime and shootouts too. With two people playing, it stays out. Only for the SA-1 builds. It needs 70 KB of room in the ROM.",
  goalieLetThroughRatings:
    "Makes the share above an average: a goalie with high glove and stick ratings lets fewer through, one with low ratings more. A goalie rated 9 where the puck reaches them lets in the share set above; one rated 15 about three-fifths of it, one rated 0 about one and a half times as many. The SNES has no table of save odds for each goalie stance as the Genesis has, so only the ratings count. Does nothing while the setting above is 0. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  starsFullTeamFix:
    "Among the recommended fixes. When the home team has 26 players, the original game never looks at the visitors when it picks the Stars of the Game, so all three stars go to the home team, even when they lose. No team in the original game has more than 25, but a league's can. With this on, both teams' players are always considered. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  sixtyFpsFixes:
    "The SA-1 builds (McMarkis's, and those made from it such as the World Cup ones) run the game 60 times a second, twice as often as the original, so a few things happen twice as fast. With this on they happen at the original's pace: a sliding puck slows as in the original (it went about half as far); animations last as long, but for the faceoff swing, which keeps the timing players know; the computer's checks, stick steals and breakaway shots come as often; a stopped loose puck is whistled after 4 seconds, not 2; the carried puck sits on the stick and a goalie you control stops as in the original; skaters tire at the original rate; and players bump about as often and as hard as in the original, so there are fewer falls, checks and goalie interference penalties than on the SA-1 builds without this. Shots were already right. The Puck friction setting and choppy ice work as before. Only for the SA-1 builds; McMarkis's newest have their own. Worked out with the NHL94 Match Viewer project; the carried puck is done McMarkis's way. Tested in the game by the NHL94 Match Viewer project.",
  puckFrictionFix:
    "This ROM has only the puck part of the SA-1 timing fixes, above: a sliding puck slows as in the original game, where on the SA-1 it went about half as far. Turn on the SA-1 timing fixes for the rest, or turn this off. Found by the NHL94 Match Viewer project in recorded league games. Tested in the game by the NHL94 Match Viewer project.",
  nlcDefault:
    "With line changes On, a user who lets the line change box run out before a faceoff gets the team's NLC line, and the closed box and the faceoff window show “NLC” for it. Edit the NLC line on a team's page, under Lines. Only at even strength: on a power play or penalty kill the line stays as the game picks it. From NLC, the line change box offers what it offers from Sc1, and picking a line leaves NLC. Made for the 1 MB game, McMarkis's 2 MB build and the SA-1 builds (and ROMs built on them, such as the 32-team and World Cup ones). As on the Genesis. Worked out with the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  offPlaysSc1:
    "With line changes Off, the game plays each team's NLC line all game. With this on it plays Sc1 instead, so NLC is free for The NLC line when no line is chosen. Line changes On and Auto are as before. Edit Lines still calls the first line Best Line with Off. In McMarkis's 2 MB build every team's NLC is the same as its Sc1, so it changes nothing there until a team's NLC is changed. Works in every build. As on the Genesis, worked out with the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  shootoutSc1:
    "The shootout's starting list of shooters comes from each team's NLC line in the original game. With this on it comes from Sc1, in every shootout: the main menu's Shootout and the ones that settle tied games. It is the ROM's Sc1, as set on a team's page, not lines changed in the game's own Edit Lines. The Shootout's shooter screen can still change the list. In McMarkis's 2 MB build every team's NLC is the same as its Sc1, so it changes nothing there until a team's NLC is changed. Works in every build. As on the Genesis. Tested in the game by the NHL94 Match Viewer project.",
  playoffsRound2: (
    <>
      New playoffs start in round 2, with 8 teams, for a league too small for 16. Each playoff draw then needs its 8
      teams twice, side by side: on the Game settings page, under Playoff draws, <b>Fill the draws for round 2</b> does
      that from the league's teams, at random, so every team is in at least one draw. The game calls the first round the
      Quarterfinals. The playoff tree's earlier page shows each team twice in round 1, with no scores. Passwords work as
      before, but finish any playoffs under way first: once the draws are changed, an old password brings back other
      teams. Works in every build. As on the Genesis. Tested in the game by the NHL94 Match Viewer project.
    </>
  ),
  lineBoxSeconds:
    "How long the line change box before a faceoff stays open, in real seconds, the same for both teams. In the original SNES game the home team gets 5 seconds and the visitors 6, and the faceoff waits for both boxes. When the box runs out the team gets the box's first line, and picking a line still closes it at once. 0 is off, as the original game. Works in every build. As on the Genesis, worked out with the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  choppyIce:
    "An option, from a community idea: the ice wears as each period goes on, so the puck slows a little more, up to a quarter more by the period's end, and the ice is fresh again at the start of each period and overtime. Only the puck: skaters glide as before. Works in every build. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  nhlShootout:
    "Today's NHL shootout: three rounds a side, then sudden death, where the game plays five. And, as in the NHL, it ends as soon as one team cannot catch up (2-0 after two rounds, say), where the game itself always plays every round. For the season shootout and the main menu's Shootout mode alike. The shooters are chosen as before. Tested in the game by the NHL94 Match Viewer project.",
  giveaways:
    "Counts each player's giveaways and takeaways, as the NHL94 Match Viewer project and the Genesis count them: the puck going from one team to the other with no whistle between. A takeaway goes to the skater who forced it, with a stick steal or a check that knocked the carrier down; any other loss is a giveaway for the player who lost the puck, such as a pass picked off or a puck run into the other team's goalie (goalies get no takeaways). It goes to the player themselves, even if a line change or a penalty put someone else in their spot before the loose puck was picked up. Not counted: shots, faceoff wins, passes between teammates, passes or dump-ins the other goalie collects, a puck picked up after the whistle, and anything in highlights or a shootout. A pass at the net counts as a shot, not a giveaway, if the other team picks it up after it reaches the goalie or the goal line. The counts start at 0 each game, are kept through a season shootout, and can be read from save states. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  giveawaysShown:
    "Game Stats gets a row more, Give/Take: each team's giveaways and takeaways (giveaways first), goalies included, with penalties on or off. It needs the counts, which turn on with it. Tested in the game by the NHL94 Match Viewer project.",
  giveawayPages:
    "Adds Giveaways and Takeaways pages to Player Stats: press right past Penalties, and the players are sorted by their giveaways or takeaways, each row showing goals, assists, points, giveaways (GV) and takeaways (TK). Goalies are not on these pages; instead the Goalies page shows each goalie's giveaways (GV) at the right, with goals against and shots against narrowed to make room. With the time on ice page on too, these come before it. It needs the counts, which turn on with it. In McMarkis's 2 MB and SA-1 builds, which have Player Stats pages of their own, the two pages come after theirs, and their last page's title is shortened a little to make room (Checks Agt, or Ice Time). Tested in the game by the NHL94 Match Viewer project.",
  blockedShots:
    "Counts each skater's blocked shots: a shot by the other team that hits their body. Not a goalie's save, a stick stopping the puck, or a shot off a teammate; nothing in highlights or a shootout. The counts start at 0 each game and are kept through a season shootout. Blocked shots in Game Stats and in Player Stats show them. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  blockedShotsShown:
    "Game Stats gets a row more, Blocked Shots, with each team's total. Not with Giveaways and takeaways in Game Stats, whose row goes in the same place: turning either on turns the other off. It needs the counts, which turn on with it. Tested in the game by the NHL94 Match Viewer project.",
  blockedShotPages:
    "Adds a Blocks page to Player Stats: the skaters sorted by their blocked shots, each row showing goals, assists, points and blocked shots (BLK). It comes after the Giveaways and Takeaways pages and before Time On Ice, when those are on. In McMarkis's 2 MB and SA-1 builds it comes after their own pages and the giveaway pages, and the page before it has its title shortened a little to make room, as the giveaway pages do. It needs the counts, which turn on with it. Tested in the game by the NHL94 Match Viewer project.",
  shotMap:
    "Adds Shot Map to the pause menu, the menu between periods and the menu after the game, as on the Genesis. It shows where each shot was taken, on a rink where the visitors shoot to the left and the home team to the right: goals, saves, missed shots and blocked shots. A blocked shot is one that hit the body of a skater of the other team, as Blocked shots for each player counts them; one that hit only that skater's stick, or that they caught, is a missed shot. Under the rink are each team's counts of its own shots (so its BLOCK is the shots the other team blocked). Left and Right step through the periods; B, Y, A, X or Start goes back. A shot a teammate tips on the way stays a missed shot, and a goal off the tip is shown where the teammate was. Shots on goal match Game Stats. Nothing counts after the whistle, in highlights or in a shootout, so after a shootout the winner's extra goal in Game Stats is not on the map. Each new game starts with an empty map. A 1 MB ROM without room for it is made 2 MB. Tested in the game by the NHL94 Match Viewer project.",
  boxScoreQr:
    "After the game, choose QR Code in the menu (the last item), or press X on Player Stats, to show the box score as a QR code. Scan it with a phone or take a screenshot, then open it on NOSE4Web's Box scores page. It holds the score, team stats, the scoring and penalty summaries and every player's stats, with giveaways, takeaways, blocked shots and bodychecks when those are on. B, Y, A, X or Start goes back. A game with very long summaries may not all fit: the Box scores page says what was left out. On a 1 MB ROM it makes the ROM 2 MB. Tested in the game by the NHL94 Match Viewer project.",
  boxScoreQrAfter:
    "With the box-score QR code on: the QR code comes up by itself after the three stars, before the end-of-game menu. B, Y, A, X or Start on the first controller with a team (controller 1 with none) goes on to the menu. Not after a shootout. Tested in the game by the NHL94 Match Viewer project.",
  timeOnIceShown:
    "Adds a Time On Ice page to Player Stats: press right past Penalties, and the players are sorted by their time on ice, each row showing goals, assists, points and the time (up to 99:59). Goalies are not on this page. The other pages are as before. It needs Time on ice for each player, which turns on with it. With the giveaways and takeaways pages on, it comes after them. McMarkis's page from their 2 MB and SA-1 builds, adapted with their permission; only for ROMs laid out like the original game, as McMarkis's builds have it already. Tested in the game by the NHL94 Match Viewer project.",
  postsFix:
    "McMarkis's 2 MB and SA-1 builds count each team's shots off the post (Posts, in Game Stats), but credit the wrong team most of the time, as the game looks up the wrong player for the last one to touch the puck. With this on, a shot off the post counts for the shooter's team, and a puck off the post from a pass or a clearance for the team of the player who last touched it. Only for those builds, the only ones that count posts. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  bodychecksShown:
    "Player Stats shows each player's checks given as Cf in place of penalty minutes (PM), and the sort title says Checks. It needs the bodycheck counts, which turn on with it. McMarkis's hack from NHL94SNESVault. NOSE4Web's version also sorts that column by the checks (the Vault's still sorts it by penalty minutes). Penalty minutes are still counted, and the team stats and penalty summary are as before. Tested in the game by the NHL94 Match Viewer project.",
  penaltyShotFixes:
    'When a penalty shot is whistled dead because the net was knocked off, or because the loose puck stopped moving for two seconds, the original game never ends it, so the shot is taken all over again, from the side. With the fix those whistles end the penalty shot, as a goal or the puck hitting the boards does, and play goes on to a faceoff.',
  forwardsAndDefence:
    "The game's own Edit Lines offers only forwards for the forward positions and only defencemen for the defence. With this on it lists every skater for every position, so players can put a forward on the point of a power play or a defenceman up front, and picking someone already on the line swaps the two, the extra attacker included. A player plays the position the line gives them. It needs the extra attacker fix, which turns on with it. NOSE4Web's own line editor offers any skater at any position in a ROM that has it. McMarkis's hack from NHL94SNESVault. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  showMaxBoost:
    "For a ROM that keeps the hot and cold bug, which puts about half of every player's ratings at the maximum in play. Edit Lines and the team roster do not show that, so players cannot see who is really boosted. With this on they show such a rating as 100, as it plays; the overall shown does not change. It changes only what is shown. It cannot be on with the hot and cold bug fix, which removes the boost: turning either on turns the other off. McMarkis's hack from NHL94SNESVault. NOSE4Web's version also shows the few boosted ratings the Vault's misses. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  manualPullGoalie:
    "During play, a player can press L and R together to pull their goalie for an extra attacker, and again to put the goalie back, with a beep each time; the goalie stays out through faceoffs until put back. Each press counts once, however short or long, and the goalie comes off or back within about half a second. It does nothing between whistles, while the game already has the goalie out for a delayed penalty, or while the backup goalie is in net. With both players on one team, player 1 has it. McMarkis's hack from NHL94SNESVault, improved: the Vault's often missed a quick tap, and a long hold could pull the goalie and put them straight back. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  hitEnergy:
    "An option, from a community idea: a skater knocked down by a check or a poke check loses this much energy, so they are slower, shoot softer and lose more puck battles until they rest on the bench. 0 is the original game, where a hit costs nothing. Only with line changes on. On Auto a hit costs energy too, unlike on the Genesis, but every skater keeps full speed. Full energy is 4096; a speed burst costs 204. Recommended: 204 (5%), what a burst costs, or about 38 seconds of skating: it noticeably tires the players hit most and hardly touches the average skater. Up to 4096, all of a skater's energy, for a league that wants hits to wear players down. Energy from hits only, below, makes skating and speed bursts free and a knockdown cost a third. On the SNES a skater with no energy keeps more of their speed than on the Genesis, unless Energy takes all of a skater's speed is on. A knockdown by the puck, a bump that does not knock them down, or a hit after the whistle costs nothing. As on the Genesis; works in every build. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
  holdEnergy:
    'As Energy lost when knocked down, but for a skater caught by a hold or hook (Y), once each time it catches them in play. Recommended: 102 (2.5%), half a knockdown\'s. Only with line changes on.',
  injuryBonus:
    "An option, the other half of the community idea: each knockdown a skater takes makes a later injury a little more likely, and half of it wears off at each intermission. 0 is the original game. Only the few hits that can already injure are affected (a puck carrier knocked onto their back while facing straight up or down the ice, with the clock running), so injuries stay rare. Each knockdown the skater has taken this game, up to five, the hit itself included, adds this number to the hit's chance of injuring them. Recommended: 6, which matches the Genesis's recommended setting: about a quarter more injuries a game, with the skaters knocked down most about a third more likely to be hurt. Each 1 more adds about 5% more injuries. Knockdowns in play count, with line changes on or off; those after the whistle do not. Works on McMarkis's SA-1 and 32-team builds too. Tested in the game by the NHL94 Match Viewer project.",
  fourthPeriodOvertime:
    "Lets one ROM play two kinds of regular-season game: the usual ones, and ones with 99 minutes of overtime, as good as playing until someone scores, so a league that needs both no longer needs a separate ROM. The main menu's Period Length gets an extra choice, the one the 30-second periods hack adds (so that turns on with this). Set its length and menu text on the Game settings page, for example 5:00 and \"5 Minutes, 99 Min OT\". A regular-season game played at that length then gets 99 minutes of overtime. Games at the other lengths keep the overtime set on the Game settings page, and playoff overtime is unchanged, as long as a period. From McMarkis's Genesis patch, as in NOSE4Web's Genesis option. Works in every build. Tested in the game by the NHL94 Match Viewer project.",
  threeStars:
    "The original game picks its three stars simply: goals and assists for skaters, and a bonus for a goalie who lets in few of the shots faced. The improved way, as on the Genesis, weighs goals, assists, shots and checks for skaters, and shots faced, goals against and shutouts for goalies; a shot faced counts for less than on the Genesis, so that goalies are not picked nearly every game. Choose it for how the ROM will mostly be played: skaters are given a little more with line changes on, when each plays less. Checks count with Bodycheck counts for each player on, and in McMarkis's 2 MB and SA-1 builds, which count them themselves. Tested in the game by the NHL94 Match Viewer project.",
  faceoffFix:
    "Faceoffs as today's NHL rules have them. Only since 2007 has the NHL held every faceoff on one of the nine dots; before that a faceoff was often held where play stopped, and the game follows that older way, putting one on a dot only when play stops past the hash marks. With this on, every faceoff is on a dot: after a goal at centre; after a penalty in the offending team's own end, at the dot on the side the puck was; otherwise past a blue line at that end's dot on the puck's side, and in the neutral zone at the nearest neutral-zone dot. Leave it off to keep the game's own 1990s-style faceoffs. Worked out with the NHL94 Match Viewer project, from today's NHL rulebook.",
}

// What NOSE4Web's version of a hack does better than NHL94SNESVault's.
const VAULT_VERSION_NOTE: Partial<Record<SnesHack, string>> = {
  romBot: "The current bot is harder to check: when you are about to hit its puck carrier, it usually passes first. It tries more one-timers, and no longer takes soft shots from far out to the side. The level stays the same.",
  skipEaIntro: "The version before 25 December 2026 garbles the title screen's credits and small logos; this one leaves them as they should be. With the flying pucks skipped too there is no title screen, so nothing shows.",
  boxScoreQr: "NOSE4Web's versions before 14 December 2026 had no QR Code item in the end-of-game menu; this one has it.",
  goalReplay: "NOSE4Web's first version (30 December 2026) could replay the first goal of a shootout, if you had quit the game before it just after its first goal; this one never does.",
  shotMap: "NOSE4Web's first version counted a shot as blocked when any skater of the other team touched it, with the stick too; this one counts only shots that hit their body, as Blocked shots does.",
  fighting: "NOSE4Web's versions before 3 December 2026 could hand a fighter to the first controller on their team when a teammate's controller already had them; with this one they stay with whoever has them.",
  blockedShotsShown: "NOSE4Web's first version showed the wrong numbers in this row (65535 or 0); this one shows each team's blocked shots.",
  seasonShootout: "NOSE4Web's versions before 17 December 2026 sent out no shooter or a goalie for an empty place in a ROM with fewer skaters; those before 21 November 2026 also showed no Stars of the Game after the shootout, and the one of the morning of 12 November 2026 also lost the 2 MB builds' own checks, posts and time on ice in the shootout (they came back as 0). This one fixes all three.",
  releaseFix: "NOSE4Web's versions before 16 December 2026 could give a team in a ROM with fewer skaters (such as 2 on 2) an extra skater after a penalty; this one does not.",
  bodychecksShown: "NHL94SNESVault's shows the checks but still sorts that column by penalty minutes; NOSE4Web's sorts it by the checks.",
  hitEnergy: "NOSE4Web's first version (9 November 2026) also counted hits after the whistle; this one counts only hits in play.",
  holdEnergy: "NOSE4Web's first version (9 November 2026) also counted hits after the whistle; this one counts only hits in play.",
  injuryBonus: "NOSE4Web's first version (9 November 2026) also counted hits after the whistle; this one counts only hits in play.",
  extraAttackerFix: "NHL94SNESVault's misses the penalty-kill lines, so picking the extra attacker there still puts that player on the line twice; NOSE4Web's covers every line. (NOSE4Web used the Vault's before 9 November 2026.)",
  showMaxBoost: "NHL94SNESVault's misses about 1 boosted rating in 28, which NOSE4Web's shows as 100 too.",
  manualPullGoalie: "Earlier versions could miss a quick tap, pull the goalie and put them straight back on a long hold, or act on a press made during a pause once play resumed, and in McMarkis's SA-1 builds NOSE4Web's before 12 November 2026 never pulled the goalie at all. This one acts once on each press made in play, on every build.",
  shotFix: "NOSE4Web's first version (13 November 2026) also kept a computer shooter's shot going, which made the computer goalie move faster until the puck changed hands; this one does it only for a person's shooter.",
  clutchTime: "NOSE4Web's first version (13 November 2026) ended the period when the clock reached 2:00 in a close third; this one lets the clock run on.",
  threeStars: "NOSE4Web's earlier versions (19 and 20 November 2026) gave each shot a goalie faced too much weight, so a goalie was the first star most games; this one picks goalies about as often as the original game.",
  realTime: "NOSE4Web's first version (19 November 2026) left the penalty box on the original timing, so a two-minute minor ended after only 48 seconds of the clock; this one counts the box, power-play time and time on ice in real seconds too, and gives a penalty shot two and a half times as long, as the Genesis's does.",
  intermissionReport: "Match Viewer's earlier versions (28 November 2026) could get the period wrong: the first called a playoff overtime the 3rd period, and the second never showed the 3rd period's scoring at the end of the game and, between playoff overtimes, called the 3rd's goals overtime goals. This one fixes both.",
  threeOnThree: "NOSE4Web's versions before 2 December 2026 left a team with three players in the box only two skaters; this one always gives it three.",
  sixtyFpsFixes: "NOSE4Web's first version of 4 December 2026 still gave more goalie interference penalties than the original game; this one gives about as many. Those before 4 December left the SA-1 builds' extra falls and checks; with this one there are about as many as in the original game. Those before 2 December could also leave the carried puck a few pixels off the stick; this one moves it McMarkis's way, which does not. The very first (the morning of 1 December) also made the faceoff swing slower than players are used to.",
  lateCheckFights: "NOSE4Web's first version (4 December 2026) could start a fight with a player lying injured after the whistle; this one leaves injured players out, and those going to the bench or the box.",
  giveaways: "NOSE4Web's earlier versions (14 to 18 November 2026) could credit a giveaway or takeaway to a player who came on in a line change while the puck was loose, count some passes at the net the wrong way (as a giveaway when picked up off the goalie or after going wide, or as a shot when picked off before getting there), or count a puck picked up after the whistle. This one fixes all three.",
}

const GROUPS = SNES_HACK_GROUPS

// On each option "Turn on the recommended fixes" sets.
const tag = (hack: SnesHack) => RECOMMENDED_SNES_FIXES.includes(hack) && <span className="tag" title={RECOMMENDED_TITLE}>Recommended</span>

// Why a hack cannot be changed in this ROM. A hack made for the original game's layout is not offered in a build whose
// code is elsewhere (McMarkis's SA-1 and 32-team builds), which is not "something else in its place"; those builds
// have fights of their own.
function whyNotHere(project: RomProject, hack: SnesHack): string {
  const moved = !snesCodeInPlace(project.bytes)
  if (moved && hack === 'fighting' && project.settings.menu.some((item) => /fight/i.test(item.caption))) {
    return "This build has fights of its own (McMarkis's), set by its main menu's Fighting line on the Game settings page, so NOSE4Web's are not added."
  }
  if (moved && snesHackInPlaceOnly(hack)) {
    return "Made for ROMs laid out like the original game, so it is not offered for this build (such as McMarkis's SA-1 and 32-team builds)."
  }
  return 'This ROM has other changes in this part of the game, so it is left exactly as it is.'
}

const sameChoices = (a: SnesHackChoices, b: SnesHackChoices) => SNES_HACKS.every((hack) => a[hack] === b[hack])

export function SnesHacksPage({ project, name, onChange, kept, onKeep }: Props) {
  const state = useMemo(() => detectSnesHacks(project.bytes), [project.bytes])
  const notHere = (hack: SnesHack) => whyNotHere(project, hack)
  const notOfferedHacks = Object.keys(state.notOffered ?? {}) as SnesHack[]
  // The choices being made, which start again from the ROM whenever it changes.
  const hadAmounts: Record<SnesAmount, number> = state.amounts ?? SNES_AMOUNT_OFF
  // They start from those the app kept, and when the ROM changes they are laid on it as it is now.
  // (After this page's Apply, or once the app has applied them or found nothing left, they start again from the ROM.)
  const [draft, setDraft] = useState(() => ({ rom: project.bytes, ...layOnSnes(state.choices, hadAmounts, kept) }))
  if (draft.rom !== project.bytes) {
    const before = detectSnesHacks(draft.rom)
    const laid = kept
      ? layOnSnes(state.choices, hadAmounts, { base: before.choices, wanted: draft.choices, baseAmounts: before.amounts ?? SNES_AMOUNT_OFF, amounts: draft.amounts })
      : { choices: state.choices, amounts: hadAmounts }
    setDraft({ rom: project.bytes, ...laid })
  }
  const wanted: SnesHackChoices = draft.rom === project.bytes ? draft.choices : state.choices
  const wantedAmounts = draft.rom === project.bytes ? draft.amounts : hadAmounts
  const setAmount = (hack: SnesAmount, value: number) => {
    // With the hacks that go with it or cannot, as a choice made by its own select would be.
    const choices = withSnesHackChoice(wanted, hack, value !== SNES_AMOUNT_OFF[hack])
    const amounts = Object.fromEntries(SNES_AMOUNTS.map((h) => [h, h === hack ? value : choices[h] ? wantedAmounts[h] : SNES_AMOUNT_OFF[h]])) as Record<SnesAmount, number>
    setDraft({ rom: project.bytes, choices, amounts })
    setNotice('')
    setError('')
  }
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  // The line names as the ROM has them, and those typed here (which start again from the ROM whenever it changes).
  const romLineNames = useMemo(() => readSnesLineNames(project.bytes), [project.bytes])
  const [nameDraft, setNameDraft] = useState<{ rom: Uint8Array; names: string[] } | null>(null)
  const lineNames = nameDraft?.rom === project.bytes ? nameDraft.names : snesLineNamesOf(romLineNames ?? SNES_LINE_NAMES)
  const [nameNotice, setNameNotice] = useState('')
  // What could not be copied from another ROM's hacks, if they were.
  const [notCopied, setNotCopied] = useState<string[]>([])
  const differs = (hack: SnesHack) => wanted[hack] !== state.choices[hack] || (isAmount(hack) && wantedAmounts[hack] !== hadAmounts[hack])
  // A part that changes with its whole is one change.
  const changed = SNES_HACKS.filter((hack) => differs(hack) && !(SNES_PART_OF[hack] && differs(SNES_PART_OF[hack]) && wanted[hack] === wanted[SNES_PART_OF[hack]]))

  useEffect(
    () => onKeep?.(changed.length > 0 ? { base: state.choices, wanted, baseAmounts: hadAmounts, amounts: wantedAmounts, count: changed.length } : null),
    [onKeep, changed.length, state.choices, wanted, hadAmounts, wantedAmounts],
  )
  const setBackAll = () => {
    setDraft({ rom: project.bytes, choices: state.choices, amounts: hadAmounts })
    setNotCopied([])
  }

  function apply() {
    try {
      const next = applySnesHacks(project, wanted, false, wantedAmounts)
      onChange(next)
      const now = detectSnesHacks(next.bytes)
      setDraft({ rom: next.bytes, choices: now.choices, amounts: now.amounts ?? SNES_AMOUNT_OFF })
      setNotice(`Done: ${changed.length === 1 ? '1 change' : `${changed.length} changes`} to the game. Undo puts it back.`)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <main className="team help">
      <h2>Hacks</h2>
      <PageHelp help={['hacks', 'snes']} guides={['hacks']} />
      <HacksIntro recommended>
      <p className="note">
        Changes to the SNES game itself. They come from the community's patches for the game,{' '}
        <a href="https://github.com/Mhopkinsinc/NHL94SNESVault" target="_blank" rel="noreferrer">
          NHL94SNESVault
        </a>
        , and from the NHL94 Match Viewer project, which found many of the game's bugs and tries hacks out in the
        game; each hack's note says whose it is. The choices show what this ROM has now. Try a hacked ROM in a game
        before a league plays on it.
      </p>
      </HacksIntro>
      <HackShortcuts
        onRecommended={
          !sameChoices(withRecommendedSnesFixes(wanted, state.unknown, notOfferedHacks), wanted) &&
          (() => {
            const choices = withRecommendedSnesFixes(wanted, state.unknown, notOfferedHacks)
            const amounts = recommendedSnesAmounts(choices, snesAmountsFor(choices, wantedAmounts), menuLineChanges(project.settings.menu))
            setDraft({ rom: project.bytes, choices, amounts })
            setNotice('')
            setError('')
          })
        }
        discordText={() => snesHacksForDiscord(project.bytes, name, pictureItems(project).map((item) => `- **${item.title}**`))}
        discordMessages={() => hackSheetDiscord(withPictures(snesHackSheet(project.bytes, name), project))}
        sheet={() => hackSheetHtml(withPictures(snesHackSheet(project.bytes, name), project))}
        name={name}
      />
      {GROUPS.map((group) => (
        <section key={group.id} id={`hacks-${group.id}`}>
          <h3>{group.title}</h3>
          {/* A part of another option shows on its own only where the ROM has it alone. */}
          {group.hacks.filter((hack) => !state.notOffered?.[hack] && (snesHackShown(hack, wanted) || snesHackShown(hack, state.choices))).map((hack) => {
            const unknown = state.unknown.includes(hack)
            return (
              <div className="hack" id={`hack-${hack}`} key={hack}>
                {hack === 'threeStars' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select aria-label={SNES_HACK_TITLES[hack]} className="wide" disabled={unknown} value={wantedAmounts.threeStars} onChange={(e) => setAmount('threeStars', Number(e.target.value))}>
                      {SNES_STAR_TEXTS.map((text, choice) => (
                        <option key={choice} value={choice}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : hack === 'threeOnThree' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select aria-label={SNES_HACK_TITLES[hack]} className="wide" disabled={unknown} value={wantedAmounts.threeOnThree} onChange={(e) => setAmount('threeOnThree', Number(e.target.value))}>
                      {SNES_THREE_ON_THREE_TEXTS.map((text, choice) => (
                        <option key={choice} value={choice}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : hack === 'seasonShootout' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select aria-label={SNES_HACK_TITLES[hack]} className="wide" disabled={unknown} value={wantedAmounts.seasonShootout} onChange={(e) => setAmount('seasonShootout', Number(e.target.value))}>
                      {SNES_SHOOTOUT_TEXTS.map((text, choice) => (
                        <option key={choice} value={choice}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : hack === 'romBot' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select aria-label={SNES_HACK_TITLES[hack]} disabled={unknown} value={wantedAmounts.romBot} onChange={(e) => setAmount('romBot', Number(e.target.value))}>
                      {SNES_ROM_BOT_TEXTS.map((text, choice) => (
                        <option key={choice} value={choice}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : hack === 'injuries' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select aria-label={SNES_HACK_TITLES[hack]} className="wide" disabled={unknown} value={wantedAmounts.injuries} onChange={(e) => setAmount('injuries', Number(e.target.value))}>
                      {SNES_INJURY_TEXTS.map((text, choice) => (
                        <option key={choice} value={choice}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : hack === 'referees' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select aria-label={SNES_HACK_TITLES[hack]} className="wide" disabled={unknown} value={wantedAmounts.referees} onChange={(e) => setAmount('referees', Number(e.target.value))}>
                      {SNES_REFEREE_TEXTS.map((text, choice) => (
                        <option key={choice} value={choice}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : hack === 'instigator' || hack === 'fightInjuries' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select
                      aria-label={SNES_HACK_TITLES[hack]}
                      className="wide"
                      disabled={unknown || (snesCodeInPlace(project.bytes) && !wanted.fighting && !wanted[hack])}
                      value={wantedAmounts[hack]}
                      onChange={(e) => setAmount(hack, Number(e.target.value))}
                    >
                      {(hack === 'instigator' ? SNES_INSTIGATOR_ORDER : SNES_FIGHT_INJURY_TEXTS.map((_, choice) => choice)).map((choice) => (
                        <option key={choice} value={choice}>
                          {(hack === 'instigator' ? SNES_INSTIGATOR_TEXTS : SNES_FIGHT_INJURY_TEXTS)[choice]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : hack === 'fighting' ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <select
                      aria-label={SNES_HACK_TITLES[hack]}
                      disabled={unknown}
                      value={wanted.fighting ? 'on' : 'off'}
                      onChange={(e) => setAmount('fighting', e.target.value === 'on' ? (state.choices.fighting ? hadAmounts.fighting : SNES_FIGHT_BONUS_DEFAULT) : SNES_AMOUNT_OFF.fighting)}
                    >
                      <option value="off">Off</option>
                      <option value="on">On</option>
                    </select>
                    {wanted.fighting && (
                      <>
                        {' '}with a bonus of{' '}
                        <NumberField
                          className="seconds"
                          aria-label="Fighting rating bonus"
                          disabled={unknown}
                          min={SNES_AMOUNT_RANGES.fighting[0]}
                          max={SNES_AMOUNT_RANGES.fighting[1]}
                          value={wantedAmounts.fighting}
                          onValue={(n) => setAmount('fighting', n)}
                        />{' '}
                        <span className="note">on every player's fighting rating.</span>{' '}
                        <button type="button" disabled={unknown || wantedAmounts.fighting === SNES_FIGHT_BONUS_DEFAULT} onClick={() => setAmount('fighting', SNES_FIGHT_BONUS_DEFAULT)}>
                          Use the default {SNES_FIGHT_BONUS_DEFAULT}
                        </button>
                      </>
                    )}
                  </label>
                ) : GOALIE_AMOUNTS.includes(hack) && isAmount(hack) ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <NumberBox
                      label={SNES_HACK_TITLES[hack]}
                      value={wantedAmounts[hack]}
                      range={SNES_AMOUNT_RANGES[hack]}
                      perUnit={hack === 'goalieHold' || hack === 'diveHold' ? 60 : 1}
                      fresh={project.bytes}
                      disabled={unknown}
                      onChange={(n) => setAmount(hack, n)}
                    />{' '}
                    {hack === 'goalieHold' && <span className="note">{wantedAmounts.goalieHold === 0 ? 'seconds: no whistle.' : 'seconds.'}</span>}{' '}
                    {hack === 'diveHold' && <span className="note">seconds.</span>}{' '}
                    <button type="button" disabled={unknown || wantedAmounts[hack] === SNES_AMOUNT_OFF[hack]} onClick={() => setAmount(hack, SNES_AMOUNT_OFF[hack])}>
                      Use the original {goalieOriginal(hack)}
                    </button>
                  </label>
                ) : isAmount(hack) ? (
                  <label>
                    <b>{SNES_HACK_TITLES[hack]}</b>
                    {tag(hack)}{' '}
                    <NumberField
                      className="seconds"
                      aria-label={SNES_HACK_TITLES[hack]}
                      disabled={unknown}
                      min={SNES_AMOUNT_RANGES[hack][0]}
                      max={SNES_AMOUNT_RANGES[hack][1]}
                      value={wantedAmounts[hack]}
                      onValue={(n) => setAmount(hack, n)}
                    />{' '}
                    <span className="note">{amountText(hack, wantedAmounts[hack])}</span>{' '}
                    <button type="button" disabled={unknown || wantedAmounts[hack] === RECOMMENDED_AMOUNTS[hack]} onClick={() => setAmount(hack, RECOMMENDED_AMOUNTS[hack])}>
                      {ORIGINAL_BUTTON[hack] ? ORIGINAL_BUTTON[hack] : hack === 'fightTime' ? 'Use 5:00' : `Use the recommended ${RECOMMENDED_AMOUNTS[hack]}`}
                    </button>
                  </label>
                ) : (
                <label>
                  <b>{SNES_HACK_TITLES[hack]}</b>
                  {tag(hack)}{' '}
                  <select
                    aria-label={SNES_HACK_TITLES[hack]}
                    disabled={
                      unknown ||
                      ((hack === 'fightsFour' || hack === 'fightMomentum' || hack === 'fightOnce' || hack === 'lateCheckFights') && snesCodeInPlace(project.bytes) && !wanted.fighting && !wanted[hack]) ||
                      (hack === 'goalieLetThroughRatings' && !wanted.goalieLetThrough && !wanted[hack])
                    }
                    value={wanted[hack] ? 'on' : 'off'}
                    onChange={(e) => {
                      const choices = withSnesHackChoice(wanted, hack, e.target.value === 'on')
                      // An amount hack this turns off goes to its off amount, so Apply does not put it back.
                      setDraft({ rom: project.bytes, choices, amounts: snesAmountsFor(choices, wantedAmounts) })
                      setNotice('')
                      setError('')
                    }}
                  >
                    <option value="off">Off</option>
                    <option value="on">On</option>
                  </select>
                </label>
                )}
                {hack === 'seasonOvertime' && <OvertimeLengthLink />}
                <p className="summary">
                  {snesHackSummary(hack)}
                  {unknown && <b> {notHere(hack)}</b>}
                </p>
                <details className="more">
                  <summary>More about it</summary>
                  <p className="note">
                    {ABOUT[hack]}
                    {testedLine(TESTED_SNES[hack])}
                  </p>
                </details>
                {hack === 'romBot' && wantedAmounts.romBot > 0 && (
                  <p className="note">
                    {SNES_ROM_BOT_CREDIT} <b>Please include this credit wherever you post the ROM.</b>
                  </p>
                )}
                {hack === 'romBot' && unknown && snesRomBotMarker(project.bytes) && (
                  <p className="note">This ROM has another version of the NHL94 Match Viewer project's ROM bot, such as one of the project's own ROM Bot ROMs. It is left as it is.</p>
                )}
                {state.vaultVersions?.includes(hack) && (
                  <p className="note">
                    <b>This ROM has an earlier version of it.</b> {VAULT_VERSION_NOTE[hack]}{' '}
                    <button
                      onClick={() => {
                        try {
                          onChange(applySnesHacks(project, { [hack]: true }, true))
                          setNotice(`Done: ${SNES_HACK_TITLES[hack]} is now NOSE4Web's version. Undo puts it back.`)
                          setError('')
                        } catch (e) {
                          setError(e instanceof Error ? e.message : String(e))
                        }
                      }}
                    >
                      Put in NOSE4Web's version
                    </button>
                  </p>
                )}
              </div>
            )
          })}
          {group.id === 'lines' && romLineNames !== null && (
            <div className="hack">
              <b>Line names</b>{' '}
              <span className="line-names">
                {lineNames.map((value, k) => (
                  <input
                    key={k}
                    aria-label={`Line name ${k + 1} (${snesLineNamesOf(SNES_LINE_NAMES)[k]})`}
                    size={3}
                    maxLength={3}
                    disabled={k === 7 && !state.choices.nlcDefault}
                    value={value}
                    onChange={(e) => {
                      const next = [...lineNames]
                      next[k] = e.target.value
                      setNameDraft({ rom: project.bytes, names: next })
                      setNameNotice('')
                    }}
                  />
                ))}
              </span>{' '}
              <button
                disabled={lineNames.join('|') === snesLineNamesOf(romLineNames).join('|')}
                onClick={() => {
                  try {
                    onChange({ ...project, bytes: withSnesLineNames(project.bytes, lineNames.join('|')) })
                    setNameDraft(null)
                    setNameNotice('Done: the line names are in. Undo puts them back.')
                  } catch (e) {
                    setNameNotice(e instanceof Error ? e.message : String(e))
                  }
                }}
              >
                Put in these names
              </button>{' '}
              <span className="note">{nameNotice}</span>
              <p className="summary">The names the game prints for the lines in the line change box and the faceoff window.</p>
              <details className="more">
                <summary>More about it</summary>
                <p className="note">
                  The names the game prints for the lines, in the line change box and the faceoff window: Sc1, Sc2, Chk, PP1,
                  PP2, PK1, PK2, and NLC with <b>The NLC line when no line is chosen</b> (apply it first, then name its line).
                  Up to 3 letters, digits, spaces or ! " ' ( ) , - . / : ? each: the game's small font draws other
                  characters as symbols or not at all, and draws 0 and O alike. The game's own Edit Lines and Team Roster
                  keep their own line titles. <b>Put in these names</b> changes the ROM at once, without Apply. Worked out with the
                  NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
                </p>
              </details>
            </div>
          )}
          {group.hacks.includes('hitEnergy') && (
            <p>
              <button
                type="button"
                disabled={HITS_ONLY_HACKS.some((hack) => state.unknown.includes(hack)) || (HITS_ONLY_HACKS.every((hack) => wanted[hack]) && wantedAmounts.hitEnergy === SNES_HITS_ONLY.hitEnergy && wantedAmounts.holdEnergy === SNES_HITS_ONLY.holdEnergy)}
                onClick={() => {
                  setDraft({
                    rom: project.bytes,
                    choices: { ...wanted, hitEnergy: true, holdEnergy: true, noSkatingDrain: true, freeBurst: true, energySpeed: true },
                    amounts: { ...wantedAmounts, ...SNES_HITS_ONLY },
                  })
                  setNotice('')
                  setError('')
                }}
              >
                Energy from hits only
              </button>{' '}
              <span className="note">
                Skating and speed bursts cost nothing; a knockdown costs {SNES_HITS_ONLY.hitEnergy} (a third of full energy) and a hold {SNES_HITS_ONLY.holdEnergy}; and energy takes all of a skater's speed, so three knockdowns leave them at the slowest speed there is.
                Players get energy back on the bench as usual. Press Apply after it. Compared with the original game: about a third more knockdowns, and about one skater a game runs out of energy, whom the computer often leaves on the ice for up to two minutes. Tested in the game by the NHL94 Match Viewer project.
              </span>
            </p>
          )}
          {group.hacks.includes('hitEnergy') && (
            <HitsTable
              knockdown={wantedAmounts.hitEnergy}
              hold={wantedAmounts.holdEnergy}
              disabled={['hitEnergy', 'holdEnergy'].some((hack) => state.unknown.includes(hack as SnesHack))}
              onUse={(knockdown, hold) => {
                setDraft({
                  rom: project.bytes,
                  choices: { ...wanted, hitEnergy: true, holdEnergy: true },
                  amounts: { ...wantedAmounts, hitEnergy: knockdown, holdEnergy: hold },
                })
                setNotice('')
                setError('')
              }}
            />
          )}
          {group.hacks.some((hack) => !SNES_PART_OF[hack] && state.notOffered?.[hack]) && (
            <details className="more">
              <summary>Not for this ROM</summary>
              <ul className="note">
                {group.hacks
                  .filter((hack) => !SNES_PART_OF[hack] && state.notOffered?.[hack])
                  .map((hack) => (
                    <li key={hack}>
                      <b>{SNES_HACK_TITLES[hack]}</b>: {state.notOffered![hack]}
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </section>
      ))}
      <section id="hacks-apply" data-tab-always>
        <h3>Apply</h3>
        <p>
          <button disabled={changed.length === 0} onClick={apply}>
            Apply
          </button>{' '}
          <button
            disabled={changed.length === 0}
            onClick={setBackAll}
          >
            Set back to what the ROM has
          </button>{' '}
          <CopyHacksButton
            onRom={(other, fileName) => {
              if (other.game.platform !== 'snes') {
                setError(`${fileName} is ${other.game.title}, not an SNES ROM.`)
                return
              }
              const copied = snesHacksCopiedFrom(state, detectSnesHacks(other.bytes))
              const otherAmounts = detectSnesHacks(other.bytes).amounts ?? hadAmounts
              setDraft({
                rom: project.bytes,
                choices: copied.choices,
                amounts: Object.fromEntries(SNES_AMOUNTS.map((hack) => [hack, copied.choices[hack] ? otherAmounts[hack] : SNES_AMOUNT_OFF[hack]])) as Record<SnesAmount, number>,
              })
              setNotCopied(copied.notCopied)
              setNotice(`Set to ${fileName}'s hacks. Check the choices above and press Apply.`)
              setError('')
            }}
            onError={(message) => setError(message)}
          />{' '}
          <span className="note">{notice}</span>
        </p>
        {changed.length > 0 && (
          <div className="outcome">
            <p>Applying will make these changes to the game:</p>
            <ul>
              {changed.map((hack) => (
                <li key={hack}>
                  {SNES_HACK_TITLES[hack]}:{' '}
                  {isAmount(hack)
                    ? `${snesAmountText(hack, hadAmounts[hack])} to ${snesAmountText(hack, wantedAmounts[hack])}`
                    : `${state.choices[hack] ? 'on' : 'off'} to ${wanted[hack] ? 'on' : 'off'}`}
                  .
                </li>
              ))}
            </ul>
          </div>
        )}
        {notCopied.length > 0 && (
          <div className="note">
            <p>Left as this ROM has them:</p>
            <ul>
              {notCopied.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </section>
      <PendingBar count={changed.length} onApply={apply} onSetBack={setBackAll} />
    </main>
  )
}
