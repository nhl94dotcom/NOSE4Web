import { clockTime, penaltyLengths } from './penaltytime'
import { GENESIS_HACK_GROUPS, SNES_HACK_GROUPS } from './hackgroups'
import { HACK_PARTS, HACK_TITLES, holdSeconds, NO_HACKS, type HackChoices, type HackState, fewerSkaterLinesText } from './hacks'
import { ROM_BOT_CREDIT, ROM_BOT_TEXTS } from './rombot'
import { SNES_ROM_BOT_CREDIT, SNES_ROM_BOT_TEXTS } from './snesrombot'
import { SPEED_UP_CREDIT } from './speedup'
import { snesCodeInPlace } from './snes'
import { detectSnesHacks, SNES_DIVE_HOLD, SNES_GOALIE_HOLD, SNES_GOALIE_LINE, SNES_GOALIE_OUT, SNES_GOALIE_WIDTH, SNES_AMOUNT_OFF, SNES_HACK_TITLES, SNES_LINE_NAMES, snesHackInPlaceOnly, snesHackShown, snesLineNamesOf, readSnesLineNames, type SnesAmount, type SnesHack } from './sneshacks'
import type { RomProject } from './rom'
import { snesScoreLogo, snesScoreLogosSupported } from './snesscorelogos'
import { genesisScoreLogo, hasGenesisScoreLogos } from './genesisscorelogos'

// A page for a league's owners: what each hack in the league's ROM means for
// how the game plays, in plain words. Only what differs from the original
// game is listed.

export interface HackSheet {
  name: string
  game: string
  sections: { heading: string; items: { title: string; text: string }[] }[]
  // Hacks whose code the editor does not know.
  unread: string[]
}

type Explain = (choices: HackChoices) => string

const more = (value: number, original: number, bigger: string, smaller: string) => (value > original ? bigger : smaller)
// An amount of energy as a share of full energy ($1000).
const energyText = (units: number) => `${Math.round((units / 4096) * 1000) / 10}%`
// Seconds as the game's clock shows them, minutes and seconds.
const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

