// Changes to the game's own code: bug fixes, extra statistics, finer ratings.
//
// All but the last group are the work of Michael Capewell (smozoma), ported
// from their hack program smozROM with their permission. The places changed, the
// code put there and the table of weights by year are theirs.
//
//   smozROM  Copyright 2010 Michael Capewell (smozoma)
//   https://github.com/nhl94dotcom/smozROM
//   Released under the GNU General Public License, version 3 or later.
//
// The last group, how the game plays, comes from findings posted on the
// NHL94 forums by wboy, Tony H, clockwise, smozoma, Brodeur30, kingraph and
// AverageRangersFan: see "play" below. The Aggression and comeback bonus
// fixes are the editor's own, to bugs found by the NHL94 Match Viewer project
// in the disassembly at github.com/abdulahmad/NHL94Genesis: see "more fixes".
// So are the rocket pass fix, to a bug the Match Viewer project measured, the
// faceoff spot fix, to rules it set out from the NHL rulebook, and the
// runaway speed fix, to a bug it found.
//
// Each hack is looked for by the exact bytes it leaves, and a ROM whose code
// at a hack's places is neither the original game's nor the hack's is left
// alone there: the editor does not guess at code it does not know.

import { fightTimeText, penaltyTimeText } from './penaltytime'
import { convertWeight } from './attributes'
import { readAscii, readU16, readU32, writeAscii, writeU16, writeU32 } from './bytes'
import {
  CLOCK_BTST_AT,
  CLOCK_TEST_OUT,
  FIGHT_BANNER_AT,
  FIGHT_END_AT,
  FIGHT_BITS_AT,
  FIGHT_INJURY_AT,
  FIGHT_INSTIGATOR_AT,
  FIGHT_INSTIGATOR_CALL_AT,
  FIGHT_ONCE_MARK_AT,
  FIGHT_ONCE_TEST_AT,
  FIGHT_START_AT,
  FIGHT_TEXTS,
  FIGHT_WINNER_AT,
  FIGHT_KNOCKBACK_AT,
  FIGHT_INPUT_AT,
  FIGHT_CPU_TEST_AT,
  FIGHT_CPU_PUNCH_AT,
  FIGHT_HIT_HIGH_AT,
  FIGHT_HIT_LOW_AT,
  FIGHT_INPUT_PUNCH_AT,
  FIGHT_HELD_TEST_AT,
  FIGHT_GRAB_AT,
  fightCodeIn,
  fightRam,
  fightState,
  fightToolBuild,
  fightToolChoice,
  withFight,
  withFightChoice,
  withoutFight,
  type FightChoice,
} from './fight'
import { bloodAdded, bloodChoice, bloodInNow, bloodTakenOut } from './genesisblood'
import { clockwiseKept, clockwiseState, hasNoseTape, putClockwise, putFightTape, takeOutClockwise, takeOutFightTape } from './clockwise'
import { GENESIS_HACK_GROUPS } from './hackgroups'
import { fixHurtTimes, hurtTimesKnown, hurtTimesRunAlone, PAIR, pairingOff, setPairingOff } from './fightpairing'
import { findGame, NHL94, NHL94_34_TEAMS, SMOZROM_CODE, type GameConfig } from './games'
import type { RomProject } from './rom'
import { discordPost } from './discord'
import { genesisOptionLimits } from './menuteams'
import { claimSpace, fullRomReason, LARGEST_ROM } from './space'
import { BOX_CAPACITY, BOXQR68K_SHOW, genesisMenuList, genesisQrApply, genesisQrEarlier, genesisQrRemove, genesisQrTarget, NHL94_QR } from './boxqr'
import { genesisBoxSpec, type BoxExtras } from './boxscore'
import {
  NHL94_SHOTMAP,
  SHOTMAP68K,
  SHOTMAP68K_V1,
  SHOTMAP68K_V2,
  SHOTMAP_COUNT,
  SHOTMAP_MENU,
  SHOTMAP_SECOND,
  SHOTMAP_SHOT,
  SHOTMAP_START,
  SHOTMAP_TOUCH,
  shotMapBlob,
  shotMapSize,
} from './shotmap'
import { INTERMISSION_REPORT_CODE, INTERMISSION_REPORT_CODE_V1, INTERMISSION_REPORT_CODE_V2 } from './intreportcode'
import { GOAL_REPLAY_CODE, GOAL_REPLAY_CODE_FIRST, GOAL_REPLAY_MARK, GOAL_REPLAY_PLAY } from './goalreplay68k'
import { LETTHROUGH_CHANCE_AT, LETTHROUGH_CODE } from './letthrough68k'
import { putRomBotLine, ROM_BOT_LEVEL_AT, ROM_BOT_LEVELS, ROM_BOT_TEXTS, romBotGoals, romBotLineIn, romBotSize, takeOutRomBotLine, romBotVersions, type RomBot, type RomBotVersion } from './rombot'
import { putSpeedUp, SPEED_UP_SIZE, speedUpAt, takeOutSpeedUp } from './speedup'
import { PLAYOFF_PAGE_CODES, playoffTotalsCode, PO_OVER, PO_SCREEN } from './playofftotals'
import { PRACTICE_CODE,PRACTICE_CODE_FIRST, PRACTICE_CODE_SECOND, PRACTICE_COUNT, PRACTICE_END, PRACTICE_MODE, PRACTICE_ORIG_LIST, PRACTICE_PAUSE, PRACTICE_PRINT, PRACTICE_START } from './practice68k'
import { goalieCount, type Player, type Team } from './team'
import type { FreeAgent } from './trade'

// 'simple' is an earlier fix some ROMs carry, which swaps the two players'
// weights and leaves checking ratings out of it. It is recognised and can be
// kept or replaced, but is not something to choose afresh.
export type WeightFix = 'off' | 'simple' | 'on'
// 'earlier' is either of two earlier versions of the hack that league ROMs
// carry. Like 'simple' it can be kept, replaced or removed, but not chosen
// for a ROM that does not have it; keeping it leaves its code untouched.
export type Bodychecks = 'off' | 'earlier' | 'on'
// What becomes of the bonuses that make a player hot or cold for a game.
export type Bonuses = 'original' | 'disabled' | 'hidden' | 'playersMatchLines' | 'linesMatchPlayers'
export type ThreeStars = 'original' | 'linesOff' | 'linesOn'
// How a check is judged. The original game starts from 240 when a person
// controls the checker at contact and from 120 when the computer does, and
// works the knockdown out in one byte, which overflows from 240 when the
// target is two or more weight steps heavier: the weight bug. 'all120' judges
// every check from 120, which never overflows, so it fixes both the weight
// bug and the C-then-B check (found by the NHL94 Match Viewer project).
// 'all240' is the editor's earlier C-then-B fix, which judges every check
// from 240 and so gives every checker the weight bug; it is recognised and
// can be kept, but is not offered afresh.
export type CheckFix = 'off' | 'all120' | 'all240'

export interface HackChoices {
  weightFix: WeightFix
  bodychecks: Bodychecks
  secondAssist: boolean
  oneTimerAssist: boolean
  regainAssist: boolean
  plusMinus: boolean
  // Ratings from 0 to 15 in place of 0 to 6, with the overall rating formulas made for them.
  wideRatings: boolean
  bonuses: Bonuses
  threeStars: ThreeStars
  // The weight in pounds that a player's lowest weight value stands for.
  baseWeight: number

  // How the game plays. The numbers are the game's own, as its code holds them.
  // Makes a player's Aggression in play rise with their rating, where the
  // original game wraps it round.
  aggressionFix: boolean
  // Reads a team's power play and penalty kill ratings from the halves of
  // their byte that the original data was written for.
  ppPkFix: boolean
  // Gives the comeback bonus in the second half of the third period, where
  // the original game gives it in the first.
  comebackFix: boolean
  // Times a pass to a teammate in 64ths of a second, where the original game
  // rounds down to eighths and so sometimes sends it twice as fast.
  passFix: boolean
  // Aims a one-timer at an open net (the goalie out of the puck's line) at the
  // middle, mid-height, where the original aims it high and it often sails over.
  openNetFix: boolean
  // Lets a checker hit the same player again once they have got up, where the
  // original ignores the pair until some other pair's check lands.
  repeatCheckFix: boolean
  // chaos's fighting patch (fight.ts): not in the ROM, or in it with the main
  // menu's Fighting line starting at Off, On or On - Arcade Mode.
  fighting: FightChoice
  // Holds every faceoff on one of the nine dots, as the NHL rules place them.
  faceoffFix: boolean
  // Faceoffs on the dots the rink is painted with (the code is 2 to 7 pixels off).
  paintedDots: boolean
  // Long player names fit the penalty line and the goal box.
  longNames: boolean
  // Stops a skater keeping the gliding a pass receiver or a fall gets.
  runawayFix: boolean
  // Gives each foul on a breakaway its own penalty shot, where the original reads the next one.
  penaltyShotTableFix: boolean
  // Ends a penalty shot cleanly after an outside whistle, and lets the puck hit things in one.
  penaltyShotFixes: boolean
  // The computer pulls its goalie late when one or two goals behind, not only when exactly two.
  goaliePullFix: boolean
  // Lets a goalie's body play a loose puck 8 to 14 units from their blade, where nothing touches it in the original.
  blindRingFix: boolean
  // A shot with the shooter's own goalie off the ice takes the normal accuracy roll, not always exact.
  snipingFix: boolean
  // Computer wingers and centres on offence time their decisions by Offensive Awareness, not Defensive.
  awarenessFix: boolean
  // A computer centre on defence covers between the puck and their own net at both ends, not mirrored at one.
  centreDefenceFix: boolean
  // A computer goalie turning toward the puck never turns round through their own net, at either end.
  goalieTurnFix: boolean
  // The bottom goalie's stick blade sits where the top goalie's does, mirrored, as they face up the screen.
  goalieBladeFix: boolean
  // Shots at the bottom net scatter up and down the screen as much as shots at the top net.
  shotScatterFix: boolean
  // Every shot goes exactly where it is aimed: no random scatter, from any distance.
  shotsOnAim: boolean
  // Skaters catch every pass or loose puck that reaches their stick, however fast, whatever their Stick Handling.
  noBobbles: boolean
  // A chance, in whole percent (0 off), that a shot reaching the goalie's body goes through him.
  goalieLetThrough: number
  // With goalieLetThrough: the chance is spread by the goalie's rating for where the puck hits (glove or stick, left
  // or right) and his stance, the save odds the original game works out and never uses; the average stays the same.
  goalieLetThroughRatings: boolean
  // The crowd's +2 Agility and Speed come only when the crowd meter is past its record, not always.
  crowdFix: boolean
  // A team always gets the skaters it is due, at least three, however many of its players are in the box.
  skatersFix: boolean
  // A penalty called while a player hops over the boards for a line change no longer freezes the game.
  benchHopFix: boolean
  // The Stars of the Game box never crashes when fewer than three players earned a star score.
  starsCrashFix: boolean
  // A centre's big face-off picture is never past the face-off pictures (a left-over animation count froze the game).
  faceoffFreezeFix: boolean
  // The scouting report's matchup pictures show only in their own colours, never half loaded.
  matchupColourFix: boolean
  // After a whistle the face-off fades in once it is drawn and the camera has stopped.
  faceoffFadeFix: boolean
  // On a cartridge without save memory a playoff goes on until the power goes off, and Record Holders does not crash.
  noSaveMemory: boolean
  // The top team's open line change box closes as the injury box comes up, so that it does not cut into it.
  injuryBoxFix: boolean
  // User Records are saved for teams past the 28th too, in save memory of their own (ROMs with 30 or 34 teams).
  teamRecords: boolean
  // A goalie's stick deflection counts as a shot on goal, as a catch or a body save does.
  stickShots: boolean
  checkFix: CheckFix
  // Sixtieths of a second a goalie may hold the puck before the whistle; 0 for no whistle.
  goalieHold: number
  // Sixtieths of a second a goalie who caught the puck in a dive may hold it after they get up, before the whistle.
  diveHold: number
  // How far a goalie a person controls may go without the puck to either side of the middle of the ice.
  goalieWidth: number
  // How near centre ice a goalie may come, as their distance from it: without the puck, then before
  // the whistle for one a person controls.
  goalieOut: number
  goalieLine: number
  // Players on the ice do not tire.
  stamina: boolean
  energyDrain: number
  energyRecovery: number
  // Skating on the ice costs no energy (line changes on); hits, holds and bursts still can.
  noSkatingDrain: boolean
  // The energy a C-button speed burst costs (line changes on); 0 for none.
  burstEnergy: number
  // The push the C button gives; 0 for the original game's, which is 32 for a fresh player and less for a tired one.
  speedBurst: number
  turnRate: number
  // The game, penalty and penalty shot clocks count true seconds.
  realTime: boolean
  // Whether a hit can injure, and for how long.
  injuries: Injuries
  // The penalty for a hit that injures is called by one of four names.
  injuryNames: boolean
  // With fighting, the fight winner's team gets +2 Agility and +2 Speed for 90 seconds of play.
  fightMomentum: boolean
  // With fighting, each team a skater short while its fighter is in the box, in place of both at full strength.
  fightsFour: boolean
  // With fighting, a player who has fought cannot fight again that game.
  fightOnce: boolean
  // With fighting, the second late check by the same checker on the same opponent in one stoppage starts a fight.
  lateCheckFights: boolean
  // With late checks starting fights, also with a player whose penalty is waiting: a player on the bench serves that penalty.
  latePenalty: boolean
  // With fighting, which fights may give an instigator minor: any fight, by the patch's roll; only those after the
  // whistle, by the same roll or every time; every one after the whistle and, by the roll, those in play; or none.
  instigator: Instigator
  // With fighting, how often a fight's loser is hurt, against the patch.
  fightInjuries: FightInjuries
  // With fighting, the referee's window closed as a fight starts, so its closing cannot cut into the fighters' banner.
  fightBannerFix: boolean
  // With fighting, the number of fights, won or lost, after which a player is out for the game (0: no limit).
  fightLimit: number
  // With fighting, the fight (a player's 1st to 5th of a game) from which each fight also gives a 10-minute misconduct
  // (0: none).
  fightMisconduct: number
  // With fighting, the instigator penalty's minutes (and its penalty summary line) to the fighter who started the
  // fight, not the teammate who serves it.
  instigatorPims: boolean
  // With fighting and instigatorPims, each instigator penalty also gives the fighter a 10-minute misconduct, and a
  // player's second of a game a game misconduct too.
  instigatorMisconduct: boolean
  // With a fighting tool build that fights after the whistle, no such fight with an injured player.
  injuredFightFix: boolean
  // With fighting, a landed punch no longer pushes the fighter hit back.
  fightNoKnockback: boolean
  // With fighting, holding C winds up the high punch: let go after half a second, a landed hit costs 2, not 1.
  fightCharge: boolean
  // With fighting, B or C during a grab throws a quick punch the fighter held cannot answer.
  fightGrabPunch: boolean
  // How often the referee calls holding, hooking, tripping, charging, roughing and goalie interference.
  referees: Referees
  // The range of each player's hot and cold values: from -n to n - 1.
  hotColdRange: number
  noIcing: boolean
  // Icing decided as the puck crosses the goal line, by who is nearer the end-zone dots.
  hybridIcing: boolean
  // Penalties called on the other team while one is pending (known bug 12).
  delayedCalls: boolean
  evenUpCalls: boolean
  // Overtime 3 on 3 (LW, C, RD) or 4 on 4 (LD too), with a skater more for a power play.
  threeOnThree: ThreeOnThree
  // B-checks with penalties off: 'asPenaltiesOn' plays them as with penalties
  // on; 'forum' is the forum's version, which changes the computer's with them on.
  bCheckPenaltiesOff: BCheckPenaltiesOff
  // How long B is held before a person takes the goalie, in counts of the game's timer: 17 in the original game.
  goalieDelay: number
  // Edit Lines and Team Rosters fitted to the skaters' positions a ROM that
  // puts fewer skaters on the ice uses: 0 for the original game's five, else
  // first position x 10 + how many (1 LD, 2 RD, 3 LW, 4 C, 5 RW), so 32 is LW and C.
  fewerSkaterLines: number
  // The wait on each of the two intro screens, in counts of 4 frames less one: 80 in the original game.
  introWait: number
  // Offer the menu's fourth period length, and the regular season's overtime on it in seconds: 0 is the original game (three lengths).
  fourthPeriodOvertime: number
  // How a regular-season game tied after overtime ends: as a tie, as the
  // original game has it, or with more overtime until a goal.
  seasonTies: SeasonTies
  // Edit Lines lists every skater for every position, and saves such lines.
  anyPosition: boolean
  // With line changes On, the NLC line comes on when a user lets the faceoff line change box run out (even strength).
  nlcDefault: boolean
  // With it, line changes On: the game's Edit Lines shows and edits NLC, for that game.
  nlcEdit: boolean
  // Team Roster has a page for the NLC line, before Power Play 1.
  nlcRoster: boolean
  // With it: that page's title, up to 14 letters.
  nlcRosterTitle: string
  // With line changes Off, the teams play Sc1 instead of NLC.
  offPlaysSc1: boolean
  // With line changes on, the computer sends out its most rested even-strength line, whatever the other team's.
  restedLines: boolean
  // With line changes On, the puck carrier holding A opens the line change box and keeps the puck; a tap still dumps it.
  holdALines: boolean
  // The shootout's default shooters come from Sc1, not NLC.
  shootoutSc1: boolean
  // New playoffs start at round 2, with 8 teams (each draw holding them in pairs).
  playoffsRound2: boolean
  // How long the faceoff's line change box stays open, in seconds, both teams: 0 is the original game (10 home, 6 visitors).
  lineBoxSeconds: number
  // The line names the game prints (Sc1 to PK2, then NLC), '|' between: lineNamesOf.
  lineNames: string
  // The title of the line on the team's player card, up to 13 characters.
  cardLineTitle: string
  // Penalty minutes and checks on a skater's player card.
  cardStats: boolean
  // Energy a skater loses when knocked down, and when a hold or hook catches them (0 to $1000 is empty to full): 0 is the original game.
  hitEnergy: number
  holdEnergy: number
  // Impact added to an eligible hit's injury roll for each knockdown the skater has taken (0 is the original game), and the most it adds.
  injuryBonus: number
  injuryCap: number
  // How fast the puck slows on the ice: it loses 1 / 2^n of its speed a frame, 9 in the original game.
  puckFriction: number
  // Seconds in the penalty box for each penalty minute (60 in the original).
  penaltySeconds: number
  // Seconds in the box for a fight, 0 as the penalty's minutes give.
  fightSeconds: number
  // In a tied regular-season game's shootout, a skater out for the game takes no attempt.
  shootoutInjuries: boolean
  // Half a rating point for everyone on the ice in the last 2:00 of a close third period.
  clutchTime: boolean
  // The puck slows a little more as each period goes on.
  choppyIce: boolean
  // No flip passes: a person's A with the puck does nothing; the computer still flips the puck to clear it.
  noFlips: boolean
  // Each player's giveaways and takeaways, counted, and the teams' in Game Stats.
  giveaways: boolean
  // Each skater's shots blocked (the other team's shots their body stops), and the teams' in Game Stats.
  blockedShots: boolean
  // Each team's shots off the post or the crossbar, counted, and a Posts row in Game Stats.
  posts: boolean
  // Every shot noted where it was taken; Shot Map in the menu between periods and after the game draws them.
  shotMap: boolean
  // C on Player Stats after the game shows the box score as a QR code (Box scores page).
  boxScoreQr: boolean
  // The QR code straight after the three stars too, before the end-of-game menu (which has a QR Code item).
  boxScoreQrAfter: boolean
  // Today's NHL shootout: three rounds, then sudden death, over as soon as it is settled.
  nhlShootout: boolean
  // A Time On Ice page in Player Stats, from the time on ice the game counts.
  timeOnIce: boolean
  // A Fights page in Player Stats, from the fights in the Penalty Summary.
  fightsPage: boolean
  // Those pages (Giveaways to Time On Ice) in Playoff Stats too, with totals over the playoff in the save memory.
  playoffTotals: boolean
  // Which of the game's colour sets the puck is drawn in.
  puckColours: PuckColours
  // The colours both nets are drawn in, from the same choices.
  netColours: PuckColours
  // The fan in green in the stands, with their arm and leg back.
  greenFan: boolean
  // No fans drawn over the stands (for a rink theme without a crowd).
  noFans: boolean
  // No "NHL Hockey 94" lettering on the title screen (for a title picture with the league's own).
  noTitleLettering: boolean
  // No NHL shield, no NHLPA logo on the title screen.
  noTitleShield: boolean
  noTitleNhlpa: boolean
  // The title screen credits' colours: palette row 1's colour for the letters (1-15) and for their edge (0: none).
  creditColour: number
  creditEdge: number
  // Match Viewer's intermission report: facts about the game in the ticker box between periods (intreportcode.ts).
  intermissionReport: boolean
  // Clockwise's touch-ups to the player sprites (clockwise.ts).
  clockwiseSprites: boolean
  // Ron Barr names the hotter team every game, not only when the gap is wide.
  barrPick: boolean
  // Ron Barr picks home or visitors by a coin flip every game (instead of barrPick).
  barrCoin: boolean
  // NOSE4Web's head bleeding for players hurt for the game (genesisblood.ts).
  headBleeding: boolean
  // The organ song carries on from where it was after a pause.
  organResume: boolean
  // After a goal the instant replay plays once by itself (goalreplay68k.ts).
  goalReplay: boolean
  // Practice, a Play Mode on the Game Setup screen: an endless shootout (practice68k.ts).
  practiceMode: boolean
  // Match Viewer's stronger computer opponent, and its level (rombot.ts).
  romBot: RomBot
  // Its Difficulty line on Game Setup, where players choose the level; `romBot` is then the one it starts on.
  romBotLine: boolean
  // Abdul Ahmad's faster copies of the game's busiest routines (speedup.ts).
  speedUp: boolean
}

export type PuckColours = 'rink' | 'crowd' | 'home' | 'away'
export type SeasonTies = 'tie' | 'overtime' | 'shootout' | 'shootoutNow'

export type BCheckPenaltiesOff = 'original' | 'asPenaltiesOn' | 'forum'
export type Injuries = 'original' | 'never' | 'penaltyOnly' | 'period' | 'game' | 'longFall'
// How often the referee calls the judgement penalties (see referees).
export type Referees = 'veryLenient' | 'lenient' | 'original' | 'strict' | 'veryStrict'
export type Instigator = 'every' | 'late' | 'lateAlways' | 'lateAlwaysPlay' | 'never'
export type FightInjuries = 'patch' | 'half' | 'quarter' | 'never'

// 'ratings' covers the rating scale and the bonuses, whose code is shared.
// 'goalieBox' covers both ways a goalie without the puck may roam.
export type HackPart =
  | 'weightFix'
  | 'bodychecks'
  | 'secondAssist'
  | 'oneTimerAssist'
  | 'regainAssist'
  | 'plusMinus'
  | 'ratings'
  | 'threeStars'
  | 'baseWeight'
  | 'checkFix'
  | 'aggressionFix'
  | 'ppPkFix'
  | 'comebackFix'
  | 'passFix'
  | 'openNetFix'
  | 'repeatCheckFix'
  | 'fighting'
  | 'faceoffFix'
  | 'paintedDots'
  | 'longNames'
  | 'runawayFix'
  | 'penaltyShotTableFix'
  | 'penaltyShotFixes'
  | 'goaliePullFix'
  | 'blindRingFix'
  | 'snipingFix'
  | 'awarenessFix'
  | 'centreDefenceFix'
  | 'goalieTurnFix'
  | 'goalieBladeFix'
  | 'shotScatterFix'
  | 'shotsOnAim'
  | 'noBobbles'
  | 'goalieLetThrough'
  | 'goalieLetThroughRatings'
  | 'crowdFix'
  | 'skatersFix'
  | 'benchHopFix'
  | 'starsCrashFix'
  | 'faceoffFreezeFix'
  | 'matchupColourFix'
  | 'faceoffFadeFix'
  | 'noSaveMemory'
  | 'injuryBoxFix'
  | 'teamRecords'
  | 'stickShots'
  | 'goalieHold'
  | 'diveHold'
  | 'goalieBox'
  | 'goalieLine'
  | 'stamina'
  | 'energyDrain'
  | 'energyRecovery'
  | 'noSkatingDrain'
  | 'burstEnergy'
  | 'speedBurst'
  | 'turnRate'
  | 'clock'
  | 'injuries'
  | 'injuryNames'
  | 'referees'
  | 'fightMomentum'
  | 'fightsFour'
  | 'fightOnce'
  | 'lateCheckFights'
  | 'latePenalty'
  | 'instigator'
  | 'fightInjuries'
  | 'fightBannerFix'
  | 'fightLimit'
  | 'fightMisconduct'
  | 'instigatorPims'
  | 'instigatorMisconduct'
  | 'injuredFightFix'
  | 'fightNoKnockback'
  | 'fightCharge'
  | 'fightGrabPunch'
  | 'hotColdRange'
  | 'noIcing'
  | 'hybridIcing'
  | 'delayedCalls'
  | 'evenUpCalls'
  | 'threeOnThree'
  | 'bCheckPenaltiesOff'
  | 'goalieDelay'
  | 'fewerSkaterLines'
  | 'introWait'
  | 'fourthPeriodOvertime'
  | 'seasonTies'
  | 'anyPosition'
  | 'nlcDefault'
  | 'nlcEdit'
  | 'nlcRoster'
  | 'nlcRosterTitle'
  | 'offPlaysSc1'
  | 'restedLines'
  | 'holdALines'
  | 'shootoutSc1'
  | 'playoffsRound2'
  | 'lineBoxSeconds'
  | 'lineNames'
  | 'cardLineTitle'
  | 'cardStats'
  | 'hitEnergy'
  | 'holdEnergy'
  | 'injuryBonus'
  | 'injuryCap'
  | 'puckFriction'
  | 'penaltySeconds'
  | 'fightSeconds'
  | 'shootoutInjuries'
  | 'clutchTime'
  | 'choppyIce'
  | 'noFlips'
  | 'giveaways'
  | 'blockedShots'
  | 'posts'
  | 'shotMap'
  | 'boxScoreQr'
  | 'boxScoreQrAfter'
  | 'nhlShootout'
  | 'timeOnIce'
  | 'fightsPage'
  | 'playoffTotals'
  | 'puckColours'
  | 'netColours'
  | 'greenFan'
  | 'noFans'
  | 'noTitleLettering'
  | 'noTitleShield'
  | 'noTitleNhlpa'
  | 'creditColour'
  | 'creditEdge'
  | 'intermissionReport'
  | 'clockwiseSprites'
  | 'barrPick'
  | 'barrCoin'
  | 'headBleeding'
  | 'organResume'
  | 'goalReplay'
  | 'practiceMode'
  | 'romBot'
  | 'speedUp'

export interface HackState {
  choices: HackChoices
  // Parts whose code in this ROM is not recognised. Their choices mean
  // nothing, and they are never changed.
  unknown: HackPart[]
}

export const NO_HACKS: HackChoices = {
  weightFix: 'off',
  bodychecks: 'off',
  secondAssist: false,
  oneTimerAssist: false,
  regainAssist: false,
  plusMinus: false,
  wideRatings: false,
  bonuses: 'original',
  threeStars: 'original',
  baseWeight: 140,
  checkFix: 'off',
  aggressionFix: false,
  ppPkFix: false,
  comebackFix: false,
  passFix: false,
  openNetFix: false,
  repeatCheckFix: false,
  fighting: 'none',
  faceoffFix: false,
  paintedDots: false,
  longNames: false,
  runawayFix: false,
  penaltyShotTableFix: false,
  penaltyShotFixes: false,
  goaliePullFix: false,
  blindRingFix: false,
  snipingFix: false,
  awarenessFix: false,
  centreDefenceFix: false,
  goalieTurnFix: false,
  goalieBladeFix: false,
  shotScatterFix: false,
  shotsOnAim: false,
  noBobbles: false,
  goalieLetThrough: 0,
  goalieLetThroughRatings: false,
  crowdFix: false,
  skatersFix: false,
  benchHopFix: false,
  starsCrashFix: false,
  faceoffFreezeFix: false,
  matchupColourFix: false,
  faceoffFadeFix: false,
  noSaveMemory: false,
  injuryBoxFix: false,
  teamRecords: false,
  stickShots: false,
  goalieHold: 140,
  diveHold: 5,
  goalieWidth: 36,
  goalieOut: 231,
  goalieLine: 170,
  stamina: false,
  energyDrain: 33,
  energyRecovery: 9,
  noSkatingDrain: false,
  burstEnergy: 204,
  speedBurst: 0,
  turnRate: 150,
  realTime: false,
  injuries: 'original',
  injuryNames: false,
  referees: 'original',
  fightMomentum: false,
  fightsFour: false,
  fightOnce: false,
  lateCheckFights: false,
  latePenalty: false,
  instigator: 'every',
  fightInjuries: 'patch',
  fightBannerFix: false,
  fightLimit: 0,
  fightMisconduct: 0,
  instigatorPims: false,
  instigatorMisconduct: false,
  injuredFightFix: false,
  fightNoKnockback: false,
  fightCharge: false,
  fightGrabPunch: false,
  hotColdRange: 9,
  noIcing: false,
  hybridIcing: false,
  delayedCalls: false,
  evenUpCalls: false,
  threeOnThree: 'off',
  bCheckPenaltiesOff: 'original',
  goalieDelay: 17,
  fewerSkaterLines: 0,
  introWait: 80,
  fourthPeriodOvertime: 0,
  seasonTies: 'tie',
  anyPosition: false,
  nlcDefault: false,
  nlcEdit: false,
  nlcRoster: false,
  nlcRosterTitle: 'No Line Change',
  offPlaysSc1: false,
  restedLines: false,
  holdALines: false,
  shootoutSc1: false,
  playoffsRound2: false,
  lineBoxSeconds: 0,
  lineNames: 'Sc1|Sc2|Chk|PP1|PP2|PK1|PK2|NLC',
  cardLineTitle: 'Starting Line',
  cardStats: false,
  hitEnergy: 0,
  holdEnergy: 0,
  injuryBonus: 0,
  injuryCap: 10,
  puckFriction: 9,
  penaltySeconds: 60,
  fightSeconds: 0,
  shootoutInjuries: false,
  clutchTime: false,
  choppyIce: false,
  noFlips: false,
  giveaways: false,
  blockedShots: false,
  posts: false,
  shotMap: false,
  boxScoreQr: false,
  boxScoreQrAfter: false,
  nhlShootout: false,
  timeOnIce: false,
  fightsPage: false,
  playoffTotals: false,
  puckColours: 'rink',
  netColours: 'rink',
  greenFan: false,
  noFans: false,
  noTitleLettering: false,
  noTitleShield: false,
  noTitleNhlpa: false,
  creditColour: 13,
  creditEdge: 1,
  intermissionReport: false,
  clockwiseSprites: false,
  barrPick: false,
  barrCoin: false,
  headBleeding: false,
  organResume: false,
  goalReplay: false,
  practiceMode: false,
  romBot: 'off',
  romBotLine: false,
  speedUp: false,
}

// The least and most each number can be.
export const HACK_RANGES = {
  goalieHold: [0, 3600],
  diveHold: [1, 3600],
  goalieWidth: [0, 124],
  goalieOut: [0, 255],
  goalieLine: [0, 255],
  // Below 16, a player's endurance bonus (half their endurance, up to 15, while their energy is at least $C00)
  // can outweigh the loss: their energy climbs past full until a fast skater's speed wraps round to the slowest
  // (Match Viewer, in the game: $1000 to $12BE in 2 minutes at 0). Skating that costs nothing is noSkatingDrain.
  energyDrain: [16, 999],
  energyRecovery: [0, 999],
  burstEnergy: [0, 4096],
  speedBurst: [0, 95],
  turnRate: [1, 999],
  hotColdRange: [0, 9],
  goalieDelay: [1, 128],
  introWait: [0, 600],
  fourthPeriodOvertime: [0, 5999],
  hitEnergy: [0, 4096],
  holdEnergy: [0, 4096],
  injuryBonus: [0, 10],
  injuryCap: [1, 60],
  puckFriction: [1, 12],
  penaltySeconds: [1, 255],
  fightSeconds: [0, 2047],
  fightLimit: [0, 5],
  goalieLetThrough: [0, 20],
  fightMisconduct: [0, 5],
  lineBoxSeconds: [0, 10],
  creditColour: [1, 15],
  creditEdge: [0, 15],
} satisfies Partial<Record<keyof HackChoices, [number, number]>>

export class HackError extends Error {}

// ------------------------------------------------------------------ bytes

const bytes = (text: string) => Uint8Array.from(text.replace(/\s+/g, '').match(/../g) ?? [], (pair) => parseInt(pair, 16))
const ascii = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0))
const is = (rom: Uint8Array, at: number, wanted: Uint8Array) => at + wanted.length <= rom.length && wanted.every((byte, i) => rom[at + i] === byte)

const OP_JSR = 0x4eb9
const OP_NOP = 0x4e71
const UNUSED = 0xff

// The ROM being changed. Adding code can make it larger, so it is held here.
export interface Work {
  rom: Uint8Array
  // smozROM's own versions of its hacks, where NOSE4Web's differ (plus-minus, three stars): for checking NOSE4Web
  // against smozROM's output.
  smozRom?: boolean
  // The ROM bot's earlier version the ROM has, to go back in where the current one has no room (hackRom).
  earlierRomBot?: RomBotVersion
}

// A place where the game's own instructions are replaced by a call to code
// added at the end of the ROM, padded out with instructions that do nothing.
export interface Hook {
  at: number
  original: Uint8Array
}

// Where a hook calls, if it is there and what it calls is `code`.
export function hooked(rom: Uint8Array, hook: Hook, code: Uint8Array): number | null {
  if (readU16(rom, hook.at) !== OP_JSR) return null
  for (let o = 6; o < hook.original.length; o += 2) if (readU16(rom, hook.at + o) !== OP_NOP) return null
  const target = readU32(rom, hook.at + 2)
  return is(rom, target, code) ? target : null
}

export function writeHook(rom: Uint8Array, hook: Hook, target: number): void {
  writeU16(rom, hook.at, OP_JSR)
  writeU32(rom, hook.at + 2, target)
  for (let o = 6; o < hook.original.length; o += 2) writeU16(rom, hook.at + o, OP_NOP)
}

// Puts code in unused room at the end of the ROM and says where. Like
// smozROM, it leaves four unused bytes before it, so hacks are easy to tell
// apart, and does not move NOSE's end mark.
function place(work: Work, code: Uint8Array): number {
  const claimed = claimSpace(work.rom, code.length, true)
  if (!claimed) throw new HackError(`There is no room left in this ROM for the code this needs.${fullRomReason(work.rom)}`)
  work.rom = claimed.rom
  work.rom.set(code, claimed.at)
  return claimed.at
}

// Adds code and points a hook at it. The code goes in first, since adding it
// can replace the ROM with a larger one.
function hook(work: Work, from: Hook, code: Uint8Array): void {
  const target = place(work, code)
  writeHook(work.rom, from, target)
}

const erase = (rom: Uint8Array, at: number, length: number) => rom.fill(UNUSED, at, at + length)

// A part of the game that can be hacked: how to tell what state it is in
// (undefined if the code is not recognised), how to put the original game's
// code back, and how to put a state in. `apply` is only ever called on the
// original code.
export interface Part<T> {
  detect(rom: Uint8Array): T | undefined
  remove(rom: Uint8Array): void
  apply(work: Work, value: T): void
}

// ----------------------------------------------------------- weight bug fix
// For a checker a person controls, the original game works out the
// knockdown in a single byte that overflows when the other player is two or
// more weight steps heavier, so that light players check well and heavy ones
// fall over. The fix works it out afresh, the right way round, and brings
// both players' checking ratings into it.

const WEIGHT_HOOK: Hook = { at: 0x13d72, original: bytes('902B 0067 D02A 0067') }
const WEIGHT_SIMPLE = bytes('902A 0067 D02B 0067')
const WEIGHT_CODE = bytes('3F01 902A 0067 122B 0067 E201 D001 E201 D001 122B 0075 E301 D001 0400 000E 321F 4E75')

const weightFix: Part<WeightFix> = {
  detect(rom) {
    if (is(rom, WEIGHT_HOOK.at, WEIGHT_HOOK.original)) return 'off'
    if (is(rom, WEIGHT_HOOK.at, WEIGHT_SIMPLE)) return 'simple'
    return hooked(rom, WEIGHT_HOOK, WEIGHT_CODE) === null ? undefined : 'on'
  },
  remove(rom) {
    const target = hooked(rom, WEIGHT_HOOK, WEIGHT_CODE)
    if (target !== null) erase(rom, target, WEIGHT_CODE.length)
    rom.set(WEIGHT_HOOK.original, WEIGHT_HOOK.at)
  },
  apply(work, value) {
    if (value === 'simple') work.rom.set(WEIGHT_SIMPLE, WEIGHT_HOOK.at)
    if (value === 'on') hook(work, WEIGHT_HOOK, WEIGHT_CODE)
  },
}

// ------------------------------------------------------ bodycheck statistics
// Counts each player's successful checks, and shows them in Player Stats
// where penalty minutes were.

const CHECK_HOOK: Hook = { at: 0x14130, original: bytes('5268 0010 4240 102B 0066 D0C0 5228 011C') }
const CHECK_CODE = bytes(
  '5268 0010 0839 0000 00FF C2EA 6600 002A 4240 102B 0066 D0C0 5228 0102 90C0 90FC 0364 B7CA 6E00 0006 D0FC 06C8 4240 102A 0066 D0C0 5228 011C 4E75',
)
// Earlier versions, which count a check for the team only while play is on.
// In the first the branch that skips the count lands four bytes short.
const EARLIER_CHECK_CODES = ['002A', '002E'].map((branch) =>
  bytes(
    `0839 0000 00FF C2EA 6600 ${branch} 5268 0010 4240 102B 0066 D0C0 5228 0102 90C0 90FC 0364 B7CA 6E00 0006 D0FC 06C8 4240 102A 0066 D0C0 5228 011C 4E75`,
  ),
)
const ALL_CHECK_CODES = [CHECK_CODE, ...EARLIER_CHECK_CODES]
// Where the game adds to a player's penalty minutes, which the count takes the place of.
const PENALTY_AT = 0x12302
const PENALTY = { original: bytes('D532 0000'), hacked: bytes('4E71 4E71') }
const STAT_TEXTS = [
  { at: 0x993f, original: ascii('PIM'), hacked: ascii('Chk') },
  { at: 0x99b4, original: ascii('Penalty Minutes'), hacked: ascii('   Checks For  ') },
]

const bodychecks: Part<Bodychecks> = {
  detect(rom) {
    if (is(rom, CHECK_HOOK.at, CHECK_HOOK.original) && is(rom, PENALTY_AT, PENALTY.original)) return 'off'
    if (!is(rom, PENALTY_AT, PENALTY.hacked)) return undefined
    if (hooked(rom, CHECK_HOOK, CHECK_CODE) !== null) return 'on'
    return EARLIER_CHECK_CODES.some((code) => hooked(rom, CHECK_HOOK, code) !== null) ? 'earlier' : undefined
  },
  remove(rom) {
    const code = ALL_CHECK_CODES.find((version) => hooked(rom, CHECK_HOOK, version) !== null)
    const target = code ? hooked(rom, CHECK_HOOK, code) : null
    if (!code || target === null) return
    erase(rom, target, code.length)
    rom.set(CHECK_HOOK.original, CHECK_HOOK.at)
    rom.set(PENALTY.original, PENALTY_AT)
    // The headings go back only if they are still the hack's own wording.
    for (const text of STAT_TEXTS) if (is(rom, text.at, text.hacked)) rom.set(text.original, text.at)
  },
  apply(work, value) {
    if (value !== 'on') return
    for (const text of STAT_TEXTS) work.rom.set(text.hacked, text.at)
    hook(work, CHECK_HOOK, CHECK_CODE)
    work.rom.set(PENALTY.hacked, PENALTY_AT)
  },
}

// ----------------------------------------------------- second-assist bug fix
// When two players pass back and forth and one scores, the original game
// gives no assist to the player who passed to them. Two places call one fix.
//
// The three assist fixes below work on a2touchpuck's and onetimershot's
// instructions, which NHL '95 has unchanged at other addresses: they are made
// for either game from where those are (assistFixes).

// Where the assist fixes go in a game.
export interface AssistPlaces {
  // a2touchpuck's move.w tmtouch2(a0),tmtouch3(a0), and onetimershot's.
  assist: [number, number]
  // a2touchpuck's cmp.w tmtouch1(a0),d0 / beq.w .same, and .same.
  regain: number
  regainSame: number
}

const ASSIST_CODE = bytes('B068 001A 6700 0008 3168 001A 001C 4E75')

// a2touchpuck's list update as a routine of its own, with d0 the toucher and
// a0 their team: not if they are the last toucher already; else with the overwrite
// flag (tmflast) set they replace the last toucher, and otherwise the list
// moves down; and a second assist who is the new last toucher is cleared.
// `assist`: with the second-assist fix's check. Without it, Match Viewer's
// one-timer routine, byte for byte.
function listUpdate(assist: boolean): Uint8Array {
  const check = assist ? 'B068 001A 6706' : ''
  const extra = assist ? 6 : 0
  const set = 26 + extra
  const end = 40 + extra
  const disp = (target: number, from: number) => (target - from).toString(16).padStart(2, '0')
  return bytes(
    `B068 0018 67${disp(end, 6)} 08A8 0003 0030 66${disp(set, 14)} ${check} 3168 001A 001C 3168 0018 001A ` +
      '3140 0018 B068 001C 6604 50E8 001C 4E75',
  )
}
const LIST_UPDATES = [false, true].map((assist) => ({ assist, code: listUpdate(assist) }))

// ------------------------------------------------------ one-timer assist fix
// Found by the NHL94 Match Viewer project. a2touchpuck adds a player to the
// last-touch list with three checks: not if they are the last touch already;
// tmflast, which replaces the last touch rather than moving the list down;
// and clearing a second assist who is the new last touch. onetimershot puts
// the shooter on the list with three plain moves at $F6CE4 instead, so when
// the receiver's stick touched the pass without catching it before the
// one-timer, the list reads shooter, shooter, passer and the goal has no
// assist (3 of 71 one-timer goals in recorded games). The fix calls
// a2touchpuck's own list update there (42 bytes, Match Viewer's). With the
// second-assist fix on, that fix's check goes in its code too (48 bytes),
// since this takes over the place the second-assist fix also calls from.

// --------------------------------------------- regained-puck assist fix
// Match Viewer: 8 of 274 recorded goals. puckglue sets tmflast when the
// other team takes the puck, and a2touchpuck's "same player as tmtouch1"
// exit (beq.w .same at $1017A) skips the bclr that clears it, so a player
// who wins the puck back themselves keeps it set, and the teammate they pass to
// replaces them as the last toucher: their assist is lost. Match Viewer's fix,
// tested in the game: the 8 bytes of cmp.w tmtouch1(a0),d0 / beq.w .same at
// $10176 become jsr / nop to 20 bytes that make the same compare; for the
// same player they clear the flag and go on to .same ($101A4, by changing
// the return address), and otherwise return to the original bclr and list
// update, the second-assist fix's call in it included.

// The three fixes, for a game whose instructions are at `places`. `placeCode` puts their code in the ROM and says
// where (by default, after the ROM's last used byte).
export function assistFixes(places: AssistPlaces, placeCode: (work: Work, code: Uint8Array) => number = place) {
  // The code first: placing it can replace work.rom with a larger copy, which the hook must go into.
  const hook = (work: Work, from: Hook, code: Uint8Array) => {
    const target = placeCode(work, code)
    writeHook(work.rom, from, target)
  }
  const assistHooks: Hook[] = places.assist.map((at) => ({ at, original: bytes('3168 001A 001C') }))
  const oneTimerHook: Hook = { at: places.assist[1], original: bytes('3168 001A 001C 3168 0018 001A 3140 0018') }
  const oneTimerRest = oneTimerHook.original.subarray(6)
  const regainHook: Hook = { at: places.regain, original: bytes('B068 0018 6700 0028') }
  const same = places.regainSame.toString(16).toUpperCase().padStart(8, '0')
  const regainCode = bytes(`B068 0018 660C 08A8 0003 0030 2EBC ${same} 4E75`)

  // The one-timer fix's code in this ROM, if it has it, where, and which version.
  function oneTimerCode(rom: Uint8Array): { code: Uint8Array; target: number; assist: boolean } | null {
    for (const version of LIST_UPDATES) {
      const target = hooked(rom, oneTimerHook, version.code)
      if (target !== null) return { ...version, target }
    }
    return null
  }

  // Where the one-timer assist fix has taken over the second place, the fix's
  // own check is in the one-timer fix's code instead (oneTimerAssist below).
  const secondAssist: Part<boolean> = {
    detect(rom) {
      const oneTimer = oneTimerCode(rom)
      if (oneTimer) {
        if (is(rom, assistHooks[0].at, assistHooks[0].original)) return oneTimer.assist ? undefined : false
        return hooked(rom, assistHooks[0], ASSIST_CODE) !== null && oneTimer.assist ? true : undefined
      }
      if (assistHooks.every((hook) => is(rom, hook.at, hook.original))) return false
      const targets = assistHooks.map((hook) => hooked(rom, hook, ASSIST_CODE))
      return targets[0] !== null && targets[0] === targets[1] ? true : undefined
    },
    remove(rom) {
      const target = hooked(rom, assistHooks[0], ASSIST_CODE)
      if (target === null) return
      const second = hooked(rom, assistHooks[1], ASSIST_CODE) === target
      erase(rom, target, ASSIST_CODE.length)
      rom.set(assistHooks[0].original, assistHooks[0].at)
      if (second) rom.set(assistHooks[1].original, assistHooks[1].at)
    },
    apply(work, value) {
      if (!value) return
      const target = placeCode(work, ASSIST_CODE)
      for (const hook of assistHooks) writeHook(work.rom, hook, target)
    },
  }

  const oneTimerAssist = {
    detect(rom: Uint8Array): boolean | undefined {
      if (oneTimerCode(rom)) return true
      // The place as the original game has it, or with the second-assist fix's call in its first six bytes.
      if (!is(rom, oneTimerHook.at + 6, oneTimerRest)) return undefined
      return is(rom, oneTimerHook.at, oneTimerHook.original) || hooked(rom, assistHooks[1], ASSIST_CODE) !== null ? false : undefined
    },
    remove(rom: Uint8Array) {
      const found = oneTimerCode(rom)
      if (!found) return
      erase(rom, found.target, found.code.length)
      rom.set(oneTimerHook.original, oneTimerHook.at)
    },
    // After the second-assist fix, whose call at the same place this replaces.
    apply(work: Work, value: boolean, secondAssistOn: boolean) {
      if (!value) return
      hook(work, oneTimerHook, listUpdate(secondAssistOn))
    },
  }

  const regainAssist: Part<boolean> = {
    detect(rom) {
      if (is(rom, regainHook.at, regainHook.original)) return false
      return hooked(rom, regainHook, regainCode) !== null ? true : undefined
    },
    remove(rom) {
      const target = hooked(rom, regainHook, regainCode)
      if (target === null) return
      erase(rom, target, regainCode.length)
      rom.set(regainHook.original, regainHook.at)
    },
    apply(work, value) {
      if (value) hook(work, regainHook, regainCode)
    },
  }

  return { secondAssist, oneTimerAssist, regainAssist }
}

const { secondAssist, oneTimerAssist, regainAssist } = assistFixes({ assist: [0x10188, 0xf6ce4], regain: 0x10176, regainSame: 0x101a4 })

// ------------------------------------------------ fourth period length's overtime
// McMarkis's "5 Minutes, 99 Min OT" (NHL94-Gens-Patches, 99MinOT_Menu), made
// general. The menu offers three of the game's four period lengths; this
// offers the fourth too (its count in both OptionLimits tables, 3 to 4), and
// gives a regular-season game on it its own overtime. ResetClock has, at
// $7822, tst.w OptPlayMode / bne.w .0 (playoffs: overtime as long as a
// period) / move.w #600,d0 (the regular season's 10:00, the Clock's
// overtime). Those first 8 bytes become jsr / nop to 24 bytes that make the
// same test; in the regular season on the fourth length they load the
// overtime and skip the move, in the playoffs they skip it, and otherwise
// they return to it. So the Clock's overtime stays where it is, and playoffs
// are as in the original game (McMarkis's patch gives them 10:00 or 99:00).
// The fourth length and its menu text are set with the others (Game
// settings); the original's is 30 seconds.
const OT4_HOOK: Hook = { at: 0x7822, original: bytes('4A78 D048 6600 0006') }
// tst.w OptPlayMode.w; bne.s skip; cmpi.w #3,Optperlen.w; bne.s back;
// move.w #n,d0; skip: addq.l #6,(sp); rts; back: rts.
const ot4Code = (seconds: number) => bytes(`4A78 D048 660C 0C78 0003 D050 6608 303C ${seconds.toString(16).padStart(4, '0')} 5C97 4E75 4E75`)
const OT4_VALUE_AT = 16
const OT4_LINE = 4
const OT4_LENGTHS = { original: 3, hacked: 4 }
// After the code (never run): 'N4' and the count the menu had before, as league ROMs (CDL, RGDL) already offer the
// fourth length; taking the hack out gives that back. ROMs made before it have none, and get 3 back.
const OT4_TAG = 0x4e34
const ot4Before = (rom: Uint8Array, target: number) => (target + 28 <= rom.length && readU16(rom, target + 24) === OT4_TAG ? readU16(rom, target + 26) : OT4_LENGTHS.original)

function ot4Target(rom: Uint8Array): number | null {
  if (readU16(rom, OT4_HOOK.at) !== OP_JSR || readU16(rom, OT4_HOOK.at + 6) !== OP_NOP) return null
  const target = readU32(rom, OT4_HOOK.at + 2)
  if (target + 24 > rom.length) return null
  return is(rom, target, ot4Code(readU16(rom, target + OT4_VALUE_AT))) ? target : null
}

const setPeriodChoices = (rom: Uint8Array, count: number) => {
  for (const table of genesisOptionLimits(rom)) writeU16(rom, table + OT4_LINE * 2, count)
}

const fourthPeriodOvertime: Part<number> = {
  detect(rom) {
    if (is(rom, OT4_HOOK.at, OT4_HOOK.original)) return 0
    const target = ot4Target(rom)
    return target === null ? undefined : readU16(rom, target + OT4_VALUE_AT)
  },
  remove(rom) {
    const target = ot4Target(rom)
    if (target === null) return
    const before = ot4Before(rom, target)
    erase(rom, target, readU16(rom, target + 24) === OT4_TAG ? 28 : 24)
    rom.set(OT4_HOOK.original, OT4_HOOK.at)
    setPeriodChoices(rom, before)
  },
  apply(work, value) {
    if (value <= 0) return
    const tables = genesisOptionLimits(work.rom)
    if (tables.length === 0) throw new HackError("The extra period length needs the main menu's choices where the original game has them, and this ROM has them changed.")
    const before = readU16(work.rom, tables[0] + OT4_LINE * 2)
    hook(work, OT4_HOOK, Uint8Array.from([...ot4Code(value), OT4_TAG >> 8, OT4_TAG & 0xff, before >> 8, before & 0xff]))
    setPeriodChoices(work.rom, OT4_LENGTHS.hacked)
  },
}

// ------------------------------------------- tied regular-season games
// PeriodOver (setup94.asm): when overtime ends, gsp goes back to 3; a playoff
// game (OptPlayMode not 0) branches to the tie test, which plays another
// overtime while the score is tied; a regular-season game first sets gsp to
// 4, game over, so it ends tied. Match Viewer's GENESIS STUDY_NOTES: without
// that move.w #4,(gsp).w at $1725C (6 bytes, made NOPs) the regular season
// plays on as the playoffs do, each overtime as long as the Clock's (10:00, or
// the fourth period length's where that option is on), until a goal.
// The end of a period decides game over a second time: hockey94's .eop, at
// the end of an overtime (gsp 3), sends a regular-season game (OptPlayMode 0)
// to .eog with the beq.s at $7C4C, which marks the game over and calls the
// Stars of the Game. With only the first change the next overtime starts with
// the game already over and never resumes (Match Viewer), so that beq.s goes
// too. A ROM made with only the first (as the editor first did) is read as
// overtime, and given the second when its hacks are next applied.
const TIES_AT = 0x1725c
const TIES = { original: bytes('31FC 0004 C466'), overtime: bytes('4E71 4E71 4E71') }
// What comes before it: move.w #3,(gsp).w; tst.w (OptPlayMode).w; bne.w .1.
const TIES_BEFORE = bytes('31FC 0003 C466 4A78 D048 6600 0008')
const EOP_AT = 0x7c4c
const EOP = { original: bytes('67C8'), overtime: bytes('4E71') }
// What comes before it: cmpi.w #3,(gsp).w; bne.w; tst.w (OptPlayMode).w.
const EOP_BEFORE = bytes('0C78 0003 C466 6600 0008 4A78 D048')

// Or a shootout, as the game's own Shootout mode plays one. With .eop's
// branch gone as above, PeriodOver's move.w #4,(gsp).w becomes a call: in a
// tied game it turns the shootout on as SetupStart does for Shootout mode
// (gmode2 bit 0, ClearShootout, both teams' Create_HotCold_Table) and marks
// it the editor's ($FFF082, free RAM on every league ROM, Match Viewer);
// gsp stays 3, so the tie test sends the game on to the intermission and
// StartPer, which plays it as a shootout. Not tied, gsp still becomes 4 at
// that test. A shootout already on is left as it is. Two things Match Viewer
// found in the game: the overtime's ends are kept unless gmode's gmdir (bit
// 1) is cleared, and Goal's shootout test then throws out every goal; and a
// shootout goal also goes through Goal's ordinary path, into the score, the
// scorer's and goalie's stats, the goals by period and the scoring summary.
// So both team structs (all of those are in them, $364 bytes each), the
// scoring summary's length and the plus-minus log's length word ($FFDEF4,
// which the plus-minus hack's log starts with) are kept from $FFF084, to be
// put back at the end. Then both teams are given six players on the ice
// (tmap, team struct +$24, as restoreteams sets it) and an empty penalty box
// (each tmpdst, +$66, of 0 or more becomes $FFFE, the bench, and the box
// list at +$9A ends at once): with a team a man short or a player in the box
// when it began, an attempt crashed (an address error in setplayer or at
// $12E20, Match Viewer, 2026-11-20).
//   move.w (HmGoals).w,d0; cmp.w (AwGoals).w,d0; bne.s .x
//   btst #0,(gmode2).w; bne.s .x; bset #0,(gmode2).w; st ($F082).w
//   movem.l d0-d7/a0-a6,-(sp)
//   lea (tmstruct).w,a0; lea ($F084).w,a1; move.w #$1B1,d0; .l move.l (a0)+,(a1)+; dbf d0,.l
//   move.w (ScoreSumbytes).w,(a1); move.w ($DEF4).w,($F74E).w
//   move.w #6,(tmstruct+tmap).w; move.w #6,(awtmstruct+tmap).w
//   lea (tmstruct).w,a0; moveq #1,d1; .team moveq #25,d0; lea tmpdst(a0),a1
//   .p tst.w (a1)+; bmi.s .n; move.w #$FFFE,-2(a1); .n dbf d0,.p; st $9A(a0); lea tmsize(a0),a0; dbf d1,.team
//   bclr #1,(gmode).w; jsr ClearShootout
//   lea (tmstruct).w,a0; jsr Create_HotCold_Table; lea (awtmstruct).w,a0; jsr Create_HotCold_Table
//   movem.l (sp)+,d0-d7/a0-a6; .x rts
// (The two bne to .x are bne.w.)
const SHOOTOUT_START = bytes(
  '3038 C6DA B078 CA3E 6600 008C 0838 0000 C2FA 6600 0082 08F8 0000 C2FA 50F8 F082 48E7 FFFE 41F8 C6CE 43F8 F084 303C 01B1 22D8 51C8 FFFC 32B8 C472 31F8 DEF4 F74E 31FC 0006 C6F2 31FC 0006 CA56 41F8 C6CE 7201 7019 43E8 0066 4A59 6B06 337C FFFE FFFE 51C8 FFF4 50E8 009A 41E8 0364 51C9 FFE2 08B8 0001 C2EA 4EB9 000F C47C 41F8 C6CE 4EB9 000F 70A2 41F8 CA32 4EB9 000F 70A2 4CDF 7FFF 4E75',
)
// NOSE4Web's earlier versions, recognised and replaced by the above whenever the hacks are applied: the first (to 20
// November 2026), with neither; the second (11b5e39, 20 November), with the six players but not the empty box.
const SHOOTOUT_START_FIRST = bytes(
  '3038 C6DA B078 CA3E 6656 0838 0000 C2FA 664E 08F8 0000 C2FA 50F8 F082 48E7 FFFE 41F8 C6CE 43F8 F084 303C 01B1 22D8 51C8 FFFC 32B8 C472 31F8 DEF4 F74E 08B8 0001 C2EA 4EB9 000F C47C 41F8 C6CE 4EB9 000F 70A2 41F8 CA32 4EB9 000F 70A2 4CDF 7FFF 4E75',
)
const SHOOTOUT_START_SECOND = bytes(
  '3038 C6DA B078 CA3E 6662 0838 0000 C2FA 665A 08F8 0000 C2FA 50F8 F082 48E7 FFFE 41F8 C6CE 43F8 F084 303C 01B1 22D8 51C8 FFFC 32B8 C472 31F8 DEF4 F74E 31FC 0006 C6F2 31FC 0006 CA56 08B8 0001 C2EA 4EB9 000F C47C 41F8 C6CE 4EB9 000F 70A2 41F8 CA32 4EB9 000F 70A2 4CDF 7FFF 4E75',
)
const SHOOTOUT_STARTS = [SHOOTOUT_START, SHOOTOUT_START_FIRST, SHOOTOUT_START_SECOND]
// Where the shootout's start code is, if `at` calls it (through hook or the period-3 code), and which version.
function startCode(rom: Uint8Array, start: number): Uint8Array | undefined {
  return SHOOTOUT_STARTS.find((code) => start + code.length <= rom.length && is(rom, start, code))
}
function startHooked(rom: Uint8Array): { start: number; code: Uint8Array } | null {
  for (const code of SHOOTOUT_STARTS) {
    const start = hooked(rom, SHOOTOUT_START_HOOK, code)
    if (start !== null) return { start, code }
  }
  return null
}
// When the shootout is won, NextShooter jumps to ExitToOpening, back to the
// title as Shootout mode does. For the editor's shootout that jump becomes a
// call to the code below. Its shootout is told from Shootout mode's by the
// mark and by gsp: 3 for it, 0 in Shootout mode, so that a mark left set (by a
// reset during a shootout; nothing clears that RAM) never changes Shootout
// mode. Then: the team structs, scoring summary and plus-minus log as they
// were before the shootout, the winners' score one more, the shootout's gmode2 bits (0, 1
// and 3; a byte, as the game's btst and bset use it) cleared, gsp 4, and on
// to the end of the game as PeriodOver goes there (forceblack, PeriodOver_sp:
// the scores, the intermission, GameOver).
//   addq.l #4,sp; tst.b ($F082).w; beq.s .title; cmpi.w #3,(gsp).w; beq.s .ours; .title jmp ExitToOpening
//   .ours sf ($F082).w; lea ($F084).w,a0; lea (tmstruct).w,a1; move.w #$1B1,d0; .l move.l (a0)+,(a1)+; dbf d0,.l
//   move.w (a0),(ScoreSumbytes).w; move.w ($F74E).w,($DEF4).w
//   move.w (homeshootgoals).w,d0; cmp.w (awayshootgoals).w,d0; bgt.s .home
//   addq.w #1,(AwGoals).w; bra.s .done; .home addq.w #1,(HmGoals).w
//   .done andi.b #$F4,(gmode2).w; move.w #4,(gsp).w; jsr forceblack; jmp PeriodOver_sp
const SHOOTOUT_END_HOOK: Hook = { at: 0xfc4ca, original: bytes('4EF9 0001 72E4') }
const SHOOTOUT_END_BEFORE = bytes('0838 0003 C2FA 6700 0008')
const SHOOTOUT_END = bytes(
  '588F 4A38 F082 6708 0C78 0003 C466 6706 4EF9 0001 72E4 51F8 F082 41F8 F084 43F8 C6CE 303C 01B1 22D8 51C8 FFFC 31D0 C472 31F8 F74E DEF4 3038 D574 B078 D576 6E06 5278 CA3E 6004 5278 C6DA 0238 00F4 C2FA 31FC 0004 C466 4EB9 0001 0F32 4EF9 0001 7278',
)
const SHOOTOUT_START_HOOK: Hook = { at: TIES_AT, original: TIES.original }

// Or the shootout straight after period 3, with no overtime. PeriodOver's tie
// test (.1: move.w (HmGoals).w,d0; sub.w (AwGoals).w,d0, then beq to play on)
// runs after every period; it becomes a call to code that, in the regular
// season (OptPlayMode 0) with period 3 just over (gsp 3), first runs the
// shootout's start code above, then does the same test, so the beq that
// follows sees its result. The start code itself checks the score is tied.
// Overtime then never comes, so .eop and the move after overtime stay as
// they are; the end code is the same.
//   tst.w (OptPlayMode).w; bne.s .t; cmpi.w #3,(gsp).w; bne.s .t; jsr start
//   .t move.w (HmGoals).w,d0; sub.w (AwGoals).w,d0; rts
const TIE_TEST_HOOK: Hook = { at: 0x17262, original: bytes('3038 C6DA 9078 CA3E') }
const hex8 = (value: number) => value.toString(16).padStart(8, '0')
const nowCode = (start: number) =>
  bytes(`4A78 D048 660E 0C78 0003 C466 6606 4EB9 ${hex8(start)} 3038 C6DA 9078 CA3E 4E75`)
const NOW_JSR_AT = 16
const NOW_LENGTH = 30
// Where the tie test calls code for the shootout after period 3, and where that code's start code is.
function nowHooked(rom: Uint8Array): { at: number; start: number; code: Uint8Array } | null {
  if (readU16(rom, TIE_TEST_HOOK.at) !== OP_JSR || readU16(rom, TIE_TEST_HOOK.at + 6) !== OP_NOP) return null
  const at = readU32(rom, TIE_TEST_HOOK.at + 2)
  if (at + NOW_LENGTH > rom.length) return null
  const start = readU32(rom, at + NOW_JSR_AT)
  const code = startCode(rom, start)
  if (!is(rom, at, nowCode(start)) || code === undefined) return null
  return { at, start, code }
}
// Whether this ROM has an earlier version of the season shootout (it reads as on, and the current one goes in
// whenever the hacks are applied).
export function shootoutOutdated(rom: Uint8Array): boolean {
  const code = nowHooked(rom)?.code ?? startHooked(rom)?.code
  return code !== undefined && code !== SHOOTOUT_START
}

const seasonTies: Part<SeasonTies> = {
  detect(rom) {
    if (!is(rom, TIES_AT - TIES_BEFORE.length, TIES_BEFORE) || !is(rom, EOP_AT - EOP_BEFORE.length, EOP_BEFORE)) return undefined
    if (!is(rom, SHOOTOUT_END_HOOK.at - SHOOTOUT_END_BEFORE.length, SHOOTOUT_END_BEFORE)) return undefined
    const eop = is(rom, EOP_AT, EOP.original) ? 'tie' : is(rom, EOP_AT, EOP.overtime) ? 'overtime' : undefined
    const endOriginal = is(rom, SHOOTOUT_END_HOOK.at, SHOOTOUT_END_HOOK.original)
    const now = nowHooked(rom)
    if (now !== null) {
      return hooked(rom, SHOOTOUT_END_HOOK, SHOOTOUT_END) !== null && eop === 'tie' && is(rom, TIES_AT, TIES.original) ? 'shootoutNow' : undefined
    }
    if (!is(rom, TIE_TEST_HOOK.at, TIE_TEST_HOOK.original)) return undefined
    if (startHooked(rom) !== null && hooked(rom, SHOOTOUT_END_HOOK, SHOOTOUT_END) !== null) {
      return eop === 'overtime' ? 'shootout' : undefined
    }
    if (!endOriginal) return undefined
    if (is(rom, TIES_AT, TIES.original)) return eop === 'tie' ? 'tie' : undefined
    return is(rom, TIES_AT, TIES.overtime) && eop ? 'overtime' : undefined
  },
  remove(rom) {
    const now = nowHooked(rom)
    if (now !== null) {
      erase(rom, now.at, NOW_LENGTH)
      erase(rom, now.start, now.code.length)
      rom.set(TIE_TEST_HOOK.original, TIE_TEST_HOOK.at)
    }
    const hookedStart = startHooked(rom)
    const start = hookedStart?.start ?? null
    if (hookedStart !== null) erase(rom, hookedStart.start, hookedStart.code.length)
    const end = hooked(rom, SHOOTOUT_END_HOOK, SHOOTOUT_END)
    if (end !== null) {
      erase(rom, end, SHOOTOUT_END.length)
      rom.set(SHOOTOUT_END_HOOK.original, SHOOTOUT_END_HOOK.at)
    }
    if (start !== null || is(rom, TIES_AT, TIES.overtime)) rom.set(TIES.original, TIES_AT)
    if (is(rom, EOP_AT, EOP.overtime)) rom.set(EOP.original, EOP_AT)
  },
  apply(work, value) {
    if (value === 'tie') return
    if (value === 'shootoutNow') {
      const start = place(work, SHOOTOUT_START)
      hook(work, TIE_TEST_HOOK, nowCode(start))
      hook(work, SHOOTOUT_END_HOOK, SHOOTOUT_END)
      return
    }
    work.rom.set(EOP.overtime, EOP_AT)
    if (value === 'overtime') {
      work.rom.set(TIES.overtime, TIES_AT)
      return
    }
    hook(work, SHOOTOUT_START_HOOK, SHOOTOUT_START)
    hook(work, SHOOTOUT_END_HOOK, SHOOTOUT_END)
  },
}

// ------------------------------------------------------- energy lost to hits
// A community idea, read from the code by Match Viewer: a skater knocked
// down loses energy, and one caught by a hold or hook loses some too, with
// line changes On only (OptLine 0 and not Auto's full-energy flag, sflags7
// bit 4), as the game's own drain. Energy runs from 0 to $1000; a burst
// costs $CC. FallDown's .cont2 ($14116, a real fall, past the stumble test,
// each pair once) has tst.w position(a3) / beq.w .chkpos: those 8 bytes
// become jsr / nop to code that, for a skater (position(a2) not 0) knocked
// down by a player (SCnum(a3) 11 or less: not the puck), takes the amount
// off with getpde and setpde, registers kept, then makes the same test and
// returns to .chkpos ($14150) for a goalie hitter. holdcheck's move.w
// #SPAflail,d1 / bsr.w SetSPA ($13F5C), the moment a hold catches a3 (once
// a hold: a3 is then locked), becomes jsr / nop to code that takes its
// amount off a3, then sets the flail and goes on to SetSPA.
export type Asm = (string | { label: string } | { branch: number; to: string })[]
// Machine code from hex and short branches (forward or back) to labels in it.
export function assemble(parts: Asm): Uint8Array {
  const sizes = parts.map((part) => (typeof part === 'string' ? bytes(part).length : 'label' in part ? 0 : 2))
  const labels: Record<string, number> = {}
  let at = 0
  parts.forEach((part, i) => {
    if (typeof part !== 'string' && 'label' in part) labels[part.label] = at
    at += sizes[i]
  })
  const out = new Uint8Array(at)
  at = 0
  parts.forEach((part, i) => {
    if (typeof part === 'string') out.set(bytes(part), at)
    else if ('branch' in part) {
      const distance = labels[part.to] - (at + 2)
      if (distance === 0 || distance < -128 || distance > 127) throw new Error(`A short branch to ${part.to} cannot reach it.`)
      out.set([part.branch, distance & 0xff], at)
    }
    at += sizes[i]
  })
  return out
}
const BEQ = 0x67
const BNE = 0x66
const BGT = 0x6e
const BCC = 0x64
const BLS = 0x63

const HIT_HOOK: Hook = { at: 0x14116, original: bytes('4A6B 0034 6700 0034') }
const hex4 = (value: number) => value.toString(16).padStart(4, '0')
const hex2 = (value: number) => value.toString(16).padStart(2, '0')
// Nothing is taken after the whistle: btst #0,gmode ($C2EA), set while the clock is stopped, as the injury roll tests it.
const CLOCK_STOPPED = '0838 0000 C2EA'
const hitCode = (amount: number) =>
  assemble([
    CLOCK_STOPPED,
    { branch: BNE, to: 'done' },
    '4A78 D058',
    { branch: BNE, to: 'done' },
    '0838 0004 C2FC',
    { branch: BNE, to: 'done' },
    '4A6A 0034',
    { branch: BEQ, to: 'done' },
    '0C6B 000B 0052',
    { branch: BGT, to: 'done' },
    `48E7 E0F0 264A 4EB9 0001 575A 0440 ${hex4(amount)} 4EB9 0001 577A 4CDF 0F07`,
    { label: 'done' },
    '4A6B 0034',
    { branch: BNE, to: 'return' },
    '2EBC 0001 4150',
    { label: 'return' },
    '4E75',
  ])
const valueAt = (code: (value: number) => Uint8Array) => code(0x1234).findIndex((byte, i, all) => byte === 0x12 && all[i + 1] === 0x34)
const HIT_VALUE_AT = valueAt(hitCode)
// NOSE4Web's first version (3180527, played by Match Viewer), which took energy after the whistle too:
// recognised, and replaced whenever the hacks are put in again.
const firstHitCode = (amount: number) =>
  bytes(
    `4A78 D058 6630 0838 0004 C2FC 6628 4A6A 0034 6722 0C6B 000B 0052 6E1A 48E7 E0F0 264A 4EB9 0001 575A 0440 ${hex4(amount)} 4EB9 0001 577A 4CDF 0F07 4A6B 0034 6606 2EBC 0001 4150 4E75`,
  )
const FIRST_HIT_VALUE_AT = 42
const HOLD_HOOK: Hook = { at: 0x13f5c, original: bytes('323C 0CF4 6100 C7D8') }
const holdCode = (amount: number) =>
  assemble([
    CLOCK_STOPPED,
    { branch: BNE, to: 'flail' },
    '4A78 D058',
    { branch: BNE, to: 'flail' },
    '0838 0004 C2FC',
    { branch: BNE, to: 'flail' },
    `48E7 E0F0 4EB9 0001 575A 0440 ${hex4(amount)} 4EB9 0001 577A 4CDF 0F07`,
    { label: 'flail' },
    '323C 0CF4 4EF9 0001 073A',
  ])
const HOLD_VALUE_AT = valueAt(holdCode)
const firstHoldCode = (amount: number) =>
  bytes(`4A78 D058 6620 0838 0004 C2FC 6618 48E7 E0F0 4EB9 0001 575A 0440 ${hex4(amount)} 4EB9 0001 577A 4CDF 0F07 323C 0CF4 4EF9 0001 073A`)
const FIRST_HOLD_VALUE_AT = 26
// The recommended amounts: a burst's cost for a knockdown (5% of full, about 25 game seconds of skating
// on the Genesis), half that for a hold. Match Viewer measured half as much as too small to notice (under
// 4% more tiring in a game); up to a quarter of full energy for a league that wants hits to wear players down.
export const RECOMMENDED_HIT_ENERGY = 204
// Energy lost only to hits, as a league asked: skating and bursts cost nothing, a knockdown a third of
// full energy (three empty a skater), a hold half that. Match Viewer measured an average skater's top
// speed at 2/3, 1/3 and no energy as 13%, 26% and 35% below full.
export const HITS_ONLY = { noSkatingDrain: true, burstEnergy: 0, hitEnergy: 1365, holdEnergy: 683 } as const
export const RECOMMENDED_HOLD_ENERGY = 102
export const FULL_ENERGY = 0x1000

// A part whose hook calls code holding one amount: this version's code first, then earlier ones it recognises.
type AmountCode = [code: (amount: number) => Uint8Array, valueAt: number]
function amountPart(at: Hook, versions: AmountCode[]): Part<number> {
  const [code] = versions[0]
  const target = (rom: Uint8Array): { to: number; value: number; length: number } | null => {
    if (readU16(rom, at.at) !== OP_JSR || readU16(rom, at.at + 6) !== OP_NOP) return null
    const to = readU32(rom, at.at + 2)
    for (const [version, valueAt] of versions) {
      const length = version(0).length
      if (to + length > rom.length) continue
      const value = readU16(rom, to + valueAt)
      if (is(rom, to, version(value))) return { to, value, length }
    }
    return null
  }
  return {
    detect(rom) {
      if (is(rom, at.at, at.original)) return 0
      return target(rom)?.value
    },
    remove(rom) {
      const found = target(rom)
      if (found === null) return
      erase(rom, found.to, found.length)
      rom.set(at.original, at.at)
    },
    apply(work, value) {
      if (value > 0) hook(work, at, code(value))
    },
  }
}
const holdEnergy = amountPart(HOLD_HOOK, [
  [holdCode, HOLD_VALUE_AT],
  [firstHoldCode, FIRST_HOLD_VALUE_AT],
])

// ------------------------------------------------ injury risk from knockdowns
// The other half of the community idea, from Match Viewer's reading: each
// knockdown a skater takes raises their chance of being injured by a later
// hit, a little, up to a cap, and the count halves at every intermission.
// An injury can only come from the few hits the original game already lets
// injure (a carrier falling back while facing straight up or down the ice),
// where FallDown rolls 0 to 159 against the hit's impact ($14428: move.l
// #$A0,d0 / bsr randomd0 / cmp.w impact(a2),d0 / bgt.w .22): the bonus is
// added to the impact there, so the chance rises by about bonus / 160.
// - The counts: a byte a player, 32 a team, at $FFF000 (free in every
//   recorded game, below the stack and above the plus-minus log at $FFDEF4).
// - Counting: the knockdown hook at .cont2 also adds 1 for the skater
//   knocked down (to at most 255), whatever the line changes.
// - The roll: its 8 bytes become jsr / nop to code that adds count x bonus,
//   capped, to impact before the same compare, and returns to .22 ($14494)
//   for no injury.
// - Each game: StartGame's jsr clearTeamStats ($778C) goes through code that
//   clears the counts first.
// - Each intermission: PeriodOver's addq #1,gsp / bchg #gmdir,gmode ($17236)
//   become jsr / nop to code that halves every count, then does them.
// a0 = the count of player a2: $FFF000, plus 32 for the away team, plus their roster number (d1 used).
const COUNT_OF_A2: Asm = ['7200 122A 0066 082A 0006 0062', { branch: BEQ, to: 'home' }, '0641 0020', { label: 'home' }, '41F8 F000 D0C1']

// The knockdown hook's code when it counts: the energy part only for an amount; nothing after the whistle.
const countingHitCode = (amount: number) =>
  assemble([
    '48E7 E0F0',
    CLOCK_STOPPED,
    { branch: BNE, to: 'done' },
    '4A6A 0034',
    { branch: BEQ, to: 'done' },
    '0C6B 000B 0052',
    { branch: BGT, to: 'done' },
    ...COUNT_OF_A2,
    '5210',
    { branch: BCC, to: 'counted' },
    '5310',
    { label: 'counted' },
    ...(amount > 0
      ? ['4A78 D058', { branch: BNE, to: 'done' }, '0838 0004 C2FC', { branch: BNE, to: 'done' }, `264A 4EB9 0001 575A 0440 ${hex4(amount)} 4EB9 0001 577A`]
      : []),
    { label: 'done' },
    '4CDF 0F07 4A6B 0034',
    { branch: BNE, to: 'return' },
    '2EBC 0001 4150',
    { label: 'return' },
    '4E75',
  ])
const COUNTING_VALUE_AT = valueAt(countingHitCode)
// The first counting version (0f3e827, played by Match Viewer), which counted knockdowns after the whistle too.
const firstCountingHitCode = (amount: number) =>
  assemble([
    '48E7 E0F0 4A6A 0034',
    { branch: BEQ, to: 'done' },
    '0C6B 000B 0052',
    { branch: BGT, to: 'done' },
    ...COUNT_OF_A2,
    '5210',
    { branch: BCC, to: 'counted' },
    '5310',
    { label: 'counted' },
    ...(amount > 0
      ? ['4A78 D058', { branch: BNE, to: 'done' }, '0838 0004 C2FC', { branch: BNE, to: 'done' }, `264A 4EB9 0001 575A 0440 ${hex4(amount)} 4EB9 0001 577A`]
      : []),
    { label: 'done' },
    '4CDF 0F07 4A6B 0034',
    { branch: BNE, to: 'return' },
    '2EBC 0001 4150',
    { label: 'return' },
    '4E75',
  ])
const FIRST_COUNTING_VALUE_AT = valueAt(firstCountingHitCode)

// The knockdown hook: the energy amount, and whether it counts.
interface HitHook {
  energy: number
  counting: boolean
}
const hitTarget = (rom: Uint8Array) => {
  if (readU16(rom, HIT_HOOK.at) !== OP_JSR || readU16(rom, HIT_HOOK.at + 6) !== OP_NOP) return null
  const to = readU32(rom, HIT_HOOK.at + 2)
  return to < rom.length ? to : null
}
function readHitHook(rom: Uint8Array): (HitHook & { length: number }) | null {
  const to = hitTarget(rom)
  if (to === null) return null
  const energy = (at: number) => (at + 2 <= rom.length ? readU16(rom, to + at) : 0)
  const candidates: [Uint8Array, HitHook][] = [
    [hitCode(energy(HIT_VALUE_AT)), { energy: energy(HIT_VALUE_AT), counting: false }],
    [countingHitCode(0), { energy: 0, counting: true }],
    [countingHitCode(energy(COUNTING_VALUE_AT)), { energy: energy(COUNTING_VALUE_AT), counting: true }],
    [firstHitCode(energy(FIRST_HIT_VALUE_AT)), { energy: energy(FIRST_HIT_VALUE_AT), counting: false }],
    [firstCountingHitCode(0), { energy: 0, counting: true }],
    [firstCountingHitCode(energy(FIRST_COUNTING_VALUE_AT)), { energy: energy(FIRST_COUNTING_VALUE_AT), counting: true }],
  ]
  for (const [code, value] of candidates) if (is(rom, to, code)) return { ...value, length: code.length }
  return null
}
const hitHook: Part<HitHook> = {
  detect(rom) {
    if (is(rom, HIT_HOOK.at, HIT_HOOK.original)) return { energy: 0, counting: false }
    const found = readHitHook(rom)
    return found ? { energy: found.energy, counting: found.counting } : undefined
  },
  remove(rom) {
    const found = readHitHook(rom)
    if (!found) return
    erase(rom, hitTarget(rom)!, found.length)
    rom.set(HIT_HOOK.original, HIT_HOOK.at)
  },
  apply(work, value) {
    if (value.counting) hook(work, HIT_HOOK, countingHitCode(value.energy))
    else if (value.energy > 0) hook(work, HIT_HOOK, hitCode(value.energy))
  },
}

const ROLL_HOOK: Hook = { at: 0x14432, original: bytes('B06A 0032 6E00 005C') }
const rollCode = (bonus: number, cap: number) =>
  assemble([
    '48E7 6080',
    ...COUNT_OF_A2,
    `7400 1410 C4FC ${hex4(bonus)} 0C42 ${hex4(cap)}`,
    { branch: BLS, to: 'capped' },
    `343C ${hex4(cap)}`,
    { label: 'capped' },
    'D46A 0032 B042 4CDF 0106',
    { branch: BGT, to: 'safe' },
    '4E75',
    { label: 'safe' },
    '2EBC 0001 4494 4E75',
  ])
const ROLL_BONUS_AT = rollCode(0x1234, 0).findIndex((byte, i, all) => byte === 0x12 && all[i + 1] === 0x34)
const ROLL_CAP_AT = rollCode(0, 0x1234).findIndex((byte, i, all) => byte === 0x12 && all[i + 1] === 0x34)
const GAME_HOOK: Hook = { at: 0x778c, original: bytes('4EB9 0001 7102') }
const GAME_CODE = bytes('48E7 8080 41F8 F000 703F 4218 51C8 FFFC 4CDF 0101 4EF9 0001 7102')
const PERIOD_HOOK: Hook = { at: 0x17236, original: bytes('5278 C466 0878 0001 C2EA') }
const PERIOD_CODE = bytes('48E7 C080 41F8 F000 703F 1210 E209 10C1 51C8 FFF8 4CDF 0103 5278 C466 0878 0001 C2EA 4E75')
// The recommended bonus and cap, for the effect the commissioner chose from Match Viewer's estimates over 26
// recorded league games: about 30% more injuries a game, the most-hit skaters about 1.4 times as likely to be
// hurt. A knockdown is counted before its own injury roll, so the first already adds the bonus; with that,
// Match Viewer puts +5 impact a knockdown, at most +25, at +27% and 1.33 times (+10 / 50, chosen first, at
// +54% and 1.66); +2 / 10 was too little to notice.
export const RECOMMENDED_INJURY_BONUS = 5
export const RECOMMENDED_INJURY_CAP = 25

interface InjuryRisk {
  bonus: number
  cap: number
}
const rollTarget = (rom: Uint8Array) => {
  if (readU16(rom, ROLL_HOOK.at) !== OP_JSR || readU16(rom, ROLL_HOOK.at + 6) !== OP_NOP) return null
  const to = readU32(rom, ROLL_HOOK.at + 2)
  if (to + ROLL_CAP_AT + 2 > rom.length) return null
  return is(rom, to, rollCode(readU16(rom, to + ROLL_BONUS_AT), readU16(rom, to + ROLL_CAP_AT))) ? to : null
}
const injuryRisk: Part<InjuryRisk> = {
  detect(rom) {
    const plain = [ROLL_HOOK, GAME_HOOK, PERIOD_HOOK].map((each) => is(rom, each.at, each.original))
    if (plain.every(Boolean)) return { bonus: 0, cap: NO_HACKS.injuryCap }
    const roll = rollTarget(rom)
    if (roll === null || hooked(rom, GAME_HOOK, GAME_CODE) === null || hooked(rom, PERIOD_HOOK, PERIOD_CODE) === null) return undefined
    return { bonus: readU16(rom, roll + ROLL_BONUS_AT), cap: readU16(rom, roll + ROLL_CAP_AT) }
  },
  remove(rom) {
    const roll = rollTarget(rom)
    const game = hooked(rom, GAME_HOOK, GAME_CODE)
    const period = hooked(rom, PERIOD_HOOK, PERIOD_CODE)
    if (roll === null || game === null || period === null) return
    erase(rom, roll, rollCode(0, 0).length)
    erase(rom, game, GAME_CODE.length)
    erase(rom, period, PERIOD_CODE.length)
    for (const each of [ROLL_HOOK, GAME_HOOK, PERIOD_HOOK]) rom.set(each.original, each.at)
  },
  apply(work, value) {
    if (value.bonus <= 0) return
    hook(work, ROLL_HOOK, rollCode(value.bonus, value.cap))
    hook(work, GAME_HOOK, GAME_CODE)
    hook(work, PERIOD_HOOK, PERIOD_CODE)
  },
}

// ------------------------------------------------- any skater at any position
// As the SNES hack from NHL94SNESVault, read from the code by Match Viewer.
// SelectLinePlayer lists the forwards for slots 3 to 5 and the defencemen
// for 1 and 2 by branching on the slot (cmp.w #2,d2 / bgt.w .n / add.w
// d0,d1 at $83A2); with the bgt and the add gone, every slot lists every
// skater, from the first after the goalies. SetLineSlot already swaps a
// player picked from elsewhere on the line. Lines saved from the editor's
// exit menu keep each slot as a nibble counted from the first forward or
// defenceman, which a defenceman at forward overflows, and the save block
// around them is full (the playoff state and totals follow), so a byte a
// slot, counted from the first skater, goes in 34 bytes of save RAM at
// $1EC0 that no ROM uses (the original's own blocks end at $E20; a scan of
// the league ROMs found none other), with the team + 1 first, built at
// $FFF040:
// - EncodeTeamLines ($8928) writes the old block as before (WriteLineData
//   keeps the playoffs; the editor's exit offers Load by its team byte), with
//   each slot's nibble where the player fits it (a forward at forward, a
//   defenceman at defence) and the first forward or defenceman where they
//   doesn't, so a ROM without the hack loads lines that fit exactly and never
//   a player who isn't there; then the new block (WriteSRAM,
//   MakeSRAMChecksum). Its first version wrote only the team byte there.
// - DecodeTeamLines ($88C8) reads the new block (ReadSRAM) and, if it is the
//   same team's, puts each slot's player in with SetLineSlot; lines saved
//   before the hack go through the original code.
// Both are menu handlers: their first 8 bytes become jsr / nop to code that
// drops the jsr's return and returns to the menu itself.
const SELECT_AT = 0x83a4
const SELECT = { original: bytes('6E00 000A D240'), hacked: bytes('4E71 4E71 4E71') }
const ENCODE_HOOK: Hook = { at: 0x8928, original: bytes('48E7 F8F0 307C D076') }
const ENCODE_CODE = assemble([
  // movem.l d0-d5/a0-a4,-(sp); the team + 1 to both blocks (a4 = the old one's nibbles, a0 = the new one's bytes)
  '588F 48E7 FCF8 302A 0028 5240 387C D076 18C0 41F8 F040 10C0',
  // a1 = the lines, d1 = goalies (GetGoalieCount), d5 = forwards (GetForwardCount), a3 = AttributeOffsetTbl
  '43EA 016A 4EB9 0000 9F40 3200 4EB9 0000 9F7E 3A00 267C 0000 898A 4242 4244',
  { label: 'next' },
  '141B',
  { branch: 0x6b, to: 'done' },
  // d3 = the player counted from the first skater, to the new block
  '1631 2000 5303 9601 10C3 0242 0007 0C42 0002',
  { branch: 0x6e, to: 'forward' },
  // a defence slot: counted from the first defenceman, or 0 for a forward
  '9605',
  { branch: 0x64, to: 'pack' },
  '7600',
  { branch: 0x60, to: 'pack' },
  { label: 'forward' },
  // a forward slot: as it is for a forward, or 0 for a defenceman
  'B605',
  { branch: 0x65, to: 'pack' },
  '7600',
  { label: 'pack' },
  // low nibble, then high nibble and the next byte, as the original
  '0844 0000',
  { branch: 0x66, to: 'high' },
  '1883',
  { branch: 0x60, to: 'next' },
  { label: 'high' },
  'E903 871C',
  { branch: 0x60, to: 'next' },
  { label: 'done' },
  '4EB9 000F E696 203C 0000 1EC0 7222 41F8 F040 4EB9 0001 A1E4 4EB9 0001 A206 4CDF 1F3F 4E75',
])
// The first version (b2606c6), which left the old block's nibbles as they were.
const FIRST_ENCODE_CODE = assemble([
  '588F 48E7 F8F0 307C D076 302A 0028 5240 1080 4EB9 000F E696',
  '41F8 F040 10C0 43EA 016A 4EB9 0000 9F40 3200 267C 0000 898A 4242',
  { label: 'next' },
  '141B',
  { branch: 0x6b, to: 'done' },
  '1631 2000 5303 9601 10C3',
  { branch: 0x60, to: 'next' },
  { label: 'done' },
  '203C 0000 1EC0 7222 41F8 F040 4EB9 0001 A1E4 4EB9 0001 A206 4CDF 0F1F 4E75',
])
// Where the encode routine is, and how long, in either version.
function encodeAt(rom: Uint8Array): { at: number; length: number } | null {
  for (const code of [ENCODE_CODE, FIRST_ENCODE_CODE]) {
    const at = hooked(rom, ENCODE_HOOK, code)
    if (at !== null) return { at, length: code.length }
  }
  return null
}
const DECODE_HOOK: Hook = { at: 0x88c8, original: bytes('48E7 F890 307C D076') }
const DECODE_CODE = assemble([
  '588F 48E7 F890 203C 0000 1EC0 7222 41F8 F040 4EB9 0001 A244 1038 F040 B038 D076',
  { branch: BEQ, to: 'ours' },
  '307C D076 4EF9 0000 88D0',
  { label: 'ours' },
  '41F8 F041 4EB9 0000 9F40 3200 267C 0000 898A 4242',
  { label: 'next' },
  '1413',
  { branch: 0x6b, to: 'done' },
  '7000 1018 D041 5240 141B 4EB9 0000 8898',
  { branch: 0x60, to: 'next' },
  { label: 'done' },
  '4CDF 091F 4E75',
])
const anyPosition: Part<boolean> = {
  detect(rom) {
    const plain = is(rom, SELECT_AT, SELECT.original) && is(rom, ENCODE_HOOK.at, ENCODE_HOOK.original) && is(rom, DECODE_HOOK.at, DECODE_HOOK.original)
    if (plain) return false
    return is(rom, SELECT_AT, SELECT.hacked) && encodeAt(rom) !== null && hooked(rom, DECODE_HOOK, DECODE_CODE) !== null ? true : undefined
  },
  remove(rom) {
    const encode = encodeAt(rom)
    const decode = hooked(rom, DECODE_HOOK, DECODE_CODE)
    if (!is(rom, SELECT_AT, SELECT.hacked) || encode === null || decode === null) return
    erase(rom, encode.at, encode.length)
    erase(rom, decode, DECODE_CODE.length)
    rom.set(SELECT.original, SELECT_AT)
    rom.set(ENCODE_HOOK.original, ENCODE_HOOK.at)
    rom.set(DECODE_HOOK.original, DECODE_HOOK.at)
  },
  apply(work, value) {
    if (!value) return
    hook(work, ENCODE_HOOK, ENCODE_CODE)
    hook(work, DECODE_HOOK, DECODE_CODE)
    work.rom.set(SELECT.hacked, SELECT_AT)
  },
}

// ------------------------------------------------------ plus-minus statistic
// Keeps each player's plus-minus where a save state can be read for it. The
// game shows nothing of it. The memory it uses is cleared before each game.
// From smozROM: each goal adds a 14-byte entry at $FFDEF6 (length in bytes at
// $FFDEF4): a flag byte, then the twelve roster places on the ice.
//
// smozROM's version clears the log in clearTeamStats, which an intermission
// highlight of another game calls too, and logs the highlight's goal, so the
// real game's goals before it were lost (Match Viewer, 2 of 11 games,
// 2026-11-25). NOSE4Web's logs no goal in a highlight (gmode's gmhl, bit 4 of
// $FFC2EA) and leaves the log alone when clearTeamStats is called from
// StartHL2 (its jsr at $135D2 returns to $135D8). Its clear is a call, for
// room: the two team structs (contiguous, $6C8 bytes from $FFC6CE), then the
// log, unless the caller's return address, past the two goalie words
// clearTeamStats keeps on the stack, is StartHL2's.

const PLUS_MINUS_HOOK: Hook = { at: 0x1494a, original: bytes('0678 001E B8A2') }
const SMOZ_PLUS_MINUS_CODE = bytes(
  '0678 001E B8A2 48E7 E0C0 0838 0005 C2F4 6700 0010 0838 0000 C2FA 6600 0006 08C0 0006 B4FC C6CE 6700 0006 08C0 0007 307C DEF6 3210 D0F8 DEF4 5E78 DEF4 5E78 DEF4 3210 10C0 5248 700B 327C B04A 323C 0080 343C FF10 B451 6600 000A 10FC 00FF 6000 0006 10E9 0066 D2C1 51C8 FFEA 4CDF 0307 4E75',
)
// The same, but first: btst #gmhl,(gmode).w / bne.w to its rts.
const PLUS_MINUS_REST = SMOZ_PLUS_MINUS_CODE.slice(6)
const PLUS_MINUS_CODE = Uint8Array.from([...bytes(`0678 001E B8A2 0838 0004 C2EA 6600 ${hex4(PLUS_MINUS_REST.length)}`), ...PLUS_MINUS_REST])
const CLEAR_AT = 0x17132
const CLEAR = {
  original: bytes('4CDF 0E00 203C 0000 0363 307C C6CE 4218 51C8 FFFC 307C CA32 303C 0363 4218 51C8 FFFC 48E7 0070'),
  smozRom: bytes('4CDF 0E00 203C 0000 06C7 307C C6CE 4218 51C8 FFFC 307C DEF4 3010 5440 4218 51C8 FFFC 48E7 0070'),
}
// NOSE4Web's: after the movem.l (sp)+,a1-a3, the two clears become a call.
const CLEAR_HOOK: Hook = { at: CLEAR_AT + 4, original: CLEAR.original.slice(4, 34) }
const CLEAR_CODE = bytes('303C 06C7 307C C6CE 4218 51C8 FFFC 0CAF 0001 35D8 0008 670E 307C DEF4 3010 5440 4218 51C8 FFFC 4E75')

const plusMinusCodes = (rom: Uint8Array) => ({
  now: hooked(rom, PLUS_MINUS_HOOK, PLUS_MINUS_CODE) !== null && hooked(rom, CLEAR_HOOK, CLEAR_CODE) !== null,
  smozRom: hooked(rom, PLUS_MINUS_HOOK, SMOZ_PLUS_MINUS_CODE) !== null && is(rom, CLEAR_AT, CLEAR.smozRom),
})
// Whether this ROM has smozROM's version (it reads as on, and NOSE4Web's goes in whenever the hacks are applied).
export const plusMinusOutdated = (rom: Uint8Array): boolean => plusMinusCodes(rom).smozRom

const plusMinus: Part<boolean> = {
  detect(rom) {
    if (is(rom, PLUS_MINUS_HOOK.at, PLUS_MINUS_HOOK.original) && is(rom, CLEAR_AT, CLEAR.original)) return false
    const { now, smozRom } = plusMinusCodes(rom)
    return now || smozRom ? true : undefined
  },
  remove(rom) {
    const { now, smozRom } = plusMinusCodes(rom)
    if (!now && !smozRom) return
    erase(rom, hooked(rom, PLUS_MINUS_HOOK, now ? PLUS_MINUS_CODE : SMOZ_PLUS_MINUS_CODE)!, (now ? PLUS_MINUS_CODE : SMOZ_PLUS_MINUS_CODE).length)
    if (now) erase(rom, hooked(rom, CLEAR_HOOK, CLEAR_CODE)!, CLEAR_CODE.length)
    rom.set(PLUS_MINUS_HOOK.original, PLUS_MINUS_HOOK.at)
    rom.set(CLEAR.original, CLEAR_AT)
  },
  apply(work, value) {
    if (!value) return
    if (work.smozRom) {
      hook(work, PLUS_MINUS_HOOK, SMOZ_PLUS_MINUS_CODE)
      work.rom.set(CLEAR.smozRom, CLEAR_AT)
      return
    }
    hook(work, PLUS_MINUS_HOOK, PLUS_MINUS_CODE)
    hook(work, CLEAR_HOOK, CLEAR_CODE)
  },
}

// ------------------------------------------------- rating scale and bonuses
// One routine works out the ratings shown in Edit Lines and on rosters, and
// the overall ratings. It is replaced whole for 0 to 15 ratings, and the
// bonus choices change instructions inside whichever version is there, so
// the two are handled together.

interface Ratings {
  wide: boolean
  bonuses: Bonuses
}

// How much a stored rating counts for on the ice: five times for 0 to 6, twice for 0 to 15.
const MULTIPLIER_AT = 0xf711c
const MULTIPLIER = { narrow: bytes('3F03 E543 D65F'), wide: bytes('4E71 E343 4E71') }

const ROUTINE_AT = 0xfa9f8
const ROUTINE = {
  narrow: bytes(
    '2F0E 4278 D6CE 4278 D6D0 2C7C 000F AB3C B8B9 0001 9420 6600 0008 2C7C 000F AB1C B8B9 0001 9582 6600 0008 2C7C 000F AB2C 206A 001E 49EA 01A2 4281 3200 E941 D9C1 D9FC 0000 0010 D0D0 D0D0 5048 51C8 FFFA 4240 4241 740F 4844 0504 6700 0092 3602 E24B 4443 1630 30FF 0802 0000 6700 0004 E84B 0243 000F B47C 000D 6600 0006 6000 0068 B47C 0006 6700 0060 48E7 0700 1A36 2000 4885 BA7C 0002 6700 0010 3F03 5545 D657 51CD FFFC E243 4A5F 4CDF 00E0 BDFC 000F AB3C 6700 001C 4442 3F07 1E34 20FF 4887 DF78 D6CE 5278 D6D0 3E1F 4442 6000 0018 3F03 E943 D657 D65F 4442 D634 20FF 6A00 0004 4203 4442 D043 0641 0064 51CA FF68 BDFC 000F AB3C 6700 001C 323C 0064 48E7 0300 3C38 D6CE 48C6 3E38 D6D0 8DC7 D046 4CDF 00C0 B041 6D00 0006 3200 5340 2C5F 4E75',
  ),
  wide: bytes(
    '48E7 0702 4278 D6CE 4278 D6D0 2C7C 000F AB3C B8B9 0001 9420 6600 0008 2C7C 000F AB1C B8B9 0001 9582 6600 0008 2C7C 000F AB2C 206A 001E 49EA 01A2 4281 3200 E941 D9C1 D9FC 0000 0010 D0D0 D0D0 5048 51C8 FFFA 4240 4241 740F 4844 0504 6700 0084 3602 E24B 4443 1630 30FF 0802 0000 6700 0004 E84B 0243 000F BDFC 000F AB3C 6600 0016 B47C 000D 6700 007C B47C 0006 6700 0074 6000 0034 1A36 2000 4885 3F03 5545 D657 51CD FFFC 4A5F BDFC 000F AB3C 6700 0018 4442 1E34 20FF 4887 DF78 D6CE 5278 D6D0 4442 6000 0016 3F03 E743 965F 4442 D634 20FF 6A00 0004 4203 4442 D043 0641 0064 51CA FF76 BDFC 000F AB3C 6700 001C E640 3C38 D6CE 48C6 3E38 D6D0 8DC7 D046 6000 0004 D043 323C 0064 B041 6D00 0006 3200 5340 4CDF 40E0 4E75 FFFF FFFF FFFF FFFF FFFF',
  ),
}
// How much each attribute counts towards a skater's overall rating, then a goalie's.
const FORMULA_AT = 0xfab1c
const FORMULA = {
  narrow: bytes('0202 0202 0406 0204 0204 0606 0402 0202 0202 0202 0202 0202 0909 0202 0902 0202 0202 0202 0202 0202 0202 0202 0202 0202'),
  wide: bytes('0206 0202 0606 0204 0806 060A 0804 0202 0808 0707 0202 0202 0A04 0202 0C02 0202 0202 0202 0202 0202 0202 0202 0202 0202'),
}
// Which attributes go into those: the 0 to 15 formulas add weight for skaters and speed for goalies.
const INCLUDED = [
  { at: 0x19420, narrow: bytes('1FBA'), wide: bytes('3FBA') },
  { at: 0x19582, narrow: bytes('130F'), wide: bytes('1B0F') },
]

// Where the game adds a player's bonus to their rating on the ice.
const ON_ICE_HOOK: Hook = { at: 0xf710a, original: bytes('D3FC 0000 01A2 1231 1000') }
const ON_ICE_DISABLED = bytes('4201 4E71 4E71 4E71 4E71')
// Takes the bonus for each attribute from where Edit Lines shows it.
const ON_ICE_CODE = bytes('D3FC 0000 01B2 3F02 3438 BF14 0442 0010 D441 1231 2000 341F 4E75')

// Instructions inside the routine that the bonus choices replace. The first
// picks which set of bonuses Edit Lines reads; the other two add a bonus to
// a rating shown, and sit in different places in the two versions.
const BONUS_SET_AT = 0xfaa38
const SHOWN_AT = { narrow: [0xfaab4, 0xfaad4], wide: [0xfaaac, 0xfaac8] }
const NO_BONUS_SHOWN = [bytes('4207 4E71'), bytes('4E71 4A43')]
const PLAYERS_BONUS_SHOWN = { narrow: [bytes('1E14 4E71'), bytes('D634 0000')], wide: [bytes('1E2C 0000'), bytes('D62C 0000')] }

// The routine as it stands for a choice of scale and bonuses.
function routineFor({ wide, bonuses }: Ratings): Uint8Array {
  const scale = wide ? 'wide' : 'narrow'
  const routine = ROUTINE[scale].slice()
  const put = (at: number, code: Uint8Array) => routine.set(code, at - ROUTINE_AT)
  if (bonuses === 'disabled' || bonuses === 'hidden') SHOWN_AT[scale].forEach((at, i) => put(at, NO_BONUS_SHOWN[i]))
  if (bonuses === 'linesMatchPlayers') {
    // As smozROM writes it. In the 0 to 15 routine the instruction this is
    // meant to remove starts two bytes later, so the result there looks
    // wrong; the editor recognises it but does not offer to make it.
    put(BONUS_SET_AT, bytes('4E71 4E71 4E71'))
    SHOWN_AT[scale].forEach((at, i) => put(at, PLAYERS_BONUS_SHOWN[scale][i]))
  }
  return routine
}

const BONUS_CHOICES: Bonuses[] = ['original', 'disabled', 'hidden', 'playersMatchLines', 'linesMatchPlayers']

const ratings: Part<Ratings> = {
  detect(rom) {
    for (const wide of [false, true]) {
      const scale = wide ? 'wide' : 'narrow'
      if (!is(rom, MULTIPLIER_AT, MULTIPLIER[scale]) || !is(rom, FORMULA_AT, FORMULA[scale])) continue
      if (!INCLUDED.every((mask) => is(rom, mask.at, mask[scale]))) continue
      for (const bonuses of BONUS_CHOICES) {
        if (!is(rom, ROUTINE_AT, routineFor({ wide, bonuses }))) continue
        const onIce =
          bonuses === 'disabled'
            ? is(rom, ON_ICE_HOOK.at, ON_ICE_DISABLED)
            : bonuses === 'playersMatchLines'
              ? hooked(rom, ON_ICE_HOOK, ON_ICE_CODE) !== null
              : is(rom, ON_ICE_HOOK.at, ON_ICE_HOOK.original)
        // 'original' and 'playersMatchLines' leave the routine alike, as do 'disabled' and 'hidden'.
        if (onIce) return { wide, bonuses }
      }
    }
    return undefined
  },
  remove(rom) {
    const target = hooked(rom, ON_ICE_HOOK, ON_ICE_CODE)
    if (target !== null) erase(rom, target, ON_ICE_CODE.length)
    rom.set(ON_ICE_HOOK.original, ON_ICE_HOOK.at)
    rom.set(MULTIPLIER.narrow, MULTIPLIER_AT)
    rom.set(ROUTINE.narrow, ROUTINE_AT)
    rom.set(FORMULA.narrow, FORMULA_AT)
    for (const mask of INCLUDED) rom.set(mask.narrow, mask.at)
  },
  apply(work, value) {
    const scale = value.wide ? 'wide' : 'narrow'
    work.rom.set(MULTIPLIER[scale], MULTIPLIER_AT)
    work.rom.set(routineFor(value), ROUTINE_AT)
    work.rom.set(FORMULA[scale], FORMULA_AT)
    for (const mask of INCLUDED) work.rom.set(mask[scale], mask.at)
    if (value.bonuses === 'disabled') work.rom.set(ON_ICE_DISABLED, ON_ICE_HOOK.at)
    if (value.bonuses === 'playersMatchLines') hook(work, ON_ICE_HOOK, ON_ICE_CODE)
  },
}

// --------------------------------------------------------------- three stars
// A fuller way of choosing the three stars of a game: goals, assists, shots
// and checks for skaters; goals against, shots faced and shutouts for
// goalies. Skaters are given more with line changes on, when they play less.

const STARS_AT = 0x1867e
const STARS_ORIGINAL = bytes(
  '324A 362A 000C 966B 000C 48C3 7819 4EB9 0000 9F40 4440 D044 2883 B840 6200 003C 4241 122A 00B4 C2FC 2AF8 D394 4241 122A 00CE C2FC 2774 D394 4241 122A 00E8 C2FC 000A 4A43 6600 000E C2FC 0064 D394 4281 D269 0136 D394 6000 003A BA69 0136 6200 0032 4241 122A 00B4 C2FC 0064 4242 142A 00E8 6700 001E 82C2 B27C 0004 6200 0014 0694 0000 7D00 4A41 6600 0008 0694 0001 24F8 5449 524A 584C 51CC FF7E 4E75',
)
interface StarValues {
  goal: number
  assist: number
  shotFor: number
  check: number
  goalsAgainst: number
  shotsAgainst: number
  shutout: number
}
const word = (value: number) => (value & 0xffff).toString(16).padStart(4, '0')
const starsCode = (v: StarValues) =>
  bytes(
    `324A 362A 000C 966B 000C 48C3 7819 4EB9 0000 9F40 4440 D044 2883 4241 122A 00CE C2FC ${word(v.assist)} 4242 142A 00E8 B840 6200 0026 D394 C4FC ${word(v.shotFor)} D594 4241 122A 00B4 C2FC ${word(v.goal)} D394 4241 122A 0102 C2FC ${word(v.check)} D394 6000 003A BA69 0136 6200 0032 4A42 6700 002C E281 D394 4241 122A 00B4 4A41 6600 0008 0694 0000 ${word(v.shutout)} C3FC ${word(v.goalsAgainst)} D394 4A43 6A00 0004 5382 C4FC ${word(v.shotsAgainst)} D594 5449 524A 584C 51CC FF84 4E75 FFFF FFFF FFFF`,
  )
// smozROM's weights. A shot faced counts 4,000 (4,500), so a goalie was first star in all 11 of Match Viewer's games
// (2026-11-25), as on the SNES; and the checks term reads +$102, which holds checks only with bodycheck counts on
// (PENALTY hacked), else penalty minutes.
const SMOZ_STARS: Record<Exclude<ThreeStars, 'original'>, StarValues> = {
  linesOff: { goal: 11000, assist: 7000, shotFor: 500, check: 500, goalsAgainst: -11000, shotsAgainst: 4000, shutout: 16000 },
  linesOn: { goal: 14300, assist: 9100, shotFor: 650, check: 650, goalsAgainst: -11000, shotsAgainst: 4500, shutout: 20800 },
}
// NOSE4Web's: a shot faced as on the SNES (sneshacks.ts, STAR_WEIGHTS), and the checks only with bodycheck counts on.
const NOW_SHOTS_AGAINST = { linesOff: 900, linesOn: 1170 }
const starsFor = (choice: ThreeStars, checks: boolean, smozRom = false) => {
  if (choice === 'original') return STARS_ORIGINAL
  const smoz = SMOZ_STARS[choice]
  if (smozRom) return starsCode(smoz)
  return starsCode({ ...smoz, shotsAgainst: NOW_SHOTS_AGAINST[choice], check: checks ? smoz.check : 0 })
}
const STAR_CHOICES: ThreeStars[] = ['original', 'linesOff', 'linesOn']
// Whether this ROM has smozROM's version (it reads as on, and NOSE4Web's goes in whenever the hacks are applied).
export const threeStarsOutdated = (rom: Uint8Array): boolean =>
  STAR_CHOICES.some((choice) => choice !== 'original' && is(rom, STARS_AT, starsFor(choice, true, true)))

const threeStars: Part<ThreeStars> = {
  detect: (rom) => STAR_CHOICES.find((choice) => [true, false].some((checks) => is(rom, STARS_AT, starsFor(choice, checks))) || is(rom, STARS_AT, starsFor(choice, true, true))),
  remove: (rom) => rom.set(STARS_ORIGINAL, STARS_AT),
  // After bodychecks, so the ROM says whether +$102 holds checks.
  apply: (work, value) => work.rom.set(starsFor(value, is(work.rom, PENALTY_AT, PENALTY.hacked), work.smozRom), STARS_AT),
}

// --------------------------------------------------------------- base weight
// A player's weight is one of sixteen values, eight pounds apart, counted up
// from this. Players have grown heavier over the years, so a ROM for another
// era starts the count somewhere else.

const BASE_WEIGHT_AT = 0x8e92
const ORIGINAL_BASE_WEIGHT = 140
const validBase = (base: number) => Number.isInteger(base) && base >= 102 && base <= 152 && base % 2 === 0

const baseWeight: Part<number> = {
  detect(rom) {
    const base = readU16(rom, BASE_WEIGHT_AT)
    return validBase(base) ? base : undefined
  },
  remove: (rom) => writeU16(rom, BASE_WEIGHT_AT, ORIGINAL_BASE_WEIGHT),
  apply: (work, value) => writeU16(work.rom, BASE_WEIGHT_AT, value),
}

// smozROM's table of the base weight that suits each season, as the year
// each value starts. It was worked out from the average weight of each
// season's leading forwards, less 58 pounds.
const WEIGHT_BY_YEAR: [number, number][] = [
  [1918, 112], [1922, 110], [1929, 108], [1934, 110], [1937, 112], [1939, 114], [1942, 112], [1944, 110], [1947, 112],
  [1952, 114], [1955, 116], [1958, 118], [1959, 120], [1963, 122], [1966, 124], [1971, 126], [1974, 128], [1978, 130],
  [1983, 132], [1986, 134], [1987, 136], [1990, 138], [1993, 140], [1996, 142], [2000, 144],
]

// The base weight smozROM suggests for a season. Years before the table
// starts use its first value, and years after it ends its last.
export function baseWeightForYear(year: number): number {
  let base = WEIGHT_BY_YEAR[0][1]
  for (const [from, weight] of WEIGHT_BY_YEAR) if (year >= from) base = weight
  return base
}

// ---------------------------------------------------------------- more fixes
// Two bugs in setplayer, which works out a player's ratings in play each time
// they come on the ice. In play a rating counts five times its value, give or
// take a little for being hot or cold, so 0 to 30.

// Aggression is then cut to 0 to 15 by keeping only its last four bits, so
// it wraps round: a 4 plays like a 1, and a 6 or a 3 is the most penalised. The fix
// keeps it in bounds with the game's own ClampNibble, which the code is
// followed by, and halves it, so it runs from 0 to 15 with the rating. For
// goalies the same place holds the glove rating GvL, which lets them make the
// reaching glove save at 11 and over: with the fix that takes about 5.
//   move.b d3,$73(a3) / andi.b #$F,$73(a3)
//   becomes  bsr.w ClampNibble / lsr.b #1,d3 / move.b d3,$73(a3)
const aggressionFix = switchPart(0x15d78, bytes('1743 0073 022B 000F 0073'), bytes('6100 000A E20B 1743 0073'))

// A team tied or behind in the third period is meant to get a small boost
// late on, but the test of the clock is the wrong way round (bgt for blt),
// so the boost comes while more than half the period is left and goes for
// the rest. Overtime is not affected: both teams have it throughout.
const comebackFix = switchPart(0x15b70, bytes('6E00 0026'), bytes('6D00 0026'))

// The rocket pass. passtoa0 aims a pass at where the receiver will be: it
// solves for the time the puck meets them, in eighths of a second (1 to 24),
// and sets the puck's speed to cover the distance in that time. The division
// rounds toward zero, so a meeting due in 1.9 eighths is made in 1, at nearly
// twice the pass's speed; and a time just below 0, the wrong one of the two
// the sum has, rounds to 0 and is taken, so a pass to a skater going away
// close by is made in an eighth instead of five. The fix works the time out
// in 64ths of a second, from the same division's remainder, and takes a time
// as below 0 when it is, so it tries the other. What uses the time is changed
// to match: the receiver's wait and the puck's no-touch time (eighths x 8
// - 10, now 64ths - 10), where they will be (x t / 2, now / 16) and the speed
// (/ 120 t, now / 15 t). The lift stays in whole eighths, and the time keeps
// the game's limits of an eighth and 3 seconds. Replaying the 2,535 targeted
// passes of 29 recorded games, none then goes more than 1.23 times its pass
// speed, where the original sends 345 over 1.3 times and 69 over 27,000.
const PASS_HOOK: Hook = {
  at: 0xbf40,
  original: bytes('3400 4440 9444 48C2 85C5 5ACB FFF4 6600 0004 5242 B47C 0018 6300 0004 7418 11C2 B776 B47C 000C 6D00 0008 11FC 000C B776'),
}
export const PASS_CODE = bytes('3400 4440 9444 48C2 85C5 4A42 6B0E 6612 2202 4841 4A41 670A BB41 6A06 51CB FFE2 6022 B47C 0018 641C 2002 4840 48C0 E780 81C5 6A02 7000 E742 D440 B47C 0008 6408 7408 6004 343C 00C0 3002 E648 B07C 000C 6302 700C 11C0 B776 4E75')
const PASS_EDITS = [
  { at: 0xbf70, original: bytes('3002 E740 0440 000A'), hacked: bytes('3002 4E71 0440 000A') },
  { at: 0xbf88, original: bytes('E280'), hacked: bytes('E880') },
  { at: 0xbf98, original: bytes('E281'), hacked: bytes('E881') },
  { at: 0xbfa6, original: bytes('C4FC 0078'), hacked: bytes('C4FC 000F') },
]

// A fix made of a call to added code and some instructions changed in place: on or off. `placeCode` puts the code
// in the ROM and says where (by default, after the ROM's last used byte). Used for NHL '95's rocket pass fix too.
export function hookedFix(
  from: Hook,
  code: Uint8Array,
  edits: { at: number; original: Uint8Array; hacked: Uint8Array }[],
  placeCode: (work: Work, code: Uint8Array) => number = place,
): Part<boolean> {
  return {
    detect(rom) {
      if (is(rom, from.at, from.original) && edits.every((edit) => is(rom, edit.at, edit.original))) return false
      if (hooked(rom, from, code) !== null && edits.every((edit) => is(rom, edit.at, edit.hacked))) return true
      return undefined
    },
    remove(rom) {
      const target = hooked(rom, from, code)
      if (target === null) return
      erase(rom, target, code.length)
      rom.set(from.original, from.at)
      for (const edit of edits) rom.set(edit.original, edit.at)
    },
    apply(work, value) {
      if (!value) return
      // The code first: placing it can replace work.rom with a larger copy.
      const target = placeCode(work, code)
      writeHook(work.rom, from, target)
      for (const edit of edits) work.rom.set(edit.hacked, edit.at)
    },
  }
}

const passFix = hookedFix(PASS_HOOK, PASS_CODE, PASS_EDITS)

// One-timers at an open net (Match Viewer's GENESIS_SHOOTING.md, 4.4). The
// game aims a one-timer itself (shotdiradj, logic94.asm), and computer
// shooters the same way: where the sightline from the puck through the
// opposing goalie passes within 22 of the net's middle, just inside the post
// away from them (2 or 6); with no goalie, the middle at mid-height (8); and
// where the sightline misses the net, the goalie having wandered out of the
// puck's line, high in the middle (0). That is the worst aim at an open net:
// the target is just under the crossbar and the scatter only goes up, so
// close in about 4 in 10 sail over or hit the bar. The clr.w d0 that gives
// the 0 at $C5FC becomes moveq #8,d0, the pulled goalie's aim; the other
// cases set d0 after it, and the penalty shot and shootout aim still follow.
const OPEN_NET_AT = 0xc5fc
const OPEN_NET = { original: bytes('4240 B87C 002C'), hacked: bytes('7008 B87C 002C') }
const openNetFix: Part<boolean> = {
  detect: (rom) => (is(rom, OPEN_NET_AT, OPEN_NET.original) ? false : is(rom, OPEN_NET_AT, OPEN_NET.hacked) ? true : undefined),
  remove: (rom) => {
    if (is(rom, OPEN_NET_AT, OPEN_NET.hacked)) rom.set(OPEN_NET.original, OPEN_NET_AT)
  },
  apply: (work, value) => void (value && work.rom.set(OPEN_NET.hacked, OPEN_NET_AT)),
}

// chaos's fighting patch: see fight.ts.
function applyFight(work: Work, choice: FightChoice): void {
  if (choice === 'none') return
  try {
    work.rom = withFight(work.rom, choice)
  } catch (e) {
    throw new HackError(e instanceof Error ? e.message : String(e))
  }
}

// Repeated checks (Match Viewer's GENESIS_MECHANICS.md 7.3; known bug 8).
// FallDown, which every knockdown and wobble goes through, ignores the same
// checker and target as the last call anywhere on the ice: after a hit, the
// same checker can do nothing to that player until some other pair's hit
// lands, however long that takes (11 such checks in recorded games, none
// knocked anyone down, against 22% otherwise). FallDown already ignores a
// target that is falling or stumbling; the pair test is what stops a checker
// flattening a player again as they get up. The fix keeps the pair test only
// while the target is still recovering: a knockdown sets their nopuck byte to
// 120 and a wobble their nopuckb to 60, each counting down every frame, so the
// pair is ignored while that word is not zero, and a later check counts. (A
// fall into the bench lasts longer, about 155 frames, but carries the man over
// the boards out of any checker's reach for all of it: Match Viewer.) The
// 18 bytes at $140A8 (cmpa.l PlayerChked,a2; bne.w .cont; cmpa.l
// PlayerChking,a3; bne.w .cont; rts) become a call to the same tests with
// the extra one; where the pair is ignored, it drops its return and returns
// from FallDown, as the rts did.
const REPEAT_HOOK: Hook = { at: 0x140a8, original: bytes('B5F8 DEDC 6600 000C B7F8 DEE0 6600 0004 4E75') }
export const REPEAT_CODE = bytes('B5F8 DEDC 660E B7F8 DEE0 6608 4A6A 005E 6702 588F 4E75')
// A version (774efea) that also kept the checker off a man falling into the
// bench, which no checker can reach then: recognised, and replaced.
const REPEAT_CODE_BENCH = bytes('B5F8 DEDC 661E B7F8 DEE0 6618 4A6A 005E 6610 0C6A 193E 0058 6708 0C6A 1A00 0058 6602 588F 4E75')
const repeatHooked = (rom: Uint8Array) =>
  [REPEAT_CODE, REPEAT_CODE_BENCH].flatMap((code) => {
    const target = hooked(rom, REPEAT_HOOK, code)
    return target === null ? [] : [{ target, code }]
  })[0] ?? null
const repeatCheckFix: Part<boolean> = {
  detect(rom) {
    if (is(rom, REPEAT_HOOK.at, REPEAT_HOOK.original)) return false
    return repeatHooked(rom) !== null ? true : undefined
  },
  remove(rom) {
    const found = repeatHooked(rom)
    if (found === null) return
    erase(rom, found.target, found.code.length)
    rom.set(REPEAT_HOOK.original, REPEAT_HOOK.at)
  },
  apply(work, value) {
    if (value) hook(work, REPEAT_HOOK, REPEAT_CODE)
  },
}

// Faceoffs off the dots. Every stoppage goes through Stop4Pen, which takes a
// raw spot (centre for a goal, where the last player to touch the puck stood
// for a puck out of play, the icing team's end for icing, the puck for the
// rest) and then only puts it on a dot when it is past the hash marks; short
// of them it is held where it is, so a whistle in the neutral zone or the
// near part of an end zone, and most penalties, are faced off off the dots (27
// of 222 faceoffs in the recorded games, 20 of them after penalties). The fix
// replaces that step, as the NHL rules have it (Match Viewer's
// FACEOFF_PLACEMENT.md): a goal at centre; a penalty (codes $12 to $2A, but
// not $14, an injury from a hit with no penalty, which FallDown enters) in
// the offending team's own end, on the side the puck was; anything else past a
// blue line at that end's dot on the puck's side, and in the neutral zone at
// the nearest neutral dot. limitfo then runs as before. The team's own end is
// the one its pfgoal flag says, as the icing rule reads it. The stoppage is
// the newest entry in PenBuf (at $FFC3A4, filled from the start and emptied
// from the end), not the one a0 points after: a roughing call from a hit
// (FallDown) adds its entry and goes straight into Stop4Pen without pointing
// a0 at it, as the Match Viewer project found. A goal's centre is set here,
// not taken from the raw spot, which a0 decides.
const FACEOFF_HOOK: Hook = {
  at: 0x12504,
  original: bytes(
    '48A7 C000 B07C 0046 6D00 0006 303C 0046 B07C FFBA 6E00 0006 303C FFBA B27C 00A6 6D00 0012 323C 00CE 303C 0046 4A57 6A00 0004 4440 B27C FF5A 6E00 0012 323C FF32 303C 0046 4A57 6A00 0004 4440 31C0 BF94 31C1 BF96 584F',
  ),
}
export const FACEOFF_CODE = bytes('2F09 327CC3A4 4A51 6740 4A59 66FC 5949 0C11000E 6762 0C110012 652E 0C11002B 6428 0C110014 6722 4241 12290001 0241007F EF41 327CB04A 083100071062 6606 323C00CE 6004 323CFF32 4A40 6B04 7046 6002 70BA B27C0058 6E12 B27CFFA8 6D12 4A41 6B04 7241 6014 72BF 6010 323C00CE 600A 323CFF32 6004 7000 7200 31C0BF94 31C1BF96 225F 4E75')

// Faceoffs on the painted dots (the flaw found by Abdul Ahmad's NHL94Genesis
// project, its fospots notes). A rink picture pixel (x, y) is game x - 192,
// 368 - y, and the rink is painted with its end-zone dots at x 72, y 208 from
// centre and its neutral-zone dots at y 72, but the code puts the puck at x 70,
// y 206 and y 65: 2 pixels inside the end-zone dots each way and 7 short of the
// neutral ones. Changing the numbers in place puts every faceoff on the paint:
// Stop4Pen's end-zone spot (.xspot, .yspot; the 40-pixel hold short of the dots
// and the ±600 icing ends stay), limitfo's neutral-zone spot (.nuy, .nux) and,
// with those options in, the same numbers in Faceoffs on the dots' and Hybrid
// icing's code (each has a painted form).
const PAINTED: [number, number][] = [
  [0x0046, 0x0048], // 70 -> 72
  [0xffba, 0xffb8],
  [0x00ce, 0x00d0], // 206 -> 208
  [0xff32, 0xff30],
  [0x0041, 0x0048], // 65 -> 72
  [0xffbf, 0xffb8],
  [0x7046, 0x7048], // moveq #70 -> #72
  [0x70ba, 0x70b8],
  [0x7241, 0x7248], // moveq #65 -> #72
  [0x72bf, 0x72b8],
]
// Code with its dots on the paint: each aligned word PAINTED names, changed.
export function paintedCode(code: Uint8Array): Uint8Array {
  const out = code.slice()
  for (let at = 0; at + 1 < out.length; at += 2) {
    const to = PAINTED.find(([from]) => from === readU16(out, at))?.[1]
    if (to !== undefined) writeU16(out, at, to)
  }
  return out
}
// Stop4Pen's numbers ($12504 block, when Faceoffs on the dots is not in) and limitfo's (.nuy -65, .nuy 65, .nux 70).
export const PAINTED_SPOTS = [0x1250a, 0x12512, 0x12516, 0x1251e, 0x1252a, 0x1252e, 0x12542, 0x12546]
const LIMITFO_AT = 0x125be
const LIMITFO_STOCK = bytes('FFBF BF96 6000 0010 B278 BF96 6E00 2E98 31FC 0041 BF96 303C 0046')
export const LIMITFO_PAINTED = paintedCode(LIMITFO_STOCK)
const PAINTED_HOOK_ORIGINAL = (() => {
  const out = FACEOFF_HOOK.original.slice()
  const painted = paintedCode(out)
  for (const at of PAINTED_SPOTS) out.set(painted.subarray(at - FACEOFF_HOOK.at, at - FACEOFF_HOOK.at + 2), at - FACEOFF_HOOK.at)
  return out
})()
const paintedDots: Part<boolean> = {
  detect(rom) {
    if (is(rom, LIMITFO_AT, LIMITFO_STOCK)) return false
    return is(rom, LIMITFO_AT, LIMITFO_PAINTED) ? true : undefined
  },
  remove(rom) {
    if (!is(rom, LIMITFO_AT, LIMITFO_PAINTED)) return
    rom.set(LIMITFO_STOCK, LIMITFO_AT)
    if (is(rom, FACEOFF_HOOK.at, PAINTED_HOOK_ORIGINAL)) rom.set(FACEOFF_HOOK.original, FACEOFF_HOOK.at)
  },
  apply(work, value) {
    if (!value) return
    work.rom.set(LIMITFO_PAINTED, LIMITFO_AT)
    if (is(work.rom, FACEOFF_HOOK.at, FACEOFF_HOOK.original)) work.rom.set(PAINTED_HOOK_ORIGINAL, FACEOFF_HOOK.at)
  },
}

// Long names fit the penalty line and the goal box (the flaw found by Abdul
// Ahmad's NHL94Genesis project, its penname notes; docs/asm/longnames68k.asm).
// The horizontal scoreboard's penalty line centres "NN First Last" on column
// $11 after blanking only columns 5 to 26, so a name over 22 characters ran
// past the frame and left letters behind; it becomes "NN F. Last", then
// "NN Last", then its first 22 characters. The goal box's "NN Last" and
// " (N)" have 17 columns to the frame: a longer last name ends with a full
// stop where the room ends (13 columns, 17 for a goalie who scores). The
// retail rosters always fit, so they print as before.
export const LONGNAMES_CODE = bytes(
  '6000 000A 6000 004C 6000 0058 4EB9 0001 8A6E 0C51 0018 6336 48E7 8020 347C C6CE 3038 C470 6A08 0240 00FF D4FC 0364 4EB9 0001 8AE8 0C51 0018 6310 4EB9 0001 8B26 0C51 0018 6304 32BC 0018 4CDF 0401 3011 4E75 48E7 6000 720D B078 BF48 6C0A 7211 6006 48E7 6000 720D 4EB9 0001 8B26 3411 5542 B441 6F1A 4A31 2001 6606 5342 B441 6F0E 13BC 002E 1001 4231 1002 5641 3281 4CDF 0006 4EF9 0001 1BA4',
)
// Each hook and its entry into the code.
export const LONGNAMES_HOOKS: [Hook, number][] = [
  [{ at: 0x12628, original: bytes('6100 6444 3011') }, 0],
  [{ at: 0x18980, original: bytes('6100 01A4 6100 921E') }, 4],
  [{ at: 0x189d2, original: bytes('6100 0152 6100 91CC') }, 8],
  [{ at: 0x189f8, original: bytes('6100 012C 6100 91A6') }, 8],
]
const longNamesBase = (rom: Uint8Array): number | null => {
  const [first, entry] = LONGNAMES_HOOKS[0]
  if (readU16(rom, first.at) !== OP_JSR) return null
  const base = readU32(rom, first.at + 2) - entry
  if (!is(rom, base, LONGNAMES_CODE)) return null
  const all = LONGNAMES_HOOKS.every(([h, e]) => readU16(rom, h.at) === OP_JSR && readU32(rom, h.at + 2) === base + e && (h.original.length === 6 || readU16(rom, h.at + 6) === OP_NOP))
  return all ? base : null
}
const longNames: Part<boolean> = {
  detect(rom) {
    if (LONGNAMES_HOOKS.every(([h]) => is(rom, h.at, h.original))) return false
    return longNamesBase(rom) === null ? undefined : true
  },
  remove(rom) {
    const base = longNamesBase(rom)
    if (base === null) return
    erase(rom, base, LONGNAMES_CODE.length)
    for (const [h] of LONGNAMES_HOOKS) rom.set(h.original, h.at)
  },
  apply(work, value) {
    if (!value) return
    const base = place(work, LONGNAMES_CODE)
    for (const [h, entry] of LONGNAMES_HOOKS) writeHook(work.rom, h, base + entry)
  },
}

const FACEOFF_PAINTED = paintedCode(FACEOFF_CODE)
const faceoffHooked = (rom: Uint8Array) => {
  for (const code of [FACEOFF_CODE, FACEOFF_PAINTED]) {
    const target = hooked(rom, FACEOFF_HOOK, code)
    if (target !== null) return { target, code }
  }
  return null
}
const faceoffFix = {
  detect(rom: Uint8Array): boolean | undefined {
    if (is(rom, FACEOFF_HOOK.at, FACEOFF_HOOK.original) || is(rom, FACEOFF_HOOK.at, PAINTED_HOOK_ORIGINAL)) return false
    return faceoffHooked(rom) === null ? undefined : true
  },
  remove(rom: Uint8Array) {
    const found = faceoffHooked(rom)
    if (found === null) return
    erase(rom, found.target, found.code.length)
    rom.set(FACEOFF_HOOK.original, FACEOFF_HOOK.at)
  },
  // Before paintedDots, which then leaves the hook alone.
  apply(work: Work, value: boolean, painted: boolean) {
    if (value) hook(work, FACEOFF_HOOK, painted ? FACEOFF_PAINTED : FACEOFF_CODE)
  },
}

// Runaway speed. A skater's pfdoff flag (pflags bit 0) makes them slow by
// 1/512 of their speed a frame instead of 1/64, nearly as little as the puck:
// the game sets it for a computer skater about to take a pass, so they glide
// onto it, and for one knocked into the boards or the bench, so they slide. It
// is meant to be cleared when they touch the puck or are given other work, but
// three ways leave it on (Match Viewer's GENESIS_MECHANICS 3.4 and its
// recorded runaways): asspassrec ends for a skater a person has taken over
// through a branch straight to assexit, past its own exit that clears the
// flag; getting up from a fall never clears it; and a one-timer that misses
// the puck never reaches puckstick, which is what clears it for one that
// hits. A person's skater then barely slows, each speed burst stacks on the
// last, and they can shoot off at twice top speed. The fix points that branch
// at asspassrec's own exit; makes the end of a fall animation (where the game
// clears pf3fall) clear pfdoff too, only when a fall is ending; and makes
// EndOneTimer, which ends every one-timer after the shot or the miss, clear
// it with the one-timer's own flag. During a one-timer the skater still
// glides, as before.
const RUNAWAY_EXIT = { at: 0xeba0, original: bytes('1AA6'), hacked: bytes('00C8') }
const RUNAWAY_FALL_HOOK: Hook = { at: 0xaf76, original: bytes('08AB 0005 0064') }
// bclr #pf3fall,pflags3(a3); beq.s done; bclr #pfdoff,pflags(a3); done: rts
export const RUNAWAY_CODE = bytes('08AB 0005 0064 6706 08AB 0000 0062 4E75')
// EndOneTimer's first: bclr #pf3onetimer,pflags3(a3), and then bclr #pfdoff,pflags(a3).
const RUNAWAY_ONETIMER_HOOK: Hook = { at: 0xfeff4, original: bytes('08AB 0003 0064') }
export const RUNAWAY_ONETIMER_CODE = bytes('08AB 0003 0064 08AB 0000 0062 4E75')
const runawayHooks: [Hook, Uint8Array][] = [
  [RUNAWAY_FALL_HOOK, RUNAWAY_CODE],
  [RUNAWAY_ONETIMER_HOOK, RUNAWAY_ONETIMER_CODE],
]

const runawayFix: Part<boolean> = {
  detect(rom) {
    if (is(rom, RUNAWAY_EXIT.at, RUNAWAY_EXIT.original) && runawayHooks.every(([h]) => is(rom, h.at, h.original))) return false
    if (is(rom, RUNAWAY_EXIT.at, RUNAWAY_EXIT.hacked) && runawayHooks.every(([h, code]) => hooked(rom, h, code) !== null)) return true
    return undefined
  },
  remove(rom) {
    const targets = runawayHooks.map(([h, code]) => hooked(rom, h, code))
    if (targets.some((target) => target === null) || !is(rom, RUNAWAY_EXIT.at, RUNAWAY_EXIT.hacked)) return
    runawayHooks.forEach(([h, code], i) => {
      erase(rom, targets[i]!, code.length)
      rom.set(h.original, h.at)
    })
    rom.set(RUNAWAY_EXIT.original, RUNAWAY_EXIT.at)
  },
  apply(work, value) {
    if (!value) return
    for (const [h, code] of runawayHooks) hook(work, h, code)
    work.rom.set(RUNAWAY_EXIT.hacked, RUNAWAY_EXIT.at)
  },
}

// The penalty shot table. A foul on a breakaway becomes a penalty shot
// through PenShotPenalties, a word for each penalty number giving its
// penalty shot form, but the entries sit one word early: charging is given
// slashing's penalty shot, slashing roughing's, roughing cross-checking's,
// cross-checking hooking's, hooking tripping's, tripping interference's, and
// interference and holding none. The fix moves them to their own penalties,
// so each penalty shot is named for its foul. Which fouls give one does not
// change: holding has no penalty shot form, and interference never goes
// through PenShotChk (it is called on a player without the puck).
// (Match Viewer's reading of PenShotChk and its callers agrees.)
const penaltyShotTableFix = switchPart(
  0x1914e,
  bytes('0038 003C 0036 003A 002E 0030 0034 FFFF'),
  bytes('FFFF 0038 003C 0036 003A 002E 0030 0034'),
)

// Two penalty shot bugs (Match Viewer's GENESIS_MECHANICS 10 and its reading
// of the code). A penalty shot stopped by a whistle that is not one of its own
// endings (the puck over the glass, the net knocked off) is taken again:
// BA_PS_flags bit 3, "penalty shot pending", is cleared only by a goal, by the
// shot's own end (EndPenaltyShotPlay) or when none can be set up, so after
// that whistle InProgress finds it still set and starts another. puckshootout
// clears bits 2, 4, 5 and 6 as each attempt starts; the fix clears bit 3 there
// too, with one andi.b #$83 in place of the four bclr (the rest no-ops). Only
// PenShotChk and InProgress read bit 3. And a puck that went over the glass
// after the award whistle keeps its no-collision mode (pfnc, puck pflags at
// $B7AC), which only a faceoff drop turns off, so the shot floats through the
// net and the boards: the ghost puck. SetupPenaltyShot now turns it off,
// through a call in place of its first two instructions after the movem.
const PS_FLAGS_CLEAR = {
  at: 0xed0e,
  original: bytes('08B8 0002 C2F2 08B8 0004 C2F2 08B8 0005 C2F2 08B8 0006 C2F2'),
  hacked: bytes('0238 0083 C2F2 4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71'),
}
const PS_SETUP_HOOK: Hook = { at: 0x15930, original: bytes('366A 0022 7805') }
// movea.w tmsort(a2),a3; moveq #5,d4; bclr #pfnc,(puck pflags).w; rts
export const PS_SETUP_CODE = bytes('366A 0022 7805 08B8 0002 B7AC 4E75')

const penaltyShotFixes: Part<boolean> = {
  detect(rom) {
    if (is(rom, PS_FLAGS_CLEAR.at, PS_FLAGS_CLEAR.original) && is(rom, PS_SETUP_HOOK.at, PS_SETUP_HOOK.original)) return false
    if (is(rom, PS_FLAGS_CLEAR.at, PS_FLAGS_CLEAR.hacked) && hooked(rom, PS_SETUP_HOOK, PS_SETUP_CODE) !== null) return true
    return undefined
  },
  remove(rom) {
    const target = hooked(rom, PS_SETUP_HOOK, PS_SETUP_CODE)
    if (target === null || !is(rom, PS_FLAGS_CLEAR.at, PS_FLAGS_CLEAR.hacked)) return
    erase(rom, target, PS_SETUP_CODE.length)
    rom.set(PS_SETUP_HOOK.original, PS_SETUP_HOOK.at)
    rom.set(PS_FLAGS_CLEAR.original, PS_FLAGS_CLEAR.at)
  },
  apply(work, value) {
    if (!value) return
    hook(work, PS_SETUP_HOOK, PS_SETUP_CODE)
    work.rom.set(PS_FLAGS_CLEAR.hacked, PS_FLAGS_CLEAR.at)
  },
}

// The computer's goalie pull. CPgoalie pulls the computer's goalie in the
// last minute of the third period, for a faceoff out of its own end, when it
// is behind: d0 = the other team's score less its own; bmi leaves if it
// leads, then cmp #2 / bne leaves unless it is exactly two behind, though the
// comment says "exit if behind by more than 2". So it never pulls them when one
// goal down (found by the Match Viewer project). bgt alone would let a tie
// through (0 passes the bmi), so both change: ble leaves if leading or tied,
// and bgt if more than two behind.
// slapshot67's 34-team ROM has cmp #1 instead: it pulls the goalie only when exactly one behind. That is kept where the
// fix is off; the fix goes over it, and taken out again leaves the original's.
const PULL_AT = 0xf758
const PULL_ONE_BEHIND = bytes('6B00 5D0A B07C 0001 6600 5D02')
const pullSwitch = switchPart(PULL_AT, bytes('6B00 5D0A B07C 0002 6600 5D02'), bytes('6F00 5D0A B07C 0002 6E00 5D02'))
const goaliePullFix: Part<boolean> = {
  ...pullSwitch,
  detect: (rom) => (is(rom, PULL_AT, PULL_ONE_BEHIND) ? false : pullSwitch.detect(rom)),
  remove: (rom) => {
    if (!is(rom, PULL_AT, PULL_ONE_BEHIND)) pullSwitch.remove(rom)
  },
}

// The goalie's blind ring (Match Viewer's GENESIS_SHOOTING). checkpuckcoll
// hands a puck within a stick's reach (14 units) to puckstick and then skips
// the body test, but for a goalie and a loose puck puckstick does nothing past
// 8 units from their blade. So between 8 and 14 nothing touches the puck, and
// the butterfly and some kick saves put their blade 10 to 13 to the side, their
// middle in that ring: five-hole goals. The option sends that case on to the
// body test (puckgoalie) instead; everything else calls puckstick as before,
// the "goalie lets it in" mode (gmhl) included. bsr.w puckstick / bra.w .exit
// become a call to the code below and bne.s .exit: it returns Z set for the
// body test, clear for the exit. Over 928 recorded shots it changes expected
// goals by about -0.3%; 3 of 218 recorded goals were five-hole goals.
const RING_AT = 0x14ec8
const RING_ORIGINAL = bytes('6100 021A 6000 0054')
// tst.w position(a2); bne .stick; tst.w (puckc).w; bpl .stick; btst #gmhl,(gmode).w; bne .stick;
// cmpi.l #$40,d0; bls .stick; ori #4,ccr; rts; .stick: jsr puckstick; andi #$FB,ccr; rts
export const RING_CODE = bytes('4A6A 0034 661C 4A78 B7AA 6A16 0838 0004 C2EA 660E 0C80 0000 0040 6306 003C 0004 4E75 4EB9 0001 50E4 023C 00FB 4E75')
const ringTarget = (rom: Uint8Array) =>
  readU16(rom, RING_AT) === OP_JSR && readU16(rom, RING_AT + 6) === 0x6652 && is(rom, readU32(rom, RING_AT + 2), RING_CODE) ? readU32(rom, RING_AT + 2) : null

const blindRingFix: Part<boolean> = {
  detect(rom) {
    if (is(rom, RING_AT, RING_ORIGINAL)) return false
    return ringTarget(rom) === null ? undefined : true
  },
  remove(rom) {
    const target = ringTarget(rom)
    if (target === null) return
    erase(rom, target, RING_CODE.length)
    rom.set(RING_ORIGINAL, RING_AT)
  },
  apply(work, value) {
    if (!value) return
    const target = place(work, RING_CODE)
    writeU16(work.rom, RING_AT, OP_JSR)
    writeU32(work.rom, RING_AT + 2, target)
    writeU16(work.rom, RING_AT + 6, 0x6652)
  },
}

// Pulled-goalie sniping (bug 13 in the known bugs list). doshot makes a shot
// from within 200 exact, where it is aimed, whenever ReadGoaliePulled finds
// the shooting team's own goalie off the ice: on a delayed penalty, or a
// late pull by a person or by the computer. The fix takes out that bmi.w
// .perf, so such a shot takes the normal accuracy roll (exact within 200 with
// chance (ShA + 1) / (ShA + 16)). An empty net at the other end already takes
// the roll; ReadGoaliePulled's other callers, which only make the computer's
// skaters think again sooner, are left. (Match Viewer's reading of doshot.)
// An option: some leagues like the pulled goalie's sniping, so it is not
// among the recommended fixes.
const snipingFix = switchPart(0xc422, bytes('6B00 0084'), bytes('4E71 4E71'))

// Two parts that are in or out together.
function bothParts(a: Part<boolean>, b: Part<boolean>): Part<boolean> {
  return {
    detect: (rom) => {
      const [x, y] = [a.detect(rom), b.detect(rom)]
      return x === y ? x : undefined
    },
    remove: (rom) => {
      a.remove(rom)
      b.remove(rom)
    },
    apply: (work, value) => {
      a.apply(work, value)
      b.apply(work, value)
    },
  }
}

// The awareness slip (bug 20). Each job that steers a computer skater
// reloads the timer for their next decision from their awareness: the offence
// jobs from Offensive Awareness (aioff, $6A), the defence jobs from Defensive
// (aidef, $6B), but the winger's and the centre's offence jobs (asswingo,
// asscentero) load aidef. The option makes them load aioff. A small change:
// the timer runs 7 to 15 frames, and over the original rosters it moves by a
// frame at most for most skaters. (Match Viewer's reading of the eight reloads.)
const awarenessFix = bothParts(switchPart(0xd0e1, bytes('6B'), bytes('6A')), switchPart(0xd2d9, bytes('6B'), bytes('6A')))

// The computer centre on defence (asscenterd; moveq #-128,d1 at $D270;
// chaos's report, forum topic 35236). Outside their own zone they skate to the
// midpoint of the puck and their own high slot. d2 is pucky turned so that their own end is negative (neg
// when pfgoal is clear, shooting at the bottom net), d1 = -128, and with d2 not
// below -88 (puck out of their zone) add.w (pucky).w,d1 / asr.w #1,d1, then d1 is
// turned back at .chkgoal. The add takes the raw pucky, not d2: right for the
// team shooting at the top net, mirrored for the other, which gets
// (128 - pucky) / 2 where it should get (128 + pucky) / 2, so it backs in as the
// puck goes up ice and comes out as the puck comes at it. Teams change ends each
// period, so it is each team in turn. The fix adds d2 (add.w d2,d1 / nop).
// x (puckx / 2) needs no turn. The SNES has the two ends written out and right.
const centreDefenceFix = switchPart(0xd27a, bytes('D278 B75E'), bytes('D242 4E71'))

// A computer goalie turning toward the puck (AdjustFacingDirection, one step of
// facedir a call; btst d1,#$42 at $DB86; not for a human goalie, pfjoycon).
// The goalie is meant never to turn through the facings into their own net: when the
// test runs they take the step, and if the new facing is in the mask (the top
// goalie: $83 = 7, 0, 1; the bottom goalie, pfgoal set: $38 = 3, 4, 5) they
// turn the other way instead. But the test only runs from facings 1 and 6
// ($42). The top goalie needs it from 6 (and has it); the bottom goalie needs
// it from 2, the mirror of 6; facing 1 never needs it. So with the puck going
// right to left behind the bottom goal line they turn 2-3-4-5-6, through their
// net. $44 (2 and 6) mends it: 2-1-0-7-6 (Match Viewer, in the game; the top
// goalie's mirror case is 6-5-4-3-2 either way). The SNES is not checked here.
const goalieTurnFix = switchPart(0xdb86, bytes('033C 0042 6700 0022'), bytes('033C 0044 6700 0022'))

// The goalie's stick blade. Any touch of the goalie is a save (puckgoalie
// works out save odds from their ratings and the frame, then never uses them):
// a puck at z 15 or lower inside their body circle, or at z 5 or lower inside
// 14 of their stick's hot spot (checkpuckcoll .ccx, GetHot). The hot spot is
// drawn into each frame (HotList, two signed bytes, x then y, for each frame),
// and the goalie's facing-up frames (the bottom goalie) are not the mirror of
// their facing-down ones: turned toward a shooter on screen-right, the bottom
// goalie's blade is 4 to that side, the top goalie's 11. This sets the nine
// facing-up frames (ready, glove right, glove left for up, up-right and
// up-left: 407-412, 428-430) to (x, -y) of their facing-down partners, a
// glove frame taking the other hand's (the goalie's right hand is on
// screen-right facing up, screen-left facing down): 407-412 from 419, 421,
// 420, 416, 418, 417; 428-430 from 422, 424, 423. The sideways frames serve
// both nets and stay. Match Viewer, replaying the same shots against the
// computer goalie: Down/Up 1.03 on the original, 1.00 with this; the top net
// unchanged; holds and passes look normal. HotList is found through GetHot's
// movea.l #HotList,a1 ($A44C8; EVO moved it to $1F9400). chaos's fighting
// patch brings its own copy and points GetHot at it ($208916), so this goes in
// after fighting (hackRom), into the table the game reads; fight.ts lets the
// copy's changed frames be. A ROM made before that rule may have the change in
// the original table while the game reads the patch's: removing puts both back.
const HOTLIST_CODE_AT = 0x106f4
const ORIGINAL_HOTLIST = 0xa44c8
const BLADE_RUNS = [
  { frame: 407, original: bytes('00F9 07FC FAF8 04FA 0B01 01F7'), hacked: bytes('01FA 04FB FCFF 0BFC 03FD 01FB') },
  { frame: 428, original: bytes('FAFF FBFA F5FB'), hacked: bytes('F9F9 F9F8 F802') },
]
function hotList(rom: Uint8Array): number | null {
  if (rom[HOTLIST_CODE_AT] !== 0x22 || rom[HOTLIST_CODE_AT + 1] !== 0x7c) return null
  const at = readU32(rom, HOTLIST_CODE_AT + 2)
  return at + 2 * 431 <= rom.length ? at : null
}
const goalieBladeFix: Part<boolean> = {
  detect(rom) {
    const at = hotList(rom)
    if (at === null) return undefined
    if (BLADE_RUNS.every((run) => is(rom, at + 2 * run.frame, run.original))) return false
    return BLADE_RUNS.every((run) => is(rom, at + 2 * run.frame, run.hacked)) ? true : undefined
  },
  remove(rom) {
    const tables = [hotList(rom), ORIGINAL_HOTLIST].filter(
      (at): at is number => at !== null && BLADE_RUNS.every((run) => is(rom, at + 2 * run.frame, run.original) || is(rom, at + 2 * run.frame, run.hacked)),
    )
    for (const at of new Set(tables)) for (const run of BLADE_RUNS) rom.set(run.original, at + 2 * run.frame)
  },
  apply(work, value) {
    const at = hotList(work.rom)
    if (value && at !== null) for (const run of BLADE_RUNS) work.rom.set(run.hacked, at + 2 * run.frame)
  },
}

// The shot's aim. A shot that is not exact gets a random adjustment of its
// aim, up to the same amount across the screen and (to $3C) up and down it;
// but for a shot at the bottom net (dy negative) doshot halves the up-and-down
// one: tst.w 4(sp) / bpl.w .ycalc / lsr.w #1,d0 at $C48A. So shots at the
// bottom net scatter less. This takes the halving out (nop). Worth under one
// goal in a hundred at the bottom net (Match Viewer, in the game). NHL '95 has the
// same code ($84D38) and the SNES halves there too.
const shotScatterFix = switchPart(0xc48a, bytes('4A6F 0004 6A00 0004 E248'), bytes('4A6F 0004 6A00 0004 4E71'))

// Shots exactly on aim (the user's idea, 2026-12-22). doshot makes a shot "perfect" (straight at the spot its
// direction picks, shotsets) in a highlight, with the goalie pulled, in a shootout, or within 200 of the goal when
// randomd0(ShA + 16) > 14; any other is scattered, more with distance and speed and less with accuracy, and twice as
// much past 250. Its first test, btst #gmhl / bne.w .perf ($C40A), becomes bra.w .perf ($C410): every shot is perfect,
// so Shot Accuracy no longer counts. A perfect shot passes about 12-13 from the goalie's centre, against his body
// reach of 12-15 by agility (Match Viewer).
const shotsOnAim = switchPart(0xc410, bytes('6600'), bytes('6000'))

// Goalies let some shots through (the user's idea, 2026-12-22): a chance, in whole percent, that a shot reaching the
// goalie's body goes through him, flat or spread by the save odds the game works out and never uses (his rating for
// the spot and his stance; letthrough68k.ts, docs/asm/letthrough68k.asm). puckgoalie's bsr.w ChkShotStat / bsr.w
// a2touchpuck ($154F4) become jsr to the code / nop. One part for both, so they are never on together: the chance (0
// off) and the ratings switch, which only counts with a chance.
export type LetThrough = { chance: number; ratings: boolean }
// The part for a hook to the code, whose words at chanceAt and chanceAt + 2 are the chance and the mode (NHL '95 too).
export function letThroughPart(from: Hook, code: Uint8Array, chanceAt: number, placeCode: (work: Work, code: Uint8Array) => number = place): Part<LetThrough> {
  const target = (rom: Uint8Array): number | null => {
    if (readU16(rom, from.at) !== OP_JSR) return null
    const to = readU32(rom, from.at + 2)
    if (to + code.length > rom.length) return null
    const own = code.slice()
    own.set(rom.subarray(to + chanceAt, to + chanceAt + 4), chanceAt)
    return hooked(rom, from, own)
  }
  return {
    detect(rom) {
      if (is(rom, from.at, from.original)) return { chance: 0, ratings: false }
      const at = target(rom)
      if (at === null) return undefined
      return { chance: readU16(rom, at + chanceAt), ratings: readU16(rom, at + chanceAt + 2) !== 0 }
    },
    remove(rom) {
      const at = target(rom)
      if (at === null) return
      erase(rom, at, code.length)
      rom.set(from.original, from.at)
    },
    apply(work, value) {
      if (value.chance <= 0) return
      const own = code.slice()
      writeU16(own, chanceAt, value.chance)
      writeU16(own, chanceAt + 2, value.ratings ? 1 : 0)
      // The code first: placing it can replace work.rom with a larger copy.
      const to = placeCode(work, own)
      writeHook(work.rom, from, to)
    },
  }
}
const letThrough = letThroughPart({ at: 0x154f4, original: bytes('6100 DA3A 6100 AC44') }, LETTHROUGH_CODE, LETTHROUGH_CHANCE_AT)

// Skaters never bobble the puck (the user's idea, 2026-12-22). puckstick catches a pass or loose puck at a skater's
// stick (height <= 5) slower than 13000 + 350 x Stk and knocks a faster one away at random: the bobble (Match
// Viewer). Its move.b stickhand(a2),d1 / mulu.w #$15E,d1 ($1523E, only on a pass or a loose puck) become a jsr to
// code that does them and, for a skater, sets d1 to $CD37, so the addi.w #$32C8 after makes the limit $FFFF, past any
// puck speed: every one is caught. Goalies keep their limit; shots (a flat 13000) and one-timers are as they were.
// NHL '95 has the same code (nhl95hacks.ts).
export const NO_BOBBLES_ORIGINAL = bytes('122A 0071 C2FC 015E')
export const NO_BOBBLES_CODE = bytes('122A 0071 C2FC 015E 4A6A 0034 6704 323C CD37 4E75')
const noBobbles = hookedFix({ at: 0x1523e, original: NO_BOBBLES_ORIGINAL }, NO_BOBBLES_CODE, [])

// The crowd bonus (bug 21). When the crowd meter is past its record
// (sflags7 bit 6) skaters get +2 Agility and +2 Speed in skating, a
// boost for the chaser of the puck, more reach for the goalie's body and a
// person's poke trip with penalties off; but every test checks sflags8 bit 1
// first, which SetSflags8Bit1 always sets (it starts with a bra.w past its
// own bclr), so the bonus is on all the time. Two nops in place of that bra
// make it follow the meter, which in the recordings is past its record about
// 73% of live play. (Match Viewer's reading.)
const crowdFix = switchPart(0xfef66, bytes('6000 000C'), bytes('4E71 4E71'))

// Stick deflections as shots on goal (Match Viewer's GENESIS_SHOOTING 4.7). A
// loose puck faster than a goalie's stick can catch goes to puckstick's .stdef,
// which plays the sound and deflects it, and never counts the shot: only a
// catch or a body touch reaches ChkShotStat. So shots along the ice go
// missing from the totals, more of them for a team attacking down the screen.
// The option counts a goalie's stick deflection while the shot flag
// (sflags2 sf2shot) stands, with the clock running and not in a highlight.
// It clears the flag, so the shot counts once, and enters ChkShotStat at
// .addShot with the shooter (shotplayer) in d0 and its own stack frame,
// past .Cwdupdate, so the crowd meter, which play reads, is left as it was:
// statistics only. bsr.w a2touchpuck / bra.w deflect at $151D6 becomes a
// call to the code below, which ends with both. (Match Viewer built and
// tested it: over 1,200 shots, each changed by at most one shot on goal, and
// play the same.)
const STICK_HOOK: Hook = { at: 0x151d6, original: bytes('6100 AF66 6000 0528') }
// tst.w position(a2); bne .touch; btst #0,(sflags).w; bne .touch; btst #4,(sflags).w; bne .touch;
// bclr #sf2shot,(sflags2).w; beq .touch; pea .touch(pc); movem.l d0-d1/a1-a3,-(sp);
// move.w (shotplayer).w,d0; jmp .addShot; .touch: jsr a2touchpuck; addq.l #4,sp; jmp deflect
export const STICK_CODE = bytes(
  '4A6A 0034 662A 0838 0000 C2EA 6622 0838 0004 C2EA 661A 08B8 0004 C2EE 6712 487A 0010 48E7 C070 3038 BED8 4EF9 0001 2FD0 4EB9 0001 013E 588F 4EF9 0001 5704',
)

// With the shot map in, the code's bclr of the shot flag (STICK_CODE + 22) is a jsr to the shot map's Count, which
// does the same test and clear and leaves Z as the bclr does: the stick code goes to .addShot past ChkShotStat's bclr,
// where the shot map settles a shot, so its saves stayed missed on the map (the review of 2026-12-15). The shot map
// writes and takes out the jsr.
export const STICK_BCLR = 22
// Where the code is, and where its jsr to the shot map's Count goes (null: the bclr as it was).
export function stickIn(rom: Uint8Array): { target: number; count: number | null } | null {
  const target = hooked(rom, STICK_HOOK, STICK_CODE.subarray(0, STICK_BCLR))
  if (target === null) return null
  const rest = STICK_BCLR + 6
  if (!is(rom, target + rest, STICK_CODE.subarray(rest))) return null
  if (is(rom, target + STICK_BCLR, STICK_CODE.subarray(STICK_BCLR, rest))) return { target, count: null }
  return readU16(rom, target + STICK_BCLR) === OP_JSR ? { target, count: readU32(rom, target + STICK_BCLR + 2) } : null
}

const stickShots: Part<boolean> = {
  detect(rom) {
    if (is(rom, STICK_HOOK.at, STICK_HOOK.original)) return false
    return stickIn(rom) === null ? undefined : true
  },
  remove(rom) {
    const target = stickIn(rom)?.target ?? null
    if (target === null) return
    erase(rom, target, STICK_CODE.length)
    rom.set(STICK_HOOK.original, STICK_HOOK.at)
  },
  apply(work, value) {
    if (value) hook(work, STICK_HOOK, STICK_CODE)
  },
}

// A team's power play and penalty kill ratings share a byte. The original
// data, and the community, have the power play in the high half, but the game
// adds the low half on the power play and takes the high half off on the
// penalty kill (the Genesis disassembly calls it a bug). The fix reads them
// the other way round, in the same room:
//   move.b 1(a0),(PPBonus).w / andi.b #$F,(PPBonus).w
//   becomes  move.b 1(a0),d0 / lsr.b #4,d0 / move.b d0,(PPBonus).w / nop
//   move.b 1(a0),d0 / lsr.b #4,d0 / neg.b d0 / move.b d0,(PKBonus).w
//   becomes  moveq #$F,d0 / and.b 1(a0),d0 / neg.b d0 / move.b d0,(PKBonus).w
// d0 is loaded afresh straight after either, so using it changes nothing else.
const ppPkFix = switchPart(
  0x15b1e,
  bytes('11E8 0001 CF2E 0238 000F CF2E 6000 000E 1028 0001 E808 4400 11C0 CF2F'),
  bytes('1028 0001 E808 11C0 CF2E 4E71 6000 000E 700F C028 0001 4400 11C0 CF2F'),
)

// ---------------------------------------------------------------------- play
// How the game plays. Each of these is a number or an instruction changed
// where it stands in the game's code; none adds code of its own. They were
// found and posted on the NHL94 forums:
//   the C-then-B check bug, and how far a goalie roams        smozoma
//   how long a goalie holds the puck                clockwise and smozoma
//   energy, the speed burst, stopping and turning    wboy, with Tony H
//   the clocks      Brodeur30, smozoma, kingraph and AverageRangersFan

// A number in the game's code, known by the instruction just before it. Some
// are kept as the negative of what they mean, for the other end of the ice.
export interface NumberSite {
  at: number
  lead: Uint8Array
  negative?: boolean
}
export const site = (at: number, lead: string, negative = false): NumberSite => ({ at, lead: bytes(lead), negative })

export function readSite(rom: Uint8Array, { at, lead, negative }: NumberSite): number | undefined {
  if (!is(rom, at - lead.length, lead)) return undefined
  const value = readU16(rom, at)
  if (!negative) return value
  const signed = value >= 0x8000 ? value - 0x10000 : value
  return signed <= 0 ? -signed : undefined
}
export const writeSite = (rom: Uint8Array, { at, negative }: NumberSite, value: number) => writeU16(rom, at, (negative ? -value : value) & 0xffff)

// One number kept in one or more places, which have to agree.
export function numberPart(sites: NumberSite[], original: number): Part<number> {
  return {
    detect(rom) {
      const values = sites.map((each) => readSite(rom, each))
      return values.every((value) => value === values[0]) ? values[0] : undefined
    },
    remove: (rom) => sites.forEach((each) => writeSite(rom, each, original)),
    apply: (work, value) => sites.forEach((each) => writeSite(work.rom, each, value)),
  }
}

// An instruction that is either the original game's or its replacement.
export function switchPart(at: number, original: Uint8Array, hacked: Uint8Array): Part<boolean> {
  return {
    detect: (rom) => (is(rom, at, original) ? false : is(rom, at, hacked) ? true : undefined),
    remove: (rom) => rom.set(original, at),
    apply: (work, value) => void (value && work.rom.set(hacked, at)),
  }
}

// See CheckFix.
const CHECK_BASE_AT = 0x13d6c
const CHECK_BASES: Record<CheckFix, Uint8Array> = {
  off: bytes('6700 0004 E340'),
  all120: bytes('6700 0004 4E71'),
  all240: bytes('4E71 4E71 E340'),
}
const checkFix: Part<CheckFix> = {
  detect: (rom) => (Object.keys(CHECK_BASES) as CheckFix[]).find((value) => is(rom, CHECK_BASE_AT, CHECK_BASES[value])),
  remove: (rom) => rom.set(CHECK_BASES.off, CHECK_BASE_AT),
  apply: (work, value) => work.rom.set(CHECK_BASES[value], CHECK_BASE_AT),
}

// A goalie holding the puck is whistled when a count of sixtieths of a second
// runs out. The count can be made longer, or never be counted down.
const holdFrames = numberPart([site(0x1530e, '357C')], NO_HACKS.goalieHold)
const holdCounted = switchPart(0xd4c6, bytes('9F6B'), bytes('6002'))
const goalieHold: Part<number> = {
  detect(rom) {
    const [frames, never] = [holdFrames.detect(rom), holdCounted.detect(rom)]
    if (frames === undefined || never === undefined || frames === 0) return undefined
    return never ? 0 : frames
  },
  remove(rom) {
    holdFrames.remove(rom)
    holdCounted.remove(rom)
  },
  apply(work, value) {
    if (value === 0) holdCounted.apply(work, true)
    else holdFrames.apply(work, value)
  },
}

// A goalie who catches the puck in a dive gets a hold count of only 5, counted
// once they stand up: puckglue's move.w #5,temp5(a2) after cmpi.w #SPAgdive.
const diveFrames = numberPart([site(0x1531e, '357C')], NO_HACKS.diveHold)
// A number the setting cannot hold (such as 0) reads as unknown, so the ROM's other hacks can still change.
const diveHold: Part<number> = {
  ...diveFrames,
  detect(rom) {
    const frames = diveFrames.detect(rom)
    return frames !== undefined && frames >= HACK_RANGES.diveHold[0] && frames <= HACK_RANGES.diveHold[1] ? frames : undefined
  },
}

// Where a goalie may go. Without the puck they are kept in a box in front of their
// net; play is whistled if a goalie a person controls crosses a line, with
// the puck or without it.
const goalieWidth = numberPart([site(0xb632, '0C53'), site(0xb650, '0C53', true)], NO_HACKS.goalieWidth)
const goalieOut = numberPart([site(0xb66a, '0C6B'), site(0xb674, '0C6B', true)], NO_HACKS.goalieOut)
const goalieLine = numberPart([site(0xd3ea, 'B27C'), site(0xd3f2, 'B27C', true)], NO_HACKS.goalieLine)

// With line changes on, a player loses energy each moment on the ice and
// gains it on the bench. The first switch stops the loss being kept.
const stamina = switchPart(0x15782, bytes('3580'), bytes('6002'))
const energyDrain = numberPart([site(0x10d42, '0440')], NO_HACKS.energyDrain)
const energyRecovery = numberPart([site(0x7a1a, '0672')], NO_HACKS.energyRecovery)
// .sube, the drain each 128 frames on the ice: tst.w OptLine / bne.w rtss2 becomes bra.w rtss2, so it never runs.
const noSkatingDrain = switchPart(0x10d2a, bytes('6600'), bytes('6000'))
// burst: subi.w #$CC,d0 before setpde, with line changes on.
const burstEnergy = numberPart([site(0xbb72, '0440')], NO_HACKS.burstEnergy)

// The C button's push. The original game works it out from the player's
// energy, 32 at the most; the hack makes it one number for everybody.
const BURST_AT = 0xbb88
const BURST_ORIGINAL = bytes('EE48')
const OP_MOVEQ_D0 = 0x70
const speedBurst: Part<number> = {
  detect(rom) {
    if (is(rom, BURST_AT, BURST_ORIGINAL)) return 0
    const value = rom[BURST_AT + 1]
    return rom[BURST_AT] === OP_MOVEQ_D0 && value >= 1 && value <= 0x7f ? value : undefined
  },
  remove: (rom) => rom.set(BURST_ORIGINAL, BURST_AT),
  apply: (work, value) => void (value > 0 && work.rom.set([OP_MOVEQ_D0, value], BURST_AT)),
}

// How fast a skater loses speed when they reverse, one place for each direction.
const turnRate = numberPart([site(0x10e24, '066B'), site(0x10e32, '046B'), site(0x10e48, '066B'), site(0x10e56, '046B')], NO_HACKS.turnRate)

// The game clock and the penalty shot clock each take a number from a count
// every sixtieth of a second and tick when it runs out; the penalty clock
// ticks every so many sixtieths. The original game's run two and a half
// times as fast as a real clock.
const CLOCK_SITES = [site(0x15dec, '0478'), site(0x128cc, '0678'), site(0x15e32, '0478')]
const CLOCK_VALUES = { original: [0x0aaa, 0x0018, 0x0aaa], realTime: [0x0444, 0x003c, 0x0444] }
const clock: Part<boolean> = {
  detect(rom) {
    const values = CLOCK_SITES.map((each) => readSite(rom, each))
    if (values.every((value, i) => value === CLOCK_VALUES.original[i])) return false
    return values.every((value, i) => value === CLOCK_VALUES.realTime[i]) ? true : undefined
  },
  remove: (rom) => CLOCK_SITES.forEach((each, i) => writeSite(rom, each, CLOCK_VALUES.original[i])),
  apply: (work, value) => void (value && CLOCK_SITES.forEach((each, i) => writeSite(work.rom, each, CLOCK_VALUES.realTime[i]))),
}

// ------------------------------------------------------------- injuries
// From the forum (chaos) and the Genesis disassembly (Match Viewer). FallDown
// makes a hit an injury past one last test, btst #gmclock then bne.w .22 at
// $14440; setInjuryType then takes the checker's Fighting / 4 (0 to 3): 0 is
// for the period (bne.w .not0 at $14508 not taken), 3 for the game (beq.w
// .injurygame at $14520), and 1 or 2 for the period unless chkFgtBit1 says
// the game. Never: the bne.w becomes bra.w, so the hit is a fall and nothing
// more. Every injury for the period: the bne.w at $14508 becomes two NOPs
// (the forum's change at $14536 misses Fighting 12 and more). For the game:
// $14508 and $14520 become bra.w. A penalty but no injury (Match Viewer's):
// the call of setInjuryType at $14450 and the injury countdown, move.w
// #4,(InjCntDown).w at $1446A, become NOPs, so the penalty is called with no
// injury box, and the player lies down for about 10 seconds and skates on.
// All five tested in the game by Match Viewer. A long fall instead (Match
// Viewer's): the call of setInjuryType at $14450 becomes bra.w .22 ($14494), the
// ordinary fall's end, so there is no injury, no box and no penalty; and
// SPAinjuryfall's two lists, which fall and then lie for ever, become a back
// fall that gets up (SPFfallback+1, 6; +2, the lying time; +3, 8; SPFduck,
// -8; and +17 / +18 / +19 with SPFduck+4), lying 300 ticks (about 5 seconds;
// an ordinary fall lies 100). Nothing else uses SPAinjuryfall with no
// injuries; and FallDown skips a player in it, so they are not knocked down
// again while they lie there. Head bleeding rewrites the same lists for its
// frames, and with no injuries would never show, so the two do not go
// together.

const INJURY_SITES = [0x14440, 0x14508, 0x14520, 0x14450, 0x1446a]
const INJURY_KEPT = ['6100005A', '31FC0004C3EC']
const INJURY_BYTES: Record<Injuries, string[]> = {
  original: ['66000052', '66000012', '67000018', ...INJURY_KEPT],
  never: ['60000052', '66000012', '67000018', ...INJURY_KEPT],
  penaltyOnly: ['66000052', '66000012', '67000018', '4E714E71', '4E714E714E71'],
  period: ['66000052', '4E714E71', '67000018', ...INJURY_KEPT],
  game: ['66000052', '60000012', '60000018', ...INJURY_KEPT],
  // bra.w .22 ($14494, move.w #SFXcrowdcheer,-(sp)): $14494 - $14452. (The first build said $46, 4 bytes past it,
  // which skipped the push and hung the game; Match Viewer found it.)
  longFall: ['66000052', '66000012', '67000018', '60000042', '31FC0004C3EC'],
}
const INJURY_LISTS = [0x6f8a, 0x6f9a]
export const LONG_FALL_TICKS = 300
const FALL_LISTS = {
  original: ['0111 0006 0112 0006 0113 001E 0113 FC00', '0121 0006 0122 0006 0123 001E 0123 FC00'],
  longFall: [`0112 0006 0113 ${LONG_FALL_TICKS.toString(16).padStart(4, '0')} 0114 0008 0151 FFF8`, `0122 0006 0123 ${LONG_FALL_TICKS.toString(16).padStart(4, '0')} 0124 0008 0155 FFF8`],
}
const listsAre = (rom: Uint8Array, which: keyof typeof FALL_LISTS) => INJURY_LISTS.every((at, i) => is(rom, at, bytes(FALL_LISTS[which][i])))

const injuries: Part<Injuries> = {
  detect(rom) {
    const value = (Object.keys(INJURY_BYTES) as Injuries[]).find((each) => INJURY_SITES.every((at, i) => is(rom, at, bytes(INJURY_BYTES[each][i]))))
    if (value === 'longFall') return listsAre(rom, 'longFall') ? value : undefined
    return value
  },
  remove(rom) {
    INJURY_SITES.forEach((at, i) => rom.set(bytes(INJURY_BYTES.original[i]), at))
    if (listsAre(rom, 'longFall')) INJURY_LISTS.forEach((at, i) => rom.set(bytes(FALL_LISTS.original[i]), at))
  },
  apply(work, value) {
    if (value === 'longFall') {
      if (!listsAre(work.rom, 'original')) {
        throw new HackError(
          "A long fall instead of an injury needs the injury animation as the original game has it. If this ROM has head bleeding, take it out first: with no injuries, the blood would never show.",
        )
      }
      INJURY_LISTS.forEach((at, i) => work.rom.set(bytes(FALL_LISTS.longFall[i]), at))
    }
    INJURY_SITES.forEach((at, i) => work.rom.set(bytes(INJURY_BYTES[value][i]), at))
  },
}

// -------------------------------------------------- injury penalty names
// The penalty a hit that injures draws is always $12, Roughing (the first Roughing of the rule messages). This shows it
// as one of four: the ROM's own name, Elbowing, Kneeing or Boarding. The penalty stays $12 in the game (its minutes,
// its log, what save states say); only its name is chosen where it is shown, by the seconds played in the period (its
// low two bits) when it was called. The clock stands still from the call until play goes on, and the log has the same
// time, so the call and the Penalty Summary say the same. Two places of prefmes get a1 = the name of penalty d0
// (movea.l #Penaltylist,a1 / adda.w 0(a1,d0.w),a1 / addq.w #2,a1, now jsr / 3 nop), and DisplayPenaltyEntry ends lea
// 2(a3),a1 / jmp print (a3 the penalty's record, d3 its place in PenSum; now jmp / 2 nop).
const INJURY_NAME_AT = [0x127b2, 0x1280a]
const INJURY_NAME_PLACE = bytes('227C 0001 8E0C D2F1 0000 5449')
const INJURY_NAME_LOG_AT = 0x93ba
const INJURY_NAME_LOG = bytes('43EB 0002 4EF9 0001 1BA4')
export const INJURY_NAMES = ['Elbowing', 'Kneeing', 'Boarding']
const injuryNameStrings = INJURY_NAMES.map((name) => {
  const padded = name.length % 2 ? `${name}\0` : name
  return [0, padded.length + 2, ...[...padded].map((letter) => letter.charCodeAt(0))]
})
export const INJURY_NAME_CODE = Uint8Array.from([
  // +$00, d0 a penalty: not $12, its own name; else the time (PerTimeTotal - gameclock) and on to the choice.
  ...bytes('0C40 0012 670E 227C 0001 8E0C D2F1 0000 5449 4E75 3038 C46C 9078 C468'),
  // +$1C, d0 the time: a1 = one of the three names, or $12's own.
  ...bytes('0240 0003 670C D040 43FA 0038 D2F1 00FE 4E75 227C 0001 8E0C D2E9 0012 5449 4E75'),
  // +$3C, the log's entry: a1 = its name, by its own time for $12; jmp print.
  ...bytes('43EB 0002 307C C5DE 1030 3002 0200 007F 0C00 0012 6606 3030 3000 61C4 4EF9 0001 1BA4'),
  // +$5E: where each name is from here, and the names.
  ...injuryNameStrings.flatMap((_, i) => [0, injuryNameStrings.slice(0, i).reduce((sum, name) => sum + name.length, injuryNameStrings.length * 2)]),
  ...injuryNameStrings.flat(),
])
const INJURY_NAME_LOG_ENTRY = 0x3c
const injuryNamesAt = (rom: Uint8Array): number | null => {
  const base = readU32(rom, INJURY_NAME_AT[0] + 2)
  const calls = INJURY_NAME_AT.every((at) => is(rom, at, bytes(`4EB9 ${hex8(base)} 4E71 4E71 4E71`)))
  return calls && is(rom, INJURY_NAME_LOG_AT, bytes(`4EF9 ${hex8(base + INJURY_NAME_LOG_ENTRY)} 4E71 4E71`)) && is(rom, base, INJURY_NAME_CODE) ? base : null
}
const injuryNames: Part<boolean> = {
  detect(rom) {
    if (INJURY_NAME_AT.every((at) => is(rom, at, INJURY_NAME_PLACE)) && is(rom, INJURY_NAME_LOG_AT, INJURY_NAME_LOG)) return false
    return injuryNamesAt(rom) !== null ? true : undefined
  },
  remove(rom) {
    const base = injuryNamesAt(rom)
    if (base === null) return
    erase(rom, base, INJURY_NAME_CODE.length)
    for (const at of INJURY_NAME_AT) rom.set(INJURY_NAME_PLACE, at)
    rom.set(INJURY_NAME_LOG, INJURY_NAME_LOG_AT)
  },
  apply(work, value) {
    if (!value) return
    const base = place(work, INJURY_NAME_CODE)
    for (const at of INJURY_NAME_AT) work.rom.set(bytes(`4EB9 ${hex8(base)} 4E71 4E71 4E71`), at)
    work.rom.set(bytes(`4EF9 ${hex8(base + INJURY_NAME_LOG_ENTRY)} 4E71 4E71`), INJURY_NAME_LOG_AT)
  },
}

// ------------------------------------------------------------- referees
// The judgement penalties (holding and hooking after a hold, tripping after a
// B-check, charging and roughing after a check) all roll checkagr: d0 =
// randomd0(((40 - Agr) / 2) x 13), doubled for a player on a pad and halved
// near the puck, and the caller calls the penalty when d0 is small (holding
// 6 or less, tripping and charging 4, roughing 3). The x 13 (mulu.w #$D,d0
// at $13E30) sets how strict the referee is: a call is about (threshold + 1) /
// range, so a larger multiplier calls fewer, every player's Aggression
// counting as before. Goalie interference rolls on its own, randomd0($28 -
// Agr) <= 4 at $13CA8 (collide .ci), so its threshold moves to match (calls
// (t + 1) / 5 as often). EVO v0.4 replaced that roll with its own code: there
// only the multiplier changes.
const REFEREE_AT = 0x13e26
const REFEREE_LEAD = bytes('303C 0028 902B 0073 E208 C0FC') // move.w #$28,d0 / sub.b aggress(a3),d0 / lsr.b #1,d0 / mulu.w #
const INTERFERENCE_AT = 0x13c9c
const INTERFERENCE_LEAD = bytes('303C 0028 902B 0073 6100 D3E0 B07C') // move.w #$28,d0 / sub.b aggress(a3),d0 / bsr.w randomd0 / cmp.w #
const REFEREE_LEVELS: Record<Referees, { multiplier: number; interference: number }> = {
  veryLenient: { multiplier: 26, interference: 2 },
  lenient: { multiplier: 17, interference: 3 },
  original: { multiplier: 13, interference: 4 },
  strict: { multiplier: 9, interference: 6 },
  veryStrict: { multiplier: 6, interference: 10 },
}
const refereeLevel = (rom: Uint8Array, key: 'multiplier' | 'interference', at: number) =>
  (Object.keys(REFEREE_LEVELS) as Referees[]).find((level) => readU16(rom, at) === REFEREE_LEVELS[level][key])
const interferenceHere = (rom: Uint8Array) => is(rom, INTERFERENCE_AT, INTERFERENCE_LEAD)
const referees: Part<Referees> = {
  detect(rom) {
    if (!is(rom, REFEREE_AT, REFEREE_LEAD)) return undefined
    const level = refereeLevel(rom, 'multiplier', REFEREE_AT + REFEREE_LEAD.length)
    if (!level || !interferenceHere(rom)) return level
    return refereeLevel(rom, 'interference', INTERFERENCE_AT + INTERFERENCE_LEAD.length) === level ? level : undefined
  },
  remove(rom) {
    if (!is(rom, REFEREE_AT, REFEREE_LEAD)) return
    writeU16(rom, REFEREE_AT + REFEREE_LEAD.length, REFEREE_LEVELS.original.multiplier)
    if (interferenceHere(rom)) writeU16(rom, INTERFERENCE_AT + INTERFERENCE_LEAD.length, REFEREE_LEVELS.original.interference)
  },
  apply(work, value) {
    if (value === 'original' || !is(work.rom, REFEREE_AT, REFEREE_LEAD)) return
    writeU16(work.rom, REFEREE_AT + REFEREE_LEAD.length, REFEREE_LEVELS[value].multiplier)
    if (interferenceHere(work.rom)) writeU16(work.rom, INTERFERENCE_AT + INTERFERENCE_LEAD.length, REFEREE_LEVELS[value].interference)
  },
}

// --------------------------------------------------------- fight momentum
// With chaos's fighting, the team whose fighter wins a fight gets the crowd's
// boost, +2 Agility and +2 Speed for its skaters (not the goalie), on top of
// any crowd boost, for 90 seconds of play. chkhit's .FightFall (in the fight
// block, FIGHT_WINNER_AT) is the only place a fight gets its winner (a0) and
// loser (a3); its move.w #$FFFF,$44(a0) becomes a jsr that keeps the winner's
// team bit (pflags bit 6, $00 home / $40 visitors) at $FFF750 and sets the
// timer at $FFF752 to 90, then does the move. updatepentime calls
// updatePPTeamTime once a second of the clock and never while it is stopped
// ($128DA, jsr $FE14C), so a jsr there counts the timer down and goes on to it.
// playeracc's two crowd boosts (agility at $10C02, speed at $10C86: btst #1,
// sflags8 / bne / btst #6,sflags7 / beq / addq.b #2,d2) become a jsr (doing the
// same) and a bra past them; the code adds 2 more for a skater of the boosted
// team while the timer runs and the clock runs, and the speed is clamped at $1E
// as before (above 31 it would wrap to the slowest). StartGame's clr.w $C466 /
// clr.w $C46E at $77C0 (the pair after giveaways' $77B8) also clears both. A
// second fight hands the boost to its winner's team and starts the 90 seconds
// again; the timer carries over intermissions. RAM from Match Viewer: $FFE000
// to $FFFEBF is never written by the game or the ROMs tried.
const MOMENTUM_AGILITY: Hook = { at: 0x10c02, original: bytes('0838 0001 C2FE 6600 000C') }
const MOMENTUM_SPEED: Hook = { at: 0x10c86, original: bytes('0838 0001 C2FE 6600 000C') }
const MOMENTUM_TICK_AT = 0x128da
const MOMENTUM_CLEAR: Hook = { at: 0x77c0, original: bytes('4278 C466 4278 C46E') }
const MOMENTUM_WINNER = bytes('317C FFFF 0044')
// After each boost's jsr, a bra.w past the rest of the original test: to $10C18 and to $10CA8.
const MOMENTUM_SKIPS = [bytes('6000 000E'), bytes('6000 001A')]
const MOMENTUM_ENTRIES = { agility: 0x34, speed: 0x50, tick: 0x76, clear: 0x86, winner: 0x98 }
const momentumCode = (tickTarget: number) =>
  bytes(
    [
      // 00 on: Z set when a3 gets the boost (d3 kept)
      '48E7 1000 4A78 F752 6720 0838 0000 C2EA 6618 4A6B 0034 6712 162B 0062 0203 0040 B638 F750 4CDF 0008 4E75',
      '4CDF 0008 023C 00FB 4E75',
      // 34 agility
      '0838 0001 C2FE 6608 0838 0006 C2FC 6702 5402 6100 FFB8 6602 5402 4E75',
      // 50 speed, clamped at $1E
      '0838 0001 C2FE 6608 0838 0006 C2FC 6702 5402 6100 FF9C 6602 5402 B43C 001E 6F04 143C 001E 4E75',
      // 76 tick, then on to updatePPTeamTime
      `4A78 F752 6704 5378 F752 4EF9 ${tickTarget.toString(16).padStart(8, '0')}`,
      // 86 clear at the game's start
      '4278 C466 4278 C46E 4278 F750 4278 F752 4E75',
      // 98 winner
      '11E8 0062 F750 0238 0040 F750 31FC 005A F752 317C FFFF 0044 4E75',
    ].join(' '),
  )
// Where the tick's jsr goes in a ROM without momentum, or where the momentum code is in one with it.
const momentumBase = (rom: Uint8Array): number | null => {
  if (readU16(rom, MOMENTUM_TICK_AT) !== OP_JSR) return null
  const target = readU32(rom, MOMENTUM_TICK_AT + 2) - MOMENTUM_ENTRIES.tick
  if (target < 0 || target + 0xb2 > rom.length) return null
  const tickTarget = readU32(rom, target + MOMENTUM_ENTRIES.tick + 12)
  return is(rom, target, momentumCode(tickTarget)) ? target : null
}
const momentumOriginal = (rom: Uint8Array) =>
  readU16(rom, MOMENTUM_TICK_AT) === OP_JSR &&
  [MOMENTUM_AGILITY, MOMENTUM_SPEED, MOMENTUM_CLEAR].every((h) => is(rom, h.at, h.original)) &&
  momentumBase(rom) === null
const fightMomentum: Part<boolean> = {
  detect(rom) {
    const base = momentumBase(rom)
    if (base === null) return momentumOriginal(rom) ? false : undefined
    const hooks = [MOMENTUM_AGILITY, MOMENTUM_SPEED].every(
      (h, i) => readU16(rom, h.at) === OP_JSR && readU32(rom, h.at + 2) === base + [MOMENTUM_ENTRIES.agility, MOMENTUM_ENTRIES.speed][i] && is(rom, h.at + 6, MOMENTUM_SKIPS[i]),
    )
    const cleared = readU16(rom, MOMENTUM_CLEAR.at) === OP_JSR && readU32(rom, MOMENTUM_CLEAR.at + 2) === base + MOMENTUM_ENTRIES.clear
    const won = readU16(rom, FIGHT_WINNER_AT) === OP_JSR && readU32(rom, FIGHT_WINNER_AT + 2) === base + MOMENTUM_ENTRIES.winner
    return hooks && cleared && won ? true : undefined
  },
  remove(rom) {
    const base = momentumBase(rom)
    if (base === null) return
    const tickTarget = readU32(rom, base + MOMENTUM_ENTRIES.tick + 12)
    for (const h of [MOMENTUM_AGILITY, MOMENTUM_SPEED, MOMENTUM_CLEAR]) if (readU16(rom, h.at) === OP_JSR) rom.set(h.original, h.at)
    writeU32(rom, MOMENTUM_TICK_AT + 2, tickTarget)
    if (FIGHT_WINNER_AT + 6 <= rom.length && readU16(rom, FIGHT_WINNER_AT) === OP_JSR && readU32(rom, FIGHT_WINNER_AT + 2) === base + MOMENTUM_ENTRIES.winner)
      rom.set(MOMENTUM_WINNER, FIGHT_WINNER_AT)
    erase(rom, base, momentumCode(tickTarget).length)
  },
  apply(work, value) {
    if (!value) return
    // Without fighting there are no fights to win: nothing to do (the page offers it only with fighting).
    if (!fightCodeIn(work.rom) || !(FIGHT_WINNER_AT + 6 <= work.rom.length && is(work.rom, FIGHT_WINNER_AT, MOMENTUM_WINNER))) return
    if (!momentumOriginal(work.rom)) throw new HackError("Fight momentum needs the game's skating and penalty clock as the original game has them, and this ROM has them changed.")
    const tickTarget = readU32(work.rom, MOMENTUM_TICK_AT + 2)
    const base = place(work, momentumCode(tickTarget))
    writeHook(work.rom, MOMENTUM_AGILITY, base + MOMENTUM_ENTRIES.agility)
    work.rom.set(MOMENTUM_SKIPS[0], MOMENTUM_AGILITY.at + 6)
    writeHook(work.rom, MOMENTUM_SPEED, base + MOMENTUM_ENTRIES.speed)
    work.rom.set(MOMENTUM_SKIPS[1], MOMENTUM_SPEED.at + 6)
    writeU32(work.rom, MOMENTUM_TICK_AT + 2, base + MOMENTUM_ENTRIES.tick)
    writeHook(work.rom, MOMENTUM_CLEAR, base + MOMENTUM_ENTRIES.clear)
    writeU16(work.rom, FIGHT_WINNER_AT, OP_JSR)
    writeU32(work.rom, FIGHT_WINNER_AT + 2, base + MOMENTUM_ENTRIES.winner)
  },
}

// ------------------------------------------------------------- fights 4 on 4
// With chaos's fighting: each team is a skater short for as long as its fighter
// is in the box, whatever the fight's time, where the two are sent off together
// with no one short (fightpairing.ts). The pairing never happens, so the two
// count and come out as any other penalty does. A fighter hurt in it needs two
// changes more, as their box time has bit 12 ($1000, out for the game), which
// the game takes for no one short:
// - InProgress_ap, counting who is off the ice, passes over bit 12 (btst #4 /
//   bne.w); now over a time that has run out (move.w #$7FF,d2 / and.w
//   tmpdst(a2,d0.w),d2 / beq.s), so a hurt fighter counts until it has.
// - updatepentime_ut counts a hurt player down on their own and at the end
//   leaves $1000 (the move.w at $1297E) and lets no one out. That becomes a jsr
//   to code that does it and then, for one not paired (bit 14 clear) and a team
//   not at six, has a substitute leave the box: the first player SetPlList wants
//   on the ice for one skater more (the current line, with its stand-ins) who is
//   not on it, their tmpdst made 0 and releasepl called. Nor one on the way: in
//   a line change the player to come is on the bench until the other is at the
//   door, and was on the ice twice (Match Viewer). With no one to come, the team
//   is at one more from the next line change.
// A goal and the power play clock pass over a hurt player too, as fightpairing.ts
// has them; here they count one until their time has run out (below).
const FOUR_COUNT = { at: 0x123fa, original: bytes('0832 0004 0066 6600 000C'), hacked: bytes('343C 07FF C472 0066 670A') }
const FOUR_OUT_HOOK: Hook = { at: 0x1297e, original: bytes('35BC 1000 0066') }
// - Two penalties of a team run at once, a third waits. With three in the box
//   updatepentime_ut looks only whether the second's time is up, for when the
//   first two end together; where the second ends alone, as a minor behind a
//   5-minute fighter does, a skater came out with two still off (Match Viewer).
//   A hurt fighter runs on their own, so one of those and two minors did it too.
//   Its tst.w tmpdst(a2,d0.w) / bne.w (then bsr releasepl) becomes a jsr / bne.s
//   to code that, the time up, lets one out only where the team is owed one:
//   tmap less than 6 less those still serving, at most two. The hurt fighter's
//   substitute, above, has the same test.
// Entered at 0 for a player of the list, at 6 for a hurt fighter: Z set where a skater is owed. It counts as
// InProgress_ap does: not the coincidental (bit 14), nor in NHL '95 the hurt (bit 12); in NHL 94, as FOUR_COUNT has it,
// a hurt fighter until their time has run out.
export const FOUR_OWED = bytes(
  [
    '4A72 0066 6634',
    // d1 = 6, less one for each serving, not under 4
    '48E7 7000 7206 7432 3632 2066 6F14 0803 000E 660E 0243 07FF 6708 0C41 0004 6702 5341 5542 6AE2',
    // more than tmap? cmp.w tmap(a2),d1 / registers / bgt.s: Z cleared, or set
    'B26A 0024 4CDF 000E 6E06 023C 00FB 4E75 003C 0004 4E75',
  ].join(' '),
)
export const FOUR_OWED95 = bytes(
  [
    '4A72 0068 663A',
    '48E7 7000 7206 7432 3632 2068 6F1A 0803 000E 6614 0803 000C 660E 0243 07FF 6708 0C41 0004 6702 5341 5542 6ADC',
    'B26A 0024 4CDF 000E 6E06 023C 00FB 4E75 003C 0004 4E75',
  ].join(' '),
)
const FOUR_OWED_HOOK = { at: 0x12952, original: bytes('4A72 0066 6600 000A') }
export const FOUR_OWED_BRANCH = { original: bytes('000A'), hacked: bytes('6608') }
const FOUR_OUT_LENGTH = 0x7a
const FOUR_OUT_CODE = bytes(
  [
    // d2 = their word / out for the game / paired, or no skater owed (bsr.w into FOUR_OWED, after this): no one comes out
    `3432 0066 35BC 1000 0066 0802 000E 6668 6100 ${(FOUR_OUT_LENGTH + 6 - 0x12).toString(16).padStart(4, '0')} 4E71 6660`,
    // registers kept; SetPlList for one more
    '48E7 FFFE 526A 0024 4EB9 0001 5832 536A 0024 387C CF14 7805',
    // each place but the goalie's and empty ones: d0 = the player
    '4A34 4006 672A 7000 1034 4000 6722 5340',
    // coming on in a line change already (newpnum of one of the team's six, from tmsort)?
    '366A 0022 7605 B02B 0061 47EB 0080 57CB FFF6 670C',
    // d0 = the player x 2; on the bench, or just let out?
    'D040 3232 0066 670E 5441 670A 51CC FFCE',
    // no one
    '526A 0024 600A',
    // let them out
    '4272 0066 4EB9 0001 29D2',
    '4CDF 7FFF 4E75',
    Array.from(FOUR_OWED, (b) => b.toString(16).padStart(2, '0')).join(''),
  ].join(' '),
)
const fourOwedIn = (rom: Uint8Array): boolean | undefined => {
  if (is(rom, FOUR_OWED_HOOK.at, FOUR_OWED_HOOK.original)) return false
  const base = hooked(rom, FOUR_OUT_HOOK, FOUR_OUT_CODE)
  const { at } = FOUR_OWED_HOOK
  return base !== null && readU16(rom, at) === OP_JSR && readU32(rom, at + 2) === base + FOUR_OUT_LENGTH && is(rom, at + 6, FOUR_OWED_BRANCH.hacked) ? true : undefined
}
// - A power-play goal (PenGoalStuff) lets out the first in the box who is not
//   coincidental, in the order they went in. A fighter goes in before the
//   teammate serving the instigator's minor, so with a 5-minute fight a goal let
//   the fighter out, and from the minor's end the team that started the fight
//   had the power play for what was left of the other's major. Now it is the one
//   with the least time left (the first of those with the same), as in hockey,
//   where a goal ends a minor. The step that takes the next of the list (clr.w
//   d2 / move.b (a0)+,d2 / bmi.w out) becomes a jsr / bmi.s: code that finds
//   them, points a0 past them and has them in d2; with no one to let out d2 is
//   -1, the list's end.
// The same in NHL '95 (nhl95hacks.ts), tmpdst at $68 there.
export const fourGoalCode = (tmpdst: string) =>
  bytes(
    [
      '2F0B 2648 323C 7FFF',
      // each in the box: not the coincidental; less time than the least so far?
      `4242 141B 6B1C 7040 C031 20${tmpdst} 66F2 3031 20${tmpdst} 0240 07FF B041 64E6 3200 41EB FFFF 60DE`,
      // movea.l (sp)+,a3 / clr.w d2 / cmpi.w #$7FFF,d1 / beq.s / move.b (a0)+,d2 / rts; moveq #-1,d2 / rts
      '265F 4242 0C41 7FFF 6704 1418 4E75 74FF 4E75',
    ].join(' '),
  )
export const FOUR_GOAL_ORIGINAL = bytes('4242 1418 6B00')
export const FOUR_GOAL_BRANCH = { original: bytes('002C'), hacked: bytes('6B2A') }
// In NHL 94 the hurt too (Match Viewer: a goal let no one out where a hurt fighter was all the team was short for), who
// are then out for the game, as when their time ends: the loop's own test (as fightpairing.ts has it) and its clr.w
// tmpdst(a1,d2.w) become andi.w #$1000,tmpdst(a1,d2.w) / three nops.
const FOUR_GOAL = hookedFix({ at: 0x1286c, original: FOUR_GOAL_ORIGINAL }, fourGoalCode('66'), [
  { at: 0x12872, ...FOUR_GOAL_BRANCH },
  { at: 0x12874, original: bytes('7050 C031 2066 66F0 4271 2066'), hacked: bytes('0271 1000 2066 4E71 4E71 4E71') },
])
// - The power play clock (GetLowestPen) goes by the times of both teams' boxes, and left out a hurt fighter's: 0:00, not
//   2:00, for a hurt fighter and an instigator against one fighter (Match Viewer). Each of its two loops takes a
//   player's word, passes over some and uses the rest as the time; now from a jsr that leaves the seconds alone, Z clear
//   for the coincidental and a time run out: move.w tmpdst,dN / btst #14,dN / bne.s / andi.w #$7FF,dN / beq.s / cmp.w
//   dN,dN / rts; andi #$FB,ccr / rts.
const FOUR_CLOCKS = [
  // The short team's box, d2: jsr / bne.s .getstatus / nop.
  hookedFix({ at: 0x12a3e, original: bytes('3432 2066 B47C') }, bytes('3432 2066 0802 000E 6608 0242 07FF 6704 B442 4E75 023C 00FB 4E75'), [
    { at: 0x12a44, original: bytes('1000 64EE'), hacked: bytes('66F0 4E71') },
  ]),
  // The other team's, d1: jsr, its bne.s kept, cmp.w d1,d0 / nop.
  hookedFix({ at: 0x12a68, original: bytes('7250 C233 2066') }, bytes('3233 2066 0801 000E 6608 0241 07FF 6704 B241 4E75 023C 00FB 4E75'), [
    { at: 0x12a70, original: bytes('B073 2066'), hacked: bytes('B041 4E71') },
  ]),
]
// These places with the option off: the original's or fightpairing.ts's.
const fourHurtIn = (rom: Uint8Array): boolean | undefined => {
  if (hurtTimesKnown(rom) && is(rom, 0x1286c, FOUR_GOAL_ORIGINAL) && is(rom, 0x12872, FOUR_GOAL_BRANCH.original) && is(rom, 0x12a3e, bytes('3432 2066')) && is(rom, 0x12a70, bytes('B073 2066'))) return false
  return hurtTimesRunAlone(rom) && [FOUR_GOAL, ...FOUR_CLOCKS].every((part) => part.detect(rom)) ? true : undefined
}
// - PenGoalStuff then always gives the team one skater more, with two of three
//   still off too, and nothing counts again until the next penalty. Its addq.w
//   #1,tmap(a1) / addq.w #1,tmPwrGoals(a2) becomes a jsr / nop to code that does
//   the first only where a skater is owed (exg a1,a2 around FOUR_OWED).
export const fourGoalOwedCode = (owed: Uint8Array) => Uint8Array.of(...bytes('C34A 6100 0016 C34A 6604 5269 0024 526A 0002 4E75'), ...owed)
export const FOUR_GOAL_OWED_ORIGINAL = bytes('5269 0024 526A')
export const FOUR_GOAL_OWED_NOP = { original: bytes('0002'), hacked: bytes('4E71') }
const FOUR_GOAL_OWED = hookedFix({ at: 0x1288a, original: FOUR_GOAL_OWED_ORIGINAL }, fourGoalOwedCode(FOUR_OWED), [{ at: 0x12890, ...FOUR_GOAL_OWED_NOP }])
const fightsFour: Part<boolean> = {
  detect(rom) {
    const parts = [
      fourHurtIn(rom),
      FOUR_GOAL_OWED.detect(rom),
      fourOwedIn(rom),
      pairingOff(rom, PAIR),
      is(rom, FOUR_COUNT.at, FOUR_COUNT.original) ? false : is(rom, FOUR_COUNT.at, FOUR_COUNT.hacked) ? true : undefined,
      is(rom, FOUR_OUT_HOOK.at, FOUR_OUT_HOOK.original) ? false : hooked(rom, FOUR_OUT_HOOK, FOUR_OUT_CODE) !== null ? true : undefined,
    ]
    return parts.every((part) => part === parts[0]) ? parts[0] : undefined
  },
  remove(rom) {
    if (!fightsFour.detect(rom)) return
    rom.set(FOUR_COUNT.original, FOUR_COUNT.at)
    erase(rom, hooked(rom, FOUR_OUT_HOOK, FOUR_OUT_CODE)!, FOUR_OUT_CODE.length)
    rom.set(FOUR_OUT_HOOK.original, FOUR_OUT_HOOK.at)
    rom.set(FOUR_OWED_HOOK.original, FOUR_OWED_HOOK.at)
    for (const part of [FOUR_GOAL, FOUR_GOAL_OWED, ...FOUR_CLOCKS]) part.remove(rom)
    // As the original game; a save has them as fightpairing.ts does where fights need it.
    fixHurtTimes(rom, false)
    setPairingOff(rom, PAIR, false)
  },
  // Without fighting there are no fights: nothing to do.
  apply(work, value) {
    if (!value || !fightCodeIn(work.rom)) return
    hook(work, FOUR_OUT_HOOK, FOUR_OUT_CODE)
    const base = hooked(work.rom, FOUR_OUT_HOOK, FOUR_OUT_CODE)!
    writeU16(work.rom, FOUR_OWED_HOOK.at, OP_JSR)
    writeU32(work.rom, FOUR_OWED_HOOK.at + 2, base + FOUR_OUT_LENGTH)
    work.rom.set(FOUR_OWED_BRANCH.hacked, FOUR_OWED_HOOK.at + 6)
    fixHurtTimes(work.rom, true)
    for (const part of [FOUR_GOAL, FOUR_GOAL_OWED, ...FOUR_CLOCKS]) part.apply(work, true)
    work.rom.set(FOUR_COUNT.hacked, FOUR_COUNT.at)
    setPairingOff(work.rom, PAIR, true)
  },
}

// --------------------------------------------------------- one fight a game
// With chaos's fighting, a player who has fought cannot start another fight
// that game. checkfight (in the fight block) tests its exits, then pushes
// d0-d4/a0-a3 and loads the puck (movea.l #puckx,a0 at FIGHT_ONCE_TEST_AT)
// for its faceoff test, then runs ChkFightValue both ways; at .cwd
// (FIGHT_ONCE_MARK_AT, addi.w #$3E8,(crowdlevel).w) the fight is on. The
// movea becomes a jsr to code that, when a2 or a3 has fought, drops its return
// and jumps to checkfight's .exit ($2003BA: the movem pop and rts), so no
// fight, no fighting majors and no instigator; the hit and any penalty called
// for it stay. Otherwise it does the movea. The addi becomes a jsr that marks
// a3 and a2, then does the addi. The marks: a bit a roster place, roster
// index $66(aN), the home team's in $FFF754-$FFF757, the visitors' (pflags
// $62 bit 6 set) in $FFF758-$FFF75B, past fight momentum's $FFF750-$FFF753.
// Cleared at each game's start: StartGame's jsr at $77D8 (jsr $F6E8A in the
// original game) goes to code that clears them and jumps on to its target.
// Not $77B8 to $77CC: giveaways, fight momentum and blocked shots hook those.
const ONCE_CLEAR_AT = 0x77d8
const ONCE_TEST = bytes('207C FFFF B74A') // movea.l #puckx,a0
const ONCE_MARK = bytes('0678 03E8 B89C') // addi.w #$3E8,(crowdlevel).w
const ONCE_ENTRIES = { test: 0, mark: 0x20, clear: 0x52 }
const ONCE_LENGTH = 0x60
const onceCode = (clearTarget: number) =>
  bytes(
    [
      // +0 test: a3, then a2; neither has fought: the movea; one has: on to .exit
      '204B 6130 0110 6610 204A 6128 0110 6608 207C FFFF B74A 4E75',
      '588F 4EF9 0020 03BA',
      // +$20 mark: a3 and a2, then the addi
      '204B 6110 01D0 204A 610A 01D0 0678 03E8 B89C 4E75',
      // +$34 a0 = the player: d0 = their bit (roster index, +32 for the visitors), a0 = its byte
      '7000 1028 0066 0828 0006 0062 6704 0640 0020 3200 E649 41F8 F754 D0C1 4E75',
      // +$52 clear at the game's start, then on to the jsr's own target
      `42B8 F754 42B8 F758 4EF9 ${clearTarget.toString(16).padStart(8, '0')}`,
    ].join(' '),
  )
// Where the one fight code is, from StartGame's jsr, if it is there.
const onceBase = (rom: Uint8Array): number | null => {
  if (readU16(rom, ONCE_CLEAR_AT) !== OP_JSR) return null
  const base = readU32(rom, ONCE_CLEAR_AT + 2) - ONCE_ENTRIES.clear
  if (base < 0 || base + ONCE_LENGTH > rom.length) return null
  return is(rom, base, onceCode(readU32(rom, base + ONCE_LENGTH - 4))) ? base : null
}
const onceHooked = (rom: Uint8Array, at: number, target: number) => at + 6 <= rom.length && readU16(rom, at) === OP_JSR && readU32(rom, at + 2) === target
const fightOnce: Part<boolean> = {
  detect(rom) {
    const base = onceBase(rom)
    if (base === null) {
      const plain = rom.length < FIGHT_ONCE_MARK_AT + 6 || fightState(rom) === 'none' || (is(rom, FIGHT_ONCE_TEST_AT, ONCE_TEST) && is(rom, FIGHT_ONCE_MARK_AT, ONCE_MARK))
      return readU16(rom, ONCE_CLEAR_AT) === OP_JSR && plain ? false : undefined
    }
    return onceHooked(rom, FIGHT_ONCE_TEST_AT, base + ONCE_ENTRIES.test) && onceHooked(rom, FIGHT_ONCE_MARK_AT, base + ONCE_ENTRIES.mark) ? true : undefined
  },
  remove(rom) {
    const base = onceBase(rom)
    if (base === null) return
    if (onceHooked(rom, FIGHT_ONCE_TEST_AT, base + ONCE_ENTRIES.test)) rom.set(ONCE_TEST, FIGHT_ONCE_TEST_AT)
    if (onceHooked(rom, FIGHT_ONCE_MARK_AT, base + ONCE_ENTRIES.mark)) rom.set(ONCE_MARK, FIGHT_ONCE_MARK_AT)
    writeU32(rom, ONCE_CLEAR_AT + 2, readU32(rom, base + ONCE_LENGTH - 4))
    erase(rom, base, ONCE_LENGTH)
  },
  // After fighting, whose code its two hooks go into. Without fighting there are no fights: nothing to do.
  apply(work, value) {
    if (!value || !fightCodeIn(work.rom)) return
    if (!is(work.rom, FIGHT_ONCE_TEST_AT, ONCE_TEST) || !is(work.rom, FIGHT_ONCE_MARK_AT, ONCE_MARK) || readU16(work.rom, ONCE_CLEAR_AT) !== OP_JSR) {
      throw new HackError("One fight a game needs the fighting code and the game's start as NOSE4Web puts them in, and this ROM has them changed.")
    }
    const base = place(work, onceCode(readU32(work.rom, ONCE_CLEAR_AT + 2)))
    writeU32(work.rom, ONCE_CLEAR_AT + 2, base + ONCE_ENTRIES.clear)
    for (const [at, entry] of [[FIGHT_ONCE_TEST_AT, ONCE_ENTRIES.test], [FIGHT_ONCE_MARK_AT, ONCE_ENTRIES.mark]]) {
      writeU16(work.rom, at, OP_JSR)
      writeU32(work.rom, at + 2, base + entry)
    }
  },
}

// ------------------------------------------------------ late checks start fights
// With chaos's fighting, the second late check (after the whistle) by the same
// checker on the same opponent in one stoppage starts a fight between them.
// Match Viewer's reading of collide94: CCStart (a3 the checker, a2 the one
// hit; only checks that connect reach it, once a check, on its first contact
// frame) has, for a check while the clock is stopped, btst #gmclock,(gmode).w /
// beq .nofight / move.w #$100,impact(a3) / move.w #$100,impact(a2); the two
// stores at $13D0A (12 bytes) become a jsr and three nops. The code does the
// stores, then counts the check unless: fighting is Off in the menu (the
// fighting setting's RAM, $FFF080), the game is over (gmeog, gmode bit 6), a
// highlight plays (gmhl, bit 4), it is past period 3 (gsp > 2, chaos's own
// rule; it covers NOSE4Web's season shootout, played at gsp 3, too), a
// shootout or penalty shot is on (gmode2 $C2FA bit 0, BA_PS_flags $C2F2 bit 2),
// the screen is side-on (sfhor, sflags bit 7: the box scene), a fight is on
// (the puck's pflags2 bit 0, $FFB7AD), the puck is on neither pucknorm ($18)
// nor punflip ($1A) (so not during a faceoff, puckfaceoff $1B, or its line-up,
// $1C), either player is a goalie (position $34 of 0 or less), or either is
// fighting, unavailable (injured, or going to or from the bench or box) or has
// caused a penalty (pflags2 $63 bits 0, 2 and 4: LATE_MASK). The count is
// kept by who the players are, not their SCnum slots (line changes swap
// those): a byte of the roster index ($66) with the team bit (pflags $62 bit
// 6), in 8 entries of 3 bytes (checker, the one hit, count 1) at $FFF064 to
// $FFF07B, the next entry to replace when all 8 are used at $FFF07C (Match
// Viewer found $FFF064-$FFF07F free on every league ROM measured; NOSE4Web's
// injury counts and lines are at $FFF000-$FFF062, the fighting setting at
// $FFF080, the season shootout from $FFF082). A pair already there starts the
// fight, which chaos's own code does: the code pushes d0-d4/a0-a3 as checkfight
// does, runs one fight a game's test if that option's jsr is at checkfight's
// $20025E (read while the game runs, so the two go in either order: a player
// who has fought then makes no fight, and the late check plays on as before),
// calls ChkFightValue from its bset #0,$63(a2) ($2004CA: both fight bits, then
// the instigator roll, about 1 in 4 by the frame counter, PenInst to a3's
// teammate, as for any fight, and none with no instigator penalties below) and
// jumps into checkfight at its fight-bit test ($2002E2): ChkCnt cleared, .cwd
// (the crowd, the scroll lock, the two facing each other, SF on each: the
// fighting majors, assfight, SPAfight), assfwatch for the others, the puck's
// fight flag and punflip, then .exit's pop and rts back. a4, which the
// instigator roll uses, is kept. With the fight on, the code drops its return
// and leaves CCStart (back to checkcheck), so CCStart's check animation, lock
// and FallDown do not override SPAfight; checkfight then runs in the same
// checkcx call and stops at the puck's fight flag. The count is cleared at
// each faceoff's drop, Endfaceoff's bclr #gmclock,(gmode).w at $FE40, and at
// each period's start, StartPer's cmpi.w #3,(gsp).w at $7866 (its bne.w
// follows and reads the flags the code leaves), which takes in the game's
// start: the Begin routine's clear stops at $FFDF02.
const LATE_HOOK: Hook = { at: 0x13d0a, original: bytes('377C 0100 0032 357C 0100 0032') }
const LATE_DROP: Hook = { at: 0xfe40, original: bytes('08B8 0000 C2EA') }
const LATE_PERIOD: Hook = { at: 0x7866, original: bytes('0C78 0003 C466') }
const LATE_ENTRIES = { check: 0, drop: 0x14c, period: 0x156 }
// Where the fighting setting's RAM word is in the code (tst.w (OptFight).w).
const LATE_RAM_AT = 0x12
// The pflags2 bits that keep a player out: fighting (0), unavailable (2: injured, as setInjuryType marks him, or
// going to or from the bench or the box) and has caused a penalty (4). The first version (LATE_MASK_FIRST) left
// out bit 2, so a player lying injured after the whistle could be checked into a fight (a league, 2026-12-07).
const LATE_MASK = 0x15
const LATE_MASK_FIRST = 0x11
// With latePenalty, penaltyAt is LATE_PENALTY_CODE's place and the one hit may have a penalty waiting (no bit 4).
const lateCode = (fightRamAt: number, mask = LATE_MASK, penaltyAt: number | null = null) =>
  bytes(
    [
      // +0 the two stores, then d0-d2/a0 kept
      '377C 0100 0032 357C 0100 0032 48E7 E080',
      // +$10 the tests: each bne.s / beq.s / bgt.s / ble.s to .out (+$82)
      `4A78 ${hex4(fightRamAt)} 676C`,
      '0838 0006 C2EA 6664 0838 0004 C2EA 665C 0C78 0002 C466 6E54',
      '0838 0000 C2FA 664C 0838 0002 C2F2 6644 0838 0007 C2EC 663C 0838 0000 B7AD 6634',
      `4A6B 0034 6F2E 4A6A 0034 6F28 70${hex2(mask)} C02B 0063 6620 70${hex2(penaltyAt === null ? mask : mask & ~0x10)} C02A 0063 6618`,
      // +$6A the puck's assignment: pucknorm or punflip on to .count (+$88)
      '41F8 B74A 3028 0036 1030 0038 0C00 0018 670C 0C00 001A 6706',
      // +$82 .out
      '4CDF 0107 4E75',
      // +$88 .count: d1 = the checker, d2 = the one hit (roster index, $40 for the visitors)
      '122B 0062 0201 0040 822B 0066 142A 0062 0202 0040 842A 0066',
      // +$A0 the pair among the 8 entries: on to .again (+$F2)
      '41F8 F064 7007 4A28 0002 670A B210 6606 B428 0001 673C 5648 51C8 FFEC',
      // +$BC a new pair: the first free entry, or the next in turn
      '41F8 F064 7007 4A28 0002 6720 5648 51C8 FFF6',
      '7000 1038 F07C 41F8 F064 D0C0 5600 0C00 0018 6502 7000 11C0 F07C',
      // +$E8 .put, then on to .out
      '10C1 10C2 10BC 0001 6090',
      // +$F2 .again: the entry freed, the fight started (.start, +$10C), and with it on, out of CCStart
      '4228 0002 4CDF 0107 2F0C 610E 285F 082B 0000 0063 6702 588F 4E75',
      // +$10C .start: checkfight's push, one fight a game's test if it is in, both fight bits and the instigator
      // roll, then checkfight's own start of the fight
      `48E7 F8F0 0C79 4EB9 ${hex8(FIGHT_ONCE_TEST_AT)} 6608 2079 ${hex8(FIGHT_ONCE_TEST_AT + 2)} 4E90`,
      `4EB9 ${hex8(penaltyAt ?? FIGHT_BITS_AT)} 4EF9 ${hex8(FIGHT_START_AT)}`,
      // +$12E .clear: $FFF064-$FFF07F
      '42B8 F064 42B8 F068 42B8 F06C 42B8 F070 42B8 F074 42B8 F078 42B8 F07C 4E75',
      // +$14C at the drop: cleared, then the bclr
      '61E0 08B8 0000 C2EA 4E75',
      // +$156 at the period's start: cleared, then the cmpi
      '61D6 0C78 0003 C466 4E75',
    ].join(' '),
  )
// For the tests, which run it.
export const lateCheckCode = lateCode
const LATE_LENGTH = 0x160
// A fight with a player whose penalty is waiting (latePenalty, 77's request, 2026-12-29: to fight a player who has just
// injured someone). The game drops a second penalty for a player whose first is waiting (AddPenalty2, pf2pen) and keeps
// one box time a player, so the late checks leave out a player with a penalty. With this choice the one hit may have
// one: as the fight starts pf2pen goes off, so he gets his major as well. InProgress takes the last penalty first, so
// he skates to the box for the major; the other comes up with him in the box. A player on the bench (the roster's last
// skater there) then holds its box time, so the team plays short, and no one skates for it (77, 2026-12-29: one skate,
// then his penalties called). The call, the summary and the minutes are the penalized player's. The instigator's minor
// ($2A) goes the same way, in any fight, where instigatorPims names the fighter: his teammate stays on the ice. No
// fight if no skater is on the bench, if the penalty is logged already (bit 7 of the entry's SCnum clear), or if it is
// one he serves for a fighter. The source: docs/asm/latepenalty68k.asm. Its RAM, $FFF07F, is in the late checks' own:
// the roster place of the one on the bench. For that penalty a3 points $66 (pnum) under it from +$A2 to +$126, so that
// instigatorPims' code at $12306, which reads pnum(a3), has the right player.
// - +0, called by the late checks' .start in place of ChkFightValue's bits, which it goes on to.
// - +$A2, for .Sa's ext.w d0 / addi.w #$102,d0 ($122FC): who holds the box time, and whose the minutes are (where the
//   bytes count minutes: $12302's add.b in place). A player is in the box from this stoppage if his box word is over
//   0 with bit 13 set.
// - +$126, for .Sa's move.w #asspenalty,d0 / bsr.w assreplace ($12376): no trip to the box for that penalty, and its
//   entry is done.
const LATE_PENALTY_CODE = bytes(
  [
    '082A 0004 0063 6764 41F8 C3A4 4A50 6762 1028 0001 0880 0007 672C B02A 0053 6626 7000 1010 0C00 0026',
    '6748 0C00 0028 6742 0C00 002A 673C 43F9 0001 8E0C D2F1 0000 4A29 0001 6E04 5448 60C2 2F0A 082A 0006',
    '0062 347C C6CE 6704 45EA 0364 72FE 611A 245F 4A40 6B0C 08AA 0004 0063 4EF9 0020 04CA 588F 4CDF 0F1F',
    '4E75',
    // +$7A the last skater on the roster with box word d1
    '4EB9 0000 9F40 3600 4EB9 0000 9F9A 5340 B043 6D10 D040 B272 0066 6704 E248 60EE E248 4E75 70FF 4E75',
    // +$A2
    '4880 1210 0C01 0026 6774 0C01 0028 676E 0C01 002A 661A 0C79 4EB9 0001 22F2 6610 7200 1228 0001 49F8',
    'F7A0 4A34 1000 6614 7200 122B 0066 D241 3232 1066 6F40 0801 000D 673A 48E7 9000 72FE 618C 4A40 6A04',
    '72FF 6184 3200 4CDF 0009 4A41 6B20 11C1 F07F 367C F019 0C79 D532 0001 2302 660C 49EA 0102 D534 0000',
    '9534 1000 3001 0640 0102 4E75',
    // +$126
    'B6FC F019 6708 700C 4EF9 0001 0662 7000 1028 0001 EF48 43F8 B04A 08B1 0004 0063 4250 4E75',
  ].join(' '),
)
const LATE_PENALTY_HOOKS = [
  { at: 0x122fc, original: bytes('4880 0640 0102'), entry: 0xa2, pad: '' },
  { at: 0x12376, original: bytes('303C 000C 6100 E2E6'), entry: 0x126, pad: ' 4E71' },
]
const latePenaltyHooked = (at: number) => LATE_PENALTY_HOOKS.map((site) => bytes(`4EB9 ${hex8(at + site.entry)}${site.pad}`))
// Where LATE_PENALTY_CODE's address is in the late check code (.start's jsr).
const LATE_BITS_AT = 0x124
// Where the late check code is, from the check's hook, if it is there, its mask (either version) and, with
// latePenalty, where that code is.
const lateFound = (rom: Uint8Array): { base: number; mask: number; penaltyAt: number | null } | null => {
  if (readU16(rom, LATE_HOOK.at) !== OP_JSR) return null
  const base = readU32(rom, LATE_HOOK.at + 2) - LATE_ENTRIES.check
  if (base < 0 || base + LATE_LENGTH > rom.length) return null
  const ram = readU16(rom, base + LATE_RAM_AT)
  const penaltyAt = readU32(rom, base + LATE_BITS_AT)
  if (penaltyAt !== FIGHT_BITS_AT) {
    const there = penaltyAt + LATE_PENALTY_CODE.length <= rom.length && is(rom, penaltyAt, LATE_PENALTY_CODE)
    return there && is(rom, base, lateCode(ram, LATE_MASK, penaltyAt)) ? { base, mask: LATE_MASK, penaltyAt } : null
  }
  const mask = [LATE_MASK, LATE_MASK_FIRST].find((m) => hooked(rom, LATE_HOOK, lateCode(ram, m)) === base)
  return mask === undefined ? null : { base, mask, penaltyAt: null }
}
const lateBase = (rom: Uint8Array): number | null => lateFound(rom)?.base ?? null
// Whether this ROM has the first version (injured players could be checked into a fight): late checks read as on,
// and the current version goes in whenever the hacks are applied.
export const lateCheckFightsOutdated = (rom: Uint8Array): boolean => lateFound(rom)?.mask === LATE_MASK_FIRST
const lateHooked = (rom: Uint8Array, h: Hook, target: number) => readU16(rom, h.at) === OP_JSR && readU32(rom, h.at + 2) === target
const lateCheckFights: Part<boolean> = {
  detect(rom) {
    const base = lateBase(rom)
    if (base === null) return is(rom, LATE_HOOK.at, LATE_HOOK.original) ? false : undefined
    return lateHooked(rom, LATE_DROP, base + LATE_ENTRIES.drop) && lateHooked(rom, LATE_PERIOD, base + LATE_ENTRIES.period) ? true : undefined
  },
  remove(rom) {
    const found = lateFound(rom)
    if (found === null) return
    const { base, penaltyAt } = found
    rom.set(LATE_HOOK.original, LATE_HOOK.at)
    if (lateHooked(rom, LATE_DROP, base + LATE_ENTRIES.drop)) rom.set(LATE_DROP.original, LATE_DROP.at)
    if (lateHooked(rom, LATE_PERIOD, base + LATE_ENTRIES.period)) rom.set(LATE_PERIOD.original, LATE_PERIOD.at)
    if (penaltyAt !== null) {
      latePenaltyHooked(penaltyAt).forEach((hooked, i) => {
        const site = LATE_PENALTY_HOOKS[i]
        if (is(rom, site.at, hooked)) rom.set(site.original, site.at)
      })
      erase(rom, penaltyAt, LATE_PENALTY_CODE.length)
    }
    erase(rom, base, LATE_LENGTH)
  },
  // Late checks alone; with fights after a penalty too, applyLate.
  apply: (work, value) => applyLate(work, { lateCheckFights: value, latePenalty: false }),
}
// Whether the one hit may have a penalty waiting; undefined for code not known.
const latePenaltyState = (rom: Uint8Array): boolean | undefined => {
  const penaltyAt = lateFound(rom)?.penaltyAt ?? null
  if (penaltyAt === null) return LATE_PENALTY_HOOKS.every((site) => is(rom, site.at, site.original)) ? false : undefined
  return latePenaltyHooked(penaltyAt).every((hooked, i) => is(rom, LATE_PENALTY_HOOKS[i].at, hooked)) ? true : undefined
}
// After fighting, whose code it calls. Without fighting there are no fights: nothing to do. Fights after a penalty
// are a part of the late checks: nothing without them.
function applyLate(work: Work, { lateCheckFights: late, latePenalty }: Pick<HackChoices, 'lateCheckFights' | 'latePenalty'>): void {
  if (!late || !fightCodeIn(work.rom)) return
  if (![LATE_HOOK, LATE_DROP, LATE_PERIOD].every((h) => is(work.rom, h.at, h.original))) {
    throw new HackError("Late checks start fights needs the game's checks, faceoffs and period starts as the original game has them, and this ROM has them changed.")
  }
  if (latePenalty && !LATE_PENALTY_HOOKS.every((site) => is(work.rom, site.at, site.original))) {
    throw new HackError("Late checks can fight a penalized player needs the game's penalty code as the original game has it, and this ROM has it changed.")
  }
  const penaltyAt = latePenalty ? place(work, LATE_PENALTY_CODE) : null
  if (penaltyAt !== null) latePenaltyHooked(penaltyAt).forEach((hooked, i) => work.rom.set(hooked, LATE_PENALTY_HOOKS[i].at))
  const base = place(work, lateCode(fightRam(work.rom), LATE_MASK, penaltyAt))
  writeHook(work.rom, LATE_HOOK, base + LATE_ENTRIES.check)
  writeHook(work.rom, LATE_DROP, base + LATE_ENTRIES.drop)
  writeHook(work.rom, LATE_PERIOD, base + LATE_ENTRIES.period)
}

// ------------------------------------------------------ instigator penalties
// With chaos's fighting, ChkFightValue gives a fight's instigator a minor
// (PenInst, $2A) to a teammate of a3, about 1 time in 4 by the HV counter's
// low bits (Match Viewer measured 24% of 300 fights in play):
// once both fight bits are set it tests tst.w (OptPen).w / beq.w rtss (no
// penalties, no instigator; FIGHT_INSTIGATOR_AT - 4, $2004DA), then rolls.
// - Never: the beq.w (FIGHT_INSTIGATOR_AT, $2004DE) becomes bra.w.
// - Only after the whistle: the tst.w and beq.w become jsr / nop to code that
//   does the tst.w, then tests gmode's bit 0 (gmclock, set while the clock is
//   stopped); for no penalties or a running clock it drops its return and goes
//   to rtss ($20013E, the beq.w's target), else it returns to the roll. So a
//   late check's fight (above), or in a build whose clock test is taken out (a
//   tool build, fight.ts) any fight in a stoppage, may give one; fights in
//   play never do.
// - Always after the whistle: the same, but with the clock stopped it drops
//   its return and goes on past the roll (PAST_ROLL_AT, $2004F0), so the minor
//   is given whenever a teammate on the ice can take it (the patch's loop).
// - Always after the whistle, sometimes during play: as the last, but with the
//   clock running it returns to the roll, as the patch does.
// The fighting majors are as before. fight.ts SKIPPED holds the 8 bytes.
const INSTIGATOR_AT = FIGHT_INSTIGATOR_AT - 4
const INSTIGATOR = { original: bytes('6700 FC5E'), hacked: bytes('6000 FC5E') }
const RTSS_AT = 0x20013e
// The roll after the beq.w: move.w ($C00008).l,d0 / andi.w #3,d0 / bne.w rtss; then movea.l a3,a4.
const ROLL_AT = FIGHT_INSTIGATOR_AT + 4
const ROLL = bytes('3039 00C0 0008 0240 0003 6600 FC50 284B')
const PAST_ROLL_AT = ROLL_AT + 14
const INSTIGATOR_CODES = {
  late: (optPen: number) => bytes(`4A78 ${hex4(optPen)} 670A 0838 0000 C2EA 6702 4E75 588F 4EF9 ${hex8(RTSS_AT)}`),
  lateAlways: (optPen: number) =>
    bytes(`4A78 ${hex4(optPen)} 6710 0838 0000 C2EA 6708 588F 4EF9 ${hex8(PAST_ROLL_AT)} 588F 4EF9 ${hex8(RTSS_AT)}`),
  lateAlwaysPlay: (optPen: number) =>
    bytes(`4A78 ${hex4(optPen)} 6710 0838 0000 C2EA 6710 588F 4EF9 ${hex8(PAST_ROLL_AT)} 588F 4EF9 ${hex8(RTSS_AT)} 4E75`),
}
// Which after-the-whistle code is there and where, from its jsr.
const instigatorAfter = (rom: Uint8Array): { choice: keyof typeof INSTIGATOR_CODES; base: number; optPen: number; length: number } | null => {
  if (INSTIGATOR_AT + 8 > rom.length || readU16(rom, INSTIGATOR_AT) !== OP_JSR || readU16(rom, INSTIGATOR_AT + 6) !== 0x4e71) return null
  const base = readU32(rom, INSTIGATOR_AT + 2)
  if (base + 4 > rom.length || readU16(rom, base) !== 0x4a78) return null
  const optPen = readU16(rom, base + 2)
  for (const choice of ['late', 'lateAlways', 'lateAlwaysPlay'] as const) {
    const code = INSTIGATOR_CODES[choice](optPen)
    if (base + code.length <= rom.length && is(rom, base, code)) return { choice, base, optPen, length: code.length }
  }
  return null
}
const instigatorPlain = (rom: Uint8Array) => readU16(rom, INSTIGATOR_AT) === 0x4a78
const instigator: Part<Instigator> = {
  detect(rom) {
    if (fightState(rom) === 'none') return 'every'
    const after = instigatorAfter(rom)
    if (after) return after.choice
    if (!instigatorPlain(rom)) return undefined
    return is(rom, FIGHT_INSTIGATOR_AT, INSTIGATOR.original) ? 'every' : is(rom, FIGHT_INSTIGATOR_AT, INSTIGATOR.hacked) ? 'never' : undefined
  },
  remove(rom) {
    if (instigatorPlain(rom) && is(rom, FIGHT_INSTIGATOR_AT, INSTIGATOR.hacked)) rom.set(INSTIGATOR.original, FIGHT_INSTIGATOR_AT)
    const after = instigatorAfter(rom)
    if (!after) return
    rom.set(bytes(`4A78 ${hex4(after.optPen)}`), INSTIGATOR_AT)
    rom.set(INSTIGATOR.original, FIGHT_INSTIGATOR_AT)
    erase(rom, after.base, after.length)
  },
  // After fighting, whose code it changes. Without fighting there are no fights: nothing to do.
  apply(work, value) {
    if (value === 'every' || !fightCodeIn(work.rom)) return
    if (!instigatorPlain(work.rom) || !is(work.rom, FIGHT_INSTIGATOR_AT, INSTIGATOR.original) || !is(work.rom, ROLL_AT, ROLL)) {
      throw new HackError('Instigator penalties needs the fighting code as NOSE4Web puts it in, and this ROM has it changed.')
    }
    if (value === 'never') {
      work.rom.set(INSTIGATOR.hacked, FIGHT_INSTIGATOR_AT)
      return
    }
    const base = place(work, INSTIGATOR_CODES[value](readU16(work.rom, INSTIGATOR_AT + 2)))
    writeU16(work.rom, INSTIGATOR_AT, OP_JSR)
    writeU32(work.rom, INSTIGATOR_AT + 2, base)
    writeU16(work.rom, INSTIGATOR_AT + 6, 0x4e71)
  },
}

// ------------------------------------------------------------ fight injuries
// With chaos's fighting, chkhit's .FightFall hurts a fight's loser for the
// game when randomd0(injtab: 60, Arcade 45) is no more than the winner's
// Checking in play: rating x 5, 0 to 30, so (rating x 5 + 1) / 60, from 27% at
// 3 to 52% at 6. The 60 is NHLPA 93's, where Checking stopped at 15.
// - Half or a quarter as often: the jsr randomd0 goes to code that makes the
//   range 2 or 4 times as large, and a result over 127 127, as the cmp.b after
//   it is signed (a range past 128 in injtab would hurt more, not fewer).
// - Never: the bgt.w .fall after it becomes bra.w.
// fight.ts SKIPPED holds the 14 bytes.
const FIGHT_INJURY_HOOK: Hook = { at: FIGHT_INJURY_AT, original: bytes('4EB9 0001 1086') }
const FIGHT_INJURY_BRANCH_AT = FIGHT_INJURY_AT + 6
const FIGHT_INJURY_BRANCH = { original: bytes('B028 0075 6E00 0034'), never: bytes('B028 0075 6000 0034') }
const FIGHT_INJURY_CODES = {
  half: bytes('E348 4EB9 0001 1086 0C40 007F 6302 707F 4E75'),
  quarter: bytes('E548 4EB9 0001 1086 0C40 007F 6302 707F 4E75'),
}
const FIGHT_INJURY_SHARES = ['half', 'quarter'] as const
const fightInjuries: Part<FightInjuries> = {
  detect(rom) {
    if (fightState(rom) === 'none') return 'patch'
    if (FIGHT_INJURY_AT + 14 > rom.length) return undefined
    const plain = is(rom, FIGHT_INJURY_AT, FIGHT_INJURY_HOOK.original)
    if (plain && is(rom, FIGHT_INJURY_BRANCH_AT, FIGHT_INJURY_BRANCH.never)) return 'never'
    if (!is(rom, FIGHT_INJURY_BRANCH_AT, FIGHT_INJURY_BRANCH.original)) return undefined
    return plain ? 'patch' : FIGHT_INJURY_SHARES.find((share) => hooked(rom, FIGHT_INJURY_HOOK, FIGHT_INJURY_CODES[share]) !== null)
  },
  remove(rom) {
    if (FIGHT_INJURY_AT + 14 > rom.length) return
    if (is(rom, FIGHT_INJURY_BRANCH_AT, FIGHT_INJURY_BRANCH.never)) rom.set(FIGHT_INJURY_BRANCH.original, FIGHT_INJURY_BRANCH_AT)
    for (const share of FIGHT_INJURY_SHARES) {
      const target = hooked(rom, FIGHT_INJURY_HOOK, FIGHT_INJURY_CODES[share])
      if (target === null) continue
      erase(rom, target, FIGHT_INJURY_CODES[share].length)
      rom.set(FIGHT_INJURY_HOOK.original, FIGHT_INJURY_AT)
      return
    }
  },
  // After fighting, whose code it changes. Without fighting there are no fights: nothing to do.
  apply(work, value) {
    if (value === 'patch' || !fightCodeIn(work.rom)) return
    if (!is(work.rom, FIGHT_INJURY_AT, FIGHT_INJURY_HOOK.original) || !is(work.rom, FIGHT_INJURY_BRANCH_AT, FIGHT_INJURY_BRANCH.original)) {
      throw new HackError('Fight injuries needs the fighting code as NOSE4Web puts it in, and this ROM has it changed.')
    }
    if (value === 'never') work.rom.set(FIGHT_INJURY_BRANCH.never, FIGHT_INJURY_BRANCH_AT)
    else hook(work, FIGHT_INJURY_HOOK, FIGHT_INJURY_CODES[value])
  },
}

// --------------------------------------------------------- fight banner fix
// With chaos's fighting, the banner with the two fighters' names (banner,
// $200970) is framed over the top of the rink, 90 frames after the fight
// starts, without closing the referee's window (8 x 7 tiles at column 1, row
// 2, with the call's box under it). When the referee's animation ends, the
// game blanks that window (SetPA2 at $1268A: PushRef with $40), cutting the
// banner's left end off; seen after offsides and goals (league videos,
// 2026-12-06). The banner's own jsr box blanks the GOAL! box, as intended.
// The fix: the fight's move.w #$5A,$46(a3) (FIGHT_BANNER_AT) becomes a jsr to
// code that does it, then, unless the game is over (RefPen $C3F4 = 4: the
// three stars), stops the referee (RefCnt $C3F0 and RefStep $C3F2 to -1: idle)
// and blanks the window (moveq #$40,d0 / jsr PushRef, $126F8). The window
// goes to the screen at the next vertical blank, long before the banner. A
// penalty the referee calls later starts the animation again (SetPA).
const FIGHT_BANNER_HOOK: Hook = { at: FIGHT_BANNER_AT, original: bytes('377C 005A 0046') }
const FIGHT_BANNER_CODE = bytes('377C 005A 0046 0C78 0004 C3F4 6718 31FC FFFF C3F0 31FC FFFF C3F2 2F00 7040 4EB9 0001 26F8 201F 4E75')
const fightBannerFix: Part<boolean> = {
  detect(rom) {
    if (fightState(rom) === 'none' || FIGHT_BANNER_AT + 6 > rom.length || is(rom, FIGHT_BANNER_AT, FIGHT_BANNER_HOOK.original)) return false
    return hooked(rom, FIGHT_BANNER_HOOK, FIGHT_BANNER_CODE) === null ? undefined : true
  },
  remove(rom) {
    if (FIGHT_BANNER_AT + 6 > rom.length) return
    const target = hooked(rom, FIGHT_BANNER_HOOK, FIGHT_BANNER_CODE)
    if (target === null) return
    erase(rom, target, FIGHT_BANNER_CODE.length)
    rom.set(FIGHT_BANNER_HOOK.original, FIGHT_BANNER_AT)
  },
  // After fighting, whose code it changes. Without fighting there are no fights: nothing to do.
  apply(work, value) {
    if (!value || !fightCodeIn(work.rom)) return
    if (!is(work.rom, FIGHT_BANNER_AT, FIGHT_BANNER_HOOK.original)) {
      throw new HackError('Fight banner fix needs the fighting code as NOSE4Web puts it in, and this ROM has it changed.')
    }
    hook(work, FIGHT_BANNER_HOOK, FIGHT_BANNER_CODE)
  },
}

// ------------------------------------------------- computer's most rested line
// With line changes on, the computer picks its line at each faceoff and, in play, when its line's average energy
// falls to 3/4 (chk4lc): CompLine ($F790; a2 its team, a1 the other). At even strength (.nopwr, $F7CA) the original
// home team looks up the other team's line in a table and, in the first two periods or tied, sends out the same one
// (Sc1 for Sc1 and so on); the visitors, and a home team whose match is under 3/4, take Sc1, else Sc2, else Chk, the
// first over 3/4 energy, so Chk plays only when Sc1 and Sc2 are both tired (a league's report, 2026-12-06). With the
// option, .nopwr's cmpa.w #tmstruct,a2 / bne.w .away becomes jmp / nop to code that takes whichever of lines 0-2
// has the most energy (getlinee, $12EB4: the average of the line's players on the ice; on a tie the lower line),
// writes it to tmline ($16(a2)) and jumps to CompLine's .ex ($F7C4). Power plays and penalty kills are as before.
const RESTED_AT = 0xf7ca
const RESTED_ORIGINAL = bytes('B4FC C6CE 6600 0072')
const RESTED_CODE = bytes(
  '7000 4EB9 0001 2EB4 3200 7400 7001 4EB9 0001 2EB4 B041 6304 3200 7401 7002 4EB9 0001 2EB4 B041 6302 7402 3542 0016 4EF9 0000 F7C4',
)
const restedJump = (rom: Uint8Array): number | null =>
  RESTED_AT + 8 <= rom.length && readU16(rom, RESTED_AT) === 0x4ef9 && readU16(rom, RESTED_AT + 6) === OP_NOP && is(rom, readU32(rom, RESTED_AT + 2), RESTED_CODE)
    ? readU32(rom, RESTED_AT + 2)
    : null
const restedLines: Part<boolean> = {
  detect: (rom) => (is(rom, RESTED_AT, RESTED_ORIGINAL) ? false : restedJump(rom) !== null ? true : undefined),
  remove(rom) {
    const target = restedJump(rom)
    if (target === null) return
    erase(rom, target, RESTED_CODE.length)
    rom.set(RESTED_ORIGINAL, RESTED_AT)
  },
  apply(work, value) {
    if (!value) return
    const target = place(work, RESTED_CODE)
    writeU16(work.rom, RESTED_AT, 0x4ef9)
    writeU32(work.rom, RESTED_AT + 2, target)
    writeU16(work.rom, RESTED_AT + 6, OP_NOP)
  },
}

// --------------------------------------------------------------- fight limit
// With chaos's fighting, a player who has fought a set number of times in a
// game, won or lost, is out for the rest of it, as for a game misconduct (a
// league's request, 2026-12-06). Each fight ends at chkhit's .FightFall (a0
// the winner, a3 the loser): its addi.w #$258,(crowdlevel).w (FIGHT_END_AT)
// becomes a jsr to code that counts a fight for each, a byte a player at
// $FFF760 + roster index ($66(aN)), +$20 for the visitors (pflags $62 bit 6),
// and for one whose count reaches the limit writes $112C to their box word
// (tmpdst, $66 + roster index x 2 of the team struct, $FFC6CE, the visitors'
// +$364), as the patch does for a fight's hurt loser: bit 12 hurt, so they
// sit in the box for the rest of the game (fightpairing.ts), then the addi.
// The counts are cleared at each game's start: StartGame's jsr setupice at
// $77D2 goes to code that clears the 64 bytes and jumps on to its target.
// The mark alone did not hold where fights start in running play (GLHL's late
// checks, Match Viewer, 2026-12-06): the fighter skates on, a line change
// writes $FFFE or $FFFF over the $112C, and the fight's major, stored at the
// whistle, then has no bit 12, so the box clock lets him out. Two more hooks:
// - SetPlList ($15832, movea.w #PlList,a4 / clr.l (a4)), where every lineup is
//   chosen: a player of the team at the limit not in the box (box word 0 or
//   less) gets $112C again, so is not picked.
// - .Sa ($12316, tst.w tmpdst(a2,d0.w) / bmi.w .3), storing a penalty's time:
//   for a player at the limit bit 12 goes into the time (d2), as when the
//   mark is there, then the tst; a bmi.s to .3 follows the jsr.
// At the limit the player also gets 10 penalty minutes, a game misconduct's (a
// league's request, 2026-12-07): the team's total (tmPenmin, +8) and, unless
// the PIM statistic counts checks (bodychecks takes out the add.b at $12302),
// the player's byte at +$102 + roster index.
// And a line in the penalty summary, a game misconduct's (a league's request,
// 2026-12-07): the team's tmPenalties (+6) one more, and a PenSum entry ($C5DE,
// PenSumLength $C5DC, 4 bytes: the time as GetPeriodTimeRemaining gives it,
// the penalty with bit 7 for the visitors, the player's roster index), added
// as .Sa adds one (the last overwritten when the log is full, at $EC). New
// penalty numbers are no way (Penaltylist has no room after $3C), so the entry
// has $14, PenNoText: 0 minutes, so .Sa never logs it. DisplayPenaltyEntry's
// movea.l #Penaltylist,a3 / adda.w 0(a3,d0.w),a3 ($9370) becomes jsr / 2 nop
// to code that, for $14, points a3 at a record of its own: 10 minutes, "Game
// Misconduct". A tool reading $14 from a save state sees PenNoText.
// Earlier versions (LIMIT_VERSIONS): 'first' (87a54a7) had neither the minutes
// nor the line, 'minutes' (9ff5146) the minutes only, 'misconduct' (aacb373)
// did not count draws (below); all read as on and are replaced at the next
// apply.
// The 10-minute misconduct (fightMisconduct, a league's request, 2026-12-09)
// is in the same code (a limit of $FF is none, a misconduct's fight of $FF
// none). From the set fight on, below the limit, each fight gives the fighter
// 10 penalty minutes and a
// line in the penalty summary as the limit's, with penalty $0A (PenWhistle, 0
// minutes, never logged), which DisplayPenaltyEntry's hook shows as 10 minutes
// "Misconduct"; and marks them in a byte at $FFF7B0 + their count's index (to
// $FFF7EF; Match Viewer found $FFE000-$FFFEBF unwritten but for NOSE4Web's
// blocks; the game's start clears $FFF760-$FFF82F). The box time waits for
// the whistle, when InProgress has stored both fighters' majors and paired
// them as coincidental (fightpairing.ts): the time cannot go in before, or the
// two would not pair. InProgress's .4, once every entry is handled and both
// teams counted (InProgress_ap), clears gmpen (bclr #gmpen,(gmode).w at
// $123B2, MIS_APPLY_HOOK); that becomes a jsr to code that, for each mark,
// clears it and, for a player whose box word is coincidental (bit 14) and not
// hurt (bit 12), adds 10 times the penalty time's seconds a minute (the
// mulu's word at $12310, penaltySeconds) to the box time, at most $7FF. A
// coincidental time counts down on its own, not leaving the team short, and
// lets the player back on at the next change once it runs out. So a fighter
// sits the major and 10 minutes more, the team not short for either. Fights
// 4 on 4 pairs no fighters, so the two do not go together.
// Draws (Match Viewer, 2026-12-09): .FightFall runs only for a fight with a
// winner, so a fight that ended with both standing counted for no one. The
// current version, 'draws', counts at .Sa instead, which logs every fight's
// two majors (penalty $26, or $28 for the one .FightFall marks): for each, the
// fighter's count goes up there, and at the limit, or from the misconduct's
// fight below it, the line, the minutes (and the misconduct's mark) follow at
// once; then, as before, bit 12 into the time for a player at the limit. The
// fight's end is left as the patch has it, and the limit alone is this code
// too, with the misconduct's fight $FF (none). A fighter gets one 10-minute
// misconduct a fight at most (the mark tells), and at the limit, with the
// misconduct on, the 10 minutes as well as the game misconduct (a league's
// request, 2026-12-09: the third fight 10 and the game misconduct).
// Instigator misconducts (instigatorMisconduct, the same request): with
// instigatorPims, the instigator penalty ($2A) is logged at .Sa for the
// teammate who serves it, and the fighter's roster place + 1 is in the byte at
// $FFF7A0 + the PenBuf entry's second byte. For a $2A entry, with the code's
// flag on: the fighter's instigator count (a byte at $FFF7F0 + the count's
// index; the game's start clears $FFF760-$FFF82F) one more; the 10-minute
// misconduct unless marked already; at their second, unless out already, the
// game misconduct's line and their fight count set to $FF, so they are at any
// limit (and none, $FF) from then on: out for the game. Their own major, at
// the same whistle, then counts no more ($FE or more is out). The teammate's
// minor and its box time are as before: a $2A entry with a fighter skips the
// bit 12 check (the first trial put the fighter's bit 12 on the minor, so the
// teammate was out too and his team not short; Match Viewer, 2026-12-09).
const MIS_APPLY_HOOK: Hook = { at: 0x123b2, original: bytes('08B8 0002 C2EA') }
// The 'draws' version's .Sa part (+0) and its line (+$CA). At .Sa: a0 the PenBuf entry, a2 the team, d0 the player x 2,
// d2 the time; it ends with .Sa's own tst.w tmpdst(a2,d0.w), for the bmi.s after the jsr. The limit is at +$39 (and
// +$AB), the misconduct's fight at +$41 (and +$4D), the instigator flag (moveq #0 or #1) at +$5B.
const limitSa = (limit: number, misconduct: number, instigator: boolean) =>
  [
    // d1 = the count's index (d0 / 2, +$20 for the visitors), a5 = the counts
    '48E7 DC44 3200 E249 B4FC C6CE 6704 0641 0020 4BF8 F760',
    // +$16 an instigator penalty ($2A) to +$5A; a fight's major ($26 or $28) on, any other to the tail
    '1610 0C03 002A 673C 0C03 0026 6706 0C03 0028 667E',
    // +$2A not out already: one more fight; at the limit to +$4A; from the misconduct's fight the 10 minutes
    `0C35 00FE 1000 6476 5235 1000 0C35 ${hex4(limit & 0xff)} 1000 640C 0C35 ${hex4(misconduct & 0xff)} 1000 6562 6176 605E`,
    // +$4A at the limit: from the misconduct's fight the 10 minutes, then the game misconduct
    `0C35 ${hex4(misconduct & 0xff)} 1000 6502 616A 7614 6172 604E`,
    // +$5A the instigator, with the flag: d5 = the fighter's roster place (none: to the tail), d1 their index, d0 x 2
    `76${instigator ? '01' : '00'} 674A 7A00 1A28 0001 43F8 F7A0 1A31 5000 673A 5305 0241 0020 D245 3005 D040`,
    // +$7A one more instigator penalty; the 10 minutes; at the second, not out already: out, and the game misconduct
    '43F8 F7F0 5231 1000 613A 43F8 F7F0 0C31 0002 1000 6512 0C35 00FE 1000 640A 1BBC 00FF 1000 7614 6128',
    // +$A2 past the tail to the movem (+$B4): the teammate serving the minor is never out by the fighter's count (d1
    // here is not the teammate's index; Match Viewer, 2026-12-09, found the fighter's bit 12 on the minor)
    '6010 4E71 4E71',
    // +$A8 the tail: any penalty of a player at the limit: bit 12 into the time; then the tst.w
    `0C35 ${hex4(limit & 0xff)} 1000 6504 08C2 000C 4CDF 223B 4A72 0066 4E75`,
    // +$BE the 10 minutes, unless marked: the mark and the line with $0A
    '4A35 1050 66F8 50F5 1050 760A',
    // +$CA the line, d3 the penalty: 10 to the team's minutes, its penalties +1, d4 = the time, a1 = the next PenSum
    // entry (not past the last); the time, the penalty (bit 7 for the visitors), the roster index; with $12302's
    // add.b there, 10 to his byte at +$102
    '066A 000A 0008 526A 0006 3838 C466 E45C 8878 C46C 9878 C468 327C C5DE D2F8 C5DC 0C78 00EC C5DC 6704 5878 C5DC',
    '32C4 12C3 B4FC C6CE 6706 08E9 0007 FFFF 3800 E24C 1284',
    '0C79 D532 0001 2302 660A 43EA 0102 0631 000A 4000 4E75',
  ].join(' ')
const MIS_APPLY_HEX = (
  [
    // d0 the mark's index (0-63, $20 on the visitors'), a0 the marks, a1 the team, d1 the player x 2, d2 the box word
    '48E7 F8C0 41F8 F7B0 7000',
    '4A30 0000 6750 4230 0000 327C C6CE 0C40 0020 6504 D2FC 0364 3200 0241 001F D241 3431 1066',
    // coincidental and not hurt: d3 = the time + 10 x the seconds a minute, at most $7FF, back with the flags
    '0802 000E 672C 0802 000C 6626 3602 0243 07FF 3839 0001 2310 C8FC 000A D644 0C43 07FF 6304 363C 07FF',
    '0242 F800 8443 3382 1066',
    // the next mark, then the bclr
    '5240 0C40 0040 65A2 4CDF 031F 08B8 0002 C2EA 4E75',
  ].join(' ')
)
const LIMIT_CLEAR_AT = 0x77d2
const FIGHT_END = bytes('0678 0258 B89C') // addi.w #$258,(crowdlevel).w
const LIMIT_HOOKS: Hook[] = [
  { at: 0x15832, original: bytes('387C CF14 4294') },
  { at: 0x12316, original: bytes('4A72 0066 6B00 0010') },
  { at: 0x9370, original: bytes('267C 0001 8E0C D6F3 0000') },
]
const LIMIT_BMI = bytes('6B0E') // after the jsr at $12316: bmi.s .3 ($1232C)
type LimitVersion = 'first' | 'minutes' | 'misconduct' | 'draws'
const LIMIT_VERSIONS: Record<LimitVersion, { clear: number; length: number }> = {
  first: { clear: 0x4e, length: 0xd0 },
  minutes: { clear: 0x6a, length: 0xec },
  misconduct: { clear: 0xa8, length: 0x156 },
  draws: { clear: 0x122, length: 0x234 },
}
// Where each entry is. The earlier versions: from clear, the code after the at-limit part is the same in each. 'draws'
// has .Sa's part first, its limit at +$39 (and +$AB, and in the lineup part), the misconduct's fight at +$41 (and +$4D)
// and the instigator flag at +$5B.
const limitEntries = (version: LimitVersion) => {
  const { clear } = LIMIT_VERSIONS[version]
  if (version === 'draws') return { end: -1, limit: 0x39, mis: 0x41, inst: 0x5b, clear, clearTarget: clear + 0x16, lineup: clear + 0x1a, box: 0, display: clear + 0x56, misApply: clear + 0x9e }
  return { end: 0, limit: 0x3f, mis: -1, inst: -1, clear, clearTarget: clear + 0x16, lineup: clear + 0x1a, box: clear + 0x56, display: clear + 0x82, misApply: -1 }
}
const recordOf = (name: string) =>
  ['01', '0a', ...[0, name.length + 3, ...[...name, '\0'].map((letter) => letter.charCodeAt(0))].map((b) => b.toString(16).padStart(2, '0'))].join('')
const LIMIT_AT_LIMIT: Record<Exclude<LimitVersion, 'draws'>, string> = {
  first: '6508 D040 33BC 112C 0066 4E75',
  minutes: '6524 D040 33BC 112C 0066 0669 000A 0008 0C79 D532 0001 2302 660C D2FC 0102 E248 0631 000A 0000 4E75',
  misconduct: [
    '6562 D040 33BC 112C 0066 0669 000A 0008',
    // tmPenalties one more; d1 = the time (gsp << 14 | PerTimeTotal) - gameclock; a2 = the next PenSum entry
    '5269 0006 3238 C466 E459 8278 C46C 9278 C468 347C C5DE D4F8 C5DC 0C78 00EC C5DC 6704 5878 C5DC',
    // the time, $14 (bit 7 for the visitors), the roster index (d0 / 2)
    '34C1 14FC 0014 B2FC C6CE 6706 08EA 0007 FFFF 3200 E249 1481',
    '0C79 D532 0001 2302 660C D2FC 0102 E248 0631 000A 0000 4E75',
  ].join(' '),
}
const misconductName = (() => {
  const name = 'Game Misconduct\0'
  return [0, name.length + 2, ...[...name].map((letter) => letter.charCodeAt(0))].map((b) => b.toString(16).padStart(2, '0')).join('')
})()
const limitCode = (limit: number, clearTarget: number, version: LimitVersion = 'draws', misconduct = 0xff, instigator = false) => {
  const draws = version === 'draws'
  return bytes(
    [
      // 'draws': +0 .Sa's part and +$CA its line
      draws ? limitSa(limit, misconduct, instigator) : '',
      // earlier: +0 the fight's end: the winner, the loser, then the addi
      draws ? '' : '48E7 C060 2448 6110 244B 610C 4CDF 0603 0678 0258 B89C 4E75',
      // +$18 a2 = a fighter (a1 his team): one more fight; at the limit (the byte at +$3F), hurt for the game
      draws ? '' : `7000 102A 0066 3200 327C C6CE 082A 0006 0062 6708 D2FC 0364 0641 0020 347C F760 5232 1000 0C32 ${hex4(limit & 0xff)} 1000`,
      // and 10 penalty minutes: addi.w #10,tmPenmin(a1); the summary line; with $12302's add.b there, addi.b #10 to
      // his byte at +$102
      draws ? '' : LIMIT_AT_LIMIT[version],
      // clear the counts ('draws': and the marks and instigator counts, $FFF760-$FFF82F) at the game's start, then on
      // to the jsr's own target
      `48E7 8080 41F8 F760 70${draws ? '33' : '0F'} 4298 51C8 FFFC 4CDF 0101 4EF9 ${hex8(clearTarget)}`,
      // SetPlList, a2 the team: each player at the limit with a box word of 0 or less gets $112C; then
      // SetPlList's own movea.w #PlList,a4 / clr.l (a4)
      `48E7 C080 41F8 F760 B4FC C6CE 6704 41E8 0020 701F 0C30 ${hex4(limit & 0xff)} 0000 6510 3200 D241 4A72 1066 6E06`,
      '35BC 112C 1066 51C8 FFE6 4CDF 0103 387C CF14 4294 4E75',
      // earlier: .Sa, a2 the team, d0 the player x 2, d2 the time: bit 12 at the limit; then the tst.w tmpdst(a2,d0.w)
      draws ? '' : `48E7 4080 41F8 F760 B4FC C6CE 6704 41E8 0020 3200 E249 0C30 ${hex4(limit & 0xff)} 1000 6504 08C2 000C`,
      draws ? '' : '4CDF 0102 4A72 0066 4E75',
      // DisplayPenaltyEntry, d0 the penalty: a3 = its record, or for $14 the misconduct's (10 minutes, its name)
      version === 'misconduct' ? `0C40 0014 670C 267C 0001 8E0C D6F3 0000 4E75 47FA 0004 4E75 010A ${misconductName}` : '',
      // 'draws': and for $0A the 10-minute misconduct's record (+$24 + $14), the byte after it to an even length; then
      // (+$48) the box times at the whistle
      draws ? `0C40 0014 6712 0C40 000A 6712 267C 0001 8E0C D6F3 0000 4E75 47FA 000A 4E75 47FA 0018 4E75` : '',
      draws ? `${recordOf('Game Misconduct')} ${recordOf('Misconduct')}00` : '',
      draws ? MIS_APPLY_HEX : '',
    ].join(' '),
  )
}
// For the tests: a version's code and where its entries are.
export const fightLimitCode = limitCode
export const fightLimitEntries = limitEntries
// Where the fight limit's code is, from StartGame's jsr, its limit and its version, if it is there.
const limitFound = (rom: Uint8Array): { base: number; limit: number; version: LimitVersion; misconduct: number; instigator: boolean } | null => {
  if (LIMIT_CLEAR_AT + 6 > rom.length || readU16(rom, LIMIT_CLEAR_AT) !== OP_JSR) return null
  for (const version of Object.keys(LIMIT_VERSIONS) as LimitVersion[]) {
    const entries = limitEntries(version)
    const base = readU32(rom, LIMIT_CLEAR_AT + 2) - entries.clear
    if (base < 0 || base + LIMIT_VERSIONS[version].length > rom.length) continue
    const limit = rom[base + entries.limit]
    const misconduct = entries.mis >= 0 ? rom[base + entries.mis] : 0xff
    const instigator = entries.inst >= 0 && rom[base + entries.inst] === 1
    if (is(rom, base, limitCode(limit, readU32(rom, base + entries.clearTarget), version, misconduct, instigator))) return { base, limit, version, misconduct, instigator }
  }
  return null
}
// The jsr each hook has with the code at base: the fight's end (the earlier versions), SetPlList, .Sa (with its
// bmi.s), DisplayPenaltyEntry (with its 2 nops; not 'first' and 'minutes'), and InProgress's bclr ('draws' only).
const limitHooks = (base: number, version: LimitVersion = 'draws') => {
  const entries = limitEntries(version)
  const draws = version === 'draws'
  return [
    ...(draws ? [] : [{ at: FIGHT_END_AT, original: FIGHT_END, hooked: bytes(`4EB9 ${hex8(base + entries.end)}`) }]),
    { at: LIMIT_HOOKS[0].at, original: LIMIT_HOOKS[0].original, hooked: bytes(`4EB9 ${hex8(base + entries.lineup)}`) },
    { at: LIMIT_HOOKS[1].at, original: LIMIT_HOOKS[1].original, hooked: bytes(`4EB9 ${hex8(base + entries.box)} ${hex4(readU16(LIMIT_BMI, 0))}`) },
    ...(version === 'misconduct' || draws ? [{ at: LIMIT_HOOKS[2].at, original: LIMIT_HOOKS[2].original, hooked: bytes(`4EB9 ${hex8(base + entries.display)} 4E71 4E71`) }] : []),
    ...(draws ? [{ at: MIS_APPLY_HOOK.at, original: MIS_APPLY_HOOK.original, hooked: bytes(`4EB9 ${hex8(base + entries.misApply)}`) }] : []),
  ]
}
// Whether this ROM has an earlier version of the fight limit (draws not counted; no game misconduct line, or no
// minutes either): the limit reads as it is, and the current version goes in whenever the hacks are applied.
export const fightLimitOutdated = (rom: Uint8Array): boolean => {
  const found = limitFound(rom)
  return found !== null && found.version !== 'draws'
}
// The limit and the misconduct's fight as they are in the ROM (0 for none) and whether instigators get misconducts, or
// undefined for code not known.
const limitState = (rom: Uint8Array): { limit: number; misconduct: number; instigator: boolean } | undefined => {
  const found = limitFound(rom)
  if (found === null) {
    const plain = rom.length < FIGHT_END_AT + 6 || fightState(rom) === 'none' || is(rom, FIGHT_END_AT, FIGHT_END)
    return readU16(rom, LIMIT_CLEAR_AT) === OP_JSR && plain ? { limit: 0, misconduct: 0, instigator: false } : undefined
  }
  if (!limitHooks(found.base, found.version).every((site) => is(rom, site.at, site.hooked))) return undefined
  const limit = found.version === 'draws' && found.limit === 0xff ? 0 : found.limit
  const misconduct = found.misconduct === 0xff ? 0 : found.misconduct
  const { instigator } = found
  if (limit > 5 || misconduct > 5 || (limit === 0 && misconduct === 0 && !instigator)) return undefined
  return { limit, misconduct, instigator }
}
const fightLimit: Part<number> = {
  detect: (rom) => limitState(rom)?.limit,
  remove(rom) {
    const found = limitFound(rom)
    if (found === null) return
    for (const site of limitHooks(found.base, found.version)) if (is(rom, site.at, site.hooked)) rom.set(site.original, site.at)
    writeU32(rom, LIMIT_CLEAR_AT + 2, readU32(rom, found.base + limitEntries(found.version).clearTarget))
    erase(rom, found.base, LIMIT_VERSIONS[found.version].length)
  },
  // The limit alone; with misconducts too, applyLimit.
  apply: (work, value) => applyLimit(work, { fightLimit: value, fightMisconduct: 0, instigatorMisconduct: false, instigatorPims: false, fightsFour: false }),
}
// After fighting, whose code its hook goes into. Without fighting there are no fights: nothing to do. Instigator
// misconducts need instigatorPims (its byte names the fighter), checked here as it goes in after.
function applyLimit(
  work: Work,
  wanted: Pick<HackChoices, 'fightLimit' | 'fightMisconduct' | 'instigatorMisconduct' | 'instigatorPims' | 'fightsFour'>,
): void {
  const { fightLimit: limit, fightMisconduct: misconduct, instigatorMisconduct: instigator } = wanted
  if ((limit === 0 && misconduct === 0 && !instigator) || !fightCodeIn(work.rom)) return
  if (instigator && !wanted.instigatorPims) {
    throw new HackError('Instigator misconducts needs Instigator minutes to the fighter, which tells the game who started the fight.')
  }
  if ((misconduct > 0 || instigator) && wanted.fightsFour) {
    throw new HackError('The 10-minute misconducts need the fighters\' majors to offset, so they do not go with Fights 4 on 4.')
  }
  if ((misconduct > 0 || instigator) && readU16(work.rom, PENALTY_TIME_AT) !== 0x4882) {
    throw new HackError("The 10-minute misconducts need the game's penalty time code, and this ROM has it changed.")
  }
  const version: LimitVersion = 'draws'
  const sites = limitHooks(0, version)
  if (sites.some((site) => !is(work.rom, site.at, site.original)) || readU16(work.rom, LIMIT_CLEAR_AT) !== OP_JSR) {
    throw new HackError("The fight limit needs the fighting code, the game's start and the line, penalty and penalty summary code as NOSE4Web puts them in, and this ROM has them changed.")
  }
  const base = place(work, limitCode(limit || 0xff, readU32(work.rom, LIMIT_CLEAR_AT + 2), version, misconduct || 0xff, instigator))
  writeU32(work.rom, LIMIT_CLEAR_AT + 2, base + limitEntries(version).clear)
  for (const site of limitHooks(base, version)) work.rom.set(site.hooked, site.at)
}

// ------------------------------------------ instigator minutes to the fighter
// chaos's ChkFightValue gives a fight's instigator penalty (PenInst, $2A) to a
// teammate on the ice of the fighter who started it (a4; the teammate a3), as a
// player holds one box time and AddPenalty2 drops a second penalty for one with
// a penalty pending (pf2pen): the fighter's major comes at the fight's end. So
// the teammate serves it, and his team plays short, which stays; but he also
// gets its minutes, which a league wants the fighter to get (2026-12-07; they
// first asked for it served as a misconduct, then dropped that). Three hooks:
// - The call (FIGHT_INSTIGATOR_CALL_AT, move.w #PenInst,d0 / jsr AddPenalty2):
//   jsr / nops to code that keeps the fighter's roster place + 1 in a byte at
//   $FFF7A0 + the teammate's SCnum (0-11, SCnum+1 at $53 is what AddPenalty2
//   puts in the PenBuf entry), then the move and a jmp to AddPenalty2.
// - .Sa's move.b pnum(a3),d0 / move.b d0,(a4) ($122F2, the penalty summary's
//   player byte): for a $2A entry ((a0)), the kept fighter's place instead, so
//   the summary, TempPlOffset (the referee's call) and the PIM byte name him.
// - .Sa's subi.w #$102,d0 / asl.w #1,d0 ($12306): then, for a $2A entry, d0 is
//   the teammate's (pnum(a3) x 2) again, so the time, the coincidental search,
//   the box list and the trip to the box are his, as before.
const MISCONDUCT_RAM = 0xf7a0
const MISCONDUCT_HOOKS = [
  { at: 0x122f2, original: bytes('102B 0066 1880'), entry: 0, pad: '' },
  { at: 0x12306, original: bytes('0440 0102 E340'), entry: 0x26, pad: '' },
  { at: FIGHT_INSTIGATOR_CALL_AT, original: bytes('303C 002A 4EB9 0001 1F62'), entry: 0x3c, pad: ' 4E71 4E71' },
]
const MISCONDUCT_CODE = bytes(
  [
    // +0 the summary's player: the kept fighter for a $2A entry
    `102B 0066 0C10 002A 6618 2F09 327C ${hex4(MISCONDUCT_RAM)} 7200 1228 0001 1231 1000 6704 5301 1001 225F 1880 4E75`,
    // +$26 the box word's index: the teammate's again for a $2A entry
    '0440 0102 E340 0C10 002A 6608 4240 102B 0066 D040 4E75',
    // +$3C the call: keep the fighter for the teammate's SCnum, then AddPenalty2
    `48E7 4080 307C ${hex4(MISCONDUCT_RAM)} 7000 102B 0053 0C00 000B 620A 122C 0066 5201 1181 0000 4CDF 0102`,
    '303C 002A 4EF9 0001 1F62',
  ].join(' '),
)
const misconductHooked = (base: number) => MISCONDUCT_HOOKS.map((site) => bytes(`4EB9 ${hex8(base + site.entry)}${site.pad}`))
const misconductBase = (rom: Uint8Array): number | null => {
  const first = MISCONDUCT_HOOKS[0]
  if (readU16(rom, first.at) !== OP_JSR) return null
  const base = readU32(rom, first.at + 2)
  return base + MISCONDUCT_CODE.length <= rom.length && is(rom, base, MISCONDUCT_CODE) ? base : null
}
const instigatorPims: Part<boolean> = {
  detect(rom) {
    const [summary, time, call] = MISCONDUCT_HOOKS
    const base = misconductBase(rom)
    if (base === null) {
      const plain = is(rom, summary.at, summary.original) && is(rom, time.at, time.original)
      return plain && (rom.length < call.at + 10 || fightState(rom) === 'none' || is(rom, call.at, call.original)) ? false : undefined
    }
    return misconductHooked(base).every((hooked, i) => is(rom, MISCONDUCT_HOOKS[i].at, hooked)) ? true : undefined
  },
  remove(rom) {
    const base = misconductBase(rom)
    if (base === null) return
    misconductHooked(base).forEach((hooked, i) => {
      if (is(rom, MISCONDUCT_HOOKS[i].at, hooked)) rom.set(MISCONDUCT_HOOKS[i].original, MISCONDUCT_HOOKS[i].at)
    })
    erase(rom, base, MISCONDUCT_CODE.length)
  },
  // After fighting, whose code one hook goes into. Without fighting there is no instigator: nothing to do.
  apply(work, value) {
    if (!value || !fightCodeIn(work.rom)) return
    if (MISCONDUCT_HOOKS.some((site) => !is(work.rom, site.at, site.original))) {
      throw new HackError('Instigator minutes to the fighter needs the fighting code and the penalty code as NOSE4Web puts them in, and this ROM has them changed.')
    }
    const base = place(work, MISCONDUCT_CODE)
    misconductHooked(base).forEach((hooked, i) => work.rom.set(hooked, MISCONDUCT_HOOKS[i].at))
  },
}

// ------------------------------- no stoppage fights with injured players
// A build of chaos's fight tool that takes out checkfight's clock test (its
// bne.w at $200238 nops, as the GLHL's) lets checkfight start fights after the
// whistle too. It skips a player locked in an animation (pflags $62 bit 5) or
// with a penalty (pflags2 bit 4), but not one unavailable (pf2unav, bit 2),
// which setInjuryType sets on the injured player: his lock usually lasts until
// he is replaced, but a fight at the same stoppage can hold up the line change,
// and then a check on him could start a fight (Match Viewer's trace,
// 2026-12-07). The btst #0,(gmode).w left before the nops ($200232) becomes a
// jsr (the nops stay) to code that, with the clock stopped, leaves checkfight
// (drops its return: nothing is pushed yet, so the rts goes back to checkcx,
// as checkfight's own bne.w rtss does) if either player has bit 2 set. With
// the clock running it does nothing, so fights in play are as before. Only
// for such builds; NOSE4Web's own build never fights after the whistle there.
const INJURED_FIGHT_ORIGINAL = bytes('0838 0000 C2EA')
const INJURED_FIGHT_CODE = bytes('0838 0000 C2EA 6710 082B 0002 0063 660A 082A 0002 0063 6602 4E75 588F 4E75')
const injuredFightBase = (rom: Uint8Array): number | null => {
  if (!fightToolBuild(rom) || !CLOCK_TEST_OUT(rom) || readU16(rom, CLOCK_BTST_AT) !== OP_JSR) return null
  const base = readU32(rom, CLOCK_BTST_AT + 2)
  return base + INJURED_FIGHT_CODE.length <= rom.length && is(rom, base, INJURED_FIGHT_CODE) ? base : null
}
// Whether the ROM's fighting starts fights after the whistle in checkfight (where the option can go in).
export const injuredFightFixOffered = (rom: Uint8Array): boolean => fightToolBuild(rom) && CLOCK_TEST_OUT(rom)
const injuredFightFix: Part<boolean> = {
  detect(rom) {
    if (injuredFightBase(rom) !== null) return true
    if (!injuredFightFixOffered(rom)) return false
    return is(rom, CLOCK_BTST_AT, INJURED_FIGHT_ORIGINAL) ? false : undefined
  },
  remove(rom) {
    const base = injuredFightBase(rom)
    if (base === null) return
    rom.set(INJURED_FIGHT_ORIGINAL, CLOCK_BTST_AT)
    erase(rom, base, INJURED_FIGHT_CODE.length)
  },
  // Elsewhere (no fighting, or fights only while the clock runs) there is nothing to do.
  apply(work, value) {
    if (!value || !injuredFightFixOffered(work.rom)) return
    if (!is(work.rom, CLOCK_BTST_AT, INJURED_FIGHT_ORIGINAL)) {
      throw new HackError("No stoppage fights with injured players needs the fighting code as chaos's own fighting tool puts it in, and this ROM has it changed.")
    }
    const base = place(work, INJURED_FIGHT_CODE)
    work.rom.set(bytes(`4EB9 ${hex8(base)}`), CLOCK_BTST_AT)
  },
}

// ------------------------------------------------------------- fight moves
// Three options for chaos's fighting (77's request, 2026-12-16: fights were "bounce, hit, bounce, hit"), each on its
// own. Labels as Abdul's fight94.asm has them; fight.ts has the places, and SKIPPED holds their bytes.
// - No knock-back: chkhit's .cwd, run for each landed punch, raises the crowd and pushes the fighter hit (a3) back by
//   (5 + the puncher's strength) x 500 in Xvel: its add.w d0,Xvel(a3) (FIGHT_KNOCKBACK_AT) becomes two nops. The
//   crowd is as before; the fighter hit flinches in place.
const KNOCKBACK = { original: bytes('D16B 0028'), hacked: bytes('4E71 4E71') }
const fightNoKnockback: Part<boolean> = {
  detect(rom) {
    if (!fightCodeIn(rom) || is(rom, FIGHT_KNOCKBACK_AT, KNOCKBACK.original)) return false
    return is(rom, FIGHT_KNOCKBACK_AT, KNOCKBACK.hacked) ? true : undefined
  },
  remove(rom) {
    if (FIGHT_KNOCKBACK_AT + 4 <= rom.length && is(rom, FIGHT_KNOCKBACK_AT, KNOCKBACK.hacked)) rom.set(KNOCKBACK.original, FIGHT_KNOCKBACK_AT)
  },
  // After fighting, whose code it changes. Without fighting there are no fights: nothing to do.
  apply(work, value) {
    if (!value || !fightCodeIn(work.rom)) return
    if (!is(work.rom, FIGHT_KNOCKBACK_AT, KNOCKBACK.original)) throw new HackError('No knock-back needs the fighting code as NOSE4Web puts it in, and this ROM has it changed.')
    work.rom.set(KNOCKBACK.hacked, FIGHT_KNOCKBACK_AT)
  },
}

// Code reached by jsr from several hooks, each at its own entry: where it is, from the first hook's jsr.
type EntryHook = [Hook, number]
const entriesBase = (rom: Uint8Array, hooks: EntryHook[], code: Uint8Array): number | null => {
  const [first, entry] = hooks[0]
  if (first.at + 6 > rom.length || readU16(rom, first.at) !== OP_JSR) return null
  const base = readU32(rom, first.at + 2) - entry
  return base >= 0 && is(rom, base, code) ? base : null
}
const entryHooked = (rom: Uint8Array, [h, entry]: EntryHook, base: number) =>
  readU16(rom, h.at) === OP_JSR && readU32(rom, h.at + 2) === base + entry && Array.from({ length: (h.original.length - 6) / 2 }, (_, i) => readU16(rom, h.at + 6 + i * 2)).every((op) => op === OP_NOP)
// `earlier`: earlier versions of the code, at the same hooks and entries; they read as on too, and come out the same way.
const entriesPart = (hooks: EntryHook[], code: Uint8Array, name: string, earlier: Uint8Array[] = []): Part<boolean> => ({
  detect(rom) {
    if (!fightCodeIn(rom)) return false
    const base = [code, ...earlier].map((c) => entriesBase(rom, hooks, c)).find((b) => b !== null) ?? null
    if (base === null) return hooks.every(([h]) => is(rom, h.at, h.original)) ? false : undefined
    return hooks.every((h) => entryHooked(rom, h, base)) ? true : undefined
  },
  remove(rom) {
    for (const there of [code, ...earlier]) {
      const base = entriesBase(rom, hooks, there)
      if (base === null) continue
      for (const h of hooks) if (entryHooked(rom, h, base)) rom.set(h[0].original, h[0].at)
      erase(rom, base, there.length)
    }
  },
  // After fighting, whose code it hooks. Without fighting there are no fights: nothing to do.
  apply(work, value) {
    if (!value || !fightCodeIn(work.rom)) return
    if (!hooks.every(([h]) => is(work.rom, h.at, h.original))) throw new HackError(`${name} needs the fighting code as NOSE4Web puts it in, and this ROM has it changed.`)
    const base = place(work, code)
    for (const [h, entry] of hooks) writeHook(work.rom, h, base + entry)
  },
})

// - Charged punch (docs/asm/fightcharge68k.asm): a person's new C with no animation running marks a charge in the
//   fighter's temp2 ($42: bit 15 winding up, bit 14 charged, bit 13 C held, the low byte frames; assfight clears it as
//   the fight starts, and the fight code does not use it). fightinput's first test (FIGHT_INPUT_AT) notes each frame
//   whether C is still held (d3, ReadJoy's held buttons, kept through doinput); assfight (FIGHT_CPU_TEST_AT, each
//   frame for each fighter) holds the high punch's wind-up frame (SPAnum 0, SPAcnt kept at 6) while C is held, or for
//   30 frames for the computer; then the punch goes after what is left of the wind-up frame's 6 frames, so a tap is the usual punch to the frame, charged where it was wound up 30 frames or more. The first version (2026-12-17)
//   set SPAcnt 0 instead: a tap landed up to 3 frames sooner. Any animation but the high punch clears the charge: a
//   hit taken while winding up cancels it. The computer's punch (FIGHT_CPU_PUNCH_AT, its jsr SetSPA) winds up 1 high punch
//   in 4 (randomd0). chkhit's .hithigh and .hitlow (FIGHT_HIT_HIGH_AT, FIGHT_HIT_LOW_AT) take 2 from the
//   strength of the fighter hit for a charged punch, else 1, and end both fighters' charges; below 0 loses, as before.
//   A C pressed during another animation (a punch, a hit, a grab) and still held when it ends starts the wind-up then:
//   bit 13 outlives the charge, until C is let go. The first two versions ignored it, so C had to be pressed again (77,
//   2026-12-18: "like you have to double tap"). The first three threw a punch held 120 frames; now it waits until C is let
//   go or the fight ends (77, 2026-12-24).
const CHARGE_CODE = bytes(
  [
    '6000 000E 6000 004E 6000 00BE 6000 00D8',
    // +$10 input
    '4A6B 0044 6B3A 342B 0042 0803 0005 6606 0882 000D 6024 0801 0005 6704 08C2 000D 0802 000D 6714 4A42 6B10 082B 0001 0063',
    '6608 343C A000 08C1 0005 3742 0042 4E75 588F 4E75',
    // +$54 frame
    '0C6B 1C0C 0058 665E 302B 0042 6A5E 4A6B 005A 6652 D007 6402 50C0 082B 0003 0062 6708 0800 000D 6632 6006 0C00 001E 652A',
    // .throw: SPAcnt = 6 + 2 x d7 - the frames wound up, at least 0
    '0240 00FF 377C 0006 005C DF6B 005C DF6B 005C 916B 005C 6A04 426B 005C',
    '0C00 001E 6514 377C 4000 0042 6012 3740 0042 377C 0006 005C 6006 026B 2000 0042 082B 0003 0062 4E75',
    // +$C8 cpu
    '0C41 1C0C 6612 7004 4EB9 0001 1086 4A40 6606 377C 8000 0042 4EF9 0001 073A',
    // +$E6 hit
    '08EB 0001 0063 7001 0828 0006 0042 6702 7002 0268 2000 0042 026B 2000 0042 916B 0044 4E75',
  ].join(' '),
)
const CHARGE_THIRD = bytes(
  [
    '6000 000E 6000 004E 6000 00C4 6000 00DE',
    // +$10 input
    '4A6B 0044 6B3A 342B 0042 0803 0005 6606 0882 000D 6024 0801 0005 6704 08C2 000D 0802 000D 6714 4A42 6B10 082B 0001 0063',
    '6608 343C A000 08C1 0005 3742 0042 4E75 588F 4E75',
    // +$54 frame
    '0C6B 1C0C 0058 6664 302B 0042 6A64 4A6B 005A 6658 D007 6402 50C0 0C00 0078 6416 082B 0003 0062 6708 0800 000D 6632 6006 0C00 001E 652A',
    // .throw: SPAcnt = 6 + 2 x d7 - the frames wound up, at least 0
    '0240 00FF 377C 0006 005C DF6B 005C DF6B 005C 916B 005C 6A04 426B 005C',
    '0C00 001E 6514 377C 4000 0042 6012 3740 0042 377C 0006 005C 6006 026B 2000 0042 082B 0003 0062 4E75',
    // +$CE cpu
    '0C41 1C0C 6612 7004 4EB9 0001 1086 4A40 6606 377C 8000 0042 4EF9 0001 073A',
    // +$EC hit
    '08EB 0001 0063 7001 0828 0006 0042 6702 7002 0268 2000 0042 026B 2000 0042 916B 0044 4E75',
  ].join(' '),
)
const CHARGE_SECOND = bytes(
  [
    '6000 000E 6000 0044 6000 00B8 6000 00D2',
    // +$10 input
    '4A6B 0044 6B30 342B 0042 6A14 0882 000D 0803 0005 6704 08C2 000D 3742 0042 4E75 0801 0005 670E 082B 0001 0063 6606 377C A000 0042 4E75 588F 4E75',
    // +$4A frame
    '0C6B 1C0C 0058 6664 302B 0042 6A62 4A6B 005A 6658 D007 6402 50C0 0C00 0078 6416 082B 0003 0062 6708 0800 000D 6632 6006 0C00 001E 652A',
    // .throw: SPAcnt = 6 + 2 x d7 - the frames wound up, at least 0
    '0240 00FF 377C 0006 005C DF6B 005C DF6B 005C 916B 005C 6A04 426B 005C',
    '0C00 001E 6514 377C 4000 0042 6010 3740 0042 377C 0006 005C 6004 426B 0042 082B 0003 0062 4E75',
    // +$C2 cpu
    '0C41 1C0C 6612 7004 4EB9 0001 1086 4A40 6606 377C 8000 0042 4EF9 0001 073A',
    // +$E0 hit
    '08EB 0001 0063 7001 0828 0006 0042 6702 7002 4268 0042 426B 0042 916B 0044 4E75',
  ].join(' '),
)
const CHARGE_FIRST = bytes(
  [
    '6000 000E 6000 0044 6000 00A0 6000 00BA',
    // +$10 input
    '4A6B 0044 6B30 342B 0042 6A14 0882 000D 0803 0005 6704 08C2 000D 3742 0042 4E75 0801 0005 670E 082B 0001 0063 6606 377C A000 0042 4E75 588F 4E75',
    // +$4A frame
    '0C6B 1C0C 0058 664C 302B 0042 6A4A 4A6B 005A 6640 D007 6402 50C0 0C00 0078 6416 082B 0003 0062 6708 0800 000D 661A 6006 0C00 001E 6512',
    '426B 005C 0C00 001E 6514 377C 4000 0042 6010 3740 0042 377C 0006 005C 6004 426B 0042 082B 0003 0062 4E75',
    // +$AA cpu
    '0C41 1C0C 6612 7004 4EB9 0001 1086 4A40 6606 377C 8000 0042 4EF9 0001 073A',
    // +$C8 hit
    '08EB 0001 0063 7001 0828 0006 0042 6702 7002 4268 0042 426B 0042 916B 0044 4E75',
  ].join(' '),
)
const HIT_ORIGINAL = bytes('08EB 0001 0063 536B 0044')
const CHARGE_HOOKS: EntryHook[] = [
  [{ at: FIGHT_INPUT_AT, original: bytes('4A6B 0044 6B00 FFF8') }, 0],
  [{ at: FIGHT_CPU_TEST_AT, original: bytes('082B 0003 0062') }, 4],
  [{ at: FIGHT_CPU_PUNCH_AT, original: bytes('4EB9 0001 073A') }, 8],
  [{ at: FIGHT_HIT_HIGH_AT, original: HIT_ORIGINAL }, 0xc],
  [{ at: FIGHT_HIT_LOW_AT, original: HIT_ORIGINAL }, 0xc],
]
export const fightChargeCode = CHARGE_CODE
// The versions before it, oldest first.
export const fightChargeEarlier = [CHARGE_FIRST, CHARGE_SECOND, CHARGE_THIRD]
const fightCharge = entriesPart(CHARGE_HOOKS, CHARGE_CODE, 'Charged punch', fightChargeEarlier)
// Whether this ROM has an earlier version: a punch held 2 seconds was thrown; in the first two a C pressed during another
// animation did nothing, however long it was held, and in the first a tap of C landed sooner than the usual punch.
export const fightChargeOutdated = (rom: Uint8Array): boolean => fightCharge.detect(rom) === true && entriesBase(rom, CHARGE_HOOKS, CHARGE_CODE) === null

// - Punch out of a grab (docs/asm/fightgrab68k.asm): A's grab leaves the grabber in SPAfgrabM (28 frames, then 4)
//   and the one held in SPAfheldM (30, then 4), both with an animation running, so neither could punch. With the
//   option, fightinput's bset #pf2aip (FIGHT_INPUT_PUNCH_AT) first looks for a person's grabber with the other held: a
//   new C starts the high punch, B the low one, at its hit frame (SPAnum 4), so chkhit tests the hit at once (the
//   game's 4-frame minimum between frame changes aside). The computer's grabber (FIGHT_HELD_TEST_AT, after chkhit)
//   from 10 of the grab's 28 frames gone, each frame punches high or low by randomd0(96) 0 or 1, about one grab in
//   three (always punching made every fight a knockout: Match Viewer, 2026-12-17). It costs 1, never a charged
//   punch's 2. The held animation shows the grab's frame, which chkhit took for a grab of the one held: they took hold
//   of the grabber in turn, often within 4 frames, and neither could punch (Match Viewer, 2026-12-17, in chaos's patch
//   alone too). chkhit's .grab (FIGHT_GRAB_AT) now takes hold only for a fighter in the grab's animation. The punch
//   clears temp2 but for the charged punch's bit 13, so a C kept down starts a wind-up after it; the first version cleared
//   it all (clr.w), and C had to be pressed again (Match Viewer, 2026-12-19).
const grabCode = (clear: string) => bytes(
  [
    '6000 000A 6000 0042 6000 0086',
    // +$C input
    '0C6B 1BC8 0058 662C 2F08 342B 002E EF4A 41F8 B04A 0C70 1BEA 2058 205F 6616 343C 1C0C 0801 0005 660A 343C 1C3E 0801 0004 6702 616A',
    '08EB 0001 0063 4E75',
    // +$48 cpu: each frame of the window randomd0(96), 0 a high punch, 1 a low one
    '082B 0003 0062 6638 0C6B 1BC8 0058 6630 0C68 1BEA 0058 6628 4A6B 005A 6622 0C6B 0012 005C 621A 7060 4EB9 0001 1086 343C 1C0C 4A40 6708',
    '343C 1C3E 5340 6602 6122 0C6B 1BEA 0058 4E75',
    // +$90 grab: not in the grab's animation, out through chkhit's .ex ($20070E)
    '0C6B 1BC8 0058 6708 588F 4EF9 0020 070E C14B 08EB 0001 0063 4E75',
    // +$AA punch
    '3742 0058 377C 0004 005A 50EB 005C', clear, '4E75',
  ].join(' '),
)
const GRAB_CODE = grabCode('026B 2000 0042')
const GRAB_FIRST = grabCode('426B 0042')
const GRAB_HOOKS: EntryHook[] = [
  [{ at: FIGHT_INPUT_PUNCH_AT, original: bytes('08EB 0001 0063') }, 0],
  [{ at: FIGHT_HELD_TEST_AT, original: bytes('0C6B 1BEA 0058') }, 4],
  [{ at: FIGHT_GRAB_AT, original: bytes('C14B 08EB 0001 0063') }, 8],
]
export const fightGrabCode = GRAB_CODE
export const fightGrabFirst = GRAB_FIRST
const fightGrabPunch = entriesPart(GRAB_HOOKS, GRAB_CODE, 'Punch out of a grab', [GRAB_FIRST])
// Whether this ROM has the first version, after whose punch a C kept down starts no wind-up.
export const fightGrabOutdated = (rom: Uint8Array): boolean => fightGrabPunch.detect(rom) === true && entriesBase(rom, GRAB_HOOKS, GRAB_CODE) === null

// ------------------------------------------------------- hot and cold range
// Create_HotCold_Table fills each player's 16 hot and cold values with
// randomd0s of move.w #9,d0 at $F70AC: each from -n to n - 1, so -9 to 8 in
// the original game. In play only the first is used, added to the rating x 5
// after a signed divide by 3, so -2 to 2 do nothing and 2 or less removes the
// effect on the ice (3 can draw -3), though Edit Lines and the player cards
// still show the values; 0 makes every value 0. Tested by Match Viewer:
// working ratings changed by 9: 88, 4: 49, 3: 19, 2: none.
const hotColdRange = numberPart([site(0xf70ac, '303C')], NO_HACKS.hotColdRange)

// ---------------------------------------------------------------- no icing
// From the forum (TheTome) and the disassembly (Match Viewer): a2touchpuck
// ends with bset #ifok,(iflags).w; rts at $1023E, arming an icing check when
// a player sends the puck from their own half. Skipping it leaves no icing
// state, so no call, and the computer goalie plays a loose puck as usual.
// The forum's bra.s +2 lands on the bset's address word, $BF80, which runs as
// eor.l d7,d0 before the rts; NOSE4Web's bra.s +4 goes to the rts. Both are
// recognised.
const ICING_AT = 0x1023e
const ICING = { original: bytes('08F8 0002 BF80'), hacked: bytes('6004 0002 BF80'), forum: bytes('6002 0002 BF80') }
const noIcing: Part<boolean> = {
  detect: (rom) => (is(rom, ICING_AT, ICING.original) ? false : is(rom, ICING_AT, ICING.hacked) || is(rom, ICING_AT, ICING.forum) ? true : undefined),
  remove: (rom) => rom.set(ICING.original, ICING_AT),
  apply: (work, value) => void (value && work.rom.set(ICING.hacked, ICING_AT)),
}

// ------------------------------------------------------------ hybrid icing
// The original game plays touch icing (from the disassembly): a2touchpuck arms
// the check when a team not short-handed sends the puck from its own half
// (ifok, icingPlayer, ifdir: which goal line); PuckIChk, from pucknorm, marks
// the loose puck crossing that goal line outside the crease's width (bset
// #ifcgl,(iflags).w at $102A0; inside it the check is dropped), and the next
// player to touch it decides: a defending skater, icing; an attacker or the
// goalie, waved off. Hybrid icing, as the NHL has played it since 2013-14,
// decides as the puck crosses: the hook keeps the bset, then takes each team's
// skater nearest the line across the end-zone faceoff dots (y 206 from centre,
// where the icing faceoff is; a skater past it counts as there), leaving out
// goalies, objects not in play (position negative) and players going to or
// from the bench or box (pf2unav). A defender as near or nearer: icing, called
// at once as a2touchpuck's .icing does (AddPenalty PenIcing, $11F2C, for the
// icing player); an attacker nearer: waved off (bclr #ifok, as the crease
// test does). Distance only, not speed. Short-handed teams still never ice,
// and with No icing on there is nothing to decide.
const HYBRID_HOOK: Hook = { at: 0x102a0, original: bytes('08F8 0000 BF80') }
const HYBRID_CODE = bytes('48E7 F880 08F8 0000 BF80 363C 00CE 0838 0001 BF80 6602 4443 307C B04A 0C38 0006 BF81 6D04 D0FC 0300 6146 3202 307C B04A 0C38 0006 BF81 6C04 D0FC 0300 6132 B441 6E22 4CDF 011F 2F0B 4240 1038 BF81 EF40 367C B04A D6C0 303C 000C 4EB9 0001 1F2C 265F 4E75 08B8 0002 BF80 4CDF 011F 4E75 343C 7FFF 7805 4A68 0034 6F20 0828 0002 0063 6618 3028 0014 9043 4A43 6B02 4440 4A40 6A02 7000 B042 6C02 3400 D0FC 0080 51CC FFD4 4E75')
// With Faceoffs on the painted dots, the line across the end-zone dots at y 208.
export const HYBRID_PAINTED = paintedCode(HYBRID_CODE)
const hybridHooked = (rom: Uint8Array) => {
  for (const code of [HYBRID_CODE, HYBRID_PAINTED]) {
    const target = hooked(rom, HYBRID_HOOK, code)
    if (target !== null) return { target, code }
  }
  return null
}
const hybridIcing = {
  detect: (rom: Uint8Array): boolean | undefined => (is(rom, HYBRID_HOOK.at, HYBRID_HOOK.original) ? false : hybridHooked(rom) !== null ? true : undefined),
  remove(rom: Uint8Array) {
    const found = hybridHooked(rom)
    if (found === null) return
    erase(rom, found.target, found.code.length)
    rom.set(HYBRID_HOOK.original, HYBRID_HOOK.at)
  },
  apply: (work: Work, value: boolean, painted: boolean) => void (value && hook(work, HYBRID_HOOK, painted ? HYBRID_PAINTED : HYBRID_CODE)),
}

// ---------------------------------------------- calls during a delayed penalty
// Known bug 12, from the disassembly (Match Viewer): checkagr, the penalty roll
// behind body checks, holds, hooks and pokes, gives the checker d0 = $7F (no
// penalty) at .teamchk ($13EBE) when the other team has a penalty pending
// (DelayedPen, $FFC300: bit 2 visitors pending against a home checker, bit 1
// the other way), so while one team's call is delayed the other cannot be
// called. Its first test, btst #2,($C300).w at $13EC4, becomes bra.w to the
// routine's rts at $13EE0, so the roll goes on as at any other time. The rest
// already copes: PenBuf, the boxes and the log are per entry and team, a foul
// by the team with the puck stops play at once, and two minors at one whistle
// are both served, 4 on 4. Goalie interference and roughing after an injury
// never went through this test. The SNES game has no such test. Tested in
// the game by Match Viewer: 2 such calls in six games, the original none.
const DELAYED_AT = 0x13ec4
const DELAYED = { original: bytes('0838 0002'), hacked: bytes('6000 001A') }
const delayedCalls: Part<boolean> = {
  detect: (rom) => (is(rom, DELAYED_AT, DELAYED.original) ? false : is(rom, DELAYED_AT, DELAYED.hacked) ? true : undefined),
  remove: (rom) => rom.set(DELAYED.original, DELAYED_AT),
  apply: (work, value) => void (value && work.rom.set(DELAYED.hacked, DELAYED_AT)),
}

// ------------------------------------------------------------ even-up calls
// An option (a league idea, 2026-12-11): the referee evens things up. checkagr's
// btst #pfjoycon,pflags(a3) at $13E34, just after the referee's multiplier
// (see referees), becomes a jsr to code that reads the penalty summary
// (PenSumLength $FFC5DC, PenSum $FFC5DE, 4 bytes an entry: time, penalty with
// bit 7 for the visitors, pnum) from its end. Entries at the same second for
// the same team are one call (a minor and its misconduct); a call on the other
// team ends the run, so a fight or coincidental minors end it too, and a call of
// the run at that same second (matching penalties, in either order) is not counted.
// A call reaches the log only at the whistle (Match Viewer, 2026-12-11), so one still
// pending (DelayedPen $FFC300, the referee's arm up: bit 1 home, bit 2 visitors) is
// the latest call; one pending for each team is matching penalties (no run). When the last
// two or more calls went against one team, the roll's range (d0) for that team's
// players grows by half (two thirds as many calls) and for the other team's
// shrinks to two thirds (half as many again), until the other team is
// called. Then it does the btst and returns, the flags for checkagr's beq.
// Goalie interference rolls apart and is not changed. No RAM of its own. Source
// in docs/asm/evenup.asm (SN 68k).
const EVEN_UP_HOOK: Hook = { at: 0x13e34, original: bytes('082B 0003 0062') }
// The code for a game whose PenSumLength (PenSum right after it) and DelayedPen are at these short addresses: NHL 94
// $C5DC and $C300, NHL '95 $C196 and sflags9 $BF06 (the same bits).
export const evenUpCode = (logLength: number, pending: number) =>
  bytes(EVEN_UP_CODE_TEXT.replace('3238 C5DC', `3238 ${word(logLength)}`).replace('41F8 C5DE', `41F8 ${word(logLength + 2)}`).replace('1A38 C300', `1A38 ${word(pending)}`))
const EVEN_UP_CODE_TEXT = (
  '48E7 3C80 7800 7601 3238 C5DC 6736 41F8 C5DE D0C1 E449 5341 1628 FFFE 0203 0080 74FF 5988 1A28 0002 0205 0080 BA03 6708 B450 6610 5344 600C B450 6704 3410 5244 51C9 FFE0 1A38 C300 0205 0006 671E 0C05 0006 6604 7800 6014 7200 0C05 0002 6702 7280 B203 6704 1601 7800 5244 0C44 0002 6D2A 7A00 082B 0006 0062 6702 7A80 BA03 6608 3200 E249 D041 6012 0280 0000 FFFF D080 80FC 0003 0280 0000 FFFF 4CDF 013C 082B 0003 0062 4E75'
)
export const EVEN_UP_CODE = evenUpCode(0xc5dc, 0xc300)
const evenUpCalls = hookedFix(EVEN_UP_HOOK, EVEN_UP_CODE, [])

// ------------------------------------------------------ 3 on 3 overtime
// As the NHL plays it: in overtime each team has its goalie and three
// skaters, the line's LW, C and RD (two forwards and a defenceman, a centre
// for the draws); a penalty gives the other team a skater more (4 on 3, then
// 5 on 3), and when it ends the teams play 4 on 4 to the next stoppage, then
// 3 on 3 again. From Match Viewer's reading of the code. The game fields
// tmap players (goalie included; 6 at full strength) in priolist's order
// (G, LD, RD, C, LW, RW, extra attacker), as it does for a team short-handed,
// so the lines stay whole and line changes On or Off make no difference:
// - releasepl, getlinee and SetPlList each take priolist (movea.l #priolist,a0,
//   at $12A00, $12EC4 and $1583C); in overtime they take an order of their
//   own, G, C, LW, RD, LD, RW, extra attacker, so 4 is G, C, LW and RD, the
//   next on the ice LD, and with the goalie pulled the four skaters.
// - InProgress, at every whistle, counts each team's players kept off by
//   penalties (InProgress_ap, both teams, $123A2); in overtime 4 each, and
//   one more for each penalty the other team has beyond its own (at most 2),
//   still clearing each penalty's "just called" bit as InProgress_ap does.
//   So a power play adds a skater, and the next whistle after it ends brings
//   the teams back to three; releasepl's player back from the box in between
//   makes it 4 on 4.
//   A team has 6 sort objects and each boxed player keeps theirs, so a team is
//   given no more than 6 less its boxed players (all of them), nor fewer than
//   3: with three in the box it plays its goalie, C and LW, where it would
//   have been given three skaters and placed only two, losing the centre
//   (Match Viewer, seed 21: goalie, three skaters and three boxed need seven).
//   And neither team more than two skaters ahead of the other, as the NHL
//   allows: with three of a team in the box the other would have had five
//   against its two (Match Viewer); it is 4 on 2 then.
// - StartPer, where it marks overtime (bset #1,sflags7 at $7870), counts the
//   same way for the opening faceoff (a penalty from the third period carries
//   over as 4 on 3), and puts both teams back to 6 for a shootout.
// - The faceoff places players by a row of .apl for the number on the ice;
//   the 4-player row was made for a team two short (G, LD, RD, C) and would
//   put the LW back on the left. In overtime every count takes the full row,
//   each player on their own spot ($FA6E: neg/addq/asl, the row's offset).
// - GetLowestPen, the power-play clock, takes a power-play team below 6 to
//   have its own man in the box too (cmpi.w #6,tmap(a3) at $12A50), and at
//   4 on 3 showed 0:00 (Match Viewer); in overtime it asks the box list
//   itself whether the team has anyone in it but for coincidental penalties.
// - setpersonel gives each listed player not yet on the ice a free sort
//   object (.4 to its dbpl at $15800): the first free one whose position tests
//   non-negative, else the last free one. A boxed player's object (position
//   $FF) qualifies, and a substitute put there is lost: a draw went 4 on 2 when
//   the centre's substitute went to a boxed player's object (Match Viewer, seed
//   11). 3 on 3 makes it likely, as a line player in the box always needs a
//   substitute while the boxed still hold objects. In overtime it passes over
//   objects of boxed players (tmpdst of the object's pnum above 0); with none
//   left, and outside overtime, the original's loop as it was.
// Only when not a shootout (gmode2 bit 0); 'season' only in the regular
// season (OptPlayMode 0), as the NHL's playoffs play 5 on 5.
// 4 on 4 ('season4', 'all4'), as the NHL's overtime was from 1999 to 2015, is
// the same code but for the count (fourOnFour): with no one's penalty to count
// each team is given 5, not 4, the next in the order its LD. With a penalty
// the numbers are 3 on 3's, which are the NHL's for 4 on 4 too: 4 on 3 for
// one, 5 on 3 for two, 3 on 3 for one each; and releasepl's player back from
// the box makes a 4 on 3 4 on 4.
export type ThreeOnThree = 'off' | 'season' | 'all' | 'season4' | 'all4'
export const THREE_ON_THREE_TEXTS: Record<ThreeOnThree, string> = {
  off: 'Off: 5 on 5, as the original game',
  season: '3 on 3 in the regular season',
  all: '3 on 3 in every overtime, playoffs included',
  season4: '4 on 4 in the regular season',
  all4: '4 on 4 in every overtime, playoffs included',
}
const OT3_PRIO_HOOKS: Hook[] = [0x12a00, 0x12ec4, 0x1583c].map((at) => ({ at, original: bytes('207C 0001 9286') }))
const OT3_RECOUNT_HOOK: Hook = { at: 0x123a2, original: bytes('347C C6CE 6100 0036 D4FC 0364 6100 002E') }
const OT3_START_HOOK: Hook = { at: 0x7870, original: bytes('08F8 0001 C2FC') }
const OT3_FACEOFF_HOOK: Hook = { at: 0xfa6e, original: bytes('4444 5C44 E744') }
const OT3_BOX_HOOK: Hook = { at: 0x12a50, original: bytes('0C6B 0006 0024') }
const OT3_PERS_HOOK: Hook = { at: 0x15800, original: bytes('D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8') }
const OT3_PRIO_SEASON = bytes('207C 0001 9286 0838 0001 C2FC 6712 0838 0000 C2FA 660A 4A78 D048 6604 41FA 0004 4E75 0004 0302 0105 06FF')
const OT3_RECOUNT_SEASON = bytes('0838 0001 C2FC 6700 0092 0838 0000 C2FA 6600 0088 4A78 D048 6600 0080 48E7 3C00 347C C6CE 6100 008A 3601 3A04 D4FC 0364 6100 007E 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCC0 302A 0024 322A FCC0 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCC0 4CDF 003C 4E75 347C C6CE 4EB9 0001 23DE D4FC 0364 4EB9 0001 23DE 4E75 7200 7800 7032 4A72 0066 6F20 5244 08B2 0005 0066 0832 0006 0066 6610 0832 0004 0066 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_START_SEASON = bytes('08F8 0001 C2FC 0838 0000 C2FA 6600 0088 4A78 D048 6600 008C 48E7 3C00 347C C6CE 6100 0082 3601 3A04 D4FC 0364 6100 0076 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCC0 302A 0024 322A FCC0 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCC0 4CDF 003C 4E75 31FC 0006 C6F2 31FC 0006 CA56 4E75 7200 7800 7032 4A72 0066 6F20 5244 08B2 0005 0066 0832 0006 0066 6610 0832 0004 0066 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_FACEOFF_SEASON = bytes('0838 0001 C2FC 6712 0838 0000 C2FA 660A 4A78 D048 6604 7800 4E75 4444 5C44 E744 4E75')
const OT3_PRIO_ALL = bytes('207C 0001 9286 0838 0001 C2FC 670C 0838 0000 C2FA 6604 41FA 0004 4E75 0004 0302 0105 06FF')
const OT3_RECOUNT_ALL = bytes('0838 0001 C2FC 6700 008A 0838 0000 C2FA 6600 0080 48E7 3C00 347C C6CE 6100 008A 3601 3A04 D4FC 0364 6100 007E 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCC0 302A 0024 322A FCC0 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCC0 4CDF 003C 4E75 347C C6CE 4EB9 0001 23DE D4FC 0364 4EB9 0001 23DE 4E75 7200 7800 7032 4A72 0066 6F20 5244 08B2 0005 0066 0832 0006 0066 6610 0832 0004 0066 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_START_ALL = bytes('08F8 0001 C2FC 0838 0000 C2FA 6600 0080 48E7 3C00 347C C6CE 6100 0082 3601 3A04 D4FC 0364 6100 0076 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCC0 302A 0024 322A FCC0 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCC0 4CDF 003C 4E75 31FC 0006 C6F2 31FC 0006 CA56 4E75 7200 7800 7032 4A72 0066 6F20 5244 08B2 0005 0066 0832 0006 0066 6610 0832 0004 0066 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_FACEOFF_ALL = bytes('0838 0001 C2FC 670C 0838 0000 C2FA 6604 7800 4E75 4444 5C44 E744 4E75')
const OT3_BOX_SEASON = bytes('0838 0001 C2FC 6728 0838 0000 C2FA 6620 4A78 D048 661A 41EB 009A 4242 1418 6B0C 0833 0006 2066 66F4 7401 4E75 4242 4E75 0C6B 0006 0024 4E75')
const OT3_BOX_ALL = bytes('0838 0001 C2FC 6722 0838 0000 C2FA 661A 41EB 009A 4242 1418 6B0C 0833 0006 2066 66F4 7401 4E75 4242 4E75 0C6B 0006 0024 4E75')
const OT3_PERS_SEASON = bytes('0838 0001 C2FC 674E 0838 0000 C2FA 6646 4A78 D048 6640 48E7 C040 91C8 7005 224B D2FC 0080 4A29 0061 6A18 7200 1229 0066 6B08 D241 4A72 1066 6E08 2049 4A69 0034 6A0E 51C8 FFDC 2008 6606 4CDF 0203 6006 4CDF 0203 4E75 D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8 4E75')
const OT3_PERS_ALL = bytes('0838 0001 C2FC 6748 0838 0000 C2FA 6640 48E7 C040 91C8 7005 224B D2FC 0080 4A29 0061 6A18 7200 1229 0066 6B08 D241 4A72 1066 6E08 2049 4A69 0034 6A0E 51C8 FFDC 2008 6606 4CDF 0203 6006 4CDF 0203 4E75 D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8 4E75')

// The short-handed lineup fix (skatersFix). InProgress_ap never counts a team
// below a goalie and three skaters, but setpersonel can place fewer. Its
// second pass gives each player coming on the first free sort object on the
// ice, else the last free one, a boxed player's (the loop at $15800):
//   .4 adda.w #$80,a3 / tst.b newpnum(a3) / dbmi d3,.4 / bpl.w .0 / movea.w a3,a0
//   .0 tst.w position(a3) / dbpl d3,.4
// Where the team's sixth object is a boxed player's and already taken, the
// dbmi runs d3 out to -1 and the dbpl takes it to -2 and goes on, into the
// other team's objects (or the nets'), and the player put there is lost. So a
// team with two in the box and five skaters to play can get four, with four in
// the box two, and with five one (Match Viewer saw both, in games full of
// fights). The EVO ROM's maker rewrote the loop the same way. Two changes:
// - The loop, in its 26 bytes, stops after the six: .4 adda / tst.b newpnum /
//   bpl.s .0 / movea.w a3,a0 / tst.w position / bpl.s done / .0 dbf d3,.4 /
//   two nops. The last free object is in a0 as before.
// - releasepl, a served player's way back, looks for a sort object off the ice
//   (position < 0) without end. With tmap 6 there is none: the third of three
//   counted penalties to end without a stoppage (tmap starts at 4 for two or
//   more and each adds one). It now leaves then; the player, with no time
//   left, is put on the bench by ResetBench at the next stoppage.
// 3 on 3 overtime has a copy of the loop in its own code, and holds a team to 6
// less its boxed players because of those lost; with this on its code has the
// new loop and no such limit (withFloor).
// NHL '95 has the same code at its own places (nhl95hacks.ts).
export const SKATERS_LOOP = { at: 0x15800, original: bytes('D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8'), hacked: bytes('D6FC 0080 4A2B 0061 6A08 304B 4A6B 0034 6A08 51CB FFEC 4E71 4E71') }
// In releasepl, its registers pushed: movea.w tmsort(a2),a3 / suba.w #$80,a3.
const SKATERS_RELEASE_HOOK: Hook = { at: 0x129d6, original: bytes('366A 0022 96FC 0080') }
// cmpi.w #6,tmap(a2) / bge.s .full / the two instructions / rts / .full addq.l #4,sp / movem.l (sp)+,d0-d3/a0-a3 / rts
export const SKATERS_RELEASE_CODE = bytes('0C6A 0006 0024 6C0A 366A 0022 96FC 0080 4E75 588F 4CDF 0F0F 4E75')
// A copy of 3 on 3 overtime's code with the new loop, and without its limit for boxed players (moveq #6,d0 / sub.w
// d4 or d5,d0: the sub a nop).
export const withFloor = (code: Uint8Array): Uint8Array => {
  const out = code.slice()
  for (const [from, to] of [
    [SKATERS_LOOP.original, SKATERS_LOOP.hacked],
    [bytes('7006 9044'), bytes('7006 4E71')],
    [bytes('7006 9045'), bytes('7006 4E71')],
  ]) {
    for (let at = 0; at + from.length <= out.length; at += 2) if (is(out, at, from)) out.set(to, at)
  }
  return out
}
const skatersFix: Part<boolean> = {
  detect(rom) {
    const loop = is(rom, SKATERS_LOOP.at, SKATERS_LOOP.original)
      ? false
      : is(rom, SKATERS_LOOP.at, SKATERS_LOOP.hacked)
        ? true
        : ot3State(rom)?.floor
    const release = is(rom, SKATERS_RELEASE_HOOK.at, SKATERS_RELEASE_HOOK.original)
      ? false
      : hooked(rom, SKATERS_RELEASE_HOOK, SKATERS_RELEASE_CODE) !== null
        ? true
        : undefined
    return loop === release ? loop : undefined
  },
  remove(rom) {
    if (is(rom, SKATERS_LOOP.at, SKATERS_LOOP.hacked)) rom.set(SKATERS_LOOP.original, SKATERS_LOOP.at)
    const target = hooked(rom, SKATERS_RELEASE_HOOK, SKATERS_RELEASE_CODE)
    if (target === null) return
    erase(rom, target, SKATERS_RELEASE_CODE.length)
    rom.set(SKATERS_RELEASE_HOOK.original, SKATERS_RELEASE_HOOK.at)
  },
  // After 3 on 3 overtime, which takes the loop's place with its own code.
  apply(work, value) {
    if (!value) return
    hook(work, SKATERS_RELEASE_HOOK, SKATERS_RELEASE_CODE)
    if (is(work.rom, SKATERS_LOOP.at, SKATERS_LOOP.original)) work.rom.set(SKATERS_LOOP.hacked, SKATERS_LOOP.at)
  },
}

// The line change freeze fix (benchHopFix), found by Match Viewer (2026-12-04) in a game that froze for good, with the
// fix. A skater going off for a line change hops over the boards, and at the hop's end assbench brings on their
// replacement: move.b newpnum(a3),d3 / bsr .nobench2 / jmp setplayer. When a penalty has lowered the team's strength
// in the meantime, setpersonel has cleared newpos and newpnum to $FF and may name no one, and setplayer looks for
// player $FF far past the roster: an address error. The jmp becomes a jsr to code that drops its return, then goes to
// setplayer as before, or with no one to bring on makes the object's pnum ($66) $FF (its position, newpos, is already
// negative: off the ice) and leaves:
//   addq.l #4,sp / tst.b d3 / bmi.s .no / jmp setplayer / .no move.b d3,pnum(a3) / rts
// NHL '95 has the same code at its own places (nhl95hacks.ts).
export const benchHopCode = (setplayer: string) => bytes(`588F 4A03 6B06 4EF9 ${setplayer} 1743 0066 4E75`)
const benchHopFix = hookedFix({ at: 0xc842, original: bytes('4EF9 0001 5AA4') }, benchHopCode('0001 5AA4'), [])

// The Stars of the Game crash fix (starsCrashFix), from Match Viewer's crash report (2026-12-14, CDL Season 12, a 0-0
// overtime). TakeTopStarScore ($185E0) takes the highest of the 52 star scores: clr.l d0 as the best so far, then
// cmp.l (a4)+,d0 / bge, so only a score above 0 sets a1 to its entry; then clr.l (a1). With no score above 0 left, a1
// is whatever the caller had: the box shows a team and no name, and the next star clears a long at an odd address (a
// name in ROM) and the game stops with an address error. Retail always has scores above 0 (a tied game adds ice
// time), but many league ROMs score stars their own way (CalcTeamStarScores: assists 7000, shots 500, goals 11000, no
// ice time), so a tied game where fewer than three players had a shot, a check or a point gets there.
// The best so far starts at -1 (moveq #-1,d0), and a taken score becomes negative (not.l (a1)) instead of 0, so it is
// never taken again. Scores above 0 are taken as before; one team's scores all start at its goal difference, so one of
// the teams always has scores of 0 or more, and a box with too few earned stars shows the first players of the roster.
const starsCrashFix = switchPart(
  0x185e8,
  bytes('4280 7433 B09C 6C00 0008 43EC FFFC 2011 51CA FFF2 4291'),
  bytes('70FF 7433 B09C 6C00 0008 43EC FFFC 2011 51CA FFF2 4691'),
)

// The faceoff freeze fix (faceoffFreezeFix), from Match Viewer's freeze report (2026-12-17, a computer game on the
// fight trial ROM; the same freeze from that state on retail). assfaceoffpl sets each centre's big faceoff picture
// (fofdata2 $BDA8, the visitors' +4) to SPAnum / 4 + 1, +3 right-handed, before it starts the faceoff stance; the
// faceoff animations reach SPAnum 8, so frames 1-6. The one-timer catch (collide94, move.w #$18,SPAnum(a2), $1520E and
// $1527C) sets SPAnum 24 on a skater with the one-timer flag left on, whatever their animation; on the glide (one frame
// a direction) updateanim then walks it on (40 seen). That centre's picture was frame 12, past FaceOffSprites' 0-11,
// whose sprite count then is 8190: checkfo ($16044) wrote sprites from Satt ($C018) on over RAM, and the game froze.
// `move.w SPAnum(a3),d0 / lsr.w #2,d0` ($CB84) becomes jsr to code that does the same and takes an index over 2
// (unsigned) as 0: every frame the original could show is the same, a left-over count gives frame 1 or 4.
export const FACEOFF_FREEZE_CODE = bytes('302B 005A E448 0C40 0002 6302 7000 4E75')
const faceoffFreezeFix = hookedFix({ at: 0xcb84, original: bytes('302B 005A E448') }, FACEOFF_FREEZE_CODE, [])

// Cartridges without save memory (noSaveMemory), from a league player's cheap flash cart (2026-12-28). The check of
// the save memory at power-on leaves ValidSRAM ($D458) negative there. Three places, one block (docs/asm/nosave68k.asm):
// - RecordHoldersScreen ($FBC14) does not look, as PlayerCards ($FA07E) does, and prints whatever is read: a team number
//   out of range is an address error. Its move.w #0,d0 / move.w #$1A,d1 becomes a jsr: back to the menu, or the two.
// - GameSetUp's jsr ReadLineData ($F739E), before every game, reads the playoff EncodePW has just saved back over the
//   good copy in RAM (databuffer $D076, $100 bytes; Opening2 does not clear it): the copy is kept instead.
// - Begin's jsr ReadLineData ($7718), at power-on: the copy starts empty.
// And a flaw of the original's sound driver, found by Match Viewer (2026-12-28): stop_current_song ($1A304) silences a
// channel with move.b #$7F,0(a1,d0.w) (table $D187), only d0's low byte loaded. With $FF above it the write is $100
// too low, inside the copy; a game outside the playoff then spoils it. The 14 bytes at $1A34C do it with d0 cleared:
// moveq #0,d0 / move.b 4(a2),d0 / movea.w d0,a1 / move.b #$7F,$D187(a1). a1 is not used after.
export const NO_SAVE_CODE = bytes(
  '4A78 D458 6A04 588F 4E75 303C 0000 323C 001A 4E75' +
    '4A78 D458 6B06 4EF9 000F E660 48E7 C080 4EF9 000F E67C' +
    '4EB9 000F E660 4A78 D458 6A14 48E7 8080 307C D076 703F 4298 51C8 FFFC 4CDF 0101 4E75' +
    '4A78 D458 6B06 4A78 D04A 4E75 B040 4E75',
)
// User Records (2026-12-29, the same player): without save memory the name entry screen prints whatever was read as
// names. Bytes from $80 are print's place codes, and one at a name's end runs its count below 0: 100,000 characters all
// over the video memory. The menu passes over that line without save memory, but the fighting patch's menu lets Up reach
// it. FixModeOptions ($F78A2), run at every change of the menu, sets User Records Off for a demo with tst.w (OptNOP).w /
// bne.w at $F78B6: now a jsr that also answers "off" without save memory, and a bne.s in the room left ($F78BC).
const NO_SAVE_HOOKS: (Hook & { entry: number })[] = [
  { at: 0xfbc14, original: bytes('303C 0000 323C 001A'), entry: 0 },
  { at: 0xf739e, original: bytes('4EB9 000F E660'), entry: 0x14 },
  { at: 0x7718, original: bytes('4EB9 000F E660'), entry: 0x2a },
  { at: 0xf78b6, original: bytes('4A78 D04A 6600'), entry: 0x4c },
]
const NO_SAVE_EDITS = [
  { at: 0x1a34c, original: bytes('102A 0004 43F8 D187 13BC 007F 0000'), hacked: bytes('7000 102A 0004 3240 137C 007F D187') },
  { at: 0xf78bc, original: bytes('0008'), hacked: bytes('6606') },
]
// The current one, then the first (live 2026-12-28 and 29), without the User Records part; it reads as on, and any Apply
// puts the current one in.
const NO_SAVE_VERSIONS = [
  { code: NO_SAVE_CODE, hooks: NO_SAVE_HOOKS, edits: NO_SAVE_EDITS },
  { code: NO_SAVE_CODE.slice(0, 0x4c), hooks: NO_SAVE_HOOKS.slice(0, 3), edits: NO_SAVE_EDITS.slice(0, 1) },
]
function noSaveFound(rom: Uint8Array) {
  for (const version of NO_SAVE_VERSIONS) {
    const { code, hooks, edits } = version
    const target = hooked(rom, hooks[0], code)
    if (target === null) continue
    const all =
      hooks.every((h) => hooked(rom, h, code.subarray(h.entry)) === target + h.entry) &&
      edits.every((edit) => is(rom, edit.at, edit.hacked)) &&
      [...NO_SAVE_HOOKS.slice(hooks.length), ...NO_SAVE_EDITS.slice(edits.length)].every((h) => is(rom, h.at, h.original))
    if (all) return { target, version }
  }
  return null
}
// Whether this ROM has the first version, which can still show the name entry screen without save memory.
export const noSaveOutdated = (rom: Uint8Array): boolean => noSaveFound(rom)?.version === NO_SAVE_VERSIONS[1]
const noSaveMemory: Part<boolean> = {
  detect(rom) {
    if ([...NO_SAVE_HOOKS, ...NO_SAVE_EDITS].every((h) => is(rom, h.at, h.original))) return false
    return noSaveFound(rom) === null ? undefined : true
  },
  remove(rom) {
    const found = noSaveFound(rom)
    if (found === null) return
    erase(rom, found.target, found.version.code.length)
    for (const h of [...found.version.hooks, ...found.version.edits]) rom.set(h.original, h.at)
  },
  apply(work, value) {
    if (!value) return
    const target = place(work, NO_SAVE_CODE)
    for (const h of NO_SAVE_HOOKS) writeHook(work.rom, h, target + h.entry)
    for (const edit of NO_SAVE_EDITS) work.rom.set(edit.hacked, edit.at)
  },
}

// The injury box fix (injuryBoxFix), a league player's report (2026-12-28). The injury box (ShowInjuryBox, 4 seconds
// after the injury) is drawn over an open line change box of the team at the top of the screen; closing that box then
// erases the injury box's right end. CheckInjury's jmp ShowInjuryBox ($79F2) becomes jsr to code that first ends the
// top team's line change (the box erased, no line chosen; the face-off opens it again), drops its return and goes on to
// ShowInjuryBox (docs/asm/injurybox68k.asm). The fighting patch's injuries come this way too.
export const INJURY_BOX_CODE = bytes(
  '48E7 E0F8 347C C6CE 0838 0001 C2EA 6604 45EA 0364 08AA 0001 0030 6722 306A 0022 7005 08A8 0003 0063 6706 08E8 0003 0062 41E8 0080 51C8 FFEC 4EB9 0000 BB36 4CDF 1F07 588F 4EF9 0001 871C',
)
const injuryBoxFix = hookedFix({ at: 0x79f2, original: bytes('4EF9 0001 871C') }, INJURY_BOX_CODE, [])

// User Records for every team (teamRecords): the save memory holds the player and crowd records of 28 teams, and ROMs
// with 30 or 34 teams kept that, so the later teams' went over other records or outside it (found by Match Viewer,
// 2026-12-29). The later teams, 34 at the most, get the unused bytes after the user names ($E20-$10EF); all the others
// stay where they are, so saves carry over both ways (docs/asm/teamrecords68k.asm). The same for any number of teams.
export const TEAM_RECORDS_CODE = bytes(
  '0680 0000 0B60 0C80 0000 0D20 6506 0680 0000 0370 4E75 0C80 0000 0B60 6604 303C 0E20 4EF9 0001 A244 0C80 0000 0D20 6604 303C 1090 4EF9 0001 A244 0000 001A 0034 004E 0068 0082 009C 00B6 00D0 00EA 0104 011E 0138 0152 016C 0186 01A0 01BA 01D4 01EE 0208 0222 023C 0256 0270 028A 02A4 02BE 0388 03A2 03BC 03D6 03F0 040A',
)
export const TEAM_RECORDS_HOOKS: (Hook & { entry: number })[] = [
  { at: 0xf9bf0, original: bytes('0680 0000 0B60'), entry: 0 }, // CrowdRecordIO's addi.l #CrowdRecBase,d0
  { at: 0xfba8e, original: bytes('4EB9 0001 A244'), entry: 0x16 }, // WriteNameRecord's ReadSRAM: player records
  { at: 0xfbada, original: bytes('4EB9 0001 A244'), entry: 0x28 }, // and crowd records
]
// PlayerRecordIO's movea.l #PlayerRecordOffsets,a1, and the table in the code above.
const TEAM_RECORDS_TABLE = { at: 0xf9ba6, original: bytes('227C 000F 9CA4'), entry: 0x3a }
const TEAM_RECORDS_EDITS = [
  { at: 0xfba7a, original: bytes('3E3C 02D7'), hacked: bytes('3E3C 0373') }, // 34 x 26 player records
  { at: 0xfbac2, original: bytes('3E3C 001B'), hacked: bytes('3E3C 0021') },
  { at: 0xfec62, original: bytes('323C 001B'), hacked: bytes('323C 0021') }, // GetLeagueCrowdRecord
]
const teamRecordsTarget = (rom: Uint8Array): number | null => {
  const target = readU32(rom, TEAM_RECORDS_HOOKS[0].at + 2)
  const right =
    is(rom, target, TEAM_RECORDS_CODE) &&
    TEAM_RECORDS_HOOKS.every((h) => readU16(rom, h.at) === OP_JSR && readU32(rom, h.at + 2) === target + h.entry) &&
    readU16(rom, TEAM_RECORDS_TABLE.at) === readU16(TEAM_RECORDS_TABLE.original, 0) &&
    readU32(rom, TEAM_RECORDS_TABLE.at + 2) === target + TEAM_RECORDS_TABLE.entry &&
    TEAM_RECORDS_EDITS.every((edit) => is(rom, edit.at, edit.hacked))
  return right ? target : null
}
// slapshot67's 34-team ROMs hide the player records: the Game Setup cards do not print them, and Player Cards' team
// loads are zeroed, so every team shows team 8's. With the records of teams 28-33 safe the original's code can go back
// (Match Viewer tested it; without teamRecords those screens crash for some of them). CARD after the code says that it
// did, so that taking teamRecords out hides them again. On without the mark: the version live on 2026-12-29.
export const TEAM_RECORDS_CARDS = [
  { at: 0xf8a8e, original: bytes('4EB9'), hidden: bytes('20B9') },
  { at: 0xf8ab0, original: bytes('4EB9 000F 98C6'), hidden: bytes('4E71 4E71 4E71') },
  { at: 0xf8b0c, original: bytes('4EB9'), hidden: bytes('20B9') },
  { at: 0xf8b2c, original: bytes('4EB9 000F 9AAC'), hidden: bytes('4E71 4E71 4E71') },
  { at: 0xf8b42, original: bytes('4EB9'), hidden: bytes('20B9') },
  { at: 0xfa49c, original: bytes('3238'), hidden: bytes('0000') },
  { at: 0xfa4a8, original: bytes('3238'), hidden: bytes('0000') },
]
// Adam Catalyst's 2025 Edition (32 teams) does the same with other bytes, and zeroes Player Cards' two loads for the
// team records as well (team 11's for every team); CRD9 is its mark (Match Viewer, 2027-01-01: all nine are needed).
export const TEAM_RECORDS_CARDS_32 = [
  ...TEAM_RECORDS_CARDS.map((part) => (part.original.length === 2 && part.hidden[0] === 0x20 ? { ...part, hidden: bytes('4E71') } : part)),
  { at: 0xfa5f2, original: bytes('3238'), hidden: bytes('0000') },
  { at: 0xfa5fe, original: bytes('3238'), hidden: bytes('0000') },
]
const CARD_SETS = [
  { mark: ascii('CARD'), parts: TEAM_RECORDS_CARDS },
  { mark: ascii('CRD9'), parts: TEAM_RECORDS_CARDS_32 },
]
// The way this ROM hides the player records, if it does; and the way it did before teamRecords put them back.
const cardsHidden = (rom: Uint8Array) => CARD_SETS.find(({ parts }) => parts.every((part) => is(rom, part.at, part.hidden)))
const cardsMarked = (rom: Uint8Array, target: number) =>
  CARD_SETS.find(({ mark, parts }) => is(rom, target + TEAM_RECORDS_CODE.length, mark) && parts.every((part) => is(rom, part.at, part.original)))
export const teamRecordsOutdated = (rom: Uint8Array): boolean => teamRecordsTarget(rom) !== null && cardsHidden(rom) !== undefined
const teamRecords: Part<boolean> = {
  detect(rom) {
    if ([...TEAM_RECORDS_HOOKS, TEAM_RECORDS_TABLE, ...TEAM_RECORDS_EDITS].every((part) => is(rom, part.at, part.original))) return false
    return teamRecordsTarget(rom) === null ? undefined : true
  },
  remove(rom) {
    const target = teamRecordsTarget(rom)
    if (target === null) return
    const marked = cardsMarked(rom, target)
    erase(rom, target, TEAM_RECORDS_CODE.length + (marked?.mark.length ?? 0))
    for (const part of marked?.parts ?? []) rom.set(part.hidden, part.at)
    for (const part of [...TEAM_RECORDS_HOOKS, TEAM_RECORDS_TABLE, ...TEAM_RECORDS_EDITS]) rom.set(part.original, part.at)
  },
  apply(work, value) {
    if (!value) return
    const hidden = cardsHidden(work.rom)
    const target = place(work, hidden ? Uint8Array.from([...TEAM_RECORDS_CODE, ...hidden.mark]) : TEAM_RECORDS_CODE)
    for (const h of TEAM_RECORDS_HOOKS) writeHook(work.rom, h, target + h.entry)
    writeU32(work.rom, TEAM_RECORDS_TABLE.at + 2, target + TEAM_RECORDS_TABLE.entry)
    for (const edit of TEAM_RECORDS_EDITS) work.rom.set(edit.hacked, edit.at)
    for (const part of hidden?.parts ?? []) work.rom.set(part.original, part.at)
  },
}

// The matchup pictures fix (matchupColourFix); the flaw was found by Abdul Ahmad's NHL94Genesis project (mods/
// matchupsync), this is NOSE4Web's own code (docs/asm/matchupsync68k.asm). On the scouting report's matchups screen
// DrawMatchupBitmap draws each side's 6 x 6 picture with dobitmap ($1169A): the map at once, the tiles over more than a
// frame, the colours only into palfadenew, reaching colour RAM a later vertical blank (palcount $64, after both sides).
// So a new picture shows half loaded and in the last one's colours (from the team logos to the first players, the
// visitors' photo in the home logo's colours). Its jsr (dobitmap).l at $FD1B0 calls code that blanks the side's box
// (and the home box, when the visitors' colours change), sends the tiles, then in one vertical blank (interrupts off)
// writes the map and the colours (dobitmap with sflags6 bit 0, "map as is", then CopyPaletteToCRAM unless a fade is
// running or colour RAM is still all black: the screen's first draw, which its own fade-in brings up). With interrupts
// already off it is dobitmap as before.
export const MATCHUP_SYNC_HOOK: Hook = { at: 0xfd1b0, original: bytes('4EB9 0001 169A') }
export const MATCHUP_SYNC_CODE = bytes(
  '48E7 FFF8 40C7 0247 0700 0C47 0700 6700 0120 7E00 2648 387C BD28 3C05 701F E24E 6504 6612 601A 1233 0000 B234 0000 6702 7E01 51C8 FFF2 47EB 0020 49EC 0020 60DC 3F38 B02A 7006 7206 343C 07FF 4EB9 0001 197E 31D7 B02A 4A47 6720 0C78 0014 B028 6E18 3F38 B028 31FC 0020 B028 4EB9 0001 197E 31DF B028 31D7 B02A 544F 3C04 0838 0000 C2F8 6618 3F38 BF78 08F8 0002 BF78 4EB9 0001 1738 31DF BF78 2F44 0010 40E7 46FC 2700 267C 00C0 0004 303C 7FFF 3213 0801 0003 6704 51C8 FFF6 303C 7FFF 3213 0801 0003 6604 51C8 FFF6 4CEF 000F 0002 3806 2A2F 0016 4CEF 0700 0022 08F8 0000 C2F8 56E7 4EB9 0001 169A 4A1F 6606 08B8 0000 C2F8 4A78 BD26 6B0A 0C78 0064 BD26 6626 601E 267C 00C0 0004 26BC 0000 0020 703F 7200 826B FFFC 51C8 FFFA 0241 0EEE 6706 4EB9 0001 1044 46DF 4CDF 1FFF 4E75 4CDF 1FFF 4EF9 0001 169A',
)
const matchupColourFix = hookedFix(MATCHUP_SYNC_HOOK, MATCHUP_SYNC_CODE, [])

// The face-off fade-in fix (faceoffFadeFix); the flaw was found by Abdul Ahmad's NHL94Genesis project (mods/
// fadehold), this is NOSE4Web's own code (docs/asm/faceofffade68k.asm). After a whistle puckfaceoff2 starts the fade-in
// (palcount $18) as soon as it has set the face-off up, before the picture has reached video memory, so the first
// frames show the last play, a rink without players or tiles loading; and it sets yleader to $3C after settling the
// camera, so the camera pans through the fade. Its two move.w #$18,(palcount).w (.time $FC56, .restorestate $FCCE) call
// code that runs checkwindow ($AFCA) until Vpos and Hpos stop changing (64 times at most), then sets palcount to $20:
// cramfade fades only from $18, so the fade-in starts 8 vertical blanks later, on a still, whole picture.
export const FACEOFF_FADE_HOOKS: Hook[] = [
  { at: 0xfc56, original: bytes('31FC 0018 BD26') },
  { at: 0xfcce, original: bytes('31FC 0018 BD26') },
]
export const FACEOFF_FADE_CODE = bytes('48E7 FFFE 7A3F 3C38 BD18 4846 3C38 BD1C 4EB9 0000 AFCA 3038 BD18 4840 3038 BD1C BC80 57CD FFE2 31FC 0020 BD26 4CDF 7FFF 4E75')
const faceoffFadeTarget = (rom: Uint8Array) => {
  const targets = FACEOFF_FADE_HOOKS.map((h) => hooked(rom, h, FACEOFF_FADE_CODE))
  return targets[0] !== null && targets.every((target) => target === targets[0]) ? targets[0] : null
}
const faceoffFadeFix: Part<boolean> = {
  detect(rom) {
    if (FACEOFF_FADE_HOOKS.every((h) => is(rom, h.at, h.original))) return false
    return faceoffFadeTarget(rom) === null ? undefined : true
  },
  remove(rom) {
    const target = faceoffFadeTarget(rom)
    if (target === null) return
    erase(rom, target, FACEOFF_FADE_CODE.length)
    for (const h of FACEOFF_FADE_HOOKS) rom.set(h.original, h.at)
  },
  apply(work, value) {
    if (!value) return
    const target = place(work, FACEOFF_FADE_CODE)
    for (const h of FACEOFF_FADE_HOOKS) writeHook(work.rom, h, target)
  },
}

// The count (recount or start) of 4 on 4 overtime, from 3 on 3's. After its second bsr to the counting loop one team's
// penalties are in d3 and the other's in d1; ten bytes more set d6 to what a team has before the other's extra ones:
//   moveq #4,d6 / move.w d3,d0 / or.w d1,d0 / bne.s .on / moveq #5,d6 / .on
// and the two addq.w #4,d2 become add.w d6,d2. Every word branch before those bytes goes past them, so is ten farther;
// d6 is saved with d2-d5. NHL '95 has the same code there (nhl95hacks.ts).
const FOUR_BASE = bytes('7C04 3003 8041 6602 7C05')
export const fourOnFour = (code: Uint8Array): Uint8Array => {
  // move.w d3,d2 / sub.w d1,d2: the first team's own sum.
  let at = 0
  while (!is(code, at, bytes('3403 9441'))) at += 2
  const before = code.slice(0, at)
  const after = code.slice(at)
  for (let i = 0; i < at; i += 2) {
    if (is(before, i, bytes('48E7 3C00'))) before.set(bytes('48E7 3E00'), i)
    // bsr.w, bne.w or beq.w, then how far.
    if (![0x6100, 0x6600, 0x6700].includes((before[i] << 8) | before[i + 1])) continue
    const by = ((before[i + 2] << 8) | before[i + 3]) + FOUR_BASE.length
    before.set([by >> 8, by & 0xff], i + 2)
    i += 2
  }
  for (let i = 0; i + 4 <= after.length; i += 2) {
    // moveq #0,d2 / addq.w #4,d2, and the registers back.
    if (is(after, i, bytes('7400 5842'))) after.set(bytes('D446'), i + 2)
    if (is(after, i, bytes('4CDF 003C'))) after.set(bytes('4CDF 007C'), i)
  }
  return Uint8Array.from([...before, ...FOUR_BASE, ...after])
}

// With fights 4 on 4, a fighter hurt in the fight counts until their time has run out, as in InProgress_ap (FOUR_COUNT):
// the count's btst #4,tmpdst(a2,d0.w) / bne.s becomes move.w tmpdst(a2,d0.w),d2 / lsl.w #5,d2 (the seconds alone) /
// beq.s. Without it, a fighter hurt while a teammate was in the box left their team's opponents a skater short (Match
// Viewer). NHL '95's fights hurt no one, and the SNES's hurt fighters have no such mark.
const withHurt = (code: Uint8Array): Uint8Array => {
  const out = code.slice()
  for (let at = 0; at + 8 <= out.length; at += 2) if (is(out, at, bytes('0832 0004 0066 6608'))) out.set(bytes('3432 0066 EB4A 6708'), at)
  return out
}

const OT3_PARTS = (choice: Exclude<ThreeOnThree, 'off'>, floor: boolean, hurt: boolean): [Hook, Uint8Array][] => {
  const season = choice === 'season' || choice === 'season4'
  const count = (three: Uint8Array) => {
    const code = choice === 'season4' || choice === 'all4' ? fourOnFour(three) : three
    return hurt ? withHurt(code) : code
  }
  const parts: [Hook, Uint8Array][] = [
    ...OT3_PRIO_HOOKS.map((hook): [Hook, Uint8Array] => [hook, season ? OT3_PRIO_SEASON : OT3_PRIO_ALL]),
    [OT3_RECOUNT_HOOK, count(season ? OT3_RECOUNT_SEASON : OT3_RECOUNT_ALL)],
    [OT3_START_HOOK, count(season ? OT3_START_SEASON : OT3_START_ALL)],
    [OT3_FACEOFF_HOOK, season ? OT3_FACEOFF_SEASON : OT3_FACEOFF_ALL],
    [OT3_BOX_HOOK, season ? OT3_BOX_SEASON : OT3_BOX_ALL],
    [OT3_PERS_HOOK, season ? OT3_PERS_SEASON : OT3_PERS_ALL],
  ]
  return floor ? parts.map(([from, code]): [Hook, Uint8Array] => [from, withFloor(code)]) : parts
}
const OT3_VARIANTS = (['season', 'all', 'season4', 'all4'] as const).flatMap((choice) =>
  [false, true].flatMap((floor) => [false, true].map((hurt) => ({ choice, floor, parts: OT3_PARTS(choice, floor, hurt) }))),
)
// Which 3 on 3 or 4 on 4 overtime is in, with or without the short-handed lineup fix's changes and the hurt fighters'.
function ot3State(rom: Uint8Array): { choice: Exclude<ThreeOnThree, 'off'>; floor: boolean } | undefined {
  return OT3_VARIANTS.find(({ parts }) => parts.every(([from, code]) => hooked(rom, from, code) !== null))
}
const threeOnThree = {
  detect(rom: Uint8Array): ThreeOnThree | undefined {
    const plain = ([from]: [Hook, Uint8Array]) => is(rom, from.at, from.original) || (from === OT3_PERS_HOOK && is(rom, from.at, SKATERS_LOOP.hacked))
    return OT3_VARIANTS[0].parts.every(plain) ? 'off' : ot3State(rom)?.choice
  },
  remove(rom: Uint8Array): void {
    for (const { parts } of OT3_VARIANTS) {
      for (const [from, code] of parts) {
        const target = hooked(rom, from, code)
        if (target === null) continue
        erase(rom, target, code.length)
        rom.set(from.original, from.at)
      }
    }
  },
  // `floor`: with the short-handed lineup fix on; `hurt`: with fights 4 on 4.
  apply(work: Work, value: ThreeOnThree, floor: boolean, hurt: boolean): void {
    if (value === 'off') return
    for (const [from, code] of OT3_PARTS(value, floor, hurt)) hook(work, from, code)
  },
}

// ------------------------------------------------ B-checks with penalties off
// From the forum (CoachMac) and the disassembly (Match Viewer). In Bcheck,
// with penalties off and a person making the B-check, the trip works only
// after an extra roll (randomd0($20 + checker's Chk - target's Agl) reaching
// $18); everyone else goes straight to .checkdir. $13FDC is bne.w .checkdir,
// taken with penalties on, and $13FE6 beq.w .checkdir, taken when the checker
// is not a person. The forum swaps both, which with penalties on gives the
// computer's checker the roll; NOSE4Web's makes $13FDC bra.w, so that with
// penalties off B-checks play as they do with them on, and nothing else.
const BCHECK_SITES = [0x13fdc, 0x13fe6]
const BCHECK_BYTES: Record<BCheckPenaltiesOff, string[]> = {
  original: ['6600003A', '67000030'],
  asPenaltiesOn: ['6000003A', '67000030'],
  forum: ['6700003A', '66000030'],
}
const bCheckPenaltiesOff: Part<BCheckPenaltiesOff> = {
  detect: (rom) => (Object.keys(BCHECK_BYTES) as BCheckPenaltiesOff[]).find((value) => BCHECK_SITES.every((at, i) => is(rom, at, bytes(BCHECK_BYTES[value][i])))),
  remove: (rom) => BCHECK_SITES.forEach((at, i) => rom.set(bytes(BCHECK_BYTES.original[i]), at)),
  apply: (work, value) => BCHECK_SITES.forEach((at, i) => work.rom.set(bytes(BCHECK_BYTES[value][i]), at)),
}

// --------------------------------------------------------- goalie control delay
// From the forum (smozoma) and the disassembly (Match Viewer): holding B
// counts the pad's bholdtimer ($FFBF06 for pads 1 and 2, $FFBF08 for pads 3
// and 4) down from $11, and the eight places that set it all hold the start
// value: two move.w #$1111 resets, when the hold-reset timer runs out, and
// six move.b #$11. Pads 3 and 4 use the same code, with their timer swapped
// in. From 1 to $80: the count is subq.b #1 then bpl, so more than $80 would
// be negative at once and taken almost straight away.
const DELAY_WORDS = [0xad04, 0xad0a]
const DELAY_BYTES = [0xb12f, 0xb139, 0xb36d, 0xb377, 0xb39b, 0xb3c3]
const DELAY_WORD_LEAD = bytes('31FC')
const DELAY_BYTE_LEAD = bytes('11FC 00')
const goalieDelay: Part<number> = {
  detect(rom) {
    if (!DELAY_WORDS.every((at) => is(rom, at - 2, DELAY_WORD_LEAD)) || !DELAY_BYTES.every((at) => is(rom, at - 3, DELAY_BYTE_LEAD))) return undefined
    const values = [...DELAY_WORDS.flatMap((at) => [rom[at], rom[at + 1]]), ...DELAY_BYTES.map((at) => rom[at])]
    return values.every((value) => value === values[0]) && values[0] >= 1 && values[0] <= 0x80 ? values[0] : undefined
  },
  remove: (rom) => goalieDelay.apply({ rom }, NO_HACKS.goalieDelay),
  apply(work, value) {
    for (const at of DELAY_WORDS) work.rom.set([value, value], at)
    for (const at of DELAY_BYTES) work.rom[at] = value
  },
}

// ------------------------------------------------- Edit Lines for fewer skaters
// From smozoma's forum post and the disassembly (Match Viewer). With line
// changes off, Edit Lines draws and lets the cursor reach the five skaters'
// positions, and Team Rosters' line view lists them, even where a ROM leaves
// some empty, which shows stale data and can crash. For used positions that
// follow each other in LD, RD, LW, C, RW order, from position s, n of them:
// the cursor's first position (move.w #s at $82F2), its lowest and highest
// (cmp.w at $8374 and $837A), the first position drawn (addq.w #s,d4 at
// $8636), the number of rows less one ($879C), the roster view's first
// position ($8C6E) and rows less one (moveq at $8C76), the header labels
// ($86DC, every 6 bytes) and the row names ($191D2, every 4). The roster view
// takes a row off the penalty-kill lines (subq.w #1,d1 at $8C82), which have
// no RW: it is kept only where the ROM plays RW (with one row it would loop
// 65,536 times), else it becomes a NOP. With line changes on, Edit Lines takes
// each line's rows from LineIconPosTable (x, y and rows less one, 6 bytes a
// line, the counts at $87A2 to $87BA for the five full lines and $87C0 and
// $87C6 for the penalty kill's four), which are fitted too; left at 5 and 4
// the editor crashed there (Match Viewer, in the game). The earlier version,
// smozoma's for 2 on 2 and NOSE4Web's first, fitted neither; a ROM with it is
// recognised, and given these when its hacks are next applied.
const POSITION_LABELS = ['LD', 'RD', 'LW', 'C ', 'RW']
const ROW_NAMES = ['LD', 'RD', 'LW', 'C\0', 'RW']
const ascii2 = (text: string) => [text.charCodeAt(0), text.charCodeAt(1)]

const FULL_LINE_COUNTS = [0x87a2, 0x87a8, 0x87ae, 0x87b4, 0x87ba]
const KILL_LINE_COUNTS = [0x87c0, 0x87c6]

function lineViewBytes(first: number, count: number, earlier = false): [number, number[]][] {
  const last = first + count - 1
  // The penalty kill's rows: the used positions up to C.
  const killRows = Math.max(1, Math.min(last, 4) - first + 1)
  const keepSubq = earlier ? count > 1 : last === 5 && count > 1
  const sites: [number, number[]][] = [
    [0x82f2, [0, first]],
    [0x8374, [0, first]],
    [0x837a, [0, first + count - 1]],
    [0x8636, [0x50 | (first << 1), 0x44]],
    [0x879c, [0, count - 1]],
    [0x8c6e, [0, first]],
    [0x8c76, [0x72, count - 1]],
    [0x8c82, keepSubq ? [0x53, 0x41] : [0x4e, 0x71]],
    ...FULL_LINE_COUNTS.map((at): [number, number[]] => [at, [0, earlier ? 4 : count - 1]]),
    ...KILL_LINE_COUNTS.map((at): [number, number[]] => [at, [0, earlier ? 3 : killRows - 1]]),
  ]
  POSITION_LABELS.forEach((_, i) => sites.push([0x86dc + i * 6, ascii2(i < count ? POSITION_LABELS[first - 1 + i] : '  ')]))
  ROW_NAMES.forEach((name, i) => sites.push([0x191d2 + i * 4, ascii2(i < count ? ROW_NAMES[first - 1 + i] : name)]))
  return sites
}

const fitsView = (first: number, count: number) => first >= 1 && count >= 1 && first + count - 1 <= 5
const viewCode = (first: number, count: number) => (first === 1 && count === 5 ? 0 : first * 10 + count)

// With it, the way back from the box too (Match Viewer's bot games, 2026-12-16). A penalty takes a skater off only
// where the position it drops is played: tmap goes down by one, and SetPlList takes the positions priolist (G, LD, RD,
// C, LW, RW) gives the first tmap of. In 2 on 2 (LW, C) the first penalty drops RW, which no one plays, so the team
// stays at two. But releasepl, the served player's way back, puts them on at once at the position for the old tmap
// (RW), and the team had three until the next whistle (3 on 2, 2 on 1 in 1 on 1, 4 on 3 in 3 on 3). Its clr.w
// position(a3) / move.b 0(a0,d1.w),position+1(a3) at $12A10 becomes jsr / nops to code that puts them on only where
// the team's first line in RAM (tmlines, $16A: line 1 or Sc1, which a ROM for five skaters always fills) has a player
// at that position; else it drops the return and leaves as releasepl does (tmap already up by one, as the original),
// and the player waits on the bench for the next whistle:
//   moveq #0,d2 / move.b 0(a0,d1.w),d2 / lea tmlines(a2),a1 / tst.b 0(a1,d2.w) / beq.s .no / clr.w position(a3) /
//   move.b d2,position+1(a3) / rts / .no addq.l #4,sp / movem.l (sp)+,d0-d3/a0-a3 / rts
// 3 on 3 overtime gives releasepl its own priolist ($12A00), which this takes as it is.
const FEWER_RELEASE_HOOK: Hook = { at: 0x12a10, original: bytes('426B 0034 1770 1000 0035') }
export const FEWER_RELEASE_CODE = bytes('7400 1430 1000 43EA 016A 4A31 2000 670A 426B 0034 1742 0035 4E75 588F 4CDF 0F0F 4E75')
// The shootout's shooters (Shootout mode and the season shootout): InitShooters ($FC570) fills the list (homeshooters
// $D57A or awayshooters: RW, C, LW, RD, LD, G) from the team data's first line, an empty place as -1, and NextShooter
// sent a -1 to setplayer, an address error at $15B9E (Match Viewer, 2026-12-16, every fewer-skater build). Its
// dbf d0,.loop / rts at $FC5A8 becomes jsr to code that goes on with the loop, then moves the skaters' entries that
// hold a player to the front and repeats them over the rest (1 on 1: the centre every time; 3 on 3: C, LW, RD, C, LW):
//   addq.l #4,sp / dbf d0,.more / moveq #0,d0 / moveq #0,d1 / .c tst.w 0(a0,d0.w) / bmi.s .n /
//   move.w 0(a0,d0.w),0(a0,d1.w) / addq.w #2,d1 / .n addq.w #2,d0 / cmpi.w #10,d0 / blt.s .c / tst.w d1 / beq.s .x /
//   move.w d1,d0 / .f cmpi.w #10,d0 / bge.s .x / lea 0(a0,d0.w),a1 / suba.w d1,a1 / move.w (a1),0(a0,d0.w) /
//   addq.w #2,d0 / bra.s .f / .x rts / .more jmp $FC5A0
// And the shootout's goalie: NextShooter takes the defending goalie to be the team's last object (BA_Goalie_SCnum 5 or
// 11), where setpersonel puts them with five skaters; with fewer it fills the objects from the first, so the goalie is
// in an earlier one (1 on 1: 1 or 7), and SetupPenaltyShot sent the empty last object's newpnum $FF to setplayer, the
// address error at $15B9E (Match Viewer, 2026-12-17, after the list fix; Shootout mode too). SetupPenaltyShot's loop
// start, move.w SCnum(a3),d0 / cmp.w (BA_Sktr_SCnum).w,d0 at $15936 (just past penaltyShotFixes' hook), becomes
// jsr / nop to code that, on the loop's first pass in a shootout (gmode2 bit 0), makes the object of this team with
// newpos 0 (the goalie setpersonel just asked for) BA_Goalie_SCnum when it is the defending team; then the two
// instructions, their flags kept through the rts. With five skaters it finds the last object, as before:
//   cmpi.w #5,d4 / bne.s .go / btst #0,(gmode2).w / beq.s .go / movem.l d4/a3,-(sp) / .l tst.b newpos(a3) / bne.s .n /
//   move.w SCnum(a3),d0 / move.w (BA_Goalie_SCnum).w,d1 / moveq #6,d2 / cmp.w d2,d0 / scc d3 / cmp.w d2,d1 / scc d5 /
//   cmp.b d3,d5 / bne.s .d / move.w d0,(BA_Goalie_SCnum).w / bra.s .d / .n adda.w #$80,a3 / dbf d4,.l /
//   .d movem.l (sp)+,d4/a3 / .go move.w SCnum(a3),d0 / cmp.w (BA_Sktr_SCnum).w,d0 / rts
const FEWER_GOALIE_HOOK: Hook = { at: 0x15936, original: bytes('302B 0052 B078 D406') }
export const FEWER_GOALIE_CODE = bytes(
  '0C44 0005 663A 0838 0000 C2FA 6732 48E7 0810 4A2B 0060 661C 302B 0052 3238 D408 7406 B042 54C3 B242 54C5 BA03 660E 31C0 D408 6008 D6FC 0080 51CC FFD8 4CDF 0810 302B 0052 B078 D406 4E75',
)
const FEWER_SHOOTERS_HOOK: Hook = { at: 0xfc5a8, original: bytes('51C8 FFF6 4E75') }
export const FEWER_SHOOTERS_CODE = bytes(
  '588F 51C8 0038 7000 7200 4A70 0000 6B08 31B0 0000 1000 5441 5440 0C40 000A 6DEA 4A41 6716 3001 0C40 000A 6C0E 43F0 0000 92C1 3191 0000 5440 60EC 4E75 4EF9 000F C5A0',
)

const FEWER_HOOKS = [
  [FEWER_RELEASE_HOOK, FEWER_RELEASE_CODE],
  [FEWER_SHOOTERS_HOOK, FEWER_SHOOTERS_CODE],
  [FEWER_GOALIE_HOOK, FEWER_GOALIE_CODE],
] as const

// Whether this ROM has Edit Lines for fewer skaters from before the way back from the box and the shootout fixes
// (2026-12-16): it reads as on, and they go in whenever the hacks are applied.
export const fewerSkaterLinesOutdated = (rom: Uint8Array): boolean =>
  !!fewerSkaterLines.detect(rom) && FEWER_HOOKS.some(([from]) => is(rom, from.at, from.original))

const fewerSkaterLines: Part<number> = {
  // The way back from the box goes with the Edit Lines bytes; a ROM fitted before it had it is given it when its hacks
  // are next applied.
  detect(rom) {
    const first = rom[0x82f3]
    const count = rom[0x879d] + 1
    if (!fitsView(first, count)) return undefined
    const holds = (earlier: boolean) => lineViewBytes(first, count, earlier).every(([at, bytes]) => bytes.every((byte, i) => rom[at + i] === byte))
    return holds(false) || holds(true) ? viewCode(first, count) : undefined
  },
  remove(rom) {
    lineViewBytes(1, 5).forEach(([at, bytes]) => rom.set(bytes, at))
    for (const [from, code] of FEWER_HOOKS) {
      const target = hooked(rom, from, code)
      if (target === null) continue
      erase(rom, target, code.length)
      rom.set(from.original, from.at)
    }
  },
  apply(work, value) {
    if (value === 0) return
    const [first, count] = [Math.floor(value / 10), value % 10]
    if (!fitsView(first, count)) throw new HackError('Edit Lines can only be fitted to positions that follow each other.')
    lineViewBytes(first, count).forEach(([at, bytes]) => work.rom.set(bytes, at))
    for (const [from, code] of FEWER_HOOKS) if (is(work.rom, from.at, from.original)) hook(work, from, code)
  },
}

// The value that fits Edit Lines to the skaters' positions a ROM uses on its
// first line, from the line positions it leaves empty on every team; 0 where
// it uses all five, null where the used ones do not follow each other.
export function fewerSkaterLinesFor(empty: boolean[] | undefined): number | null {
  const used = [1, 2, 3, 4, 5].filter((slot) => !empty?.[slot])
  if (used.length === 0) return null
  const [first, count] = [used[0], used.length]
  if (used.some((slot, i) => slot !== first + i)) return null
  return viewCode(first, count)
}

// The positions a value fits Edit Lines to, as the game names them.
export function fewerSkaterLinesText(value: number): string {
  if (value === 0) return 'LD, RD, LW, C and RW'
  const [first, count] = [Math.floor(value / 10), value % 10]
  const names = POSITION_LABELS.slice(first - 1, first - 1 + count).map((label) => label.trim())
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// -------------------------------------------------------------- intro waits
// The EA Sports screen ($17AAC) and the High Score and Mark Lesser screen
// ($FEE2C) each wait for (n + 1) x 4 frames, n = 80 in the original game, so
// about 5.4 seconds; a button skips either. The count borrows the random
// seed's first word but always ends, so any value is safe (Match Viewer).
const introWait = numberPart([site(0x17aac, '31FC'), site(0xfee2c, '31FC')], NO_HACKS.introWait)

// ------------------------------------------------------------ puck friction
// moveq #9,d2 at $AC1C: anything with its deceleration-off flag on the ice
// loses 1/512 of its speed a frame (a skater, moveq #6 at $AC10, 1/64): the
// puck always, a player receiving a pass, and a skater with the runaway-speed
// bug. Nothing else reads it, and there is no friction in the air (Match
// Viewer). From chaos's forum post, play-tested there.
const FRICTION_AT = 0xac1c
const puckFriction: Part<number> = {
  detect: (rom) => (rom[FRICTION_AT] === 0x74 && rom[FRICTION_AT + 1] >= 1 && rom[FRICTION_AT + 1] <= 12 ? rom[FRICTION_AT + 1] : undefined),
  remove: (rom) => void (rom[FRICTION_AT + 1] = NO_HACKS.puckFriction),
  apply: (work, value) => void (work.rom[FRICTION_AT + 1] = value),
}

// ------------------------------------------------------------- penalty time
// penalty94's .Sa, sending a player to the box: ext.w d2 (their penalty's
// minutes, from the penalty table); mulu.w #$3C,d2; bset #$D,d2: the box
// time, in seconds of the game clock, is the minutes times 60. This is the
// only place minutes become time. The minutes themselves still go into the
// penalty minutes statistics, and the 5-minute test for coincidental majors
// reads them, not the time. The time word keeps flags from bit 12 up, so a
// penalty must stay under 4096 seconds: with up to 255 seconds a minute, any
// penalty of 16 minutes or less does.
const PENALTY_TIME_AT = 0x1230c
const penaltySeconds: Part<number> = {
  detect(rom) {
    if (!is(rom, PENALTY_TIME_AT, bytes('4882 C4FC')) || !is(rom, PENALTY_TIME_AT + 6, bytes('08C2 000D'))) return undefined
    const value = readU16(rom, PENALTY_TIME_AT + 4)
    return value >= 1 && value <= 255 ? value : undefined
  },
  remove: (rom) => writeU16(rom, PENALTY_TIME_AT + 4, NO_HACKS.penaltySeconds),
  apply: (work, value) => writeU16(work.rom, PENALTY_TIME_AT + 4, value),
}

// ------------------------------------------------ the injured out of the shootout
// For the shootout of a tied regular-season game (seasonTies' shootouts): a
// skater out for the game takes no attempt. NextShooter takes each turn's
// shooter from the team's list (homeshooters or awayshooters, a0; 5 words,
// homeshootnum the index, x2 in d0): move.w 0(a0,d0.w),(BA_Skater_Offset).w
// at $FC504 becomes jsr to code that, while the season shootout's mark is set
// ($FFF082, with gsp 3, as Shootout mode has gsp 0), steps d0 on through the
// five (wrapping) past each listed player out for the game in the team structs
// saved when the shootout began ($FFF084, tmpdst at +$66, the visitors' at
// +$364): $FFFC (an injury for the game), or a positive word with $1000 set
// (Match Viewer: chaos's fight injury, $112C, then the major over it, $5xxx,
// and $1000 when it is served; the original code never sets $1000 itself).
// With all five out, the listed player. Outside the season shootout, as the
// original.
const SHOOTOUT_INJURY_HOOK: Hook = { at: 0xfc504, original: bytes('31F0 0000 D40A') }
const SHOOTOUT_INJURY_CODE = bytes('4A38 F082 6756 0C78 0003 C466 664E 48E7 7040 43F8 F0EA B1FC FFFF D588 6604 43E9 0364 7604 3400 3230 0000 D241 3231 1000 0C41 FFFC 670A 4A41 6F16 0801 000C 6710 5440 0C40 000A 6D02 7000 51CB FFDA 3002 31F0 0000 D40A 4CDF 020E 4E75 31F0 0000 D40A 4E75')
const shootoutInjuries: Part<boolean> = {
  detect: (rom) => (is(rom, SHOOTOUT_INJURY_HOOK.at, SHOOTOUT_INJURY_HOOK.original) ? false : hooked(rom, SHOOTOUT_INJURY_HOOK, SHOOTOUT_INJURY_CODE) !== null ? true : undefined),
  remove(rom) {
    const target = hooked(rom, SHOOTOUT_INJURY_HOOK, SHOOTOUT_INJURY_CODE)
    if (target === null) return
    erase(rom, target, SHOOTOUT_INJURY_CODE.length)
    rom.set(SHOOTOUT_INJURY_HOOK.original, SHOOTOUT_INJURY_HOOK.at)
  },
  apply: (work, value) => void (value && hook(work, SHOOTOUT_INJURY_HOOK, SHOOTOUT_INJURY_CODE)),
}

// ----------------------------------------------------- time on ice in Player Stats
// The game counts each player's time on ice (a word per roster place at $136
// of the team struct, a second for each second of the clock they are on the ice)
// but never shows it. This adds a Time On Ice page to Player Stats, as
// McMarkis's SNES builds have one: right past Penalty Minutes (game stats only,
// not playoff stats), sorted by it, each row G, A, Pts and TOI as m:ss, the
// other pages as they were. Five hooks: the column bounds (.col: -1 to 5 for
// game stats, as before to 4 for playoffs), the sort title (string 6 of its own,
// and Penalty Minutes' closed with "]" in game stats), the column headers (on the new
// page SOG and PIM give way to TOI), GetStatColumn (column 5 is the time on
// ice, the goalies' too) and the row's number (from SOG on, the time).
const TOI_HOOKS: Record<'col' | 'title' | 'head' | 'get' | 'row', Hook> = {
  col: { at: 0x9556, original: bytes('B07C FFFF 6DF0 B07C 0004 6EEA') },
  title: { at: 0x968a, original: bytes('43FA 02B6 7001 D078 D5AC 4EB9 0001 3508') },
  head: { at: 0x9658, original: bytes('4EB9 0001 1A48') },
  get: { at: 0x9878, original: bytes('3400 301F B042') },
  row: { at: 0x97ce, original: bytes('7204 4EB9 0001 1D3A') },
}
const TOI_CODES: Record<keyof typeof TOI_HOOKS, Uint8Array> = {
  col: bytes('0C40 FFFF 6D14 4A47 6608 0C40 0005 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C'),
  title: bytes('43F9 0000 9942 7001 D078 D5AC 0C78 0005 D5AC 6606 43FA 0028 7000 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0022 7000 4EB9 0001 3508 4E75 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020 0004 005D'),
  head: bytes('0C78 0005 D5AC 6624 0C43 0003 6D1E 6618 31FC C000 B02C 2F09 43FA 0018 4EB9 0001 1A48 225F D2D1 4E75 D2D1 4E75 4EF9 0001 1A48 000A 2020 2020 2054 4F49'),
  get: bytes('3400 302F 0004 2F57 0002 548F 0C41 0005 661A 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75'),
  row: bytes('0C78 0005 D5AC 6632 0C45 0003 6D2C 4240 1014 7205 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 000E 7A04 4E75 7204 4EF9 0001 1D3A 0002'),
}
const TOI_KEYS = Object.keys(TOI_HOOKS) as (keyof typeof TOI_HOOKS)[]
// GetStatColumn's time is at most 99:59 (5999 s), as the SNES counts it: past it the clock printer shows ":0:00"
// (Match Viewer), which a game with the extra period length's 99-minute overtime could reach. NOSE4Web's first
// version had no cap: recognised, and replaced when the hacks are next applied.
const TOI_FIRST_GET = bytes('3400 302F 0004 2F57 0002 548F 0C41 0005 6610 3400 D442 0642 0136 3432 2000 588F 4E75 B042 4E75')
// Where a part's code is, in this version or the first, and how long it is.
function toiCode(rom: Uint8Array, key: keyof typeof TOI_HOOKS): { at: number; length: number } | null {
  for (const code of key === 'get' ? [TOI_CODES.get, TOI_FIRST_GET] : [TOI_CODES[key]]) {
    const at = hooked(rom, TOI_HOOKS[key], code)
    if (at !== null) return { at, length: code.length }
  }
  return null
}
// The title hook prints the title itself (Fprintsmall), then, on Penalty Minutes (or the bodycheck counts' Checks
// For) in game stats only (d7 = 0), a "]" over its last letter, a page following.
// NOSE4Web's first version (13 November 2026) hooked only the title's lea / moveq and put the "]" in the title's text
// ($99C5), so it showed in Playoff Stats too (Match Viewer): recognised, and replaced when the hack is applied again.
const TOI_EARLIER_TITLE: Hook = { at: 0x968a, original: bytes('43FA 02B6 7001') }
const TOI_EARLIER_TITLE_CODE = bytes('43F9 0000 9942 7001 0C78 0005 D5AC 6606 43FA 0006 70FB 4E75 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020')
const TOI_EARLIER_BRACKET = { at: 0x99c5, original: 0x20, hacked: 0x5d }
const toiEarlier = (rom: Uint8Array) =>
  TOI_KEYS.every((key) => key === 'title' || toiCode(rom, key) !== null) &&
  hooked(rom, TOI_EARLIER_TITLE, TOI_EARLIER_TITLE_CODE) !== null &&
  rom[TOI_EARLIER_BRACKET.at] === TOI_EARLIER_BRACKET.hacked
const timeOnIce: Part<boolean> = {
  detect(rom) {
    const pages = gpPages(rom)
    // The giveaway or blocked shots pages without the counting code the editor knows: left alone, as those are.
    if (pages) return (!pages.gv || gtBase(rom) !== null) && (!pages.blk || blkIn(rom) !== null) ? pages.toi : undefined
    if (TOI_KEYS.every((key) => is(rom, TOI_HOOKS[key].at, TOI_HOOKS[key].original))) return false
    if (TOI_KEYS.every((key) => toiCode(rom, key) !== null)) return true
    return toiEarlier(rom) ? true : undefined
  },
  remove(rom) {
    removePages(rom)
    if (toiEarlier(rom)) {
      const title = hooked(rom, TOI_EARLIER_TITLE, TOI_EARLIER_TITLE_CODE)!
      erase(rom, title, TOI_EARLIER_TITLE_CODE.length)
      rom.set(TOI_EARLIER_TITLE.original, TOI_EARLIER_TITLE.at)
      rom[TOI_EARLIER_BRACKET.at] = TOI_EARLIER_BRACKET.original
    }
    for (const key of TOI_KEYS) {
      const code = toiCode(rom, key)
      if (code === null) continue
      erase(rom, code.at, code.length)
      rom.set(TOI_HOOKS[key].original, TOI_HOOKS[key].at)
    }
  },
  apply(work, value) {
    if (value) for (const key of TOI_KEYS) hook(work, TOI_HOOKS[key], TOI_CODES[key])
  },
}

// ------------------------------------------------------------ NHL shootout
// Today's NHL shootout: three rounds, then sudden death, and over as soon as
// one team cannot catch up (the game plays five rounds and never ends early).
// NextShooter's test after each attempt (btst #0,shootoutteam+1 / beq .switch
// / cmpi #5,shootoutround / blt .switch / home goals = away goals / beq .switch,
// 32 bytes at $FC51A) becomes jsr to code that says whether it is over (Z
// clear), then beq.w .switch and nops; over, the game's own bset / jsr
// EndShootout follows. The home team shoots first. After its shot in round r
// (3 or less) it is over when home leads by more than the visitors' shots left
// (4 - r) or trails by more than its own (3 - r); after the visitors' shot,
// when either leads by more than 3 - r (none past round 3: sudden death). For
// the season shootout and the main menu's Shootout mode alike.
const NHL_SHOOTOUT_AT = 0xfc51a
const NHL_SHOOTOUT_ORIGINAL = bytes('0838 0000 D595 6700 0028 0C78 0005 D578 6D00 001E 3038 D574 B078 D576 6700 0012')
export const NHL_SHOOTOUT_CODE = bytes('3238 D578 7403 9441 3038 D574 9078 D576 0838 0000 D595 6616 4A42 6B22 3602 5243 B043 6E1E 3602 4443 B043 6D16 6010 4A42 6A02 7400 B042 6E0A 4442 B042 6D04 B040 4E75 7201 4E75')
const nhlShootout: Part<boolean> = {
  detect(rom) {
    if (is(rom, NHL_SHOOTOUT_AT, NHL_SHOOTOUT_ORIGINAL)) return false
    if (readU16(rom, NHL_SHOOTOUT_AT) !== OP_JSR || !is(rom, NHL_SHOOTOUT_AT + 6, bytes('6700 0028'))) return undefined
    for (let o = 10; o < 32; o += 2) if (readU16(rom, NHL_SHOOTOUT_AT + o) !== OP_NOP) return undefined
    const target = readU32(rom, NHL_SHOOTOUT_AT + 2)
    return target + NHL_SHOOTOUT_CODE.length <= rom.length && is(rom, target, NHL_SHOOTOUT_CODE) ? true : undefined
  },
  remove(rom) {
    if (nhlShootout.detect(rom) !== true) return
    erase(rom, readU32(rom, NHL_SHOOTOUT_AT + 2), NHL_SHOOTOUT_CODE.length)
    rom.set(NHL_SHOOTOUT_ORIGINAL, NHL_SHOOTOUT_AT)
  },
  apply(work, value) {
    if (!value) return
    const target = place(work, NHL_SHOOTOUT_CODE)
    writeU16(work.rom, NHL_SHOOTOUT_AT, OP_JSR)
    writeU32(work.rom, NHL_SHOOTOUT_AT + 2, target)
    work.rom.set(bytes('6700 0028'), NHL_SHOOTOUT_AT + 6)
    for (let o = 10; o < 32; o += 2) writeU16(work.rom, NHL_SHOOTOUT_AT + o, OP_NOP)
  },
}

// ---------------------------------------------------------------- choppy ice
// The ice wears through each period: the puck slows a little more as the
// period goes on, up to a quarter more at its end, and is back to fresh ice
// after each intermission. updateplayers slows everything on the ice by its
// speed >> d2 a frame (at least 1), in X and Y; the puck always glides (pfdoff,
// d2 = 9, or the Puck friction option's). Those 40 bytes ($AC1E) become jsr /
// nops to code that does the same, and for the puck (SCnum 14) adds that slowing
// times L / 16, L the quarters of the period gone (0 to 4, from PerTimeTotal and
// gameclock, overtime included), rounded by the low bits of its X position's
// fraction so that on average it is exact (and the game's random numbers are not
// touched). Skaters are as before. From Match Viewer's reading of the code.
const CHOPPY_HOOK: Hook = { at: 0xac1e, original: bytes('302B 0028 6700 000E E460 6600 0004 7001 916B 0028 302B 002A 6700 000E E460 6600 0004 7001 916B 002A') }
const CHOPPY_CODE = bytes('48E7 5400 7600 0C6B 000E 0052 6622 3238 C46C 671C 3A01 9A78 C468 6F14 E545 0285 0000 FFFF 8AC1 3605 0C43 0004 6302 7604 302B 0028 672C E460 6602 7001 4A43 671E 3200 6A02 4441 C2C3 7A00 1A2B 0003 0245 000F D245 E849 4A40 6A02 4441 D041 916B 0028 302B 002A 672C E460 6602 7001 4A43 671E 3200 6A02 4441 C2C3 7A00 1A2B 0003 0245 000F D245 E849 4A40 6A02 4441 D041 916B 002A 4CDF 002A 4E75')
const choppyIce: Part<boolean> = {
  detect: (rom) => (is(rom, CHOPPY_HOOK.at, CHOPPY_HOOK.original) ? false : hooked(rom, CHOPPY_HOOK, CHOPPY_CODE) !== null ? true : undefined),
  remove(rom) {
    const target = hooked(rom, CHOPPY_HOOK, CHOPPY_CODE)
    if (target === null) return
    erase(rom, target, CHOPPY_CODE.length)
    rom.set(CHOPPY_HOOK.original, CHOPPY_HOOK.at)
  },
  apply: (work, value) => void (value && hook(work, CHOPPY_HOOK, CHOPPY_CODE)),
}

// ------------------------------------------------------------- no flip passes
// The user's request (2026-12-17): no flips at all. A carrier's A (let go, or held 15 frames; holdALines's too) sets
// sflags5 bit 3, the flip, and goes to setpassmode; dopass then sees the bit (bclr #3,(sflags5).w / beq.w .noot,
// $BC7E) and lifts the puck to a one-timer target (OneTimerTarget / OneTimerPass, onetimerheight $12 or $3A) instead
// of the ordinary pass. The computer sets it to clear the puck ($E2D4, then jmp dopass). setpassmode's first
// instruction (move.w facedir(a3),(passdir).w, $BC06) becomes jsr to code (docs/asm/noflip68k.asm) that, for a person's
// carrier (pflags bit 3) with the flip set, clears it and leaves setpassmode: no pass, the puck kept; A held still opens
// the line change box (SetLCmode). B's passes, A without the puck (hook, hold) and the computer's clears are as before.
// The first version (2026-12-17) also made dopass's beq.w a bra.w, so the computer's clears were ordinary passes; but
// the computer sets no passdir for a clear, and 19 of 28 went more than 45 degrees off up-ice, against 2 in the
// original game (Match Viewer, 2026-12-18). It reads as on, and is replaced when the hacks are next applied.
const NO_FLIP_HOOK: Hook = { at: 0xbc06, original: bytes('31EB 0054 BEDC') }
// The pad's A count (aholdtimer, $D41E / $D41F by d4) is set to $80 there: A held with the count at 0 came back to
// setpassmode every frame, so picking the A row with A held brought the box straight back (Match Viewer, 2026-12-17);
// now it can open again only after about 2 seconds more of holding, or at a new press.
export const NO_FLIP_CODE = bytes('0838 0003 C2F6 6724 082B 0003 0062 671C 08B8 0003 C2F6 4A44 6608 11FC 0080 D41E 6006 11FC 0080 D41F 588F 4E75 31EB 0054 BEDC 4E75')
const NO_FLIP_PASS_AT = 0xbc84
const noFlips = noFlipsPart(NO_FLIP_HOOK, NO_FLIP_CODE, NO_FLIP_PASS_AT)
// Whether this ROM has the first version, which changed the computer's clears too.
export const noFlipsOutdated = (rom: Uint8Array): boolean => noFlips.detect(rom) === true && noFlipPass(NO_FLIP_PASS_AT).detect(rom) === true

// dopass's beq.w .noot, a bra.w in the first version.
export function noFlipPass(at: number): Part<boolean> {
  return switchPart(at, bytes('6700 0028'), bytes('6000 0028'))
}

// The hook, with dopass's branch as the first version had it or as the game has it; only the hook goes in. NHL '95's too.
export function noFlipsPart(from: Hook, code: Uint8Array, passAt: number, placeCode: (work: Work, code: Uint8Array) => number = place): Part<boolean> {
  const pass = noFlipPass(passAt)
  const now = hookedFix(from, code, [], placeCode)
  return {
    detect(rom) {
      const first = pass.detect(rom)
      const on = now.detect(rom)
      return first === undefined || (first && !on) ? undefined : on
    },
    remove(rom) {
      now.remove(rom)
      if (pass.detect(rom) === true) pass.remove(rom)
    },
    apply: now.apply,
  }
}

// --------------------------------------------------------------- clutch time
// In the last 2:00 of the third period (gsp 2, not overtime), with the score
// within a goal, everyone on the ice plays half a rating point better: +3 (of
// 0-30, 5 to a point) to every working rating but aggression. setplayer builds
// the working ratings, each through AttributeCalc (roster value x 5 plus hot /
// cold, clamped to 0-30), at every faceoff for both teams, at a change on the
// fly and on leaving the box; so AttributeCalc's end (andi.w #$FF,d3 / movem /
// rts, $F713A) becomes jmp to code that adds it there, capped at 30, before the
// bonuses, clamps and the inversion of aioff / aidef. Aggression (attribute
// $F: setplayer puts the number in TempWord2, $BF14) is left out. NOSE4Web's
// first version read $D6CC instead, so it boosted aggression too (Match
// Viewer): recognised, and replaced when the hacks are next applied. A goal or whistle that ends or starts it is
// picked up by the next faceoff's rebuild. The clock reaching 2:00 in play is
// the one gap: the clock's tick (subq.w #1,gameclock / cmpi.w #61, $15DFA, in
// the vblank interrupt, which saves every register) becomes jsr / nops to code
// that, at 2:00 in a close third, adds the +3 to the 12 players' stored
// ratings (the 128-byte structs at $FFB04A) but aioff and aidef (stored
// inverted: the next rebuild has them). From Match Viewer's reading.
const CLUTCH_CALC_AT = 0xf713a
const CLUTCH_CALC_ORIGINAL = bytes('0243 00FF 4CDF 0207 4E75')
const CLUTCH_CALC_CODE = bytes('0243 00FF 0C78 000F BF14 672C 0C78 0002 C466 6624 0C78 0078 C468 621C 3038 C6DA 9078 CA3E 6A02 4440 0C40 0001 620A 5643 0C43 001E 6302 761E 4CDF 0207 4E75')
const CLUTCH_CALC_EARLIER = CLUTCH_CALC_CODE.slice()
CLUTCH_CALC_EARLIER.set([0xd6, 0xcc], 8)
const CLUTCH_TICK: Hook = { at: 0x15dfa, original: bytes('5378 C468 0C78 003D C468') }
const CLUTCH_TICK_CODE = bytes('5378 C468 0C78 0078 C468 664E 0C78 0002 C466 6646 0C78 0078 C468 623E 3038 C6DA 9078 CA3E 6A02 4440 0C40 0001 622C 41F8 B04A 720B 43FA 002C 7408 3019 1630 0000 5603 0C03 001E 6302 761E 1183 0000 51CA FFEA 41E8 0080 51C9 FFDC 0C78 003D C468 4E75 0068 0069 006C 006D 006E 0070 0071 0072 0075')
const clutchTime: Part<boolean> = {
  detect(rom) {
    const calcIn = readU16(rom, CLUTCH_CALC_AT) === 0x4ef9 && readU16(rom, CLUTCH_CALC_AT + 6) === OP_NOP && readU16(rom, CLUTCH_CALC_AT + 8) === OP_NOP
    const calcTarget = calcIn ? readU32(rom, CLUTCH_CALC_AT + 2) : -1
    const calcOk = calcIn && calcTarget + CLUTCH_CALC_CODE.length <= rom.length && (is(rom, calcTarget, CLUTCH_CALC_CODE) || is(rom, calcTarget, CLUTCH_CALC_EARLIER))
    const tickOk = hooked(rom, CLUTCH_TICK, CLUTCH_TICK_CODE) !== null
    if (is(rom, CLUTCH_CALC_AT, CLUTCH_CALC_ORIGINAL) && is(rom, CLUTCH_TICK.at, CLUTCH_TICK.original)) return false
    return calcOk && tickOk ? true : undefined
  },
  remove(rom) {
    if (clutchTime.detect(rom) !== true) return
    erase(rom, readU32(rom, CLUTCH_CALC_AT + 2), CLUTCH_CALC_CODE.length)
    rom.set(CLUTCH_CALC_ORIGINAL, CLUTCH_CALC_AT)
    erase(rom, hooked(rom, CLUTCH_TICK, CLUTCH_TICK_CODE)!, CLUTCH_TICK_CODE.length)
    rom.set(CLUTCH_TICK.original, CLUTCH_TICK.at)
  },
  apply(work, value) {
    if (!value) return
    const target = place(work, CLUTCH_CALC_CODE)
    writeU16(work.rom, CLUTCH_CALC_AT, 0x4ef9)
    writeU32(work.rom, CLUTCH_CALC_AT + 2, target)
    writeU16(work.rom, CLUTCH_CALC_AT + 6, OP_NOP)
    writeU16(work.rom, CLUTCH_CALC_AT + 8, OP_NOP)
    hook(work, CLUTCH_TICK, CLUTCH_TICK_CODE)
  },
}

// -------------------------------------------------------- fighting penalty time
// How long a fight keeps each fighter in the box, in seconds of the game clock,
// whatever its minutes and the penalty time. penalty94's .Sa works out a
// penalty's box time (minutes x 60, bit 13 set) into d2, keeps bit 12 of an old
// time, and at .3 stores it: move.w d2,tmpdst(a2,d0.w); andi.w #$EFFF,d2
// ($1232C), then compares it with the other team's for coincidental penalties.
// That becomes jsr / nops to code that, for the fighting penalties (Penaltylist
// $26 and $28, the latter the winner's, which chaos's patch calls; the
// penalty is (a0), the PenBuf entry), puts the set time in d2's time bits,
// keeping its flags, then does the store and the andi. The penalty's minutes
// are as before (the statistics, and the minutes InProgress pairs as
// coincidental, fightpairing.ts), and both fighters get the same time, so they still match as
// coincidental. 0 is off. Under 4096 seconds, as the time word's flags start
// at bit 12.
const FIGHT_TIME_HOOK: Hook = { at: 0x1232c, original: bytes('3582 0066 0242 EFFF') }
const fightTimeCode = (seconds: number) =>
  bytes(`0C10 0026 6706 0C10 0028 6608 0242 3000 0042 ${(seconds & 0xfff).toString(16).padStart(4, '0')} 3582 0066 0242 EFFF 4E75`)
const fightSeconds: Part<number> = {
  detect(rom) {
    if (is(rom, FIGHT_TIME_HOOK.at, FIGHT_TIME_HOOK.original)) return 0
    if (readU16(rom, FIGHT_TIME_HOOK.at) !== OP_JSR) return undefined
    const target = readU32(rom, FIGHT_TIME_HOOK.at + 2)
    if (target + 30 > rom.length) return undefined
    const seconds = readU16(rom, target + 18)
    return seconds >= 1 && seconds < 0x1000 && hooked(rom, FIGHT_TIME_HOOK, fightTimeCode(seconds)) !== null ? seconds : undefined
  },
  remove(rom) {
    const seconds = fightSeconds.detect(rom)
    if (!seconds) return
    const target = hooked(rom, FIGHT_TIME_HOOK, fightTimeCode(seconds))!
    erase(rom, target, fightTimeCode(seconds).length)
    rom.set(FIGHT_TIME_HOOK.original, FIGHT_TIME_HOOK.at)
  },
  apply: (work, value) => void (value > 0 && hook(work, FIGHT_TIME_HOOK, fightTimeCode(value))),
}

// -------------------------------------------------------------- puck colours
// Frames 395 to 404, the puck and its flip, are one piece each: X, Y, tile,
// then the attribute word, whose high byte at $A1670 to $A16B8 (every 8)
// holds the flips and the palette, bits 5 and 6: the rink's colours (the
// original), the crowd's, the home team's or the visitors' (AdamCatalyst's
// forum post, the pieces placed by Match Viewer). The shadow is left alone.
const PUCK_ATTRIBUTES = Array.from({ length: 10 }, (_, i) => 0xa1670 + i * 8)
const PUCK_PALETTES: Record<PuckColours, number> = { rink: 0x00, crowd: 0x20, home: 0x40, away: 0x60 }
const PUCK_FLIPS = [0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x08, 0x08, 0x08, 0x08]
const puckColours: Part<PuckColours> = {
  detect(rom) {
    if (!PUCK_ATTRIBUTES.every((at, i) => (rom[at] & ~0x60) === PUCK_FLIPS[i])) return undefined
    const bits = rom[PUCK_ATTRIBUTES[0]] & 0x60
    if (!PUCK_ATTRIBUTES.every((at) => (rom[at] & 0x60) === bits)) return undefined
    return (Object.keys(PUCK_PALETTES) as PuckColours[]).find((key) => PUCK_PALETTES[key] === bits)
  },
  remove: (rom) => PUCK_ATTRIBUTES.forEach((at, i) => void (rom[at] = PUCK_FLIPS[i])),
  apply: (work, value) => PUCK_ATTRIBUTES.forEach((at, i) => void (work.rom[at] = PUCK_FLIPS[i] | PUCK_PALETTES[value])),
}

// --------------------------------------------------------------- net colours
// Frames 405 (the bottom net, 4 pieces) and 406 (the top net, 2 pieces) are
// the six pieces from $A16BA; each attribute word's high byte, $A16C0 to
// $A16E8 (every 8), holds the flips and the palette as the puck's do
// (clockwise's forum post moved them to the crowd's colours for red posts;
// the pieces placed by Match Viewer). Both nets take the same colours.
const NET_ATTRIBUTES = Array.from({ length: 6 }, (_, i) => 0xa16c0 + i * 8)
const NET_FLIPS = [0x00, 0x08, 0x00, 0x08, 0x00, 0x08]
const netColours: Part<PuckColours> = {
  detect(rom) {
    if (!NET_ATTRIBUTES.every((at, i) => (rom[at] & ~0x60) === NET_FLIPS[i])) return undefined
    const bits = rom[NET_ATTRIBUTES[0]] & 0x60
    if (!NET_ATTRIBUTES.every((at) => (rom[at] & 0x60) === bits)) return undefined
    return (Object.keys(PUCK_PALETTES) as PuckColours[]).find((key) => PUCK_PALETTES[key] === bits)
  },
  remove: (rom) => NET_ATTRIBUTES.forEach((at, i) => void (rom[at] = NET_FLIPS[i])),
  apply: (work, value) => NET_ATTRIBUTES.forEach((at, i) => void (work.rom[at] = NET_FLIPS[i] | PUCK_PALETTES[value])),
}

// ---------------------------------------------------------------- green fan
// Two tiles of the sideboards' tile map put back a fan's arm and leg, from
// tiles still in the ROM (kingraph's forum post): $BDEAE 0063 to 206A, and
// $BDEEE 006E to 2074. Several league ROMs have it.
const GREEN_FAN = [
  { at: 0xbdeae, original: bytes('0063'), hacked: bytes('206A') },
  { at: 0xbdeee, original: bytes('006E'), hacked: bytes('2074') },
]
// Ron Barr's pick (bug-free, a matter of taste). The matchup screen's
// CompareHotColdTotals sums each team's starters' hot and cold values, rolled
// afresh each game, and queues "Lately $ has been playing well" only when the
// two totals differ by $5E or more ($BD for "extremely"): cmp.w #$5E,d2 /
// blt .x. With 0 the line comes every game, naming the hotter team (the
// visitors on an exact tie, as awayhotter is set when the difference is not
// negative).
const barrPick = switchPart(0xf7360, bytes('B47C 005E'), bytes('B47C 0000'))
// Ron Barr's pick by a coin flip: the code before the threshold that sets
// awayhotter by the totals' difference (move.w #0,(awayhotter).w / tst.w d2 /
// bmi / move.w #1 ... / neg.w d2) becomes move.w #2,d0 / jsr randomd0 (0 or
// 1, the game's own random numbers) / move.w d0,(awayhotter).w / move.w
// #$5E,d2, so the threshold after always queues the line, never
// "extremely". It leaves barrPick's word alone, so either may be in.
const barrCoin = switchPart(
  0xf7342,
  bytes('31FC 0000 BF50 4A42 6B00 0008 31FC 0001 BF50 4A42 6A00 0004 4442'),
  bytes('303C 0002 4EB9 0001 1086 31C0 BF50 343C 005E 4E71 4E71 4E71 4E71'),
)

// No fans in the stands (Match Viewer, 2026-11-27, for the rink themes): showcrowd draws the penalty-box players,
// then the two crowd frames' sprites from move.b (Crowdframe).w,d0 ($16216); that becomes rts (it saves no
// registers), as the game itself skips the crowd in a reverse angle replay. The crowd's level and noise go on; the
// goal celebration's jumping fans and the side-on scoreboard's go too; the boxed players stay. A game with it plays
// out differently from one without after a few hundred frames (less work a frame, and some randomness is the beam's).
const NO_FANS_CROWD = switchPart(0x16216, bytes('1038 B89A'), bytes('4E75 B89A'))
// Version 2 (Match Viewer, 2026-11-29): the arena animations in the stands too (the hat throwers on a home hat trick,
// the man who bangs on the glass, the fans cheering and walking to their seats at faceoffs). AddArenaAnimSprite's
// `tst.w (arenaanim).w / bmi.w .x2` ($FD78A) becomes `cmpi.w #6,(arenaanim).w / blt.s $FD7EE` (an rts before it
// pushes anything): none and animations 0-5 draw nothing, 6 and 7 (the bench players standing up) still do. The
// animations still run, unseen, so the faceoff's wait ($10E frames for 0, 1, 2, 4 and 5) is as before. Version 1 had
// the crowd's only.
const NO_FANS_ARENA = switchPart(0xfd78a, bytes('4A78 D6B4 6B00 0108'), bytes('0C78 0006 D6B4 6D5C'))
export const noFansOutdated = (rom: Uint8Array): boolean => NO_FANS_CROWD.detect(rom) === true && NO_FANS_ARENA.detect(rom) === false
const noFans: Part<boolean> = {
  detect: (rom) => NO_FANS_CROWD.detect(rom),
  remove(rom) {
    NO_FANS_CROWD.remove(rom)
    if (NO_FANS_ARENA.detect(rom) === true) NO_FANS_ARENA.remove(rom)
  },
  apply(work, value) {
    NO_FANS_CROWD.apply(work, value)
    // Where the arena animations' code is the original game's.
    if (value && NO_FANS_ARENA.detect(work.rom) === false) NO_FANS_ARENA.apply(work, true)
  },
}

// No NHL shield, no NHLPA logo on the title screen (Match Viewer, 2026-11-29, each played from power-on against
// retail, alone and together with the lettering's): the blocks that draw them, the shield's from its jsr printz at
// $FF170 (1,1; $52DAA, d5 = 8) and the logo's at $FF19C ($19,1; $5338C, d5 = 0), each 44 bytes, skipped by bra.w as
// for the lettering. The images after take lower tile numbers; the slide-in, credits and timing are as before. The
// shield's d5 = 8 copies its palette line 3 only (filler); both draw in lines 0-1, the picture's colours. With the
// shield and the lettering both off, row 3 keeps the title picture's own (NOSE4Web's pictures have the lettering's
// colours there).
const noTitleShield = switchPart(0xff170, bytes('4EB9 0001 1B92 0006 BE01 0100 207C'), bytes('6000 002A 1B92 0006 BE01 0100 207C'))
const noTitleNhlpa = switchPart(0xff19c, bytes('4EB9 0001 1B92 0006 BE19 0100 207C'), bytes('6000 002A 1B92 0006 BE19 0100 207C'))

// The title credits' colours (a league's request, 2026-12-13): the credits print in the small font, loaded at $FF204
// (movea.l #SmallFontMap+8,a2; jsr DecompressGraphicsWithRemap) with its own colour table straight after the jsr, at
// $FF210: a nibble a font colour, 0D10 4567 89AB CDEF in the original. The font's colour 1 is a letter's body and 2
// its one-pixel edge (3 is unused, 0 see-through); the table gives them palette row 1's colours 13 ($000) and 1
// ($EEE), so the original credits are black letters edged in white. Each of the two nibbles may be any of row 1's
// colours (the edge 0 too: no edge). Other screens load the same font with tables of their own, so only the title's
// credits change. Many league ROMs have 0EF0 (row 1's 14 and 15). A title picture keeps the row 1 colours the table
// names (titlepicture.ts).
const CREDITS_AT = 0xff20a
const CREDITS_JSR = bytes('4EB9 0001 172C')
const CREDITS_REST = bytes('4567 89AB CDEF')
const creditsKnown = (rom: Uint8Array) =>
  is(rom, CREDITS_AT, CREDITS_JSR) && is(rom, CREDITS_AT + 8, CREDITS_REST) && (rom[CREDITS_AT + 6] & 0xf0) === 0 && (rom[CREDITS_AT + 7] & 0x0f) === 0
// The letters' colour, the low nibble at $FF210; the edge's, the high nibble at $FF211.
const creditNibble = (at: number, shift: number, original: number): Part<number> => ({
  detect: (rom) => (creditsKnown(rom) ? (rom[at] >> shift) & 15 : undefined),
  remove: (rom) => void (creditsKnown(rom) && (rom[at] = (rom[at] & ~(15 << shift)) | (original << shift))),
  apply: (work, value) => void (creditsKnown(work.rom) && (work.rom[at] = (work.rom[at] & ~(15 << shift)) | (value << shift))),
})
const creditColour = creditNibble(CREDITS_AT + 6, 0, 13)
const creditEdge = creditNibble(CREDITS_AT + 7, 4, 1)

// ------------------------------------------------------ line changes Off plays Sc1
// With line changes Off the game plays the team data's line 1 (NLC) all game: CopyTeamLines ($171CE) copies NLC and
// lines 3-8 to tmlines unless OptLine is 0 (On), when it copies lines 2-8 (Sc1 first). Its tst.w (OptLine).w / beq.w
// becomes btst #1,(OptLine+1).w / beq.s, so Off (1) copies as On does and plays Sc1; Auto (2) as before, though
// SetupStart makes Auto 0 before a game anyway (Match Viewer, 2026-11-30, a league's request: NLC kept for The NLC line
// when no line is chosen). With Off nothing changes tmline, the goalie comes from tmgoalie (not a line's G byte), and
// the game's Edit Lines and saves then hold Sc1 in the first line, as with On.
const offPlaysSc1 = switchPart(0x171ce, bytes('4A78 D058 6700 0020'), bytes('0838 0001 D059 671E'))

// ------------------------------------------------------ hold A for line changes, keeping the puck
// A league's request (2026-12-03), as NHLPA '93 and the SNES's Select: doinput_ispc (the puck carrier's buttons) starts a
// 15-frame count (aholdtimer, a byte a pad) at a press of A. Let go: the dump (bit 3 of sflags5 / setpassmode). Still
// held when it runs out: the dump and the line change box (SetLCmode) together. The code from the count to the release
// ($B788-$B7FB) becomes, in the same room and nops after it:
//   lea (aholdtimer).w,a0 / tst.w d4 / beq.s / addq.w #1,a0      this pad's count
//   tst.b (a0) / beq.s .skate      0: no press of A to act on (or it opened the box already)
//   btst #6,d3 / beq.s .up / subq.b #1,(a0) / bne.s .skate      held: count down
//   tst.w (OptLine).w, btst #4,(sflags7).w (Auto), btst #2,(BA_PS_flags).w (a penalty shot): bne.s .dump; bra.w SetLCmode
//   .up: clr.b (a0) / btst #6,d2 / beq.s .skate
//   .dump: bset #3,(sflags5).w / bra.w setpassmode
// The count stays 0 once the box is open, so letting go of A, or picking the A row and letting go, dumps nothing. With line
// changes Off or Auto, and in a penalty shot, holding A dumps as before. A press from before the player had the puck no
// longer dumps it. The carrier stays on until they give up the puck (check4bench), as in NHLPA '93; a0 is reloaded by
// doinput's callers. The computer's line changes (chk4lc) still shoot the puck away.
const holdALines = switchPart(
  0xb788,
  bytes(
    '0803 0006 6700 0054 4A44 6700 0028 5338 D41F 6A00 0008 11FC 0000 D41F 4A38 D41F 6600 0038 08F8 0003 C2F6 4EB9 0000 BC06 6000 0138' +
      '5338 D41E 6A00 0008 11FC 0000 D41E 4A38 D41E 6600 0012 08F8 0003 C2F6 4EB9 0000 BC06 6000 0112' +
      '0803 0006 6600 0014 0802 0006 6700 000C 08F8 0003 C2F6 6000 040C',
  ),
  bytes(
    '41F8 D41E 4A44 6702 5248 4A10 6766 0803 0006 671E 5310 665C 4A78 D058 661C 0838 0004 C2FC 6614 0838 0002 C2F2 660C 6000 013A' +
      '4210 0802 0006 673A 08F8 0003 C2F6 6000 043C' +
      '4E71'.repeat(24),
  ),
)

// ------------------------------------------------------ shootout shooters from Sc1
// The shootout's shooter lists (homeshooters / awayshooters) are filled only by InitShooters (from ClearShootout: the
// main menu's Shootout mode, and NOSE4Web's season shootout and three-round shootout too), from the team data's line 1
// in ROM, NLC: adda.w LineSets(a1),a1 / move.w #5,d0, its first 6 slots (G, LD, RD, LW, C, RW) stored in reverse. The
// move.w #5,d0 becomes moveq #5,d0 / addq.w #8,a1, so it reads line 2, Sc1, for every shootout (Match Viewer,
// 2026-12-01, a league's request). The ROM's Sc1, as "Set Original lines" gives it, not lines edited in the game.
const shootoutSc1 = switchPart(0xfc59c, bytes('303C 0005'), bytes('7005 5049'))

// ------------------------------------------------------ playoffs from round 2
// New playoffs start at round 2 with 8 teams (Match Viewer, 2026-12-01, a league of 10). NewPO's clr.w (gamelevel).w /
// move.w #7,(bosgames).w ($17D52; bosgames $CEEA and gamelevel $CEEC side by side) becomes move.l #$00070001,($CEEA).w
// / nop: gamelevel 1, round 2. MakeTree takes round 2's teams as the winners of round 1's pairs, picked by WinBits bits
// 0-7, so each draw holds its 8 teams twice, side by side (A A B B ... H H): whichever bit, the team goes on. NewPO
// takes Team 1's first slot, an even one, so the user's team is always one that goes on. Everything after (the games of
// the round, series, password, tree screen, ticker) runs from gamelevel. The tree screen's earlier pages show round 1's
// 16 blocks, each team twice, with no scores.
const playoffsRound2 = switchPart(0x17d52, bytes('4278 CEEC 31FC 0007 CEEA'), bytes('21FC 0007 0001 CEEA 4E71'))

// ------------------------------------------------------ line change box time
// How long the faceoff's line change box stays open, in real seconds, for both teams. StartFaceoffLineChange stores
// frames in the puck's temp1 / temp2: move.w #$258,$40(a2) for home (immediate at $F604, 10 s) and move.w
// #$168,$42(a2) for the visitors ($F5F4, 6 s); UpdateFaceoffLineChangeTimer takes off the frames gone by and, at
// zero with the box still open, picks row A (or NLC, nlcDefault). Nothing else reads them (Match Viewer, 2026-11-30;
// NHLPA '93 and NHL '95 have the same 10 s / 6 s). 0 is off; 1 to 10 sets both to N x 60 frames.
const LINE_BOX_HOME = 0xf602
const LINE_BOX_AWAY = 0xf5f2
const lineBoxTimes = (home: number, away: number) => [
  { at: LINE_BOX_HOME, bytes: bytes(`357C ${home.toString(16).padStart(4, '0')} 0040`) },
  { at: LINE_BOX_AWAY, bytes: bytes(`357C ${away.toString(16).padStart(4, '0')} 0042`) },
]
const lineBoxSeconds: Part<number> = {
  detect(rom) {
    if (lineBoxTimes(0x258, 0x168).every((p) => is(rom, p.at, p.bytes))) return 0
    const frames = readU16(rom, LINE_BOX_HOME + 2)
    const seconds = frames / 60
    return Number.isInteger(seconds) && seconds >= 1 && seconds <= 10 && lineBoxTimes(frames, frames).every((p) => is(rom, p.at, p.bytes))
      ? seconds
      : undefined
  },
  remove: (rom) => lineBoxTimes(0x258, 0x168).forEach((p) => rom.set(p.bytes, p.at)),
  apply: (work, value) => void (value > 0 && lineBoxTimes(value * 60, value * 60).forEach((p) => work.rom.set(p.bytes, p.at))),
}

// ------------------------------------------------------ the NLC line when no line is chosen
// With line changes On, a user who lets the line change box run out before a faceoff gets the team's NLC line (the
// team data's line 1, which the game leaves out of tmlines with line changes On), at even strength only; on a power
// play or penalty kill the time-out picks row A as before (a league's request, 2026-11-30; Match Viewer's patch the
// same day). A team on NLC has tmflags bit 5 set (bits 0-4 are the game's) and tmline 0 (Sc1's slot), so the line
// change box, the computer's line matching and the penalty code see Sc1; the flag counts only while tmline is 0.
// - $F69C (UpdateFaceoffLineChangeTimer's clr.w d2 / bsr.w lcfound): at even strength (the two teams' tmap equal, as
//   getlchoice compares them), lcfound with row A, then tmline 0, the flag and setpersonel; otherwise lcfound as
//   before. (Match Viewer's draft cleared d2 after the compare, which sets Z: it is cleared first here.)
// - $BB2C (lcfound's move.w d0,tmline(a2) / jsr setpersonel): clears the flag where a line is set, not at lcfound's
//   start, which returns early for a row with no line.
// - $1584C (SetPlList's line): the ROM's NLC line (tmdata + its LineSets word at +6) for a flagged team on tmline 0.
// - $12EB8 (getlinee): line 7 is the NLC line, for the closed box's energy bar.
// - $B974 (SetLCmode2's closed box row): line 7 for a flagged team; $B980 is a branch target and stays.
// - $FBD0 (puckfaceoff2's names): line 7 for a flagged team on tmline 0.
// - linelist ($191A6, 7 strings of 6 bytes, the position names right after it) is copied to free room with 'NLC' as
//   the 8th, and the box's and puckfaceoff2's movea.l operands ($B996, $FBF0, $FC00) point at the copy; the line
//   editor's ($860E) stays.
// NLC carries over an intermission (SetupTeamForIntermission sets tmline 0 at even strength); the first faceoff's
// box decides as any other.
const NLC_HOOKS: { hook: Hook; code: Uint8Array }[] = [
  {
    hook: { at: 0xf69c, original: bytes('4242 6100 C466') },
    code: bytes('4242 302A 0024 B4FC C6CE 6606 B078 CA56 6004 B078 C6F2 6616 4EB9 0000 BB06 426A 0016 08EA 0005 0030 4EF9 0001 5788 4EF9 0000 BB06'),
  },
  { hook: { at: 0xbb2c, original: bytes('3540 0016 4EB9 0001 5788') }, code: bytes('3540 0016 08AA 0005 0030 4EF9 0001 5788') },
  { hook: { at: 0x1584c, original: bytes('43EA 016A 302A 0016 E740 D2C0') }, code: bytes('43EA 016A 302A 0016 6612 082A 0005 0030 670A 226A 001E D2E9 0006 4E75 E740 D2C0 4E75') },
  { hook: { at: 0x12eb8, original: bytes('43EA 016A E740 D2C0') }, code: bytes('0C40 0007 670A 43EA 016A E740 D2C0 4E75 226A 001E D2E9 0006 4E75') },
  { hook: { at: 0xb974, original: bytes('B86A 002E 6600') }, code: bytes('B86A 002E 6612 302A 0016 660A 082A 0005 0030 6702 7007 B040 4E75') },
  { hook: { at: 0xfbd0, original: bytes('3038 C6E4 3238 CA48') }, code: bytes('3038 C6E4 660A 0838 0005 C6FE 6702 7007 3238 CA48 660A 0838 0005 CA62 6702 7207 4E75') },
]
// The closed box row's bne.w .up, moved past the jsr: from $B97C to $B9A8 as before.
const NLC_ROW_EDIT = { at: 0xb97a, original: bytes('002E 302A 0016'), hacked: bytes('6600 002C 4E71') }
const LINELIST = 0x191a6
const LINELIST_USES = [0xb996, 0xfbf0, 0xfc00]
export const LINELIST_SIZE = 42
export const NLC_NAME = bytes('0006 4E4C 4300')
// One line name's entry: the String macro's length word (6), three characters, 0.
export const isLineEntry = (rom: Uint8Array, at: number) => at + 6 <= rom.length && readU16(rom, at) === 6 && rom[at + 5] === 0 && [2, 3, 4].every((k) => rom[at + k] >= 0x20 && rom[at + k] < 0x80)
// The copy a ROM's movea.l operands point at, if they all point at one with the seven names as linelist has them and an
// 8th (NLC's, or the league's name for it: lineNames).
function nlcListIn(rom: Uint8Array): number | null {
  const at = readU32(rom, LINELIST_USES[0])
  if (!LINELIST_USES.every((use) => readU32(rom, use) === at) || at === LINELIST || at + LINELIST_SIZE + NLC_NAME.length > rom.length) return null
  return isLineEntry(rom, at + LINELIST_SIZE) && is(rom, at, rom.subarray(LINELIST, LINELIST + LINELIST_SIZE)) ? at : null
}
// The end of each piece of code that reads the NLC line from the ROM: movea.l tmdata(a2),a1 / adda.w LineSets(a1),a1 /
// rts. NLC in Edit Lines makes it jmp to its own / nop / nop, so the code reads the line as edited.
const NLC_TAIL = bytes('226A 001E D2E9 0006 4E75')
const nlcTailAt = (code: Uint8Array): number => {
  for (let i = 0; i + NLC_TAIL.length <= code.length; i += 2) if (is(code, i, NLC_TAIL)) return i
  return -1
}
// Where a hook calls the code, with its end either way.
function nlcHooked(rom: Uint8Array, from: Hook, code: Uint8Array): number | null {
  const tail = nlcTailAt(code)
  const at = readU32(rom, from.at + 2) + tail
  if (tail < 0 || at + NLC_TAIL.length > rom.length || readU16(rom, at) !== 0x4ef9 || readU32(rom, at + 6) !== 0x4e714e71) return hooked(rom, from, code)
  const edited = code.slice()
  edited.set(rom.subarray(at, at + NLC_TAIL.length), tail)
  return hooked(rom, from, edited)
}

// ------------------------------------------------------ NLC in Team Roster
// Team Roster's pages are the goalies and the seven lines of tmlines; this adds NLC's (77's request, 2026-12-29), as page
// 4, before PP1, where NLC in Edit Lines has it, with a title the league can change. docs/asm/nlcroster68k.asm. In place:
// the scroll limit, $380 to $400, and the last page with five rows, 5 to 6. The version that was live on 2026-12-29 had
// NLC last, titled No Line Changes: it reads as on, and the current version goes in whenever the hacks are applied.
const NLC_ROSTER_CODE = bytes(
  '0C40 0004 6710 6D02 5340 43F9 0000 8CBE 4EF9 0001 3510 43FA 004C 4E75 0C40 0003 670C 6D02 5340 E740 47EA 016A 4E75' +
    '2F09 6128 2649 225F 7000 4E75 302A 0016 670C 0C40 0003 6D02 5240 5240 4E75 7001 082A 0005 0030 6702 7004 4E75' +
    '226A 001E D2E9 0006 4E75 0012 7B4E 6F20 4C69 6E65 2043 6861 6E67 657D',
)
// The title in it, between the arrows; the game's own titles are as long. The small font draws it, as the line names.
const NLC_ROSTER_TITLE_AT = 0x67
export const NLC_ROSTER_TITLE_LENGTH = 14
const NLC_ROSTER_TITLE_CHARACTERS = /^[A-Za-z0-9 !"'(),\-./:?_]{1,14}$/
export const nlcRosterTitleError = (title: string): string | null =>
  NLC_ROSTER_TITLE_CHARACTERS.test(title) && title.trim() ? null : 'The NLC title in Team Roster is 1 to 14 letters, digits, spaces or ! " \' ( ) , - . / : ? _ (not only spaces).'
const nlcRosterCode = (title: string): Uint8Array => {
  const code = NLC_ROSTER_CODE.slice()
  const text = title.trim()
  code.set(ascii(text.padStart(Math.floor((NLC_ROSTER_TITLE_LENGTH + text.length) / 2), ' ').padEnd(NLC_ROSTER_TITLE_LENGTH, ' ')), NLC_ROSTER_TITLE_AT)
  return code
}
export const NLC_ROSTER_LAST_CODE = bytes(
  '0C40 0008 670C 43F9 0000 8CBE 4EF9 0001 3510 43FA 0038 4E75 0C40 0007 6708 E740 47EA 016A 4E75 2F09 6118 2649 225F 7000 4E75' +
    '0C78 0008 D5B2 6706 0C78 0005 D5B2 4E75 226A 001E D2E9 0006 4E75 0012 7B4E 6F20 4C69 6E65 2043 6861 6E67 6573',
)
const NLC_ROSTER_TITLE_HOOK: Hook = { at: 0x8bba, original: bytes('43FA 0102 4EB9 0001 3510') }
const NLC_ROSTER_LINE_HOOK: Hook = { at: 0x8c66, original: bytes('E740 47EA 016A') }
const NLC_ROSTER_ROWS_HOOK: Hook = { at: 0x8c78, original: bytes('0C78 0005 D5B2') }
const NLC_ROSTER_OPEN_HOOK: Hook = { at: 0x89b4, original: bytes('7001 D06A 0016') }
type RosterEdit = { at: number; original: Uint8Array; hacked: Uint8Array }
const NLC_ROSTER_LIMIT: RosterEdit = { at: 0x8b14, original: bytes('B07C 0380'), hacked: bytes('B07C 0400') }
const NLC_ROSTER_NOW: { hooks: [Hook, number][]; edits: RosterEdit[] } = {
  hooks: [[NLC_ROSTER_TITLE_HOOK, 0], [NLC_ROSTER_LINE_HOOK, 0x1c], [NLC_ROSTER_OPEN_HOOK, 0x3a]],
  edits: [NLC_ROSTER_LIMIT, { ...NLC_ROSTER_ROWS_HOOK, hacked: bytes('0C78 0006 D5B2') }],
}
const NLC_ROSTER_LAST: typeof NLC_ROSTER_NOW = {
  hooks: [[NLC_ROSTER_TITLE_HOOK, 0], [NLC_ROSTER_LINE_HOOK, 0x18], [NLC_ROSTER_ROWS_HOOK, 0x32]],
  edits: [NLC_ROSTER_LIMIT],
}
// It gave PK2's title a right arrow too.
const PK2_ARROW_AT = 0x8d4d
// The code the title's hook calls, of either version, with the title in the ROM.
function nlcRosterIn(rom: Uint8Array): { base: number; code: Uint8Array; title: string; version: typeof NLC_ROSTER_NOW } | null {
  const last = nlcHooked(rom, NLC_ROSTER_TITLE_HOOK, NLC_ROSTER_LAST_CODE)
  if (last !== null) return { base: last, code: NLC_ROSTER_LAST_CODE, title: NO_HACKS.nlcRosterTitle, version: NLC_ROSTER_LAST }
  const at = readU32(rom, NLC_ROSTER_TITLE_HOOK.at + 2) + NLC_ROSTER_TITLE_AT
  if (at + NLC_ROSTER_TITLE_LENGTH > rom.length) return null
  const title = String.fromCharCode(...rom.subarray(at, at + NLC_ROSTER_TITLE_LENGTH)).trim()
  if (nlcRosterTitleError(title)) return null
  const code = nlcRosterCode(title)
  const base = nlcHooked(rom, NLC_ROSTER_TITLE_HOOK, code)
  return base === null ? null : { base, code, title, version: NLC_ROSTER_NOW }
}
const nlcRoster: Part<{ on: boolean; title: string }> = {
  detect(rom) {
    const places = [...NLC_ROSTER_NOW.hooks.map(([from]) => from), ...NLC_ROSTER_NOW.edits]
    if (places.every((p) => is(rom, p.at, p.original))) return { on: false, title: NO_HACKS.nlcRosterTitle }
    const found = nlcRosterIn(rom)
    if (found === null) return undefined
    const { hooks, edits } = found.version
    const whole =
      hooks.every(([from, entry]) => readU16(rom, from.at) === OP_JSR && readU32(rom, from.at + 2) === found.base + entry) && edits.every((p) => is(rom, p.at, p.hacked))
    return whole ? { on: true, title: found.title } : undefined
  },
  remove(rom) {
    const found = nlcRoster.detect(rom)?.on ? nlcRosterIn(rom) : null
    if (!found) return
    erase(rom, found.base, found.code.length)
    for (const [from] of found.version.hooks) rom.set(from.original, from.at)
    for (const p of found.version.edits) rom.set(p.original, p.at)
    if (found.version === NLC_ROSTER_LAST && rom[PK2_ARROW_AT] === 0x7d) rom[PK2_ARROW_AT] = 0x20
  },
  apply(work, value) {
    if (!value.on) return
    const base = place(work, nlcRosterCode(value.title))
    for (const [from, entry] of NLC_ROSTER_NOW.hooks) writeHook(work.rom, from, base + entry)
    for (const p of NLC_ROSTER_NOW.edits) work.rom.set(p.hacked, p.at)
  },
}

// ------------------------------------------------------ NLC in Edit Lines
// With line changes On the game copies lines 2-8 to tmlines and its Edit Lines shows those seven. This keeps each team's
// NLC line at $FFF840 (8 bytes a team, home first), shows it there to the left of PP1 and PP2 (77's request and idea,
// 2026-12-29), and makes the NLC line when no line is chosen, which it needs, play it as edited. The copy is made at the
// game's start and by Set Original lines, so an edit lasts one game: the save memory's lines have no room for it.
// docs/asm/nlclines68k.asm has the hooks. In place: DrawLineIcons draws eight lines (moveq #6,d5), PP1's and PP2's
// LineIconGroups take NLC in, PP1 and PP2 move a column to the right (LineIconPosTable's x), and the line names it prints
// are nlcDefault's list, which has NLC's.
export const NLC_EDIT_CODE = bytes(
  // get, +0
  '4A78 D058 660E 43F8 F840 B4FC C6CE 6702 5049 4E75 226A 001E D2E9 0006 4E75' +
    // copy, +$1E
    '206A 001E D0E8 0006 43F8 F840 B4FC C6CE 6702 5049 22D8 22D8 700D 206A 001E 4E75' +
    // cursor, +$3E
    '48E7 78C0 3838 D5B8 9044 3204 0241 FFF8 3604 0243 0007 3401 E24A 41FA 007E D0C2 0C40 0001 6720 0C40 FFFF 670A 5448 4A40 6B28 5248 6024' +
    'B679 0000 82F2 6F04 5344 602C 7607 6014 3001 612E B642 6C04 5244 601C 5248 3639 0000 82F2 7000 1010 B041 6710 6114 B642 6F02 3602 3800' +
    'D843 31C4 D5B8 4CDF 031E 4E75' +
    // last, and where the directions go from each line
    '3400 E64A 0C42 0007 6602 7400 C4FC 0006 43F9 0000 87A2 3431 2000 D479 0000 82F2 4E75' +
    '0038 0008 0818 0010 1020 0838 0828 3820 1030 1828 1828 2030 2030 2830 0028 1018' +
    // drawn, +$F8; place, +$10A; players, +$11A; slot, +$136
    '1010 0C78 0038 D5B8 6D02 7098 B038 C012 4E75' +
    '41F9 0000 879E 0C45 0007 6702 D0C0 4E75' +
    '3628 0004 47EA 016A 0C45 0007 660C 47F8 F808 B4FC C6CE 6702 504B 4E75' +
    '41EA 016A 3202 0C42 0038 6D0C 41F8 F808 B4FC C6CE 6702 5048 4E75' +
    // copyoff, +$150: with line changes Off. Auto is On before a game's lines are copied, and never plays NLC
    '6100 FECC D0E8 0006 4E75' +
    // highlight, +$15A: another game's highlight sets up its own teams, whose lines the copy would take
    '2F38 F840 2F38 F844 2F38 F848 2F38 F84C 4EB9 0001 7102 21DF F84C 21DF F848 21DF F844 21DF F840 4E75',
)
const NLC_EDIT_HOOKS: [Hook, number][] = [
  [{ at: 0x171f4, original: bytes('700D 206A 001E') }, 0x1e],
  [{ at: 0x837e, original: bytes('41FA 044A 11F0 0008 D5B9') }, 0x3e],
  [{ at: 0x857e, original: bytes('1010 B038 C012') }, 0xf8],
  [{ at: 0x85f2, original: bytes('41FA 01AA D0C0') }, 0x10a],
  [{ at: 0x863e, original: bytes('3628 0004 47EA 016A') }, 0x11a],
  [{ at: 0x889c, original: bytes('41EA 016A 3202') }, 0x136],
  [{ at: 0x171d6, original: bytes('206A 001E D0E8 0006') }, 0x150],
  [{ at: 0x135d2, original: bytes('4EB9 0001 7102') }, 0x15a],
]
const NLC_EDIT_PLACES = [
  { at: 0x8566, original: bytes('7A06'), hacked: bytes('7A07') },
  { at: 0x85ea, original: bytes('1818'), hacked: bytes('9898') },
  { at: 0x87b0, original: bytes('0004'), hacked: bytes('0010') },
  { at: 0x87b6, original: bytes('0010'), hacked: bytes('001C') },
]
const NLC_EDIT_LIST_USE = 0x8610
// Where the code that reads NLC ends in a ROM: nlcDefault's two and nlcRoster's.
function nlcTails(rom: Uint8Array): number[] {
  const readers = NLC_HOOKS.map(({ hook, code }): [Hook, Uint8Array] => [hook, code])
  const roster = nlcRosterIn(rom)
  if (roster) readers.push([NLC_ROSTER_TITLE_HOOK, roster.code])
  return readers.flatMap(([from, code]) => {
    const [tail, target] = [nlcTailAt(code), nlcHooked(rom, from, code)]
    return tail < 0 || target === null ? [] : [target + tail]
  })
}
const nlcEdit: Part<boolean> = {
  detect(rom) {
    const tails = nlcTails(rom)
    if (
      NLC_EDIT_HOOKS.every(([from]) => is(rom, from.at, from.original)) &&
      NLC_EDIT_PLACES.every((p) => is(rom, p.at, p.original)) &&
      readU32(rom, NLC_EDIT_LIST_USE) === LINELIST &&
      tails.every((at) => is(rom, at, NLC_TAIL))
    )
      return false
    const base = readU32(rom, NLC_EDIT_HOOKS[0][0].at + 2) - NLC_EDIT_HOOKS[0][1]
    if (base < 0 || !is(rom, base, NLC_EDIT_CODE)) return undefined
    const hacked =
      NLC_EDIT_HOOKS.every(([from, entry]) => readU16(rom, from.at) === OP_JSR && readU32(rom, from.at + 2) === base + entry) &&
      NLC_EDIT_PLACES.every((p) => is(rom, p.at, p.hacked)) &&
      readU32(rom, NLC_EDIT_LIST_USE) === nlcListIn(rom) &&
      tails.length >= 2 &&
      tails.every((at) => readU32(rom, at + 2) === base)
    return hacked ? true : undefined
  },
  // Before nlcDefault and nlcRoster come out: their code is put back as they know it.
  remove(rom) {
    if (nlcEdit.detect(rom) !== true) return
    erase(rom, readU32(rom, NLC_EDIT_HOOKS[0][0].at + 2) - NLC_EDIT_HOOKS[0][1], NLC_EDIT_CODE.length)
    for (const at of nlcTails(rom)) rom.set(NLC_TAIL, at)
    for (const [from] of NLC_EDIT_HOOKS) rom.set(from.original, from.at)
    for (const p of NLC_EDIT_PLACES) rom.set(p.original, p.at)
    writeU32(rom, NLC_EDIT_LIST_USE, LINELIST)
  },
  // After nlcDefault and nlcRoster.
  apply(work, value) {
    const list = nlcListIn(work.rom)
    if (!value || list === null || nlcDefault.detect(work.rom) !== true) return
    const base = place(work, NLC_EDIT_CODE)
    for (const [from, entry] of NLC_EDIT_HOOKS) writeHook(work.rom, from, base + entry)
    for (const p of NLC_EDIT_PLACES) work.rom.set(p.hacked, p.at)
    writeU32(work.rom, NLC_EDIT_LIST_USE, list)
    for (const at of nlcTails(work.rom)) {
      writeU16(work.rom, at, 0x4ef9)
      writeU32(work.rom, at + 2, base)
      writeU32(work.rom, at + 6, 0x4e714e71)
    }
  },
}

// ------------------------------------------------------ line names
// The line names the line change box, the faceoff window and the game's Edit Lines print (Sc1 to PK2, and NLC with the
// NLC line when no line is chosen): linelist's seven entries rewritten in place, and the NLC copy's eight (Match Viewer,
// 2026-11-30, a league's request). Each prints exactly three cells: the box draws the energy bar where the name ends and
// steps back five, the faceoff window adds four after the first, so a name is padded with spaces to three (a 0 in it
// moves the rows a column, a fourth letter runs past the frame). The small font draws A-Z, a-z, 0-9, space and
// ! " ' ( ) , - . / : ? _ (O and 0 share a tile); others draw marks or nothing, and bytes from $80 crash. Team Roster's
// page titles ($8CC6) are strings of their own, not changed.
export const LINE_NAME_CHARACTERS = /^[A-Za-z0-9 !"'(),\-./:?_]{1,3}$/
const DEFAULT_LINE_NAMES = 'Sc1|Sc2|Chk|PP1|PP2|PK1|PK2|NLC'
// The names as a setting: eight, '|' between, trailing spaces left off.
export const lineNamesOf = (value: string): string[] => value.split('|')
// Why a value cannot be the line names, if it cannot (NHL '95's too).
export const lineNamesError = (value: unknown): string | null =>
  typeof value === 'string' && lineNamesOf(value).length === 8 && lineNamesOf(value).every((name) => LINE_NAME_CHARACTERS.test(name) && name.trim())
    ? null
    : 'Each line name is 1 to 3 letters, digits, spaces or ! " \' ( ) , - . / : ? _ (not only spaces).'
const lineNames: Part<string> = {
  detect(rom) {
    if (!Array.from({ length: 7 }, (_, k) => isLineEntry(rom, LINELIST + k * 6)).every(Boolean)) return undefined
    const read = (at: number) => String.fromCharCode(rom[at + 2], rom[at + 3], rom[at + 4]).trimEnd()
    const nlc = nlcListIn(rom)
    return [...Array.from({ length: 7 }, (_, k) => read(LINELIST + k * 6)), nlc === null ? 'NLC' : read(nlc + LINELIST_SIZE)].join('|')
  },
  remove(rom) {
    lineNames.apply({ rom }, DEFAULT_LINE_NAMES)
  },
  apply(work, value) {
    const names = lineNamesOf(value)
    const nlc = nlcListIn(work.rom)
    const put = (at: number, name: string) => work.rom.set(ascii(name.padEnd(3, ' ')), at + 2)
    names.slice(0, 7).forEach((name, k) => put(LINELIST + k * 6, name))
    if (nlc === null) return
    names.slice(0, 7).forEach((name, k) => put(nlc + k * 6, name))
    put(nlc + LINELIST_SIZE, names[7])
  },
}

// ------------------------------------------------------ player cards
// The title of the line on the team's player card, which is the first in the ROM, NLC: PrintStartingLine's 13 letters
// (a league's request, 2026-12-02). Drawn in the small font, as the line names are.
const CARD_LINE_TITLE_AT = 0xfa97a
const CARD_LINE_TITLE_LENGTH = 13
// printsmallz before it with the string's length, and the byte that pads it after.
const CARD_LINE_TITLE_AROUND = { at: 0xfa972, before: bytes('4EB9 0001 1A36 0010'), after: 0 }
export const CARD_LINE_TITLE_CHARACTERS = /^[A-Za-z0-9 !"'(),\-./:?_]{1,13}$/
const cardLineTitle: Part<string> = {
  detect(rom) {
    const { at, before, after } = CARD_LINE_TITLE_AROUND
    if (!is(rom, at, before) || rom[CARD_LINE_TITLE_AT + CARD_LINE_TITLE_LENGTH] !== after) return undefined
    return String.fromCharCode(...rom.subarray(CARD_LINE_TITLE_AT, CARD_LINE_TITLE_AT + CARD_LINE_TITLE_LENGTH)).trimEnd()
  },
  remove: (rom) => rom.set(ascii(NO_HACKS.cardLineTitle), CARD_LINE_TITLE_AT),
  apply: (work, value) => work.rom.set(ascii(value.padEnd(CARD_LINE_TITLE_LENGTH, ' ')), CARD_LINE_TITLE_AT),
}

// Penalty minutes and checks under This Game on a skater's player card (a league's request, 2026-12-02).
// PrintGoalsAssists' last jsr printsmall, which prints the assists, becomes jsr to the code: it does that, then prints
// the two on the rows below, as the game prints the assists. The player and the column are the caller's d0 and d1,
// saved on the stack. The game counts both for each player in the team's structure: penalty minutes at $102, checks at
// $11C. With Bodycheck statistics the checks a player gives are at $102, and penalty minutes are not kept.
const CARD_STATS_HOOK: Hook = { at: 0xfad78, original: bytes('4EB9 0001 1A48') }
// PrintGoalsAssists from the string "Assists  " to the hook, and GetCardTeam and AppendNumber, which the code calls.
const CARD_STATS_AROUND: [number, string][] = [
  [0xfacf0, '48E7 FFFE 6100 025A 2F08'],
  [0xfad5c, '4173 7369 7374 7320 2000 3004 227C FFFF BFA4 6100 EC1E 227C FFFF BFA4'],
  [0xfad7e, '4CDF 7FFF 4E75'],
  [0xfaf50, '207C FFFF C6CE 4A78 D4F6'],
  [0xf998e, '48A7 FE80 2F09 3C00'],
]
// move.w 10(sp),(printx) / addq.w #1,(printy) / jsr printsmallz, the label / move.w the count,d0 / AppendNumber to
// mesarea / printsmall.
const cardStatsRow = (label: string, count: string) =>
  `31EF 000A B028 5278 B02A 4EB9 0001 1A36 000C ${Array.from(ascii(label.padEnd(9, ' ')), (c) => c.toString(16)).join('')}00 ${count} ` +
  '227C FFFF BFA4 4EB9 000F 998E 227C FFFF BFA4 4EB9 0001 1A48'
// printsmall / jsr GetCardTeam / move.w 6(sp),d0 / adda.w d0,a0 / d3, d4 = the two counts / the rows / rts.
const cardStatsCode = (withChecks: boolean) =>
  bytes(
    '4EB9 0001 1A48 4EB9 000F AF50 302F 0006 D0C0 4243 4244 1628 0102 1828 011C ' +
      (withChecks ? cardStatsRow('Checks', '3003') : `${cardStatsRow('PIM', '3003')} ${cardStatsRow('Checks', '3004')}`) +
      ' 4E75',
  )
const CARD_STATS_CODES = [cardStatsCode(false), cardStatsCode(true)]
const cardStats: Part<boolean> = {
  detect(rom) {
    if (!CARD_STATS_AROUND.every(([at, code]) => is(rom, at, bytes(code)))) return undefined
    if (is(rom, CARD_STATS_HOOK.at, CARD_STATS_HOOK.original)) return false
    return CARD_STATS_CODES.some((code) => hooked(rom, CARD_STATS_HOOK, code) !== null) ? true : undefined
  },
  remove(rom) {
    const code = CARD_STATS_CODES.find((version) => hooked(rom, CARD_STATS_HOOK, version) !== null)
    if (code) erase(rom, hooked(rom, CARD_STATS_HOOK, code)!, code.length)
    rom.set(CARD_STATS_HOOK.original, CARD_STATS_HOOK.at)
  },
  // After bodychecks, so the ROM says whether +$102 holds checks.
  apply(work, value) {
    if (value) hook(work, CARD_STATS_HOOK, cardStatsCode(is(work.rom, PENALTY_AT, PENALTY.hacked)))
  },
}

const nlcDefault: Part<boolean> = {
  detect(rom) {
    const original = NLC_HOOKS.every(({ hook }) => is(rom, hook.at, hook.original)) && is(rom, NLC_ROW_EDIT.at, NLC_ROW_EDIT.original) && LINELIST_USES.every((use) => readU32(rom, use) === LINELIST)
    if (original) return false
    const hacked = NLC_HOOKS.every(({ hook, code }) => nlcHooked(rom, hook, code) !== null) && is(rom, NLC_ROW_EDIT.at, NLC_ROW_EDIT.hacked) && nlcListIn(rom) !== null
    return hacked ? true : undefined
  },
  remove(rom) {
    if (nlcDefault.detect(rom) !== true) return
    const list = nlcListIn(rom)!
    erase(rom, list, LINELIST_SIZE + NLC_NAME.length)
    for (const use of LINELIST_USES) writeU32(rom, use, LINELIST)
    for (const { hook, code } of NLC_HOOKS) {
      erase(rom, nlcHooked(rom, hook, code)!, code.length)
      rom.set(hook.original, hook.at)
    }
    rom.set(NLC_ROW_EDIT.original, NLC_ROW_EDIT.at)
  },
  apply(work, value) {
    if (!value) return
    // The code and the list first: placing them can replace work.rom with a larger copy.
    const targets = NLC_HOOKS.map(({ code }) => place(work, code))
    const list = new Uint8Array(LINELIST_SIZE + NLC_NAME.length)
    list.set(work.rom.subarray(LINELIST, LINELIST + LINELIST_SIZE))
    list.set(NLC_NAME, LINELIST_SIZE)
    const listAt = place(work, list)
    NLC_HOOKS.forEach(({ hook }, k) => writeHook(work.rom, hook, targets[k]))
    work.rom.set(NLC_ROW_EDIT.hacked, NLC_ROW_EDIT.at)
    for (const use of LINELIST_USES) writeU32(work.rom, use, listAt)
  },
}

// No "NHL Hockey 94" lettering on the title screen (Match Viewer, 2026-11-29), for a title picture with the league's
// own. TitleImg (the whole "NHL HOCKEY 94", 151 tiles, palette row 3) is drawn by the block from the jsr printz with
// CC_Font2Pri,1,$E at $FF1C8 through its jsr dobitmap (d5 = 8) ending at $FF1F4; that becomes bra.w $FF1F4. The shield,
// the NHLPA logo and the credits are as before, and the screen's timing too; the credits' font loads at tile 605, not
// 756, and prints the same.
// TitleImg also loads palette row 3, which a title picture may draw in (titlepicture.ts): without it, row 3 keeps the
// NHL shield's ($52DAA, loaded with d5 = 8), whose row 3 is unused filler, all $0E0, and a league's title picture
// showed bright green squares (a league user, 2026-11-29). So the shield's row 3 takes the lettering's colours: the
// screen's row 3 is then as with the lettering, the shield drawing in row 1 only. Version 1 (that morning) had the
// branch only.
const TITLE_BRANCH = switchPart(0xff1c8, bytes('4EB9 0001 1B92 0006 BE01 0E00 207C'), bytes('6000 002A 1B92 0006 BE01 0E00 207C'))
// The shield's `movea.l #...,a0` (its image) and the lettering's.
const TITLE_SHIELD = 0xff17c
const TITLE_LETTERING = 0xff1d4
const SHIELD_ROW3 = bytes('0000 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0 00E0')
// Where an image's palette row 3 is (the image's first long is its palette's offset), if the instruction is there.
function titleRow3(rom: Uint8Array, at: number): number | null {
  if (at + 6 > rom.length || readU16(rom, at) !== 0x207c) return null
  const image = readU32(rom, at + 2)
  if (image + 4 > rom.length) return null
  const row3 = image + readU32(rom, image) + 48 * 2
  return row3 + 32 <= rom.length ? row3 : null
}
const titleRows = (rom: Uint8Array) => {
  const [shield, lettering] = [titleRow3(rom, TITLE_SHIELD), titleRow3(rom, TITLE_LETTERING)]
  return shield === null || lettering === null ? null : { shield, lettering }
}
// Version 1: the branch in, the shield's row 3 still its filler.
export const titleLetteringOutdated = (rom: Uint8Array): boolean => {
  const rows = titleRows(rom)
  return TITLE_BRANCH.detect(rom) === true && rows !== null && is(rom, rows.shield, SHIELD_ROW3)
}
const noTitleLettering: Part<boolean> = {
  detect(rom) {
    const on = TITLE_BRANCH.detect(rom)
    if (on === undefined || !titleRows(rom)) return undefined
    return on
  },
  // Only where it is in: the shield's row 3 back to its filler where it has the lettering's colours.
  remove(rom) {
    if (TITLE_BRANCH.detect(rom) !== true) return
    TITLE_BRANCH.remove(rom)
    const rows = titleRows(rom)
    if (rows && is(rom, rows.shield, rom.slice(rows.lettering, rows.lettering + 32))) rom.set(SHIELD_ROW3, rows.shield)
  },
  apply(work, value) {
    if (!value) return
    TITLE_BRANCH.apply(work, true)
    const rows = titleRows(work.rom)!
    work.rom.set(work.rom.slice(rows.lettering, rows.lettering + 32), rows.shield)
  },
}

// ------------------------------------------------------ intermission report
// Match Viewer's (intreportcode.ts): Intermission's bsr.w GetShifter / move.w d1,(TickerNum).w at $1315C becomes jsr
// to the code and a nop; the code does those two steps at its end. It calls eight of the game's routines by their
// retail addresses, so it is offered only where each starts as retail's does (EVO, for one, hooks the same place).
const INTERMISSION_HOOK: Hook = { at: 0x1315c, original: bytes('6100 512C 31C1 CF2C') }
// Match Viewer's version 3 with three pages, so six facts (the commissioner, 2026-12-14): its moveq #1,d6 (two pages)
// at +$22 becomes moveq #2,d6. The code already ranks every fact it finds (up to 20) and takes the best for each line.
const INTERMISSION_PAGES_AT = 0x22
const INTERMISSION_CODE_V3 = bytes(INTERMISSION_REPORT_CODE)
const INTERMISSION_CODE_SIX = INTERMISSION_CODE_V3.slice()
INTERMISSION_CODE_SIX.set([0x7c, 0x02], INTERMISSION_PAGES_AT)
// A line holds 24 characters (IR_WIDTH) and the rest is cut, so "BOS outshooting DET 20-10" showed 20-1 (a league,
// 2026-12-14). Five templates are written shorter, to fit with 3-letter teams, two-digit numbers and a last name of 13
// letters. The templates: a table of 18 words (each one's offset from the table), then each one's text, codes 1-8 for
// what is filled in, ended by 0; code follows them (from +$7BA), so they are rewritten in the same room, the rest 0.
const INTERMISSION_TEMPLATES_AT = 0x654
const INTERMISSION_TEMPLATES_END = 0x7ba
const INTERMISSION_TEMPLATES = 18
const SHORTER_TEMPLATES: Record<number, (string | number)[]> = {
  0: ['Hat trick: ', 5], // was 'Hat trick for ', 5, '!'
  1: [5, ': 2 goals'], // was 5, ' has 2 goals'
  2: [5, ' ', 3, ' for ', 3], // was 5, ' stops all ', 3
  3: [1, ' outshoots ', 2, ' ', 3, '-', 4], // was 1, ' outshooting ', 2, ' ', 3, '-', 4
  7: [1, ' outhits ', 2, ' ', 3, '-', 4], // was 1, ' outhitting ', 2, ' ', 3, '-', 4
}
function shorterTemplates(code: Uint8Array): Uint8Array {
  const out = code.slice()
  const at = INTERMISSION_TEMPLATES_AT
  const texts = Array.from({ length: INTERMISSION_TEMPLATES }, (_, i) => {
    const start = at + readU16(code, at + 2 * i)
    const wanted = SHORTER_TEMPLATES[i]
    if (!wanted) return code.slice(start, code.indexOf(0, start) + 1)
    return Uint8Array.from([...wanted.flatMap((part) => (typeof part === 'number' ? [part] : [...ascii(part)])), 0])
  })
  out.fill(0, at, INTERMISSION_TEMPLATES_END)
  let offset = 2 * INTERMISSION_TEMPLATES
  texts.forEach((text, i) => {
    writeU16(out, at + 2 * i, offset)
    out.set(text, at + offset)
    offset += text.length
  })
  if (at + offset > INTERMISSION_TEMPLATES_END) throw new Error('the intermission report templates do not fit')
  return out
}
const INTERMISSION_CODE = shorterTemplates(INTERMISSION_CODE_SIX)
// Earlier versions: version 3 with six facts and the longer lines (14 December 2026), version 3 with four facts (28
// November 2026), version 2, whose 'scored N in <period>' and period
// word could name different periods, and version 1, before the period word knew overtime and with per-period goals
// read as bytes.
const INTERMISSION_CODE_V2 = bytes(INTERMISSION_REPORT_CODE_V2)
const INTERMISSION_CODE_V1 = bytes(INTERMISSION_REPORT_CODE_V1)
const INTERMISSION_CALLS: [number, string][] = [
  [0x9f40, '48e74080206a001e'], // GetGoalieCount
  [0x111d0, '48e70ff0444031c0'], // waitxsr
  [0x119b8, '48e7f8c03f38bf78'], // Framer
  [0x11ba4, '3f38bf7808f80002'], // print
  [0x134d8, '6100000a343c07ff'], // ClearTickerArea
  [0x134e4, '6100e6ac0006bd03'], // SetTickerAreaPosition
  [0x1828a, '2f0074f072103038'], // GetShifter
  [0x18bc8, '206a001ed0d06000'], // GetPlayerNamePointer
]
// The code the hook calls, the current one or an earlier version, and where.
function intermissionCodeIn(rom: Uint8Array): { at: number; code: Uint8Array } | null {
  for (const code of [INTERMISSION_CODE, INTERMISSION_CODE_SIX, INTERMISSION_CODE_V3, INTERMISSION_CODE_V2, INTERMISSION_CODE_V1]) {
    const at = hooked(rom, INTERMISSION_HOOK, code)
    if (at !== null) return { at, code }
  }
  return null
}
// Whether this ROM has an earlier version (it reads as on, and version 3 goes in whenever the hacks are applied).
export const intermissionReportOutdated = (rom: Uint8Array): boolean => {
  const code = intermissionCodeIn(rom)?.code
  return code !== undefined && code !== INTERMISSION_CODE
}
const intermissionReport: Part<boolean> = {
  detect(rom) {
    if (!INTERMISSION_CALLS.every(([at, start]) => is(rom, at, bytes(start)))) return undefined
    if (is(rom, INTERMISSION_HOOK.at, INTERMISSION_HOOK.original)) return false
    return intermissionCodeIn(rom) === null ? undefined : true
  },
  remove(rom) {
    const found = intermissionCodeIn(rom)
    if (found) erase(rom, found.at, found.code.length)
    rom.set(INTERMISSION_HOOK.original, INTERMISSION_HOOK.at)
  },
  apply(work, value) {
    if (value) hook(work, INTERMISSION_HOOK, INTERMISSION_CODE)
  },
}

const greenFan: Part<boolean> = {
  detect: (rom) => (GREEN_FAN.every((s) => is(rom, s.at, s.original)) ? false : GREEN_FAN.every((s) => is(rom, s.at, s.hacked)) ? true : undefined),
  remove: (rom) => GREEN_FAN.forEach((s) => rom.set(s.original, s.at)),
  apply: (work, value) => void (value && GREEN_FAN.forEach((s) => work.rom.set(s.hacked, s.at))),
}

// ------------------------------------------------------ organ after a pause
// The pause (Pausemode, $7CF8) silences everything with p_turnoff ($1A264),
// which frees every track slot of the music driver, and nothing starts the
// song again: the organ stays quiet after the pause. A song plays from one
// track slot (fm_track_slots, $FFD3D4, 8 x 6 bytes: its event pointer and the
// frames to its next event), the one whose pointer is at or past the first
// song's stream (stop_current_song's test, SongPointerTable $2C708), with
// the voices of its track in fm_voice_usage_table ($FFD1A4: 8 bytes for each
// midi channel and track, midi channel * 64 + track * 8): patch, volume and
// pitch bend. p_turnoff keeps the voices but frees the slot, and a sound
// on the pause menu taking the slot would clear them.
// - The pause's jsr p_turnoff ($7D0C) calls code that keeps the song's slot
//   and voices, 72 bytes, on the stack under its return address, and goes
//   on to p_turnoff. The pause has the one way in and one way out, and its
//   own stack use sits on top, so they are there when it ends.
// - Its last move.w (Vcount).w,(OldVcount).w ($7DC6), before the rts, calls
//   code that puts the song back in its slot (or the first free one, its
//   voices with it), takes the 72 bytes off and does the move. The driver
//   carries on from the song's next event, so a note held through the pause
//   is heard again at the next one; p_turnoff leaves every channel's patch
//   to be sent again, so the voices sound as before.
// Music frames are kept out while the slot and voices are read and written.
const ORGAN_SAVE_HOOK: Hook = { at: 0x7d0c, original: bytes('4EB9 0001 A264') }
const ORGAN_RESTORE_HOOK: Hook = { at: 0x7dc6, original: bytes('31F8 B03E B040') }
const ORGAN_SAVE = bytes('4FEF FFB8 2EAF 0048 48E7 F0E0 45EF 0020 40E7 46FC 2700 34BC FFFF 43F8 D3D4 7607 2079 0002 C708 B1D1 5C49 5FCB FFFA 6E2E 43E9 FFFA 3483 2551 0002 3569 0004 0006 41F8 D1A4 3003 E748 D0C0 43EA 0008 7207 22D0 22E8 0004 41E8 0040 51C9 FFF4 46DF 4CDF 070F 4EF9 0001 A264')
const ORGAN_RESTORE = bytes('48E7 F0E0 45EF 0020 3612 6B00 005A 40E7 46FC 2700 7007 9043 3200 D241 D240 D241 43F8 D3D4 D2C1 4A51 6B12 43F8 D3D4 7607 4A51 6B08 5C49 51CB FFF8 6028 22AA 0002 336A 0006 0004 41F8 D1A4 3003 E748 D0C0 43EA 0008 7207 2099 2159 0004 41E8 0040 51C9 FFF4 46DF 4CDF 070F 2F57 0048 4FEF 0048 31F8 B03E B040 4E75')
// What must be as the original game has it for the code to be right: the wait before the jsr, the pause's rts,
// stop_current_song's search (the slots and SongPointerTable) and ClearAllTrackAndSFXSlots' lea of the slots.
const ORGAN_AROUND = [
  { at: 0x7cfe, bytes: bytes('3F00 3038 B03E B078 B03E 67FA 301F') },
  { at: 0x7dcc, bytes: bytes('4E75') },
  { at: 0x1a30e, bytes: bytes('43F8 D3D4 7607 2079 0002 C708') },
  { at: 0x1ad54, bytes: bytes('41F8 D3D4') },
]
const organSave = hookedFix(ORGAN_SAVE_HOOK, ORGAN_SAVE, [])
const organRestore = hookedFix(ORGAN_RESTORE_HOOK, ORGAN_RESTORE, [])
const organResume: Part<boolean> = {
  detect(rom) {
    if (!ORGAN_AROUND.every((around) => is(rom, around.at, around.bytes))) return undefined
    const [save, restore] = [organSave.detect(rom), organRestore.detect(rom)]
    if (save === false && restore === false) return false
    return save === true && restore === true ? true : undefined
  },
  remove(rom) {
    organSave.remove(rom)
    organRestore.remove(rom)
  },
  apply(work, value) {
    organSave.apply(work, value)
    organRestore.apply(work, value)
  },
}

// ------------------------------------------------------ automatic goal replay
// After a normal goal the instant replay plays the last few seconds once by itself, then the game goes on to the
// face-off; any new press of A, B, C or Start on any pad ends it (docs/asm/goalreplay68k.asm, from Match Viewer's
// reading of the code, 2026-12-21). Two hooks:
// - Goal's .7 btst #gmclock,(gmode).w ($1481E), on a normal goal's path only (penalty shot and shootout goals branch
//   past it): stops recording 10 game loops after the goal, as EndPenaltyShotPlay does for a penalty shot, so the
//   buffer (458 records, a record a game loop, about 9 s) keeps the play before the goal rather than the
//   celebration, which runs about 6.4 s to the face-off's setup; and marks the goal at GOAL_REPLAY_FLAG, with the
//   goals there will be once it is counted, so a mark left by a game that was ended is dropped (as in any shootout).
// - InProgress's .4 bclr #6,(BA_PS_flags).w ($123BC), once the whistle's countdown, the referee and PenBuf are done
//   and before puckfaceoff's first call, so before a period's, overtime's or the game's end: plays the marked goal's
//   replay, 220 records back (about 4.4 s), with the pause menu's display (Pausemode's start and ending around
//   ReplayMode's). Its misconduct neighbour (MIS_APPLY_HOOK, $123B2) is the instruction before.
// The routines it calls must be the original game's; ReplayMap's place is read from ReplayMode's own movea.l.
const GOAL_REPLAY_HOOKS: EntryHook[] = [
  [{ at: 0x1481e, original: bytes('0838 0000 C2EA') }, GOAL_REPLAY_MARK],
  [{ at: 0x123bc, original: bytes('08B8 0006 C2F2') }, GOAL_REPLAY_PLAY],
]
const GOAL_REPLAY_VERSIONS = [GOAL_REPLAY_CODE, GOAL_REPLAY_CODE_FIRST]
const GOAL_REPLAY_AROUND: [number, Uint8Array][] = [
  [0x10f32, bytes('48E7 8080')], // forceblack
  [0x12b40, bytes('48E7 FFFE')], // ClrHor
  [0x12b94, bytes('48E7 FFFE')], // SetHor
  [0x11544, bytes('48E7 1040')], // DoFill
  [0x11738, bytes('42B8 CF32')], // DecompressGraphicsPlain
  [0xa004, bytes('247C')], // ReplayMode's movea.l #ReplayMap+8,a2
  [0xa448, bytes('31FC 00F0 DEB4')], // ShowReplayIcon
  [0xa48a, bytes('4EB9 0001')], // EraseReplayIcon
  [0xa4f6, bytes('B9FC FFFF 0000')], // suba4
  [0xa528, bytes('08B8 0006 C2F4')], // adda4
  [0xa68c, bytes('48E7 E082')], // RestoreReplayFrame
  [0xa8de, bytes('4A78 DEF0')], // updatereplay's tst.w (replaydelay).w
  [0x1702e, bytes('48E7 F8E0')], // SprSort
  [0x15ec0, bytes('48E7 FFFE')], // setvideo
  [0x11340, bytes('1038 BEF6')], // ReadJoy1-4
  [0x11358, bytes('1038 BEF7')],
  [0x11370, bytes('1038 BEF8')],
  [0x11388, bytes('1038 BEF9')],
  [0x9cdc, bytes('3F38 BF78')], // ReloadRinkGraphics
  [0x16cac, bytes('3838 B020')], // setupEASportsMap
  [0x16cc4, bytes('3838 B016')], // ReloadEnergyBarTiles
  [0x16cd2, bytes('3838 B01A')], // ReloadCrowdTiles
  [0x16cee, bytes('3838 B026')], // ReloadRefTiles
  [0x16ce0, bytes('3838 B026')], // ReloadRefHorTiles
  [0x16d0a, bytes('3838 B026')], // ReloadFaceOffMap
  [0x16cfc, bytes('3838 B01C')], // ReloadFaceOffTiles
  [0x12c04, bytes('48E7 E0F0')], // printscores1
]
const goalReplay: Part<boolean> = {
  detect(rom) {
    if (!GOAL_REPLAY_AROUND.every(([at, code]) => is(rom, at, code))) return undefined
    const base = GOAL_REPLAY_VERSIONS.map((code) => entriesBase(rom, GOAL_REPLAY_HOOKS, code)).find((b) => b !== null) ?? null
    if (base === null) return GOAL_REPLAY_HOOKS.every(([h]) => is(rom, h.at, h.original)) ? false : undefined
    return GOAL_REPLAY_HOOKS.every((h) => entryHooked(rom, h, base)) ? true : undefined
  },
  remove(rom) {
    for (const code of GOAL_REPLAY_VERSIONS) {
      const base = entriesBase(rom, GOAL_REPLAY_HOOKS, code)
      if (base === null) continue
      for (const h of GOAL_REPLAY_HOOKS) if (entryHooked(rom, h, base)) rom.set(h[0].original, h[0].at)
      erase(rom, base, code.length)
      return
    }
  },
  apply(work, value) {
    if (!value) return
    if (!GOAL_REPLAY_HOOKS.every(([h]) => is(work.rom, h.at, h.original))) {
      throw new HackError("This ROM's goal or faceoff code is not the original game's, so the goal replay cannot be added.")
    }
    const base = place(work, GOAL_REPLAY_CODE)
    for (const [h, entry] of GOAL_REPLAY_HOOKS) writeHook(work.rom, h, base + entry)
  },
}
// Whether this ROM has the first version, whose mark could outlive a game that was ended.
export const goalReplayOutdated = (rom: Uint8Array): boolean => goalReplay.detect(rom) === true && entriesBase(rom, GOAL_REPLAY_HOOKS, GOAL_REPLAY_CODE) === null

// ------------------------------------------------------ practice mode
// Practice, a sixth Play Mode on the Game Setup screen (docs/asm/practice68k.asm, from Match Viewer's reading of the
// code, 2026-12-21): the shootout, but the home team shoots every time, the shooters in turn, and it never ends;
// Pause > End Practice goes back to Game Setup. The menu takes 5 as it takes 4 (Shootout): each cmpi.w #4,(OptPlayMode).w
// in the menu, UpdatePlayoffLevel, TeamIcons and EncodePW is followed by a beq.w (made bge.w) or bne.w (made blt.w),
// so Practice is never taken for the playoffs ("2 or more and not 4"); OptionLimits and OptionLimits4Way allow 6
// modes. ChangeOption's mode part is the code's (PRACTICE_MODE): its bpl.w .0 becomes bra.w .1 and the restore's
// bne.w .2 bra.w .2, so the menu's saved options are kept between Shootout and Practice. SetupStart starts both as
// the shootout (OptPlayMode 0 and gmode2 bit 0) and marks Practice at PRACTICE_FLAG; in Practice with One - Visitor
// (OptNOP 2) it also makes both goaliemodes Manual (0), as a shootout leaves Goalies on Auto and the person would
// play no one (Match Viewer, 2026-12-21; the first version, PRACTICE_CODE_FIRST, did not). The practice pause list, after
// the code, is the ROM's PauseMenuItems with End Practice added; the code keeps that list's address at
// PRACTICE_ORIG_LIST, for Pausemode's movea.l (put back by remove).
const PRACTICE_FLIPS = [
  0x17ad2, 0x17af8, 0x1810c, 0xf7402, 0xf7464, 0xf74ba, 0xf74e4, 0xf7504, 0xf7550, 0xf757a, 0xf758c, 0xf75c2,
  0xf75e0, 0xf77a4, 0xf784e, 0xf788c, 0xf78a6, 0xf79d2, 0xf79ee, 0xf7a58, 0xf7af0, 0xf7bc2, 0xf7c10, 0xf8480,
]
const PRACTICE_CMPI = bytes('0C78 0004 D048')
// beq.w -> bge.w, bne.w -> blt.w
const PRACTICE_FLIP: Record<number, number> = { 0x67: 0x6c, 0x66: 0x6d }
// SetupStart's move.w (OptPlayMode).w,(TempOptPlayMode).w, which every game start passes, so each clears Practice's
// mark; the first two versions hooked its shootout-only move.w #0,(OptPlayMode).w, so a season shootout later in the
// same session still had the mark and ran as a practice (review of 2026-12-22).
const PRACTICE_START_HOOK: EntryHook = [{ at: 0xf847a, original: bytes('31F8 D048 D074') }, PRACTICE_START]
const PRACTICE_START_HOOK_FIRST: EntryHook = [{ at: 0xf848a, original: bytes('31FC 0000 D048') }, PRACTICE_START]
const PRACTICE_OTHER_HOOKS: EntryHook[] = [
  // EndPenaltyShotPlay's jsr (CountShootoutGoals).l: the NHL shootout hooks CountShootoutGoals' first test.
  [{ at: 0xf3dc, original: bytes('4EB9 000F C516') }, PRACTICE_COUNT],
  [{ at: 0xf7952, original: bytes('3038 D048 D042') }, PRACTICE_MODE],
]
const PRACTICE_HOOKS: EntryHook[] = [PRACTICE_START_HOOK, ...PRACTICE_OTHER_HOOKS]
// The versions: the code (its entries the same in each) and its hooks.
const PRACTICE_VERSIONS: { code: Uint8Array; hooks: EntryHook[] }[] = [
  { code: PRACTICE_CODE, hooks: PRACTICE_HOOKS },
  { code: PRACTICE_CODE_SECOND, hooks: [PRACTICE_START_HOOK_FIRST, ...PRACTICE_OTHER_HOOKS] },
  { code: PRACTICE_CODE_FIRST, hooks: [PRACTICE_START_HOOK_FIRST, ...PRACTICE_OTHER_HOOKS] },
]
// Both start sites, as the original game has them.
const practiceStartsOriginal = (rom: Uint8Array) => [PRACTICE_START_HOOK, PRACTICE_START_HOOK_FIRST].every(([h]) => is(rom, h.at, h.original))
const PRACTICE_PAUSE_AT = 0x7d2e // movea.l #PauseMenuItems,a0
const PRACTICE_PRINT_AT = 0xf7bf4 // jmp print
const PRACTICE_PRINT_ORIGINAL = bytes('4EF9 0001 1BA4')
const PRACTICE_EDITS = [
  { at: 0xf7958, original: bytes('6A00 0006'), hacked: bytes('6000 0020') },
  { at: 0xf7990, original: bytes('6600 0014'), hacked: bytes('6000 0014') },
]
// The Play Mode line's limit: the first word of OptionLimits and OptionLimits4Way (which the fighting patch points at
// its menu's copies).
function practiceLimits(rom: Uint8Array): number[] | null {
  const tables = genesisOptionLimits(rom)
  return tables.length === 2 && tables.every((at) => at % 2 === 0) ? tables : null
}
const practiceLimitsAre = (rom: Uint8Array, value: number) => practiceLimits(rom)?.every((at) => readU16(rom, at) === value) ?? false
// What must be as the original game has it: CountShootoutGoals' start, ExitToOpening.
const PRACTICE_AROUND: [number, Uint8Array][] = [
  [0xfc516, bytes('48E7 FFFE')],
  [0x172e4, bytes('3F3C 0078')],
]
const PRACTICE_ITEM_TEXT = '  End Practice    '
const PRACTICE_LIST_MOST = 15
// Where the code is, if SetupStart's hook calls it, its length and its version's hooks; its last long is OrigList,
// and the practice list follows it.
function practiceFound(rom: Uint8Array): { base: number; length: number; hooks: EntryHook[] } | null {
  for (const { code, hooks } of PRACTICE_VERSIONS) {
    const base = entriesBase(rom, hooks.slice(0, 1), code.subarray(0, code.length - 4))
    if (base !== null && base + code.length <= rom.length) return { base, length: code.length, hooks }
  }
  return null
}
// Whether this ROM has an earlier version: one whose season shootouts after a practice never ended (and in the first,
// One - Visitor left the goalie on the menu's Goalies setting).
export const practiceOutdated = (rom: Uint8Array): boolean => practiceMode.detect(rom) === true && practiceFound(rom)?.hooks !== PRACTICE_HOOKS
const practiceFlipped = (rom: Uint8Array, at: number) => is(rom, at, PRACTICE_CMPI) && Object.values(PRACTICE_FLIP).includes(rom[at + 6]) && rom[at + 7] === 0
const practiceOriginal = (rom: Uint8Array, at: number) => is(rom, at, PRACTICE_CMPI) && rom[at + 6] in PRACTICE_FLIP && rom[at + 7] === 0
const practiceMode: Part<boolean> = {
  detect(rom) {
    if (!PRACTICE_AROUND.every(([at, code]) => is(rom, at, code)) || PRACTICE_PRINT_AT + 6 > rom.length) return undefined
    if (
      practiceStartsOriginal(rom) &&
      PRACTICE_OTHER_HOOKS.every(([h]) => is(rom, h.at, h.original)) &&
      PRACTICE_EDITS.every((edit) => is(rom, edit.at, edit.original)) &&
      practiceLimitsAre(rom, 5) &&
      PRACTICE_FLIPS.every((at) => practiceOriginal(rom, at)) &&
      readU16(rom, PRACTICE_PAUSE_AT) === 0x207c &&
      is(rom, PRACTICE_PRINT_AT, PRACTICE_PRINT_ORIGINAL)
    ) {
      return false
    }
    const found = practiceFound(rom)
    if (found === null) return undefined
    const { base, length, hooks } = found
    const on =
      hooks.every((h) => entryHooked(rom, h, base)) &&
      PRACTICE_EDITS.every((edit) => is(rom, edit.at, edit.hacked)) &&
      practiceLimitsAre(rom, 6) &&
      PRACTICE_FLIPS.every((at) => practiceFlipped(rom, at)) &&
      readU16(rom, PRACTICE_PAUSE_AT) === OP_JSR &&
      readU32(rom, PRACTICE_PAUSE_AT + 2) === base + PRACTICE_PAUSE &&
      readU16(rom, PRACTICE_PRINT_AT) === 0x4ef9 &&
      readU32(rom, PRACTICE_PRINT_AT + 2) === base + PRACTICE_PRINT &&
      genesisMenuList(rom, base + length, MENU_ITEM, PRACTICE_LIST_MOST) !== null
    return on ? true : undefined
  },
  remove(rom) {
    const found = practiceFound(rom)
    if (found === null) return
    const { base, length, hooks } = found
    for (const h of hooks) if (entryHooked(rom, h, base)) rom.set(h[0].original, h[0].at)
    for (const edit of PRACTICE_EDITS) if (is(rom, edit.at, edit.hacked)) rom.set(edit.original, edit.at)
    for (const at of practiceLimits(rom) ?? []) if (readU16(rom, at) === 6) writeU16(rom, at, 5)
    for (const at of PRACTICE_FLIPS) {
      if (practiceFlipped(rom, at)) rom[at + 6] = Number(Object.keys(PRACTICE_FLIP).find((k) => PRACTICE_FLIP[Number(k)] === rom[at + 6]))
    }
    if (readU16(rom, PRACTICE_PAUSE_AT) === OP_JSR && readU32(rom, PRACTICE_PAUSE_AT + 2) === base + PRACTICE_PAUSE) {
      writeU16(rom, PRACTICE_PAUSE_AT, 0x207c)
      writeU32(rom, PRACTICE_PAUSE_AT + 2, readU32(rom, base + length - 4))
    }
    if (readU16(rom, PRACTICE_PRINT_AT) === 0x4ef9 && readU32(rom, PRACTICE_PRINT_AT + 2) === base + PRACTICE_PRINT) {
      rom.set(PRACTICE_PRINT_ORIGINAL, PRACTICE_PRINT_AT)
    }
    const list = genesisMenuList(rom, base + length, MENU_ITEM, PRACTICE_LIST_MOST)
    erase(rom, base, length + (list ? list.length + MENU_LIST_END.length : 0))
  },
  apply(work, value) {
    if (!value) return
    const rom = work.rom
    const orig = readU16(rom, PRACTICE_PAUSE_AT) === 0x207c ? readU32(rom, PRACTICE_PAUSE_AT + 2) : -1
    const list = orig >= 0 && orig < rom.length ? genesisMenuList(rom, orig, MENU_ITEM, PRACTICE_LIST_MOST - 1) : null
    if (
      !list ||
      !PRACTICE_AROUND.every(([at, code]) => is(rom, at, code)) ||
      !practiceStartsOriginal(rom) ||
      !PRACTICE_OTHER_HOOKS.every(([h]) => is(rom, h.at, h.original)) ||
      !PRACTICE_EDITS.every((edit) => is(rom, edit.at, edit.original)) ||
      !practiceLimitsAre(rom, 5) ||
      !PRACTICE_FLIPS.every((at) => practiceOriginal(rom, at)) ||
      !is(rom, PRACTICE_PRINT_AT, PRACTICE_PRINT_ORIGINAL)
    ) {
      throw new HackError("This ROM's Game Setup or shootout code is not the original game's, so Practice cannot be added.")
    }
    const size = PRACTICE_CODE.length + list.length + MENU_ITEM + 4 + MENU_LIST_END.length
    const claimed = claimSpace(work.rom, size, true)
    if (!claimed) throw new HackError(`There is no room left in this ROM for the code this needs.${fullRomReason(work.rom)}`)
    work.rom = claimed.rom
    const base = claimed.at
    const blob = new Uint8Array(size)
    const view = new DataView(blob.buffer)
    blob.set(PRACTICE_CODE)
    view.setUint32(PRACTICE_ORIG_LIST, orig)
    let at = PRACTICE_CODE.length
    blob.set(list, at)
    at += list.length
    view.setUint16(at, MENU_ITEM)
    blob.set(ascii(PRACTICE_ITEM_TEXT), at + 2)
    view.setUint32(at + MENU_ITEM, base + PRACTICE_END)
    blob.set(MENU_LIST_END, at + MENU_ITEM + 4)
    work.rom.set(blob, base)
    for (const [h, entry] of PRACTICE_HOOKS) writeHook(work.rom, h, base + entry)
    for (const edit of PRACTICE_EDITS) work.rom.set(edit.hacked, edit.at)
    for (const limit of practiceLimits(work.rom) ?? []) writeU16(work.rom, limit, 6)
    for (const flip of PRACTICE_FLIPS) work.rom[flip + 6] = PRACTICE_FLIP[work.rom[flip + 6]]
    writeU16(work.rom, PRACTICE_PAUSE_AT, OP_JSR)
    writeU32(work.rom, PRACTICE_PAUSE_AT + 2, base + PRACTICE_PAUSE)
    writeU16(work.rom, PRACTICE_PRINT_AT, 0x4ef9)
    writeU32(work.rom, PRACTICE_PRINT_AT + 2, base + PRACTICE_PRINT)
  },
}

// ------------------------------------------------------ the ROM bot
// Match Viewer's computer opponent (rombot.ts): its code and the goals it follows, each at any even address (put in one
// right behind the other, but found wherever they are), and seven places in the game. Three jump into the code: FigureJoy's end (pad 2 given the computer's team), periodicevents' PenaltyManager call (its turn, each game
// loop) and updateplayers' ReadJoy2 call (its buttons). Four tests of cont2team read its copy at $FFEA02 instead: the
// computer's faceoff line, its goalie pull and his return, and the name entry. Match Viewer's own ROMs have the marker
// with the version's top bit clear: their places are not the original's nor these, so they read as not known.
const ROM_BOT_TURN_AT = 0x799e
const ROM_BOT_JUMPS: { at: number; original: Uint8Array; op: number; entry: (version: RomBotVersion) => number }[] = [
  { at: 0x17fe0, original: bytes('4CDF 030F 4E75'), op: 0x4ef9, entry: () => 0xc },
  { at: ROM_BOT_TURN_AT, original: bytes('4EB9 0001 1FF2'), op: OP_JSR, entry: ({ turn }) => turn },
  { at: 0xad32, original: bytes('6100 6624 7802'), op: OP_JSR, entry: ({ pad }) => pad },
]
const ROM_BOT_TESTS: { at: number; original: Uint8Array; hacked: Uint8Array }[] = [
  ...[0xf5aa, 0xf702, 0xf73a].map((at) => ({ at, original: bytes('B078 C32A'), hacked: bytes('B078 EA02') })),
  { at: 0xfbbb0, original: bytes('4A78 C32A'), hacked: bytes('4A78 EA02') },
]
const romBotOriginal = (rom: Uint8Array) => [...ROM_BOT_JUMPS, ...ROM_BOT_TESTS].every((place) => is(rom, place.at, place.original))
// Where the bot's code is, if its turn's jsr goes to it, and which version: the same but for the level byte and, in those
// that follow goals, where its goals are. `parts` are the code and the goals.
function romBotBlock(rom: Uint8Array): { base: number; version: RomBotVersion; parts: { at: number; size: number }[]; earlier: boolean } | null {
  if (ROM_BOT_TURN_AT + 6 > rom.length || readU16(rom, ROM_BOT_TURN_AT) !== OP_JSR) return null
  const turnAt = readU32(rom, ROM_BOT_TURN_AT + 2)
  const varies = ({ goalsAt, lineAt }: RomBotVersion, i: number) =>
    i === ROM_BOT_LEVEL_AT || (goalsAt !== null && i >= goalsAt && i < goalsAt + 4) || i === lineAt
  const version = romBotVersions().find((known) => {
    const base = turnAt - known.turn
    return base >= 0 && base + known.code.length <= rom.length && known.code.every((byte, i) => rom[base + i] === byte || varies(known, i))
  })
  if (!version) return null
  const base = turnAt - version.turn
  const parts = [{ at: base, size: version.code.length }]
  if (version.goalsAt !== null) {
    // The long may be negative.
    const at = (base + version.goalsAt + readU32(rom, base + version.goalsAt)) % 0x100000000
    if (!is(rom, at, romBotGoals())) return null
    parts.push({ at, size: romBotGoals().length })
  }
  return { base, version, parts, earlier: version !== romBotVersions()[0] }
}
// Whether the ROM has one of the bot's earlier versions. Any Apply puts the current one in, where it has the room.
export const romBotOutdated = (rom: Uint8Array): boolean => romBotBlock(rom)?.earlier === true
// Puts the bot at `base`, and its goals, if the version has them, at `goalsAt`, whose room is unused.
export function putRomBot(rom: Uint8Array, base: number, level: Exclude<RomBot, 'off'>, version = romBotVersions()[0], goalsAt = base + version.code.length): void {
  rom.set(version.code, base)
  rom[base + ROM_BOT_LEVEL_AT] = ROM_BOT_LEVELS[level]
  if (version.goalsAt !== null) {
    rom.set(romBotGoals(), goalsAt)
    writeU32(rom, base + version.goalsAt, goalsAt - (base + version.goalsAt))
  }
  for (const jump of ROM_BOT_JUMPS) {
    writeU16(rom, jump.at, jump.op)
    writeU32(rom, jump.at + 2, base + jump.entry(version))
  }
  for (const test of ROM_BOT_TESTS) rom.set(test.hacked, test.at)
}
const romBot: Part<RomBot> = {
  detect(rom) {
    if (romBotOriginal(rom)) return 'off'
    const bot = romBotBlock(rom)
    if (!bot) return undefined
    const { base, version } = bot
    if (!ROM_BOT_JUMPS.every((jump) => readU16(rom, jump.at) === jump.op && readU32(rom, jump.at + 2) === base + jump.entry(version))) return undefined
    if (!ROM_BOT_TESTS.every((test) => is(rom, test.at, test.hacked))) return undefined
    // The top bit goes with the Difficulty line, whose places have to be as it leaves them.
    const byte = rom[base + ROM_BOT_LEVEL_AT]
    const line = romBotLineIn(rom)
    if (version.lineAt !== null && byte >= 0x80 && !line) return undefined
    const level = (Object.keys(ROM_BOT_LEVELS) as Exclude<RomBot, 'off'>[]).find((key) => ROM_BOT_LEVELS[key] === (line ? byte & 0x7f : byte))
    // Any other level plays as Expert, and so does Original without the line.
    return level === undefined || (level === 'original' && !line) ? 'expert' : level
  },
  remove(rom) {
    takeOutRomBotLine(rom)
    const bot = romBotBlock(rom)
    if (!bot) return
    for (const place of [...ROM_BOT_JUMPS, ...ROM_BOT_TESTS]) rom.set(place.original, place.at)
    for (const part of bot.parts) erase(rom, part.at, part.size)
  },
  apply(work, value) {
    if (value === 'off') return
    if (!romBotOriginal(work.rom)) throw new HackError("This ROM's code is not the original game's where the ROM bot goes in, so the bot cannot be added.")
    const version = work.earlierRomBot ?? romBotVersions()[0]
    const size = romBotSize(version)
    const claimed = claimSpace(work.rom, size, true)
    if (!claimed) {
      throw new HackError(`The ROM bot needs ${Math.ceil(size / 1024)} KB of room, and this ROM does not have that much left. Turn it or other options off to apply the rest.${fullRomReason(work.rom)}`)
    }
    work.rom = claimed.rom
    putRomBot(work.rom, claimed.at, value, version)
  },
}
// The bot's Difficulty line on Game Setup, after the bot: fighting, whose menu line it goes below, is in by then.
function applyRomBotLine(work: Work, wanted: HackChoices): void {
  if (!wanted.romBotLine || wanted.romBot === 'off') return
  const bot = romBotBlock(work.rom)
  if (!bot || bot.version.lineAt === null || !putRomBotLine(work.rom, bot.base)) {
    throw new HackError("The ROM bot's Difficulty line can't go into this ROM: its Game Setup menu is not the original game's, with or without the Fighting line. Turn the line off to apply the rest; the bot then stays at the level you choose.")
  }
}

// ------------------------------------------------------ giveaways and takeaways
// Each player's giveaways and takeaways, counted as the NHL94 Match Viewer
// project counts them: the puck carrier changing from one team to the other
// with no whistle between. A takeaway for a skater of the new carrier's team
// who forced it (a stick steal, puckstick's; or a check that knocked the
// carrier down, FallDown); else a giveaway for the player who lost it (a pass
// picked off, the puck lost, run into the other team's goalie or poked off by
// them: goalies get no takeaways, as in Match Viewer's statistics). Not a
// shot (doshot forgets the carrier), a faceoff win (sf3fo), a pass between
// teammates, or a pass the other team's goalie collects (a dump-in: dopass
// marks the puck passed); nothing in a highlight or a shootout. NOSE4Web's
// first version (14 November 2026) credited the forcer whatever their team
// (Match Viewer found goalies given takeaways when their own skater ran the
// puck into them) and called every puck a goalie collected a dump-in.
// - The counts, a byte a roster place (32 a team, home first): giveaways at
//   $FFE810, takeaways at $FFE850; the last carrier's spot on the ice
//   $FFE800 and their roster place $FFE804 (kept from their pickup: the player
//   counted, whoever is in their spot by the time the puck is picked up), who
//   forced the puck loose $FFE802 ($FFFF none) and their roster place $FFE805;
//   each team's totals at its team struct +
//   $2232 / $2234 (home $FFE900, visitors $FFEC64), in room Match Viewer
//   found unused in every recorded game, well past smozROM's plus-minus log
//   (from $FFDEF4, 14 bytes a goal). Cleared at each game's start
//   (StartGame's .noso, $77B8).
// - puckglue's move.w SCnum(a2),d0 / move.w d0,(puckc).w ($15288) counts;
//   the steals' move.w SCnum(a0),(lastplayer).w ($151BC, $15548), FallDown's
//   st (puckc).w / btst #gmhl ($143FA), dopass's st (puckc).w / move.b
//   #$10,nopuck(a3) ($BC6E) and doshot's bset #sf2shot ($C340) say why the
//   puck came loose.
// - A pass at the net counts as a shot, as Match Viewer counts it: picked up
//   by the other team once it has reached the goalie or the goal line, it is
//   no giveaway (before that, it is). puckgoalie's bclr #2,(sflags4).w ($154EE), on every touch of
//   the goalie, holds too, before its carried-puck test, forgets the passer
//   of a pass (Match Viewer's code); and dopass's .notgoalie, move.w
//   (puckvx).w,d0 / move.w (puckvy).w,d1 ($BDD8), once the puck's speed is
//   set (dump-ins and one-timer passes too), marks the pass one at the net:
//   released in the attacking zone (puck y past the blue line, $58, toward
//   the net the passer shoots at, pfgoal: the top's goal line y $108, the
//   bottom's -$108), 20 or more in front of the goal line, moving toward it,
//   its line crossing the goal line within 40 of the middle (x 0): x + vx *
//   (goal line - y) / vy, muls / divs. The mark is the cause, $FFFD at the
//   top's net, $FFFC at the bottom's (the puck's y is on that side), with the
//   passer kept: a pass to everything else, the other team's skater picking
//   it up a giveaway. The passer is forgotten (carrier and cause $FFFF) once
//   the pass has reached the goal line or the goalie, as Match Viewer counts
//   it: pucknorm's bsr.w PuckIChk / bsr.w ChkOffsides ($FF86), each frame of
//   a loose puck, calls them and looks at the puck's y (y $108 or more at
//   the top, -$108 or less at the bottom; one that comes back out has been
//   seen as it crossed); checkgoal's st (collflag).w / cmpi.w #$D,OldZpos(a3)
//   ($14664), the puck touching a net, its top too (off the post or
//   the net's front, where the puck, set back to where it was, may not have
//   reached the line: the net at y $10C, 2 deep, the puck's radius 5); and
//   a2touchpuck's move.w (a2),(ltx).w /
//   move.w Ypos(a2),(lty).w ($1013E), on every touch, by a goalie: puckgoalie
//   (which calls it), and the puck off their stick or their body (puckstick's
//   deflection, puckbody), which do not go through puckgoalie. NOSE4Web's
//   version of 18 November 2026 (bfda480) forgot the passer as it released
//   a pass at the net, so one picked off in the slot was no giveaway; its
//   version of 15 November 2026 had neither the goalie's touch nor the pass
//   at the net. Both recognised, and replaced.
// - No whistle between: from the whistle to the end of the ref's sequence
//   (gmpen, gmode bit 2: set by Stop4Pen at every stoppage, cleared by
//   InProgress as the faceoff or the penalty shot comes), the carrier and the
//   cause are forgotten, each frame at pucknorm's hook and at every pickup,
//   which is not counted. The play goes on after the whistle (pucknorm runs its
//   collision checks with the clock stopped), and a pickup then, or the
//   shooter's at a penalty shot (no faceoff, so no sf3fo), was counted against
//   the carrier before the whistle. The entries +0 and +2C go through two
//   short parts at the code's end (+$280, +$29C) for it. NOSE4Web's later
//   version of 18 November 2026 (1d24880) had neither: recognised, and
//   replaced.
// - Game Stats has a row more, "Give/Takeaways" (giveaways / takeaways):
//   DisplayStats' row count and table ($FDE5E with penalties, $FDE6C
//   without) come from code with the ROM's tables and the new row, and the
//   scroll limits ($FDCBC, $FDCCA) are a row further ($80, $40; Match Viewer).
// The code; a version's DisplayStats tables are its lea (pc)s' extension words, patched (gtCode); and how many of
// GT_HOOKS it has (the first so many).
interface GtVersion {
  code: Uint8Array
  tableA: number
  tableB: number
  hooks: number
}
const GT_VERSIONS: GtVersion[] = [
  { code: bytes('6000 027E 6000 0114 6000 0124 6000 014A 6000 015A 6000 017C 6000 0180 6000 0128 6000 0182 6000 0194 6000 01E8 6000 026E 6000 0240 302A 0052 31C0 B7AA 48E7 E0C0 0838 0004 C2EA 6600 0088 0838 0000 C2FA 666C 0838 0004 C2F0 6664 3238 E800 6B5E EF49 41F8 B04A D0C1 1428 0062 122A 0062 B302 0802 0006 6746 3238 E802 4A41 6A06 4641 6730 6028 EF49 43F8 B04A D2C1 4A69 0034 6720 1429 0062 102A 0062 B102 0802 0006 6610 1038 E805 7402 612A 6010 4A6A 0034 670A 2248 1038 E804 7400 6118 31EA 0052 E800 11EA 0066 E804 31FC FFFF E802 4CDF 0307 4E75 0240 00FF 0C40 0020 6438 0829 0006 0062 6704 0640 0020 41F8 E810 4A42 6704 41F8 E850 0C30 00FF 0000 6704 5230 0000 41F8 E900 0829 0006 0062 6704 41F8 EC64 5270 2000 4E75 31E8 0052 BEDA 31EA 0052 E802 11EA 0066 E805 4E75 50F8 B7AA 31EB 0052 E802 11EB 0066 E805 0838 0004 C2EA 4E75 50F8 B7AA 177C 0010 005E 31FC FFFE E802 4E75 08F8 0004 C2EE 31FC FFFF E800 31FC FFFF E802 4E75 4278 C472 4278 C5DC 21FC FFFF FFFF E800 41F8 E810 701F 4298 51C8 FFFC 42B8 E900 42B8 EC64 4E75 7C0F 43FA FFFC 4E75 3C3C 000B 43FA FFFA 4E75 08B8 0002 C2F4 0C78 FFFE E802 6606 31FC FFFF E800 4E75 3238 B774 3038 B75E 082B 0007 0062 6604 4440 4441 0C40 0058 6D34 4A41 6F30 0440 0108 4440 0C40 0014 6D24 C1F8 B772 81C1 691C D078 B74A 0640 0028 0C40 0050 620E 70FD 4A78 B75E 6A02 5340 31C0 E802 3038 B772 3238 B774 4E75 31D2 BF7C 31EA 0014 BF7E 4A6A 0034 6618 0C78 FFFD E802 6708 0C78 FFFC E802 6608 21FC FFFF FFFF E800 4E75 4EB9 0001 0246 0C78 FFFD E802 660A 0C78 0108 B75E 6C12 6018 0C78 FFFC E802 6610 0C78 FEF8 B75E 6E08 21FC FFFF FFFF E800 4EF9 0000 FFEA 50F8 BFA0 61AA 0C6B 000D 0024 4E75 0838 0002 C2EA 6700 FDAC 302A 0052 31C0 B7AA 21FC FFFF FFFF E800 4E75 0838 0002 C2EA 6708 21FC FFFF FFFF E800 6000 FF8E'), tableA: 0x196, tableB: 0x1a0, hooks: 14 },
  // NOSE4Web's later version of 18 November 2026 (1d24880), which counted a pickup in a stoppage (after the whistle,
  // before the ref's sequence ends) against the carrier before the whistle: recognised, and replaced when the hacks are
  // next applied.
  { code: bytes('6000 0032 6000 0114 6000 0124 6000 014A 6000 015A 6000 017C 6000 0180 6000 0128 6000 0182 6000 0194 6000 01E8 6000 020E 6000 0240 302A 0052 31C0 B7AA 48E7 E0C0 0838 0004 C2EA 6600 0088 0838 0000 C2FA 666C 0838 0004 C2F0 6664 3238 E800 6B5E EF49 41F8 B04A D0C1 1428 0062 122A 0062 B302 0802 0006 6746 3238 E802 4A41 6A06 4641 6730 6028 EF49 43F8 B04A D2C1 4A69 0034 6720 1429 0062 102A 0062 B102 0802 0006 6610 1038 E805 7402 612A 6010 4A6A 0034 670A 2248 1038 E804 7400 6118 31EA 0052 E800 11EA 0066 E804 31FC FFFF E802 4CDF 0307 4E75 0240 00FF 0C40 0020 6438 0829 0006 0062 6704 0640 0020 41F8 E810 4A42 6704 41F8 E850 0C30 00FF 0000 6704 5230 0000 41F8 E900 0829 0006 0062 6704 41F8 EC64 5270 2000 4E75 31E8 0052 BEDA 31EA 0052 E802 11EA 0066 E805 4E75 50F8 B7AA 31EB 0052 E802 11EB 0066 E805 0838 0004 C2EA 4E75 50F8 B7AA 177C 0010 005E 31FC FFFE E802 4E75 08F8 0004 C2EE 31FC FFFF E800 31FC FFFF E802 4E75 4278 C472 4278 C5DC 21FC FFFF FFFF E800 41F8 E810 701F 4298 51C8 FFFC 42B8 E900 42B8 EC64 4E75 7C0F 43FA FFFC 4E75 3C3C 000B 43FA FFFA 4E75 08B8 0002 C2F4 0C78 FFFE E802 6606 31FC FFFF E800 4E75 3238 B774 3038 B75E 082B 0007 0062 6604 4440 4441 0C40 0058 6D34 4A41 6F30 0440 0108 4440 0C40 0014 6D24 C1F8 B772 81C1 691C D078 B74A 0640 0028 0C40 0050 620E 70FD 4A78 B75E 6A02 5340 31C0 E802 3038 B772 3238 B774 4E75 31D2 BF7C 31EA 0014 BF7E 4A6A 0034 6618 0C78 FFFD E802 6708 0C78 FFFC E802 6608 21FC FFFF FFFF E800 4E75 4EB9 0001 0246 0C78 FFFD E802 660A 0C78 0108 B75E 6C12 6018 0C78 FFFC E802 6610 0C78 FEF8 B75E 6E08 21FC FFFF FFFF E800 4EF9 0000 FFEA 50F8 BFA0 61AA 0C6B 000D 0024 4E75'), tableA: 0x196, tableB: 0x1a0, hooks: 14 },
  // NOSE4Web's version of 18 November 2026 (bfda480), which forgot the passer of a pass at the net as it was released
  // (a pass at the net picked off before it reached the goal line was no giveaway): recognised, and replaced when the
  // hacks are next applied.
  { code: bytes('6000 0026 6000 0108 6000 0118 6000 013E 6000 014E 6000 0170 6000 0174 6000 011C 6000 0176 6000 0188 302A 0052 31C0 B7AA 48E7 E0C0 0838 0004 C2EA 6600 0088 0838 0000 C2FA 666C 0838 0004 C2F0 6664 3238 E800 6B5E EF49 41F8 B04A D0C1 1428 0062 122A 0062 B302 0802 0006 6746 3238 E802 0C41 FFFE 672C 4A41 6B2E EF49 43F8 B04A D2C1 4A69 0034 6720 1429 0062 102A 0062 B102 0802 0006 6610 1038 E805 7402 612A 6010 4A6A 0034 670A 2248 1038 E804 7400 6118 31EA 0052 E800 11EA 0066 E804 31FC FFFF E802 4CDF 0307 4E75 0240 00FF 0C40 0020 6438 0829 0006 0062 6704 0640 0020 41F8 E810 4A42 6704 41F8 E850 0C30 00FF 0000 6704 5230 0000 41F8 E900 0829 0006 0062 6704 41F8 EC64 5270 2000 4E75 31E8 0052 BEDA 31EA 0052 E802 11EA 0066 E805 4E75 50F8 B7AA 31EB 0052 E802 11EB 0066 E805 0838 0004 C2EA 4E75 50F8 B7AA 177C 0010 005E 31FC FFFE E802 4E75 08F8 0004 C2EE 31FC FFFF E800 31FC FFFF E802 4E75 4278 C472 4278 C5DC 21FC FFFF FFFF E800 41F8 E810 701F 4298 51C8 FFFC 42B8 E900 42B8 EC64 4E75 7C0F 43FA FFFC 4E75 3C3C 000B 43FA FFFA 4E75 08B8 0002 C2F4 0C78 FFFE E802 6606 31FC FFFF E800 4E75 3238 B774 3038 B75E 082B 0007 0062 6604 4440 4441 0C40 0058 6D2E 4A41 6F2A 0440 0108 4440 0C40 0014 6D1E C1F8 B772 81C1 6916 D078 B74A 0640 0028 0C40 0050 6208 21FC FFFF FFFF E800 3038 B772 3238 B774 4E75'), tableA: 0x18a, tableB: 0x194, hooks: 11 },
  // NOSE4Web's version of 15 November 2026 (7ad4a23), without the goalie's touch and the pass at the net (a pass
  // shot picked up by the other team off the goalie or wide was a giveaway): recognised, and replaced when the
  // hacks are next applied.
  { code: bytes('6000 001E 6000 0100 6000 0110 6000 0136 6000 0146 6000 0168 6000 016C 6000 0114 302A 0052 31C0 B7AA 48E7 E0C0 0838 0004 C2EA 6600 0088 0838 0000 C2FA 666C 0838 0004 C2F0 6664 3238 E800 6B5E EF49 41F8 B04A D0C1 1428 0062 122A 0062 B302 0802 0006 6746 3238 E802 0C41 FFFE 672C 4A41 6B2E EF49 43F8 B04A D2C1 4A69 0034 6720 1429 0062 102A 0062 B102 0802 0006 6610 1038 E805 7402 612A 6010 4A6A 0034 670A 2248 1038 E804 7400 6118 31EA 0052 E800 11EA 0066 E804 31FC FFFF E802 4CDF 0307 4E75 0240 00FF 0C40 0020 6438 0829 0006 0062 6704 0640 0020 41F8 E810 4A42 6704 41F8 E850 0C30 00FF 0000 6704 5230 0000 41F8 E900 0829 0006 0062 6704 41F8 EC64 5270 2000 4E75 31E8 0052 BEDA 31EA 0052 E802 11EA 0066 E805 4E75 50F8 B7AA 31EB 0052 E802 11EB 0066 E805 0838 0004 C2EA 4E75 50F8 B7AA 177C 0010 005E 31FC FFFE E802 4E75 08F8 0004 C2EE 31FC FFFF E800 31FC FFFF E802 4E75 4278 C472 4278 C5DC 21FC FFFF FFFF E800 41F8 E810 701F 4298 51C8 FFFC 42B8 E900 42B8 EC64 4E75 7C0F 43FA FFFC 4E75 3C3C 000B 43FA FFFA 4E75'), tableA: 0x182, tableB: 0x18c, hooks: 9 },
  // NOSE4Web's version of 14 November 2026 (dbc898a), which credited whoever held the carrier's or forcer's spot on
  // the ice when the puck was picked up (a line change while it was loose, the player come on): recognised, and
  // replaced when the hacks are next applied.
  { code: bytes('6000 001E 6000 00F4 6000 00FE 6000 011E 6000 012E 6000 0150 6000 0154 6000 00FC 302A 0052 31C0 B7AA 48E7 E0C0 0838 0004 C2EA 6678 0838 0000 C2FA 6664 0838 0004 C2F0 665C 3238 E800 6B56 EF49 41F8 B04A D0C1 1428 0062 122A 0062 B302 0802 0006 673E 3238 E802 0C41 FFFE 6728 4A41 6B2A EF49 43F8 B04A D2C1 4A69 0034 671C 1429 0062 102A 0062 B102 0802 0006 660C 7402 6120 600C 4A6A 0034 6706 2248 7400 6112 31EA 0052 E800 31FC FFFF E802 4CDF 0307 4E75 7000 1029 0066 6B3E 0C00 0020 6438 0829 0006 0062 6704 0640 0020 41F8 E810 4A42 6704 41F8 E850 0C30 00FF 0000 6704 5230 0000 41F8 E900 0829 0006 0062 6704 41F8 EC64 5270 2000 4E75 31E8 0052 BEDA 31EA 0052 E802 4E75 50F8 B7AA 31EB 0052 E802 0838 0004 C2EA 4E75 50F8 B7AA 177C 0010 005E 31FC FFFE E802 4E75 08F8 0004 C2EE 31FC FFFF E800 31FC FFFF E802 4E75 4278 C472 4278 C5DC 21FC FFFF FFFF E800 41F8 E810 701F 4298 51C8 FFFC 42B8 E900 42B8 EC64 4E75 7C0F 43FA FFFC 4E75 3C3C 000B 43FA FFFA 4E75'), tableA: 0x16a, tableB: 0x174, hooks: 9 },
]
const GT_HOOKS: [Hook, number][] = [
  [{ at: 0x15288, original: bytes('302A 0052 31C0 B7AA') }, 0],
  [{ at: 0x151bc, original: bytes('31E8 0052 BEDA') }, 4],
  [{ at: 0x15548, original: bytes('31E8 0052 BEDA') }, 4],
  [{ at: 0x143fa, original: bytes('50F8 B7AA 0838 0004 C2EA') }, 8],
  [{ at: 0xc340, original: bytes('08F8 0004 C2EE') }, 0xc],
  [{ at: 0x77b8, original: bytes('4278 C472 4278 C5DC') }, 0x10],
  [{ at: 0xfde5e, original: bytes('7C0E 43FA 0148') }, 0x14],
  [{ at: 0xfde6c, original: bytes('3C3C 000A 43FA 0226') }, 0x18],
  [{ at: 0xbc6e, original: bytes('50F8 B7AA 177C 0010 005E') }, 0x1c],
  [{ at: 0x154ee, original: bytes('08B8 0002 C2F4') }, 0x20],
  [{ at: 0xbdd8, original: bytes('3038 B772 3238 B774') }, 0x24],
  [{ at: 0x1013e, original: bytes('31D2 BF7C 31EA 0014 BF7E') }, 0x28],
  [{ at: 0xff86, original: bytes('6100 02BE 6100 005E') }, 0x2c],
  [{ at: 0x14664, original: bytes('50F8 BFA0 0C6B 000D 0024') }, 0x30],
]
const GT_LIMITS = [
  { at: 0xfdcbc, original: 0x70, hacked: 0x80 },
  { at: 0xfdcca, original: 0x30, hacked: 0x40 },
]
const GT_TABLE = 0xfdfaa
const GT_TABLE_NO_PEN = 0xfe098
// The row: its label (length word: 2 + the letters, even), then the team struct offsets of the two totals.
const GT_ROW = bytes('0010' + [...'Give/Takeaways'].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '2232 2234')
// A table of the ROM's: `rows` rows of a label and two offsets.
function gtTable(rom: Uint8Array, at: number, rows: number): Uint8Array | null {
  let end = at
  for (let i = 0; i < rows; i++) {
    const length = readU16(rom, end)
    if (length < 2 || length > 40 || length % 2) return null
    end += length + 4
  }
  return rom.slice(at, end)
}
// The code, with the ROM's two tables and the row after each.
function gtCode(rom: Uint8Array, version: GtVersion = GT_VERSIONS[0]): Uint8Array | null {
  const withPen = gtTable(rom, GT_TABLE, 15)
  const noPen = gtTable(rom, GT_TABLE_NO_PEN, 11)
  if (!withPen || !noPen) return null
  const { code: body } = version
  const code = new Uint8Array(body.length + withPen.length + noPen.length + 2 * GT_ROW.length)
  code.set(body)
  let at = body.length
  const tableA = at
  code.set(withPen, at)
  code.set(GT_ROW, (at += withPen.length))
  const tableB = (at += GT_ROW.length)
  code.set(noPen, at)
  code.set(GT_ROW, at + noPen.length)
  // TBLA's and TBLB's lea (pc): the displacement from the extension word.
  writeU16(code, version.tableA, tableA - version.tableA)
  writeU16(code, version.tableB, tableB - version.tableB)
  return code
}
// Where the code is, and how long (this version's or an earlier one: `version`, its place in GT_VERSIONS).
function gtIn(rom: Uint8Array): { base: number; length: number; hooks: number; version: number } | null {
  const base = readU16(rom, GT_HOOKS[0][0].at) === OP_JSR ? readU32(rom, GT_HOOKS[0][0].at + 2) : -1
  if (base < 0) return null
  if (!GT_LIMITS.every((l) => readU16(rom, l.at) === l.hacked)) return null
  for (const [index, version] of GT_VERSIONS.entries()) {
    const code = gtCode(rom, version)
    if (!code || base + code.length > rom.length || !is(rom, base, code)) continue
    const hooks = GT_HOOKS.slice(0, version.hooks)
    for (const [i, [hook, entry]] of hooks.entries()) {
      // The posts code may hold DisplayStats' table places, with this row in its tables.
      if (postsOwns(rom, i)) continue
      if (readU16(rom, hook.at) !== OP_JSR || readU32(rom, hook.at + 2) !== base + entry) return null
      for (let o = 6; o < hook.original.length; o += 2) if (readU16(rom, hook.at + o) !== OP_NOP) return null
    }
    // An earlier version's: the places it has no hook at as the game has them.
    if (!GT_HOOKS.slice(version.hooks).every(([hook]) => is(rom, hook.at, hook.original))) return null
    return { base, length: code.length, hooks: version.hooks, version: index }
  }
  return null
}
const gtBase = (rom: Uint8Array): number | null => gtIn(rom)?.base ?? null
// Player Stats pages (game stats only, as the time on ice): past Penalty
// Minutes (or the bodycheck counts' Checks For), Giveaways and Takeaways,
// sorted by them, each row G, A, Pts, GV and TK; then Time On Ice, when it is
// on too (page 7). The time on ice hack's five places, with code of their
// own that shows any mix of the three pages (TOI_HOOKS; entries +0 col, +4
// title, +8 head, +C get, +10 row). With giveaways off, the time on ice page
// is the time on ice hack's code as it always was. The counts are kept for
// every player, goalies too (giveaways only). With blocked shots on, a
// Blocked Shots page (G, A, Pts and BLK) past the giveaway pages, or past
// Penalty Minutes without them, and before Time On Ice: the same code with
// that page in (assembled from one source with the giveaway-only codes,
// which it gives byte for byte with the page out, so ROMs with those keep
// them as they are). With fights on, a Fights page (G, A, Pts and FGT) past
// Blocked Shots and before Time On Ice: each player's fighting majors in the
// Penalty Summary log (PenSum $FFC5DE, PenSumLength $FFC5DC; Fighting $26 and
// Fighting * $28, bit 7 for the visitors, then the player's pnum), counted when
// shown, so nothing is counted during play and no RAM is used. A log full at 59
// entries misses later fights, as the Penalty Summary does.
// All are assembled (SNASM68k) from docs/asm/playerstatspages.asm, which gives
// the codes without fights byte for byte.
type GpPageMix = { gv: boolean; blk: boolean; fgt: boolean; toi: boolean }
const GP_CODES: (GpPageMix & { code: Uint8Array })[] = [
  ...[false, true].map((toi) => ({
    gv: true,
    blk: false,
    fgt: false,
    toi,
    code: bytes(toi ? '6000 0012 6000 0030 6000 006E 6000 00D6 6000 012A 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 019A 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0156 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D5E 0C43 0003 6D58 0C78 0007 D5AC 6732 2F09 43FA 0134 0C43 0004 6604 43FA 0130 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0102 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D42 0C41 0007 6722 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D74 0C45 0003 6D6E 0C78 0007 D5AC 673A 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 0038 4E75 4240 1014 7207 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 000E 7A04 4E75 7204 4EF9 0001 1D3A 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020' : '6000 0012 6000 0030 6000 006E 6000 00B0 6000 00E4 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0116 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 00DC 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D38 0C43 0003 6D32 2F09 43FA 00C2 0C43 0004 6604 43FA 00BE 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D22 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D5AC 6D40 0C45 0003 6D3A 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 000C 4E75 7204 4EF9 0001 1D3A 0002 0004 005D 0006 2020 4756 0006 2020 544B 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 2020'),
  })),
  // The blocked shots page (blockedShots), with or without the giveaway pages before it and Time On Ice after. Its
  // heading ' BLK    ' also clears the next column's, as Time On Ice's does.
  { gv: false, blk: true, fgt: false, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 0088 6000 00A2 0C40 FFFF 6D14 4A47 6608 0C40 0005 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0102 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 00CA 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D10 0C43 0003 6D0A 0C78 0005 D5AC 6700 0046 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D08 0C41 0005 6700 0044 B042 4E75 0C78 0005 D5AC 6D10 0C45 0003 6D0A 0C78 0005 D5AC 6700 0040 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0056 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 000A 2042 4C4B 2020 2020 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: false, blk: true, fgt: false, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00AE 6000 00E8 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0186 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0144 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D36 0C43 0003 6D30 0C78 0006 D5AC 670A 0C78 0005 D5AC 6700 00B8 0C43 0003 6614 31FC C000 B02C 2F09 43FA 010C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D28 0C41 0006 6708 0C41 0005 6700 0092 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D44 0C45 0003 6D3E 0C78 0006 D5AC 670A 0C78 0005 D5AC 6700 006C 4240 1014 7206 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 006E 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0060 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 000A 2020 2020 2054 4F49 000A 2042 4C4B 2020 2020 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  { gv: true, blk: true, fgt: false, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 00BA 6000 00F6 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 019C 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0158 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D42 0C43 0003 6D3C 0C78 0007 D5AC 6700 00D4 2F09 43FA 0134 0C43 0004 6604 43FA 0130 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D2A 0C41 0007 6700 00A0 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D5AC 6D4A 0C45 0003 6D44 0C78 0007 D5AC 6700 007A 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 006C 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0062 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2042 4C4B 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: true, blk: true, fgt: false, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00E0 6000 013C 0C40 FFFF 6D14 4A47 6608 0C40 0008 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0220 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 01D2 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D68 0C43 0003 6D62 0C78 0008 D5AC 673C 0C78 0007 D5AC 6700 0146 2F09 43FA 01A6 0C43 0004 6604 43FA 01A2 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0174 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D4A 0C41 0008 672A 0C41 0007 6700 00EE 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D7E 0C45 0003 6D78 0C78 0008 D5AC 6744 0C78 0007 D5AC 6700 00A6 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 0098 4E75 4240 1014 7208 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 006E 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 006C 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 000A 2042 4C4B 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  // The Fights page (fightsPage), in each mix. Its heading ' FGT    ' clears the next column's, as Blocked Shots'.
  { gv: false, blk: false, fgt: true, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 0088 6000 00A2 0C40 FFFF 6D14 4A47 6608 0C40 0005 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0126 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 00EE 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D10 0C43 0003 6D0A 0C78 0005 D5AC 6700 0046 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D08 0C41 0005 6700 0044 B042 4E75 0C78 0005 D5AC 6D10 0C45 0003 6D0A 0C78 0005 D5AC 6700 0064 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 007A 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 000A 2046 4754 2020 2020 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 2020') },
  { gv: false, blk: false, fgt: true, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00AE 6000 00E8 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 01AA 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0168 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D36 0C43 0003 6D30 0C78 0006 D5AC 670A 0C78 0005 D5AC 6700 00B8 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0130 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D28 0C41 0006 6708 0C41 0005 6700 0092 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D44 0C45 0003 6D3E 0C78 0006 D5AC 670A 0C78 0005 D5AC 6700 0090 4240 1014 7206 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 0092 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0084 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 000A 2020 2020 2054 4F49 000A 2046 4754 2020 2020 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  { gv: false, blk: true, fgt: true, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 0092 6000 00B4 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 01AC 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 016A 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D1A 0C43 0003 6D14 0C78 0005 D5AC 6700 0062 0C78 0006 D5AC 6700 00B8 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D10 0C41 0005 6700 0056 0C41 0006 6700 00AE B042 4E75 0C78 0005 D5AC 6D1A 0C45 0003 6D14 0C78 0005 D5AC 6700 004A 0C78 0006 D5AC 6700 00C4 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 00DA 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 008A 7A04 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0084 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7206 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 000A 2042 4C4B 2020 2020 000A 2046 4754 2020 2020 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 2020') },
  { gv: false, blk: true, fgt: true, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00B8 6000 00FA 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0230 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 01E4 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D40 0C43 0003 6D3A 0C78 0007 D5AC 6714 0C78 0005 D5AC 6700 00D4 0C78 0006 D5AC 6700 012A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 01A2 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D30 0C41 0007 6710 0C41 0005 6700 00A4 0C41 0006 6700 00FC 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D4E 0C45 0003 6D48 0C78 0007 D5AC 6714 0C78 0005 D5AC 6700 0076 0C78 0006 D5AC 6700 00F0 4240 1014 7207 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 00F2 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 00E4 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 008A 7A04 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 008E 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7206 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 000A 2020 2020 2054 4F49 000A 2042 4C4B 2020 2020 000A 2046 4754 2020 2020 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  { gv: true, blk: false, fgt: true, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 00BA 6000 00F6 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 01C0 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 017C 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D42 0C43 0003 6D3C 0C78 0007 D5AC 6700 00D4 2F09 43FA 0158 0C43 0004 6604 43FA 0154 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D2A 0C41 0007 6700 00A0 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D5AC 6D4A 0C45 0003 6D44 0C78 0007 D5AC 6700 009E 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 0090 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0086 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2046 4754 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 2020') },
  { gv: true, blk: false, fgt: true, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00E0 6000 013C 0C40 FFFF 6D14 4A47 6608 0C40 0008 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0248 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 01FA 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D68 0C43 0003 6D62 0C78 0008 D5AC 673C 0C78 0007 D5AC 6700 014A 2F09 43FA 01CE 0C43 0004 6604 43FA 01CA 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 019C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D4A 0C41 0008 672A 0C41 0007 6700 00F2 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D00 0082 0C45 0003 6D00 007A 0C78 0008 D5AC 6744 0C78 0007 D5AC 6700 00CA 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 00BC 4E75 4240 1014 7208 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 0092 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0090 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 000A 2046 4754 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  { gv: true, blk: true, fgt: true, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 00C4 6000 0108 0C40 FFFF 6D14 4A47 6608 0C40 0008 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0246 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 01F8 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D4C 0C43 0003 6D46 0C78 0007 D5AC 6700 00F0 0C78 0008 D5AC 6700 0146 2F09 43FA 01CA 0C43 0004 6604 43FA 01C6 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D32 0C41 0007 6700 00B2 0C41 0008 6700 010A 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D5AC 6D54 0C45 0003 6D4E 0C78 0007 D5AC 6700 0084 0C78 0008 D5AC 6700 00FE 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 00F0 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 00E6 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 008A 7A04 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0090 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7208 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2042 4C4B 2020 2020 000A 2046 4754 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 2020') },
  { gv: true, blk: true, fgt: true, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00EA 6000 014E 0C40 FFFF 6D14 4A47 6608 0C40 0009 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 02CE 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0276 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D72 0C43 0003 6D6C 0C78 0009 D5AC 6746 0C78 0007 D5AC 6700 0166 0C78 0008 D5AC 6700 01BC 2F09 43FA 0240 0C43 0004 6604 43FA 023C 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 020E 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D52 0C41 0009 6732 0C41 0007 6700 0104 0C41 0008 6700 015C 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D00 008C 0C45 0003 6D00 0084 0C78 0009 D5AC 674E 0C78 0007 D5AC 6700 00B0 0C78 0008 D5AC 6700 012A 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 011C 4E75 4240 1014 7209 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 00F2 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 00F0 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 008A 7A04 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 009A 4EB9 0001 1A48 225F D2D1 4E75 2F04 7800 B4FC C6CE 6702 7880 4242 327C C5DC 3619 601C B029 0003 6614 1229 0002 B901 0C01 0026 6706 0C01 0028 6602 5242 5889 5943 64E0 281F 588F 4E75 4240 1014 7208 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 000A 2042 4C4B 2020 2020 000A 2046 4754 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2020 2046 6967 6874 7320 2020 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  // Its first version (77b70a2), whose heading ' BLK' left the previous page's in the next column: recognised, and
  // replaced when the hacks are next applied.
  { gv: false, blk: true, fgt: false, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 0088 6000 00A2 0C40 FFFF 6D14 4A47 6608 0C40 0005 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 00FE 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 00CA 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D10 0C43 0003 6D0A 0C78 0005 D5AC 6700 0046 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D08 0C41 0005 6700 0044 B042 4E75 0C78 0005 D5AC 6D10 0C45 0003 6D0A 0C78 0005 D5AC 6700 0040 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0056 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2042 4C4B 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: false, blk: true, fgt: false, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00AE 6000 00E8 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0182 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0144 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D36 0C43 0003 6D30 0C78 0006 D5AC 670A 0C78 0005 D5AC 6700 00B8 0C43 0003 6614 31FC C000 B02C 2F09 43FA 010C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D28 0C41 0006 6708 0C41 0005 6700 0092 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D44 0C45 0003 6D3E 0C78 0006 D5AC 670A 0C78 0005 D5AC 6700 006C 4240 1014 7206 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 006E 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0060 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 000A 2020 2020 2054 4F49 0006 2042 4C4B 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  { gv: true, blk: true, fgt: false, toi: false, code: bytes('6000 0012 6000 0030 6000 006E 6000 00BA 6000 00F6 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 0198 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 0158 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D42 0C43 0003 6D3C 0C78 0007 D5AC 6700 00D4 2F09 43FA 0134 0C43 0004 6604 43FA 0130 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D2A 0C41 0007 6700 00A0 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D5AC 6D4A 0C45 0003 6D44 0C78 0007 D5AC 6700 007A 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 006C 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0062 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 0006 2042 4C4B 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: true, blk: true, fgt: false, toi: true, code: bytes('6000 0012 6000 0030 6000 006E 6000 00E0 6000 013C 0C40 FFFF 6D14 4A47 6608 0C40 0008 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0000 954C 3038 D5AC 0C40 0005 6D0C 43FA 021C 5B40 4EF9 0001 3508 43F9 0000 9942 5240 4EB9 0001 3508 0C78 0004 D5AC 6614 4A47 6610 5378 B028 43FA 01D2 7000 4EF9 0001 3508 4E75 0C78 0005 D5AC 6D68 0C43 0003 6D62 0C78 0008 D5AC 673C 0C78 0007 D5AC 6700 0146 2F09 43FA 01A6 0C43 0004 6604 43FA 01A2 31FC 8000 B02C 3038 D5AC 5540 B043 6606 31FC C000 B02C 4EB9 0001 1A48 225F D2D1 4E75 0C43 0003 6614 31FC C000 B02C 2F09 43FA 0174 4EB9 0001 1A48 225F D2D1 4E75 4EF9 0001 1A48 3400 302F 0004 2F57 0002 548F 0C41 0005 6D4A 0C41 0008 672A 0C41 0007 6700 00EE 327C E810 0C41 0006 6604 43E9 0040 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0136 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D5AC 6D7E 0C45 0003 6D78 0C78 0008 D5AC 6744 0C78 0007 D5AC 6700 00A6 4240 1014 3205 5441 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC 8000 B02C 3005 5440 B078 D5AC 6606 31FC C000 B02C 4EB9 0001 1BA4 43FA 0098 4E75 4240 1014 7208 4EB9 0000 9872 3002 4EB9 0001 1CA2 5678 B028 31FC C000 B02C 4EB9 0001 1BA4 43FA 006E 7A04 4E75 7204 4EF9 0001 1D3A 0C43 0003 6614 31FC C000 B02C 2F09 43FA 006C 4EB9 0001 1A48 225F D2D1 4E75 327C E890 B4FC C6CE 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0000 9872 3002 7204 4EB9 0001 1D3A 31FC C000 B02C 4EB9 0001 1BA4 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 0006 2042 4C4B 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
]
// The pages' codes, as the editor knows them, the current ones first (for the tests).
export function playerStatsPageCodes(): readonly (GpPageMix & { code: Uint8Array })[] {
  return GP_CODES
}
const GP_ENTRIES: Record<keyof typeof TOI_HOOKS, number> = { col: 0, title: 4, head: 8, get: 0xc, row: 0x10 }
// Where the pages' code is, and which pages it has; `po`: the playoff totals' code (playofftotals.ts), which has the
// pages too, at the same entries, and two places of its own.
function gpPages(rom: Uint8Array): (GpPageMix & { base: number; length: number; po?: true }) | null {
  const first = TOI_HOOKS.col.at
  if (readU16(rom, first) !== OP_JSR) return null
  const base = readU32(rom, first + 2)
  for (const { code, ...mix } of PLAYOFF_PAGE_CODES) {
    if (!is(rom, base, code)) continue
    const all =
      TOI_KEYS.every((key) => hooked(rom, TOI_HOOKS[key], code.subarray(GP_ENTRIES[key])) === base + GP_ENTRIES[key]) &&
      [PO_OVER, PO_SCREEN].every((place) => hooked(rom, place, code.subarray(place.entry)) === base + place.entry)
    return all ? { base, ...mix, length: code.length, po: true } : null
  }
  for (const { gv, blk, fgt, toi, code } of GP_CODES) {
    if (base + code.length > rom.length || !is(rom, base, code)) continue
    const all = TOI_KEYS.every((key) => {
      const site = TOI_HOOKS[key]
      if (readU16(rom, site.at) !== OP_JSR || readU32(rom, site.at + 2) !== base + GP_ENTRIES[key]) return false
      for (let o = 6; o < site.original.length; o += 2) if (readU16(rom, site.at + o) !== OP_NOP) return false
      return true
    })
    if (all) return { base, gv, blk, fgt, toi, length: code.length }
  }
  return null
}
function removePages(rom: Uint8Array): void {
  const found = gpPages(rom)
  if (!found) return
  erase(rom, found.base, found.length)
  for (const key of TOI_KEYS) rom.set(TOI_HOOKS[key].original, TOI_HOOKS[key].at)
  if (found.po) for (const place of [PO_OVER, PO_SCREEN]) rom.set(place.original, place.at)
}
// Whether this ROM has the first version of the blocked shots page (its heading left the next column's): blocked
// shots read as on, and the current version goes in whenever the hacks are applied.
export function blockedShotsOutdated(rom: Uint8Array): boolean {
  const found = gpPages(rom)
  if (!found?.blk || found.po) return false
  const now = GP_CODES.find((c) => c.gv === found.gv && c.blk && c.fgt === found.fgt && c.toi === found.toi)!
  return !is(rom, found.base, now.code)
}
// With giveaways, blocked shots or fights on, the pages, if the five places are as the original game has them.
function applyPages(work: Work, pages: GpPageMix): void {
  if (!TOI_KEYS.every((key) => is(work.rom, TOI_HOOKS[key].at, TOI_HOOKS[key].original))) return
  const { code } = GP_CODES.find((c) => c.gv === pages.gv && c.blk === pages.blk && c.fgt === pages.fgt && c.toi === pages.toi)!
  const base = place(work, code)
  for (const key of TOI_KEYS) writeHook(work.rom, TOI_HOOKS[key], base + GP_ENTRIES[key])
}
// With playoff totals on, the pages' code that keeps them, if its places are as the original game has them.
function applyPlayoffPages(work: Work, pages: GpPageMix): void {
  const places = [PO_OVER, PO_SCREEN]
  if (![...TOI_KEYS.map((key) => TOI_HOOKS[key]), ...places].every((place) => is(work.rom, place.at, place.original))) return
  const base = place(work, playoffTotalsCode(pages))
  for (const key of TOI_KEYS) writeHook(work.rom, TOI_HOOKS[key], base + GP_ENTRIES[key])
  for (const p of places) writeHook(work.rom, p, base + p.entry)
}
// Playoff totals: the time on ice step puts the code in (applyPlayoffPages), with whichever pages are on.
const playoffTotals: Part<boolean> = {
  detect(rom) {
    if (timeOnIce.detect(rom) === undefined) return undefined
    if (gpPages(rom)?.po) return true
    return [PO_OVER, PO_SCREEN].every((place) => is(rom, place.at, place.original)) ? false : undefined
  },
  remove: (rom) => removePages(rom),
  apply() {},
}
// The Fights page: only the pages' code, which the time on ice step puts in (applyPages).
const fightsPage: Part<boolean> = {
  // Known when the time on ice step, which puts the pages back, knows them.
  detect: (rom) => (timeOnIce.detect(rom) === undefined ? undefined : (gpPages(rom)?.fgt ?? false)),
  remove: (rom) => removePages(rom),
  apply() {},
}
// Whether this ROM has an earlier version of NOSE4Web's giveaways and takeaways (the counts read as on, and the
// current version goes in whenever the hacks are applied).
export function giveawaysOutdated(rom: Uint8Array): boolean {
  const found = gtIn(rom)
  return found !== null && found.version !== 0
}

const giveaways: Part<boolean> = {
  detect(rom) {
    if (gtBase(rom) !== null) return true
    if (gpPages(rom)?.gv) return undefined
    // The Game Stats places (GT_HOOKS 6 and 7, and the scroll limits) may hold blocked shots' row.
    const row = blkIn(rom)?.rows === true
    const original =
      GT_HOOKS.every(([hook], i) => is(rom, hook.at, hook.original) || (row && GT_TABLE_HOOKS.includes(i)) || postsOwns(rom, i)) &&
      (row || GT_LIMITS.every((l) => readU16(rom, l.at) === l.original))
    return original && gtCode(rom) !== null ? false : undefined
  },
  remove(rom) {
    removePages(rom)
    const found = gtIn(rom)
    if (!found) return
    erase(rom, found.base, found.length)
    for (const [hook] of GT_HOOKS.slice(0, found.hooks)) rom.set(hook.original, hook.at)
    for (const l of GT_LIMITS) writeU16(rom, l.at, l.original)
  },
  apply(work, value) {
    if (!value) return
    const code = gtCode(work.rom)!
    const base = place(work, code)
    for (const [hook, entry] of GT_HOOKS) writeHook(work.rom, hook, base + entry)
    for (const l of GT_LIMITS) writeU16(work.rom, l.at, l.hacked)
  },
}

// ------------------------------------------------------------ blocked shots
// Each skater's blocked shots: a shot of the other team's that their body
// stops (the commissioner's definition: shots only, by a skater, not a
// goalie). puckbody (collide94.asm), reached from the puck's collision check
// (.chkbody) for skaters only (position 0, a goalie, goes to .chkgoalie),
// bounces the puck off the body at its .hit, which calls a2touchpuck, and
// a2touchpuck clears the shot flag (sflags2's sf2shot, set by doshot), so a
// shot is counted once at most. Counted: at .hit while sf2shot still stands,
// the shooter (shotplayer, $FFBED8, the spot doshot keeps as it sets sf2shot)
// on the other team (pfteam, pflags bit 6) from the skater; a shot off a
// teammate's body is a deflection, not counted. Not counted: in a highlight
// (gmode gmhl), in a shootout (gmode2 bit 0), a stick stopping it (puckstick:
// its deflection or a catch; it clears sf2shot too, so a body hit after it
// is no block), a shot that has hit the boards or a net (wallcoll clears
// sf2shot) or the goalie (puckgoalie calls a2touchpuck).
// - The hook: puckbody's first instruction, btst #pf3onetimer,pflags3(a2)
//   ($153CA, 6 bytes), becomes a jsr to code that does the same test and
//   returns its flags, so puckbody goes on as before. In between, with the
//   bit clear, it repeats puckbody's own test for .hit: the puck high (Zpos
//   > 8, cmpi.w #8,Zpos(a3) / bgt) or the low four bits of d0 (the distance
//   squared) 0. A one-timer (pf3onetimer) is no hit: puckbody returns, and
//   .chkbody does not call it then either.
// - The counts, a byte a roster place (pnum, 32 a team, home first), at
//   $FFE890 (to 255), just past giveaways' takeaways ($FFE850-$FFE88F); each
//   team's total a word at its team struct + $2236 (home $FFE904, visitors
//   $FFEC68), past giveaways' ($2232 / $2234). NOSE4Web's own code uses none
//   of $FFE890-$FFE8FF, $FFE904-$FFE905 or $FFEC68-$FFEC69 (its other RAM: the
//   injury counts $FFF000, lines $FFF040, the fight setting $FFF080, the
//   shootout's $FFF082 on; smozROM's plus-minus log grows from $FFDEF4, 14
//   bytes a goal; time on ice and the bodychecks are in the team structs).
//   Match Viewer found $FFE000-$FFFEBF unwritten in its recorded games but
//   for NOSE4Web's own blocks ($FFF000 on, giveaways at $FFE800); the fight
//   momentum hack takes $FFF750-$FFF753.
// - Cleared at each game's start: StartGame's .noso, its jsr (InitScores).l
//   ($77CC; the code clears, keeping d0 / a0, then jumps to InitScores).
//   Not $77C0 (clr.w (gsp).w / clr.w (ChkCnt).w, just past giveaways'
//   $77B8): the fight momentum hack hooks that.
// - Game Stats gets a row, "Blocked Shots", with the teams' totals, only
//   with giveaways off: the table has room for one row more (16 at most),
//   and giveaways' Give/Takeaways row takes it. The same two places and
//   scroll limits as that row (GT_HOOKS 6 and 7, GT_LIMITS), the code with
//   copies of the ROM's two tables.
// - Player Stats gets a Blocked Shots page past Giveaways and Takeaways (if
//   on) and before Time On Ice (if on), from the pages' code (GP_CODES).
// For Match Viewer to check in the game (not sure from the code alone):
// whether a low puck that touches a skater with d0's low four bits not 0
// (no .hit: puckbody does nothing) is ever a shot a viewer would call
// blocked; whether a shot that is blocked by a skater falling over (a high,
// fast puck: FallDown) is right to count; and that shotplayer is always the
// shooter of the shot in flight (doshot is its only writer).
const BLK_CODE = bytes(
  '6000 000E 6000 00A6 6000 00C4 6000 00C8 082A 0003 0064 6702 4E75 48E7 6080 0C6B 0008 0018 6E08 3200 0241 000F 6672 0838 0004 C2EE 676A 0838 0004 C2EA 6662 0838 0000 C2FA 665A 4A6A 0034 6754 3238 BED8 0C41 000B 624A EF49 41F8 B04A D0C1 1428 0062 122A 0062 B302 0802 0006 6732 4241 122A 0066 0C41 0020 6426 41F8 E904 082A 0006 0062 6708 0641 0020 41F8 EC68 5250 41F8 E890 0C30 00FF 1000 6704 5230 1000 4CDF 0106 082A 0003 0064 4E75 48E7 8080 41F8 E890 700F 4298 51C8 FFFC 4278 E904 4278 EC68 4CDF 0101 4EF9 0001 31F4 7C0F 43FA FFFC 4E75 3C3C 000B 43FA FFFA 4E75',
)
// TBLA's and TBLB's lea (pc) extension words in BLK_CODE.
const BLK_TABLE_A = 0xd2
const BLK_TABLE_B = 0xdc
const BLK_HOOKS: [Hook, number][] = [
  [{ at: 0x153ca, original: bytes('082A 0003 0064') }, 0],
  [{ at: 0x77cc, original: bytes('4EB9 0001 31F4') }, 4],
]
// The Game Stats places, by their place in GT_HOOKS, and BLK_CODE's entries for them.
const GT_TABLE_HOOKS = [6, 7]
const BLK_TABLE_ENTRIES = [8, 0xc]
const BLK_ROW = bytes('0010' + [...'Blocked Shots '].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '2236 FFFF')
// The code, with the ROM's two tables and the row after each.
function blkCode(rom: Uint8Array): Uint8Array | null {
  const withPen = gtTable(rom, GT_TABLE, 15)
  const noPen = gtTable(rom, GT_TABLE_NO_PEN, 11)
  if (!withPen || !noPen) return null
  const code = new Uint8Array(BLK_CODE.length + withPen.length + noPen.length + 2 * BLK_ROW.length)
  code.set(BLK_CODE)
  let at = BLK_CODE.length
  const tableA = at
  code.set(withPen, at)
  code.set(BLK_ROW, (at += withPen.length))
  const tableB = (at += BLK_ROW.length)
  code.set(noPen, at)
  code.set(BLK_ROW, at + noPen.length)
  writeU16(code, BLK_TABLE_A, tableA - BLK_TABLE_A)
  writeU16(code, BLK_TABLE_B, tableB - BLK_TABLE_B)
  return code
}
const jsrTo = (rom: Uint8Array, hook: Hook, target: number) => {
  if (readU16(rom, hook.at) !== OP_JSR || readU32(rom, hook.at + 2) !== target) return false
  for (let o = 6; o < hook.original.length; o += 2) if (readU16(rom, hook.at + o) !== OP_NOP) return false
  return true
}
// Where the code is, how long, and whether it has the Game Stats row.
function blkIn(rom: Uint8Array): { base: number; length: number; rows: boolean } | null {
  const [first] = BLK_HOOKS[0]
  if (readU16(rom, first.at) !== OP_JSR) return null
  const base = readU32(rom, first.at + 2)
  const code = blkCode(rom)
  if (!code || base + code.length > rom.length || !is(rom, base, code)) return null
  if (!BLK_HOOKS.every(([hook, entry]) => jsrTo(rom, hook, base + entry))) return null
  const tables = GT_TABLE_HOOKS.map((i, n) => jsrTo(rom, GT_HOOKS[i][0], base + BLK_TABLE_ENTRIES[n]))
  if (tables[0] !== tables[1]) return null
  const rows = tables[0]
  if (rows && !GT_LIMITS.every((l) => readU16(rom, l.at) === l.hacked)) return null
  return { base, length: code.length, rows }
}

// ------------------------------------------------------------------- posts
// Each team's posts: a puck off the post or the crossbar (checkgoal's
// .deflectsf, which plays the post sound and counts it as a shot), with the
// clock running, not in a highlight or a shootout (gmode2 bit 0), for the team
// of lastplayer ($FFBEDA: the last player to shoot, pass or lose the puck, so
// the shooter of a shot, even one that touched someone on its way). The count,
// a word a team at its team struct + $2238 (home $FFE906, visitors $FFEC6A),
// past blocked shots' totals (+$2236), for save-state readers and the box-score
// QR code. Cleared at each game's start: StartGame's clr.l ($DEA4).w /
// clr.l ($DEAC).w ($7746), the code doing both first.
// - Game Stats gets a Posts row after Shots. The rows are on plane B, 32
//   cells high, so the game draws 16 rows at most (giveaways' or blocked
//   shots' row was the 16th). This code draws Game Stats' rows itself past
//   16: DisplayStats' two table places (GT_HOOKS 6 and 7) take its own tables
//   (the ROM's two, with Posts, and Give/Takeaways and Blocked Shots when
//   those are on, both together too), the first 16 rows are drawn at the start
//   and the scroll limit is set for all of them ((rows - 8) * 16; the retail
//   $70 for 15 rows), and the game's empty StatScrollRow / StatScrollRowEnd
//   ($FDD92, $FDD9C: called as a scroll up or down starts) draw the row the
//   scroll is about to show in its place (row mod 16): the row above, or the
//   row 9 below the top. Giveaways' and blocked shots' own scroll limits are
//   not needed then (the code sets the limit), so blocked shots' are put back.
// The code: docs/asm/posts68k.asm, then the two tables, each ended by a 0 word.
const POSTS_CODE = bytes(
  '6000 0016 6000 0068 6000 0090 6000 008C 6000 00AE 6000 00B2 4EB9 0001 2F30 0838 0000 C2EA 663A 0838 0004 C2EA 6632 0838 0000 C2FA 662A 48E7 8080 3038 BEDA 0C40 000B 6218 EF48 41F8 B04A 0830 0006 0062 41F8 E906 6704 41F8 EC6A 5250 4CDF 0101 558F 2EAF 0002 3F7C 0025 0004 4E75 42B8 DEA4 42B8 DEAC 4278 E906 4278 EC6A 4E75 43FA 00EE 4A78 D056 660E 3011 5489 4A40 6706 43F1 0002 60F2 4E75 61E4 2049 7CFF 3010 6708 D0C0 5888 5246 60F4 3006 5F40 E948 31C0 D59E 0C46 000F 6F02 7C0F 4E75 3638 D5AE E84B 600A 3638 D5AE E84B 0643 0009 48E7 FFFE 61A8 2049 7200 3010 6708 D0C0 5888 5241 60F4 0C41 0010 6F4C B641 6448 3403 6006 3011 D2C0 5889 51CA FFF8 0243 000F D643 48E7 1040 4EB9 0001 1B92 0006 BE00 0000 2617 4278 B028 31C3 B02A 43FA 0024 4EB9 0001 1BA4 4CDF 0208 31C3 B02A 7C00 4EB9 000F DE74 4CDF 7FFF 3638 D5AE E84B 4E75 002A' +
    ' 2020'.repeat(20),
)
const POSTS_HOOKS: [Hook, number][] = [
  [{ at: 0x14724, original: bytes('6100 E80A 3F3C 0025') }, 0],
  [{ at: 0x7746, original: bytes('42B8 DEA4 42B8 DEAC') }, 4],
  [GT_HOOKS[6][0], 8],
  [GT_HOOKS[7][0], 0xc],
  [{ at: 0xfdd92, original: bytes('3638 D5AE E84B') }, 0x10],
  [{ at: 0xfdd9c, original: bytes('3638 D5AE E84B') }, 0x14],
]
// Its places in POSTS_HOOKS that are DisplayStats' table places (GT_HOOKS 6 and 7).
const POSTS_TABLE_HOOKS = [2, 3]
export const POSTS_RAM = { home: 0xffe906, away: 0xffec6a }
const POSTS_ROW = bytes('0008' + [...'Posts '].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '2238 FFFF')
// A ROM table's rows, each its label and two offsets.
function tableRows(table: Uint8Array): Uint8Array[] {
  const rows: Uint8Array[] = []
  for (let at = 0; at < table.length; at += readU16(table, at) + 4) rows.push(table.slice(at, at + readU16(table, at) + 4))
  return rows
}
// The code with its tables: the ROM's, with Posts after Shots (the first row of tmshots alone, 0000 FFFF; at the end
// if there is none), then Give/Takeaways and Blocked Shots as asked.
function postsCode(rom: Uint8Array, gv: boolean, blk: boolean): Uint8Array | null {
  const withPen = gtTable(rom, GT_TABLE, 15)
  const noPen = gtTable(rom, GT_TABLE_NO_PEN, 11)
  if (!withPen || !noPen) return null
  const parts: Uint8Array[] = [POSTS_CODE]
  for (const table of [withPen, noPen]) {
    const rows = tableRows(table)
    const shots = rows.findIndex((r) => readU32(r, r.length - 4) === 0x0000ffff)
    rows.splice(shots < 0 ? rows.length : shots + 1, 0, POSTS_ROW)
    if (gv) rows.push(GT_ROW)
    if (blk) rows.push(BLK_ROW)
    parts.push(...rows, new Uint8Array(2))
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
// Where the code points DisplayStats' two table places (for giveaways and blocked shots, which share them).
function postsTableTargets(rom: Uint8Array): number[] {
  const [count] = POSTS_HOOKS[0]
  if (readU16(rom, count.at) !== OP_JSR) return []
  const base = readU32(rom, count.at + 2)
  return POSTS_TABLE_HOOKS.map((i) => base + POSTS_HOOKS[i][1])
}
const postsOwns = (rom: Uint8Array, gtIndex: number) => {
  const targets = postsTableTargets(rom)
  const i = GT_TABLE_HOOKS.indexOf(gtIndex)
  return i >= 0 && targets.length > 0 && jsrTo(rom, GT_HOOKS[gtIndex][0], targets[i])
}
// Where the code is, how long, and whether every place reaches it (the table places may have been put back already
// by giveaways or blocked shots taking theirs out).
function postsIn(rom: Uint8Array): { base: number; length: number; whole: boolean } | null {
  const [count] = POSTS_HOOKS[0]
  if (readU16(rom, count.at) !== OP_JSR) return null
  const base = readU32(rom, count.at + 2)
  for (const gv of [false, true]) {
    for (const blk of [false, true]) {
      const code = postsCode(rom, gv, blk)
      if (!code || base + code.length > rom.length || !is(rom, base, code)) continue
      const reached = POSTS_HOOKS.map(([hook, entry]) => jsrTo(rom, hook, base + entry))
      if (!reached.every((r, i) => r || POSTS_TABLE_HOOKS.includes(i))) return null
      return { base, length: code.length, whole: reached.every(Boolean) }
    }
  }
  return null
}
const posts: Part<boolean> = {
  detect(rom) {
    const found = postsIn(rom)
    if (found) return found.whole ? true : undefined
    // Off: its own places as the game has them (the table places are giveaways' and blocked shots' to say).
    const own = POSTS_HOOKS.every(([hook], i) => POSTS_TABLE_HOOKS.includes(i) || is(rom, hook.at, hook.original))
    return own && postsCode(rom, false, false) !== null ? false : undefined
  },
  remove(rom) {
    const found = postsIn(rom)
    if (!found) return
    erase(rom, found.base, found.length)
    for (const [hook, entry] of POSTS_HOOKS) if (jsrTo(rom, hook, found.base + entry)) rom.set(hook.original, hook.at)
  },
  // After giveaways and blocked shots, with their rows.
  apply(work, value) {
    if (!value) return
    const gv = gtIn(work.rom) !== null
    const blk = blkIn(work.rom) !== null
    const base = place(work, postsCode(work.rom, gv, blk)!)
    for (const [hook, entry] of POSTS_HOOKS) writeHook(work.rom, hook, base + entry)
    // The code sets the scroll limit; giveaways reads its own as hacked, blocked shots its as back.
    if (!gv) for (const l of GT_LIMITS) writeU16(work.rom, l.at, l.original)
  },
}

// ------------------------------------------------------------- box-score QR code
// C on Player Stats after the game shows the box score as a QR code for the Box scores page (boxqr.ts,
// docs/asm/boxqr68k.asm). The custom counts it carries are the ones in the ROM as it is built: applied after
// giveaways, blocked shots and bodychecks.
const boxScoreQr: Part<boolean> = {
  detect(rom) {
    const target = genesisQrTarget(rom, NHL94_QR)
    return target === null ? false : target === undefined ? undefined : true
  },
  remove(rom) {
    genesisQrRemove(rom, NHL94_QR)
    qrMenuRemove(rom)
  },
  apply(work, value) {
    if (!value) return
    boxScoreQrCode(work)
    const show = genesisQrTarget(work.rom, NHL94_QR)
    if (typeof show === 'number' && qrMenuSite(work.rom)) qrMenuApply(work, show + BOXQR68K_SHOW)
  },
}

// The code that shows the box score, carrying the counts in the ROM as it is built.
function boxScoreQrCode(work: Work): void {
  const counted = giveaways.detect(work.rom) === true
  const extras: BoxExtras = {
    pimIsChecks: is(work.rom, PENALTY_AT, PENALTY.hacked),
    ...(counted && { giveaways: { home: 0xffe810, away: 0xffe830 }, takeaways: { home: 0xffe850, away: 0xffe870 } }),
    ...(blockedShots.detect(work.rom) === true && { blocks: { home: 0xffe890, away: 0xffe8b0 } }),
    ...(posts.detect(work.rom) === true && { posts: POSTS_RAM }),
  }
  work.rom = genesisQrApply(work.rom, NHL94_QR, genesisBoxSpec('nhl94', BOX_CAPACITY, extras), (rom, size) => {
    const claimed = claimSpace(rom, size, true)
    if (!claimed) throw new HackError(`There is no room left in this ROM for the code this needs.${fullRomReason(rom)}`)
    return claimed
  })
}

// The QR code from the end-of-game menu: a QR Code item, last in copies of the menu's two item lists (regular and
// playoff games) that Intermission's list of lists points to, and, with "Show after the game" on, straight after the
// three stars, from Intermission's jsr UpdateRecords, which runs only at the end of the game (docs/asm/boxqrmenu68k.asm).
// The copies follow the code, the ShowCode address it calls and the two lists' original addresses.
const QR_MENU_CODE = bytes(`
6000 0006 6000 0018 700D 7216 4EB9 0000 9BD8 207A 0024 4E90 4EF9 0000 9CD8 4EB9 000F 9CDE 0838 0000 C2FA 660A
48E7 FFFE 61D6 4CDF 7FFF 4E75`)
const QR_MENU_SHOW = QR_MENU_CODE.length
const QR_MENU_ORIGINALS = QR_MENU_SHOW + 4
const QR_MENU_LISTS = QR_MENU_ORIGINALS + 8
// Intermission's list of lists: the end of the game's lists (regular, playoffs), after the rts that ends Intermission.
const QR_LIST_POINTERS = [0x131dc, 0x131f0]
const QR_LIST_TABLE_BEFORE: [number, Uint8Array] = [0x131ca, bytes('4E75')]
// What the code calls: SetupScreen ($9BD8), ExitStatsScreen ($9CD8), UpdateRecords ($F9CDE, through the hook).
const QR_MENU_CALLS: [number, Uint8Array][] = [
  [0x9bd8, bytes('48E7 C020 6100 7354')],
  [0x9cd8, bytes('6100 7258 3F38 BF78')],
]
const QR_AFTER_HOOK: Hook = { at: 0x130f6, original: bytes('4EB9 000F 9CDE') }
const QR_MENU_ENTRY = 0
const QR_AFTER_ENTRY = 4
const MENU_ITEM = 0x14
const MENU_LIST_END = bytes('0004 FF00')
const QR_ITEM_TEXT = '     QR Code      '

// The pause menu shows 16 items; the end-of-game menu has 11 or 12.
const menuList = (rom: Uint8Array, at: number) => genesisMenuList(rom, at, MENU_ITEM, 15)

// Where the end-of-game lists can take the item: the code it calls is the original game's.
function qrMenuSite(rom: Uint8Array): boolean {
  return (
    is(rom, ...QR_LIST_TABLE_BEFORE) &&
    QR_MENU_CALLS.every(([at, code]) => is(rom, at, code)) &&
    QR_LIST_POINTERS.every((p) => p + 4 <= rom.length && readU32(rom, p) < rom.length && menuList(rom, readU32(rom, p)) !== null)
  )
}

// Where the copies' code is, if the lists point to it.
function qrMenuBase(rom: Uint8Array): number | null {
  if (!is(rom, ...QR_LIST_TABLE_BEFORE) || QR_LIST_POINTERS[0] + 4 > rom.length) return null
  const base = readU32(rom, QR_LIST_POINTERS[0]) - QR_MENU_LISTS
  return base >= 0 && is(rom, base, QR_MENU_CODE) ? base : null
}

function qrMenuRemove(rom: Uint8Array): void {
  const base = qrMenuBase(rom)
  if (base === null) return
  // "Show after the game" goes with it (its step comes after this one's, to be applied after it).
  if (readU16(rom, QR_AFTER_HOOK.at) === OP_JSR && readU32(rom, QR_AFTER_HOOK.at + 2) === base + QR_AFTER_ENTRY) {
    rom.set(QR_AFTER_HOOK.original, QR_AFTER_HOOK.at)
  }
  let end = base + QR_MENU_LISTS
  QR_LIST_POINTERS.forEach((p, i) => {
    end += (menuList(rom, end)?.length ?? 0) + MENU_LIST_END.length
    writeU32(rom, p, readU32(rom, base + QR_MENU_ORIGINALS + 4 * i))
  })
  erase(rom, base, end - base)
}

function qrMenuApply(work: Work, show: number): void {
  const lists = QR_LIST_POINTERS.map((p) => menuList(work.rom, readU32(work.rom, p))!)
  const size = QR_MENU_LISTS + lists.reduce((sum, list) => sum + list.length + MENU_ITEM + 4 + MENU_LIST_END.length, 0)
  const claimed = claimSpace(work.rom, size, true)
  if (!claimed) throw new HackError(`There is no room left in this ROM for the code this needs.${fullRomReason(work.rom)}`)
  work.rom = claimed.rom
  const base = claimed.at
  const blob = new Uint8Array(size)
  blob.set(QR_MENU_CODE)
  const view = new DataView(blob.buffer)
  view.setUint32(QR_MENU_SHOW, show)
  let at = QR_MENU_LISTS
  lists.forEach((list, i) => {
    view.setUint32(QR_MENU_ORIGINALS + 4 * i, readU32(work.rom, QR_LIST_POINTERS[i]))
    writeU32(work.rom, QR_LIST_POINTERS[i], base + at)
    blob.set(list, at)
    at += list.length
    view.setUint16(at, MENU_ITEM)
    blob.set(ascii(QR_ITEM_TEXT), at + 2)
    view.setUint32(at + MENU_ITEM, base + QR_MENU_ENTRY)
    at += MENU_ITEM + 4
    blob.set(MENU_LIST_END, at)
    at += MENU_LIST_END.length
  })
  work.rom.set(blob, base)
}

// Whether the ROM has an earlier version of the QR code: the first one's highlight test, or no QR Code item where the
// lists could take it.
export function boxScoreQrOutdated(rom: Uint8Array): boolean {
  if (boxScoreQr.detect(rom) !== true) return false
  return genesisQrEarlier(rom, NHL94_QR) || (qrMenuBase(rom) === null && qrMenuSite(rom))
}

// "Show after the game": the QR code straight after the three stars, before the end-of-game menu.
const boxScoreQrAfter: Part<boolean> = {
  detect(rom) {
    if (is(rom, QR_AFTER_HOOK.at, QR_AFTER_HOOK.original)) return false
    const base = qrMenuBase(rom)
    if (base === null || readU16(rom, QR_AFTER_HOOK.at) !== OP_JSR) return undefined
    return readU32(rom, QR_AFTER_HOOK.at + 2) === base + QR_AFTER_ENTRY ? true : undefined
  },
  remove(rom) {
    if (boxScoreQrAfter.detect(rom) === true) rom.set(QR_AFTER_HOOK.original, QR_AFTER_HOOK.at)
  },
  apply(work, value) {
    if (!value) return
    const base = qrMenuBase(work.rom)
    if (base === null) {
      throw new HackError(
        boxScoreQr.detect(work.rom) === true
          ? "This ROM's end-of-game menu is not the original game's, so the QR code cannot be shown after the game."
          : 'Showing the QR code after the game needs the box-score QR code on.',
      )
    }
    writeHook(work.rom, QR_AFTER_HOOK, base + QR_AFTER_ENTRY)
  },
}

// ------------------------------------------------------------- shot map
// Every shot noted where it was taken (missed, then a save or a goal where ChkShotStat counts it, blocked where a
// skater of the other team touches it first), and a Shot Map item in the pause menu and the menu between periods and
// after the game that draws them on a rink (shotmap.ts, docs/asm/shotmap68k.asm). Five hooks, none another option's:
// doshot's cmpi after the shot flag is set, ChkShotStat's bclr of the shot flag, its .foundplayer (a goal credited
// to its scorer without a shot; the jsr is followed by bra.s .addShot), a2touchpuck's bclr of the shot flag and
// two clr.l in StartGame.
const SHOTMAP_HOOKS: [Hook, number][] = [
  [{ at: 0xc346, original: bytes('0C6B 092E 0058') }, SHOTMAP_SHOT],
  [{ at: 0x12f44, original: bytes('08B8 0004 C2EE') }, SHOTMAP_COUNT],
  [{ at: 0x12fb4, original: bytes('302A 0052 6000 0016') }, SHOTMAP_SECOND],
  [{ at: 0x101a4, original: bytes('08B8 0004 C2EE') }, SHOTMAP_TOUCH],
  // StartGame's clr.l (homedirpresses).w / clr.l (awaydirpresses).w: the code does them and empties the notes, so a
  // new game starts with an empty map (Match Viewer, 2026-12-15). posts has the two clr.l before them.
  [{ at: 0x774e, original: bytes('42B8 DEA8 42B8 DEB0') }, SHOTMAP_START],
]
// After .foundplayer's jsr: bra.s .addShot ($12FD0).
const SHOTMAP_SECOND_TAIL = 0x6014

// The menu: copies of the lists Intermission's .sslist gives for the ends of periods 1-3 and of the game (regular
// season and playoffs; not the game's start), with "Shot Map" last. The copies follow a header: the mark, the
// block's length, the eight slots' lists as they were and the pause menu's two. The QR code's item goes on top of
// these (its step comes after, and this one's remove takes it out first).
const SM_SLOTS = [1, 2, 3, 4, 6, 7, 8, 9].map((i) => 0x131cc + 4 * i)
// The pause menu during play (2026-12-19): Pausemode's two lists, Pausemode_mlist and, once the team has used its
// timeout, PauseText2 (which the Timeout item, TimeoutMenu, also changes to): where each one's address is in an
// instruction. A shootout's own list (PauseMenuItems) is left as it is. A ROM whose own code is at one of these keeps
// its pause menu; the header then has 0 for both. (None of the league ROMs tried; EVO's is, but it takes no hacks.)
const SM_PAUSE: { op: [number, Uint8Array]; at: number }[] = [
  { op: [0x7d1a, bytes('207C')], at: 0x7d1c }, // movea.l #Pausemode_mlist,a0
  { op: [0x7d42, bytes('207C')], at: 0x7d44 }, // movea.l #PauseText2,a0
  { op: [0x9d82, bytes('23FC')], at: 0x9d84 }, // move.l #PauseText2,(menulist).l
]
const SM_MARK = 'NOSESMP2'
const SM_HEADER = 8 + 4 + 4 * SM_SLOTS.length + 8
// The first two versions' block, without the pause menu's lists.
const SM_MARK_EARLIER = 'NOSESMAP'
const SM_HEADER_EARLIER = 8 + 4 + 4 * SM_SLOTS.length
const SM_ITEM_TEXT = '     Shot Map     '
// The lists between periods have 14 items in the original game, the pause menu's 16 and 15; the menu scrolls.
const smList = (rom: Uint8Array, at: number, most = 15) => (at + 4 <= rom.length ? genesisMenuList(rom, at, MENU_ITEM, most) : null)
const SM_PAUSE_MOST = 17

// The pause menu's two lists, if its code is the original game's.
function shotMapPauseLists(rom: Uint8Array): [number, number] | null {
  if (!SM_PAUSE.every(({ op }) => is(rom, ...op))) return null
  const [full, after, timeout] = SM_PAUSE.map(({ at }) => readU32(rom, at))
  return after === timeout && full !== after && [full, after].every((at) => smList(rom, at, SM_PAUSE_MOST) !== null) ? [full, after] : null
}

function shotMapMenuSite(rom: Uint8Array): boolean {
  return (
    is(rom, ...QR_LIST_TABLE_BEFORE) &&
    QR_MENU_CALLS.every(([at, code]) => is(rom, at, code)) &&
    SM_SLOTS.every((slot) => slot + 4 <= rom.length && smList(rom, readU32(rom, slot)) !== null)
  )
}

function shotMapMenuBlock(rom: Uint8Array): { base: number; earlier: boolean } | null {
  if (!is(rom, ...QR_LIST_TABLE_BEFORE) || SM_SLOTS[0] + 4 > rom.length) return null
  for (const [mark, header] of [[SM_MARK, SM_HEADER], [SM_MARK_EARLIER, SM_HEADER_EARLIER]] as const) {
    const base = readU32(rom, SM_SLOTS[0]) - header
    if (base >= 0 && base + header <= rom.length && readAscii(rom, base, 8) === mark) return { base, earlier: mark === SM_MARK_EARLIER }
  }
  return null
}

function shotMapMenuRemove(rom: Uint8Array): void {
  const block = shotMapMenuBlock(rom)
  if (block === null) return
  const { base } = block
  const size = readU32(rom, base + 8)
  SM_SLOTS.forEach((slot, i) => writeU32(rom, slot, readU32(rom, base + 12 + 4 * i)))
  if (!block.earlier) {
    const [full, after] = [0, 4].map((i) => readU32(rom, base + SM_HEADER_EARLIER + i))
    SM_PAUSE.forEach(({ op, at }, i) => {
      const list = readU32(rom, at)
      if (full !== 0 && is(rom, ...op) && list >= base && list < base + size) writeU32(rom, at, i === 0 ? full : after)
    })
  }
  erase(rom, base, size)
}

function shotMapMenuApply(work: Work, entry: number): void {
  const originals = SM_SLOTS.map((slot) => readU32(work.rom, slot))
  const pause = shotMapPauseLists(work.rom)
  const distinct = [...new Set([...originals, ...(pause ?? [])])]
  const lists = distinct.map((at) => smList(work.rom, at, pause?.includes(at) ? SM_PAUSE_MOST : undefined)!)
  const size = SM_HEADER + lists.reduce((sum, list) => sum + list.length + MENU_ITEM + 4 + MENU_LIST_END.length, 0)
  const claimed = claimSpace(work.rom, size, true)
  if (!claimed) throw new HackError(`There is no room left in this ROM for the code this needs.${fullRomReason(work.rom)}`)
  work.rom = claimed.rom
  const base = claimed.at
  const blob = new Uint8Array(size)
  const view = new DataView(blob.buffer)
  blob.set(ascii(SM_MARK))
  view.setUint32(8, size)
  originals.forEach((at, i) => view.setUint32(12 + 4 * i, at))
  pause?.forEach((at, i) => view.setUint32(SM_HEADER_EARLIER + 4 * i, at))
  const copies = new Map<number, number>()
  let at = SM_HEADER
  distinct.forEach((original, i) => {
    copies.set(original, base + at)
    blob.set(lists[i], at)
    at += lists[i].length
    view.setUint16(at, MENU_ITEM)
    blob.set(ascii(SM_ITEM_TEXT), at + 2)
    view.setUint32(at + MENU_ITEM, entry)
    at += MENU_ITEM + 4
    blob.set(MENU_LIST_END, at)
    at += MENU_LIST_END.length
  })
  work.rom.set(blob, base)
  SM_SLOTS.forEach((slot, i) => writeU32(work.rom, slot, copies.get(originals[i])!))
  if (pause) SM_PAUSE.forEach(({ at: site }, i) => writeU32(work.rom, site, copies.get(pause[i === 0 ? 0 : 1])!))
}

// Where the code is, if the first hook calls it.
function shotMapIn(rom: Uint8Array): number | null {
  return shotMapVersion(rom)?.base ?? null
}
// Its version: an earlier one (SHOTMAP68K_V1 or _V2, recognised and replaced when the hacks are next applied) or the
// current one; the size of its block.
function shotMapVersion(rom: Uint8Array): { base: number; earlier: boolean; size: number } | null {
  const [hook, entry] = SHOTMAP_HOOKS[0]
  if (readU16(rom, hook.at) !== OP_JSR) return null
  const base = readU32(rom, hook.at + 2) - entry
  if (base < 0) return null
  if (is(rom, base, SHOTMAP68K)) return { base, earlier: false, size: shotMapSize() }
  const code = [SHOTMAP68K_V2, SHOTMAP68K_V1].find((c) => is(rom, base, c))
  return code ? { base, earlier: true, size: shotMapSize({ ...NHL94_SHOTMAP, code }) } : null
}

// Whether the shot map is an earlier version, or stick shots' saves do not reach it (a ROM made before they did).
export function shotMapOutdated(rom: Uint8Array): boolean {
  const found = shotMapVersion(rom)
  if (!found || shotMap.detect(rom) !== true) return false
  const stick = stickIn(rom)
  return found.earlier || (stick !== null && stick.count !== found.base + SHOTMAP_COUNT)
}
const smHooked = (rom: Uint8Array, hook: Hook, target: number) =>
  readU16(rom, hook.at) === OP_JSR &&
  readU32(rom, hook.at + 2) === target &&
  (hook.original.length === 6 || readU16(rom, hook.at + 6) === (hook.at === SHOTMAP_HOOKS[2][0].at ? SHOTMAP_SECOND_TAIL : OP_NOP))

const shotMap: Part<boolean> = {
  detect(rom) {
    if (SHOTMAP_HOOKS.every(([hook]) => is(rom, hook.at, hook.original))) return false
    const base = shotMapIn(rom)
    if (base === null || !SHOTMAP_HOOKS.every(([hook, entry]) => smHooked(rom, hook, base + entry))) return undefined
    return shotMapMenuBlock(rom) !== null ? true : undefined
  },
  remove(rom) {
    const found = shotMapVersion(rom)
    if (found === null) return
    const { base } = found
    // The QR code's menu item sits on top of this one's lists: out first (its step puts it back).
    qrMenuRemove(rom)
    const stick = stickIn(rom)
    if (stick?.count === base + SHOTMAP_COUNT) rom.set(STICK_CODE.subarray(STICK_BCLR, STICK_BCLR + 6), stick.target + STICK_BCLR)
    for (const [hook, entry] of SHOTMAP_HOOKS) if (smHooked(rom, hook, base + entry)) rom.set(hook.original, hook.at)
    shotMapMenuRemove(rom)
    erase(rom, base, found.size)
  },
  apply(work, value) {
    if (!value) return
    if (!SHOTMAP_HOOKS.every(([hook]) => is(work.rom, hook.at, hook.original)) || !shotMapMenuSite(work.rom)) {
      throw new HackError("This ROM's shot or menu code is not the original game's, so the shot map cannot be added.")
    }
    const claimed = claimSpace(work.rom, shotMapSize(), true)
    if (!claimed) throw new HackError(`There is no room left in this ROM for the code this needs.${fullRomReason(work.rom)}`)
    work.rom = claimed.rom
    const base = claimed.at
    work.rom.set(shotMapBlob(base), base)
    for (const [hook, entry] of SHOTMAP_HOOKS) writeHook(work.rom, hook, base + entry)
    writeU16(work.rom, SHOTMAP_HOOKS[2][0].at + 6, SHOTMAP_SECOND_TAIL)
    // Stick shots (its step comes before): its saves settled by the shot map too.
    const stick = stickIn(work.rom)
    if (stick) {
      writeU16(work.rom, stick.target + STICK_BCLR, OP_JSR)
      writeU32(work.rom, stick.target + STICK_BCLR + 2, base + SHOTMAP_COUNT)
    }
    shotMapMenuApply(work, base + SHOTMAP_MENU)
  },
}

const blockedShots: Part<boolean> = {
  detect(rom) {
    if (blkIn(rom)) return true
    if (gpPages(rom)?.blk) return undefined
    // Only where the editor knows giveaways' code (in or out): a ROM whose own code is there (the EVO builds) may
    // use the same RAM.
    if (giveaways.detect(rom) === undefined) return undefined
    return BLK_HOOKS.every(([hook]) => is(rom, hook.at, hook.original)) && blkCode(rom) !== null ? false : undefined
  },
  remove(rom) {
    removePages(rom)
    const found = blkIn(rom)
    if (!found) return
    erase(rom, found.base, found.length)
    for (const [hook] of BLK_HOOKS) rom.set(hook.original, hook.at)
    if (!found.rows) return
    for (const i of GT_TABLE_HOOKS) rom.set(GT_HOOKS[i][0].original, GT_HOOKS[i][0].at)
    for (const l of GT_LIMITS) writeU16(rom, l.at, l.original)
  },
  // After giveaways: its Game Stats row, when it is in, keeps the table's last place.
  apply(work, value) {
    if (!value) return
    const base = place(work, blkCode(work.rom)!)
    for (const [hook, entry] of BLK_HOOKS) writeHook(work.rom, hook, base + entry)
    const free =
      GT_TABLE_HOOKS.every((i) => is(work.rom, GT_HOOKS[i][0].at, GT_HOOKS[i][0].original)) && GT_LIMITS.every((l) => readU16(work.rom, l.at) === l.original)
    if (!free) return
    GT_TABLE_HOOKS.forEach((i, n) => writeHook(work.rom, GT_HOOKS[i][0], base + BLK_TABLE_ENTRIES[n]))
    for (const l of GT_LIMITS) writeU16(work.rom, l.at, l.hacked)
  },
}

// ------------------------------------------------------------ the whole ROM

// What is in a ROM now.
export function detectHacks(rom: Uint8Array): HackState {
  // The speed-up's jmps are over the starts of routines other hacks change, so those are looked for with it out.
  const speedUp = speedUpAt(rom)
  if (typeof speedUp === 'number') {
    const without = rom.slice()
    takeOutSpeedUp(without, speedUp)
    const state = detectWithoutRomBot(without)
    return { ...state, choices: { ...state.choices, speedUp: true } }
  }
  const state = detectWithoutRomBot(rom)
  return speedUp === undefined ? { ...state, unknown: [...state.unknown, 'speedUp'] } : state
}

// Late in a 2 MB ROM the bot can lie where the fighting patch's save memory code goes ($1F9A00), and fighting read as not
// known: the rest is looked for with the bot out, since it comes out before fighting goes in.
const FIGHT_CODE_AT = 0x1f9a00
function detectWithoutRomBot(rom: Uint8Array): HackState {
  // Its Difficulty line is on places of the menu the fighting patch is known by, so the rest is looked for without it too.
  const line = romBotLineIn(rom)
  const bot = line || rom.length <= LARGEST_ROM ? romBotBlock(rom) : null
  const level = line || bot?.parts.some((part) => part.at + part.size > FIGHT_CODE_AT) ? romBot.detect(rom) : undefined
  if (level === undefined) return detectWithoutSpeedUp(rom)
  const without = rom.slice()
  romBot.remove(without)
  const state = detectWithoutSpeedUp(without)
  return { ...state, choices: { ...state.choices, romBot: level, romBotLine: line } }
}

function detectWithoutSpeedUp(rom: Uint8Array): HackState {
  const unknown: HackPart[] = []
  const found = <T>(part: HackPart, value: T | undefined, otherwise: T): T => {
    if (value === undefined) unknown.push(part)
    return value ?? otherwise
  }
  const scale = found('ratings', ratings.detect(rom), { wide: NO_HACKS.wideRatings, bonuses: NO_HACKS.bonuses })
  // The knockdown hook counts exactly when the injury risk is in.
  const hit = hitHook.detect(rom)
  const through = letThrough.detect(rom)
  const roster = nlcRoster.detect(rom)
  const risk = injuryRisk.detect(rom)
  const injury = risk && hit && hit.counting === risk.bonus > 0 ? risk : undefined
  const choices: HackChoices = {
    weightFix: found('weightFix', weightFix.detect(rom), NO_HACKS.weightFix),
    bodychecks: found('bodychecks', bodychecks.detect(rom), NO_HACKS.bodychecks),
    secondAssist: found('secondAssist', secondAssist.detect(rom), NO_HACKS.secondAssist),
    oneTimerAssist: found('oneTimerAssist', oneTimerAssist.detect(rom), NO_HACKS.oneTimerAssist),
    regainAssist: found('regainAssist', regainAssist.detect(rom), NO_HACKS.regainAssist),
    plusMinus: found('plusMinus', plusMinus.detect(rom), NO_HACKS.plusMinus),
    wideRatings: scale.wide,
    bonuses: scale.bonuses,
    threeStars: found('threeStars', threeStars.detect(rom), NO_HACKS.threeStars),
    baseWeight: found('baseWeight', baseWeight.detect(rom), NO_HACKS.baseWeight),
    checkFix: found('checkFix', checkFix.detect(rom), NO_HACKS.checkFix),
    aggressionFix: found('aggressionFix', aggressionFix.detect(rom), NO_HACKS.aggressionFix),
    ppPkFix: found('ppPkFix', ppPkFix.detect(rom), NO_HACKS.ppPkFix),
    comebackFix: found('comebackFix', comebackFix.detect(rom), NO_HACKS.comebackFix),
    passFix: found('passFix', passFix.detect(rom), NO_HACKS.passFix),
    openNetFix: found('openNetFix', openNetFix.detect(rom), NO_HACKS.openNetFix),
    repeatCheckFix: found('repeatCheckFix', repeatCheckFix.detect(rom), NO_HACKS.repeatCheckFix),
    // chaos's own fight tool's build (fight.ts): not known, so left as it is, but in, so the fight options are offered.
    fighting: found('fighting', fightState(rom), fightToolChoice(rom) ?? NO_HACKS.fighting),
    faceoffFix: found('faceoffFix', faceoffFix.detect(rom), NO_HACKS.faceoffFix),
    paintedDots: found('paintedDots', paintedDots.detect(rom), NO_HACKS.paintedDots),
    longNames: found('longNames', longNames.detect(rom), NO_HACKS.longNames),
    runawayFix: found('runawayFix', runawayFix.detect(rom), NO_HACKS.runawayFix),
    penaltyShotTableFix: found('penaltyShotTableFix', penaltyShotTableFix.detect(rom), NO_HACKS.penaltyShotTableFix),
    penaltyShotFixes: found('penaltyShotFixes', penaltyShotFixes.detect(rom), NO_HACKS.penaltyShotFixes),
    goaliePullFix: found('goaliePullFix', goaliePullFix.detect(rom), NO_HACKS.goaliePullFix),
    blindRingFix: found('blindRingFix', blindRingFix.detect(rom), NO_HACKS.blindRingFix),
    snipingFix: found('snipingFix', snipingFix.detect(rom), NO_HACKS.snipingFix),
    awarenessFix: found('awarenessFix', awarenessFix.detect(rom), NO_HACKS.awarenessFix),
    centreDefenceFix: found('centreDefenceFix', centreDefenceFix.detect(rom), NO_HACKS.centreDefenceFix),
    goalieTurnFix: found('goalieTurnFix', goalieTurnFix.detect(rom), NO_HACKS.goalieTurnFix),
    goalieBladeFix: found('goalieBladeFix', goalieBladeFix.detect(rom), NO_HACKS.goalieBladeFix),
    shotScatterFix: found('shotScatterFix', shotScatterFix.detect(rom), NO_HACKS.shotScatterFix),
    shotsOnAim: found('shotsOnAim', shotsOnAim.detect(rom), NO_HACKS.shotsOnAim),
    noBobbles: found('noBobbles', noBobbles.detect(rom), NO_HACKS.noBobbles),
    goalieLetThrough: found('goalieLetThrough', through?.chance, NO_HACKS.goalieLetThrough),
    goalieLetThroughRatings: found('goalieLetThroughRatings', through?.ratings, NO_HACKS.goalieLetThroughRatings),
    crowdFix: found('crowdFix', crowdFix.detect(rom), NO_HACKS.crowdFix),
    skatersFix: found('skatersFix', skatersFix.detect(rom), NO_HACKS.skatersFix),
    benchHopFix: found('benchHopFix', benchHopFix.detect(rom), NO_HACKS.benchHopFix),
    starsCrashFix: found('starsCrashFix', starsCrashFix.detect(rom), NO_HACKS.starsCrashFix),
    faceoffFreezeFix: found('faceoffFreezeFix', faceoffFreezeFix.detect(rom), NO_HACKS.faceoffFreezeFix),
    matchupColourFix: found('matchupColourFix', matchupColourFix.detect(rom), NO_HACKS.matchupColourFix),
    faceoffFadeFix: found('faceoffFadeFix', faceoffFadeFix.detect(rom), NO_HACKS.faceoffFadeFix),
    noSaveMemory: found('noSaveMemory', noSaveMemory.detect(rom), NO_HACKS.noSaveMemory),
    injuryBoxFix: found('injuryBoxFix', injuryBoxFix.detect(rom), NO_HACKS.injuryBoxFix),
    teamRecords: found('teamRecords', teamRecords.detect(rom), NO_HACKS.teamRecords),
    stickShots: found('stickShots', stickShots.detect(rom), NO_HACKS.stickShots),
    goalieHold: found('goalieHold', goalieHold.detect(rom), NO_HACKS.goalieHold),
    diveHold: found('diveHold', diveHold.detect(rom), NO_HACKS.diveHold),
    goalieWidth: NO_HACKS.goalieWidth,
    goalieOut: NO_HACKS.goalieOut,
    goalieLine: found('goalieLine', goalieLine.detect(rom), NO_HACKS.goalieLine),
    stamina: found('stamina', stamina.detect(rom), NO_HACKS.stamina),
    energyDrain: found('energyDrain', energyDrain.detect(rom), NO_HACKS.energyDrain),
    energyRecovery: found('energyRecovery', energyRecovery.detect(rom), NO_HACKS.energyRecovery),
    noSkatingDrain: found('noSkatingDrain', noSkatingDrain.detect(rom), NO_HACKS.noSkatingDrain),
    burstEnergy: found('burstEnergy', burstEnergy.detect(rom), NO_HACKS.burstEnergy),
    speedBurst: found('speedBurst', speedBurst.detect(rom), NO_HACKS.speedBurst),
    turnRate: found('turnRate', turnRate.detect(rom), NO_HACKS.turnRate),
    realTime: found('clock', clock.detect(rom), NO_HACKS.realTime),
    injuries: found('injuries', injuries.detect(rom), NO_HACKS.injuries),
    injuryNames: found('injuryNames', injuryNames.detect(rom), NO_HACKS.injuryNames),
    referees: found('referees', referees.detect(rom), NO_HACKS.referees),
    fightMomentum: found('fightMomentum', fightMomentum.detect(rom), NO_HACKS.fightMomentum),
    fightsFour: found('fightsFour', fightsFour.detect(rom), NO_HACKS.fightsFour),
    fightOnce: found('fightOnce', fightOnce.detect(rom), NO_HACKS.fightOnce),
    lateCheckFights: found('lateCheckFights', lateCheckFights.detect(rom), NO_HACKS.lateCheckFights),
    latePenalty: found('latePenalty', latePenaltyState(rom), NO_HACKS.latePenalty),
    instigator: found('instigator', instigator.detect(rom), NO_HACKS.instigator),
    fightInjuries: found('fightInjuries', fightInjuries.detect(rom), NO_HACKS.fightInjuries),
    fightBannerFix: found('fightBannerFix', fightBannerFix.detect(rom), NO_HACKS.fightBannerFix),
    fightLimit: found('fightLimit', fightLimit.detect(rom), NO_HACKS.fightLimit),
    fightMisconduct: found('fightMisconduct', limitState(rom)?.misconduct, NO_HACKS.fightMisconduct),
    instigatorPims: found('instigatorPims', instigatorPims.detect(rom), NO_HACKS.instigatorPims),
    instigatorMisconduct: found('instigatorMisconduct', limitState(rom)?.instigator, NO_HACKS.instigatorMisconduct),
    injuredFightFix: found('injuredFightFix', injuredFightFix.detect(rom), NO_HACKS.injuredFightFix),
    fightNoKnockback: found('fightNoKnockback', fightNoKnockback.detect(rom), NO_HACKS.fightNoKnockback),
    fightCharge: found('fightCharge', fightCharge.detect(rom), NO_HACKS.fightCharge),
    fightGrabPunch: found('fightGrabPunch', fightGrabPunch.detect(rom), NO_HACKS.fightGrabPunch),
    hotColdRange: found('hotColdRange', hotColdRange.detect(rom), NO_HACKS.hotColdRange),
    noIcing: found('noIcing', noIcing.detect(rom), NO_HACKS.noIcing),
    hybridIcing: found('hybridIcing', hybridIcing.detect(rom), NO_HACKS.hybridIcing),
    delayedCalls: found('delayedCalls', delayedCalls.detect(rom), NO_HACKS.delayedCalls),
    evenUpCalls: found('evenUpCalls', evenUpCalls.detect(rom), NO_HACKS.evenUpCalls),
    threeOnThree: found('threeOnThree', threeOnThree.detect(rom), NO_HACKS.threeOnThree),
    bCheckPenaltiesOff: found('bCheckPenaltiesOff', bCheckPenaltiesOff.detect(rom), NO_HACKS.bCheckPenaltiesOff),
    goalieDelay: found('goalieDelay', goalieDelay.detect(rom), NO_HACKS.goalieDelay),
    fewerSkaterLines: found('fewerSkaterLines', fewerSkaterLines.detect(rom), NO_HACKS.fewerSkaterLines),
    introWait: found('introWait', introWait.detect(rom), NO_HACKS.introWait),
    fourthPeriodOvertime: found('fourthPeriodOvertime', fourthPeriodOvertime.detect(rom), NO_HACKS.fourthPeriodOvertime),
    seasonTies: found('seasonTies', seasonTies.detect(rom), NO_HACKS.seasonTies),
    anyPosition: found('anyPosition', anyPosition.detect(rom), NO_HACKS.anyPosition),
    nlcDefault: found('nlcDefault', nlcDefault.detect(rom), NO_HACKS.nlcDefault),
    nlcEdit: found('nlcEdit', nlcEdit.detect(rom), NO_HACKS.nlcEdit),
    nlcRoster: found('nlcRoster', roster?.on, NO_HACKS.nlcRoster),
    nlcRosterTitle: found('nlcRosterTitle', roster?.title, NO_HACKS.nlcRosterTitle),
    offPlaysSc1: found('offPlaysSc1', offPlaysSc1.detect(rom), NO_HACKS.offPlaysSc1),
    restedLines: found('restedLines', restedLines.detect(rom), NO_HACKS.restedLines),
    holdALines: found('holdALines', holdALines.detect(rom), NO_HACKS.holdALines),
    shootoutSc1: found('shootoutSc1', shootoutSc1.detect(rom), NO_HACKS.shootoutSc1),
    playoffsRound2: found('playoffsRound2', playoffsRound2.detect(rom), NO_HACKS.playoffsRound2),
    lineBoxSeconds: found('lineBoxSeconds', lineBoxSeconds.detect(rom), NO_HACKS.lineBoxSeconds),
    lineNames: found('lineNames', lineNames.detect(rom), NO_HACKS.lineNames),
    cardLineTitle: found('cardLineTitle', cardLineTitle.detect(rom), NO_HACKS.cardLineTitle),
    cardStats: found('cardStats', cardStats.detect(rom), NO_HACKS.cardStats),
    hitEnergy: found('hitEnergy', hit?.energy, NO_HACKS.hitEnergy),
    holdEnergy: found('holdEnergy', holdEnergy.detect(rom), NO_HACKS.holdEnergy),
    injuryBonus: found('injuryBonus', injury?.bonus, NO_HACKS.injuryBonus),
    injuryCap: found('injuryCap', injury?.cap, NO_HACKS.injuryCap),
    puckFriction: found('puckFriction', puckFriction.detect(rom), NO_HACKS.puckFriction),
    penaltySeconds: found('penaltySeconds', penaltySeconds.detect(rom), NO_HACKS.penaltySeconds),
    fightSeconds: found('fightSeconds', fightSeconds.detect(rom), NO_HACKS.fightSeconds),
    shootoutInjuries: found('shootoutInjuries', shootoutInjuries.detect(rom), NO_HACKS.shootoutInjuries),
    clutchTime: found('clutchTime', clutchTime.detect(rom), NO_HACKS.clutchTime),
    choppyIce: found('choppyIce', choppyIce.detect(rom), NO_HACKS.choppyIce),
    noFlips: found('noFlips', noFlips.detect(rom), NO_HACKS.noFlips),
    giveaways: found('giveaways', giveaways.detect(rom), NO_HACKS.giveaways),
    blockedShots: found('blockedShots', blockedShots.detect(rom), NO_HACKS.blockedShots),
    posts: found('posts', posts.detect(rom), NO_HACKS.posts),
    shotMap: found('shotMap', shotMap.detect(rom), NO_HACKS.shotMap),
    boxScoreQr: found('boxScoreQr', boxScoreQr.detect(rom), NO_HACKS.boxScoreQr),
    boxScoreQrAfter: found('boxScoreQrAfter', boxScoreQrAfter.detect(rom), NO_HACKS.boxScoreQrAfter),
    nhlShootout: found('nhlShootout', nhlShootout.detect(rom), NO_HACKS.nhlShootout),
    timeOnIce: found('timeOnIce', timeOnIce.detect(rom), NO_HACKS.timeOnIce),
    fightsPage: found('fightsPage', fightsPage.detect(rom), NO_HACKS.fightsPage),
    playoffTotals: found('playoffTotals', playoffTotals.detect(rom), NO_HACKS.playoffTotals),
    puckColours: found('puckColours', puckColours.detect(rom), NO_HACKS.puckColours),
    netColours: found('netColours', netColours.detect(rom), NO_HACKS.netColours),
    greenFan: found('greenFan', greenFan.detect(rom), NO_HACKS.greenFan),
    noFans: found('noFans', noFans.detect(rom), NO_HACKS.noFans),
    noTitleLettering: found('noTitleLettering', noTitleLettering.detect(rom), NO_HACKS.noTitleLettering),
    noTitleShield: found('noTitleShield', noTitleShield.detect(rom), NO_HACKS.noTitleShield),
    noTitleNhlpa: found('noTitleNhlpa', noTitleNhlpa.detect(rom), NO_HACKS.noTitleNhlpa),
    creditColour: found('creditColour', creditColour.detect(rom), NO_HACKS.creditColour),
    creditEdge: found('creditEdge', creditEdge.detect(rom), NO_HACKS.creditEdge),
    intermissionReport: found('intermissionReport', intermissionReport.detect(rom), NO_HACKS.intermissionReport),
    clockwiseSprites: found('clockwiseSprites', clockwiseState(rom), NO_HACKS.clockwiseSprites),
    barrPick: found('barrPick', barrPick.detect(rom), NO_HACKS.barrPick),
    barrCoin: found('barrCoin', barrCoin.detect(rom), NO_HACKS.barrCoin),
    // With the long fall the injury animation is not the original's, so the blood cannot go in: off, not unknown.
    headBleeding: found('headBleeding', bloodChoice(rom) ?? (injuries.detect(rom) === 'longFall' ? false : undefined), NO_HACKS.headBleeding),
    organResume: found('organResume', organResume.detect(rom), NO_HACKS.organResume),
    goalReplay: found('goalReplay', goalReplay.detect(rom), NO_HACKS.goalReplay),
    practiceMode: found('practiceMode', practiceMode.detect(rom), NO_HACKS.practiceMode),
    romBot: found('romBot', romBot.detect(rom), NO_HACKS.romBot),
    romBotLine: false,
    speedUp: false,
  }
  const [width, out] = [goalieWidth.detect(rom), goalieOut.detect(rom)]
  if (width === undefined || out === undefined) unknown.push('goalieBox')
  else Object.assign(choices, { goalieWidth: width, goalieOut: out })
  return { choices, unknown }
}

// A ROM with the wanted hacks, which may be larger than the one given. Parts
// whose code is not recognised are left exactly as they are. Like smozROM,
// it takes out every hack it knows and puts the wanted ones in afresh, in
// smozROM's order, so that the same choices always give the same ROM.
// `smozRom` puts in smozROM's own versions where NOSE4Web's differ (see Work).
// The ROM bot grew from 8 to 37 KB with ROM Bot 4, and to 38 KB with 4.2: a ROM with an earlier one keeps it where the current one, or what goes
// in after it, has no room.
export function hackRom(rom: Uint8Array, wanted: HackChoices, smozRom = false): Uint8Array {
  const bot = wanted.romBot === 'off' ? null : romBotBlock(rom)
  // The earlier ones have no Difficulty line: with it wanted, only the current one will do.
  if (!bot?.earlier || wanted.romBotLine) return hackRomWith(rom, wanted, smozRom)
  try {
    return hackRomWith(rom, wanted, smozRom)
  } catch {
    // Anything but the bot's room goes wrong again here.
    return hackRomWith(rom, wanted, smozRom, bot.version)
  }
}

function hackRomWith(rom: Uint8Array, wanted: HackChoices, smozRom: boolean, earlierRomBot?: RomBotVersion): Uint8Array {
  if (!validBase(wanted.baseWeight)) throw new HackError('A base weight has to be an even number from 102 to 152.')
  for (const key of Object.keys(HACK_RANGES) as (keyof typeof HACK_RANGES)[]) {
    const [least, most] = HACK_RANGES[key]
    if (!Number.isInteger(wanted[key]) || wanted[key] < least || wanted[key] > most) throw new HackError(`${HACK_TITLES[key]} has to be a whole number from ${least} to ${most}.`)
  }
  if (wanted.injuries === 'longFall' && wanted.headBleeding) {
    throw new HackError('A long fall instead of an injury and head bleeding cannot both be on: with no injuries, the blood would never show.')
  }
  if (wanted.clockwiseSprites && wanted.netColours !== NO_HACKS.netColours) {
    throw new HackError("Clockwise's sprite edit redraws the nets for their own colours: with it on, keep the nets in the original colours.")
  }
  if (wanted.barrPick && wanted.barrCoin) {
    throw new HackError("Ron Barr's pick every game and the pick by a coin flip cannot both be on: Ron Barr picks one way or the other.")
  }
  if (wanted.romBot === 'original' && !wanted.romBotLine) {
    throw new HackError("The ROM bot can start on Original only with its level on Game Setup: without that line, nobody could turn it on.")
  }
  const { unknown, choices } = detectHacks(rom)
  // Line names checked where they change (a league ROM's own may have other characters already).
  const badNames = wanted.lineNames === choices.lineNames ? null : lineNamesError(wanted.lineNames)
  if (badNames) throw new HackError(badNames)
  if (wanted.cardLineTitle !== choices.cardLineTitle && (!CARD_LINE_TITLE_CHARACTERS.test(wanted.cardLineTitle) || !wanted.cardLineTitle.trim())) {
    throw new HackError('The line title on the player cards is 1 to 13 letters, digits, spaces or ! " \' ( ) , - . / : ? _ (not only spaces).')
  }
  const badRosterTitle = wanted.nlcRosterTitle === choices.nlcRosterTitle ? null : nlcRosterTitleError(wanted.nlcRosterTitle)
  if (badRosterTitle) throw new HackError(badRosterTitle)
  const work: Work = { rom: rom.slice(), smozRom, earlierRomBot }
  // The speed-up copies routines as the other hacks leave them: it comes out before them all and goes in after them.
  const speedUp = speedUpAt(work.rom)
  if (typeof speedUp === 'number') takeOutSpeedUp(work.rom, speedUp)
  // The bot's Difficulty line too: fighting's menu changes go over the same places. It goes back in with the bot, last.
  if (!unknown.includes('romBot')) takeOutRomBotLine(work.rom)
  // Fighting that stays in is left as it is, but for its menu's starting
  // choice. Head bleeding goes on top of everything: it comes out first, and
  // goes in last. Taken out even where it stays, so that the code the other
  // hacks place goes where it went before it (else, on a ROM whose own hack
  // code NOSE4Web moves, that code went past the blood on the second apply:
  // the same game, different bytes; Match Viewer, CDL Season 12).
  const fightKept = choices.fighting !== 'none' && wanted.fighting !== 'none'
  // Fighting this editor leaves as it is: its own kept, or another build of the patch it does not know (left alone).
  const fightStays = fightKept || unknown.includes('fighting')
  // Clockwise's sprite edit staying on in a ROM without NOSE4Web's tape is not touched (see its steps).
  const spritesKept = choices.clockwiseSprites && wanted.clockwiseSprites && !hasNoseTape(rom)
  const bloodKnown = !unknown.includes('headBleeding')
  // Read afresh: work.rom changes in place below, and a state remembered for it would go stale.
  // From work.rom, not rom: the speed-up's jmp hides the code it is known by.
  if (bloodKnown && bloodInNow(work.rom)) work.rom = bloodTakenOut(work.rom)
  const removeFight = () => {
    if (fightKept) return
    // Instigator penalties', fight injuries' and the banner fix's code is found from its jsr in the fight code, which
    // goes with it.
    instigator.remove(work.rom)
    fightInjuries.remove(work.rom)
    fightBannerFix.remove(work.rom)
    fightLimit.remove(work.rom)
    instigatorPims.remove(work.rom)
    fightNoKnockback.remove(work.rom)
    fightCharge.remove(work.rom)
    fightGrabPunch.remove(work.rom)
    work.rom = withoutFight(work.rom)
  }
  const putFight = () => {
    if (fightKept && wanted.fighting !== 'none') {
      work.rom = withFightChoice(work.rom, wanted.fighting)
      return
    }
    applyFight(work, wanted.fighting)
  }
  const putPages = (gv: boolean, blk: boolean, fgt: boolean) => {
    const pages = { gv, blk, fgt, toi: wanted.timeOnIce }
    if (wanted.playoffTotals && !unknown.includes('playoffTotals') && (gv || blk || fgt || pages.toi)) applyPlayoffPages(work, pages)
    else if (gv || blk || fgt) applyPages(work, pages)
    else timeOnIce.apply(work, wanted.timeOnIce)
  }
  const steps: [HackPart, () => void, () => void][] = [
    ['weightFix', () => weightFix.remove(work.rom), () => weightFix.apply(work, wanted.weightFix)],
    ['bodychecks', () => bodychecks.remove(work.rom), () => bodychecks.apply(work, wanted.bodychecks)],
    ['baseWeight', () => baseWeight.remove(work.rom), () => baseWeight.apply(work, wanted.baseWeight)],
    ['secondAssist', () => secondAssist.remove(work.rom), () => secondAssist.apply(work, wanted.secondAssist)],
    ['oneTimerAssist', () => oneTimerAssist.remove(work.rom), () => oneTimerAssist.apply(work, wanted.oneTimerAssist, wanted.secondAssist)],
    ['regainAssist', () => regainAssist.remove(work.rom), () => regainAssist.apply(work, wanted.regainAssist)],
    ['ratings', () => ratings.remove(work.rom), () => ratings.apply(work, { wide: wanted.wideRatings, bonuses: wanted.bonuses })],
    ['plusMinus', () => plusMinus.remove(work.rom), () => plusMinus.apply(work, wanted.plusMinus)],
    ['threeStars', () => threeStars.remove(work.rom), () => threeStars.apply(work, wanted.threeStars)],
    ['checkFix', () => checkFix.remove(work.rom), () => checkFix.apply(work, wanted.checkFix)],
    ['aggressionFix', () => aggressionFix.remove(work.rom), () => aggressionFix.apply(work, wanted.aggressionFix)],
    ['ppPkFix', () => ppPkFix.remove(work.rom), () => ppPkFix.apply(work, wanted.ppPkFix)],
    ['comebackFix', () => comebackFix.remove(work.rom), () => comebackFix.apply(work, wanted.comebackFix)],
    ['goalieHold', () => goalieHold.remove(work.rom), () => goalieHold.apply(work, wanted.goalieHold)],
    ['diveHold', () => diveHold.remove(work.rom), () => diveHold.apply(work, wanted.diveHold)],
    ['goalieBox', () => goalieWidth.remove(work.rom), () => goalieWidth.apply(work, wanted.goalieWidth)],
    ['goalieBox', () => goalieOut.remove(work.rom), () => goalieOut.apply(work, wanted.goalieOut)],
    ['goalieLine', () => goalieLine.remove(work.rom), () => goalieLine.apply(work, wanted.goalieLine)],
    ['stamina', () => stamina.remove(work.rom), () => stamina.apply(work, wanted.stamina)],
    ['energyDrain', () => energyDrain.remove(work.rom), () => energyDrain.apply(work, wanted.energyDrain)],
    ['energyRecovery', () => energyRecovery.remove(work.rom), () => energyRecovery.apply(work, wanted.energyRecovery)],
    ['noSkatingDrain', () => noSkatingDrain.remove(work.rom), () => noSkatingDrain.apply(work, wanted.noSkatingDrain)],
    ['burstEnergy', () => burstEnergy.remove(work.rom), () => burstEnergy.apply(work, wanted.burstEnergy)],
    ['speedBurst', () => speedBurst.remove(work.rom), () => speedBurst.apply(work, wanted.speedBurst)],
    ['turnRate', () => turnRate.remove(work.rom), () => turnRate.apply(work, wanted.turnRate)],
    ['clock', () => clock.remove(work.rom), () => clock.apply(work, wanted.realTime)],
    ['passFix', () => passFix.remove(work.rom), () => passFix.apply(work, wanted.passFix)],
    ['openNetFix', () => openNetFix.remove(work.rom), () => openNetFix.apply(work, wanted.openNetFix)],
    ['repeatCheckFix', () => repeatCheckFix.remove(work.rom), () => repeatCheckFix.apply(work, wanted.repeatCheckFix)],
    ['faceoffFix', () => faceoffFix.remove(work.rom), () => faceoffFix.apply(work, wanted.faceoffFix, wanted.paintedDots)],
    // After faceoffFix, which takes the block its numbers are in when it is in.
    ['paintedDots', () => paintedDots.remove(work.rom), () => paintedDots.apply(work, wanted.paintedDots)],
    ['longNames', () => longNames.remove(work.rom), () => longNames.apply(work, wanted.longNames)],
    ['runawayFix', () => runawayFix.remove(work.rom), () => runawayFix.apply(work, wanted.runawayFix)],
    ['penaltyShotTableFix', () => penaltyShotTableFix.remove(work.rom), () => penaltyShotTableFix.apply(work, wanted.penaltyShotTableFix)],
    ['penaltyShotFixes', () => penaltyShotFixes.remove(work.rom), () => penaltyShotFixes.apply(work, wanted.penaltyShotFixes)],
    ['goaliePullFix', () => goaliePullFix.remove(work.rom), () => goaliePullFix.apply(work, wanted.goaliePullFix)],
    ['blindRingFix', () => blindRingFix.remove(work.rom), () => blindRingFix.apply(work, wanted.blindRingFix)],
    ['snipingFix', () => snipingFix.remove(work.rom), () => snipingFix.apply(work, wanted.snipingFix)],
    ['awarenessFix', () => awarenessFix.remove(work.rom), () => awarenessFix.apply(work, wanted.awarenessFix)],
    ['centreDefenceFix', () => centreDefenceFix.remove(work.rom), () => centreDefenceFix.apply(work, wanted.centreDefenceFix)],
    ['goalieTurnFix', () => goalieTurnFix.remove(work.rom), () => goalieTurnFix.apply(work, wanted.goalieTurnFix)],
    ['shotScatterFix', () => shotScatterFix.remove(work.rom), () => shotScatterFix.apply(work, wanted.shotScatterFix)],
    ['shotsOnAim', () => shotsOnAim.remove(work.rom), () => shotsOnAim.apply(work, wanted.shotsOnAim)],
    ['noBobbles', () => noBobbles.remove(work.rom), () => noBobbles.apply(work, wanted.noBobbles)],
    ['goalieLetThrough', () => letThrough.remove(work.rom), () => letThrough.apply(work, { chance: wanted.goalieLetThrough, ratings: wanted.goalieLetThroughRatings })],
    ['crowdFix', () => crowdFix.remove(work.rom), () => crowdFix.apply(work, wanted.crowdFix)],
    ['stickShots', () => stickShots.remove(work.rom), () => stickShots.apply(work, wanted.stickShots)],
    ['injuries', () => injuries.remove(work.rom), () => injuries.apply(work, wanted.injuries)],
    ['injuryNames', () => injuryNames.remove(work.rom), () => injuryNames.apply(work, wanted.injuryNames)],
    ['referees', () => referees.remove(work.rom), () => referees.apply(work, wanted.referees)],
    ['hotColdRange', () => hotColdRange.remove(work.rom), () => hotColdRange.apply(work, wanted.hotColdRange)],
    ['noIcing', () => noIcing.remove(work.rom), () => noIcing.apply(work, wanted.noIcing)],
    ['hybridIcing', () => hybridIcing.remove(work.rom), () => hybridIcing.apply(work, wanted.hybridIcing, wanted.paintedDots)],
    ['delayedCalls', () => delayedCalls.remove(work.rom), () => delayedCalls.apply(work, wanted.delayedCalls)],
    ['evenUpCalls', () => evenUpCalls.remove(work.rom), () => evenUpCalls.apply(work, wanted.evenUpCalls)],
    ['threeOnThree', () => threeOnThree.remove(work.rom), () => threeOnThree.apply(work, wanted.threeOnThree, wanted.skatersFix, wanted.fightsFour && wanted.fighting !== 'none')],
    ['skatersFix', () => skatersFix.remove(work.rom), () => skatersFix.apply(work, wanted.skatersFix)],
    ['benchHopFix', () => benchHopFix.remove(work.rom), () => benchHopFix.apply(work, wanted.benchHopFix)],
    ['starsCrashFix', () => starsCrashFix.remove(work.rom), () => starsCrashFix.apply(work, wanted.starsCrashFix)],
    ['faceoffFreezeFix', () => faceoffFreezeFix.remove(work.rom), () => faceoffFreezeFix.apply(work, wanted.faceoffFreezeFix)],
    ['matchupColourFix', () => matchupColourFix.remove(work.rom), () => matchupColourFix.apply(work, wanted.matchupColourFix)],
    ['faceoffFadeFix', () => faceoffFadeFix.remove(work.rom), () => faceoffFadeFix.apply(work, wanted.faceoffFadeFix)],
    ['noSaveMemory', () => noSaveMemory.remove(work.rom), () => noSaveMemory.apply(work, wanted.noSaveMemory)],
    ['injuryBoxFix', () => injuryBoxFix.remove(work.rom), () => injuryBoxFix.apply(work, wanted.injuryBoxFix)],
    ['teamRecords', () => teamRecords.remove(work.rom), () => teamRecords.apply(work, wanted.teamRecords)],
    ['bCheckPenaltiesOff', () => bCheckPenaltiesOff.remove(work.rom), () => bCheckPenaltiesOff.apply(work, wanted.bCheckPenaltiesOff)],
    ['goalieDelay', () => goalieDelay.remove(work.rom), () => goalieDelay.apply(work, wanted.goalieDelay)],
    ['fewerSkaterLines', () => fewerSkaterLines.remove(work.rom), () => fewerSkaterLines.apply(work, wanted.fewerSkaterLines)],
    ['introWait', () => introWait.remove(work.rom), () => introWait.apply(work, wanted.introWait)],
    ['fourthPeriodOvertime', () => fourthPeriodOvertime.remove(work.rom), () => fourthPeriodOvertime.apply(work, wanted.fourthPeriodOvertime)],
    ['seasonTies', () => seasonTies.remove(work.rom), () => seasonTies.apply(work, wanted.seasonTies)],
    ['anyPosition', () => anyPosition.remove(work.rom), () => anyPosition.apply(work, wanted.anyPosition)],
    // NLC in Edit Lines changes the other two's code: it comes out before them and goes in after them.
    ['nlcEdit', () => nlcEdit.remove(work.rom), () => {}],
    ['nlcDefault', () => nlcDefault.remove(work.rom), () => nlcDefault.apply(work, wanted.nlcDefault)],
    ['nlcRoster', () => nlcRoster.remove(work.rom), () => nlcRoster.apply(work, { on: wanted.nlcRoster, title: wanted.nlcRosterTitle })],
    ['nlcEdit', () => {}, () => nlcEdit.apply(work, wanted.nlcDefault && wanted.nlcEdit)],
    ['offPlaysSc1', () => offPlaysSc1.remove(work.rom), () => offPlaysSc1.apply(work, wanted.offPlaysSc1)],
    ['restedLines', () => restedLines.remove(work.rom), () => restedLines.apply(work, wanted.restedLines)],
    ['holdALines', () => holdALines.remove(work.rom), () => holdALines.apply(work, wanted.holdALines)],
    ['shootoutSc1', () => shootoutSc1.remove(work.rom), () => shootoutSc1.apply(work, wanted.shootoutSc1)],
    ['playoffsRound2', () => playoffsRound2.remove(work.rom), () => playoffsRound2.apply(work, wanted.playoffsRound2)],
    ['lineBoxSeconds', () => lineBoxSeconds.remove(work.rom), () => lineBoxSeconds.apply(work, wanted.lineBoxSeconds)],
    // After nlcDefault, whose copy of the names it writes too.
    ['lineNames', () => lineNames.remove(work.rom), () => lineNames.apply(work, wanted.lineNames)],
    ['cardLineTitle', () => cardLineTitle.remove(work.rom), () => cardLineTitle.apply(work, wanted.cardLineTitle)],
    ['cardStats', () => cardStats.remove(work.rom), () => cardStats.apply(work, wanted.cardStats)],
    ['hitEnergy', () => hitHook.remove(work.rom), () => hitHook.apply(work, { energy: wanted.hitEnergy, counting: wanted.injuryBonus > 0 })],
    ['injuryBonus', () => injuryRisk.remove(work.rom), () => injuryRisk.apply(work, { bonus: wanted.injuryBonus, cap: wanted.injuryCap })],
    ['holdEnergy', () => holdEnergy.remove(work.rom), () => holdEnergy.apply(work, wanted.holdEnergy)],
    ['puckFriction', () => puckFriction.remove(work.rom), () => puckFriction.apply(work, wanted.puckFriction)],
    ['penaltySeconds', () => penaltySeconds.remove(work.rom), () => penaltySeconds.apply(work, wanted.penaltySeconds)],
    ['fightSeconds', () => fightSeconds.remove(work.rom), () => fightSeconds.apply(work, wanted.fightSeconds)],
    ['shootoutInjuries', () => shootoutInjuries.remove(work.rom), () => shootoutInjuries.apply(work, wanted.shootoutInjuries)],
    ['clutchTime', () => clutchTime.remove(work.rom), () => clutchTime.apply(work, wanted.clutchTime)],
    ['choppyIce', () => choppyIce.remove(work.rom), () => choppyIce.apply(work, wanted.choppyIce)],
    ['noFlips', () => noFlips.remove(work.rom), () => noFlips.apply(work, wanted.noFlips)],
    ['giveaways', () => giveaways.remove(work.rom), () => giveaways.apply(work, wanted.giveaways)],
    // After giveaways, whose Game Stats row comes first.
    ['blockedShots', () => blockedShots.remove(work.rom), () => blockedShots.apply(work, wanted.blockedShots)],
    // After giveaways and blocked shots: its Game Stats rows take theirs in.
    ['posts', () => posts.remove(work.rom), () => posts.apply(work, wanted.posts)],
    // After giveaways, blocked shots and bodychecks, whose counts it carries.
    // Before the QR code: its menu item goes on top of this one's lists, and this one's remove takes it out first.
    ['shotMap', () => shotMap.remove(work.rom), () => shotMap.apply(work, wanted.shotMap)],
    ['boxScoreQr', () => boxScoreQr.remove(work.rom), () => boxScoreQr.apply(work, wanted.boxScoreQr)],
    ['boxScoreQrAfter', () => boxScoreQrAfter.remove(work.rom), () => boxScoreQrAfter.apply(work, wanted.boxScoreQr && wanted.boxScoreQrAfter)],
    ['fightsPage', () => fightsPage.remove(work.rom), () => fightsPage.apply(work, wanted.fightsPage)],
    ['playoffTotals', () => playoffTotals.remove(work.rom), () => playoffTotals.apply(work, wanted.playoffTotals)],
    // With giveaways, blocked shots or fights on, their Player Stats pages take the time on ice page in too.
    [
      'timeOnIce',
      () => timeOnIce.remove(work.rom),
      () =>
        putPages(
          wanted.giveaways && !unknown.includes('giveaways'),
          wanted.blockedShots && !unknown.includes('blockedShots'),
          wanted.fightsPage && !unknown.includes('fightsPage'),
        ),
    ],
    ['nhlShootout', () => nhlShootout.remove(work.rom), () => nhlShootout.apply(work, wanted.nhlShootout)],
    ['puckColours', () => puckColours.remove(work.rom), () => puckColours.apply(work, wanted.puckColours)],
    ['netColours', () => netColours.remove(work.rom), () => netColours.apply(work, wanted.netColours)],
    ['greenFan', () => greenFan.remove(work.rom), () => greenFan.apply(work, wanted.greenFan)],
    ['noFans', () => noFans.remove(work.rom), () => noFans.apply(work, wanted.noFans)],
    ['noTitleLettering', () => noTitleLettering.remove(work.rom), () => noTitleLettering.apply(work, wanted.noTitleLettering)],
    ['noTitleShield', () => noTitleShield.remove(work.rom), () => noTitleShield.apply(work, wanted.noTitleShield)],
    ['noTitleNhlpa', () => noTitleNhlpa.remove(work.rom), () => noTitleNhlpa.apply(work, wanted.noTitleNhlpa)],
    ['creditColour', () => creditColour.remove(work.rom), () => creditColour.apply(work, wanted.creditColour)],
    ['creditEdge', () => creditEdge.remove(work.rom), () => creditEdge.apply(work, wanted.creditEdge)],
    ['intermissionReport', () => intermissionReport.remove(work.rom), () => intermissionReport.apply(work, wanted.intermissionReport)],
    // Taken out only where the ROM has it all: a ROM with part of it keeps that part whatever else changes.
    // Left alone where it stays on and the ROM has none of NOSE4Web's tape (hasNoseTape): a league's own copy of
    // Clockwise's edit gets the tape only when the edit is turned on.
    [
      'clockwiseSprites',
      () => {
        if (!choices.clockwiseSprites || spritesKept) return
        const kept = clockwiseKept(work.rom)
        takeOutClockwise(work.rom, kept?.had)
        if (kept) erase(work.rom, kept.at, kept.length)
      },
      () => {
        if (spritesKept) return
        const kept = wanted.clockwiseSprites ? putClockwise(work.rom) : null
        if (kept) place(work, kept)
      },
    ],
    ['barrPick', () => barrPick.remove(work.rom), () => barrPick.apply(work, wanted.barrPick)],
    ['barrCoin', () => barrCoin.remove(work.rom), () => barrCoin.apply(work, wanted.barrCoin)],
    ['organResume', () => organResume.remove(work.rom), () => organResume.apply(work, wanted.organResume)],
    ['goalReplay', () => goalReplay.remove(work.rom), () => goalReplay.apply(work, wanted.goalReplay)],
    // Last, as it makes the ROM 3 MB; what the others add goes below 2 MB.
    ['fighting', removeFight, putFight],
    // After fighting, whose fight frames NOSE4Web's tape in Clockwise's style goes into (clockwise.ts). Taken out after
    // fighting is: where the patch goes, so does the tape (withoutFight), and where it stays, it is taken out here.
    // Left alone, as above, where fighting stays in too.
    [
      'clockwiseSprites',
      () => void (choices.clockwiseSprites && !(spritesKept && fightStays) && takeOutFightTape(work.rom)),
      () => void (wanted.clockwiseSprites && !(spritesKept && fightStays) && putFightTape(work.rom)),
    ],
    // After fighting, whose copy of HotList the game reads once it is in.
    ['goalieBladeFix', () => goalieBladeFix.remove(work.rom), () => goalieBladeFix.apply(work, wanted.goalieBladeFix)],
    // After fighting, whose code its winner hook goes into.
    ['fightMomentum', () => fightMomentum.remove(work.rom), () => fightMomentum.apply(work, wanted.fightMomentum)],
    // After fighting: only for a ROM that has it.
    ['fightsFour', () => fightsFour.remove(work.rom), () => fightsFour.apply(work, wanted.fightsFour)],
    // After fighting, whose code its two hooks go into.
    ['fightOnce', () => fightOnce.remove(work.rom), () => fightOnce.apply(work, wanted.fightOnce)],
    // After fighting, whose code it calls. With fights after a penalty, a part of its code.
    ['lateCheckFights', () => lateCheckFights.remove(work.rom), () => applyLate(work, wanted)],
    // After fighting, whose code it changes.
    ['instigator', () => instigator.remove(work.rom), () => instigator.apply(work, wanted.instigator)],
    ['fightInjuries', () => fightInjuries.remove(work.rom), () => fightInjuries.apply(work, wanted.fightInjuries)],
    ['fightBannerFix', () => fightBannerFix.remove(work.rom), () => fightBannerFix.apply(work, wanted.fightBannerFix)],
    // With the 10-minute misconduct and instigator misconducts, whose code is the limit's.
    ['fightLimit', () => fightLimit.remove(work.rom), () => applyLimit(work, wanted)],
    ['instigatorPims', () => instigatorPims.remove(work.rom), () => instigatorPims.apply(work, wanted.instigatorPims)],
    ['injuredFightFix', () => injuredFightFix.remove(work.rom), () => injuredFightFix.apply(work, wanted.injuredFightFix)],
    // After fighting, whose code they change.
    ['fightNoKnockback', () => fightNoKnockback.remove(work.rom), () => fightNoKnockback.apply(work, wanted.fightNoKnockback)],
    ['fightCharge', () => fightCharge.remove(work.rom), () => fightCharge.apply(work, wanted.fightCharge)],
    ['fightGrabPunch', () => fightGrabPunch.remove(work.rom), () => fightGrabPunch.apply(work, wanted.fightGrabPunch)],
    // After fighting, whose menu's limits it changes and whose changes take in one of its branches (the room it
    // claims in a 3 MB ROM is below 2 MB).
    ['practiceMode', () => practiceMode.remove(work.rom), () => practiceMode.apply(work, wanted.practiceMode)],
    // Last: 38 KB, so that the others' room comes first, and lies where it did without it.
    ['romBot', () => romBot.remove(work.rom), () => (romBot.apply(work, wanted.romBot), applyRomBotLine(work, wanted))],
  ]
  // An earlier version of a hack that is being kept is not touched either.
  if (wanted.bodychecks === 'earlier' && choices.bodychecks !== 'earlier') throw new HackError('This ROM does not have the earlier bodycheck statistics to keep.')
  const kept: HackPart[] = wanted.bodychecks === 'earlier' ? ['bodychecks'] : []
  const known = steps.filter(([part]) => !unknown.includes(part) && !kept.includes(part))
  for (const [, remove] of known) remove()
  for (const [, , apply] of known) apply()
  if (bloodKnown && wanted.headBleeding && !bloodInNow(work.rom)) work.rom = bloodAdded(work.rom.slice())
  if (wanted.speedUp && !unknown.includes('speedUp')) {
    const claimed = claimSpace(work.rom, SPEED_UP_SIZE, true)
    if (!claimed) throw new HackError(`The speed-up needs 5 KB of room, and this ROM does not have that much left. Turn it off to apply the rest.${fullRomReason(work.rom)}`)
    work.rom = claimed.rom
    if (!putSpeedUp(work.rom, claimed.at)) {
      throw new HackError("None of the speed-up's parts fits this ROM: each needs the original game's code, and this ROM's is changed there. Turn it off to apply the rest.")
    }
  }
  // A fresh array, so nothing remembered about the one changed in place goes with it.
  return work.rom.slice()
}

// ------------------------------------------------------------ in the editor

// smozROM marks the product code to say how a ROM is set up: see games.ts.
const PRODUCT_CODE_AT = 0x180

// Whether hacks can be looked for in a ROM of this kind. They are made for
// the original game and the 30-, 32- and 34-team ROMs built on it.
export function hacksSupported(game: GameConfig): boolean {
  return SMOZROM_CODE.test(game.productCode) && game.headerName === undefined
}

export function hackState(project: RomProject): HackState | null {
  return hacksSupported(project.game) ? detectHacks(project.bytes) : null
}

export function sameHacks(a: HackChoices, b: HackChoices): boolean {
  return (Object.keys(NO_HACKS) as (keyof HackChoices)[]).every((key) => a[key] === b[key])
}

// The fixes a league can take without choosing anything (the commissioner's
// choice). The faceoff spot fix (a choice between eras), the sniping fix and
// the other options are left as they are, and so are both weight bug fixes
// (checkFix was on this list until the commissioner took it off, 2026-12-28).
// The three stars follow the ROM's line changes (withRecommendedFixes).
export const RECOMMENDED_FIXES: Partial<HackChoices> = {
  secondAssist: true,
  oneTimerAssist: true,
  regainAssist: true,
  aggressionFix: true,
  ppPkFix: true,
  comebackFix: true,
  passFix: true,
  runawayFix: true,
  penaltyShotTableFix: true,
  penaltyShotFixes: true,
  stickShots: true,
  openNetFix: true,
  repeatCheckFix: true,
  awarenessFix: true,
  skatersFix: true,
  benchHopFix: true,
  bCheckPenaltiesOff: 'asPenaltiesOn',
  // Added by the commissioner 2026-12-16 (the bot ROM suite's fixed ROM); hybrid icing, also in that ROM, left out
  // on purpose.
  centreDefenceFix: true,
  goalieTurnFix: true,
  goalieBladeFix: true,
  shotScatterFix: true,
  starsCrashFix: true,
  faceoffFreezeFix: true,
  matchupColourFix: true,
  faceoffFadeFix: true,
  // Added by the commissioner 2026-12-25.
  speedUp: true,
  timeOnIce: true,
  giveaways: true,
  blockedShots: true,
  posts: true,
  fightsPage: true,
  bonuses: 'linesMatchPlayers',
  delayedCalls: true,
}

// `choices` with the recommended fixes, except where this ROM's code is not known.
// `lineChanges`: whether the ROM's main menu starts with line changes on (On or
// Auto) or off, for the three stars made for each; undefined leaves them.
export function withRecommendedFixes(choices: HackChoices, unknown: HackPart[], lineChanges?: boolean): HackChoices {
  const next = { ...choices }
  for (const [key, value] of Object.entries(RECOMMENDED_FIXES) as [keyof HackChoices, never][]) {
    if (!unknown.includes(HACK_PARTS[key])) next[key] = value
  }
  // The Fights page only goes with fighting in the ROM.
  if (next.fighting === 'none') next.fightsPage = choices.fightsPage
  // An improved version already chosen is kept: leagues often set line changes at Game Setup, not by the menu's start.
  if (lineChanges !== undefined && choices.threeStars === 'original' && !unknown.includes(HACK_PARTS.threeStars)) next.threeStars = lineChanges ? 'linesOn' : 'linesOff'
  return next
}

// Whether a ROM's main menu starts with line changes on (On or Auto) or off;
// undefined where the menu has no such line.
export function menuLineChanges(menu: { caption: string; options: string[] | null; value: number }[]): boolean | undefined {
  const item = menu.find((m) => /line ?chang/i.test(m.caption))
  const choice = item?.options?.[item.value]
  return choice === undefined ? undefined : !/off/i.test(choice)
}

// The order the Hacks page has them in (core/hackgroups.ts).
const PAGE_ORDER: (keyof HackChoices)[] = GENESIS_HACK_GROUPS.flatMap((group) => group.hacks)

// What this ROM has, as a Discord post for a league's owners: each hack that
// differs from the original game, and what the editor cannot read.
// `extra`: more lines for the post, such as its pictures (hacksheet.ts).
export function hacksForDiscord(state: HackState, name: string, extra: string[] = []): string {
  const lines: string[] = []
  const unread: string[] = []
  for (const key of PAGE_ORDER) {
    if (state.unknown.includes(HACK_PARTS[key])) {
      if (!unread.includes(HACK_TITLES[key])) unread.push(HACK_TITLES[key])
      continue
    }
    const value = state.choices[key]
    if (value === NO_HACKS[key]) continue
    if ((value === true && key !== 'wideRatings') || value === 'on' || (key === 'checkFix' && value === 'all120')) lines.push(`- **${HACK_TITLES[key]}**`)
    // The original speed burst depends on how tired the player is, so there is no one number to give for it.
    else if (typeof value === 'number' && key !== 'speedBurst' && key !== 'penaltySeconds') lines.push(`- **${HACK_TITLES[key]}**: ${hackValueText(key, state.choices)} (the original game has ${hackValueText(key, NO_HACKS)})`)
    else lines.push(`- **${HACK_TITLES[key]}**: ${hackValueText(key, state.choices)}`)
  }
  return discordPost(name, [...lines, ...extra], unread)
}

// This ROM's choices set to another ROM's hacks, for a league that wants
// the same in every ROM. A part either ROM's code is not recognised in keeps
// this ROM's choice, as does an earlier version of a hack (the simpler weight
// fix, the earlier bodycheck statistics, the all-240 checking fix) that this
// ROM does not have, since those can be kept but not made afresh. Each part
// left so, where the other ROM has something different, is named.
export function hacksCopiedFrom(current: HackState, other: HackState): { choices: HackChoices; notCopied: string[] } {
  const choices = { ...current.choices }
  const notCopied: string[] = []
  const earlier = (key: keyof HackChoices, value: unknown) =>
    (key === 'weightFix' && value === 'simple') || (key === 'bodychecks' && value === 'earlier') || (key === 'checkFix' && value === 'all240')
  for (const key of Object.keys(NO_HACKS) as (keyof HackChoices)[]) {
    const value = other.choices[key]
    if (value === current.choices[key]) continue
    const part = HACK_PARTS[key]
    if (other.unknown.includes(part) || current.unknown.includes(part)) {
      notCopied.push(`${HACK_TITLES[key]}: one of the two ROMs has its own changes here, which the editor does not recognise.`)
    } else if (earlier(key, value)) {
      notCopied.push(`${HACK_TITLES[key]}: the other ROM has ${hackValueText(key, other.choices)}, which can be kept but not put into another ROM.`)
    } else {
      ;(choices as Record<string, unknown>)[key] = value
    }
  }
  return { choices, notCopied }
}

// A rating on one scale as the nearest on the other. Six is to fifteen as the
// game counts them: a rating is worth five times itself on the ice on the
// old scale and twice itself on the new.
export const widenRating = (value: number) => Math.min(15, Math.round(value * 2.5))
export const narrowRating = (value: number) => Math.min(6, Math.round(value / 2.5))

// The project with its ROM hacked as wanted. Where the rating scale or the
// base weight changes, every player's ratings or weight are restated in the
// new terms, so that each stays as near as can be to what they were.
export function applyHacks(project: RomProject, wanted: HackChoices, smozRom = false): RomProject {
  if (!hacksSupported(project.game)) throw new HackError('Hacks cannot be applied to this kind of ROM.')
  const before = detectHacks(project.bytes)
  const rom = hackRom(project.bytes, wanted, smozRom)
  const after = detectHacks(rom).choices

  // The marks say what the ROM now is, which for a part left alone is what it was.
  const code = readAscii(rom, PRODUCT_CODE_AT, 14)
  // The original base weight is marked 0, or 4 in a 34-team ROM.
  const letter = after.baseWeight === ORIGINAL_BASE_WEIGHT ? (project.game.teamCount === NHL94_34_TEAMS.teamCount ? '4' : '0') : String.fromCharCode(64 + (after.baseWeight - 100) / 2)
  const baseKnown = !before.unknown.includes('baseWeight')
  const ratingsKnown = !before.unknown.includes('ratings')
  writeAscii(rom, PRODUCT_CODE_AT + 10, (ratingsKnown ? (after.wideRatings ? '-F' : ' -') : code.slice(10, 12)) + code[12] + (baseKnown ? letter : code[13]))
  const game = findGame(readAscii(rom, PRODUCT_CODE_AT, 14).trimEnd(), rom)
  if (!game) throw new HackError('The hacked ROM would not be one the editor can open.')

  const rescale = !ratingsKnown || before.choices.wideRatings === after.wideRatings ? null : after.wideRatings ? widenRating : narrowRating
  const reweigh = baseKnown && before.choices.baseWeight !== after.baseWeight
  if (!rescale && !reweigh) return { ...project, bytes: rom, game }

  const restate = (player: Player, isGoalie: boolean): Player => {
    const kinds = isGoalie ? NHL94.goalieAttributeKinds : NHL94.playerAttributeKinds
    const attributes = player.attributes.map((value, i) =>
      kinds[i] === 'rating' && rescale ? rescale(value) : kinds[i] === 'weight' && reweigh ? convertWeight(value, before.choices.baseWeight, after.baseWeight) : value,
    )
    return { ...player, attributes }
  }
  const restateTeam = (team: Team): Team => ({ ...team, players: team.players.map((player, i) => restate(player, i < goalieCount(team))) })
  const restateAgent = (agent: FreeAgent): FreeAgent => ({ ...agent, player: restate(agent.player, agent.role === 'G') })
  return {
    ...project,
    bytes: rom,
    game,
    teams: project.teams.map(restateTeam),
    freeAgents: project.freeAgents.map(restateAgent),
    baseline: project.baseline && { ...project.baseline, teams: project.baseline.teams.map(restateTeam), freeAgents: project.baseline.freeAgents.map(restateAgent) },
  }
}

// The project a ROM was opened as, brought to the hacks `project` now has,
// so that the two can be compared and one reset to the other.
export function withHacksOf(opened: RomProject, project: RomProject): RomProject {
  const [was, now] = [hackState(opened), hackState(project)]
  if (!was || !now) return opened
  if (sameHacks(was.choices, now.choices) && opened.game.productCode === project.game.productCode) return opened
  return applyHacks(opened, now.choices)
}

// ------------------------------------------------------------------ wording

export const HACK_TITLES: Record<keyof HackChoices, string> = {
  weightFix: "smozoma's weight bug fix (legacy)",
  bodychecks: 'Bodycheck statistics',
  secondAssist: 'Second-assist bug fix',
  oneTimerAssist: 'One-timer assist fix',
  regainAssist: 'Regained-puck assist fix',
  plusMinus: 'Plus-minus statistic',
  wideRatings: 'Rating scale',
  bonuses: 'Hot and cold bonuses',
  threeStars: 'Three stars',
  baseWeight: 'Base weight',
  checkFix: 'Weight bug and C-then-B fix',
  aggressionFix: 'Aggression bug fix',
  ppPkFix: 'Power play and penalty kill fix',
  comebackFix: 'Comeback bonus fix',
  passFix: 'Rocket pass fix',
  openNetFix: 'One-timer open net fix',
  repeatCheckFix: 'Repeated checks fix',
  fighting: 'Fighting',
  seasonTies: 'Tied regular-season games',
  faceoffFix: 'Faceoffs on the dots',
  paintedDots: 'Faceoffs on the painted dots',
  longNames: 'Long names fit',
  runawayFix: 'Runaway speed fix',
  penaltyShotTableFix: 'Penalty shot table fix',
  penaltyShotFixes: 'Penalty shot fixes',
  goaliePullFix: 'Computer goalie pull fix',
  blindRingFix: 'Five-hole blind spot fix',
  snipingFix: 'Pulled-goalie sniping fix',
  awarenessFix: "Computer forwards' awareness fix",
  centreDefenceFix: "Computer centres' defence fix",
  goalieTurnFix: 'Goalie turning fix',
  goalieBladeFix: "Bottom goalie's stick fix",
  shotScatterFix: 'Bottom net shot aim fix',
  shotsOnAim: 'Shots go where they are aimed',
  noBobbles: 'Skaters never bobble the puck',
  goalieLetThrough: 'Goalies let some shots through',
  goalieLetThroughRatings: "Shots let through by the goalie's ratings and stance",
  crowdFix: 'Crowd bonus fix',
  skatersFix: 'Short-handed lineup fix',
  benchHopFix: 'Line change freeze fix',
  starsCrashFix: 'Stars of the Game crash fix',
  faceoffFreezeFix: 'Faceoff freeze fix',
  matchupColourFix: 'Matchup pictures colour fix',
  faceoffFadeFix: 'Faceoff fade-in fix',
  noSaveMemory: 'Carts without save memory',
  injuryBoxFix: 'Injury box fix',
  teamRecords: 'User Records for every team',
  stickShots: 'Count stick deflections as shots',
  goalieHold: 'Goalie hold time',
  diveHold: 'Goalie hold after a dive catch',
  goalieWidth: 'Goalie range to each side',
  goalieOut: 'Goalie range up the ice',
  goalieLine: 'Goalie whistle line',
  stamina: 'Unlimited stamina',
  energyDrain: 'Energy lost on the ice',
  energyRecovery: 'Energy gained on the bench',
  noSkatingDrain: 'Skating costs no energy',
  burstEnergy: 'Energy a C-button burst costs',
  speedBurst: 'Speed burst',
  turnRate: 'Stopping and turning',
  realTime: 'Real-time clock',
  injuries: 'Injuries',
  injuryNames: 'Random names for injury penalties',
  referees: 'Referee strictness',
  fightMomentum: 'Fight momentum',
  fightsFour: 'Fights 4 on 4',
  fightOnce: 'One fight a game',
  lateCheckFights: 'Late checks start fights',
  latePenalty: 'Late checks can fight a penalized player',
  instigator: 'Instigator penalties',
  fightInjuries: 'Fight injuries',
  fightBannerFix: 'Fight banner fix',
  fightLimit: 'Fight limit',
  fightMisconduct: '10-minute misconduct for fights',
  instigatorPims: 'Instigator minutes to the fighter',
  instigatorMisconduct: 'Instigator misconducts',
  injuredFightFix: 'No stoppage fights with injured players',
  fightNoKnockback: 'No knock-back',
  fightCharge: 'Charged punch',
  fightGrabPunch: 'Punch out of a grab',
  hotColdRange: 'Hot and cold range',
  noIcing: 'No icing',
  hybridIcing: 'Hybrid icing',
  delayedCalls: 'Calls during a delayed penalty',
  evenUpCalls: 'Even-up calls',
  threeOnThree: '3 on 3 or 4 on 4 overtime',
  bCheckPenaltiesOff: 'B-checks with penalties off',
  goalieDelay: 'Goalie control delay',
  fewerSkaterLines: 'Edit Lines for fewer skaters',
  introWait: 'Intro screen wait',
  fourthPeriodOvertime: 'Extra period length with its own overtime',
  anyPosition: 'Any skater at any position in Edit Lines',
  nlcDefault: 'The NLC line when no line is chosen',
  nlcEdit: 'NLC in Edit Lines',
  nlcRoster: 'NLC in Team Roster',
  nlcRosterTitle: "NLC's title in Team Roster",
  offPlaysSc1: 'Line changes Off plays Sc1',
  restedLines: "Computer's most rested line",
  holdALines: 'Hold A to change lines and keep the puck',
  shootoutSc1: 'Shootout shooters from Sc1',
  playoffsRound2: 'Playoffs start in round 2',
  lineBoxSeconds: 'Line change box time',
  lineNames: 'Line names',
  cardLineTitle: 'Line title on the player cards',
  cardStats: 'Penalty minutes and checks on the player cards',
  hitEnergy: 'Energy lost when knocked down',
  injuryBonus: 'Injury risk added by each knockdown',
  injuryCap: 'Most injury risk knockdowns can add',
  holdEnergy: 'Energy lost when held or hooked',
  puckFriction: 'Puck friction',
  penaltySeconds: 'Penalty time',
  fightSeconds: 'Fighting penalty time',
  shootoutInjuries: 'The injured sit out the shootout',
  clutchTime: 'Clutch time',
  choppyIce: 'Choppy ice',
  noFlips: 'No flip passes',
  giveaways: 'Giveaways and takeaways',
  blockedShots: 'Blocked shots',
  posts: 'Posts',
  shotMap: 'Shot map',
  boxScoreQr: 'Box-score QR code',
  boxScoreQrAfter: 'QR code after the game',
  nhlShootout: 'Three-round shootout',
  timeOnIce: 'Time on ice in Player Stats',
  fightsPage: 'Fights in Player Stats',
  playoffTotals: 'Extra stats in Playoff Stats',
  puckColours: 'Puck colours',
  netColours: 'Net colours',
  greenFan: 'The fan in green',
  noFans: 'No fans in the stands',
  noTitleLettering: 'No “NHL Hockey 94” on the title screen',
  noTitleShield: 'No NHL shield on the title screen',
  noTitleNhlpa: 'No NHLPA logo on the title screen',
  creditColour: 'Colour of the title screen credits',
  creditEdge: 'Edge of the title screen credits',
  intermissionReport: 'Intermission report',
  clockwiseSprites: "Clockwise's sprite edit",
  barrPick: "Ron Barr's pick every game",
  barrCoin: "Ron Barr's pick by a coin flip",
  headBleeding: 'Head bleeding',
  organResume: 'Organ music after a pause',
  goalReplay: 'Replay after a goal',
  practiceMode: 'Practice mode',
  romBot: 'ROM bot: a stronger computer opponent',
  romBotLine: "ROM bot's level on Game Setup",
  speedUp: 'Speed-up: fewer slowdowns',
}

// Which part's code each choice is kept in.
export const HACK_PARTS: Record<keyof HackChoices, HackPart> = {
  weightFix: 'weightFix',
  bodychecks: 'bodychecks',
  secondAssist: 'secondAssist',
  oneTimerAssist: 'oneTimerAssist',
  regainAssist: 'regainAssist',
  plusMinus: 'plusMinus',
  wideRatings: 'ratings',
  bonuses: 'ratings',
  threeStars: 'threeStars',
  baseWeight: 'baseWeight',
  checkFix: 'checkFix',
  aggressionFix: 'aggressionFix',
  ppPkFix: 'ppPkFix',
  comebackFix: 'comebackFix',
  passFix: 'passFix',
  openNetFix: 'openNetFix',
  repeatCheckFix: 'repeatCheckFix',
  fighting: 'fighting',
  seasonTies: 'seasonTies',
  faceoffFix: 'faceoffFix',
  paintedDots: 'paintedDots',
  longNames: 'longNames',
  runawayFix: 'runawayFix',
  penaltyShotTableFix: 'penaltyShotTableFix',
  penaltyShotFixes: 'penaltyShotFixes',
  goaliePullFix: 'goaliePullFix',
  blindRingFix: 'blindRingFix',
  snipingFix: 'snipingFix',
  awarenessFix: 'awarenessFix',
  centreDefenceFix: 'centreDefenceFix',
  goalieTurnFix: 'goalieTurnFix',
  goalieBladeFix: 'goalieBladeFix',
  shotScatterFix: 'shotScatterFix',
  shotsOnAim: 'shotsOnAim',
  noBobbles: 'noBobbles',
  goalieLetThrough: 'goalieLetThrough',
  goalieLetThroughRatings: 'goalieLetThroughRatings',
  crowdFix: 'crowdFix',
  skatersFix: 'skatersFix',
  benchHopFix: 'benchHopFix',
  starsCrashFix: 'starsCrashFix',
  faceoffFreezeFix: 'faceoffFreezeFix',
  matchupColourFix: 'matchupColourFix',
  faceoffFadeFix: 'faceoffFadeFix',
  noSaveMemory: 'noSaveMemory',
  injuryBoxFix: 'injuryBoxFix',
  teamRecords: 'teamRecords',
  stickShots: 'stickShots',
  goalieHold: 'goalieHold',
  diveHold: 'diveHold',
  goalieWidth: 'goalieBox',
  goalieOut: 'goalieBox',
  goalieLine: 'goalieLine',
  stamina: 'stamina',
  energyDrain: 'energyDrain',
  energyRecovery: 'energyRecovery',
  noSkatingDrain: 'noSkatingDrain',
  burstEnergy: 'burstEnergy',
  speedBurst: 'speedBurst',
  turnRate: 'turnRate',
  realTime: 'clock',
  injuries: 'injuries',
  injuryNames: 'injuryNames',
  referees: 'referees',
  fightMomentum: 'fightMomentum',
  fightsFour: 'fightsFour',
  fightOnce: 'fightOnce',
  lateCheckFights: 'lateCheckFights',
  latePenalty: 'latePenalty',
  instigator: 'instigator',
  fightInjuries: 'fightInjuries',
  fightBannerFix: 'fightBannerFix',
  fightLimit: 'fightLimit',
  fightMisconduct: 'fightMisconduct',
  instigatorPims: 'instigatorPims',
  instigatorMisconduct: 'instigatorMisconduct',
  injuredFightFix: 'injuredFightFix',
  fightNoKnockback: 'fightNoKnockback',
  fightCharge: 'fightCharge',
  fightGrabPunch: 'fightGrabPunch',
  hotColdRange: 'hotColdRange',
  noIcing: 'noIcing',
  hybridIcing: 'hybridIcing',
  delayedCalls: 'delayedCalls',
  evenUpCalls: 'evenUpCalls',
  threeOnThree: 'threeOnThree',
  bCheckPenaltiesOff: 'bCheckPenaltiesOff',
  goalieDelay: 'goalieDelay',
  fewerSkaterLines: 'fewerSkaterLines',
  introWait: 'introWait',
  fourthPeriodOvertime: 'fourthPeriodOvertime',
  anyPosition: 'anyPosition',
  nlcDefault: 'nlcDefault',
  nlcEdit: 'nlcEdit',
  nlcRoster: 'nlcRoster',
  nlcRosterTitle: 'nlcRosterTitle',
  offPlaysSc1: 'offPlaysSc1',
  restedLines: 'restedLines',
  holdALines: 'holdALines',
  shootoutSc1: 'shootoutSc1',
  playoffsRound2: 'playoffsRound2',
  lineBoxSeconds: 'lineBoxSeconds',
  lineNames: 'lineNames',
  cardLineTitle: 'cardLineTitle',
  cardStats: 'cardStats',
  hitEnergy: 'hitEnergy',
  injuryBonus: 'injuryBonus',
  injuryCap: 'injuryCap',
  holdEnergy: 'holdEnergy',
  puckFriction: 'puckFriction',
  penaltySeconds: 'penaltySeconds',
  fightSeconds: 'fightSeconds',
  shootoutInjuries: 'shootoutInjuries',
  clutchTime: 'clutchTime',
  choppyIce: 'choppyIce',
  noFlips: 'noFlips',
  giveaways: 'giveaways',
  blockedShots: 'blockedShots',
  posts: 'posts',
  shotMap: 'shotMap',
  boxScoreQr: 'boxScoreQr',
  boxScoreQrAfter: 'boxScoreQrAfter',
  nhlShootout: 'nhlShootout',
  timeOnIce: 'timeOnIce',
  fightsPage: 'fightsPage',
  playoffTotals: 'playoffTotals',
  puckColours: 'puckColours',
  netColours: 'netColours',
  greenFan: 'greenFan',
  noFans: 'noFans',
  noTitleLettering: 'noTitleLettering',
  noTitleShield: 'noTitleShield',
  noTitleNhlpa: 'noTitleNhlpa',
  creditColour: 'creditColour',
  creditEdge: 'creditEdge',
  intermissionReport: 'intermissionReport',
  clockwiseSprites: 'clockwiseSprites',
  barrPick: 'barrPick',
  barrCoin: 'barrCoin',
  headBleeding: 'headBleeding',
  organResume: 'organResume',
  goalReplay: 'goalReplay',
  practiceMode: 'practiceMode',
  romBot: 'romBot',
  romBotLine: 'romBot',
  speedUp: 'speedUp',
}

export const BONUS_TEXTS: Record<Bonuses, string> = {
  original: 'as the original game has them',
  disabled: 'no bonuses',
  hidden: 'bonuses not shown in Edit Lines',
  playersMatchLines: 'players match Edit Lines',
  linesMatchPlayers: 'Edit Lines matches players',
}
export const BCHECK_TEXTS: Record<BCheckPenaltiesOff, string> = {
  original: 'As in the original game',
  asPenaltiesOn: 'As with penalties on',
  forum: "The forum's version",
}
export const REFEREE_TEXTS: Record<Referees, string> = {
  veryLenient: 'Very lenient: about half the calls',
  lenient: 'Lenient: about three quarters of the calls',
  original: 'As in the original game',
  strict: 'Strict: about half as many calls again',
  veryStrict: 'Very strict: about twice the calls',
}
export const INSTIGATOR_TEXTS: Record<Instigator, string> = {
  every: 'Sometimes, in any fight',
  late: 'Sometimes, only after the whistle',
  lateAlways: 'Always after the whistle, never during play',
  lateAlwaysPlay: 'Always after the whistle, sometimes during play',
  never: 'Never',
}
export const FIGHT_INJURY_TEXTS: Record<FightInjuries, string> = {
  patch: 'As in the fighting patch',
  half: 'Half as often',
  quarter: 'A quarter as often',
  never: 'Never',
}
export const INJURY_TEXTS: Record<Injuries, string> = {
  original: 'As in the original game',
  never: 'Never: a hit is only a fall',
  penaltyOnly: 'The penalty, but no injury',
  period: 'Every injury for the period',
  game: 'Every injury for the game',
  longFall: 'A long fall instead: down about 5 seconds',
}
export const SEASON_TIES_TEXTS: Record<SeasonTies, string> = {
  tie: 'End in a tie (as the original game)',
  overtime: 'Overtime until a goal',
  shootout: 'A shootout after one overtime',
  shootoutNow: 'A shootout after period 3, no overtime',
}
export const PUCK_TEXTS: Record<PuckColours, string> = {
  rink: "The rink's, as the original game",
  crowd: "The crowd's",
  home: "The home team's",
  away: "The visitors'",
}
const lower = (text: string) => text[0].toLowerCase() + text.slice(1)
export const STAR_TEXTS: Record<ThreeStars, string> = {
  original: "the original game's",
  linesOff: 'improved, for line changes off',
  linesOn: 'improved, for line changes on',
}

// A goalie's hold time in seconds, to the hundredth.
export const holdSeconds = (frames: number) => Number((frames / 60).toFixed(2))

// A choice in words, as reports give it.
export function hackValueText<K extends keyof HackChoices>(key: K, choices: HackChoices): string {
  const value = choices[key]
  if (key === 'wideRatings') return value ? '0 to 15' : '0 to 6'
  if (key === 'bonuses') return BONUS_TEXTS[choices.bonuses]
  if (key === 'threeStars') return STAR_TEXTS[choices.threeStars]
  // The choices that are not just on and off, in the words their menus use.
  if (key === 'bCheckPenaltiesOff') return lower(BCHECK_TEXTS[choices.bCheckPenaltiesOff])
  if (key === 'injuries') return lower(INJURY_TEXTS[choices.injuries])
  if (key === 'referees') return lower(REFEREE_TEXTS[choices.referees])
  if (key === 'instigator') return lower(INSTIGATOR_TEXTS[choices.instigator])
  if (key === 'fightInjuries') return lower(FIGHT_INJURY_TEXTS[choices.fightInjuries])
  if (key === 'threeOnThree') return lower(THREE_ON_THREE_TEXTS[choices.threeOnThree])
  if (key === 'fighting') return lower(FIGHT_TEXTS[choices.fighting])
  if (key === 'romBot') return lower(ROM_BOT_TEXTS[choices.romBot])
  if (key === 'seasonTies') return lower(SEASON_TIES_TEXTS[choices.seasonTies])
  if (key === 'puckColours' || key === 'netColours') return lower(PUCK_TEXTS[choices[key as 'puckColours' | 'netColours']])
  if (key === 'lineNames') return choices.lineNames.split('|').join(', ')
  if (key === 'cardLineTitle' || key === 'nlcRosterTitle') return `"${choices[key as 'cardLineTitle' | 'nlcRosterTitle']}"`
  if (key === 'baseWeight') return `${choices.baseWeight} pounds`
  if (key === 'goalieHold') return choices.goalieHold === 0 ? 'no whistle' : `${holdSeconds(choices.goalieHold)} seconds`
  if (key === 'diveHold') return `${holdSeconds(choices.diveHold)} seconds`
  if (key === 'speedBurst' && choices.speedBurst === 0) return "the original game's"
  if (key === 'penaltySeconds') return penaltyTimeText(choices.penaltySeconds)
  if (key === 'fightSeconds') return fightTimeText(choices.fightSeconds)
  if (key === 'fightLimit') return choices.fightLimit === 0 ? 'off' : `out for the game after ${choices.fightLimit} fight${choices.fightLimit === 1 ? '' : 's'}`
  if (key === 'fightMisconduct') return choices.fightMisconduct === 0 ? 'off' : `from a player's ${['1st', '2nd', '3rd', '4th', '5th'][choices.fightMisconduct - 1]} fight of a game`
  if (key === 'lineBoxSeconds')
    return choices.lineBoxSeconds === 0 ? "the original game's (10 seconds home, 6 visitors)" : `${choices.lineBoxSeconds} second${choices.lineBoxSeconds === 1 ? '' : 's'}`
  if (key === 'creditColour') return `the title screen's colour ${choices.creditColour}`
  if (key === 'creditEdge') return choices.creditEdge === 0 ? 'none' : `the title screen's colour ${choices.creditEdge}`
  if (typeof value === 'number') return String(value)
  if (key === 'checkFix') return choices.checkFix === 'all120' ? 'everyone checks as the computer' : choices.checkFix === 'all240' ? 'everyone checks as a person' : 'off'
  if (value === 'simple') return 'the earlier, simpler fix'
  if (value === 'earlier') return 'an earlier version'
  return value === true || value === 'on' ? 'on' : 'off'
}

// What going from one set of choices to another changes, a line for each.
// Parts in `unknown` are left out, since they do not change.
export function hackChanges(before: HackChoices, after: HackChoices, unknown: HackPart[] = []): string[] {
  return (Object.keys(HACK_TITLES) as (keyof HackChoices)[])
    .filter((key) => before[key] !== after[key] && !unknown.includes(HACK_PARTS[key]))
    .map((key) => `${HACK_TITLES[key]}: ${hackValueText(key, before)} to ${hackValueText(key, after)}.`)
}

// How the hacks in one ROM differ from those in another.
export function hackDifferences(before: Uint8Array, after: Uint8Array): string[] {
  const [was, now] = [detectHacks(before), detectHacks(after)]
  return hackChanges(was.choices, now.choices, [...was.unknown, ...now.unknown])
}