// What each Genesis hack means for a player, as it is set.
const GENESIS: Record<keyof HackChoices, Explain> = {
  checkFix: (c) =>
    c.checkFix === 'all240'
      ? "This ROM has an earlier version of the fix, which judges every check as if a person controlled the checker, so a light checker still knocks down much heavier players."
      : 'Checks are worked out the same way for everyone, so a heavier checker does better, as in real hockey, and switching away with C then B just before a hit no longer helps.',
  secondAssist: () => 'When two players pass back and forth before a goal, the second assist is now credited.',
  oneTimerAssist: () => "A one-timer goal keeps its assists when the shooter's stick touched the pass before the shot.",
  regainAssist: () => 'A player who wins the puck back themselves and passes to the scorer gets their assist.',
  aggressionFix: () => 'Penalties rise with the Aggression rating, a 6 taking the most and a 0 the fewest, where in the original game the order is mixed up and some lower ratings take the most.',
  ppPkFix: () => 'The power play and penalty kill ratings work as intended, where the original game reads the two the wrong way round.',
  comebackFix: () => 'A team tied or behind in the third period gets its comeback boost in the second half of the period, as intended, not the first.',
  passFix: () => 'Passes travel at their proper speed: no more "rocket passes" that fly off at up to twice the speed.',
  penaltySeconds: (c) =>
    `Penalties last ${c.penaltySeconds < NO_HACKS.penaltySeconds ? 'less' : 'longer'} than they say: each penalty minute is ${c.penaltySeconds} seconds in the box, so ${penaltyLengths(c.penaltySeconds)}. The statistics still show the usual penalty minutes.`,
  shootoutInjuries: () => 'In the shootout of a tied regular-season game, a skater injured for the game takes no attempt: the next on the list shoots.',
  fightSeconds: (c) => `A fight keeps each fighter in the box ${clockTime(c.fightSeconds)}, whatever its minutes; the statistics still show its usual penalty minutes.`,
  headBleeding: () => 'A player hurt for the game bleeds from the head while lying on the ice, as in NHLPA \'93; only the look changes.',
  seasonTies: (c) =>
    c.seasonTies === 'shootoutNow'
      ? 'A regular-season game tied after period 3 goes straight to a shootout, with no overtime, the winners getting one goal more, so it never ends in a tie.'
      : c.seasonTies === 'shootout'
      ? 'A regular-season game tied after overtime is settled by a shootout, the winners getting one goal more, so it never ends in a tie.'
      : 'A regular-season game tied after overtime plays more overtime until a goal, as the playoffs do, so it never ends in a tie.',
  fighting: (choices) =>
    `Players can fight, as in NHLPA '93 (chaos's fighting patch): the main menu has a Fighting line, starting at ${choices.fighting === 'off' ? 'Off' : choices.fighting === 'arcade' ? 'On - Arcade Mode (more fights)' : 'On'}.`,
  repeatCheckFix: () =>
    'A player can knock down the same opponent again once they have got up, where in the original game the second check did nothing until some other check had landed.',
  openNetFix: () => 'A one-timer at an open net, with the goalie out of position, is aimed at the middle of the net, not just under the crossbar, where it often sailed over.',
  faceoffFix: () =>
    "Every faceoff is on one of the nine dots, as in today's NHL: at centre after a goal, in the offending team's end after a penalty, and otherwise at a dot near where play stopped.",
  paintedDots: () => 'Faceoffs are on the dots painted on the rink; the original drops the puck 2 to 7 pixels off them.',
  longNames: () => 'Long player names fit the penalty line and the goal box, shortened where needed, instead of running past the frame.',
  runawayFix: () => 'A skater no longer shoots off at up to twice top speed after a fall into the boards, a missed one-timer, or being switched to as a pass reaches them.',
  penaltyShotTableFix: () => 'A penalty shot is named and recorded for the foul that caused it.',
  penaltyShotFixes: () => 'A penalty shot stopped by an unusual whistle, such as the net being knocked off, is not taken all over again, and the puck can no longer float through the net.',
  snipingFix: () => 'With your own goalie off the ice (for a delayed penalty or a pull), your shots are no longer always dead on target, just as accurate as any other shot.',
  goaliePullFix: () => 'Late in the third period the computer pulls its goalie when one or two goals behind, not only when exactly two.',
  blindRingFix: () => "The goalie's body now stops flat pucks that used to slide through their legs.",
  awarenessFix: () => "Computer forwards on offence react by their Offensive Awareness, like other skaters, not their Defensive.",
  centreDefenceFix: () => 'A computer centre defending outside their own zone covers between the puck and their net at both ends of the rink.',
  goalieTurnFix: () => 'A computer goalie turning to follow the puck never turns round through their own net, at either end.',
  goalieBladeFix: () => "In their ready stance and glove saves the bottom goalie's stick sits where the top goalie's does, so low shots beat them no more often.",
  shotScatterFix: () => 'Shots at the bottom net miss as often as shots at the top net.',
  shotsOnAim: () => 'Every shot goes exactly where it is aimed, from any distance, so Shot Accuracy no longer matters.',
  noBobbles: () => 'Skaters catch every pass or loose puck that reaches their stick, whatever their Stick Handling. Shots and goalies are not affected.',
  goalieLetThrough: (c) =>
    c.goalieLetThrough === 0
      ? 'Goalies stop every shot that reaches their body, as in the original game.'
      : c.goalieLetThroughRatings
        ? `On average ${c.goalieLetThrough}% of shots that reach a goalie's body go through them: fewer for a goalie with high glove and stick ratings or in a good stance, more for a weak one. Shots their stick stops are not affected.`
        : `${c.goalieLetThrough}% of shots that reach a goalie's body go through them, whoever the goalie. Shots their stick stops are not affected.`,
  goalieLetThroughRatings: (c) =>
    c.goalieLetThroughRatings
      ? "The let-through chance depends on the goalie's glove and stick ratings and stance."
      : 'The let-through chance is the same for every goalie.',
  crowdFix: () => "The crowd's speed boost comes only while the crowd is loud, so skaters are a little slower in quiet spells.",
  skatersFix: () => 'A team always has at least three skaters, however many of its players are in the box.',
  benchHopFix: () => 'A penalty called while a player hops over the boards for a line change no longer freezes the game.',
  starsCrashFix: () => 'The Stars of the Game box no longer crashes the game after a tied game in which almost no one had a shot, a check or a point.',
  faceoffFreezeFix: () => 'A faceoff no longer freezes the game when the player taking it still has an animation left over from a one-timer.',
  matchupColourFix: () => "The scouting report's matchup pictures no longer flash in the last picture's colours or show half loaded.",
  faceoffFadeFix: () => 'After a whistle, the faceoff fades in once it is drawn and the camera has stopped, not while it is still loading.',
  noSaveMemory: () => 'On a cartridge without working save memory, a playoff goes on from game to game until the console is turned off or reset, Record Holders no longer crashes the game, and User Records stays Off.',
  injuryBoxFix: () => "An open line change box no longer cuts off the end of the injury box: it closes first, and the line is picked at the faceoff.",
  teamRecords: () => 'With User Records on, records are saved for every team, up to 34, not only the first 28.',
  stickShots: () => "A hard low shot the goalie's stick knocks away now counts as a shot on goal, as one the goalie catches already does.",
  bodychecks: () => "Each player's bodychecks are counted and shown in Player Stats as Chk, in place of penalty minutes.",
  clutchTime: () => "In the last 2:00 of a close third period (the score within a goal), everyone on the ice plays half a rating point better.",
  noFlips: () => 'No flip passes: A with the puck does nothing (held, it still opens the line change box). The computer still flips the puck out of its end.',
  choppyIce: () => "The puck slows a little more as each period wears on, up to a quarter more by its end, and the ice is fresh again after each intermission.",
  nhlShootout: () => "Shootouts are three rounds, then sudden death, as in today's NHL, and end as soon as one team cannot catch up.",
  giveaways: () => "Each player's giveaways and takeaways are counted and shown on Player Stats pages of their own, and Game Stats shows each team's as Give/Takeaways. A pass at the net counts as a shot, not a giveaway, if the other team picks it up after it reaches the goalie or the goal line.",
  posts: () => "Each team's shots off the post or the crossbar are counted and shown in Game Stats as Posts, after Shots.",
  blockedShots: (c) =>
    c.giveaways && !c.posts
      ? "Each skater's blocked shots (the other team's shots their body stops) are counted and shown on a Player Stats page of their own."
      : "Each skater's blocked shots (the other team's shots their body stops) are counted and shown on a Player Stats page of their own, and Game Stats shows each team's as Blocked Shots.",
  timeOnIce: () => 'Player Stats has a Time On Ice page (press right past Penalty Minutes), sorted by each player\'s time on ice.',
  shotMap: () =>
    'Shot Map, in the pause menu, between periods and after the game, shows where every shot was taken: goals, saves, missed and blocked shots, for the whole game or one period.',
  boxScoreQr: () =>
    "After the game, QR Code in the menu, or C on Player Stats, shows the box score as a QR code to read on NOSE4Web's Box scores page.",
  boxScoreQrAfter: () => 'The box-score QR code also comes up by itself after the three stars, before the end-of-game menu.',
  fightsPage: () => "Player Stats has a Fights page, sorted by each player's fights in the Penalty Summary.",
  playoffTotals: () =>
    'Playoff Stats has the extra Player Stats pages that are on (giveaways, takeaways, blocked shots, fights, time on ice), added up over the playoff and kept with the saved playoff.',
  plusMinus: () => 'Plus-minus is kept for every player (the game does not show it).',
  threeStars: (c) => `The three stars are chosen by a fuller formula, made for line changes ${c.threeStars === 'linesOn' ? 'on' : 'off'}.`,
  wideRatings: () => 'Ratings run from 0 to 15 instead of 0 to 6, so players can differ more finely.',
  bonuses: (c) =>
    ({
      original: '',
      disabled: 'No hot and cold: every player plays to their ratings every game.',
      hidden: 'Players are still hot or cold each game, but Edit Lines does not show it.',
      playersMatchLines: 'The hot and cold bonuses Edit Lines shows are the ones players really have.',
      linesMatchPlayers: 'Edit Lines shows the hot and cold bonuses players really have.',
    })[c.bonuses],
  baseWeight: (c) => `Player weights are set for another era: the lightest weight stands for ${c.baseWeight} pounds, where the original game has 140.`,
  goalieHold: (c) =>
    c.goalieHold === 0
      ? 'A goalie may hold the puck as long as they like: there is no whistle for it.'
      : `A goalie may hold the puck ${holdSeconds(c.goalieHold)} seconds before the whistle, ${more(c.goalieHold, NO_HACKS.goalieHold, 'longer', 'shorter')} than the original game's ${holdSeconds(NO_HACKS.goalieHold)}.`,
  diveHold: (c) =>
    `A goalie who catches the puck in a dive may hold it ${holdSeconds(c.diveHold)} seconds after getting up before the whistle, ${more(c.diveHold, NO_HACKS.diveHold, 'longer', 'shorter')} than the original game's ${holdSeconds(NO_HACKS.diveHold)}.${c.goalieHold === 0 ? ' A goalie you control is not whistled for it while there is no hold whistle.' : ''}`,
  goalieWidth: (c) =>
    `A goalie you control may go ${more(c.goalieWidth, NO_HACKS.goalieWidth, 'wider', 'less far')} to either side of the net than in the original game (${c.goalieWidth}, where the original has ${NO_HACKS.goalieWidth}).`,
  goalieOut: (c) =>
    `A goalie you control may ${more(c.goalieOut, NO_HACKS.goalieOut, 'not come as far out of their net', 'come farther out of their net')} without the puck (to ${c.goalieOut} from centre ice, where the original has ${NO_HACKS.goalieOut}).`,
  goalieLine: (c) =>
    `A goalie you control may carry the puck ${more(c.goalieLine, NO_HACKS.goalieLine, 'less far', 'farther')} up the ice before the whistle (to ${c.goalieLine} from centre ice, where the original has ${NO_HACKS.goalieLine}).`,
  stamina: () => 'With line changes on, players on the ice never tire, so lines change only when you want them to; the computer never changes its lines.',
  injuries: (c) =>
    c.injuries === 'never'
      ? 'Hits never injure: a player knocked down gets up as from any other check.'
      : c.injuries === 'longFall'
        ? 'A hit that would injure has the player stay down about 5 seconds and then get up and play on: no injury, and no penalty.'
      : c.injuries === 'penaltyOnly'
        ? 'A hit that would injure still draws the penalty, but nobody is hurt: the player lies on the ice for about ten seconds and then skates on.'
        : `Every injury keeps the player out for the ${c.injuries === 'game' ? 'rest of the game' : 'rest of the period'}, whoever made the hit.`,
  injuryNames: () => 'The penalty for a hit that injures is called by one of four names, picked at random: its usual name, Elbowing, Kneeing or Boarding.',
  fightMomentum: () => "The team whose player wins a fight gets +2 Agility and +2 Speed for its skaters (not the goalie) for 90 seconds of play.",
  fightsFour: () => 'Both teams play a skater short while their fighters are in the box, however long that is.',
  fightOnce: () => 'A player who has fought cannot fight again that game. A hard hit with that player stays a hit.',
  lateCheckFights: () => 'A player who checks the same opponent twice after the whistle, in one stoppage, starts a fight with them.',
  latePenalty: () => 'Those late checks also start a fight with a player who has a penalty coming. That player skates to the box once and both penalties are called; someone from the bench serves the penalty they had coming.',
  instigator: (c) =>
    c.instigator === 'late'
      ? 'Some fights after the whistle give an instigator minor; fights in play never do.'
      : c.instigator === 'lateAlways'
        ? 'Every fight after the whistle gives an instigator minor; fights in play never do.'
        : c.instigator === 'lateAlwaysPlay'
          ? 'Every fight after the whistle gives an instigator minor, and some fights in play do.'
          : c.instigator === 'never'
            ? 'No fight gives an instigator minor; the fighting majors are as before.'
            : 'Any fight may give an instigator minor, as in the fighting patch.',
  fightInjuries: (c) =>
    c.fightInjuries === 'never'
      ? 'Nobody is hurt in a fight.'
      : c.fightInjuries === 'patch'
        ? 'The loser of a fight may be hurt, as in the fighting patch.'
        : `The loser of a fight is hurt ${c.fightInjuries === 'half' ? 'half' : 'a quarter'} as often as in the fighting patch.`,
  fightMisconduct: (c) =>
    `From a player's ${['1st', '2nd', '3rd', '4th', '5th'][c.fightMisconduct - 1]} fight of a game, each fight also gives them a 10-minute misconduct: 10 more minutes in the box, with their team not short, 10 penalty minutes and a Misconduct line in the Penalty Summary.`,
  fightLimit: (c) =>
    `A player is out for the rest of the game after ${c.fightLimit} fight${c.fightLimit === 1 ? '' : 's'}, won, lost or drawn, as for a game misconduct, with 10 penalty minutes and a Game Misconduct line in the Penalty Summary${c.fightMisconduct && c.fightMisconduct <= c.fightLimit ? ', plus the 10-minute misconduct' : ''}.`,
  instigatorPims: () => "The instigator penalty's minutes count for the player who started the fight; a teammate still serves it.",
  instigatorMisconduct: () =>
    'A player who starts a fight also gets a 10-minute misconduct. Starting a second fight in a game puts them out for the rest of it, with a game misconduct.',
  injuredFightFix: () => 'Fights after the whistle never start with an injured player, or one skating to the bench or the box.',
  fightBannerFix: () => "The referee's window closes when a fight starts, so it no longer cuts the end off the banner with the fighters' names.",
  fightNoKnockback: () => 'A landed punch no longer pushes the fighter hit back: they flinch in place.',
  fightCharge: () =>
    'Hold C to wind up a punch. Let go after half a second or more and a punch that lands counts double. A tap of C is the usual punch, and a punch taken while winding up cancels the charge. The computer winds up some punches too.',
  fightGrabPunch: () => 'During a grab (A), B or C throws a quick punch that the fighter held cannot answer, and the fighter held cannot grab back. The computer punches out of about one grab in three.',
  referees: (c) =>
    c.referees === 'veryLenient' || c.referees === 'lenient'
      ? `The referee is more lenient: holding, hooking, tripping, charging, roughing and goalie interference are called ${c.referees === 'veryLenient' ? 'about half' : 'about three quarters'} as often.`
      : `The referee is stricter: holding, hooking, tripping, charging, roughing and goalie interference are called ${c.referees === 'veryStrict' ? 'about twice' : 'about one and a half times'} as often.`,
  hotColdRange: (c) =>
    c.hotColdRange <= 2
      ? 'Hot and cold no longer change how anyone plays (Edit Lines may still show small differences).'
      : `Hot and cold swing a player's ratings less than in the original game: values from -${c.hotColdRange} to ${c.hotColdRange - 1}, where the original has -9 to 8.`,
  noIcing: () => 'Icing is never called.',
  hybridIcing: () => "Hybrid icing, as in today's NHL: icing is decided as the puck crosses the goal line, by which team has a skater nearer the end-zone faceoff dots.",
  delayedCalls: () => 'While one team has a penalty coming, the other team can be called for one too.',
  evenUpCalls: () => 'After two or more penalties in a row against one team, the referee calls that team less and the other team more, until the other team is called.',
  threeOnThree: (c) =>
    c.threeOnThree === 'season4' || c.threeOnThree === 'all4'
      ? `Overtime is 4 on 4 (each line's LW, C, LD and RD)${c.threeOnThree === 'season4' ? ' in the regular season' : ', playoffs included'}; a penalty makes it 4 on 3.`
      : `Overtime is 3 on 3 (each line's LW, C and RD)${c.threeOnThree === 'season' ? ' in the regular season' : ', playoffs included'}; a power play adds a skater.`,
  hitEnergy: (c) =>
    `With line changes on, a skater knocked down by a check or a poke check loses ${energyText(c.hitEnergy)} of full energy, so they slow and tire sooner; the original game takes none.`,
  injuryBonus: (c) =>
    `Each knockdown a skater takes, the hit itself included, makes an injury more likely (${c.injuryBonus} more chances in 160, up to ${c.injuryCap} in all), and half of it wears off at each intermission. Only the few hits that can injure in the original game are affected.`,
  injuryCap: (c) => `Knockdowns add at most ${c.injuryCap} chances in 160 to the injury risk of a hit that can injure.`,
  holdEnergy: (c) => `With line changes on, a skater caught by a hold or hook loses ${energyText(c.holdEnergy)} of full energy; the original game takes none.`,
  anyPosition: () => "The game's Edit Lines offers every skater for every position, and keeps such lines when they are saved; a player plays the position the line gives them.",
  lineNames: (c) => `The game names the lines ${c.lineNames.split('|').slice(0, 7).join(', ')}${c.nlcDefault ? ` and ${c.lineNames.split('|')[7]} (the NLC line)` : ''} in the line change box, the faceoff window and its Edit Lines.`,
  holdALines: () => 'With line changes On, holding A with the puck opens the line change box and you keep the puck, as in NHLPA \'93. A tap of A still dumps it.',
  offPlaysSc1: () =>'With line changes Off, the teams play their Sc1 line all game instead of NLC.',
  restedLines: () =>
    "With line changes on, the computer sends out its most rested line of Sc1, Sc2 and Chk at even strength, instead of mostly Sc1 and Sc2 or a copy of the other team's line.",
  shootoutSc1: () => "The shootout's starting list of shooters comes from each team's Sc1 line, not NLC.",
  playoffsRound2: () => 'New playoffs start in round 2, with 8 teams.',
  cardLineTitle: (c) => `The line on each team's player card is titled “${c.cardLineTitle}”.`,
  cardStats: (c) => (c.bodychecks === 'off' ? "A skater's player card also shows their penalty minutes and checks this game." : "A skater's player card also shows their checks this game."),
  lineBoxSeconds: (c) =>
    `The line change box before a faceoff stays open ${c.lineBoxSeconds} second${c.lineBoxSeconds === 1 ? '' : 's'} for both teams, where the original game gives the home team 10 and the visitors 6.`,
  nlcDefault: () =>'With line changes On, a team whose user lets the faceoff line change box run out at even strength gets its NLC line, shown as “NLC”.',
  nlcEdit: () => "With line changes On, the game's Edit Lines shows the NLC line too, to the left of PP1 and PP2. Changes to it last for that game.",
  nlcRoster: () => 'Team Roster has a page for the NLC line, before Power Play 1.',
  nlcRosterTitle: (c) => `The NLC line's page in Team Roster is titled “${c.nlcRosterTitle}”.`,
  fourthPeriodOvertime: (c) =>
    `The main menu offers an extra period length, and a regular-season game played at it has ${clockText(c.fourthPeriodOvertime)} of overtime; the other lengths keep theirs, and playoff overtime is as long as a period.`,
  introWait: (c) => `The two intro screens are ${c.introWait < NO_HACKS.introWait ? 'shorter' : 'longer'} than in the original game, where each lasts about 5 seconds (a button skips them).`,
  puckFriction: (c) =>
    `The puck slows ${c.puckFriction < NO_HACKS.puckFriction ? 'faster' : 'more slowly'} on the ice than in the original game (and so do gliding skaters: a player receiving a pass, or sliding after a fall).`,
  netColours: (c) => `The nets are drawn in the ${c.netColours === 'crowd' ? "crowd's" : c.netColours === 'home' ? "home team's" : c.netColours === 'away' ? "visitors'" : "rink's"} colours.`,
  puckColours: (c) => `The puck is drawn in the ${c.puckColours === 'crowd' ? "crowd's" : c.puckColours === 'home' ? "home team's" : c.puckColours === 'away' ? "visitors'" : "rink's"} colours.`,
  greenFan: () => 'The fan in green in the stands has their arm and leg back.',
  noFans: () => 'No fans or animations are drawn in the stands; the crowd is still heard.',
  noTitleShield: () => 'The title screen has no NHL shield.',
  noTitleNhlpa: () => 'The title screen has no NHLPA logo.',
  creditColour: (c) => `The title screen credits' letters are in the title screen's colour ${c.creditColour} (the original game's is 13, black).`,
  creditEdge: (c) =>
    c.creditEdge === 0 ? "The title screen credits' letters have no edge." : `The title screen credits' letters are edged in the title screen's colour ${c.creditEdge} (the original game's is 1, white).`,
  noTitleLettering: () => 'The title screen has no “NHL Hockey 94” lettering, for a title picture with the league’s own.',
  intermissionReport: () => 'Between periods and at the end of the game, the ticker first shows a few facts about the game.',
  clockwiseSprites: () => "The players are drawn with Clockwise's touch-ups: stick tape, eye colour and other small details. NOSE4Web's own, in Clockwise's style, tape the sticks in frames Clockwise left untaped, in the faceoff close-up and in the fight frames, and colour three more eyes.",
  organResume: () => 'After a pause the organ carries on with its song from where it was, instead of staying quiet.',
  goalReplay: () => 'After a goal the instant replay shows the last few seconds once by itself. Any button skips it.',
  speedUp: () => `The game slows down much less often, and plays the same otherwise. ${SPEED_UP_CREDIT}`,
  practiceMode: () => 'Game Setup has a Practice play mode: a shootout that never ends, with the home team shooting every time.',
  romBot: (c) =>
    `In a one-player game a stronger computer opponent ${c.romBotLine ? 'can play' : 'plays'} the other team${c.romBot === 'off' || c.romBotLine ? '' : `, at the ${ROM_BOT_TEXTS[c.romBot]} level`}. Play it with Goalies on Manual Control. ${ROM_BOT_CREDIT}`,
  romBotLine: (c) =>
    `The Difficulty line on Game Setup sets the ROM bot's level: Expert, Hard, Medium, Easy or Original (the game's own computer).${c.romBot === 'off' ? '' : ` It starts on ${c.romBot === 'original' ? 'Original' : ROM_BOT_TEXTS[c.romBot]}.`}`,
  barrPick: () => "Ron Barr names the team that came out hotter before every game, not only when one is much hotter.",
  barrCoin: () => 'Ron Barr names a team before every game by a coin flip, whatever their form.',
  fewerSkaterLines: (c) => `Edit Lines and Team Rosters show only the positions this ROM plays, ${fewerSkaterLinesText(c.fewerSkaterLines)}, so they no longer crash, a player back from the penalty box is no extra skater, and the shootout's shooters are the skaters the ROM plays.`,
  bCheckPenaltiesOff: (c) =>
    c.bCheckPenaltiesOff === 'forum'
      ? "B-checks with penalties off trip players as they do with penalties on, and with penalties on the computer's B-checks trip less often (the forum's version)."
      : 'With penalties off, B-checks trip players as they do with penalties on.',
  goalieDelay: (c) =>
    `You hold B ${more(c.goalieDelay, NO_HACKS.goalieDelay, 'longer', 'for less time')} before you take control of your goalie: about ${(c.goalieDelay / 60).toFixed(2)} seconds, where the original game takes about a quarter of a second.`,
  energyDrain: (c) => `Players tire ${more(c.energyDrain, NO_HACKS.energyDrain, 'faster', 'more slowly')} on the ice (${c.energyDrain}, where the original has ${NO_HACKS.energyDrain}).`,
  noSkatingDrain: () => 'With line changes on, skating costs no energy: players tire only from what else is set to cost it, such as hits and speed bursts, and rest on the bench as usual.',
  burstEnergy: (c) =>
    c.burstEnergy === 0
      ? 'A speed burst costs no energy.'
      : `A speed burst costs ${energyText(c.burstEnergy)} of a player's full energy, where the original costs ${energyText(NO_HACKS.burstEnergy)}.`,
  energyRecovery: (c) =>
    `Players get their energy back ${more(c.energyRecovery, NO_HACKS.energyRecovery, 'faster', 'more slowly')} on the bench (${c.energyRecovery}, where the original has ${NO_HACKS.energyRecovery}).`,
  speedBurst: (c) => `The C-button speed burst gives every player the same push, ${c.speedBurst}, tired or not; the original gives a fresh player 32 and a tired one less.`,
  turnRate: (c) =>
    `Skaters ${more(c.turnRate, NO_HACKS.turnRate, 'stop and turn more sharply', 'take a longer, sliding stop')} when they reverse (${c.turnRate}, where the original has ${NO_HACKS.turnRate}).`,
  realTime: () => 'The clocks count real seconds, so a period lasts as long as it says.',
  weightFix: (c) =>
    c.weightFix === 'simple'
      ? "An early, simpler version of smozoma's weight fix, which swaps the two players' weights round in a check."
      : "smozoma's older weight fix: both players' checking ratings count in every check, and the computer's checkers do better the lighter they are.",
}

// The page's sections (core/hackgroups.ts), so a hack is in the same place on both.
// A sentence on what each Genesis hack does, whatever it is set to: the Hacks page's summary. Where the sheet's
// text depends on the setting, its own words; else the sheet's.
const GENESIS_SUMMARY: Partial<Record<keyof HackChoices, string>> = {
  checkFix: 'Checks are judged fairly: a heavier checker does better, and switching away with C then B just before a hit no longer helps.',
  weightFix: "An earlier fix for the weight bug, smozoma's. The Weight bug and C-then-B fix, under Fixes, replaces it.",
  penaltySeconds: 'How long each penalty minute keeps a player in the box, for leagues that play shorter periods.',
  fightSeconds: 'How long a fight keeps each fighter in the box.',
  fightLimit: 'How many fights, won, lost or drawn, put a player out for the rest of the game.',
  goalieLetThrough: "How many shots in a hundred that reach a goalie's body go through them.",
  fightMisconduct: 'From which fight of a game a player also gets a 10-minute misconduct.',
  lineBoxSeconds: 'How long the line change box before a faceoff stays open.',
  seasonTies: 'What happens to a regular-season game still tied: a tie, overtime until a goal, or a shootout.',
  romBot: 'In a one-player game, a stronger computer opponent plays the other team, at the level you choose.',
  romBotLine: "Game Setup gets a Difficulty line, where players choose the ROM bot's level or the original computer opponent.",
  threeStars: 'How the three stars of the game are picked.',
  bonuses: 'Whether players are hot or cold each game, and whether Edit Lines shows it truthfully.',
  baseWeight: 'The weight in pounds a weight rating of 0 stands for (only what the screens show).',
  goalieHold: 'How long a goalie may hold the puck before the whistle.',
  diveHold: 'How long a goalie who catches the puck in a dive may hold it after getting up, before the whistle.',
  goalieWidth: 'How far a goalie you control may go to either side of the net.',
  goalieOut: 'How far out of their net a goalie you control may come without the puck.',
  goalieLine: 'How far up the ice a goalie you control may carry the puck before the whistle.',
  injuries: 'How often hits injure, and how long an injury lasts.',
  referees: 'How often the referee calls holding, hooking, tripping, charging, roughing and goalie interference.',
  hotColdRange: "How far hot and cold can move a player's ratings.",
  threeOnThree: "Overtime played 3 on 3, as today's NHL does, or 4 on 4, as it did from 1999 to 2015.",
  hitEnergy: 'With line changes on, a knocked-down skater loses some energy, so they tire sooner.',
  injuryBonus: 'Each knockdown a skater takes makes the next injury a little likelier.',
  injuryCap: 'The most the knockdowns above can add to the injury risk.',
  holdEnergy: 'With line changes on, a skater held or hooked loses some energy.',
  fourthPeriodOvertime: "Adds a period length to the main menu whose regular-season games get their own overtime, such as 99 minutes.",
  introWait: 'How long the intro screens wait before moving on.',
  puckFriction: 'How quickly a sliding puck, and a gliding skater, slows down.',
  netColours: 'The colour of the nets.',
  puckColours: 'The colour of the puck.',
  fewerSkaterLines: 'Fits Edit Lines to a ROM that plays fewer than five skaters (such as 2 on 2).',
  bCheckPenaltiesOff: 'Whether a B-check trips with penalties off as it does with them on.',
  goalieDelay: 'How long you hold B before you take control of your goalie.',
  energyDrain: 'With line changes on, how fast skaters tire on the ice.',
  burstEnergy: 'With line changes on, how much energy a C-button speed burst costs.',
  energyRecovery: 'With line changes on, how fast skaters get their energy back on the bench.',
  speedBurst: 'How much speed a C-button burst gives.',
  turnRate: 'How sharply skaters stop and turn.',
}
export const genesisHackSummary = (key: keyof HackChoices): string => GENESIS_SUMMARY[key] ?? GENESIS[key](NO_HACKS)

const GENESIS_SECTIONS: [string, (keyof HackChoices)[]][] = GENESIS_HACK_GROUPS.map((group) => [group.title, group.hacks])

export function genesisHackSheet(state: HackState, name: string): HackSheet {
  const unread: string[] = []
  const sections = GENESIS_SECTIONS.map(([heading, keys]) => ({
    heading,
    items: keys.flatMap((key) => {
      if (state.unknown.includes(HACK_PARTS[key])) {
        if (!unread.includes(HACK_TITLES[key])) unread.push(HACK_TITLES[key])
        return []
      }
      return state.choices[key] === NO_HACKS[key] ? [] : [{ title: HACK_TITLES[key], text: GENESIS[key](state.choices) }]
    }),
  })).filter((section) => section.items.length > 0)
  return { name, game: "NHL '94 for the Genesis", sections, unread }
}

const SNES: Record<SnesHack, string> = {
  hotColdFix: "Hot and cold work as intended, each rating playing as set give or take a point, where the original game puts about half of every player's ratings at the maximum.",
  ppPkFix: 'The power play and penalty kill ratings work as intended, where the original game reads the two the wrong way round.',
  comebackFix: 'A team tied or behind in the third period gets its comeback boost in the second half of the period, as intended, not the first.',
  penaltyShotFixes: 'A penalty shot whistled dead because the net came off or the puck stopped is not taken all over again.',
  extraAttackerFix: "In Edit Lines, picking a line's extra attacker for one of its positions swaps the two, instead of dropping a player from the line.",
  yButtonFix: 'A skater who is down or tied up can no longer hook or hold with Y.',
  faceoffFix:
    "Every faceoff is on one of the nine dots, as in today's NHL: at centre after a goal, in the offending team's end after a penalty, and otherwise at a dot near where play stopped.",
  awarenessFix: 'Computer forwards on offence react by their Offensive Awareness, like other skaters, not their Defensive.',
  secondAssist: 'When two players pass back and forth before a goal, the second assist is now credited.',
  stickShots: "A hard shot the goalie's stick or glove knocks away now counts as a shot on goal, as one the goalie catches already does.",
  bodychecks: "Each player's bodychecks given and taken are counted, for nhl94online.com to read from save states.",
  clutchTime: "In the last 2:00 of a close third period (the score within a goal), everyone on the ice plays half a rating point better.",
  choppyIce: "The puck slows a little more as each period wears on, up to a quarter more by its end, and the ice is fresh again after each intermission.",
  nhlShootout: "Shootouts are three rounds, then sudden death, as in today's NHL, and end as soon as one team cannot catch up.",
  giveaways: "Each player's giveaways and takeaways are counted, for the stats pages below and for websites that read save states. A pass at the net counts as a shot, not a giveaway, if the other team picks it up after it reaches the goalie or the goal line.",
  giveawaysShown: "Game Stats shows each team's giveaways and takeaways as Give/Take.",
  giveawayPages: "Player Stats has Giveaways and Takeaways pages (press right past Penalties), sorted by each player's giveaways or takeaways, and the Goalies page shows each goalie's giveaways.",
  blockedShots: "Each skater's blocked shots (the other team's shots their body stops) are counted, for the stats pages below.",
  blockedShotsShown: "Game Stats shows each team's blocked shots as Blocked Shots.",
  boxScoreQr: "After the game, QR Code in the menu, or X on Player Stats, shows the box score as a QR code to read on NOSE4Web's Box scores page.",
  boxScoreQrAfter: 'The box-score QR code also comes up by itself after the three stars, before the end-of-game menu.',
  blockedShotPages: "Player Stats has a Blocks page (after Giveaways and Takeaways, before Time On Ice), sorted by each skater's blocked shots.",
  shotMap: 'Shot Map, in the pause menu, between periods and after the game, shows where every shot was taken: goals, saves, missed and blocked shots, for the whole game or one period.',
  timeOnIceShown: 'Player Stats has a Time On Ice page (press right past Penalties), sorted by each player\'s time on ice.',
  postsFix: "A shot off the post counts in Game Stats' Posts for the shooter's team (McMarkis's 2 MB and SA-1 builds usually count it for the wrong team).",
  timeOnIce: "Each player's time on ice is counted, as on the Genesis, for the Time On Ice page and for websites that read save states.",
  bodychecksShown: "Player Stats shows each player's bodychecks as Cf, in place of penalty minutes, and sorts that column by them.",
  defenceControl: 'Defence control is on for both teams from the start of every game.',
  oneMinutePenalties: 'Minor penalties last one minute instead of two.',
  thirtySecondPeriods: 'The main menu also offers 30-second periods.',
  noInterference: 'Interference is never called.',
  noFlips: "No flip passes: Y with the puck does nothing, and the computer never flips the puck out of its end.",
  referees: 'How often the referee calls holding, hooking, tripping, charging, roughing and goalie interference.',
  evenUpCalls: 'After two or more penalties in a row against one team, the referee calls that team less and the other team more, until the other team is called.',
  shootoutInjuries: 'In the shootout of a tied regular-season game, a skater injured for the game takes no attempt: the next on the list shoots.',
  lockedChangeFix: 'Pressing B while your skater is checking or bursting now switches to another skater, where the press was often lost.',
  openNetFix: "A computer player's shot at an open net, with the goalie out of position, is aimed at the middle of the net, not just under the crossbar.",
  releaseFix: "A player leaving the penalty box when their team already has six on the ice, or the ROM's number of skaters, goes to the bench. In the original game they could take the place of a net or be an extra skater.",
  lockedDefenceFix: 'L and R take a defenceman even while your skater is checking, bursting, down or otherwise busy; in the original game the press is lost.',
  shotFix: 'A shooter who gets the puck back during their wind-up, after it was knocked loose, now still shoots.',
  oneTimerFix: 'A one-timer whose pass comes late no longer leaves the player swinging with the puck and never shooting: they take the pass and can shoot it.',
  creaseIcing: 'A puck that crosses the goal line within the width of the crease is not icing, as on the Genesis.',
  hybridIcing: "Hybrid icing, as in today's NHL: icing is decided as the puck crosses the goal line, by which team has a skater nearer the end-zone faceoff dots.",
  noPenaltyShots: 'A foul on a breakaway is judged like any other foul: there are no penalty shots.',
  noGoalPosts: 'A puck between the posts is always a goal: it never rings off the post or the crossbar.',
  skipEaIntro: 'The game starts without the EA logo.',
  barrPick: 'Ron Barr names the team that came out hotter before every game, not only when one is much hotter.',
  barrCoin: 'Ron Barr names a team before every game by a coin flip, whatever their form.',
  skipPucksIntro: 'The game starts without the flying pucks, and so without the title screen.',
  organResume: 'After a pause the organ carries on with its song from where it was, instead of staying quiet.',
  goalReplay: 'After a goal the instant replay shows the last few seconds once by itself. Any button skips it.',
  practiceMode: 'Game Setup has a Practice play mode: a shootout that never ends, with the home team shooting every time.',
  shootoutLinesFix: 'Leaving a shootout early no longer turns Line Changes off for the next game.',
  intermissionReport: 'Between periods and at the end of the game, the ticker first shows a few facts about the game.',
  realTime: 'The game clock counts real seconds, so a period lasts as long as it says.',
  noIcing: 'Icing is never called.',
  forwardsAndDefence: 'In Edit Lines, any skater can be put at any position: forwards on defence and defencemen up front.',
  showMaxBoost: 'Edit Lines and the team roster show a rating that the hot and cold bug raises to the maximum as 100, the way it plays.',
  manualPullGoalie: 'During play, pressing L+R pulls your goalie for an extra attacker, or puts them back, with a beep.',
  regainAssist: 'A player who wins the puck back themselves and passes to the scorer gets their assist.',
  hitEnergy: 'With line changes on, a skater knocked down by a check or a poke check loses some of their energy, so they slow and tire sooner; the original game takes none.',
  holdEnergy: 'With line changes on, a skater caught by a hold or hook loses some of their energy; the original game takes none.',
  noSkatingDrain: 'With line changes on, skating costs no energy: players tire only from hits (if set) and speed bursts, and rest on the bench as usual.',
  freeBurst: 'A speed burst costs no energy.',
  seasonOvertime: 'A regular-season game tied after overtime plays more overtime until a goal, as the playoffs do, so it never ends in a tie.',
  fighting: "Players can fight, as in NHLPA '93 (McMarkis's port): enough hard checks between two players with high fighting ratings can start one, and both get majors that offset, so neither team gets a power play.",
  injuries: 'How often hits injure, and how long an injury lasts, differ from the original game.',
  seasonShootout: 'A regular-season game still tied is settled by a shootout, the winners getting one goal more, so it never ends in a tie.',
  threeOnThree: "Overtime is played 3 on 3, as today's NHL does, or 4 on 4, as it did from 1999 to 2015.",
  fightTime: 'A fight keeps each fighter in the box for a set time, whatever its minutes; the statistics still show its usual penalty minutes.',
  fightMomentum: 'The team whose player wins a fight gets +1 Agility and +1 Speed (of 0-15) for its skaters for 90 seconds of play.',
  fightsFour: 'Both teams play a skater short while their fighters are in the box, however long that is.',
  fightOnce: 'A player who has fought cannot fight again that game. A hard hit with that player stays a hit.',
  lateCheckFights: 'A player who checks the same opponent twice after the whistle, in one stoppage, starts a fight with them.',
  instigator: "Which fights give an extra minor to the team of the player who started it.",
  fightInjuries: 'How often the loser of a fight is hurt and out for the game.',
  bCheckPenaltiesOff: 'A B-check trips with penalties off as it does with them on.',
  penaltyTime: 'Each penalty minute keeps a player in the box for a set number of seconds, for leagues that play shorter periods; the statistics still show the usual minutes.',
  goaliePoke: "A goalie's poke check (X) straight up or down the ice now reaches the puck on the ice and knocks it loose, as one to the side already does.",
  energySpeed: 'With line changes on, a tired skater slows all the way to the slowest speed there is as their energy runs out, as on the Genesis, where the original SNES game keeps more than half their speed.',
  injuryBonus: 'Each knockdown a skater takes (up to five, the hit itself included) makes an injury a little more likely, and half wears off at each intermission; only the few hits that can injure in the original game are affected.',
  fourthPeriodOvertime: 'Adds a period length to the main menu whose regular-season games get 99 minutes of overtime; the other lengths keep theirs, and playoff overtime is as long as a period.',
  threeStars: 'The three stars are chosen by a fuller formula: goals, assists, shots and checks for skaters, and shots faced, goals against and shutouts for goalies.',
  goalieHold: 'How long a goalie may hold the puck before the whistle.',
  diveHold: 'How long a goalie who catches the puck in a dive may hold it after getting up, before the whistle.',
  goalieWidth: 'How far a goalie you control may go to either side of the net.',
  goalieOut: 'How far out of their net a goalie you control may come without the puck.',
  goalieLine: 'How far up the ice a goalie you control may carry the puck before the whistle.',
  speedBurst: 'How much push a speed burst (A without the puck) gives.',
  turnRate: 'How sharply skaters stop and turn.',
  puckFriction: 'How quickly a sliding puck, and a skater gliding to take a pass, slows down.',
  puckFrictionFix: 'On the SA-1 builds, a sliding puck slows as in the original game, not twice as fast. Only this part of the SA-1 timing fixes.',
  sa1GoalieFix: "On the SA-1 builds, the computer's goalie goes after pucks moving to the right, instead of often standing still and making no save.",
  penaltyFreezeFix: 'A goal scored at the same moment as a fight starts, or with penalties waiting on both teams, no longer freezes the game.',
  penShotLineFix: 'With line changes on, both teams can change lines at the faceoff after a penalty shot.',
  starsFullTeamFix: 'When the home team has 26 players, the visitors can be stars of the game too.',
  timeoutBothTeams: "A timeout gives both teams' players full energy, as on the Genesis, not only the team that calls it.",
  sixtyFpsFixes:
    "On the SA-1 builds, the game's timing is as in the original: the puck's slowing, animations, the computer's checks, steals and breakaways, the loose puck whistle, the carried puck and the skating energy no longer run twice as fast, and there are fewer falls and checks.",
  lineBoxSeconds: 'How long the line change box before a faceoff stays open.',
  nlcDefault: 'With line changes On, a team whose user lets the faceoff line change box run out at even strength gets its NLC line, shown as "NLC".',
  offPlaysSc1: 'With line changes Off, the teams play their Sc1 line all game instead of NLC.',
  shootoutSc1: "The shootout's starting list of shooters comes from each team's Sc1 line, not NLC.",
  playoffsRound2: 'New playoffs start in round 2, with 8 teams.',
  shotsOnAim: 'Every shot goes exactly where it is aimed, from any distance, so Shot Accuracy no longer matters.',
  noBobbles: 'Skaters catch every pass or loose puck that reaches their stick, whatever their Stick Handling. Shots and goalies are not affected.',
  goalieLetThrough: "Some shots that reach a goalie's body go through them. Shots their stick stops are not affected.",
  goalieLetThroughRatings: "The let-through chance depends on the goalie's glove and stick ratings.",
  romBot: 'In a one-player game, a stronger computer opponent plays the other team, at the level you choose.',
}

// The goalie settings on the sheet, with their amounts.
const SNES_GOALIE_SHEET: Partial<Record<SnesHack, (amounts: Record<SnesAmount, number>) => string>> = {
  goalieHold: (a) =>
    a.goalieHold === 0
      ? `A goalie you control is never whistled for holding the puck${a.diveHold > SNES_DIVE_HOLD ? '' : ' (a catch in a dive still is)'}; the computer's goalie is as before.`
      : `A goalie may hold the puck ${holdSeconds(a.goalieHold)} seconds before the whistle, ${more(a.goalieHold, SNES_GOALIE_HOLD, 'longer', 'shorter')} than the original game's ${holdSeconds(SNES_GOALIE_HOLD)}.`,
  diveHold: (a) =>
    `A goalie who catches the puck in a dive may hold it ${holdSeconds(a.diveHold)} seconds after getting up before the whistle, ${more(a.diveHold, SNES_DIVE_HOLD, 'longer', 'shorter')} than the original game's ${holdSeconds(SNES_DIVE_HOLD)}.${a.goalieHold === 0 && a.diveHold > SNES_DIVE_HOLD ? ' A goalie you control is not whistled for it while there is no hold whistle.' : ''}`,
  goalieWidth: (a) =>
    `A goalie you control may go ${more(a.goalieWidth, SNES_GOALIE_WIDTH, 'wider', 'less far')} to either side of the net than in the original game before being skated back (${a.goalieWidth}, where the original has ${SNES_GOALIE_WIDTH}).`,
  goalieOut: (a) =>
    `A goalie you control may ${more(a.goalieOut, SNES_GOALIE_OUT, 'not come as far out of their net', 'come farther out of their net')} without the puck before being skated back (to ${a.goalieOut} from centre ice, where the original has ${SNES_GOALIE_OUT}).`,
  goalieLine: (a) =>
    `A goalie you control may carry the puck ${more(a.goalieLine, SNES_GOALIE_LINE, 'less far', 'farther')} up the ice before the whistle (to ${a.goalieLine} from centre ice, where the original has ${SNES_GOALIE_LINE}).`,
  goalieLetThrough: (a) => `${a.goalieLetThrough}% of shots that reach a goalie's body go through them (on average, with the goalie's ratings below). Shots their stick stops are not affected.`,
}

// A sentence on what each SNES hack does: the Hacks page's summary.
export const snesHackSummary = (hack: SnesHack): string => SNES[hack]

const SNES_SECTIONS: [string, SnesHack[]][] = SNES_HACK_GROUPS.map((group) => [group.title, group.hacks])

export function snesHackSheet(rom: Uint8Array, name: string): HackSheet {
  const { choices, unknown, amounts } = detectSnesHacks(rom)
  const inPlace = snesCodeInPlace(rom)
  const unread: string[] = []
  // The energy hacks say how much: units and a share of full energy.
  const textOf = (hack: SnesHack) =>
    (hack === 'hitEnergy' || hack === 'holdEnergy') && amounts
      ? SNES[hack].replace('some of their energy', `${energyText(amounts[hack])} of full energy`)
      : hack === 'seasonShootout' && amounts
        ? `A regular-season game tied ${amounts.seasonShootout === 2 ? 'after period 3 goes straight to a shootout, with no overtime' : 'after overtime is settled by a shootout'}; the winners get one goal more, so it never ends in a tie.`
      : hack === 'threeOnThree' && amounts
        ? `${amounts.threeOnThree > 2 ? "Overtime is 4 on 4, each team's goalie and its line's LW, C, LD and RD; a penalty makes it 4 on 3" : "Overtime is 3 on 3, each team's goalie and its line's LW, C and RD; a power play adds a skater (4 on 3, 5 on 3)"}. ${amounts.threeOnThree % 2 ? 'Playoff overtime is 5 on 5.' : 'Playoff overtime too.'}`
      : hack === 'injuries' && amounts
        ? [
            '',
            'Hits never injure: a player knocked down gets up as from any other check.',
            'A hit that would injure is still called, but nobody is hurt: the player lies down and then plays on.',
            'Every injury keeps the player out for the rest of the period.',
            'Every injury keeps the player out for the rest of the game.',
            'A hit that would injure has the player stay down about 5 seconds and then get up and play on: no injury, and no penalty.',
          ][amounts.injuries] || SNES[hack]
      : hack === 'referees' && amounts
        ? amounts.referees < 2
          ? amounts.referees === 0
            ? 'The referee is more lenient: holding, hooking, tripping, charging, roughing and goalie interference are called about half as often.'
            : 'The referee is more lenient: holding, hooking, tripping, charging and roughing are called about three quarters as often; goalie interference as before.'
          : `The referee is stricter: holding, hooking, tripping, charging, roughing and goalie interference are called ${amounts.referees === 4 ? 'about twice' : 'about one and a half times'} as often.`
      : hack === 'instigator' && amounts?.instigator
        ? [
            '',
            'Every fight gives an extra minor to the team of the player who started it, as long as a teammate on the ice can serve it.',
            'No fight gives an instigator minor; the fighting majors are as before.',
            'Some fights after the whistle give an instigator minor; fights in play never do.',
            'Every fight after the whistle gives an instigator minor; fights in play never do.',
            'Every fight after the whistle gives an instigator minor, and some fights in play do.',
          ][amounts.instigator] || SNES[hack]
      : hack === 'fightInjuries' && amounts?.fightInjuries
        ? amounts.fightInjuries === 3
          ? 'Nobody is hurt in a fight.'
          : `The loser of a fight is hurt ${amounts.fightInjuries === 1 ? 'half' : 'a quarter'} as often as in the fighting patch.`
      : hack === 'fighting' && amounts
        ? `${SNES.fighting} Each player's fighting rating gets a bonus of ${amounts.fighting}${amounts.fighting === 2 ? " (the patch's default)" : ''}.`
        : hack === 'fightTime' && amounts
        ? `A fight keeps each fighter in the box ${clockTime(amounts.fightTime)}, whatever its minutes; the statistics still show its usual penalty minutes.`
        : hack === 'threeStars' && amounts
        ? `${SNES.threeStars.slice(0, -1)}, made for line changes ${amounts.threeStars === 2 ? 'on' : 'off'}.`
        : hack === 'speedBurst' && amounts
        ? `The speed burst (A without the puck) gives every player the same push, ${amounts.speedBurst}, tired or not; the original gives a fresh player 35 and a tired one less.`
        : hack === 'turnRate' && amounts
        ? `Skaters ${more(amounts.turnRate, SNES_AMOUNT_OFF.turnRate, 'stop and turn more sharply', 'take a longer, sliding stop')} when they reverse (${amounts.turnRate}, where the original has ${SNES_AMOUNT_OFF.turnRate}).`
        : hack === 'puckFriction' && amounts
        ? `The puck slows ${amounts.puckFriction < SNES_AMOUNT_OFF.puckFriction ? 'faster' : 'more slowly'} on the ice than in the original game (and so does a skater gliding to take a pass).`
        : hack === 'lineBoxSeconds' && amounts
        ? `The line change box before a faceoff stays open ${amounts.lineBoxSeconds} second${amounts.lineBoxSeconds === 1 ? '' : 's'} for both teams, where the original game gives the home team 5 and the visitors 6.`
        : hack === 'penaltyTime' && amounts
        ? `Penalties last ${amounts.penaltyTime < 60 ? 'less' : 'longer'} than they say: each penalty minute is ${amounts.penaltyTime} seconds in the box, so ${penaltyLengths(amounts.penaltyTime)}. The statistics still show the usual penalty minutes.`
        : hack === 'romBot' && amounts
        ? `In a one-player game a stronger computer opponent plays the other team, at the ${SNES_ROM_BOT_TEXTS[amounts.romBot]} level. ${SNES_ROM_BOT_CREDIT}`
        : SNES_GOALIE_SHEET[hack] && amounts
        ? SNES_GOALIE_SHEET[hack](amounts)
        : SNES[hack]
  const sections = SNES_SECTIONS.map(([heading, hacks]) => ({
    heading,
    items: hacks.flatMap((hack) => {
      if (unknown.includes(hack)) {
        // Hacks offered only where the code is in place are not missed where it has moved.
        if (inPlace || !snesHackInPlaceOnly(hack)) unread.push(SNES_HACK_TITLES[hack])
        return []
      }
      return choices[hack] && snesHackShown(hack, choices) ? [{ title: SNES_HACK_TITLES[hack], text: textOf(hack) }] : []
    }),
  }))
  // The line names, with the lines' hacks, where they are not the original game's.
  const lineNames = readSnesLineNames(rom)
  const names = lineNames && snesLineNamesOf(lineNames)
  if (names && names.join('|') !== SNES_LINE_NAMES) {
    const lines = sections.find((section) => section.heading === SNES_HACK_GROUPS.find((group) => group.id === 'lines')?.title)
    lines?.items.push({
      title: 'Line names',
      text: `The game names the lines ${names.slice(0, 7).join(', ')}${choices.nlcDefault ? ` and ${names[7]} (the NLC line)` : ''} in the line change box and the faceoff window.`,
    })
  }
  return { name, game: "NHL '94 for the SNES", sections: sections.filter((section) => section.items.length > 0), unread }
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// The sheet as a page of its own, to open, print or pass round.
export function hackSheetHtml(sheet: HackSheet, made: Date = new Date()): string {
  const body =
    sheet.sections.length === 0
      ? '<p>None: this ROM plays as the original game.</p>'
      : sheet.sections
          .map(
            (section) =>
              `<h2>${escape(section.heading)}</h2>\n<dl>\n${section.items.map((item) => `<dt>${escape(item.title)}</dt><dd>${escape(item.text)}</dd>`).join('\n')}\n</dl>`,
          )
          .join('\n')
  const unread =
    sheet.unread.length > 0
      ? `<p class="note">Also changed, in ways NOSE4Web cannot read, so not described here: ${escape(sheet.unread.join(', '))}.</p>`
      : ''
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hacks in ${escape(sheet.name)}</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; color: #1c1c1c; background: #fff; max-width: 44rem; margin: 2rem auto; padding: 0 1rem; }
  h1 { font-size: 1.6rem; margin-bottom: 0.2rem; }
  h2 { font-size: 1.15rem; margin-top: 1.6rem; border-bottom: 1px solid #ccc; padding-bottom: 0.2rem; }
  dt { font-weight: 600; margin-top: 0.7rem; }
  dd { margin: 0.1rem 0 0 0; }
  .note, footer { color: #555; font-size: 0.9rem; }
  footer { margin-top: 2rem; border-top: 1px solid #ccc; padding-top: 0.5rem; }
  @media print { body { margin: 0; max-width: none; } h2 { break-after: avoid; } dt { break-after: avoid; } }
</style>
</head>
<body>
<h1>Hacks in ${escape(sheet.name)}</h1>
<p>${escape(sheet.game)}. How this ROM differs from the original game; everything not listed plays as the original does.</p>
${body}
${unread}
<footer>Made with NOSE4Web, https://nhl94dotcom.github.io/NOSE4Web/, on ${made.toISOString().slice(0, 10)}.</footer>
</body>
</html>
`
}

// Discord takes at most 2,000 characters a message; this leaves room for the part count.
const DISCORD_MOST = 1900

// The sheet as Discord messages, ready to paste one after another: each under
// Discord's limit, split only between lines, a section's heading repeated
// where it goes on into the next message.
export function hackSheetDiscord(sheet: HackSheet): string[] {
  const head = [`**Hacks in ${sheet.name}** (${sheet.game})`, 'Everything not listed plays as the original game does.']
  if (sheet.sections.length === 0) return [`**Hacks in ${sheet.name}** (${sheet.game})\nNone: it plays as the original game.`]
  const messages: string[][] = [head.slice()]
  const size = (lines: string[]) => lines.join('\n').length
  for (const section of sheet.sections) {
    const heading = `\n__${section.heading}__`
    let first = true
    for (const item of section.items) {
      const line = `- **${item.title}**: ${item.text}`
      const current = messages[messages.length - 1]
      const adding = first ? [heading, line] : [line]
      if (size([...current, ...adding]) > DISCORD_MOST) messages.push([`__${section.heading}__${first ? '' : ' (continued)'}`, line])
      else current.push(...adding)
      first = false
    }
  }
  if (sheet.unread.length > 0) {
    const line = `\nAlso changed, in ways NOSE4Web cannot read: ${sheet.unread.join(', ')}.`
    const current = messages[messages.length - 1]
    if (size([...current, line]) > DISCORD_MOST) messages.push([line.trim()])
    else current.push(line)
  }
  const texts = messages.map((lines) => lines.join('\n'))
  return texts.length === 1 ? texts : texts.map((text, i) => `${text}\n(${i + 1}/${texts.length})`)
}

// ------------------------------------------------------------- pictures

// What a league's owners see differently in the ROM's pictures: score box
// logos where the game would print letters. (Player photos are not counted:
// the original game has them too, and the editor cannot tell the game's own
// from new ones.)
export function pictureItems(project: RomProject): { title: string; text: string }[] {
  const items: { title: string; text: string }[] = []
  const teams = project.teams.length
  if (snesScoreLogosSupported(project)) {
    const count = project.teams.filter((_, team) => snesScoreLogo(project, team) !== null).length
    if (count > 0) {
      items.push({
        title: 'Score box logos',
        text:
          `${count === teams ? 'Each team shows' : `${count} of the ${teams} teams show`} a small logo in the score box, and in the clock box on a power play, where the original game prints its three letters` +
          (count === teams ? '.' : '; the rest show their letters.'),
      })
    }
  }
  if (hasGenesisScoreLogos(project)) {
    const count = project.teams.filter((_, team) => genesisScoreLogo(project, team) !== null).length
    if (count > 0) {
      items.push({
        title: 'Score box logos',
        text:
          `${count === teams ? 'Each team shows' : `${count} of the ${teams} teams show`} a small logo in the score box, where the original game prints its three letters` +
          (count === teams ? '.' : '; the rest show their letters.'),
      })
    }
  }
  // Head bleeding is not here: it is a hack choice, listed with the hacks (the review of 2026-12-22: it was in both).
  return items
}

// A sheet with its Pictures section, where the ROM has anything to say there.
export function withPictures(sheet: HackSheet, project: RomProject): HackSheet {
  const items = pictureItems(project)
  return items.length === 0 ? sheet : { ...sheet, sections: [...sheet.sections, { heading: 'Pictures', items }] }
}
