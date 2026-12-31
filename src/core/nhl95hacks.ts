import { convertWeight, isWeight, WEIGHT_BASES } from './attributes'
import { discordPost } from './discord'
import { PAIR95, pairingOff, setPairingOff } from './fightpairing'
import { findGame, NHL95_WEIGHT_AT, type GameConfig } from './games'
import { readU16, readU32, writeU16, writeU32 } from './bytes'
import {
  assemble,
  assistFixes,
  BCHECK_TEXTS,
  FOUR_GOAL_BRANCH,
  FOUR_GOAL_ORIGINAL,
  FOUR_GOAL_OWED_NOP,
  FOUR_GOAL_OWED_ORIGINAL,
  fourGoalOwedCode,
  FOUR_OWED_BRANCH,
  benchHopCode,
  evenUpCode,
  FOUR_OWED95,
  fourGoalCode,
  HACK_RANGES,
  holdSeconds,
  hooked,
  hookedFix,
  letThroughPart,
  NO_BOBBLES_CODE,
  NO_BOBBLES_ORIGINAL,
  noFlipPass,
  noFlipsPart,
  INJURY_TEXTS,
  isLineEntry,
  LINELIST_SIZE,
  lineNamesError,
  lineNamesOf,
  NHL_SHOOTOUT_CODE,
  NLC_NAME,
  numberPart,
  PASS_CODE,
  readSite,
  REFEREE_TEXTS,
  site,
  SKATERS_LOOP,
  SKATERS_RELEASE_CODE,
  switchPart,
  fourOnFour,
  withFloor,
  writeHook,
  writeSite,
  type Asm,
  type BCheckPenaltiesOff,
  type Hook,
  type Injuries,
  type Part,
  type Referees,
  type ThreeStars,
} from './hacks'
import { clockTime, fightTimeText, penaltyLengths, penaltyTimeText } from './penaltytime'
import type { HackSheet } from './hacksheet'
import { GOAL_REPLAY95_MARK, GOAL_REPLAY95_PLAY } from './goalreplay95'
import { LETTHROUGH95_CHANCE_AT, LETTHROUGH95_CODE } from './letthrough68k'
import { ROUND2_95 } from './menuteams'
import { FIGHT95_AT, FIGHT95_BLOCK, FIGHT95_CHOICES_AT, FIGHT95_HOOKS, FIGHT95_LABELS_AT } from './nhl95fightdata'
import { INTERMISSION_REPORT_CODE95 } from './nhl95intreportcode'
import type { RomProject } from './rom'
import { claimSpace95, fullRomReason } from './space'
import { BOX_CAPACITY, BOXQR68K_SHOW, genesisMenuList, genesisQrApply, genesisQrEarlier, genesisQrRemove, genesisQrTarget, MENU_LIST_END, NHL95_QR } from './boxqr'
import { genesisBoxSpec, type BoxExtras } from './boxscore'
import { NHL95_SHOTMAP, SHOTMAP_COUNT, SHOTMAP_MENU, SHOTMAP_SECOND, SHOTMAP_SHOT, SHOTMAP_START, SHOTMAP_TOUCH, shotMapBlob, shotMapSize } from './shotmap'
import { SHOTMAP95, SHOTMAP_MENU95 } from './shotmap95'
import { goalieCount, type Player, type Team } from './team'
import type { FreeAgent } from './trade'

// Hacks to NHL '95 for the Genesis. NHL 94's hacks are made for NHL 94's code;
// these are NHL '95's own, or NHL 94's where NHL '95 has the same code at
// other addresses (the NHL95Genesis disassembly).

// The on-or-off hacks, then NHL 94's settings: numbers, and choices of a few ways. NO_NHL95_HACKS has NHL '95's own
// values, read from its code.
export interface Nhl95HackChoices {
  fighting: boolean
  fightingOff: boolean
  fightingArcade: boolean
  secondAssist: boolean
  oneTimerAssist: boolean
  regainAssist: boolean
  aggressionFix: boolean
  comebackFix: boolean
  rocketFix: boolean
  openNetFix: boolean
  blindRingFix: boolean
  seasonOvertime: boolean
  seasonShootout: boolean
  seasonShootoutNow: boolean
  nhlShootout: boolean
  threeOnThree: boolean
  threeOnThreeAll: boolean
  fourOnFour: boolean
  fourOnFourAll: boolean
  runawayFix: boolean
  goaliePullFix: boolean
  snipingFix: boolean
  penaltyShotTableFix: boolean
  penaltyShotFixes: boolean
  organResume: boolean
  goalReplay: boolean
  passFix: boolean
  ppPkFix: boolean
  faceoffFix: boolean
  awarenessFix: boolean
  centreDefenceFix: boolean
  goalieTurnFix: boolean
  shotScatterFix: boolean
  stickReachFix: boolean
  bodyBlockFix: boolean
  lockedChangeFix: boolean
  skatersFix: boolean
  benchHopFix: boolean
  stickShots: boolean
  anyPosition: boolean
  // Statistics. NHL '95 has no earlier bodycheck counts to keep, so they are off or on.
  threeStars: ThreeStars
  bodychecks: 'off' | 'on'
  timeOnIce: boolean
  giveaways: boolean
  blockedShots: boolean
  // C on Player Stats after the game shows the box score as a QR code (boxqr.ts).
  boxScoreQr: boolean
  // The QR code by itself after the game too, before the pause menu (whose STATS tab has QR CODE then).
  boxScoreQrAfter: boolean
  // Every shot noted where it was taken; SHOT MAP on the pause menu's STATS tab draws them.
  shotMap: boolean
  // Facts of the game in the menu's box between periods (nhl95intreportcode.ts).
  intermissionReport: boolean
  // Rules.
  realTime: boolean
  penaltySeconds: number
  fightSeconds: number
  fightMomentum: boolean
  fightsFour: boolean
  fightOnce: boolean
  lateCheckFights: boolean
  // With fighting, which fights give an instigator minor: some, as in the patch, by the clock, each one, or none.
  instigator: Instigator95
  noIcing: boolean
  hybridIcing: boolean
  delayedCalls: boolean
  bCheckPenaltiesOff: BCheckPenaltiesOff
  injuries: Injuries
  referees: Referees
  evenUpCalls: boolean
  shootoutInjuries: boolean
  shootoutSc1: boolean
  playoffsRound2: boolean
  fourthPeriodOvertime: number
  // Energy and injury risk.
  stamina: boolean
  energyDrain: number
  energyRecovery: number
  noSkatingDrain: boolean
  burstEnergy: number
  hitEnergy: number
  holdEnergy: number
  injuryBonus: number
  injuryCap: number
  // Goalies.
  goalieHold: number
  diveHold: number
  goalieWidth: number
  goalieOut: number
  goalieLine: number
  goalieDelay: number
  goalieLetThrough: number
  goalieLetThroughRatings: boolean
  // Skating and the puck.
  shotsOnAim: boolean
  noBobbles: boolean
  speedBurst: number
  turnRate: number
  puckFriction: number
  choppyIce: boolean
  noFlips: boolean
  // Ratings.
  baseWeight: number
  hotColdRange: number
  clutchTime: boolean
  // Lines.
  nlcDefault: boolean
  offPlaysSc1: boolean
  lineBoxSeconds: number
  // The line names the game prints (Sc1 to PK2, then NLC), '|' between: lineNamesOf.
  lineNames: string
}
export type Instigator95 = 'patch' | 'late' | 'lateAlways' | 'lateAlwaysPlay' | 'always' | 'never'
export type Nhl95Hack = keyof Nhl95HackChoices
// In the order they are taken out and put in: the one-timer fix takes over a
// place the second-assist fix calls from, as in NHL 94; fighting, whose code
// has a place of its own, goes in before the others claim free space, and
// before the extra period length, which sets its count in fighting's copy of
// the Game Setup choices; giveaways and blocked shots before the time on ice,
// whose Player Stats page their pages take in; fight momentum after fighting,
// whose code its winner hook goes into; the line names after the NLC line,
// whose copy of them they are written to as well.
export const NHL95_HACKS: Nhl95Hack[] = [
  'fighting', 'fightingOff', 'fightingArcade', 'secondAssist', 'oneTimerAssist', 'regainAssist', 'aggressionFix', 'comebackFix', 'rocketFix', 'openNetFix', 'blindRingFix', 'seasonOvertime', 'seasonShootout', 'seasonShootoutNow', 'nhlShootout', 'threeOnThree', 'threeOnThreeAll', 'fourOnFour', 'fourOnFourAll', 'runawayFix', 'goaliePullFix', 'snipingFix', 'penaltyShotTableFix', 'penaltyShotFixes', 'organResume', 'goalReplay', 'passFix', 'ppPkFix', 'faceoffFix', 'awarenessFix', 'centreDefenceFix', 'stickShots',
  'goalieTurnFix', 'shotScatterFix', 'stickReachFix', 'bodyBlockFix', 'lockedChangeFix', 'skatersFix', 'benchHopFix', 'anyPosition',
  'threeStars', 'bodychecks', 'realTime', 'penaltySeconds', 'fightSeconds', 'fightsFour', 'fightMomentum', 'fightOnce', 'lateCheckFights', 'instigator', 'noIcing', 'hybridIcing', 'delayedCalls', 'bCheckPenaltiesOff', 'injuries', 'referees', 'evenUpCalls', 'shootoutInjuries', 'shootoutSc1', 'playoffsRound2', 'fourthPeriodOvertime',
  'stamina', 'energyDrain', 'energyRecovery', 'noSkatingDrain', 'burstEnergy', 'hitEnergy', 'injuryBonus', 'injuryCap', 'holdEnergy',
  'goalieHold', 'diveHold', 'goalieWidth', 'goalieOut', 'goalieLine', 'goalieDelay', 'goalieLetThrough', 'goalieLetThroughRatings', 'shotsOnAim', 'noBobbles', 'speedBurst', 'turnRate', 'puckFriction', 'choppyIce', 'noFlips', 'giveaways', 'blockedShots', 'boxScoreQr', 'boxScoreQrAfter', 'shotMap', 'timeOnIce',
  'baseWeight', 'hotColdRange', 'clutchTime', 'intermissionReport',
  'nlcDefault', 'offPlaysSc1', 'lineBoxSeconds', 'lineNames',
]
export const NO_NHL95_HACKS: Nhl95HackChoices = {
  fighting: false,
  fightingOff: false,
  fightingArcade: false,
  secondAssist: false,
  oneTimerAssist: false,
  regainAssist: false,
  aggressionFix: false,
  comebackFix: false,
  rocketFix: false,
  openNetFix: false,
  blindRingFix: false,
  seasonOvertime: false,
  seasonShootout: false,
  seasonShootoutNow: false,
  nhlShootout: false,
  threeOnThree: false,
  threeOnThreeAll: false,
  fourOnFour: false,
  fourOnFourAll: false,
  runawayFix: false,
  goaliePullFix: false,
  snipingFix: false,
  penaltyShotTableFix: false,
  penaltyShotFixes: false,
  organResume: false,
  goalReplay: false,
  passFix: false,
  ppPkFix: false,
  faceoffFix: false,
  awarenessFix: false,
  centreDefenceFix: false,
  goalieTurnFix: false,
  shotScatterFix: false,
  stickReachFix: false,
  bodyBlockFix: false,
  lockedChangeFix: false,
  skatersFix: false,
  benchHopFix: false,
  stickShots: false,
  anyPosition: false,
  threeStars: 'original',
  bodychecks: 'off',
  timeOnIce: false,
  giveaways: false,
  blockedShots: false,
  boxScoreQr: false,
  boxScoreQrAfter: false,
  shotMap: false,
  intermissionReport: false,
  realTime: false,
  penaltySeconds: 60,
  fightSeconds: 0,
  fightMomentum: false,
  fightsFour: false,
  fightOnce: false,
  lateCheckFights: false,
  instigator: 'patch',
  noIcing: false,
  hybridIcing: false,
  delayedCalls: false,
  bCheckPenaltiesOff: 'original',
  injuries: 'original',
  referees: 'original',
  evenUpCalls: false,
  shootoutInjuries: false,
  shootoutSc1: false,
  playoffsRound2: false,
  fourthPeriodOvertime: 0,
  stamina: false,
  energyDrain: 33,
  energyRecovery: 9,
  noSkatingDrain: false,
  burstEnergy: 204,
  hitEnergy: 0,
  holdEnergy: 0,
  injuryBonus: 0,
  injuryCap: 10,
  goalieHold: 140,
  diveHold: 5,
  goalieWidth: 36,
  goalieOut: 231,
  goalieLine: 170,
  goalieDelay: 17,
  goalieLetThrough: 0,
  goalieLetThroughRatings: false,
  shotsOnAim: false,
  noBobbles: false,
  speedBurst: 0,
  turnRate: 150,
  // The puck's own: NHL '95 takes 1/128 of its speed a frame, where NHL 94 takes 1/512 from the puck and gliding skaters alike.
  puckFriction: 7,
  choppyIce: false,
  noFlips: false,
  baseWeight: 140,
  hotColdRange: 9,
  clutchTime: false,
  nlcDefault: false,
  offPlaysSc1: false,
  lineBoxSeconds: 0,
  lineNames: 'Sc1|Sc2|Chk|PP1|PP2|PK1|PK2|NLC',
}
// The numbers, each from the least to the most it can be: NHL 94's ranges. The base weight is one of WEIGHT_BASES.
export type Nhl95NumberHack = Exclude<{ [K in Nhl95Hack]: Nhl95HackChoices[K] extends number ? K : never }[Nhl95Hack], 'baseWeight'>
const NUMBER_HACKS = NHL95_HACKS.filter((hack): hack is Nhl95NumberHack => typeof NO_NHL95_HACKS[hack] === 'number' && hack !== 'baseWeight')
export const NHL95_HACK_RANGES = Object.fromEntries(NUMBER_HACKS.map((hack) => [hack, HACK_RANGES[hack]])) as Record<Nhl95NumberHack, [number, number]>
// The choices of a few ways, in the words of their menus (NHL 94's).
export const NHL95_HACK_CHOICES = {
  threeStars: { original: "The original game's", linesOff: 'Improved, for line changes off', linesOn: 'Improved, for line changes on' },
  bodychecks: { off: 'Off', on: 'On' },
  instigator: {
    patch: 'As in the fighting patch',
    late: 'Sometimes, only after the whistle',
    lateAlways: 'Always after the whistle, never during play',
    lateAlwaysPlay: 'Always after the whistle, sometimes during play',
    always: 'In every fight',
    never: 'Never',
  },
  bCheckPenaltiesOff: BCHECK_TEXTS,
  injuries: INJURY_TEXTS,
  referees: REFEREE_TEXTS,
} satisfies { [K in Nhl95Hack]?: Record<Nhl95HackChoices[K] & string, string> }
export type Nhl95ChoiceHack = keyof typeof NHL95_HACK_CHOICES

export interface Nhl95HackState {
  choices: Nhl95HackChoices
  // Hacks whose code in this ROM is neither the original game's nor the hack's. They are never changed.
  unknown: Nhl95Hack[]
}

// NHL 94's titles where the fix is NHL 94's.
export const NHL95_HACK_TITLES: Record<Nhl95Hack, string> = {
  fighting: 'Fighting',
  fightingOff: 'Fighting starts Off',
  fightingArcade: 'Fighting starts in Arcade Mode',
  secondAssist: 'Second-assist bug fix',
  oneTimerAssist: 'One-timer assist fix',
  regainAssist: 'Regained-puck assist fix',
  aggressionFix: 'Aggression bug fix',
  comebackFix: 'Comeback bonus fix',
  rocketFix: 'Rocket pass fix',
  openNetFix: 'One-timer open net fix',
  blindRingFix: 'Five-hole blind spot fix',
  seasonOvertime: 'Overtime until a goal in the regular season',
  seasonShootout: 'A shootout for tied regular-season games, after overtime',
  seasonShootoutNow: 'A shootout for tied regular-season games, after period 3',
  nhlShootout: 'The NHL shootout: three rounds, then sudden death',
  threeOnThree: '3 on 3 overtime, outside the playoffs',
  threeOnThreeAll: '3 on 3 overtime, playoffs included',
  fourOnFour: '4 on 4 overtime, outside the playoffs',
  fourOnFourAll: '4 on 4 overtime, playoffs included',
  runawayFix: 'Runaway speed fix',
  goaliePullFix: 'Computer goalie pull fix',
  snipingFix: 'Pulled-goalie sniping fix',
  penaltyShotTableFix: 'Penalty shot table fix',
  penaltyShotFixes: 'Penalty shot fixes',
  organResume: 'Organ music after a pause',
  goalReplay: 'Replay after a goal',
  passFix: 'Pass direction fix',
  ppPkFix: 'Power play and penalty kill fix',
  faceoffFix: 'Faceoffs on the dots',
  awarenessFix: "Computer forwards' awareness fix",
  centreDefenceFix: "Computer centres' defence fix",
  goalieTurnFix: 'Goalie turning fix',
  shotScatterFix: 'Bottom net shot aim fix',
  stickReachFix: 'Stick reach fix',
  bodyBlockFix: 'Skaters block the puck',
  lockedChangeFix: 'B button while your skater is down fix',
  skatersFix: 'Short-handed lineup fix',
  benchHopFix: 'Line change freeze fix',
  stickShots: 'Count stick deflections as shots',
  anyPosition: 'Any skater at any position',
  threeStars: 'Three stars',
  bodychecks: 'Bodycheck statistics',
  timeOnIce: 'Time on ice in Player Stats',
  giveaways: 'Giveaways and takeaways',
  blockedShots: 'Blocked shots',
  boxScoreQr: 'Box-score QR code',
  boxScoreQrAfter: 'QR code after the game',
  shotMap: 'Shot map',
  intermissionReport: 'Intermission report',
  realTime: 'Real-time clock',
  penaltySeconds: 'Penalty time',
  fightSeconds: 'Fighting penalty time',
  fightMomentum: 'Fight momentum',
  fightsFour: 'Fights 4 on 4',
  fightOnce: 'One fight a game',
  lateCheckFights: 'Late checks start fights',
  instigator: 'Instigator penalties',
  noIcing: 'No icing',
  hybridIcing: 'Hybrid icing',
  delayedCalls: 'Calls during a delayed penalty',
  evenUpCalls: 'Even-up calls',
  bCheckPenaltiesOff: 'B-checks with penalties off',
  injuries: 'Injuries',
  referees: 'Referee strictness',
  shootoutInjuries: 'The injured sit out the shootout',
  shootoutSc1: 'Shootout shooters from Sc1',
  playoffsRound2: 'Playoffs start in round 2',
  fourthPeriodOvertime: 'Extra period length with its own overtime',
  stamina: 'Unlimited stamina',
  energyDrain: 'Energy lost on the ice',
  energyRecovery: 'Energy gained on the bench',
  noSkatingDrain: 'Skating costs no energy',
  burstEnergy: 'Energy a C-button burst costs',
  hitEnergy: 'Energy lost when knocked down',
  holdEnergy: 'Energy lost when held or hooked',
  injuryBonus: 'Injury risk added by each knockdown',
  injuryCap: 'Most injury risk knockdowns can add',
  goalieHold: 'Goalie hold time',
  diveHold: 'Goalie hold after a dive catch',
  goalieWidth: 'Goalie range to each side',
  goalieOut: 'Goalie range up the ice',
  goalieLine: 'Goalie whistle line',
  goalieDelay: 'Goalie control delay',
  goalieLetThrough: 'Goalies let some shots through',
  goalieLetThroughRatings: "Shots let through by the goalie's ratings",
  shotsOnAim: 'Shots go where they are aimed',
  noBobbles: 'Skaters never bobble the puck',
  speedBurst: 'Speed burst',
  turnRate: 'Stopping and turning',
  puckFriction: 'Puck friction',
  choppyIce: 'Choppy ice',
  noFlips: 'No flip passes',
  baseWeight: 'Base weight',
  hotColdRange: 'Hot and cold range',
  clutchTime: 'Clutch time',
  nlcDefault: 'The NLC line when no line is chosen',
  offPlaysSc1: 'Line changes Off plays Sc1',
  lineBoxSeconds: 'Line change box time',
  lineNames: 'Line names',
}

const hex =(text: string) => Uint8Array.from(text.replace(/\s/g, '').match(/../g)!.map((pair) => parseInt(pair, 16)))

// ------------------------------------------------------------ assist fixes
// a2touchpuck ($8142C) and onetimershot are NHL 94's instruction for
// instruction, with the team struct's last-touch list at the same offsets, so
// they have the same three assist bugs (the NHL94 Match Viewer project found
// them in NHL '95's code), and NHL 94's fixes (hacks.ts) go in as they are:
// a2touchpuck's move.w tmtouch2(a0),tmtouch3(a0) at $81476 and onetimershot's
// at $82F28; its cmp.w tmtouch1(a0),d0 / beq.w .same at $81464, .same at
// $81492. The WN95HL's ROMs have them at the same places. Each is changed
// only where its bytes are the original game's or the fix's.
//
// Their code goes after the ROM's last used byte, or where something else is
// at the very end, as the WN95HL's ROMs keep tiles and text there, at the start
// of the long run of unused bytes before it (claimBeforeTail).
function placeCode(work: { rom: Uint8Array }, code: Uint8Array): number {
  // work.rom is the hacks' own copy of the ROM, so room is claimed in it rather than in another copy.
  const claimed = claimSpace95(work.rom, code.length, true, true, true)
  if (!claimed) throw new Nhl95HackError(`This ROM has no room left for this hack.${fullRomReason(work.rom)}`)
  work.rom = claimed.rom
  work.rom.set(code, claimed.at)
  return claimed.at
}
// A part made the first time it is wanted (the constants it uses come later in the file), then kept: the parts
// hold nothing of a ROM, so one does for every ROM.
const once = <T>(make: () => T): (() => T) => {
  let made: T | undefined
  return () => (made ??= make())
}
const assist = assistFixes({ assist: [0x81476, 0x82f28], regain: 0x81464, regainSame: 0x81492 }, placeCode)
const rocket = once(() => hookedFix(ROCKET_HOOK, ROCKET_CODE, ROCKET_EDITS, placeCode))
const ring = once(() => hookedFix(RING_HOOK, RING_CODE_95, RING_EDITS, placeCode))
const ringState = (rom: Uint8Array) => (RING_AROUND.every((around) => matches(rom, around.at, around.bytes)) ? ring().detect(rom) : undefined)

// ------------------------------------------ fixes of one or two instructions
// NHL 94's (hacks.ts), where NHL '95's code is the same instruction for
// instruction, with what follows it, in the original game and the WN95HL's
// ROMs:
// - Aggression (setplayer, $83C7C): move.b d3,aggress(a3) / andi.b #$F,aggress(a3)
//   keeps the last four bits of a 0-30 rating, so it wraps; the fix calls
//   ClampNibble, just after it as in NHL 94 (so the same bsr.w +$A), halves it
//   and stores it.
// - The comeback bonus (setplayer, $83A2C): the test of the clock against half
//   the period is bgt where it should be blt.
// - A one-timer at an open net (shotdiradj, $84ED2): the clr.w d0 that aims it
//   just under the crossbar becomes moveq #8,d0, the aim with no goalie.
const SWITCHES: Partial<Record<Nhl95Hack, { at: number; original: Uint8Array; hacked: Uint8Array }>> = {
  aggressionFix: { at: 0x83c7c, original: hex('1743 0073 022B 000F 0073'), hacked: hex('6100 000A E20B 1743 0073') },
  comebackFix: { at: 0x83a2c, original: hex('6E00 0026'), hacked: hex('6D00 0026') },
  openNetFix: { at: 0x84ed2, original: hex('4240 B87C 002C'), hacked: hex('7008 B87C 002C') },
  // NHL 94's fixes at NHL '95's places (the same code there):
  // - CPgoalie ($83662) pulls a computer goalie in the last minute only when
  //   exactly two behind (bmi / cmp #2 / bne at $83674); ble / bgt pulls them
  //   one or two behind, as NHL 94's fix does.
  goaliePullFix: { at: 0x83674, original: hex('6B00 E3E6 B07C 0002 6600 E3DE'), hacked: hex('6F00 E3E6 B07C 0002 6E00 E3DE') },
  // - doshot: within range, a shot by a team whose goalie is off the ice goes
  //   exactly where aimed (jsr ReadGoaliePulled / bmi.w .perf at $84CCC); the
  //   bmi becomes NOPs, so it takes the accuracy roll as any other shot.
  snipingFix: { at: 0x84ccc, original: hex('6B00 008C'), hacked: hex('4E71 4E71') },
  // - PenShotPenalties ($89FFC), the penalty shot for each foul, read by
  //   PenShotChk with (a0,d0.w) one place too far along: words 10 to 17 move
  //   along one, as in NHL 94, so each foul gives its own.
  penaltyShotTableFix: { at: 0x8a010, original: hex('0038 003C 0036 003A 002E 0030 0034 FFFF'), hacked: hex('FFFF 0038 003C 0036 003A 002E 0030 0034') },
  // - setplayer ($839D8): a team's power play and penalty kill bonuses (PPBonus $CAF0, PKBonus $CAF1) are read from
  //   the wrong halves of its byte 1, as in NHL 94; NHL 94's change in the same room, with NHL '95's addresses.
  ppPkFix: {
    at: 0x839d8,
    original: hex('11E8 0001 CAF0 0238 000F CAF0 6000 000E 1028 0001 E808 4400 11C0 CAF1'),
    hacked: hex('1028 0001 E808 11C0 CAF0 4E71 6000 000E 700F C028 0001 4400 11C0 CAF1'),
  },
  // - SelectLinePlayer ($952F8), Edit Lines' list for a slot: bgt.w .n / add.w d0,d1 at $95312 lists only forwards for
  //   a forward slot and only defencemen for a defence one, as NHL 94's ($83A4). NOPs list every skater for each.
  //   NHL '95 saves a line's raw player bytes (SaveTeamLines $95A90), so unlike NHL 94 nothing else is needed: a
  //   defenceman saved at forward loads as the same player.
  anyPosition: { at: 0x95312, original: hex('6E00 000C D240'), hacked: hex('4E71 4E71 4E71') },
  // - asscenterd (the same code as NHL 94's, hacks.ts centreDefenceFix): out of their zone the computer centre
  //   on defence skates halfway from their slot (moveq #-$7E,d1 at $80E0A) to the puck, but add.w (pucky).w,d1 at
  //   $80E14 takes the raw puck y where the end-turned d2 belongs, so at one end the spot is mirrored. add.w d2,d1 /
  //   nop. (The defence mode 1 .cover path, NHL '95's own, does not come here.)
  centreDefenceFix: { at: 0x80e14, original: hex('D278 B376'), hacked: hex('D242 4E71') },
  // - AdjustFacingDirection (the same code as NHL 94's, hacks.ts goalieTurnFix): the test that keeps a computer
  //   goalie from turning through their own net runs from facings 1 and 6 (btst d1,#$42 at $80444), where the bottom
  //   goalie needs 2. #$44 (2 and 6).
  goalieTurnFix: { at: 0x80444, original: hex('033C 0042'), hacked: hex('033C 0044') },
  // - doshot (the same code as NHL 94's, hacks.ts shotScatterFix): a shot that is not exact gets a random
  //   adjustment of its aim, and for a shot at the bottom net (dy negative) tst.w 4(sp) / bpl.w / lsr.w #1,d0 at
  //   $84D38 halves the up-and-down one. The lsr at $84D40 -> nop. Retail, W18 and W18p alike.
  shotScatterFix: { at: 0x84d38, original: hex('4A6F 0004 6A00 0004 E248'), hacked: hex('4A6F 0004 6A00 0004 4E71') },
  // - doshot (NHL 94's shotsOnAim): its first test, btst #gmhl,(gmode).w / bne.w .perf at $84CB4, the same perfect-
  //   shot rules as NHL 94's (200, the goalie pulled, a shootout, randomd0(ShA + 16) > 14). bne.w -> bra.w at $84CBA:
  //   every shot perfect. Retail, W18, W18p and the league's W18 set alike.
  shotsOnAim: { at: 0x84cba, original: hex('6600 009E'), hacked: hex('6000 009E') },
  // - checkpuckcoll (NHL '95's own bugs; NHL 94 has neither). The stick test, after the box (ChkStickP /
  //   NegChkStickP), loads move.l #ChkStickSqP,d1 at $7B6A2: the RAM address, not the reach squared kept there, so
  //   the circle test always passes (the reach is a box) and the half reach while the puck's nopuck runs (lsr.w #2,d1)
  //   never applies. moveq #0,d1 / move.w (ChkStickSqP).w,d1. Match Viewer, 4 computer games: quick steals of loose
  //   pucks about 40% fewer, more of a team's own loose pucks kept; goalies about the same.
  stickReachFix: { at: 0x7b6a2, original: hex('223C FFFF DC76'), hacked: hex('7200 3238 DC76') },
  //   The skater body test's y check is move.w (NegChkBodyP).w,d1 at $7B6F6 where a cmp belongs, so the blt always
  //   exits and puckbody is never reached: pucks pass through skaters. And its circle test, cmp.l (ChkBodySqP).w,d0
  //   at $7B704, reads ChkBodySqP and ChkStickSqP as one long. cmp.w for both (d0 is at most 2 x 11 x 11 there).
  //   Match Viewer: about 12 more blocks a game, a couple fewer shots on goal; nothing stuck.
  bodyBlockFix: {
    at: 0x7b6f6,
    original: hex('3238 DC70 6D00 0014 C1C0 C3C1 D081 B0B8 DC74'),
    hacked: hex('B278 DC70 6D00 0014 C1C0 C3C1 D081 B078 DC74'),
  },
  // - chgplayer (B, choosing the pad's skater: NHL '95's own bug; Match Viewer's reading). It skips a locked skater
  //   (pfalock: down, checking, bursting) except the pad's own: beq.w .2 at $AC0A jumps past the lock test for them.
  //   Down or busy, they are usually nearest the puck and so chosen again, and .same does nothing while locked:
  //   the press is lost until they are free. NOPs make the lock test cover them too, as in NHL 94, so B takes the next
  //   best. (.pass2's copy at $AD08 runs only when the pad has no skater, so it can never be taken; left alone.)
  lockedChangeFix: { at: 0xac0a, original: hex('6700 000C'), hacked: hex('4E71 4E71') },
}
// What must come before and after each, as NHL '95 has it, for it to be the place.
const AROUND: Partial<Record<Nhl95Hack, { at: number; bytes: Uint8Array }[]>> = {
  aggressionFix: [
    { at: 0x83c76, bytes: hex('4EB9 0008 3CDE') }, // jsr AttributeCalc
    { at: 0x83c86, bytes: hex('4E75 4A03 6A00 0004 4243 B63C 001E') },
  ],
  comebackFix: [{ at: 0x83a20, bytes: hex('4EB9 0007 D4CA E248 B078 C022') }],
  openNetFix: [{ at: 0x84ecc, bytes: hex('6100 004C D845') }],
  goaliePullFix: [
    { at: 0x8366c, bytes: hex('3029 000C 906A 000C') }, // move.w tmscore(a1),d0 / sub.w tmscore(a2),d0
    { at: 0x83680, bytes: hex('0C78 003C C022') },
  ],
  snipingFix: [
    { at: 0x84cc6, bytes: hex('4EB9 0007 CB0A') }, // jsr ReadGoaliePulled
    { at: 0x84cd0, bytes: hex('0838 0000 BF00') },
  ],
  penaltyShotTableFix: [{ at: 0x9ef02, bytes: hex('207C 0008 9FFC') }], // PenShotChk's movea.l #PenShotPenalties,a0
  ppPkFix: [
    { at: 0x839ce, bytes: hex('4EB9 0007 D894 6700 0012') }, // jsr chkpk2 / beq.w .pk
    { at: 0x839f4, bytes: hex('1028 0002 0200 000F') }, // d0 loaded afresh after either
  ],
  goalieTurnFix: [
    { at: 0x8043a, bytes: hex('082B 0003 0062 6600 002A') }, // btst #pfjoycon,pflags(a3) / bne.w .add
    { at: 0x80448, bytes: hex('6700 0022 D240 082B 0007 0062') }, // beq.w .add / add.w d0,d1 / btst #pfgoal,pflags(a3)
  ],
  stickReachFix: [
    { at: 0x7b694, bytes: hex('B278 DC72 6D00 0026 C1C0 C3C1 D081') }, // cmp.w (NegChkStickP).w,d1 / blt.w / muls / muls / add.l
    { at: 0x7b6a8, bytes: hex('4A2B 005E 6F00 0004 E449 B081 6200 000A') }, // tst.b nopuck(a3) / ble.w / lsr.w #2,d1 / cmp.l / bhi.w
  ],
  lockedChangeFix: [
    { at: 0xabfa, bytes: hex('48A7 4000 3228 0052 B271 4000 4C9F 0002') }, // movem.w d1,-(sp) / move.w SCnum(a0),d1 / cmp.w (a1,d4.w),d1 / movem.w (sp)+,d1
    { at: 0xac0e, bytes: hex('0828 0005 0062 6600 0028') }, // btst #pfalock,pflags(a0) / bne.w .next
  ],
  bodyBlockFix: [
    { at: 0x7b6ee, bytes: hex('B278 DC6C 6E00 001C') }, // cmp.w (ChkBodyP).w,d1 / bgt.w .exit
    { at: 0x7b708, bytes: hex('6200 0006 6100 059A') }, // bhi.w .exit / bsr.w puckbody
  ],
  shotsOnAim: [
    { at: 0x84cb4, bytes: hex('0838 0004 BEF0') }, // btst #gmhl,(gmode).w
    { at: 0x84cbe, bytes: hex('B67C 00C8 6200 002A') }, // cmp.w #$C8,d3 / bhi.w .notperf
  ],
  shotScatterFix: [
    { at: 0x84d2c, bytes: hex('B07C 003C 6300 0006 703C 3E80') }, // cmp.w #$3C,d0 / bls.w / moveq #$3C,d0 / move.w d0,(sp)
    { at: 0x84d42, bytes: hex('4EB9 0007 C62E D16F 0004') }, // jsr randomd0s / add.w d0,4(sp)
  ],
  centreDefenceFix: [
    { at: 0x80e0a, bytes: hex('7282 B47C FFAA 6D00 0008') }, // moveq #-$7E,d1 / cmp.w #-$56,d2 / blt.w .chkgoal
    { at: 0x80e18, bytes: hex('E241 082B 0007 0062') }, // asr.w #1,d1 / btst #pfgoal,pflags(a3)
  ],
  anyPosition: [
    { at: 0x9530a, bytes: hex('0242 0007 B47C 0002') }, // andi.w #7,d2 / cmp.w #2,d2
    { at: 0x95318, bytes: hex('4EB9 0008 38F2') }, // jsr GetPlayerCount
  ],
}

// ------------------------------------------------- computer forwards' awareness
// NHL 94's (hacks.ts, awarenessFix): asswingo ($80C2C) and asscentero ($80F34), what computer wingers and centres do
// on offence, reload at intervals from aidef ($6B), Defensive Awareness, where the others on offence use aioff ($6A).
// The operand's low byte becomes $6A at each.
const AWARE_PLACES = [
  { at: 0x80c2f, around: [{ at: 0x80c24, bytes: hex('9F2B 0040 6A00 010E 176B 00') }, { at: 0x80c30, bytes: hex('0040 0838 0006 BF02') }] },
  { at: 0x80f37, around: [{ at: 0x80f2c, bytes: hex('9F2B 0040 6A00 00D6 176B 00') }, { at: 0x80f38, bytes: hex('0040 0838 0006 BF02') }] },
]
function awareState(rom: Uint8Array): boolean | undefined {
  if (!AWARE_PLACES.every((place) => place.around.every((around) => matches(rom, around.at, around.bytes)))) return undefined
  const bytes = AWARE_PLACES.map((place) => rom[place.at])
  if (bytes.every((byte) => byte === 0x6b)) return false
  return bytes.every((byte) => byte === 0x6a) ? true : undefined
}
const setAware = (rom: Uint8Array, on: boolean) => AWARE_PLACES.forEach((place) => (rom[place.at] = on ? 0x6a : 0x6b))

// ------------------------------------------------------------ faceoff spot
// NHL 94's (hacks.ts, faceoffFix). Stop4Pen ($8901C) puts a faceoff on a dot only when play stopped past the hash
// marks (y beyond +-$AF), else where the puck was. Its 86 bytes from movem.w d0-d1,-(sp) at $8907A to addq.w #4,sp
// become a call to NHL 94's code with NHL '95's rink and addresses: PenBuf $BFCE, SortCords $AC62, fox/foy
// $BB9A/$BB9C, end dots at x +-$4D, y +-$D7, blue lines at y +-$56; and the neutral-zone dots at x +-$53 (83), y +-$41,
// where NHL '95 draws them (Match Viewer measured them; NHL 94 uses one x for both). The original drops a neutral-zone
// faceoff at x +-70, about 13 pixels inside the drawn dot, as its limitfo ($88F06) does for one moved out of an end:
// with the fix limitfo's x ($88F5C, move.w #$46,d0) is 83 too.
const FACEOFF_HOOK = {
  at: 0x8907a,
  original: hex(
    '48A7 C000 B07C 004D 6D00 0006 303C 004D B07C FFB3 6E00 0006 303C FFB3 B27C 00AF 6D00 0012 323C 00D7 303C 004D 4A57 6A00 0004 4440 B27C FF51 6E00 0012 323C FF29 303C 004D 4A57 6A00 0004 4440 31C0 BB9A 31C1 BB9C 584F',
  ),
}
const FACEOFF_CODE = hex(
  '2F09 327CBFCE 4A51 6740 4A59 66FC 5949 0C11000E 676C 0C110012 652E 0C11002B 6428 0C110014 6722 4241 12290001 0241007F EF41 327CAC62 083100071062 6606 323C00D7 6004 323CFF29 4A40 6B04 704D 6002 70B3 B27C0056 6E1C B27CFFAA 6D1C 4A40 6B04 7053 6002 70AD 4A41 6B04 7241 6014 72BF 6010 323C00D7 600A 323CFF29 6004 7000 7200 31C0BB9A 31C1BB9C 225F 4E75',
)
const FACEOFF_AROUND = [
  { at: 0x8901c, bytes: hex('08F8 0000 BEF0 6600 00B2') }, // Stop4Pen
  { at: 0x890d0, bytes: hex('4EB9 0008 8F06') }, // jsr limitfo
  { at: 0x88f56, bytes: hex('31FC 0041 BB9C') }, // limitfo's move.w #$41,(foy).w, before its x
]
const FACEOFF_EDITS = [{ at: 0x88f5c, original: hex('303C 0046'), hacked: hex('303C 0053') }]
const faceoff = once(() => hookedFix(FACEOFF_HOOK, FACEOFF_CODE, FACEOFF_EDITS, placeCode))
const faceoffState = (rom: Uint8Array) => (FACEOFF_AROUND.every((around) => matches(rom, around.at, around.bytes)) ? faceoff().detect(rom) : undefined)

// ------------------------------------------------- stick deflections as shots
// NHL 94's (hacks.ts, stickShots). puckstick's .stdef ($7BA02: jsr a2touchpuck / bra.w deflect) counts no shot when
// a shot comes off the goalie's stick. NHL 94's code, with NHL '95's gmode $BEF0, sflags2 $BEF4, shotplayer $BAD6,
// ChkShotStat's .addShot $8AC7A, a2touchpuck $8142C and deflect $7BD4C.
const STICK_HOOK = { at: 0x7ba02, original: hex('4EB9 0008 142C 6000 0342') }
const STICK_CODE = hex(
  '4A6A 0034 662A 0838 0000 BEF0 6622 0838 0004 BEF0 661A 08B8 0004 BEF4 6712 487A 0010 48E7 C070 3038 BAD6 4EF9 0008 AC7A 4EB9 0008 142C 588F 4EF9 0007 BD4C',
)
const STICK_AROUND = [
  { at: 0x7b9f8, bytes: hex('3F3C 0006 4EB9 0006 77AC') }, // move.w #SFXstdef,-(sp) / jsr sfx
  { at: 0x8ac66, bytes: hex('48E7 C070 0678 0064 B4B4 0678 000A B4BA 3038 BAD6') }, // ChkShotStat, before .addShot
]
const stickFix = once(() => hookedFix(STICK_HOOK, STICK_CODE, [], placeCode))
// With the shot map in too, the code's bclr #sf2shot (6 bytes at STICK_BCLR) is a jsr to the shot map's Count, which
// does the same test and clear and leaves Z as the bclr would, and notes the stick save: this code skips ChkShotStat's
// bclr, where the shot map otherwise sees a shot counted (Count's other hook). The shot map's step comes after this
// one's: its apply links, and both removes unlink first.
const STICK_BCLR = 22
function stickLinked(rom: Uint8Array): number | null {
  if (readU16(rom, STICK_HOOK.at) !== 0x4eb9) return null
  const map = shotMapIn95(rom)
  if (map === null) return null
  const at = readU32(rom, STICK_HOOK.at + 2)
  if (at + STICK_CODE.length > rom.length || readU16(rom, at + STICK_BCLR) !== 0x4eb9 || readU32(rom, at + STICK_BCLR + 2) !== map + SHOTMAP_COUNT) return null
  if (!matches(rom, at, STICK_CODE.subarray(0, STICK_BCLR)) || !matches(rom, at + STICK_BCLR + 6, STICK_CODE.subarray(STICK_BCLR + 6))) return null
  for (let o = 6; o < STICK_HOOK.original.length; o += 2) if (readU16(rom, STICK_HOOK.at + o) !== 0x4e71) return null
  return at
}
function stickUnlink(rom: Uint8Array): void {
  const at = stickLinked(rom)
  if (at !== null) rom.set(STICK_CODE.subarray(STICK_BCLR, STICK_BCLR + 6), at + STICK_BCLR)
}
function stickLink(rom: Uint8Array): void {
  const at = hooked(rom, STICK_HOOK, STICK_CODE)
  const map = shotMapIn95(rom)
  if (at === null || map === null) return
  writeU16(rom, at + STICK_BCLR, 0x4eb9)
  writeU32(rom, at + STICK_BCLR + 2, map + SHOTMAP_COUNT)
}
const stick = once(
  (): Part<boolean> => ({
    detect: (rom) => (stickLinked(rom) !== null ? true : stickFix().detect(rom)),
    remove(rom) {
      stickUnlink(rom)
      stickFix().remove(rom)
    },
    apply(work, value) {
      stickFix().apply(work, value)
      if (value) stickLink(work.rom)
    },
  }),
)
const stickState = (rom: Uint8Array) => (STICK_AROUND.every((around) => matches(rom, around.at, around.bytes)) ? stick().detect(rom) : undefined)

function switchState(rom: Uint8Array, hack: Nhl95Hack): boolean | undefined {
  const place = SWITCHES[hack]!
  if (!(AROUND[hack] ?? []).every((around) => matches(rom, around.at, around.bytes))) return undefined
  if (matches(rom, place.at, place.hacked)) return true
  return matches(rom, place.at, place.original) ? false : undefined
}

// ---------------------------------------------------- five-hole blind ring
// NHL 94's (hacks.ts, the blind ring). checkpuckcoll hands a low loose puck in
// a goalie's stick box to puckstick and skips the body test (bsr.w puckstick /
// bra.w .exit at $7B6B8), but puckstick takes it for a goalie only within 8
// units of their blade (cmp.l #$40,d0), so between nothing touches the puck.
// NHL '95's box is a square of +-14 ($E; goalies are never in a one-timer),
// and its distance test compares with the address of ChkStickSqP, not its
// value ($FFFFDC76 at $7B6A2), so always passes: the dead area runs from 8
// units straight out to about 20 at the box's corners, where NHL 94's ring was
// 8 to 14 (Match Viewer, from the code). NHL 94's fix sends that case on to
// the body test (.chkbody, then puckgoalie for a goalie) instead; anything
// else calls puckstick as before, the highlights (gmode bit 4) included. Its
// code with NHL '95's puckc ($B3C2), gmode ($BEF0) and puckstick ($7B904),
// the same instructions, so the same branches. d0 is the squared distance
// there, as in NHL 94. The hook: jsr / bne.s .exit ($7B710).
const RING_HOOK = { at: 0x7b6b8, original: hex('6100 024A 6000') }
const RING_EDITS = [{ at: 0x7b6be, original: hex('0052'), hacked: hex('6650') }]
const RING_CODE_95 = hex('4A6A 0034 661C 4A78 B3C2 6A16 0838 0004 BEF0 660E 0C80 0000 0040 6306 003C 0004 4E75 4EB9 0007 B904 023C 00FB 4E75')
// What must be around it for it to be the place: cmp.l d1,d0 / bhi.w .chkbody before, .chkbody's tst.w position(a2) after.
const RING_AROUND = [
  { at: 0x7b6b2, bytes: hex('B081 6200 000A') },
  { at: 0x7b6c0, bytes: hex('4A6A 0034 6700') },
]

// ------------------------------------------ overtime until a goal
// NHL 94's (hacks.ts, seasonTies 'overtime'). A regular-season game is over
// after one overtime in two places: PeriodOver sets gsp to 4, game over, at
// .0 ($8CB9E), and the end of a period (clockcont_0's .10, $8CCDA) sends the
// end of overtime to .eog with beq.s after tst.w (OptPlayMode).w. In NHL '95
// both first let a season's playoff games (GameFlags bit 3 with SeasonDay+1
// bit 5) play on, as the exhibition playoffs (OptPlayMode not 0) do. With
// both gone, a tied regular-season game plays overtime after overtime, each
// ResetClock's overtime for OptPlayMode 0 (10:00 retail, 5:00 in W18), until a
// goal, as the playoffs do. Match Viewer played it on both (a961bb7).
const PERIOD_OVER = { at: 0x8cb9e, original: hex('31FC 0004 C020'), overtime: hex('4E71 4E71 4E71') }
const END_OF_OVERTIME = { at: 0x8ccda, original: hex('67AC'), overtime: hex('4E71') }
// What must be around the places for them to be the original game's (and the WN95HL's).
const TIES_AROUND = [
  // PeriodOver: btst #5,(SeasonDay+1).w; bne.w .1 before .0; .1's tie test after it.
  { at: 0x8cb94, bytes: hex('0838 0005 D1A7 6600 0008') },
  // clockcont_0 .10: tst.w (OptPlayMode).w before; .eop_ex's move.w #PenEOP,d0 after.
  { at: 0x8ccd2, bytes: hex('6600 0008 4A78 CC4C') },
  { at: 0x8ccdc, bytes: hex('303C') },
  // NextShooter: btst #3,(gmode2).w; beq.w .0 before its jmp ExitToOpening.
  { at: 0x9dd3e, bytes: hex('0838 0003 BF00 6700 0008') },
]

// Or a shootout, as NHL 94's (hacks.ts, seasonTies 'shootout' and 'shootoutNow'),
// with NHL '95's addresses. NHL '95's Shootout mode starts one as NHL 94's does
// (gmode2 bit 0, ClearShootout $9DA50, Create_HotCold_Table $83E88 for both
// teams) and ends it the same way (NextShooter's jmp ExitToOpening at
// $9DD48, when CountShootoutGoals has set gmode2 bit 3), so NHL 94's code goes
// in with NHL '95's HmGoals ($C294), AwGoals ($C5FA), gmode2 ($BF00), gmode
// ($BEF0), gsp ($C020), ScoreSumbytes ($C02C), shootout goals ($D180, $D182),
// forceblack ($7A02A) and PeriodOver_sp ($9D18). Both team structs, $366
// each in NHL '95 ($6CC, $1B3 longs), and the scoring summary's length are kept
// while the shootout plays and put back after it, the winners given one goal
// more; NHL 94's copy of its plus-minus hack's log is left out (NHL '95 has no
// such hack). The mark and the kept structs need RAM no game writes: the
// NHL94 Match Viewer project found $FFDC84-$FFFC03 unchanged through whole
// games, shootouts and season screens on the original and W18, and
// $FFF000-$FFF6CF untouched outside the shootout (NHL 94's $FFF082 could not
// be assumed: NHL '95 keeps a copy of its save RAM in main RAM). The fighting
// patch's RAM is at $FFE800-$FFE879.
const SHOOTOUT_MARK = 0xf000
const SHOOTOUT_SAVE = 0xf002
const word = (value: number) => value.toString(16).toUpperCase().padStart(4, '0')
//   move.w (HmGoals).w,d0; cmp.w (AwGoals).w,d0; bne.s .x; btst #0,(gmode2).w; bne.s .x
//   bset #0,(gmode2).w; st (mark).w; movem.l d0-d7/a0-a6,-(sp)
//   lea (tmstruct).w,a0; lea (save).w,a1; move.w #$1B2,d0; .l move.l (a0)+,(a1)+; dbf d0,.l
//   move.w (ScoreSumbytes).w,(a1); move.w #6,(tmstruct+tmap).w; move.w #6,(AwShots+tmap).w
//   lea (tmstruct).w,a0; moveq #1,d1; .team moveq #25,d0; lea tmpdst(a0),a1
//   .p tst.w (a1)+; bmi.s .n; move.w #$FFFE,-2(a1); .n dbf d0,.p; st $9C(a0); lea tmsize(a0),a0; dbf d1,.team
//   bclr #1,(gmode).w; jsr ClearShootout
//   lea (tmstruct).w,a0; jsr Create_HotCold_Table; lea (AwShots).w,a0; jsr Create_HotCold_Table
//   movem.l (sp)+,d0-d7/a0-a6; .x rts
// (The two bne to .x are bne.w.) Both teams get six players on the ice (tmap, +$24) and an empty penalty box (each
// tmpdst, +$68, of 0 or more the bench's $FFFE, and the box list at +$9C ended at once): with a team a man short or a
// player in the box when it began, the first attempt hung (Match Viewer, 2026-11-20), as NHL 94's crashed.
const SHOOTOUT_START_95 = hex(
  `3038 C294 B078 C5FA 6600 0086 0838 0000 BF00 6600 007C 08F8 0000 BF00 50F8 ${word(SHOOTOUT_MARK)} 48E7 FFFE 41F8 C288 43F8 ${word(SHOOTOUT_SAVE)} ` +
    '303C 01B2 22D8 51C8 FFFC 32B8 C02C 31FC 0006 C2AC 31FC 0006 C612 41F8 C288 7201 7019 43E8 0068 4A59 6B06 337C FFFE FFFE 51C8 FFF4 50E8 009C 41E8 0366 51C9 FFE2 08B8 0001 BEF0 4EB9 0009 DA50 41F8 C288 4EB9 0008 3E88 41F8 C5EE 4EB9 0008 3E88 4CDF 7FFF 4E75',
)
// NOSE4Web's earlier versions, recognised and replaced by the above when the shootout is applied: the first (to 20
// November 2026), with neither; the second (11b5e39, 20 November), with the six players but not the empty box.
const SHOOTOUT_START_95_FIRST = hex(
  `3038 C294 B078 C5FA 6650 0838 0000 BF00 6648 08F8 0000 BF00 50F8 ${word(SHOOTOUT_MARK)} 48E7 FFFE 41F8 C288 43F8 ${word(SHOOTOUT_SAVE)} ` +
    '303C 01B2 22D8 51C8 FFFC 32B8 C02C 08B8 0001 BEF0 4EB9 0009 DA50 41F8 C288 4EB9 0008 3E88 41F8 C5EE 4EB9 0008 3E88 4CDF 7FFF 4E75',
)
const SHOOTOUT_START_95_SECOND = hex(
  `3038 C294 B078 C5FA 665C 0838 0000 BF00 6654 08F8 0000 BF00 50F8 ${word(SHOOTOUT_MARK)} 48E7 FFFE 41F8 C288 43F8 ${word(SHOOTOUT_SAVE)} ` +
    '303C 01B2 22D8 51C8 FFFC 32B8 C02C 31FC 0006 C2AC 31FC 0006 C612 08B8 0001 BEF0 4EB9 0009 DA50 41F8 C288 4EB9 0008 3E88 41F8 C5EE 4EB9 0008 3E88 4CDF 7FFF 4E75',
)
const SHOOTOUT_STARTS_95 = [SHOOTOUT_START_95, SHOOTOUT_START_95_FIRST, SHOOTOUT_START_95_SECOND]
const startCode95 = (rom: Uint8Array, start: number) => SHOOTOUT_STARTS_95.find((code) => start + code.length <= rom.length && matches(rom, start, code))
//   addq.l #4,sp; tst.b (mark).w; beq.s .title; cmpi.w #3,(gsp).w; beq.s .ours; .title jmp ExitToOpening
//   .ours sf (mark).w; lea (save).w,a0; lea (tmstruct).w,a1; move.w #$1B2,d0; .l move.l (a0)+,(a1)+; dbf d0,.l
//   move.w (a0),(ScoreSumbytes).w; move.w (homeshootgoals).w,d0; cmp.w (awayshootgoals).w,d0; bgt.s .home
//   addq.w #1,(AwGoals).w; bra.s .done; .home addq.w #1,(HmGoals).w
//   .done andi.b #$F4,(gmode2).w; move.w #4,(gsp).w; jsr forceblack; jmp PeriodOver_sp
const SHOOTOUT_END_95 = hex(
  `588F 4A38 ${word(SHOOTOUT_MARK)} 6708 0C78 0003 C020 6706 4EF9 0008 CD02 51F8 ${word(SHOOTOUT_MARK)} 41F8 ${word(SHOOTOUT_SAVE)} 43F8 C288 ` +
    '303C 01B2 22D8 51C8 FFFC 31D0 C02C 3038 D180 B078 D182 6E06 5278 C5FA 6004 5278 C294 0238 00F4 BF00 31FC 0004 C020 4EB9 0007 A02A 4EF9 0000 9D18',
)
const SHOOTOUT_END_AT = 0x9dd48
const SHOOTOUT_END_ORIGINAL = hex('4EF9 0008 CD02')
// The shootout straight after period 3: PeriodOver's tie test (.1, $8CBA4) becomes a call to code that, in a
// regular-season game (OptPlayMode 0, and not a season's playoffs) with period 3 just over (gsp 3), runs the start
// code first, then makes the same test, so the beq after it sees its result.
//   tst.w (OptPlayMode).w; bne.s .t; btst #3,(GameFlags).w; beq.s .r; btst #5,(SeasonDay+1).w; bne.s .t
//   .r cmpi.w #3,(gsp).w; bne.s .t; jsr start; .t move.w (HmGoals).w,d0; sub.w (AwGoals).w,d0; rts
const TIE_TEST_AT = 0x8cba4
const TIE_TEST_ORIGINAL = hex('3038 C294 9078 C5FA')
const nowCode95 = (start: number) =>
  hex(`4A78 CC4C 661E 0838 0003 BF08 6708 0838 0005 D1A7 660E 0C78 0003 C020 6606 4EB9 ${start.toString(16).padStart(8, '0')} 3038 C294 9078 C5FA 4E75`)

type Ties = 'tie' | 'overtime' | 'shootout' | 'shootoutNow'
const read32 = (rom: Uint8Array, at: number) => ((rom[at] << 24) | (rom[at + 1] << 16) | (rom[at + 2] << 8) | rom[at + 3]) >>> 0
// Where a jsr at `at` (then `nops` NOPs) calls, if it calls `code`.
function calls(rom: Uint8Array, at: number, nops: number, code: (target: number) => Uint8Array): number | null {
  if (rom[at] !== 0x4e || rom[at + 1] !== 0xb9) return null
  for (let i = 0; i < nops; i++) if (rom[at + 6 + i * 2] !== 0x4e || rom[at + 7 + i * 2] !== 0x71) return null
  const target = read32(rom, at + 2)
  return target < rom.length && matches(rom, target, code(target)) ? target : null
}
function startAt(rom: Uint8Array, at: number): number | null {
  for (const code of SHOOTOUT_STARTS_95) {
    const start = calls(rom, at, 0, () => code)
    if (start !== null) return start
  }
  return null
}
const endAt = (rom: Uint8Array) => calls(rom, SHOOTOUT_END_AT, 0, () => SHOOTOUT_END_95)
// The code the tie test calls for the shootout after period 3, and the start code it calls.
function nowAt(rom: Uint8Array): { now: number; start: number } | null {
  if (rom[TIE_TEST_AT] !== 0x4e || rom[TIE_TEST_AT + 1] !== 0xb9 || rom[TIE_TEST_AT + 6] !== 0x4e || rom[TIE_TEST_AT + 7] !== 0x71) return null
  const now = read32(rom, TIE_TEST_AT + 2)
  if (now + 0x2e > rom.length) return null
  const start = read32(rom, now + 0x20)
  return matches(rom, now, nowCode95(start)) && startCode95(rom, start) !== undefined ? { now, start } : null
}
// Whether this ROM has an earlier version of the season shootout (it reads as on, and the current one goes in when the
// hacks are applied with it on).
export function nhl95ShootoutOutdated(rom: Uint8Array): boolean {
  const now = nowAt(rom)
  const start = now?.start ?? startAt(rom, PERIOD_OVER.at)
  return start !== null && startCode95(rom, start) !== SHOOTOUT_START_95
}

function tiesState(rom: Uint8Array): Ties | undefined {
  if (!TIES_AROUND.every((around) => matches(rom, around.at, around.bytes))) return undefined
  const eop = matches(rom, END_OF_OVERTIME.at, END_OF_OVERTIME.original) ? 'original' : matches(rom, END_OF_OVERTIME.at, END_OF_OVERTIME.overtime) ? 'nop' : null
  const po = matches(rom, PERIOD_OVER.at, PERIOD_OVER.original) ? 'original' : matches(rom, PERIOD_OVER.at, PERIOD_OVER.overtime) ? 'nop' : startAt(rom, PERIOD_OVER.at) !== null ? 'start' : null
  const tie = matches(rom, TIE_TEST_AT, TIE_TEST_ORIGINAL) ? 'original' : nowAt(rom) !== null ? 'now' : null
  const end = matches(rom, SHOOTOUT_END_AT, SHOOTOUT_END_ORIGINAL) ? 'original' : endAt(rom) !== null ? 'end' : null
  const is = (e: string, p: string, t: string, n: string) => eop === e && po === p && tie === t && end === n
  if (is('original', 'original', 'original', 'original')) return 'tie'
  if (is('nop', 'nop', 'original', 'original')) return 'overtime'
  if (is('nop', 'start', 'original', 'end')) return 'shootout'
  if (is('original', 'original', 'now', 'end')) return 'shootoutNow'
  return undefined
}

const UNUSED = 0xff
function removeTies(work: { rom: Uint8Array }): void {
  const rom = work.rom
  const now = nowAt(rom)
  if (now !== null) {
    rom.fill(UNUSED, now.now, now.now + 0x2e)
    rom.fill(UNUSED, now.start, now.start + startCode95(rom, now.start)!.length)
  }
  const start = startAt(rom, PERIOD_OVER.at)
  if (start !== null) rom.fill(UNUSED, start, start + startCode95(rom, start)!.length)
  const end = endAt(rom)
  if (end !== null) rom.fill(UNUSED, end, end + SHOOTOUT_END_95.length)
  rom.set(PERIOD_OVER.original, PERIOD_OVER.at)
  rom.set(END_OF_OVERTIME.original, END_OF_OVERTIME.at)
  rom.set(TIE_TEST_ORIGINAL, TIE_TEST_AT)
  rom.set(SHOOTOUT_END_ORIGINAL, SHOOTOUT_END_AT)
}

const jsrTo = (target: number) => hex(`4EB9 ${target.toString(16).padStart(8, '0')}`)
function applyTies(work: { rom: Uint8Array }, value: Ties): void {
  if (value === 'tie') return
  if (value === 'overtime') {
    work.rom.set(PERIOD_OVER.overtime, PERIOD_OVER.at)
    work.rom.set(END_OF_OVERTIME.overtime, END_OF_OVERTIME.at)
    return
  }
  // The code first: placing it can replace work.rom with a larger copy.
  const end = placeCode(work, SHOOTOUT_END_95)
  work.rom.set(jsrTo(end), SHOOTOUT_END_AT)
  const start = placeCode(work, SHOOTOUT_START_95)
  if (value === 'shootout') {
    work.rom.set(END_OF_OVERTIME.overtime, END_OF_OVERTIME.at)
    work.rom.set(jsrTo(start), PERIOD_OVER.at)
    return
  }
  const now = placeCode(work, nowCode95(start))
  work.rom.set(Uint8Array.from([...jsrTo(now), 0x4e, 0x71]), TIE_TEST_AT)
}

// ------------------------------------------------------------ NHL shootout
// NHL 94's (hacks.ts, nhlShootout): three rounds, then sudden death, over as
// soon as one team cannot catch up. CountShootoutGoals ($9DD94) makes NHL 94's
// test after each attempt, 32 bytes at $9DD98, with NHL '95's shootoutteam
// ($D1A0, its low byte $D1A1), shootoutround ($D184) and shootout goals ($D180,
// $D182); then, as in NHL 94, bset #3,(gmode2).w and jsr EndShootout. So NHL
// 94's code goes in with those four addresses, called from the first 6 bytes;
// its beq.w .switch stays, and the rest of the test become NOPs.
const NHL_SO_HOOK = { at: 0x9dd98, original: hex('0838 0000 D1A1') }
const NHL_SO_EDITS = [
  { at: 0x9dd9e, original: hex('6700 0028'), hacked: hex('6700 0028') },
  { at: 0x9dda2, original: hex('0C78 0005 D184 6D00 001E 3038 D180 B078 D182 6700 0012'), hacked: hex('4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71') },
]
// NHL 94's four addresses in its code, by where each is (the word operand of cmpi.w / move.w / cmp.w / btst), and
// NHL '95's for each: shootoutround, the two teams' shootout goals and shootoutteam's low byte. Each place must hold
// NHL 94's, so that a change to NHL 94's code cannot put an address where one is not.
const NHL_SO_ADDRESSES: [number, number, number][] = [
  [2, 0xd578, 0xd184],
  [10, 0xd574, 0xd180],
  [14, 0xd576, 0xd182],
  [20, 0xd595, 0xd1a1],
]
function nhlSoCode(): Uint8Array {
  const code = NHL_SHOOTOUT_CODE.slice()
  for (const [at, was, now] of NHL_SO_ADDRESSES) {
    if (((code[at] << 8) | code[at + 1]) !== was) throw new Error("The shootout can't be added: this part of the ROM is not as NOSE4Web expects.")
    code.set([now >> 8, now & 0xff], at)
  }
  return code
}
const NHL_SO_CODE = nhlSoCode()
// What must follow it: bset #3,(gmode2).w; jsr EndShootout.
const NHL_SO_AFTER = { at: 0x9ddb8, bytes: hex('08F8 0003 BF00 4EB9') }
const nhlSo = once(() => hookedFix(NHL_SO_HOOK, NHL_SO_CODE, NHL_SO_EDITS, placeCode))
const nhlSoState = (rom: Uint8Array) => (matches(rom, NHL_SO_AFTER.at, NHL_SO_AFTER.bytes) ? nhlSo().detect(rom) : undefined)

// ------------------------------------------------------- 3 on 3 overtime
// NHL 94's (hacks.ts, threeOnThree; see its notes for how each part works and
// the three things Match Viewer's tests put right): in overtime each team
// plays its goalie, C, LW and RD, a penalty giving the other team a skater
// more (4 on 3, then 5 on 3), 4 on 4 after a penalty ends to the next
// stoppage, then 3 on 3 again. NHL '95 has the same code at these places (a
// research reading of the NHL95Genesis disassembly, every hook's bytes the
// same in the WN95HL's ROMs), and NHL 94's code goes in with NHL '95's
// addresses: sflags7 $BF02 (bit 1, overtime), gmode2 $BF00, the team structs
// at $C288, $366 each (the home team's tmap from the away struct -$342; tmap
// $C2AC and $C612), the players' tmpdst at $68, the box list at $9C,
// InProgress_ap $89514, priolist $83E16.
// - priolist's three readers: releasepl ($8966A), getlinee ($8A392) and
//   SetPlList ($83790).
// - InProgress's two calls of InProgress_ap at $894C6.
// - The overtime mark, bset #1,sflags7 at $9DCC, the end of PeriodOver_sp
//   just before StartPer (NHL 94's is in StartPer).
// - The faceoff's .apl row at $888E8.
// - GetLowestPen's tmap test at $9F560.
// - setpersonel's second pass at $83754.
// 'Outside the playoffs' tests the play mode, and a season's playoff games as
// NHL '95's own PeriodOver does (GameFlags bit 3 with $D1A7 bit 5).
const OT3_PRIO_HOOKS = [0x8966a, 0x8a392, 0x83790].map((at) => ({ at, original: hex('207C 0008 3E16') }))
const OT3_RECOUNT_HOOK = { at: 0x894c6, original: hex('347C C288 6100 0048 D4FC 0366 6100 0040') }
const OT3_START_HOOK = { at: 0x9dcc, original: hex('08F8 0001 BF02') }
const OT3_FACEOFF_HOOK = { at: 0x888e8, original: hex('4444 5C44 E744') }
const OT3_BOX_HOOK = { at: 0x9f560, original: hex('0C6B 0006 0024') }
const OT3_PERS_HOOK = { at: 0x83754, original: hex('D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8') }
const OT3_PRIO_ALL = hex('207C 0008 3E16 0838 0001 BF02 670C 0838 0000 BF00 6604 41FA 0004 4E75 0004 0302 0105 06FF')
const OT3_RECOUNT_ALL = hex('0838 0001 BF02 6700 008A 0838 0000 BF00 6600 0080 48E7 3C00 347C C288 6100 008A 3601 3A04 D4FC 0366 6100 007E 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCBE 302A 0024 322A FCBE 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCBE 4CDF 003C 4E75 347C C288 4EB9 0008 9514 D4FC 0366 4EB9 0008 9514 4E75 7200 7800 7032 4A72 0068 6F20 5244 08B2 0005 0068 0832 0006 0068 6610 0832 0004 0068 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_START_ALL = hex('08F8 0001 BF02 0838 0000 BF00 6600 0080 48E7 3C00 347C C288 6100 0082 3601 3A04 D4FC 0366 6100 0076 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCBE 302A 0024 322A FCBE 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCBE 4CDF 003C 4E75 31FC 0006 C2AC 31FC 0006 C612 4E75 7200 7800 7032 4A72 0068 6F20 5244 08B2 0005 0068 0832 0006 0068 6610 0832 0004 0068 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_FACEOFF_ALL = hex('0838 0001 BF02 670C 0838 0000 BF00 6604 7800 4E75 4444 5C44 E744 4E75')
const OT3_BOX_ALL = hex('0838 0001 BF02 6722 0838 0000 BF00 661A 41EB 009C 4242 1418 6B0C 0833 0006 2068 66F4 7401 4E75 4242 4E75 0C6B 0006 0024 4E75')
const OT3_PERS_ALL = hex('0838 0001 BF02 6748 0838 0000 BF00 6640 48E7 C040 91C8 7005 224B D2FC 0080 4A29 0061 6A18 7200 1229 0066 6B08 D241 4A72 1068 6E08 2049 4A69 0034 6A0E 51C8 FFDC 2008 6606 4CDF 0203 6006 4CDF 0203 4E75 D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8 4E75')
const OT3_PRIO_SEASON = hex('207C 0008 3E16 0838 0001 BF02 6722 0838 0000 BF00 661A 4A78 CC4C 6614 0838 0003 BF08 6708 0838 0005 D1A7 6604 41FA 0004 4E75 0004 0302 0105 06FF')
const OT3_RECOUNT_SEASON = hex('0838 0001 BF02 6700 00A4 0838 0000 BF00 6600 009A 4A78 CC4C 6600 0092 0838 0003 BF08 670A 0838 0005 D1A7 6600 0080 48E7 3C00 347C C288 6100 008A 3601 3A04 D4FC 0366 6100 007E 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCBE 302A 0024 322A FCBE 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCBE 4CDF 003C 4E75 347C C288 4EB9 0008 9514 D4FC 0366 4EB9 0008 9514 4E75 7200 7800 7032 4A72 0068 6F20 5244 08B2 0005 0068 0832 0006 0068 6610 0832 0004 0068 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_START_SEASON = hex('08F8 0001 BF02 0838 0000 BF00 6600 009A 4A78 CC4C 6600 009E 0838 0003 BF08 670A 0838 0005 D1A7 6600 008C 48E7 3C00 347C C288 6100 0082 3601 3A04 D4FC 0366 6100 0076 3403 9441 6A02 7400 5842 7006 9044 0C40 0003 6C02 7003 B440 6F02 3400 3542 0024 3401 9443 6A02 7400 5842 7006 9045 0C40 0003 6C02 7003 B440 6F02 3400 3542 FCBE 302A 0024 322A FCBE 3401 5442 B042 6F04 3542 0024 3400 5442 B242 6F04 3542 FCBE 4CDF 003C 4E75 31FC 0006 C2AC 31FC 0006 C612 4E75 7200 7800 7032 4A72 0068 6F20 5244 08B2 0005 0068 0832 0006 0068 6610 0832 0004 0068 6608 0C41 0002 6702 5241 5540 6AD6 4E75')
const OT3_FACEOFF_SEASON = hex('0838 0001 BF02 6722 0838 0000 BF00 661A 4A78 CC4C 6614 0838 0003 BF08 6708 0838 0005 D1A7 6604 7800 4E75 4444 5C44 E744 4E75')
const OT3_BOX_SEASON = hex('0838 0001 BF02 6738 0838 0000 BF00 6630 4A78 CC4C 662A 0838 0003 BF08 6708 0838 0005 D1A7 661A 41EB 009C 4242 1418 6B0C 0833 0006 2068 66F4 7401 4E75 4242 4E75 0C6B 0006 0024 4E75')
const OT3_PERS_SEASON = hex('0838 0001 BF02 675E 0838 0000 BF00 6656 4A78 CC4C 6650 0838 0003 BF08 6708 0838 0005 D1A7 6640 48E7 C040 91C8 7005 224B D2FC 0080 4A29 0061 6A18 7200 1229 0066 6B08 D241 4A72 1068 6E08 2049 4A69 0034 6A0E 51C8 FFDC 2008 6606 4CDF 0203 6006 4CDF 0203 4E75 D6FC 0080 4A2B 0061 5BCB FFF6 6A00 0004 304B 4A6B 0034 5ACB FFE8 4E75')

// 4 on 4 ('season4', 'all4') is the same but for the count, as on NHL 94 (fourOnFour).
type Ot3 = 'off' | 'season' | 'all' | 'season4' | 'all4'
// `floor`: with the short-handed lineup fix's changes (below).
const makeOt3Parts = (choice: Exclude<Ot3, 'off'>, floor: boolean) => {
  const all = choice === 'all' || choice === 'all4'
  const count = (code: Uint8Array) => (choice === 'season4' || choice === 'all4' ? fourOnFour(code) : code)
  const part =(hook: { at: number; original: Uint8Array }, code: Uint8Array) => hookedFix(hook, floor ? withFloor(code) : code, [], placeCode)
  return [
    ...OT3_PRIO_HOOKS.map((hook) => part(hook, all ? OT3_PRIO_ALL : OT3_PRIO_SEASON)),
    part(OT3_RECOUNT_HOOK, count(all ? OT3_RECOUNT_ALL : OT3_RECOUNT_SEASON)),
    part(OT3_START_HOOK, count(all ? OT3_START_ALL : OT3_START_SEASON)),
    part(OT3_FACEOFF_HOOK, all ? OT3_FACEOFF_ALL : OT3_FACEOFF_SEASON),
    part(OT3_BOX_HOOK, all ? OT3_BOX_ALL : OT3_BOX_SEASON),
    part(OT3_PERS_HOOK, all ? OT3_PERS_ALL : OT3_PERS_SEASON),
  ]
}
const ot3Variants = once(() => (['season', 'all', 'season4', 'all4'] as const).flatMap((choice) => [false, true].map((floor) => ({ choice, floor, parts: makeOt3Parts(choice, floor) }))))
const ot3In = (rom: Uint8Array) => ot3Variants().find(({ parts }) => parts.every((part) => part.detect(rom) === true))

function ot3State(rom: Uint8Array): Ot3 | undefined {
  const { parts } = ot3Variants()[0]
  const loop = parts.length - 1
  if (parts.every((part, i) => part.detect(rom) === false || (i === loop && matches(rom, OT3_PERS_HOOK.at, SKATERS_LOOP.hacked)))) return 'off'
  return ot3In(rom)?.choice
}

function removeOt3(rom: Uint8Array) {
  for (const { parts } of ot3Variants()) for (const part of parts) part.remove(rom)
}

function applyOt3(work: { rom: Uint8Array }, choice: Ot3, floor: boolean) {
  for (const variant of ot3Variants()) if (variant.choice === choice && variant.floor === floor) for (const part of variant.parts) part.apply(work, true)
}

// ------------------------------------------------ short-handed lineup fix
// NHL 94's (hacks.ts, skatersFix, which says what goes wrong): NHL '95 has the
// same loop in setpersonel ($83754, 3 on 3 overtime's hook above) and the same
// search in releasepl ($89640), with the same team and player offsets.
const skatersRelease = once(() => hookedFix({ at: 0x89640, original: hex('366A 0022 96FC 0080') }, SKATERS_RELEASE_CODE, [], placeCode))

function skatersState(rom: Uint8Array): boolean | undefined {
  const loop = matches(rom, OT3_PERS_HOOK.at, SKATERS_LOOP.original) ? false : matches(rom, OT3_PERS_HOOK.at, SKATERS_LOOP.hacked) ? true : ot3In(rom)?.floor
  return loop === skatersRelease().detect(rom) ? loop : undefined
}

function removeSkaters(rom: Uint8Array) {
  if (matches(rom, OT3_PERS_HOOK.at, SKATERS_LOOP.hacked)) rom.set(SKATERS_LOOP.original, OT3_PERS_HOOK.at)
  skatersRelease().remove(rom)
}

// After 3 on 3 overtime, which takes the loop's place with its own code.
function applySkaters(work: { rom: Uint8Array }, on: boolean) {
  if (!on) return
  skatersRelease().apply(work, true)
  if (matches(work.rom, OT3_PERS_HOOK.at, SKATERS_LOOP.original)) work.rom.set(SKATERS_LOOP.hacked, OT3_PERS_HOOK.at)
}

// ------------------------------------------------- line change freeze fix
// NHL 94's (hacks.ts, benchHopFix, which says what goes wrong): the same end of assbench at $82966.
const benchHop95 = once(() => hookedFix({ at: 0x82966, original: hex('4EF9 0008 3960') }, benchHopCode('0008 3960'), [], placeCode))

// ------------------------------------------------------- runaway speed fix
// NHL 94's (hacks.ts, runawayFix). pfdoff (pflags bit 0) makes a skater slow
// far less each frame, for a computer skater gliding onto a pass, a one-timer,
// and a skater knocked into the boards; three ways leave it on. At NHL '95's
// places, the same code:
// - asspassrec's branch for a person's skater (bne.w at $81972) goes to .exit
//   ($81A3C: bclr #pfdoff, then assexit) rather than past it.
// - The end of a fall clears pf3fall (pflags3 bit 5) at three places in NHL
//   '95 ($A5C6, $A5F2, $A60E; NHL 94 has one); each also clears pfdoff where
//   pf3fall was set.
// - EndOneTimer clears pf3onetimer at $82F64; it also clears pfdoff.
// NHL '95's speed burst already clears pfdoff (NHL 94's does not), so bursts
// do not stack there, but the glide is still left on.
const RUNAWAY_FALL_HOOKS = [0xa5c6, 0xa5f2, 0xa60e].map((at) => ({ at, original: hex('08AB 0005 0064') }))
const RUNAWAY_FALL_CODE = hex('08AB 0005 0064 6706 08AB 0000 0062 4E75')
const RUNAWAY_ONETIMER_HOOK = { at: 0x82f64, original: hex('08AB 0003 0064') }
const RUNAWAY_ONETIMER_CODE = hex('08AB 0003 0064 08AB 0000 0062 4E75')
const RUNAWAY_EDITS = [{ at: 0x81974, original: hex('FBEA'), hacked: hex('00C8') }]
// What must be around: btst #pfjoycon / bne.w before the branch, and .exit where it is to go.
const RUNAWAY_AROUND = [
  { at: 0x8196c, bytes: hex('082B 0003 0062 6600') },
  { at: 0x81a3c, bytes: hex('08AB 0000 0062 4EF9 0008 155E') },
]
const runawayParts = once(() => [
  ...RUNAWAY_FALL_HOOKS.map((hook) => hookedFix(hook, RUNAWAY_FALL_CODE, [], placeCode)),
  hookedFix(RUNAWAY_ONETIMER_HOOK, RUNAWAY_ONETIMER_CODE, RUNAWAY_EDITS, placeCode),
])
function runawayState(rom: Uint8Array): boolean | undefined {
  if (!RUNAWAY_AROUND.every((around) => matches(rom, around.at, around.bytes))) return undefined
  const states = runawayParts().map((part) => part.detect(rom))
  if (states.every((state) => state === false)) return false
  return states.every((state) => state === true) ? true : undefined
}

// ---------------------------------------------------- penalty shot fixes
// NHL 94's two (hacks.ts, penaltyShotFixes), at NHL '95's places, the same code:
// - The repeated penalty shot: puckshootout's .initflags ($9E64E) clears
//   BA_PS_flags ($BEF8) bits 2, 4, 5 and 6 but not 3, the penalty shot's own,
//   so a whistle that is not one of its endings sends the game back to it.
//   andi.b #$83 clears bits 2 to 6, then NOPs.
// - The ghost puck: a puck that went out of play keeps pfnc (pflags bit 2,
//   $B3C4) into the penalty shot. SetupPenaltyShot ($9ED4E) clears it, after
//   its movea.w tmsort(a2),a3 / moveq #5,d4 at $9ED52.
const PS_HOOK = { at: 0x9ed52, original: hex('366A 0022 7805') }
const PS_CODE = hex('366A 0022 7805 08B8 0002 B3C4 4E75')
const PS_EDITS = [
  {
    at: 0x9e64e,
    original: hex('08B8 0002 BEF8 08B8 0004 BEF8 08B8 0005 BEF8 08B8 0006 BEF8'),
    hacked: hex('0238 0083 BEF8 4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71 4E71'),
  },
]
const psFixes = once(() => hookedFix(PS_HOOK, PS_CODE, PS_EDITS, placeCode))

// --------------------------------------------------- organ after a pause
// NHL 94's option (hacks.ts, organResume), made for NHL '95's own sound
// driver (sound95.asm), which sequences songs on the 68000 in eight slots
// (SndSeqPtr $FFFDFE, SndSeqPos $FFFE1E, SndSeqId $FFFE3E, SndSeqWait
// $FFFE4E, SndSeqTempo $FFFE5E, SndSeqFrac $FFFE6E, SndSeqState $FFFE7E)
// and sends the Z80 each event. The pause (Pausemode, $7E36C) stops every
// song (SoundOff) and at its end reloads the Z80 program, so nothing plays
// on. The organ songs ($32-$55, PlayingSong $FFCFD8) are notes after one or
// two program changes.
// - The pause's btst #0,(sflags).w at $7E38C, the first thing after its
//   vblank wait, calls code that keeps the playing organ song's slot (its
//   pointer, position, wait, tempo, fraction and running status) at $FFF800,
//   22 bytes, where the pause is the player's (sfpz) and plays no music on
//   through it (sflags9 bit 5 clear); then the btst.
// - Its move.w (Vcount).w,(OldVcount).w at $7E4BC, after the fade back in on
//   every way out, calls code that, with the sound driver on ($FFFDFC is
//   $1234), puts the song back in its slot (or the first free one), first
//   sending the Z80 the slot's reset and the song's controllers and program
//   changes up to the kept place, as the reload lost them; then the move.
// The free RAM is in what the NHL94 Match Viewer project found unused
// ($FFDC84-$FFFC03), clear of the fighting patch and the shootouts.
const ORGAN_SAVE_HOOK = { at: 0x7e38c, original: hex('0838 0000 BEF2') }
const ORGAN_RESTORE_HOOK = { at: 0x7e4bc, original: hex('31F8 AC56 AC58') }
const ORGAN_SAVE = hex(
  '40E7 46FC 2700 48E7 E0C0 43F8 F800 32BC FFFF 0838 0000 BEF2 676A 0838 0005 BF06 6662 3238 CFD8 0C41 0032 6D58 0C41 0055 ' +
  '6E52 41F8 FE3E 7007 B258 57C8 FFFC 6644 3341 0002 7207 9240 3001 D040 3400 D442 41F8 FE3E 2370 20C0 0004 0CA9 FFFF FFFF ' +
  '0004 6720 2370 20E0 0008 3370 0010 000C 3370 0020 000E 3370 0030 0010 2370 2040 0012 3281 4CDF 0307 46DF 0838 0000 BEF2 ' +
  '4E75',
)
const ORGAN_RESTORE = hex(
  '48E7 FFF0 43F8 F800 3211 6B00 013A 32BC FFFF 0C78 1234 FDFC 6600 012C 41F8 FE3E 3401 D442 D442 0CB0 FFFF FFFF 20C0 671C ' +
  '7200 7400 0CB0 FFFF FFFF 20C0 670E 5241 5842 0C41 0008 6DEC 6000 00FC 45F8 FDFC 3F12 4252 3801 760C E76C 3004 4840 303C ' +
  '01FF 6100 00EE 2669 0004 2C29 0008 7A00 1A13 E14D 1A2B 0001 DA85 5485 7600 3E3C 0FFF BA86 6C00 0086 4A33 5800 6A04 5285 ' +
  '60F6 5285 4A33 5800 6A06 1633 5800 5285 1003 0200 00F0 0C00 0090 6610 5485 4A33 5800 6A04 5285 60F6 5285 604C 0C00 00B0 ' +
  '6620 0C33 0075 5800 6714 3004 1033 5801 4840 1033 5800 E148 1003 6100 0076 5485 6026 0C00 00C0 6706 0C00 00E0 6614 3004 ' +
  '4840 1033 5800 E148 1003 6100 0056 5285 6006 0C03 00FF 6704 51CF FF78 3002 E248 41F8 FE3E 31A9 0002 0000 21A9 0008 20E0 ' +
  '31A9 000C 0010 31A9 000E 0020 31A9 0010 0030 21A9 0012 2040 21A9 0004 20C0 31E9 0002 CFD8 349F 4CDF 0FFF 31F8 AC56 AC58 ' +
  '4E75 48E7 6000 2200 343C 7FFF 2001 4EB9 0000 B4DC 4A40 57CA FFF4 4CDF 0006 4E75',
)
// What must be as NHL '95 has it: the wait and SoundOff's call before the first, the fade wait before and the
// pause's end after the second, and SndPutZ80Cmd, which the code calls.
const ORGAN_AROUND = [
  { at: 0x7e3a0, bytes: hex('4EB9') },
  { at: 0x7e4b6, bytes: hex('4A78 B940 6AFA') },
  { at: 0x7e4c2, bytes: hex('31DF AC16 4E75') },
  { at: 0xb4dc, bytes: hex('48E7 4080') },
]
const organSave = once(() => hookedFix(ORGAN_SAVE_HOOK, ORGAN_SAVE, [], placeCode))
const organRestore = once(() => hookedFix(ORGAN_RESTORE_HOOK, ORGAN_RESTORE, [], placeCode))
function organState(rom: Uint8Array): boolean | undefined {
  if (!ORGAN_AROUND.every((around) => matches(rom, around.at, around.bytes))) return undefined
  const [save, restore] = [organSave().detect(rom), organRestore().detect(rom)]
  if (save === false && restore === false) return false
  return save === true && restore === true ? true : undefined
}

// --------------------------------------------------- replay after a goal
// NHL 94's option (hacks.ts, goalReplay), with NHL '95's own screen: after a
// normal goal the instant replay plays the last few seconds once by itself,
// then the game goes on to the face-off (docs/asm/goalreplay95.asm). A new
// press of A, B, C or Start on any pad ends it.
// - Goal's .6 btst #gmclock,(gmode).w ($8C382; penalty shot and shootout goals
//   branch past it) stops recording 10 game loops after the goal and marks it
//   at $FFF820, with the goals there will be at $FFF822; not in Practice.
// - InProgress's .exit bclr #6,(BA_PS_flags).w ($894E0), before the face-off's
//   first call and so before a period's or the game's end, plays the marked
//   goal's replay, 220 records back. The overtime options' recount
//   (OT3_RECOUNT_HOOK, $894C6-$894D5) is just before it.
// The code is the same in the original game and the WN95HL's ROMs; the replay
// pictures' places are read from ReplayMode's own instructions.
const REPLAY_MARK_HOOK = { at: 0x8c382, original: hex('0838 0000 BEF0') }
const REPLAY_PLAY_HOOK = { at: 0x894e0, original: hex('08B8 0006 BEF8') }
const REPLAY_AROUND = [
  { at: 0x8c388, bytes: hex('6600 0292 08F8 0000') }, // Goal's bne.w after the btst
  { at: 0x894d6, bytes: hex('08B8 0002 BEF0 367C B362') }, // InProgress before the second hook
  { at: 0x894e6, bytes: hex('08B8 0006 BF06') }, // and after it
  { at: 0x7a02a, bytes: hex('48E7 8080 307C B942') }, // forceblack
  { at: 0x7ebbe, bytes: hex('48E7 FFFE 4278 AC48') }, // RestoreGameScreen
  { at: 0x79902, bytes: hex('48E7 1040') }, // DoFill
  { at: 0x79ac0, bytes: hex('42B8 CAF4 48E7 C0FE') }, // DecompressGraphicsPlain
  { at: 0x8d6fc, bytes: hex('247C') }, // ReplayMode's movea.l #ReplayMap+8,a2
  { at: 0x8d70c, bytes: hex('247C') }, // and #ReplayIconMap+8,a2
  { at: 0x8db0a, bytes: hex('31FC 00F0 DB7E') }, // ShowReplayIcon
  { at: 0x8db40, bytes: hex('4EB9 0007 C810') }, // EraseReplayIcon
  { at: 0x8dbb0, bytes: hex('B9FC FFFF 0000') }, // suba4
  { at: 0x8dbe2, bytes: hex('08B8 0006 BEFA') }, // adda4
  { at: 0x8dd42, bytes: hex('48E7 E082') }, // RestoreReplayFrame
  { at: 0x8d572, bytes: hex('4A78 DBB8') }, // updatereplay's tst.w (replaydelay).w
  { at: 0xa8e6, bytes: hex('48E7 F8E0 247C FFFF') }, // SprSort
  { at: 0xa204, bytes: hex('48E7 FFFE 0838 0000 BB7E') }, // setvideo
  { at: 0x7a4b0, bytes: hex('1038 BAF4') }, // ReadJoy1-4
  { at: 0x7a4c8, bytes: hex('1038 BAF5') },
  { at: 0x7a4e0, bytes: hex('4A78 CC4A') },
  { at: 0x7a50c, bytes: hex('4A78 CC4A') },
]
const replayMark = once(() => hookedFix(REPLAY_MARK_HOOK, GOAL_REPLAY95_MARK, [], placeCode))
const replayPlay = once(() => hookedFix(REPLAY_PLAY_HOOK, GOAL_REPLAY95_PLAY, [], placeCode))
function replayState(rom: Uint8Array): boolean | undefined {
  if (!REPLAY_AROUND.every((around) => matches(rom, around.at, around.bytes))) return undefined
  const [mark, play] = [replayMark().detect(rom), replayPlay().detect(rom)]
  return mark === play ? mark : undefined
}

// ------------------------------------------------------- rocket pass fix
// passtoa0 ($847BA here; input95.asm) works out when a pass meets its
// receiver in whole eighths of a second, rounding toward zero, as NHL 94's
// does, so it has NHL 94's rocket pass (hacks.ts, the rocket pass fix). NHL
// '95 adds one thing after the time is found: with GameFlags ($BF08) bit 1 set
// (the slow, flat pass) the time is four times as long, and a lift of 12 or
// more is cleared. NHL 94's fix, Match Viewer's, goes in as it is up to the
// lift ($00-$47 of its code, which works the time out in 64ths of a second);
// the end is NHL '95's, the same steps on the 64ths: four times as long with
// the flag, the lift in whole eighths (12 at most, cleared with the flag), at
// NHL '95's puckvz ($B38E). Then the receiver's wait. It is a signed byte,
// which asspassrec counts down with bpl, so a wait over 127 is taken as over
// already and the receiver goes back to their own play. The original's wait
// passes 127 only on passes over about 2.3 s; with the slow pass's four times
// and the exact time, from about half a second. Match Viewer played three
// ways: with no cap fewer slow passes were caught (original game 64 against 75,
// WN95HL 88 against 91); capped at 127 the original game caught 100, but the
// WN95HL's ROM 77, its receivers standing still up to 2.1 s and leaving before
// a slow puck came, where uncapped they gave up and their own play often took
// them to it. So the wait is the original's (the 64ths' whole eighths x 8 - 10,
// four times with the flag) where that is over 127, the receiver giving up as
// in the original, and otherwise the exact one, at most 127. The hook takes the 74 bytes from the time's loop to .5 ($84804);
// after it the wait comes from the code in d0 (.5's move.w d2,d0 / asl.w
// #3,d0 / subi.w #10,d0 become NOPs), the puck's no-touch time is it less 6
// as before, and as in NHL 94 where they will be is / 16 (asr.l #4 for #1) and
// the speed / 15 t (mulu.w #$F, for #$78).
const ROCKET_HOOK = {
  at: 0x847ba,
  original: hex(
    '3400 4440 9444 48C2 85C5 5ACB FFF4 6600 0004 5242 B47C 0018 6300 0004 7418 0838 0001 BF08 6700 0004 E542 11C2 B38E ' +
      'B47C 000C 6D00 0016 11FC 000C B38E 0838 0001 BF08 6700 0006 4278 B38E',
  ),
}
const ROCKET_CODE = Uint8Array.from([
  ...PASS_CODE.subarray(0, 0x48),
  // d1 the time as the original has it, the 64ths' whole eighths; then the slow pass's four times on both.
  ...hex('3202 E649 0838 0001 BF08 6704 E542 E541'),
  // The lift, as NHL '95 makes it.
  ...hex('3002 E648 11C0 B38E B07C 000C 6D12 11FC 000C B38E 0838 0001 BF08 6704 4278 B38E'),
  // $78, where both lift paths end: the wait in d0. The original's (eighths x 8 - 10) where that is over 127,
  // so the receiver gives up as they would there; otherwise the exact one (64ths - 10), at most 127.
  ...hex('E741 0441 000A B27C 007F 6E10 3002 0440 000A B07C 007F 6F02 707F 4E75 3001 4E75'),
])
const ROCKET_EDITS = [
  // The wait is in d0 from the code above.
  { at: 0x84804, original: hex('3002 E740 0440 000A'), hacked: hex('4E71 4E71 4E71 4E71') },
  { at: 0x8481c, original: hex('E280'), hacked: hex('E880') },
  { at: 0x8482c, original: hex('E281'), hacked: hex('E881') },
  { at: 0x8483a, original: hex('C4FC 0078'), hacked: hex('C4FC 000F') },
]

// ------------------------------------------------------------- pass fix
// The NHL94 Match Viewer project's reading of NHL '95's code. vtoa ($7C586)
// turns the pad's direction into one of the eight ways a pass can go. NHL
// '95's version scales one of the two axes differently from NHL 94's
// (lsr.w #1,d0 at $7C5B8), so the eight ways are not split as NHL 94 splits
// them: Match Viewer measured 26 degrees round left and right where NHL 94
// has 63. asl.w #2,d0 in its place gives NHL 94's directions. vtoa has 36
// callers, and the change is to all of them; Match Viewer played it on the
// WN95HL's ROM.

// vtoa, from its movem to the instruction before the one changed: the same in
// the original game and the WN95HL's ROMs.
const VTOA_AT = 0x7c586
const VTOA = hex('48E7 2080 3400 8441 6700 0046 4242 4A40 6A00 0008 4440 08C2 0000 4A41 6A00 0008 4441 08C2 0001 E341 B041 6200 0006 08C2 0002')
const PASS_AT = 0x7c5b8
const ORIGINAL = hex('E248') // lsr.w #1,d0
const FIXED = hex('E548') // asl.w #2,d0
// After it: cmp.w d0,d1 / bhi.w +6 / bset #3,d2.
const AFTER = hex('B240 6200 0006 08C2 0003')

const matches = (rom: Uint8Array, at: number, bytes: Uint8Array) => at + bytes.length <= rom.length && bytes.every((b, i) => rom[at + i] === b)

function passFixState(rom: Uint8Array): boolean | undefined {
  if (!matches(rom, VTOA_AT, VTOA) || !matches(rom, PASS_AT + 2, AFTER)) return undefined
  if (matches(rom, PASS_AT, FIXED)) return true
  return matches(rom, PASS_AT, ORIGINAL) ? false : undefined
}

// ---------------------------------------------------------------- fighting
// Vancecookcobxin's fighting patch (nhl95fightdata.ts, FIGHTING_ROM_PATCH.md): EA's unused
// fight frames brought back with the NHL 2026 - 94 Edition's fight engine, and a
// Fighting row on the Game Setup screen (Off, On, On - Arcade Mode; On at
// power-on), its setting at $FFCC63 and its engine's RAM at $FFE800. Its code
// and tables must be at $1E0000 (its jumps and pointers are to there), free
// in the original game, the 34-team ROM and the WN95HL's. Its thirteen hooks
// are changed only where all are the original game's or all the patch's. The
// Game Setup screen's choice counts and row labels are copied into its tables
// from the ROM's own, as the patch's build does.
const FIGHT_HOOKS = FIGHT95_HOOKS.map((h) => ({ at: h.at, original: hex(h.original), patched: hex(h.patched) }))
const FIGHT_CODE = hex(FIGHT95_BLOCK)
const FIGHT_END = FIGHT95_AT + FIGHT_CODE.length
const SETUP_CHOICES = 0x85eaa
const SETUP_LABELS = 0x86be8
const SETUP_ROWS = 8
const SETUP_LABEL_BYTES = 16

// Match Viewer's fix to the patch: its willingness test builds the opponent's
// hits term in d1 (-2 x their hits) and then calls the routine at $1E04D2 for
// the 8 or 16 by period length, which loads the period length into d1 and so
// overwrites it: on 5- and 10-minute periods no fight could ever start, on
// 20-minute ones hits played no part. That routine uses d2 instead, which
// neither of its callers has live there.
const FIGHT_FIX = [
  { at: 0x1e04d2, original: hex('3238'), fixed: hex('3438') }, // move.w (PeriodLength).w,d1 -> d2
  { at: 0x1e04d6, original: hex('0C41'), fixed: hex('0C42') }, // cmpi.w #$4B0,d1 -> d2
  { at: 0x1e04e0, original: hex('0C41'), fixed: hex('0C42') }, // cmpi.w #$1A4,d1 -> d2
  { at: 0x1e04ea, original: hex('0C41'), fixed: hex('0C42') }, // cmpi.w #$78,d1 -> d2
]

// setup_defaults ($1E0E2E): jsr the game's own defaults, then move.w #1,($FFCC62).w, the Fighting row On at
// power-on. The row's choices are 0 Off, 1 On, 2 On - Arcade Mode; the two start options make it #0 or #2.
const FIGHT_START_AT = 0x1e0e36
type FightStart = 0 | 1 | 2
const FIGHT_STARTS: FightStart[] = [1, 0, 2]

function fightCode(rom: Uint8Array, fixed = true, start: FightStart = 1): Uint8Array {
  const code = FIGHT_CODE.slice()
  code.set(rom.subarray(SETUP_CHOICES, SETUP_CHOICES + SETUP_ROWS), FIGHT95_CHOICES_AT - FIGHT95_AT)
  code.set(rom.subarray(SETUP_LABELS, SETUP_LABELS + SETUP_ROWS * SETUP_LABEL_BYTES), FIGHT95_LABELS_AT - FIGHT95_AT)
  if (fixed) for (const f of FIGHT_FIX) code.set(f.fixed, f.at - FIGHT95_AT)
  code.set([0, start], FIGHT_START_AT - FIGHT95_AT)
  return code
}

const fightHooked = (rom: Uint8Array) => FIGHT_HOOKS.every((h) => matches(rom, h.at, h.patched))

// The patch as it came, without Match Viewer's fix (a ROM made with its own IPS): on, and replaced by the fixed
// one whenever the hacks are applied.
const fightUnfixed = (rom: Uint8Array) => rom.length >= FIGHT_END && fightHooked(rom) && matches(rom, FIGHT95_AT, fightCode(rom, false))

// Fighting: not in the ROM (null), or in it with the Fighting row starting at 0, 1 or 2.
function fightMode(rom: Uint8Array): FightStart | null | undefined {
  if (rom.length < FIGHT_END) return undefined
  if (FIGHT_HOOKS.every((h) => matches(rom, h.at, h.original))) return null
  if (!fightHooked(rom)) return undefined
  if (fightUnfixed(rom)) return 1
  // The fixed code, built once: all of it as the ROM's but the start setting's word, which says which it is.
  const code = fightCode(rom)
  const word = FIGHT_START_AT - FIGHT95_AT
  // Fight momentum's jsr in place of the knockout's move.w #$FFFF,$44(a3) is not the patch's own: skipped here.
  // (Without it, a range before the code: -1 left its first bytes unchecked, the review of 2026-12-22.)
  const winner = momentumWinnerHooked(rom) ? FIGHT95_WINNER_AT - FIGHT95_AT : -MOMENTUM_WINNER95.length
  // And one fight a game's jsrs in place of its two, and the branches or the jsr of instigator penalties.
  const once = onceHookedPlaces95(rom).map((site) => site.at - FIGHT95_AT)
  const branches = INSTIGATOR_SITES95.filter((site) => matches(rom, site.at, site.hacked)).map((site) => site.at - FIGHT95_AT)
  const after = instigatorAfter95(rom) ? INSTIGATOR_AT95 - FIGHT95_AT : -INSTIGATOR_TEST95.length
  const skip = (i: number) =>
    i === word ||
    i === word + 1 ||
    (i >= winner && i < winner + MOMENTUM_WINNER95.length) ||
    once.some((at) => i >= at && i < at + 6) ||
    branches.some((at) => i >= at && i < at + 4) ||
    (i >= after && i < after + INSTIGATOR_TEST95.length)
  if (!code.every((byte, i) => skip(i) || rom[FIGHT95_AT + i] === byte)) return undefined
  const start = (rom[FIGHT_START_AT] << 8) | rom[FIGHT_START_AT + 1]
  return FIGHT_STARTS.find((s) => s === start)
}

// The choices from fightMode: fighting in, or (with `start`) in with that start setting.
function fightIs(mode: FightStart | null | undefined, start?: FightStart): boolean | undefined {
  if (mode === undefined) return undefined
  return start === undefined ? mode !== null : mode === start
}

function removeFight(rom: Uint8Array) {
  if (fightIs(fightMode(rom)) !== true) return
  for (const h of FIGHT_HOOKS) rom.set(h.original, h.at)
  rom.fill(0xff, FIGHT95_AT, FIGHT_END)
}

function applyFight(rom: Uint8Array, on: boolean, start: FightStart) {
  if (!on) return
  for (let at = FIGHT95_AT; at < FIGHT_END; at++) {
    if (rom[at] !== 0xff) throw new Error('Fighting needs a part of the ROM that this ROM already uses for something else, so it cannot be added.')
  }
  rom.set(fightCode(rom, true, start), FIGHT95_AT)
  for (const h of FIGHT_HOOKS) rom.set(h.patched, h.at)
}

// ---------------------------------------------------------- fight momentum
// NHL 94's (hacks.ts, fightMomentum) with fighting: the team whose fighter
// wins a fight gets +2 Agility and +2 Speed for its skaters (not the goalie)
// for 90 seconds of the game clock. NHL '95's playeracc has no crowd boost
// (NHL 94's +2 at $10C02 / $10C86 is gone), so the two go where it reads the
// ratings: add.b legstr(a3),d2 / asr.w #1,d2 at $8C0C2 (the agility, before
// it is halved: +2 Agility is +1 to the acceleration term, as NHL 94's crowd
// boost) and clr.w d2 / move.b legspd(a3),d2 at $8C120 (the speed, kept at
// most 31: past it the MaxSpeed index, (speed / 2) x 4 masked with $3F,
// wraps to the slowest; 30 and 31 are the same speed, so no one is slowed).
// Each becomes a jsr to code doing the same, and 2 more for a skater of the
// boosted team while the timer runs and the clock runs (gmode $BEF0 bit 0
// clear). The winner: in Vancecookcobxin's fight engine (nhl95fightdata.ts)
// the knockout, where the punched fighter's health goes below 0, finds the
// puncher (a3) in the penalty list to mark them Fighting *, then does
// move.w #$FFFF,$44(a3) at $1E0980 (FIGHT95_WINNER_AT, the twin of NHL 94's
// .FightFall move): the only place a fight gets its winner. That becomes a
// jsr that keeps the winner's team bit (pflags $62 bit 6, $00 home / $40
// visitors) at $FFF750, sets the timer at $FFF752 to 90 and does the move.
// fightMode skips those 6 bytes when they are this jsr. updatepentime's jsr
// updatePPTeamTime at $89578 runs once a game second and never while the
// clock is stopped, so a jsr there counts the timer down and jumps on to it.
// StartGame's clr.w (gsp).w / clr.w (ChkCnt).w at $9CA8 (after giveaways'
// $9CA0) also clears both words. A second fight hands the boost to its
// winner's team and starts the 90 seconds again; the timer carries over
// intermissions. RAM $FFF750-$FFF753, between the injury counts ($FFF700-
// $FFF73F) and the organ's $FFF800, in the range Match Viewer found unused
// ($FFDC84-$FFFC03). The same bytes in NHL_95, W18 and W18p.
const FIGHT95_WINNER_AT = 0x1e0980
const MOMENTUM_WINNER95 = hex('377C FFFF 0044')
const MOMENTUM_AGILITY95: Hook = { at: 0x8c0c2, original: hex('D42B 0068 E242') }
const MOMENTUM_SPEED95: Hook = { at: 0x8c120, original: hex('4242 142B 0069') }
const MOMENTUM_TICK_AT95 = 0x89578
const MOMENTUM_CLEAR95: Hook = { at: 0x9ca8, original: hex('4278 C020 4278 C028') }
const MOMENTUM_AROUND95 = [
  { at: 0x8c0be, bytes: hex('0642 0060') }, // addi.w #$60,d2
  { at: 0x8c0c8, bytes: hex('C1C2 C3C2') }, // muls.w d2,d0 / muls.w d2,d1
  { at: 0x8c11c, bytes: hex('303C 1000') }, // move.w #$1000,d0
  { at: 0x8c126, bytes: hex('31C2 BB14 E24A') }, // move.w d2,(TempRawSpd).w / lsr.w #1,d2
  { at: 0x8956c, bytes: hex('08F8 0006 BEF6 4EB9 0008 AB7E') }, // bset #sf3icetime,(sflags3).w / jsr chkatop
  { at: 0x8957e, bytes: hex('347C C288') }, // movea.w #tmstruct,a2
]
const MOMENTUM_ENTRIES95 = { agility: 0x34, speed: 0x44, tick: 0x5e, clear: 0x6e, winner: 0x80 }
const momentumCode95 = (tickTarget: number) =>
  hex(
    [
      // +0, on: Z set when a3 gets the boost (d3 kept): the timer running, the clock too, a skater, the team's bit.
      '48E7 1000 4A78 F752 6720 0838 0000 BEF0 6618 4A6B 0034 6712 162B 0062 0203 0040 B638 F750 4CDF 0008 4E75',
      '4CDF 0008 023C 00FB 4E75',
      // +$34, agility: add.b legstr(a3),d2 / bsr.w +0 / bne.s / addq.b #2,d2 / asr.w #1,d2
      'D42B 0068 6100 FFC6 6602 5402 E242 4E75',
      // +$44, speed: clr.w d2 / move.b legspd(a3),d2 / bsr.w +0 / bne.s / addq.b #2,d2, at most 31
      '4242 142B 0069 6100 FFB4 660C 5402 B43C 001F 6F04 143C 001F 4E75',
      // +$5E, tick, then on to updatePPTeamTime
      `4A78 F752 6704 5378 F752 4EF9 ${tickTarget.toString(16).padStart(8, '0')}`,
      // +$6E, cleared at the game's start, after StartGame's own two
      '4278 C020 4278 C028 4278 F750 4278 F752 4E75',
      // +$80, the winner a3
      '11EB 0062 F750 0238 0040 F750 31FC 005A F752 377C FFFF 0044 4E75',
    ].join(' '),
  )
const MOMENTUM_LENGTH95 = 0x9a
// Where the momentum code is (from the tick's jsr), if it is there.
function momentumBase95(rom: Uint8Array): number | null {
  if (readU16(rom, MOMENTUM_TICK_AT95) !== OP_JSR) return null
  const base = readU32(rom, MOMENTUM_TICK_AT95 + 2) - MOMENTUM_ENTRIES95.tick
  if (base < 0 || base + MOMENTUM_LENGTH95 > rom.length) return null
  const tickTarget = readU32(rom, base + MOMENTUM_ENTRIES95.tick + 12)
  return matches(rom, base, momentumCode95(tickTarget)) ? base : null
}
// Whether the knockout's move is momentum's jsr.
function momentumWinnerHooked(rom: Uint8Array): boolean {
  if (rom.length < FIGHT95_WINNER_AT + 6 || readU16(rom, FIGHT95_WINNER_AT) !== OP_JSR) return false
  const base = momentumBase95(rom)
  return base !== null && readU32(rom, FIGHT95_WINNER_AT + 2) === base + MOMENTUM_ENTRIES95.winner
}
const momentumOriginal95 = (rom: Uint8Array) =>
  readU16(rom, MOMENTUM_TICK_AT95) === OP_JSR &&
  [MOMENTUM_AGILITY95, MOMENTUM_SPEED95, MOMENTUM_CLEAR95].every((h) => matches(rom, h.at, h.original)) &&
  momentumBase95(rom) === null
const fightMomentum95: Part<boolean> = {
  detect(rom) {
    if (!MOMENTUM_AROUND95.every((each) => matches(rom, each.at, each.bytes))) return undefined
    const base = momentumBase95(rom)
    if (base === null) return momentumOriginal95(rom) ? false : undefined
    const hooks = (
      [
        [MOMENTUM_AGILITY95, MOMENTUM_ENTRIES95.agility],
        [MOMENTUM_SPEED95, MOMENTUM_ENTRIES95.speed],
        [MOMENTUM_CLEAR95, MOMENTUM_ENTRIES95.clear],
      ] as const
    ).every(([hook, entry]) => hookTarget(rom, hook) === base + entry)
    return hooks && momentumWinnerHooked(rom) ? true : undefined
  },
  remove(rom) {
    const base = momentumBase95(rom)
    if (base === null) return
    const tickTarget = readU32(rom, base + MOMENTUM_ENTRIES95.tick + 12)
    if (momentumWinnerHooked(rom)) rom.set(MOMENTUM_WINNER95, FIGHT95_WINNER_AT)
    for (const h of [MOMENTUM_AGILITY95, MOMENTUM_SPEED95, MOMENTUM_CLEAR95]) if (hookTarget(rom, h) !== null) rom.set(h.original, h.at)
    writeU32(rom, MOMENTUM_TICK_AT95 + 2, tickTarget)
    erase(rom, base, MOMENTUM_LENGTH95)
  },
  // After fighting, whose code the winner hook goes into.
  apply(work, value) {
    if (!value) return
    const fights = fightMode(work.rom)
    if (fights === null || fights === undefined || !matches(work.rom, FIGHT95_WINNER_AT, MOMENTUM_WINNER95)) throw new Error('Fight momentum needs Fighting on.')
    if (!momentumOriginal95(work.rom)) throw new Error("Fight momentum needs the game's skating and penalty clock code as the original game has it.")
    const tickTarget = readU32(work.rom, MOMENTUM_TICK_AT95 + 2)
    const base = placeCode(work, momentumCode95(tickTarget))
    writeHook(work.rom, MOMENTUM_AGILITY95, base + MOMENTUM_ENTRIES95.agility)
    writeHook(work.rom, MOMENTUM_SPEED95, base + MOMENTUM_ENTRIES95.speed)
    writeHook(work.rom, MOMENTUM_CLEAR95, base + MOMENTUM_ENTRIES95.clear)
    writeU32(work.rom, MOMENTUM_TICK_AT95 + 2, base + MOMENTUM_ENTRIES95.tick)
    writeU16(work.rom, FIGHT95_WINNER_AT, OP_JSR)
    writeU32(work.rom, FIGHT95_WINNER_AT + 2, base + MOMENTUM_ENTRIES95.winner)
  },
}

// --------------------------------------------------------- one fight a game
// NHL 94's (hacks.ts, fightOnce) with fighting: a player who has fought cannot
// start another fight that game. In Vancecookcobxin's fight engine the hook
// at $7AC92 jsrs $1E02DA, which pushes every register and, for a pair in the
// player records ($FFAC62, $80 each), copies it to a4 / a5 and calls the check
// at $1E031E. Its exit tests all go to the rts at $1E04C0, the last the puck at
// a faceoff ($1E03A0); then moveq #0,d0 / bsr.w $1E04D2 (FIGHT95_ONCE_TEST_AT)
// starts the willingness test, run both ways; at $1E03E8 the fight is on, and
// its addi.w #$3E8,(crowdlevel).w at $1E03EC (FIGHT95_ONCE_MARK_AT) is the
// next place with room for a jsr. The first becomes a jsr to code that, when
// a4 or a5 has fought, drops its return and returns from the check (no fight,
// no fighting majors; the hit and any penalty for it stay), else does the
// moveq and jumps on to $1E04D2; the second a jsr that marks a4 and a5, then
// does the addi. The marks: a bit a roster place, roster index $66(aN), the
// home team's in $FFF754-$FFF757, the visitors' (pflags $62 bit 6 set) in
// $FFF758-$FFF75B, past fight momentum's $FFF750-$FFF753 and before the organ's
// $FFF800. Cleared at each game's start: StartGame's jsr at $9CB6 (jsr $67938
// in the original game) goes to code that clears them and jumps on to its
// target ($9CA0 to $9CB0 are giveaways', momentum's and blocked shots').
// fightMode skips the two places when they are these jsrs.
const FIGHT95_ONCE_TEST_AT = 0x1e03a4
const FIGHT95_ONCE_MARK_AT = 0x1e03ec
const ONCE_CLEAR_AT95 = 0x9cb6
const ONCE_TEST95 = hex('7000 6100 012A') // moveq #0,d0 / bsr.w $1E04D2
const ONCE_MARK95 = hex('0678 03E8 B4B4') // addi.w #$3E8,(crowdlevel).w
const ONCE_ENTRIES95 = { test: 0, mark: 0x1c, clear: 0x4e }
const ONCE_LENGTH95 = 0x5c
const onceCode95 = (clearTarget: number) =>
  hex(
    [
      // +0 test: a4, then a5; neither has fought: the moveq, on to $1E04D2; one has: out of the check
      '204C 612C 0110 6610 204D 6124 0110 6608 7000 4EF9 001E 04D2',
      '588F 4E75',
      // +$1C mark: a4 and a5, then the addi
      '204C 6110 01D0 204D 610A 01D0 0678 03E8 B4B4 4E75',
      // +$30 a0 = the player: d0 = their bit (roster index, +32 for the visitors), a0 = its byte
      '7000 1028 0066 0828 0006 0062 6704 0640 0020 3200 E649 41F8 F754 D0C1 4E75',
      // +$4E clear at the game's start, then on to the jsr's own target
      `42B8 F754 42B8 F758 4EF9 ${clearTarget.toString(16).padStart(8, '0')}`,
    ].join(' '),
  )
function onceBase95(rom: Uint8Array): number | null {
  if (readU16(rom, ONCE_CLEAR_AT95) !== OP_JSR) return null
  const base = readU32(rom, ONCE_CLEAR_AT95 + 2) - ONCE_ENTRIES95.clear
  if (base < 0 || base + ONCE_LENGTH95 > rom.length) return null
  return matches(rom, base, onceCode95(readU32(rom, base + ONCE_LENGTH95 - 4))) ? base : null
}
const onceHooked95 = (rom: Uint8Array, at: number, target: number) => at + 6 <= rom.length && readU16(rom, at) === OP_JSR && readU32(rom, at + 2) === target
const ONCE_SITES95 = [
  { at: FIGHT95_ONCE_TEST_AT, entry: ONCE_ENTRIES95.test, original: ONCE_TEST95 },
  { at: FIGHT95_ONCE_MARK_AT, entry: ONCE_ENTRIES95.mark, original: ONCE_MARK95 },
]
// The fight block's places the one fight code hooks, where they are its jsrs.
function onceHookedPlaces95(rom: Uint8Array): typeof ONCE_SITES95 {
  const base = onceBase95(rom)
  return base === null ? [] : ONCE_SITES95.filter((site) => onceHooked95(rom, site.at, base + site.entry))
}
const fightOnce95: Part<boolean> = {
  detect(rom) {
    const base = onceBase95(rom)
    if (base === null) {
      const fights = fightMode(rom)
      const plain = fights === null || ONCE_SITES95.every((site) => matches(rom, site.at, site.original))
      return readU16(rom, ONCE_CLEAR_AT95) === OP_JSR && fights !== undefined && plain ? false : undefined
    }
    return onceHookedPlaces95(rom).length === ONCE_SITES95.length ? true : undefined
  },
  remove(rom) {
    const base = onceBase95(rom)
    if (base === null) return
    for (const site of onceHookedPlaces95(rom)) rom.set(site.original, site.at)
    writeU32(rom, ONCE_CLEAR_AT95 + 2, readU32(rom, base + ONCE_LENGTH95 - 4))
    erase(rom, base, ONCE_LENGTH95)
  },
  // After fighting, whose code its two hooks go into.
  apply(work, value) {
    if (!value) return
    const fights = fightMode(work.rom)
    if (fights === null || fights === undefined) throw new Error('One fight a game needs Fighting on.')
    if (!ONCE_SITES95.every((site) => matches(work.rom, site.at, site.original)) || readU16(work.rom, ONCE_CLEAR_AT95) !== OP_JSR) {
      throw new Error("One fight a game needs the fighting code and the game's start as NOSE4Web puts them in.")
    }
    const base = placeCode(work, onceCode95(readU32(work.rom, ONCE_CLEAR_AT95 + 2)))
    writeU32(work.rom, ONCE_CLEAR_AT95 + 2, base + ONCE_ENTRIES95.clear)
    for (const site of ONCE_SITES95) {
      writeU16(work.rom, site.at, OP_JSR)
      writeU32(work.rom, site.at + 2, base + site.entry)
    }
  },
}

// ------------------------------------------------------ late checks start fights
// NHL 94's (hacks.ts, lateCheckFights) with fighting: the second late check (after the whistle) by the same checker on
// the same opponent in one stoppage starts a fight between them. NHL '95's CCStart (a3 the checker, a2 the one hit) has
// no clock test of its own; a check that connects (a3 in SPAburst2) reaches .nofight, $7AD8E, once, and its first three
// instructions (move.w (a2),d0 / sub.w (a3),d0 / move.w Ypos(a2),d1) become a jsr and a nop. The code does them, and
// with the clock stopped (gmode $BEF0 bit 0) counts the check first, unless: the Fighting row is Off ($CC63), the game
// is over or a highlight plays (gmode bits 6 and 4), it is past period 3 (gsp $C020), a shootout (gmode2 $BF00 bit 0), a
// penalty shot on or given (BA_PS_flags $BEF8 bits 2 and 3), the box scene (sflags $BEF2 bit 7), practice (sflags9 $BF06
// bit 7), a fight on (the puck's flag, $B3C5), the puck on neither pucknorm (1) nor puckunflip (5; NHL '95 numbers them
// its own way, and a faceoff is 3 and 4), either a goalie (position 0 or less), or either fighting or penalized ($63
// bits 0 and 4). The count is NHL 94's: 8 entries of 3 bytes (checker, the one hit, 1), each the roster index ($66)
// with the team bit, at $FFF75C-$FFF773, and the next entry to replace at $FFF774: past one fight a game's
// $FFF754-$FFF75B and before the organ's $FFF800, in the range Match Viewer found unused ($FFDC84-$FFFC03). A pair
// already there starts the fight by the patch's own code, as its check at $1E031E does past its tests: one fight a
// game's test if its jsr is at $1E03A4 (read while the game runs, so the two go in either order), both fight bits and
// the instigator roll for the checker's team ($1E054E), then the fight ($1E03DE: the majors by AddPenalty2, which works
// with the clock stopped; checkfornewpen then starts the penalty's countdown again). With the fight on, the code drops
// its return and leaves CCStart, so no check animation or fall overrides it. Cleared at each faceoff's drop
// (Endfaceoff's bclr #gmclock,(gmode).w, $88C68) and each period's start (StartPer's clr.w (fox).w / clr.w (foy).w,
// $9E04). The same bytes in NHL_95, W18 and W18p.
const LATE_HOOK95: Hook = { at: 0x7ad8e, original: hex('3012 9053 322A 0014') }
const LATE_DROP95: Hook = { at: 0x88c68, original: hex('08B8 0000 BEF0') }
const LATE_PERIOD95: Hook = { at: 0x9e04, original: hex('4278 BB9A 4278 BB9C') }
const LATE_AROUND95 = [
  { at: 0x7ad82, bytes: hex('0C6B 11AE 0058 6700 0004 4E75') }, // cmpi.w #SPAburst2,SPA(a3) / beq.w .nofight / rts
  { at: 0x7ad96, bytes: hex('926B 0014 6100') }, // sub.w Ypos(a3),d1 / bsr.w vtoa
  { at: 0x88c62, bytes: hex('08B8 0002 BEF4') }, // bclr #sf2drec,(sflags2).w
  { at: 0x9e00, bytes: hex('367C B362') }, // movea.w #puckx,a3
]
const LATE_ENTRIES95 = { check: 0, drop: 0x162, period: 0x16c }
// The pflags2 bits that keep a player out: fighting (0), unavailable (2: injured, as setInjuryType marks them, or going
// to or from the bench or the box) and has caused a penalty (4). The first version (4 December 2026) left out bit 2, so
// a player lying injured after the whistle could be checked into a fight, as NHL 94's first did (hacks.ts, LATE_MASK):
// recognised, and replaced when the hacks are next applied.
const lateCheckCode95 = (mask: number) => hex(
  [
    // +0 the clock running: on to .do (+$82); else d0-d2/a0 kept
    '0838 0000 BEF0 677A 48E7 E080',
    // +$C the tests: each branch to .out (+$7E)
    '4A38 CC63 676C 7050 C038 BEF0 6664 0C78 0002 C020 6E5C 0838 0000 BF00 6654',
    '700C C038 BEF8 664C 0838 0007 BEF2 6644 0838 0007 BF06 663C 0838 0000 B3C5 6634',
    `4A6B 0034 6F2E 4A6A 0034 6F28 70${word(mask).slice(2)} C02B 0063 6620 70${word(mask).slice(2)} C02A 0063 6618`,
    // +$66 the puck's assignment: pucknorm or puckunflip on to .count (+$8C)
    '41F8 B362 3028 0036 1030 0038 0C00 0001 6714 0C00 0005 670E',
    // +$7E .out, then +$82 .do, the three instructions
    '4CDF 0107',
    '3012 9053 322A 0014 4E75',
    // +$8C .count: d1 = the checker, d2 = the one hit
    '122B 0062 0201 0040 822B 0066 142A 0062 0202 0040 842A 0066',
    // +$A4 the pair among the 8 entries: on to .again (+$F6)
    '41F8 F75C 7007 4A28 0002 670A B210 6606 B428 0001 673C 5648 51C8 FFEC',
    // +$C0 a new pair: the first free entry, or the next in turn
    '41F8 F75C 7007 4A28 0002 6720 5648 51C8 FFF6',
    '7000 1038 F774 41F8 F75C D0C0 5600 0C00 0018 6502 7000 11C0 F774',
    // +$EC .put, then on to .out
    '10C1 10C2 10BC 0001 6088',
    // +$F6 .again: the entry freed, the fight started (.start, +$122) with every register kept; no fight (one of them
    // has fought): the three instructions; a fight: out of CCStart
    '4228 0002 4CDF 0107 48E7 FFFE 284B 2A4A 611A 4CDF 7FFF 082B 0000 0063 660A 3012 9053 322A 0014 4E75',
    '588F 4E75',
    // +$122 .start (a4 the checker, a5 the one hit): one fight a game's test if it is in, then the patch's own start
    '0C79 4EB9 001E 03A4 6608 2079 001E 03A6 4E90',
    '244C 264D 4EB9 001E 054E 4EF9 001E 03DE',
    // +$144 .clear: $FFF75C-$FFF777
    '42B8 F75C 42B8 F760 42B8 F764 42B8 F768 42B8 F76C 42B8 F770 42B8 F774 4E75',
    // +$162 at the drop, +$16C at the period's start: cleared, then what was there
    '61E0 08B8 0000 BEF0 4E75',
    '61D6 4278 BB9A 4278 BB9C 4E75',
  ].join(' '),
)
// For the tests, which run it.
export const LATE_CHECK_CODE95 = lateCheckCode95(0x15)
const LATE_CHECK_CODE95_FIRST = lateCheckCode95(0x11)
const LATE_SITES95 = [
  { hook: LATE_HOOK95, entry: LATE_ENTRIES95.check },
  { hook: LATE_DROP95, entry: LATE_ENTRIES95.drop },
  { hook: LATE_PERIOD95, entry: LATE_ENTRIES95.period },
]
// Where the code is, either version.
function lateFound95(rom: Uint8Array): { base: number; first: boolean } | null {
  const base = hookTarget(rom, LATE_HOOK95)
  if (base === null) return null
  if (matches(rom, base, LATE_CHECK_CODE95)) return { base, first: false }
  return matches(rom, base, LATE_CHECK_CODE95_FIRST) ? { base, first: true } : null
}
const lateBase95 = (rom: Uint8Array): number | null => lateFound95(rom)?.base ?? null
// Whether this ROM has the first version: late checks read as on, and the current one goes in when the hacks are applied.
export const nhl95LateCheckFightsOutdated = (rom: Uint8Array): boolean => lateFound95(rom)?.first === true && lateCheckFights95.detect(rom) === true
const lateCheckFights95: Part<boolean> = {
  detect(rom) {
    if (!LATE_AROUND95.every((each) => matches(rom, each.at, each.bytes))) return undefined
    const base = lateBase95(rom)
    if (base === null) return LATE_SITES95.every(({ hook }) => matches(rom, hook.at, hook.original)) ? false : undefined
    return LATE_SITES95.every(({ hook, entry }) => hookTarget(rom, hook) === base + entry) ? true : undefined
  },
  remove(rom) {
    const base = lateBase95(rom)
    if (base === null) return
    for (const { hook, entry } of LATE_SITES95) if (hookTarget(rom, hook) === base + entry) rom.set(hook.original, hook.at)
    erase(rom, base, LATE_CHECK_CODE95.length)
  },
  // After fighting, whose code it calls.
  apply(work, value) {
    if (!value) return
    if (!fightIs(fightMode(work.rom))) throw new Error('Late checks start fights needs Fighting on.')
    if (lateCheckFights95.detect(work.rom) !== false) throw new Error("Late checks start fights needs the game's checks, faceoffs and period starts as the original game has them.")
    const base = placeCode(work, LATE_CHECK_CODE95)
    for (const { hook, entry } of LATE_SITES95) writeHook(work.rom, hook, base + entry)
  },
}

// ------------------------------------------------------ instigator penalties
// As NHL 94's (hacks.ts, instigator), with the fighting patch: its willingness test ($1E04F4) gives a minor ($2A, Fight
// Instigator) to the first teammate on the ice who can take it of the fighter who started it, once both are fighting:
// tst.w (OptPen).w / beq.w out, then 1 time in 4 by the HV counter's low bits (andi.w #3,d0 / bne.w out). Never: the
// beq.w becomes bra.w. In every fight: the bne.w becomes two nops. The patch's own fights start in play only, so the
// three by the clock are for late checks' fights (above): the tst.w and beq.w become a jsr and a nop to NHL 94's code,
// which with no penalties goes out ($1E05BC), and by gmode's bit 0 (the clock stopped) out, back to the roll or past it
// ($1E0574). fightMode skips the branches and the jsr when they are these.
const INSTIGATOR_AT95 = 0x1e055e
const INSTIGATOR_TEST95 = hex('4A78 CC5A 6700 0058')
const INSTIGATOR_SITES95 = [
  { at: 0x1e0562, choice: 'never', original: hex('6700 0058'), hacked: hex('6000 0058') },
  { at: 0x1e0570, choice: 'always', original: hex('6600 004A'), hacked: hex('4E71 4E71') },
] as const
const INSTIGATOR_CODES95 = {
  late: hex('4A78 CC5A 670A 0838 0000 BEF0 6702 4E75 588F 4EF9 001E 05BC'),
  lateAlways: hex('4A78 CC5A 6710 0838 0000 BEF0 6708 588F 4EF9 001E 0574 588F 4EF9 001E 05BC'),
  lateAlwaysPlay: hex('4A78 CC5A 6710 0838 0000 BEF0 6710 588F 4EF9 001E 0574 588F 4EF9 001E 05BC 4E75'),
}
type InstigatorLate95 = keyof typeof INSTIGATOR_CODES95
// Which after-the-whistle code is there and where, from its jsr.
function instigatorAfter95(rom: Uint8Array): { choice: InstigatorLate95; base: number } | null {
  const base = hookTarget(rom, { at: INSTIGATOR_AT95, original: INSTIGATOR_TEST95 })
  if (base === null) return null
  const choice = (Object.keys(INSTIGATOR_CODES95) as InstigatorLate95[]).find((each) => matches(rom, base, INSTIGATOR_CODES95[each]))
  return choice ? { choice, base } : null
}
const instigator95: Part<Instigator95> = {
  detect(rom) {
    const fights = fightMode(rom)
    if (fights === null) return 'patch'
    if (fights === undefined) return undefined
    const after = instigatorAfter95(rom)
    // Never first: its branch comes before the roll, so it is what a ROM with both does.
    const site = INSTIGATOR_SITES95.find((each) => matches(rom, each.at, each.hacked))
    if (after) return site ? undefined : after.choice
    return site?.choice ?? 'patch'
  },
  // Before fighting's, whose code its jsr is in.
  remove(rom) {
    if (!fightIs(fightMode(rom))) return
    const after = instigatorAfter95(rom)
    if (after) {
      rom.set(INSTIGATOR_TEST95, INSTIGATOR_AT95)
      erase(rom, after.base, INSTIGATOR_CODES95[after.choice].length)
    }
    for (const site of INSTIGATOR_SITES95) if (matches(rom, site.at, site.hacked)) rom.set(site.original, site.at)
  },
  // After fighting, whose code it changes.
  apply(work, value) {
    if (value === 'patch') return
    if (!fightIs(fightMode(work.rom))) throw new Error('Instigator penalties needs Fighting on.')
    if (value === 'never' || value === 'always') {
      for (const site of INSTIGATOR_SITES95) if (site.choice === value) work.rom.set(site.hacked, site.at)
    } else {
      hookTo(work, { at: INSTIGATOR_AT95, original: INSTIGATOR_TEST95 }, INSTIGATOR_CODES95[value])
    }
  },
}

// ------------------------------------------------------------- fights 4 on 4
// As NHL 94's (hacks.ts), without its changes for a player hurt in a fight, as NHL '95's fights injure no one: the two
// fighters never paired (fightpairing.ts), and a power-play goal letting out the one with the least time left
// (PenGoalStuff, tmpdst at $68), and with three in the box a skater out only where the team is owed one (the tst.w /
// bne.w before updatepentime_ut's bsr releasepl, and PenGoalStuff's addq.w #1,tmap(a1)).
const fightsFour95 = once((): Part<boolean> => {
  const goal = hookedFix({ at: 0x8c65c, original: FOUR_GOAL_ORIGINAL }, fourGoalCode('68'), [{ at: 0x8c662, ...FOUR_GOAL_BRANCH }], placeCode)
  const owed = hookedFix({ at: 0x895f0, original: Uint8Array.of(0x4a, 0x72, 0x00, 0x68, 0x66, 0x00) }, FOUR_OWED95, [{ at: 0x895f6, ...FOUR_OWED_BRANCH }], placeCode)
  const goalOwed = hookedFix({ at: 0x8c67a, original: FOUR_GOAL_OWED_ORIGINAL }, fourGoalOwedCode(FOUR_OWED95), [{ at: 0x8c680, ...FOUR_GOAL_OWED_NOP }], placeCode)
  return {
    detect(rom) {
      const off = pairingOff(rom, PAIR95)
      return [goal, owed, goalOwed].every((part) => part.detect(rom) === off) ? off : undefined
    },
    remove(rom) {
      if (!fightsFour95().detect(rom)) return
      setPairingOff(rom, PAIR95, false)
      goal.remove(rom)
      owed.remove(rom)
      goalOwed.remove(rom)
    },
    apply(work, value) {
      if (!value) return
      goal.apply(work, true)
      owed.apply(work, true)
      goalOwed.apply(work, true)
      setPairingOff(work.rom, PAIR95, true)
    },
  }
})

// ------------------------------------------------------ NHL 94's settings
// NHL 94's numbers, switches and hooks (hacks.ts, under "play", the rules and
// the statistics), where NHL '95 has the same instructions at other places: a
// research reading of the NHL95Genesis disassembly, each place's bytes the
// same in the original game and the WN95HL's ROMs (but the injuries, below).
// The code put in is NHL 94's with NHL '95's addresses: gmode $BEF0, sflags7
// $BF02, OptLine $CC5C, OptPlayMode $CC4C, gsp $C020, gameclock $C022,
// PerTimeTotal $C026, getpde $7CAD0, setpde $7DBCA, SetSPA $8BC9A, tmpde $34.
type Work = { rom: Uint8Array }
const OP_JSR = 0x4eb9
const OP_NOP = 0x4e71
const BEQ = 0x67
const BNE = 0x66
const BGT = 0x6e
const BCC = 0x64
const BLS = 0x63
const ascii = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0))
const erase = (rom: Uint8Array, at: number, length: number) => rom.fill(UNUSED, at, at + length)
// Code put in, and a hook pointed at it. The code first: placing it can replace work.rom with a larger copy.
function hookTo(work: Work, from: Hook, code: Uint8Array): number {
  const target = placeCode(work, code)
  writeHook(work.rom, from, target)
  return target
}
// Where a hook calls (jsr, then NOPs for the rest of its bytes), whatever is there.
function hookTarget(rom: Uint8Array, from: Hook): number | null {
  if (readU16(rom, from.at) !== OP_JSR) return null
  for (let o = 6; o < from.original.length; o += 2) if (readU16(rom, from.at + o) !== OP_NOP) return null
  const target = readU32(rom, from.at + 2)
  return target < rom.length ? target : null
}
// A part that is only itself where its surroundings are NHL '95's.
const within = <T>(part: Part<T>, around: { at: number; bytes: Uint8Array }[]): Part<T> => ({
  ...part,
  detect: (rom) => (around.every((each) => matches(rom, each.at, each.bytes)) ? part.detect(rom) : undefined),
})

// Energy: setpde's store (stamina), .sube's drain each 128 frames on the ice and its tst.w OptLine / bne.w (no
// skating drain), the bench's addi.w (recovery; NHL '95's tmpde is $34, NHL 94's $32), burst's subi.w.
const stamina95 = switchPart(0x7dbd2, hex('3580'), hex('6002'))
const energyDrain95 = numberPart([site(0x8c1c2, '0440')], NO_NHL95_HACKS.energyDrain)
const energyRecovery95 = numberPart([site(0x7db62, '0672')], NO_NHL95_HACKS.energyRecovery)
const noSkatingDrain95 = switchPart(0x8c1a8, hex('6600'), hex('6000'))
const burstEnergy95 = numberPart([site(0xaa96, '0440')], NO_NHL95_HACKS.burstEnergy)

// Goalies: the hold count's start, and assgoaliectrl's count down (the computer goalie's, at $7FF5C, is left as in
// NHL 94); the box a goalie a person controls keeps to without the puck; the line they are whistled past.
const holdFrames95 = numberPart([site(0x7bb46, '357C')], NO_NHL95_HACKS.goalieHold)
const holdCounted95 = switchPart(0x830fa, hex('9F6B'), hex('6002'))
const goalieHold95: Part<number> = {
  detect(rom) {
    const [frames, never] = [holdFrames95.detect(rom), holdCounted95.detect(rom)]
    if (frames === undefined || never === undefined || frames === 0) return undefined
    return never ? 0 : frames
  },
  remove(rom) {
    holdFrames95.remove(rom)
    holdCounted95.remove(rom)
  },
  apply(work, value) {
    if (value === 0) holdCounted95.apply(work, true)
    else holdFrames95.apply(work, value)
  },
}
// A catch in a dive: puckglue's move.w #5,temp5(a2) after cmpi.w #SPAgdive, counted once the goalie is up.
const diveFrames95 = numberPart([site(0x7bb56, '357C')], NO_NHL95_HACKS.diveHold)
// A number the setting cannot hold (such as 0) reads as unknown.
const diveHold95: Part<number> = {
  ...diveFrames95,
  detect(rom) {
    const frames = diveFrames95.detect(rom)
    return frames !== undefined && frames >= NHL95_HACK_RANGES.diveHold[0] && frames <= NHL95_HACK_RANGES.diveHold[1] ? frames : undefined
  },
}
const goalieWidth95 = numberPart([site(0x8b8ea, '0C53'), site(0x8b908, '0C53', true)], NO_NHL95_HACKS.goalieWidth)
const goalieOut95 = numberPart([site(0x8b922, '0C6B'), site(0x8b92c, '0C6B', true)], NO_NHL95_HACKS.goalieOut)
const goalieLine95 = numberPart([site(0x8301e, 'B27C'), site(0x83026, 'B27C', true)], NO_NHL95_HACKS.goalieLine)
// The B-hold count's start (bholdtimer $FFBB04, pads 3 and 4 $FFBB06): two move.w #$1111 and six move.b #$11.
const DELAY_WORDS95 = [0xa1e4, 0xa1ea]
const DELAY_BYTES95 = [0x83f07, 0x83f11, 0x84115, 0x8411f, 0x84143, 0x8416b]
const goalieDelay95: Part<number> = {
  detect(rom) {
    if (!DELAY_WORDS95.every((at) => matches(rom, at - 2, hex('31FC'))) || !DELAY_BYTES95.every((at) => matches(rom, at - 3, hex('11FC 00')))) return undefined
    const values = [...DELAY_WORDS95.flatMap((at) => [rom[at], rom[at + 1]]), ...DELAY_BYTES95.map((at) => rom[at])]
    return values.every((value) => value === values[0]) && values[0] >= 1 && values[0] <= 0x80 ? values[0] : undefined
  },
  remove: (rom) => goalieDelay95.apply({ rom }, NO_NHL95_HACKS.goalieDelay),
  apply(work, value) {
    for (const at of DELAY_WORDS95) work.rom.set([value, value], at)
    for (const at of DELAY_BYTES95) work.rom[at] = value
  },
}

// Skating: burst's lsr.w #7,d0 becomes moveq #n,d0; the turn's four adds and subtracts.
const BURST_AT95 = 0xaaac
const speedBurst95: Part<number> = {
  detect(rom) {
    if (matches(rom, BURST_AT95, hex('EE48'))) return 0
    const value = rom[BURST_AT95 + 1]
    return rom[BURST_AT95] === 0x70 && value >= 1 && value <= 0x7f ? value : undefined
  },
  remove: (rom) => rom.set(hex('EE48'), BURST_AT95),
  apply: (work, value) => void (value > 0 && work.rom.set([0x70, value], BURST_AT95)),
}
const turnRate95 = numberPart([site(0x8bb28, '066B'), site(0x8bb36, '046B'), site(0x8bb50, '066B'), site(0x8bb5e, '046B')], NO_NHL95_HACKS.turnRate)
// The puck's friction. NHL '95 gives the puck its own, move.w #7,d2 at $8BBC6 (1/128 of its speed a frame), where NHL
// 94's moveq #9,d2 is shared with every gliding skater; NHL '95's gliders keep their own moveq #9 ($8BBBA). So this
// changes the puck alone.
const FRICTION_SITE95 = site(0x8bbc8, '343C')
const puckFriction95: Part<number> = {
  detect(rom) {
    const value = readSite(rom, FRICTION_SITE95)
    return value !== undefined && value >= 1 && value <= 12 ? value : undefined
  },
  remove: (rom) => writeSite(rom, FRICTION_SITE95, NO_NHL95_HACKS.puckFriction),
  apply: (work, value) => writeSite(work.rom, FRICTION_SITE95, value),
}
// Choppy ice: updateplayers' 76 bytes from the X slowing on ($8BBCA) become a call to NHL 94's code with NHL '95's
// own (its puck has its own friction; a skater not gliding and not skating slows by one step more, as NHL '95 does),
// which returns past them, to $8BC16.
const CHOPPY_HOOK95: Hook = {
  at: 0x8bbca,
  original: hex(
    '302B 0028 6700 0032 4A6B 0034 6600 001E 0C6B 000E 0052 6700 0014 4A42 6700 000E 0C6B 22BA 0058 6700 0004 5342 E460 6600 0004 7001 916B 0028 302B 002A 6700 000E E460 6600 0004 7001 916B 002A',
  ),
}
const CHOPPY_CODE95 = hex(
  '48E7 5400 7600 0C6B 000E 0052 6622 3238 C026 671C 3A01 9A78 C022 6F14 E545 0285 0000 FFFF 8AC1 3605 0C43 0004 6302 7604 302B 0028 6748 4A6B 0034 6616 0C6B 000E 0052 670E 4A42 670A 0C6B 22BA 0058 6702 5342 E460 6602 7001 4A43 671E 3200 6A02 4441 C2C3 7A00 1A2B 0003 0245 000F D245 E849 4A40 6A02 4441 D041 916B 0028 302B 002A 672C E460 6602 7001 4A43 671E 3200 6A02 4441 C2C3 7A00 1A2B 0003 0245 000F D245 E849 4A40 6A02 4441 D041 916B 002A 4CDF 002A 2EBC 0008 BC16 4E75',
)
const choppyIce95 = once(() => hookedFix(CHOPPY_HOOK95, CHOPPY_CODE95, [], placeCode))

// Skaters never bobble the puck, as NHL 94's (hacks.ts, noBobbles): puckstick's move.b stickhand(a2),d1 / mulu.w
// #$15E,d1 at $7BA6C (the same code, stickhand $71, position $34) become a call to NHL 94's code.
const noBobbles95 = once(() => hookedFix({ at: 0x7ba6c, original: NO_BOBBLES_ORIGINAL }, NO_BOBBLES_CODE, [], placeCode))
// Goalies let some shots through, as NHL 94's (hacks.ts, letThroughPart): puckgoalie's jsr ChkShotStat / jsr
// a2touchpuck at $7C1C4 (after giveaways' hook at $7C1BE) become a call to letthrough95.asm's code.
const letThrough95 = once(() =>
  letThroughPart({ at: 0x7c1c4, original: hex('4EB9 0008 ABDA 4EB9 0008 142C') }, LETTHROUGH95_CODE, LETTHROUGH95_CHANCE_AT, placeCode),
)

// No flip passes, as NHL 94's (hacks.ts, noFlips): A let go outside the attacking zone (doinput_ispc, in the
// attacking zone a fake shot) sets sflags5 ($BEFC) bit 3, the flip, and goes to setpassmode ($844C0); dopass's
// bclr #3,(sflags5).w / beq.w .noot ($84522) lifts the puck to a one-timer target. The computer sets it to clear the
// puck (logic95). setpassmode's move.w facedir(a3),(passdir).w becomes jsr to the same code with '95's RAM: a person's
// flip is cleared and setpassmode left (no pass, the puck kept). The computer's clears are as before; the first version
// (2026-12-17) made dopass's beq.w ($84528) a bra.w, so they were ordinary passes, as NHL 94's did.
const NO_FLIP_HOOK95: Hook = { at: 0x844c0, original: hex('31EB 0054 BADA') }
export const NO_FLIP_CODE95 = hex('0838 0003 BEFC 6712 082B 0003 0062 670A 08B8 0003 BEFC 588F 4E75 31EB 0054 BADA 4E75')
const NO_FLIP_PASS_AT95 = 0x84528
const noFlips95 = once(() => noFlipsPart(NO_FLIP_HOOK95, NO_FLIP_CODE95, NO_FLIP_PASS_AT95, placeCode))
// Whether this ROM has the first version, which changed the computer's clears too.
export const nhl95NoFlipsOutdated = (rom: Uint8Array): boolean => noFlips95().detect(rom) === true && noFlipPass(NO_FLIP_PASS_AT95).detect(rom) === true

// ----------------------------------------------------- energy from hits
// The knockdown hook at FallDown's .cont2 ($7B14A: tst.w position(a3) / beq.w .chkpos, returning to .chkpos $7B184
// for a goalie hitter), and holdcheck's move.w #SPAflail,d1 / jsr SetSPA ($7B02C, 10 bytes: jsr and two NOPs).
const HIT_HOOK95: Hook = { at: 0x7b14a, original: hex('4A6B 0034 6700 0034') }
const HOLD_HOOK95: Hook = { at: 0x7b02c, original: hex('323C 1F68 4EB9 0008 BC9A') }
const CLOCK95 = '0838 0000 BEF0'
const ENERGY_TESTS95: Asm = ['4A78 CC5C', { branch: BNE, to: 'done' }, '0838 0004 BF02', { branch: BNE, to: 'done' }]
const takeEnergy95 = (amount: number) => `4EB9 0007 CAD0 0440 ${word(amount)} 4EB9 0007 DBCA`
const valueAt = (code: (value: number) => Uint8Array) => code(0x1234).findIndex((byte, i, all) => byte === 0x12 && all[i + 1] === 0x34)
const hitCode95 = (amount: number) =>
  assemble([
    CLOCK95,
    { branch: BNE, to: 'done' },
    ...ENERGY_TESTS95,
    '4A6A 0034',
    { branch: BEQ, to: 'done' },
    '0C6B 000B 0052',
    { branch: BGT, to: 'done' },
    `48E7 E0F0 264A ${takeEnergy95(amount)} 4CDF 0F07`,
    { label: 'done' },
    '4A6B 0034',
    { branch: BNE, to: 'return' },
    '2EBC 0007 B184',
    { label: 'return' },
    '4E75',
  ])
const HIT_VALUE95 = valueAt(hitCode95)
const holdCode95 = (amount: number) =>
  assemble([
    CLOCK95,
    { branch: BNE, to: 'flail' },
    '4A78 CC5C',
    { branch: BNE, to: 'flail' },
    '0838 0004 BF02',
    { branch: BNE, to: 'flail' },
    `48E7 E0F0 ${takeEnergy95(amount)} 4CDF 0F07`,
    { label: 'flail' },
    '323C 1F68 4EF9 0008 BC9A',
  ])
const HOLD_VALUE95 = valueAt(holdCode95)
const holdEnergy95: Part<number> = {
  detect(rom) {
    if (matches(rom, HOLD_HOOK95.at, HOLD_HOOK95.original)) return 0
    const to = hookTarget(rom, HOLD_HOOK95)
    if (to === null || to + HOLD_VALUE95 + 2 > rom.length) return undefined
    const value = readU16(rom, to + HOLD_VALUE95)
    return matches(rom, to, holdCode95(value)) ? value : undefined
  },
  remove(rom) {
    const value = holdEnergy95.detect(rom)
    if (!value) return
    erase(rom, hookTarget(rom, HOLD_HOOK95)!, holdCode95(value).length)
    rom.set(HOLD_HOOK95.original, HOLD_HOOK95.at)
  },
  apply: (work, value) => void (value > 0 && hookTo(work, HOLD_HOOK95, holdCode95(value))),
}

// ------------------------------------------------ injury risk from knockdowns
// NHL 94's (hacks.ts, the injury risk). The counts: a byte a player, 32 a team, at $FFF700 ($FFF000-$FFF6CF is the
// season shootout's, $FFF800 the organ's, $FFE800 the fighting patch's, $FFEA00 the giveaways'). The roll: FallDown's
// cmp.w impact(a2),d0 / bgt.w .snd at $7B47C. NHL '95 rolls 0 to 399 against the impact where NHL 94 rolls 0 to 159,
// so a bonus and a cap mean what they do in NHL 94: the code adds them x 2.5 (count x bonus, capped, then x 5 / 2,
// rounded), the same extra chance (bonus / 160) a knockdown. Each game: StartGame's jsr clearTeamStats ($9C34).
// Each intermission: PeriodOver's addq.w #1,(gsp).w / bchg #1,(gmode).w ($8CB64).
const COUNT_OF_A2_95: Asm = ['7200 122A 0066 082A 0006 0062', { branch: BEQ, to: 'home' }, '0641 0020', { label: 'home' }, '41F8 F700 D0C1']
const countingHitCode95 = (amount: number) =>
  assemble([
    '48E7 E0F0',
    CLOCK95,
    { branch: BNE, to: 'done' },
    '4A6A 0034',
    { branch: BEQ, to: 'done' },
    '0C6B 000B 0052',
    { branch: BGT, to: 'done' },
    ...COUNT_OF_A2_95,
    '5210',
    { branch: BCC, to: 'counted' },
    '5310',
    { label: 'counted' },
    ...(amount > 0 ? [...ENERGY_TESTS95, `264A ${takeEnergy95(amount)}`] : []),
    { label: 'done' },
    '4CDF 0F07 4A6B 0034',
    { branch: BNE, to: 'return' },
    '2EBC 0007 B184',
    { label: 'return' },
    '4E75',
  ])
const COUNTING_VALUE95 = valueAt(countingHitCode95)
interface HitHook {
  energy: number
  counting: boolean
}
function readHitHook95(rom: Uint8Array): (HitHook & { length: number }) | null {
  const to = hookTarget(rom, HIT_HOOK95)
  if (to === null) return null
  const energy = (at: number) => (to + at + 2 <= rom.length ? readU16(rom, to + at) : 0)
  const candidates: [Uint8Array, HitHook][] = [
    [hitCode95(energy(HIT_VALUE95)), { energy: energy(HIT_VALUE95), counting: false }],
    [countingHitCode95(0), { energy: 0, counting: true }],
    [countingHitCode95(energy(COUNTING_VALUE95)), { energy: energy(COUNTING_VALUE95), counting: true }],
  ]
  for (const [code, value] of candidates) if ((value.counting || value.energy > 0) && matches(rom, to, code)) return { ...value, length: code.length }
  return null
}
const hitHook95: Part<HitHook> = {
  detect(rom) {
    if (matches(rom, HIT_HOOK95.at, HIT_HOOK95.original)) return { energy: 0, counting: false }
    const found = readHitHook95(rom)
    return found ? { energy: found.energy, counting: found.counting } : undefined
  },
  remove(rom) {
    const found = readHitHook95(rom)
    if (!found) return
    erase(rom, hookTarget(rom, HIT_HOOK95)!, found.length)
    rom.set(HIT_HOOK95.original, HIT_HOOK95.at)
  },
  apply(work, value) {
    if (value.counting) hookTo(work, HIT_HOOK95, countingHitCode95(value.energy))
    else if (value.energy > 0) hookTo(work, HIT_HOOK95, hitCode95(value.energy))
  },
}
const ROLL_HOOK95: Hook = { at: 0x7b47c, original: hex('B06A 0032 6E00 0078') }
const rollCode95 = (bonus: number, cap: number) =>
  assemble([
    '48E7 6080',
    ...COUNT_OF_A2_95,
    `7400 1410 C4FC ${word(bonus)} 0C42 ${word(cap)}`,
    { branch: BLS, to: 'capped' },
    `343C ${word(cap)}`,
    { label: 'capped' },
    // mulu.w #5,d2 / addq.w #1,d2 / lsr.w #1,d2: x 2.5, rounded.
    'C4FC 0005 5242 E24A',
    'D46A 0032 B042 4CDF 0106',
    { branch: BGT, to: 'safe' },
    '4E75',
    { label: 'safe' },
    '2EBC 0007 B4FA 4E75',
  ])
const ROLL_BONUS95 = rollCode95(0x1234, 0).findIndex((byte, i, all) => byte === 0x12 && all[i + 1] === 0x34)
const ROLL_CAP95 = rollCode95(0, 0x1234).findIndex((byte, i, all) => byte === 0x12 && all[i + 1] === 0x34)
const GAME_HOOK95: Hook = { at: 0x9c34, original: hex('4EB9 0000 AE48') }
const GAME_CODE95 = hex('48E7 8080 41F8 F700 703F 4218 51C8 FFFC 4CDF 0101 4EF9 0000 AE48')
const PERIOD_HOOK95: Hook = { at: 0x8cb64, original: hex('5278 C020 0878 0001 BEF0') }
const PERIOD_CODE95 = hex('48E7 C080 41F8 F700 703F 1210 E209 10C1 51C8 FFF8 4CDF 0103 5278 C020 0878 0001 BEF0 4E75')
interface InjuryRisk {
  bonus: number
  cap: number
}
function rollTarget95(rom: Uint8Array): number | null {
  const to = hookTarget(rom, ROLL_HOOK95)
  if (to === null || to + ROLL_CAP95 + 2 > rom.length) return null
  return matches(rom, to, rollCode95(readU16(rom, to + ROLL_BONUS95), readU16(rom, to + ROLL_CAP95))) ? to : null
}
const injuryRisk95: Part<InjuryRisk> = {
  detect(rom) {
    if ([ROLL_HOOK95, GAME_HOOK95, PERIOD_HOOK95].every((each) => matches(rom, each.at, each.original))) return { bonus: 0, cap: NO_NHL95_HACKS.injuryCap }
    const roll = rollTarget95(rom)
    if (roll === null || hooked(rom, GAME_HOOK95, GAME_CODE95) === null || hooked(rom, PERIOD_HOOK95, PERIOD_CODE95) === null) return undefined
    return { bonus: readU16(rom, roll + ROLL_BONUS95), cap: readU16(rom, roll + ROLL_CAP95) }
  },
  remove(rom) {
    const roll = rollTarget95(rom)
    const game = hooked(rom, GAME_HOOK95, GAME_CODE95)
    const period = hooked(rom, PERIOD_HOOK95, PERIOD_CODE95)
    if (roll === null || game === null || period === null) return
    erase(rom, roll, rollCode95(0, 0).length)
    erase(rom, game, GAME_CODE95.length)
    erase(rom, period, PERIOD_CODE95.length)
    for (const each of [ROLL_HOOK95, GAME_HOOK95, PERIOD_HOOK95]) rom.set(each.original, each.at)
  },
  apply(work, value) {
    if (value.bonus <= 0) return
    hookTo(work, ROLL_HOOK95, rollCode95(value.bonus, value.cap))
    hookTo(work, GAME_HOOK95, GAME_CODE95)
    hookTo(work, PERIOD_HOOK95, PERIOD_CODE95)
  },
}

// ------------------------------------------------------------------ rules
// The clocks: the game clock's and the shootout clock's subi.w #$AAA, and the penalty clock's addi.w #$18 (NHL 94's
// three, the same instructions).
const CLOCK_SITES95 = [site(0x7a384, '0478'), site(0x89568, '0678'), site(0x7a3cc, '0478')]
const CLOCK_VALUES95 = { original: [0x0aaa, 0x0018, 0x0aaa], realTime: [0x0444, 0x003c, 0x0444] }
const realTime95: Part<boolean> = {
  detect(rom) {
    const values = CLOCK_SITES95.map((each) => readSite(rom, each))
    if (values.every((value, i) => value === CLOCK_VALUES95.original[i])) return false
    return values.every((value, i) => value === CLOCK_VALUES95.realTime[i]) ? true : undefined
  },
  remove: (rom) => CLOCK_SITES95.forEach((each, i) => writeSite(rom, each, CLOCK_VALUES95.original[i])),
  apply: (work, value) => void (value && CLOCK_SITES95.forEach((each, i) => writeSite(work.rom, each, CLOCK_VALUES95.realTime[i]))),
}
// The box time: penalty95's ext.w d2 / mulu.w #60,d2 / bset #13,d2 ($89428).
const PENALTY_TIME95 = 0x8942c
const penaltySeconds95: Part<number> = {
  detect(rom) {
    if (!matches(rom, PENALTY_TIME95 - 4, hex('4882 C4FC')) || !matches(rom, PENALTY_TIME95 + 2, hex('08C2 000D'))) return undefined
    const value = readU16(rom, PENALTY_TIME95)
    return value >= 1 && value <= 255 ? value : undefined
  },
  remove: (rom) => writeU16(rom, PENALTY_TIME95, NO_NHL95_HACKS.penaltySeconds),
  apply: (work, value) => writeU16(work.rom, PENALTY_TIME95, value),
}
// A fight's box time: .3's move.w d2,tmpdst(a2,d0.w) / andi.w #$EFFF,d2 ($89448; NHL '95's tmpdst is $68).
const FIGHT_TIME_HOOK95: Hook = { at: 0x89448, original: hex('3582 0068 0242 EFFF') }
const fightTimeCode95 = (seconds: number) => hex(`0C10 0026 6706 0C10 0028 6608 0242 3000 0042 ${word(seconds & 0xfff)} 3582 0068 0242 EFFF 4E75`)
const fightSeconds95: Part<number> = {
  detect(rom) {
    if (matches(rom, FIGHT_TIME_HOOK95.at, FIGHT_TIME_HOOK95.original)) return 0
    const to = hookTarget(rom, FIGHT_TIME_HOOK95)
    if (to === null || to + 30 > rom.length) return undefined
    const seconds = readU16(rom, to + 0x12)
    return seconds >= 1 && seconds < 0x1000 && matches(rom, to, fightTimeCode95(seconds)) ? seconds : undefined
  },
  remove(rom) {
    const seconds = fightSeconds95.detect(rom)
    if (!seconds) return
    erase(rom, hookTarget(rom, FIGHT_TIME_HOOK95)!, 30)
    rom.set(FIGHT_TIME_HOOK95.original, FIGHT_TIME_HOOK95.at)
  },
  apply: (work, value) => void (value > 0 && hookTo(work, FIGHT_TIME_HOOK95, fightTimeCode95(value))),
}
// No icing: a2touchpuck's bset #ifok,(iflags).w ($81538), before its rts; bra.s to the rts, or the forum's bra.s +2.
const ICING95 = { at: 0x81538, original: hex('08F8 0002 BB86'), hacked: hex('6004 0002 BB86'), forum: hex('6002 0002 BB86') }
const noIcing95 = within<boolean>(
  {
    detect: (rom) => (matches(rom, ICING95.at, ICING95.original) ? false : matches(rom, ICING95.at, ICING95.hacked) || matches(rom, ICING95.at, ICING95.forum) ? true : undefined),
    remove: (rom) => rom.set(ICING95.original, ICING95.at),
    apply: (work, value) => void (value && work.rom.set(ICING95.hacked, ICING95.at)),
  },
  [{ at: 0x8153e, bytes: hex('4E75') }],
)
// Hybrid icing: PuckIChk's bset #ifcgl,(iflags).w ($89B32); the end-zone dots at y +-$D7, SortCords $AC62, iflags $BB86,
// AddPenalty $89140.
const HYBRID_HOOK95: Hook = { at: 0x89b32, original: hex('08F8 0000 BB86') }
const HYBRID_CODE95 = hex(
  '48E7 F880 08F8 0000 BB86 363C 00D7 0838 0001 BB86 6602 4443 307C AC62 0C38 0006 BB87 6D04 D0FC 0300 6146 3202 307C AC62 0C38 0006 BB87 6C04 D0FC 0300 6132 B441 6E22 4CDF 011F 2F0B 4240 1038 BB87 EF40 367C AC62 D6C0 303C 000C 4EB9 0008 9140 265F 4E75 08B8 0002 BB86 4CDF 011F 4E75 343C 7FFF 7805 4A68 0034 6F20 0828 0002 0063 6618 3028 0014 9043 4A43 6B02 4440 4A40 6A02 7000 B042 6C02 3400 D0FC 0080 51CC FFD4 4E75',
)
const hybridIcing95 = once(() => within(hookedFix(HYBRID_HOOK95, HYBRID_CODE95, [], placeCode), [{ at: 0x89b38, bytes: hex('4E75') }]))
// Calls during a delayed penalty: checkagr tests the delayed-penalty flag of the checker's team, sflags9 bit 2 for one
// team ($89A10) and bit 1 for the other ($89A1E, after btst #6,pflags / bne); each btst becomes bra.w to the rts
// ($89A2C). NHL 94 has one test; changing only the first left the other team never called (Match Viewer).
const DELAYED_SITES95 = [
  { at: 0x89a10, original: hex('0838 0002'), hacked: hex('6000 001A') },
  { at: 0x89a1e, original: hex('0838 0001'), hacked: hex('6000 000C') },
]
const delayedCalls95 = within<boolean>(
  {
    detect(rom) {
      const [first, second] = DELAYED_SITES95.map((site) => (matches(rom, site.at, site.hacked) ? true : matches(rom, site.at, site.original) ? false : undefined))
      return first === undefined || first !== second ? undefined : first
    },
    remove: (rom) => DELAYED_SITES95.forEach((site) => rom.set(site.original, site.at)),
    apply: (work, value) => void (value && DELAYED_SITES95.forEach((site) => work.rom.set(site.hacked, site.at))),
  },
  [
    { at: 0x89a14, bytes: hex('BF06 6600 0010') },
    { at: 0x89a22, bytes: hex('BF06 6700 0006') },
    { at: 0x89a28, bytes: hex('303C 007F 4E75') },
  ],
)
// B-checks with penalties off: Bcheck's bne.w and beq.w .checkdir.
const BCHECK_SITES95 = [0x7af3c, 0x7af46]
const BCHECK_BYTES95: Record<BCheckPenaltiesOff, string[]> = {
  original: ['6600 0030', '6700 0026'],
  asPenaltiesOn: ['6000 0030', '6700 0026'],
  forum: ['6700 0030', '6600 0026'],
}
const bCheckPenaltiesOff95: Part<BCheckPenaltiesOff> = {
  detect: (rom) => (Object.keys(BCHECK_BYTES95) as BCheckPenaltiesOff[]).find((value) => BCHECK_SITES95.every((at, i) => matches(rom, at, hex(BCHECK_BYTES95[value][i])))),
  remove: (rom) => BCHECK_SITES95.forEach((at, i) => rom.set(hex(BCHECK_BYTES95.original[i]), at)),
  apply: (work, value) => BCHECK_SITES95.forEach((at, i) => work.rom.set(hex(BCHECK_BYTES95[value][i]), at)),
}
// Injuries: FallDown's btst #gmclock / bne.w ($7B48A), setInjuryType's three tests ($9F078 sflags13, $9F088 .not0,
// $9F0A0 the game's), FallDown's jsr setInjuryType ($7B49C) and move.w #4,(InjCntDown).w ($7B4C8). The WN95HL's ROMs
// already have every injury for the game. The long fall: the jsr becomes bra.w .snd ($7B4FA), and SPAinjuryfall
// ($7E88: its flags word at $7E98, then its two lists of 12 words, $7E9A and $7EB2) a back fall that gets up after
// 300 ticks.
const INJURY_SITES95 = [0x7b48a, 0x9f078, 0x9f088, 0x9f0a0, 0x7b49c, 0x7b4c8]
const INJURY_KEPT95 = ['4EB9 0009 F012', '31FC 0004 C016']
const INJURY_BYTES95: Record<Injuries, string[]> = {
  original: ['6600 006E', '6600 0022', '6600 0012', '6700 0018', ...INJURY_KEPT95],
  never: ['6000 006E', '6600 0022', '6600 0012', '6700 0018', ...INJURY_KEPT95],
  penaltyOnly: ['6600 006E', '6600 0022', '6600 0012', '6700 0018', '4E71 4E71 4E71', '4E71 4E71 4E71'],
  period: ['6600 006E', '4E71 4E71', '4E71 4E71', '6700 0018', ...INJURY_KEPT95],
  game: ['6600 006E', '6600 0022', '6000 0012', '6000 0018', ...INJURY_KEPT95],
  longFall: ['6600 006E', '6600 0022', '6600 0012', '6700 0018', '6000 005C 4E71', '31FC 0004 C016'],
}
const FALL_AT95 = 0x7e98
const FALL95 = {
  original: hex('0303 00E3 0006 00E4 0006 00E5 0008 037A 0006 037B 0006 037C FFFA 00F7 0006 00F8 0006 00F9 0008 037E 0006 037F 0006 0380 FFFA'),
  longFall: hex('0000 00E3 0006 00E4 0006 00E5 0008 00E6 012C 00E7 0008 0041 FFF8 00F7 0006 00F8 0006 00F9 0008 00FA 012C 00FB 0008 0045 FFF8'),
}
const injuries95: Part<Injuries> = {
  detect(rom) {
    const value = (Object.keys(INJURY_BYTES95) as Injuries[]).find((each) => INJURY_SITES95.every((at, i) => matches(rom, at, hex(INJURY_BYTES95[each][i]))))
    if (value === 'longFall') return matches(rom, FALL_AT95, FALL95.longFall) ? value : undefined
    return value
  },
  remove(rom) {
    INJURY_SITES95.forEach((at, i) => rom.set(hex(INJURY_BYTES95.original[i]), at))
    if (matches(rom, FALL_AT95, FALL95.longFall)) rom.set(FALL95.original, FALL_AT95)
  },
  apply(work, value) {
    if (value === 'longFall') {
      if (!matches(work.rom, FALL_AT95, FALL95.original)) throw new Nhl95HackError("A long fall instead of an injury can't be set: something else has already changed this ROM's injury fall.")
      work.rom.set(FALL95.longFall, FALL_AT95)
    }
    INJURY_SITES95.forEach((at, i) => work.rom.set(hex(INJURY_BYTES95[value][i]), at))
  },
}
// Referee strictness, as NHL 94's (hacks.ts, referees): checkagr (penalty95) rolls d0 = randomd0(((50 - Agr) / 2) x
// 13), and its callers call holding, hooking, tripping, charging or roughing when d0 is small, so the mulu.w #$D,d0
// multiplier (word at $8997A) sets how strict the referee is: 26 / 17 / 13 / 9 / 6, as NHL 94's. Goalie interference
// (collide95 .ci) rolls randomd0($1E - Agr) <= 5 (cmp.w #5 word at $7C4D8), about 6 calls in the range, so its
// threshold moves to match: 2 / 4 / 5 / 8 / 12 (50%, 83%, 100%, 150%, 217%).
const REFEREE_AT95 = 0x8996e
const REFEREE_LEAD95 = hex('303C 0032 902B 0073 E208 C0FC') // move.w #$32,d0 / sub.b aggress(a3),d0 / lsr.b #1,d0 / mulu.w #
const INTERFERENCE_AT95 = 0x7c4c8
const INTERFERENCE_LEAD95 = hex('303C 001E 902B 0073 4EB9 0007 C63A B07C') // move.w #$1E,d0 / sub.b aggress(a3),d0 / jsr randomd0 / cmp.w #
const REFEREE_LEVELS95: Record<Referees, [multiplier: number, interference: number]> = {
  veryLenient: [26, 2],
  lenient: [17, 4],
  original: [13, 5],
  strict: [9, 8],
  veryStrict: [6, 12],
}
const REFEREE_SITES95 = [REFEREE_AT95 + REFEREE_LEAD95.length, INTERFERENCE_AT95 + INTERFERENCE_LEAD95.length]
const refereesHere95 = (rom: Uint8Array) => matches(rom, REFEREE_AT95, REFEREE_LEAD95) && matches(rom, INTERFERENCE_AT95, INTERFERENCE_LEAD95)
const setReferees95 = (rom: Uint8Array, value: Referees) => REFEREE_SITES95.forEach((at, i) => writeU16(rom, at, REFEREE_LEVELS95[value][i]))
const referees95: Part<Referees> = {
  detect: (rom) =>
    refereesHere95(rom) ? (Object.keys(REFEREE_LEVELS95) as Referees[]).find((value) => REFEREE_SITES95.every((at, i) => readU16(rom, at) === REFEREE_LEVELS95[value][i])) : undefined,
  remove: (rom) => void (refereesHere95(rom) && setReferees95(rom, 'original')),
  apply: (work, value) => void (refereesHere95(work.rom) && setReferees95(work.rom, value)),
}
// The injured out of the season shootout: NextShooter's move.w 0(a0,d0.w),(BA_Skater_Offset).w ($9DD82), with the
// season shootout's mark ($FFF000) and kept team structs ($FFF002; tmpdst at $68, the visitors' $366 on).
const SHOOTOUT_INJURY_HOOK95: Hook = { at: 0x9dd82, original: hex('31F0 0000 D00E') }
const SHOOTOUT_INJURY_CODE95 = hex(
  `4A38 ${word(SHOOTOUT_MARK)} 6756 0C78 0003 C020 664E 48E7 7040 43F8 ${word(SHOOTOUT_SAVE + 0x68)} B1FC FFFF D194 6604 43E9 0366 7604 3400 3230 0000 D241 3231 1000 0C41 FFFC 670A 4A41 6F16 0801 000C 6710 5440 0C40 000A 6D02 7000 51CB FFDA 3002 31F0 0000 D00E 4CDF 020E 4E75 31F0 0000 D00E 4E75`,
)
const shootoutInjuries95 = once(() => hookedFix(SHOOTOUT_INJURY_HOOK95, SHOOTOUT_INJURY_CODE95, [], placeCode))

// Even-up calls, as in NHL 94 (hacks.ts, evenUpCalls; docs/asm/evenup.asm): checkagr's btst #pfjoycon,pflags(a3) right
// after the referee multiplier ($8997C) becomes a jsr to NHL 94's code with NHL '95's addresses: PenSumLength $FFC196
// (PenSum $C198, the same 4-byte entries) and the pending calls in sflags9 $FFBF06 (bit 1 home, bit 2 visitors, as
// NHL 94's DelayedPen).
const EVEN_UP_HOOK95: Hook = { at: 0x8997c, original: hex('082B 0003 0062') }
const evenUpCalls95 = once(() => within(hookedFix(EVEN_UP_HOOK95, evenUpCode(0xc196, 0xbf06), [], placeCode), [{ at: 0x8996e, bytes: hex('303C 0032 902B 0073 E208 C0FC') }]))

// Shootout shooters from Sc1, as in NHL 94 (hacks.ts, shootoutSc1). InitShooters fills each team's list from the lines
// in save RAM (SRLines, $82 bytes a team on the bus, a byte to a word, kept up with trades): movea.l #SaveRAM+2*SRLines,
// a1, then the first line's 6, the goalie and NLC. $10 more is the second line, Sc1. The game's own Edit Lines keeps its
// lines elsewhere. Shootout mode and the season shootouts both fill their lists here.
const shootoutSc1_95 = within(switchPart(0x9dab0, hex('227C 0020 7C28'), hex('227C 0020 7C38')), [
  { at: 0x9daaa, bytes: hex('207C FFFF D1A0') },
  { at: 0x9dab6, bytes: hex('C0FC 0082 D3C0 303C 0005 3219 0241 00FF 5341 3101 51C8 FFF4 4E75') },
])
// Playoffs start in round 2, as in NHL 94 (hacks.ts, playoffsRound2): NewPO sets gamelevel to 1, not 0, in the room of
// its clr.w and the next move.w (menuteams.ts has the bytes). All that follows goes by gamelevel, as in NHL 94. A
// season's own playoffs have their pairs and round in save RAM and never come through NewPO.
const playoffsRound2_95 = within(switchPart(ROUND2_95.at, Uint8Array.from(ROUND2_95.off), Uint8Array.from(ROUND2_95.on)), [
  { at: ROUND2_95.at - 8, bytes: hex('31C1 CAAC 31C0 CAA6') },
  { at: ROUND2_95.at + 10, bytes: hex('0C78 0002 CC4C 6700 001C 4278 CAA8') },
])

// The extra period length: ResetClock's tst.w (OptPlayMode).w / bne.w .set ($7D4AE), before move.w #600,d0 (the
// overtime). Exhibition playoffs, and a season's playoff games (GameFlags bit 3 with SeasonDay+1 bit 5), keep theirs,
// as in the original. The Per. Length row's count goes from 3 to 4 in Game Setup's choices ($85EAD), Season Setup's
// ($8F786) and, with fighting in, the fighting patch's copy of Game Setup's ($1E0E73), which its menu reads. After the
// code, 'N4' and the count before, as NHL 94's.
const OT4_HOOK95: Hook = { at: 0x7d4ae, original: hex('4A78 CC4C 6600 0006') }
const ot4Code95 = (seconds: number, before: number) =>
  hex(`4A78 CC4C 661C 0838 0003 BF08 6708 0838 0005 D1A7 6610 0C78 0003 CC54 6608 303C ${word(seconds)} 5C97 4E75 4E75 4E34 ${word(before)}`)
const OT4_VALUE95 = 0x20
const OT4_BEFORE95 = 0x2a
const OT4_LENGTH95 = 0x2c
const OT4_COUNTS95 = [0x85ead, 0x8f786]
const OT4_FIGHT_COUNT95 = FIGHT95_CHOICES_AT + (OT4_COUNTS95[0] - SETUP_CHOICES)
function ot4Target95(rom: Uint8Array): number | null {
  const to = hookTarget(rom, OT4_HOOK95)
  if (to === null || to + OT4_LENGTH95 > rom.length) return null
  return matches(rom, to, ot4Code95(readU16(rom, to + OT4_VALUE95), readU16(rom, to + OT4_BEFORE95))) ? to : null
}
function setPeriodChoices95(rom: Uint8Array, count: number) {
  for (const at of OT4_COUNTS95) rom[at] = count
  if (rom.length >= FIGHT_END && fightHooked(rom)) rom[OT4_FIGHT_COUNT95] = count
}
const fourthPeriodOvertime95 = within<number>(
  {
    detect(rom) {
      if (matches(rom, OT4_HOOK95.at, OT4_HOOK95.original)) return 0
      const to = ot4Target95(rom)
      return to === null ? undefined : readU16(rom, to + OT4_VALUE95)
    },
    remove(rom) {
      const to = ot4Target95(rom)
      if (to === null) return
      const before = readU16(rom, to + OT4_BEFORE95)
      erase(rom, to, OT4_LENGTH95)
      rom.set(OT4_HOOK95.original, OT4_HOOK95.at)
      setPeriodChoices95(rom, before)
    },
    apply(work, value) {
      if (value <= 0) return
      hookTo(work, OT4_HOOK95, ot4Code95(value, work.rom[OT4_COUNTS95[0]]))
      setPeriodChoices95(work.rom, 4)
    },
  },
  [{ at: 0x7d4b6, bytes: hex('303C') }],
)

// ------------------------------------------------------------- statistics
// Three stars: CalcTeamStarScores ($95C8A), NHL 94's fuller formula in its $9E bytes, with NHL '95's team struct
// offsets and a player's checks from +$11E, which NHL '95 counts itself (the bodycheck counts below keep them so).
const STARS_AT95 = 0x95c8a
const starsCode95 = (assist: number, shotFor: number, goal: number, check: number, shutout: number, shotsAgainst: number) =>
  hex(
    `324A 362A 000C 966B 000C 48C3 7819 4EB9 0007 CB4E 4440 D044 2883 4241 122A 00D0 C2FC ${word(assist)} 4242 142A 00EA B840 6200 0026 D394 C4FC ${word(shotFor)} D594 4241 122A 00B6 C2FC ${word(goal)} D394 4241 122A 011E C2FC ${word(check)} D394 6000 003A BA69 0138 6200 0032 4A42 6700 002C E281 D394 4241 122A 00B6 4A41 6600 0008 0694 0000 ${word(shutout)} C3FC D508 D394 4A43 6A00 0004 5382 C4FC ${word(shotsAgainst)} D594 5449 524A 584C 51CC FF84 4E75 FFFF FFFF FFFF`,
  )
const STARS95: Record<ThreeStars, Uint8Array> = {
  original: hex(
    '324A 362A 000C 966B 000C 48C3 7819 4EB9 0007 CB4E 4440 D044 2883 B840 6200 003C 4241 122A 00B6 C2FC 2AF8 D394 4241 122A 00D0 C2FC 2774 D394 4241 122A 00EA C2FC 000A 4A43 6600 000E C2FC 0064 D394 4281 D269 0138 D394 6000 003A BA69 0138 6200 0032 4241 122A 00B6 C2FC 0064 4242 142A 00EA 6700 001E 82C2 B27C 0004 6200 0014 0694 0000 7D00 4A41 6600 0008 0694 0001 24F8 5449 524A 584C 51CC FF7E 4E75',
  ),
  linesOff: starsCode95(7000, 500, 11000, 500, 16000, 900),
  linesOn: starsCode95(9100, 650, 14300, 650, 20800, 1170),
}
// NOSE4Web's first version (to 26 November 2026), with smozROM's weight for a shot faced: a goalie first star
// nearly every game (Match Viewer).
const STARS95_EARLIER: Partial<Record<ThreeStars, Uint8Array>> = {
  linesOff: starsCode95(7000, 500, 11000, 500, 16000, 4000),
  linesOn: starsCode95(9100, 650, 14300, 650, 20800, 4500),
}
export const nhl95ThreeStarsOutdated = (rom: Uint8Array) =>
  (Object.values(STARS95_EARLIER) as Uint8Array[]).some((code) => matches(rom, STARS_AT95, code))
const threeStars95: Part<ThreeStars> = {
  detect: (rom) =>
    (Object.keys(STARS95) as ThreeStars[]).find((choice) => matches(rom, STARS_AT95, STARS95[choice])) ??
    (Object.keys(STARS95_EARLIER) as ThreeStars[]).find((choice) => matches(rom, STARS_AT95, STARS95_EARLIER[choice]!)),
  remove: (rom) => rom.set(STARS95.original, STARS_AT95),
  apply: (work, value) => work.rom.set(STARS95[value], STARS_AT95),
}
// Bodychecks: FallDown's .AddChktoPlayerStats ($7B164), where NHL '95 already adds 1 to the checker's +$11E, goes
// through code that also adds 1 to their +$104, their penalty minutes, while the clock runs; the penalty's add to them
// ($8941E) goes; Player Stats' PIM heading and Penalty Minutes title become Chk and Checks For.
const CHECK_HOOK95: Hook = { at: 0x7b164, original: hex('5268 0010 4240 102B 0066 D0C0 5228 011E') }
const CHECK_CODE95 = hex('5268 0010 4240 102B 0066 D0C0 5228 011E 0839 0000 00FF BEF0 6604 5228 0104 4E75')
const PIM95 = { at: 0x8941e, original: hex('D532 0000'), hacked: hex('4E71 4E71') }
const PIM_AROUND95 = [
  { at: 0x8941a, bytes: hex('0640 0104') },
  { at: 0x89422, bytes: hex('0440 0104') },
]
const STAT_TEXTS95 = [
  { at: 0x92b01, original: ascii('PIM'), hacked: ascii('Chk') },
  { at: 0x92b76, original: ascii('Penalty Minutes'), hacked: ascii('   Checks For  ') },
]
const bodychecks95 = within<'off' | 'on'>(
  {
    detect(rom) {
      if (matches(rom, CHECK_HOOK95.at, CHECK_HOOK95.original) && matches(rom, PIM95.at, PIM95.original)) return 'off'
      return matches(rom, PIM95.at, PIM95.hacked) && hooked(rom, CHECK_HOOK95, CHECK_CODE95) !== null ? 'on' : undefined
    },
    remove(rom) {
      const target = hooked(rom, CHECK_HOOK95, CHECK_CODE95)
      if (target === null) return
      erase(rom, target, CHECK_CODE95.length)
      rom.set(CHECK_HOOK95.original, CHECK_HOOK95.at)
      rom.set(PIM95.original, PIM95.at)
      for (const text of STAT_TEXTS95) if (matches(rom, text.at, text.hacked)) rom.set(text.original, text.at)
    },
    apply(work, value) {
      if (value !== 'on') return
      for (const text of STAT_TEXTS95) work.rom.set(text.hacked, text.at)
      hookTo(work, CHECK_HOOK95, CHECK_CODE95)
      work.rom.set(PIM95.hacked, PIM95.at)
    },
  },
  PIM_AROUND95,
)

// Time on ice in Player Stats: NHL 94's five places (hacks.ts, timeOnIce) at NHL '95's, with its time on ice at +$138,
// the sort ($D276, $AC40, $AC44) and print routines' addresses.
type ToiKey = 'col' | 'title' | 'head' | 'get' | 'row'
const TOI_HOOKS95: Record<ToiKey, Hook> = {
  col: { at: 0x926f2, original: hex('B07C FFFF 6DF0 B07C 0004 6EEA') },
  title: { at: 0x92826, original: hex('43FA 02DC 7001 D078 D276 4EB9 0007 CB38') },
  head: { at: 0x927f4, original: hex('4EB9 0007 C6E6') },
  get: { at: 0x92a32, original: hex('3400 301F B042') },
  row: { at: 0x92980, original: hex('7204 4EB9 0007 D154') },
}
const TOI_CODES95: Record<ToiKey, Uint8Array> = {
  col: hex('0C40 FFFF 6D14 4A47 6608 0C40 0005 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8'),
  title: hex('43F9 0009 2B04 7001 D078 D276 0C78 0005 D276 6606 43FA 0028 7000 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 0022 7000 4EB9 0007 CB38 4E75 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020 0004 005D'),
  head: hex('0C78 0005 D276 6624 0C43 0003 6D1E 6618 31FC C000 AC44 2F09 43FA 0018 4EB9 0007 C6E6 225F D2D1 4E75 D2D1 4E75 4EF9 0007 C6E6 000A 2020 2020 2054 4F49'),
  get: hex('3400 302F 0004 2F57 0002 548F 0C41 0005 661A 3400 D442 0642 0138 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75'),
  row: hex('0C78 0005 D276 6632 0C45 0003 6D2C 4240 1014 7205 4EB9 0009 2A24 3002 4EB9 0007 D0BC 5678 AC40 31FC C000 AC44 4EB9 0007 C822 43FA 000E 7A04 4E75 7204 4EF9 0007 D154 0002'),
}
const TOI_KEYS95 = Object.keys(TOI_HOOKS95) as ToiKey[]
const toiParts95 = TOI_KEYS95.map((key) => ({ key, part: hookedFix(TOI_HOOKS95[key], TOI_CODES95[key], [], placeCode) }))

// Giveaways and takeaways: NHL 94's (hacks.ts, giveaways), with NHL '95's puckc $B3C2, lastplayer $BAD8, gmode $BEF0,
// gmode2 $BF00, sflags2 $BEF4, sflags3 $BEF6, SortCords $AC62 and team structs ($C288, the visitors' $C5EE); the RAM at
// $FFEA00 (the carrier's and forcer's spots and places), the counts at $FFEA10 and $FFEA50, the team totals at team
// struct +$2878 / +$287A. Its places: puckglue ($7BAB6), the steals ($7B9E6, $7C220), FallDown's st (puckc).w ($7B446),
// doshot ($84BE8), StartGame's .noso ($9CA0), DisplayStats' rows and tables ($922C2, $922D0, from the ROM's tables at
// $9240E and $924FC), dopass ($84502), and the scroll limits ($92120, $9212E). One more than NHL 94: NHL '95's
// FallDown drops the puck of a carrier who stumbles from a hit (bsr.w DropPuck / bra.w .hitter, $7B142) without the
// st (puckc).w the others pass through, so that call goes through code that marks the hitter as the forcer first.
// A pass at the net counts as a shot, as in NHL 94: picked up by the other team once it has reached the goalie or the
// goal line, it is no giveaway; picked off before then (in the slot, say), it is one, as Match Viewer counts it.
// puckgoalie's bclr #2,(sflags4).w ($7C1BE, sflags4 $BEFA), on every touch of the goalie, holds too, before its
// carried-puck test, forgets the passer of a pass ($FFFE; Match Viewer's code, as NHL 94's). dopass's .notgoalie,
// move.w (puckvx).w,d0 / move.w (puckvy).w,d1 ($846A0), once the puck's speed is set (dump-ins and one-timer passes
// too), marks a pass at the net: released in the attacking zone (puck y, $B376, past NHL '95's blue line, $56, toward
// the net the passer shoots at, pfgoal: the top's goal line y $10B, the bottom's -$10B), 20 or more in front of the
// goal line, moving toward it, its line crossing the goal line within 40 of the middle (x 0): x + vx * (goal line -
// y) / vy, with puckx $B362, puckvx $B38A, puckvy $B38C. The mark is the cause, $FFFD at the top's net, $FFFC at the
// bottom's (the puck's y is on that side), with the passer kept: a pass to everything else (puckglue takes any cause
// below $FFFF as a pass), the other team's skater picking it up a giveaway. The passer is forgotten (carrier and
// cause $FFFF) once the pass has reached the goal line or the goalie: pucknorm's jsr (PuckIChk).l ($8129E), each
// frame, looks at the puck's y (y $10B or more for $FFFD, -$10B or less for $FFFC; one that comes back out has been
// seen as it crossed); checkgoal's st (collflag).w / cmpi.w #$D,OldZpos(a3) ($7BDD0, collflag $BBA6), the puck
// touching a net, its top too (off the post or the net's front, where the puck, set back to where it was, may
// not have reached the line: NHL '95's nets are at y $112 and -$112, 6 deep each way and $C wide each way of x 0, so
// the front is at $10C, and the puck's radius is 5); and a2touchpuck's move.w (a2),(ltx).w / move.w Ypos(a2),(lty).w
// ($8142C, ltx $BB82, lty $BB84), on every touch, by a goalie (position 0): puckgoalie (which calls it), and the puck
// off their stick or their body (puckstick's .stdef, puckbody), which do not go through puckgoalie. NHL 94's rule with
// NHL '95's rink: its blue and goal lines (NHL 94's are $58 and $108); the 20 and 40, about the net, as NHL 94's.
const GT_BODY95_18B = hex(
  '6000 001E 6000 0100 6000 0110 6000 0136 6000 0146 6000 0168 6000 016C 6000 0114 302A 0052 31C0 B3C2 48E7 E0C0 0838 0004 BEF0 6600 0088 0838 0000 BF00 666C 0838 0004 BEF6 6664 3238 EA00 6B5E EF49 41F8 AC62 D0C1 1428 0062 122A 0062 B302 0802 0006 6746 3238 EA02 0C41 FFFF 6732 4A41 6B28 EF49 43F8 AC62 D2C1 4A69 0034 6720 1429 0062 102A 0062 B102 0802 0006 6610 1038 EA05 7402 612A 6010 4A6A 0034 670A 2248 1038 EA04 7400 6118 31EA 0052 EA00 11EA 0066 EA04 31FC FFFF EA02 4CDF 0307 4E75 0240 00FF 0C40 0020 6438 0829 0006 0062 6704 0640 0020 41F8 EA10 4A42 6704 41F8 EA50 0C30 00FF 0000 6704 5230 0000 41F8 EB00 0829 0006 0062 6704 41F8 EE66 5270 2000 4E75 31E8 0052 BAD8 31EA 0052 EA02 11EA 0066 EA05 4E75 50F8 B3C2 31EB 0052 EA02 11EB 0066 EA05 0838 0004 BEF0 4E75 50F8 B3C2 177C 0010 005E 31FC FFFE EA02 4E75 08F8 0004 BEF4 31FC FFFF EA00 31FC FFFF EA02 4E75 4278 C02C 4278 C196 21FC FFFF FFFF EA00 41F8 EA10 701F 4298 51C8 FFFC 42B8 EB00 42B8 EE66 4E75 7C0F 43FA 0000 4E75 3C3C 000B 43FA 0000 4E75 ' +
    // +$190, the stumble: the hitter is the forcer of the carrier they knocked down; then DropPuck, and on to .hitter.
    '3F00 302A 0052 B078 B3C2 660C 31EB 0052 EA02 11EB 0066 EA05 301F 4EB9 0007 C4F6 588F 4EF9 0007 B426 ' +
    // +$1B8, the goalie's touch: bclr #2,(sflags4).w, then the carrier of a pass ($FFFE) forgotten.
    '08B8 0002 BEFA 0C78 FFFE EA02 6606 31FC FFFF EA00 4E75 ' +
    // +$1CE, the pass at the net, marked so ($FFFD toward the top's net, $FFFC toward the bottom's); then dopass's own
    // two moves.
    '3238 B38C 3038 B376 082B 0007 0062 6604 4440 4441 0C40 0056 6D34 4A41 6F30 0440 010B 4440 0C40 0014 6D24 C1F8 B38A ' +
    '81C1 691C D078 B362 0640 0028 0C40 0050 620E 70FD 4A78 B376 6A02 5340 31C0 EA02 3038 B38A 3238 B38C 4E75 ' +
    // +$226, a2touchpuck's two moves, then a goalie's touch of a pass at the net: its passer forgotten (+$236, also
    // checkgoal's).
    '31D2 BB82 31EA 0014 BB84 4A6A 0034 6618 0C78 FFFD EA02 6708 0C78 FFFC EA02 6608 21FC FFFF FFFF EA00 4E75 ' +
    // +$250, each frame: a pass at the net that has reached its goal line (y $10B or more for $FFFD, -$10B or less for
    // $FFFC) is a shot, its passer forgotten; then PuckIChk.
    '0C78 FFFD EA02 660A 0C78 010B B376 6C12 6018 0C78 FFFC EA02 6610 0C78 FEF5 B376 6E08 21FC FFFF FFFF EA00 4EF9 0008 9ADA ' +
    // +$280, checkgoal's st (collflag).w, the pass at the net's passer forgotten (+$236), and its cmpi.w #$D,OldZpos(a3).
    '50F8 BBA6 61B0 0C6B 000D 0024 4E75',
)
// No whistle between: from the whistle to the end of the ref's sequence (gmpen, gmode bit 2: set by Stop4Pen at every
// stoppage, cleared by InProgress as the faceoff or the penalty shot comes), the carrier and the cause are forgotten,
// each frame and at every pickup, which is not counted. The play goes on after the whistle (pucknorm runs its collision
// checks with the clock stopped), and a pickup then, or the shooter's at a penalty shot (no faceoff, so no sf3fo), was
// counted against the carrier before the whistle. +$28E, the pickup: btst #gmpen,(gmode).w / beq.w to the count
// (+$20); puckglue's two moves, the carrier and the cause forgotten. +$2AA, each frame: the same, then on to +$250. The
// entry at +0 goes to +$28E.
const GT_BODY95 = new Uint8Array([
  ...GT_BODY95_18B,
  ...hex('0838 0002 BEF0 6700 FD8A 302A 0052 31C0 B3C2 21FC FFFF FFFF EA00 4E75 0838 0002 BEF0 6708 21FC FFFF FFFF EA00 6000 FF94'),
])
GT_BODY95.set(hex('6000 028C'), 0)
// The versions: this one; NOSE4Web's later one of 18 November 2026 (02b6053), the same code without the two parts at
// the end (a pickup after the whistle counted against the carrier before it); NOSE4Web's of 18 November 2026
// (28d6450), the same code up to the goalie's touch, which marked a pass at the net $FFFD whichever net, and forgot its
// passer at either goal line or in puckgoalie alone (not off the goalie's stick or body, nor at the post); and NOSE4Web's of 17 November 2026 (63b2559), the same code up to
// the goalie's touch but puckglue's test of the cause (cmpi.w #$FFFE,d1 / beq.s / tst.w d1 / bmi.s), which had neither
// the goalie's touch nor the pass at the net (a pass shot picked up by the other team off the goalie or wide was a
// giveaway). The earlier ones are recognised, and replaced when the hacks are next applied. Each with its entries for
// the first so many of GT_HOOKS95.
const GT_BODY95_18 = new Uint8Array([
  ...GT_BODY95_18B.slice(0, 0x1b8),
  ...hex(
    '08B8 0002 BEFA 0C78 FFFE EA02 6708 0C78 FFFD EA02 6606 31FC FFFF EA00 4E75 3238 B38C 3038 B376 082B 0007 0062 6604 ' +
      '4440 4441 0C40 0056 6D2C 4A41 6F28 0440 010B 4440 0C40 0014 6D1C C1F8 B38A 81C1 6914 D078 B362 0640 0028 0C40 0050 ' +
      '6206 31FC FFFD EA02 3038 B38A 3238 B38C 4E75 0C78 FFFD EA02 6618 0C78 010B B376 6C08 0C78 FEF5 B376 6E08 21FC FFFF ' +
      'FFFF EA00 4EF9 0008 9ADA',
  ),
])
const GT_BODY95_17 = GT_BODY95_18B.slice(0, 0x1b8)
GT_BODY95_17.set(hex('0C41 FFFE 672C 4A41 6B2E'), 0x68)
const GT_ENTRIES95_17 = [0, 4, 4, 8, 0xc, 0x10, 0x14, 0x18, 0x1c, 0x190]
const GT_VERSIONS95 = [
  { body: GT_BODY95, entries: [...GT_ENTRIES95_17, 0x1b8, 0x1ce, 0x2aa, 0x226, 0x280] },
  { body: GT_BODY95_18B, entries: [...GT_ENTRIES95_17, 0x1b8, 0x1ce, 0x250, 0x226, 0x280] },
  { body: GT_BODY95_18, entries: [...GT_ENTRIES95_17, 0x1b8, 0x1d6, 0x226] },
  { body: GT_BODY95_17, entries: GT_ENTRIES95_17 },
]
const GT_TABLE_A95 = 0x182
const GT_TABLE_B95 = 0x18c
// The places, in the order of each version's entries.
const GT_HOOKS95: Hook[] = [
  { at: 0x7bab6, original: hex('302A 0052 31C0 B3C2') },
  { at: 0x7b9e6, original: hex('31E8 0052 BAD8') },
  { at: 0x7c220, original: hex('31E8 0052 BAD8') },
  { at: 0x7b446, original: hex('50F8 B3C2 0838 0004 BEF0') },
  { at: 0x84be8, original: hex('08F8 0004 BEF4') },
  { at: 0x9ca0, original: hex('4278 C02C 4278 C196') },
  { at: 0x922c2, original: hex('7C0E 43FA 0148') },
  { at: 0x922d0, original: hex('3C3C 000A 43FA 0226') },
  { at: 0x84502, original: hex('50F8 B3C2 177C 0010 005E') },
  { at: 0x7b142, original: hex('6100 13B2 6000 02DE') },
  { at: 0x7c1be, original: hex('08B8 0002 BEFA') },
  { at: 0x846a0, original: hex('3038 B38A 3238 B38C') },
  { at: 0x8129e, original: hex('4EB9 0008 9ADA') },
  { at: 0x8142c, original: hex('31D2 BB82 31EA 0014 BB84') },
  { at: 0x7bdd0, original: hex('50F8 BBA6 0C6B 000D 0024') },
]
const GT_LIMITS95 = [
  { at: 0x92120, original: 0x70, hacked: 0x80 },
  { at: 0x9212e, original: 0x30, hacked: 0x40 },
]
const GT_ROW95 = Uint8Array.from([...hex('0010'), ...ascii('Give/Takeaways'), ...hex('2878 287A')])
// A table of the ROM's: `rows` rows of a label and two offsets.
function gtTable95(rom: Uint8Array, at: number, rows: number): Uint8Array | null {
  let end = at
  for (let i = 0; i < rows; i++) {
    const length = readU16(rom, end)
    if (length < 2 || length > 40 || length % 2) return null
    end += length + 4
  }
  return rom.slice(at, end)
}
// The code, with the ROM's two tables and the row after each, its lea (pc)s' extension words set to them.
function gtCode95(rom: Uint8Array, body = GT_BODY95): Uint8Array | null {
  const withPen = gtTable95(rom, 0x9240e, 15)
  const noPen = gtTable95(rom, 0x924fc, 11)
  if (!withPen || !noPen) return null
  const code = new Uint8Array(body.length + withPen.length + noPen.length + 2 * GT_ROW95.length)
  code.set(body)
  let at = body.length
  const tableA = at
  code.set(withPen, at)
  code.set(GT_ROW95, (at += withPen.length))
  const tableB = (at += GT_ROW95.length)
  code.set(noPen, at)
  code.set(GT_ROW95, at + noPen.length)
  writeU16(code, GT_TABLE_A95, tableA - GT_TABLE_A95)
  writeU16(code, GT_TABLE_B95, tableB - GT_TABLE_B95)
  return code
}
// Where the code is, how long, how many hooks it has and which version it is (its place in GT_VERSIONS95).
function gtIn95(rom: Uint8Array): { base: number; length: number; hooks: number; version: number } | null {
  const base = hookTarget(rom, GT_HOOKS95[0])
  if (base === null) return null
  if (!GT_LIMITS95.every((l) => readU16(rom, l.at) === l.hacked)) return null
  for (const [version, { body, entries }] of GT_VERSIONS95.entries()) {
    const code = gtCode95(rom, body)
    if (!code || base + code.length > rom.length || !matches(rom, base, code)) continue
    if (!entries.every((entry, i) => hookTarget(rom, GT_HOOKS95[i]) === base + entry)) return null
    // An earlier version's: the places it has no hook at as the game has them.
    if (!GT_HOOKS95.slice(entries.length).every((hook) => matches(rom, hook.at, hook.original))) return null
    return { base, length: code.length, hooks: entries.length, version }
  }
  return null
}
// Whether this ROM has NOSE4Web's earlier giveaways and takeaways (the counts read as on, and the current version goes
// in whenever the hacks are applied with them on).
export function nhl95GiveawaysOutdated(rom: Uint8Array): boolean {
  const found = gtIn95(rom)
  return found !== null && found.version !== 0
}
// Player Stats pages (game stats only): Giveaways and Takeaways past Penalty Minutes (or Checks For), then Blocked
// Shots (blockedShots), then Time On Ice, each when it is on, at the time on ice's five places (entries +0 col, +4
// title, +8 head, +C get, +10 row). The pages with blocked shots are NHL 94's (hacks.ts GP_CODES) with the same
// NHL '95 addresses as the giveaway-only ones (which they are, byte for byte, translated so), and the counts at
// $FFEA90.
const GP_CODES95: { gv: boolean; blk: boolean; toi: boolean; code: Uint8Array }[] = [false, true].map((toi) => ({
  gv: true,
  blk: false,
  toi,
  code: hex(
    toi
      ? '6000 0012 6000 0030 6000 006E 6000 00D6 6000 012A 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 019A 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 0156 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D5E 0C43 0003 6D58 0C78 0007 D276 6732 2F09 43FA 0134 0C43 0004 6604 43FA 0130 31FC 8000 AC44 3038 D276 5540 B043 6606 31FC C000 AC44 4EB9 0007 C6E6 225F D2D1 4E75 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0102 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D42 0C41 0007 6722 327C EA10 0C41 0006 6604 43E9 0040 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0138 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D276 6D74 0C45 0003 6D6E 0C78 0007 D276 673A 4240 1014 3205 5441 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC 8000 AC44 3005 5440 B078 D276 6606 31FC C000 AC44 4EB9 0007 C822 43FA 0038 4E75 4240 1014 7207 4EB9 0009 2A24 3002 4EB9 0007 D0BC 5678 AC40 31FC C000 AC44 4EB9 0007 C822 43FA 000E 7A04 4E75 7204 4EF9 0007 D154 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020'
      : '6000 0012 6000 0030 6000 006E 6000 00B0 6000 00E4 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 0116 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 00DC 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D38 0C43 0003 6D32 2F09 43FA 00C2 0C43 0004 6604 43FA 00BE 31FC 8000 AC44 3038 D276 5540 B043 6606 31FC C000 AC44 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D22 327C EA10 0C41 0006 6604 43E9 0040 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D276 6D40 0C45 0003 6D3A 4240 1014 3205 5441 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC 8000 AC44 3005 5440 B078 D276 6606 31FC C000 AC44 4EB9 0007 C822 43FA 000C 4E75 7204 4EF9 0007 D154 0002 0004 005D 0006 2020 4756 0006 2020 544B 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 2020',
  ),
}))
GP_CODES95.push(
  // The current versions: their heading ' BLK    ' also clears the next column's, as Time On Ice's does.
  { gv: false, blk: true, toi: false, code: hex('6000 0012 6000 0030 6000 006E 6000 0088 6000 00A2 0C40 FFFF 6D14 4A47 6608 0C40 0005 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 0102 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 00CA 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D10 0C43 0003 6D0A 0C78 0005 D276 6700 0046 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D08 0C41 0005 6700 0044 B042 4E75 0C78 0005 D276 6D10 0C45 0003 6D0A 0C78 0005 D276 6700 0040 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0056 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 000A 2042 4C4B 2020 2020 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: false, blk: true, toi: true, code: hex('6000 0012 6000 0030 6000 006E 6000 00AE 6000 00E8 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 0186 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 0144 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D36 0C43 0003 6D30 0C78 0006 D276 670A 0C78 0005 D276 6700 00B8 0C43 0003 6614 31FC C000 AC44 2F09 43FA 010C 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D28 0C41 0006 6708 0C41 0005 6700 0092 3400 D442 0642 0138 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D276 6D44 0C45 0003 6D3E 0C78 0006 D276 670A 0C78 0005 D276 6700 006C 4240 1014 7206 4EB9 0009 2A24 3002 4EB9 0007 D0BC 5678 AC40 31FC C000 AC44 4EB9 0007 C822 43FA 006E 7A04 4E75 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0060 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 000A 2020 2020 2054 4F49 000A 2042 4C4B 2020 2020 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  { gv: true, blk: true, toi: false, code: hex('6000 0012 6000 0030 6000 006E 6000 00BA 6000 00F6 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 019C 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 0158 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D42 0C43 0003 6D3C 0C78 0007 D276 6700 00D4 2F09 43FA 0134 0C43 0004 6604 43FA 0130 31FC 8000 AC44 3038 D276 5540 B043 6606 31FC C000 AC44 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D2A 0C41 0007 6700 00A0 327C EA10 0C41 0006 6604 43E9 0040 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D276 6D4A 0C45 0003 6D44 0C78 0007 D276 6700 007A 4240 1014 3205 5441 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC 8000 AC44 3005 5440 B078 D276 6606 31FC C000 AC44 4EB9 0007 C822 43FA 006C 4E75 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0062 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2042 4C4B 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: true, blk: true, toi: true, code: hex('6000 0012 6000 0030 6000 006E 6000 00E0 6000 013C 0C40 FFFF 6D14 4A47 6608 0C40 0008 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 0220 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 01D2 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D68 0C43 0003 6D62 0C78 0008 D276 673C 0C78 0007 D276 6700 0146 2F09 43FA 01A6 0C43 0004 6604 43FA 01A2 31FC 8000 AC44 3038 D276 5540 B043 6606 31FC C000 AC44 4EB9 0007 C6E6 225F D2D1 4E75 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0174 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D4A 0C41 0008 672A 0C41 0007 6700 00EE 327C EA10 0C41 0006 6604 43E9 0040 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0138 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D276 6D7E 0C45 0003 6D78 0C78 0008 D276 6744 0C78 0007 D276 6700 00A6 4240 1014 3205 5441 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC 8000 AC44 3005 5440 B078 D276 6606 31FC C000 AC44 4EB9 0007 C822 43FA 0098 4E75 4240 1014 7208 4EB9 0009 2A24 3002 4EB9 0007 D0BC 5678 AC40 31FC C000 AC44 4EB9 0007 C822 43FA 006E 7A04 4E75 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 006C 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 000A 2042 4C4B 2020 2020 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  // The first versions (b174169), whose heading ' BLK' left the previous page's in the next column: recognised, and
  // replaced when the hacks are next applied.
  { gv: false, blk: true, toi: false, code: hex('6000 0012 6000 0030 6000 006E 6000 0088 6000 00A2 0C40 FFFF 6D14 4A47 6608 0C40 0005 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 00FE 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 00CA 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D10 0C43 0003 6D0A 0C78 0005 D276 6700 0046 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D08 0C41 0005 6700 0044 B042 4E75 0C78 0005 D276 6D10 0C45 0003 6D0A 0C78 0005 D276 6700 0040 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0056 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 0006 2042 4C4B 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: false, blk: true, toi: true, code: hex('6000 0012 6000 0030 6000 006E 6000 00AE 6000 00E8 0C40 FFFF 6D14 4A47 6608 0C40 0006 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 0182 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 0144 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D36 0C43 0003 6D30 0C78 0006 D276 670A 0C78 0005 D276 6700 00B8 0C43 0003 6614 31FC C000 AC44 2F09 43FA 010C 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D28 0C41 0006 6708 0C41 0005 6700 0092 3400 D442 0642 0138 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D276 6D44 0C45 0003 6D3E 0C78 0006 D276 670A 0C78 0005 D276 6700 006C 4240 1014 7206 4EB9 0009 2A24 3002 4EB9 0007 D0BC 5678 AC40 31FC C000 AC44 4EB9 0007 C822 43FA 006E 7A04 4E75 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0060 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7205 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 000A 2020 2020 2054 4F49 0006 2042 4C4B 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
  { gv: true, blk: true, toi: false, code: hex('6000 0012 6000 0030 6000 006E 6000 00BA 6000 00F6 0C40 FFFF 6D14 4A47 6608 0C40 0007 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 0198 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 0158 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D42 0C43 0003 6D3C 0C78 0007 D276 6700 00D4 2F09 43FA 0134 0C43 0004 6604 43FA 0130 31FC 8000 AC44 3038 D276 5540 B043 6606 31FC C000 AC44 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D2A 0C41 0007 6700 00A0 327C EA10 0C41 0006 6604 43E9 0040 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 B042 4E75 0C78 0005 D276 6D4A 0C45 0003 6D44 0C78 0007 D276 6700 007A 4240 1014 3205 5441 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC 8000 AC44 3005 5440 B078 D276 6606 31FC C000 AC44 4EB9 0007 C822 43FA 006C 4E75 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0062 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 0006 2042 4C4B 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 2020') },
  { gv: true, blk: true, toi: true, code: hex('6000 0012 6000 0030 6000 006E 6000 00E0 6000 013C 0C40 FFFF 6D14 4A47 6608 0C40 0008 6E0A 4E75 0C40 0004 6E02 4E75 588F 4EF9 0009 26E8 3038 D276 0C40 0005 6D0C 43FA 021C 5B40 4EF9 0007 CB38 43F9 0009 2B04 5240 4EB9 0007 CB38 0C78 0004 D276 6614 4A47 6610 5378 AC40 43FA 01D2 7000 4EF9 0007 CB38 4E75 0C78 0005 D276 6D68 0C43 0003 6D62 0C78 0008 D276 673C 0C78 0007 D276 6700 0146 2F09 43FA 01A6 0C43 0004 6604 43FA 01A2 31FC 8000 AC44 3038 D276 5540 B043 6606 31FC C000 AC44 4EB9 0007 C6E6 225F D2D1 4E75 0C43 0003 6614 31FC C000 AC44 2F09 43FA 0174 4EB9 0007 C6E6 225F D2D1 4E75 4EF9 0007 C6E6 3400 302F 0004 2F57 0002 548F 0C41 0005 6D4A 0C41 0008 672A 0C41 0007 6700 00EE 327C EA10 0C41 0006 6604 43E9 0040 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 3400 D442 0642 0138 3432 2000 0C42 176F 6304 343C 176F 588F 4E75 B042 4E75 0C78 0005 D276 6D7E 0C45 0003 6D78 0C78 0008 D276 6744 0C78 0007 D276 6700 00A6 4240 1014 3205 5441 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC 8000 AC44 3005 5440 B078 D276 6606 31FC C000 AC44 4EB9 0007 C822 43FA 0098 4E75 4240 1014 7208 4EB9 0009 2A24 3002 4EB9 0007 D0BC 5678 AC40 31FC C000 AC44 4EB9 0007 C822 43FA 006E 7A04 4E75 7204 4EF9 0007 D154 0C43 0003 6614 31FC C000 AC44 2F09 43FA 006C 4EB9 0007 C6E6 225F D2D1 4E75 327C EA90 B4FC C288 6704 43E9 0020 4242 1431 0000 588F 4E75 4240 1014 7207 4EB9 0009 2A24 3002 7204 4EB9 0007 D154 31FC C000 AC44 4EB9 0007 C822 43FA 0006 7A04 4E75 0002 0004 005D 0006 2020 4756 0006 2020 544B 000A 2020 2020 2054 4F49 0006 2042 4C4B 0016 5B20 2020 2047 6976 6561 7761 7973 2020 2020 205D 0016 5B20 2020 2054 616B 6561 7761 7973 2020 2020 205D 0016 5B20 2042 6C6F 636B 6564 2053 686F 7473 2020 205D 0016 5B20 2020 2054 696D 6520 4F6E 2049 6365 2020 2020') },
)
// The pages' codes, as the editor knows them, the current ones first (for the tests).
export function nhl95PlayerStatsPageCodes(): readonly { gv: boolean; blk: boolean; toi: boolean; code: Uint8Array }[] {
  return GP_CODES95
}
// Whether this ROM has the first version of the blocked shots page (its heading left the next column's): blocked
// shots read as on, and the current version goes in when the hacks are applied with them on.
export function nhl95BlockedShotsOutdated(rom: Uint8Array): boolean {
  const found = gpPages95(rom)
  if (!found?.blk) return false
  const now = GP_CODES95.find((c) => c.gv === found.gv && c.blk && c.toi === found.toi)!
  return !matches(rom, found.base, now.code)
}
const GP_ENTRIES95: Record<ToiKey, number> = { col: 0, title: 4, head: 8, get: 0xc, row: 0x10 }
function gpPages95(rom: Uint8Array): { base: number; gv: boolean; blk: boolean; toi: boolean; length: number } | null {
  const base = hookTarget(rom, TOI_HOOKS95.col)
  if (base === null) return null
  for (const { gv, blk, toi, code } of GP_CODES95) {
    if (base + code.length > rom.length || !matches(rom, base, code)) continue
    if (TOI_KEYS95.every((key) => hookTarget(rom, TOI_HOOKS95[key]) === base + GP_ENTRIES95[key])) return { base, gv, blk, toi, length: code.length }
  }
  return null
}
function removePages95(rom: Uint8Array): void {
  const found = gpPages95(rom)
  if (!found) return
  erase(rom, found.base, found.length)
  for (const key of TOI_KEYS95) rom.set(TOI_HOOKS95[key].original, TOI_HOOKS95[key].at)
}
// With giveaways or blocked shots on, the pages, where the five places are as the original game has them.
function applyPages95(work: Work, pages: { gv: boolean; blk: boolean; toi: boolean }): void {
  if (!TOI_KEYS95.every((key) => matches(work.rom, TOI_HOOKS95[key].at, TOI_HOOKS95[key].original))) return
  const { code } = GP_CODES95.find((c) => c.gv === pages.gv && c.blk === pages.blk && c.toi === pages.toi)!
  const base = placeCode(work, code)
  for (const key of TOI_KEYS95) writeHook(work.rom, TOI_HOOKS95[key], base + GP_ENTRIES95[key])
}
const giveaways95: Part<boolean> = {
  detect(rom) {
    if (gtIn95(rom) !== null) return true
    if (gpPages95(rom)?.gv) return undefined
    // The Game Stats places (GT_HOOKS95 6 and 7, and the scroll limits) may hold blocked shots' row.
    const row = blkIn95(rom)?.rows === true
    const original =
      GT_HOOKS95.every((hook, i) => matches(rom, hook.at, hook.original) || (row && GT_TABLE_HOOKS95.includes(i))) &&
      (row || GT_LIMITS95.every((l) => readU16(rom, l.at) === l.original))
    return original && gtCode95(rom) !== null ? false : undefined
  },
  remove(rom) {
    removePages95(rom)
    const found = gtIn95(rom)
    if (!found) return
    erase(rom, found.base, found.length)
    for (const hook of GT_HOOKS95.slice(0, found.hooks)) rom.set(hook.original, hook.at)
    for (const l of GT_LIMITS95) writeU16(rom, l.at, l.original)
  },
  apply(work, value) {
    if (!value) return
    const base = placeCode(work, gtCode95(work.rom)!)
    GT_VERSIONS95[0].entries.forEach((entry, i) => writeHook(work.rom, GT_HOOKS95[i], base + entry))
    for (const l of GT_LIMITS95) writeU16(work.rom, l.at, l.hacked)
  },
}
const timeOnIce95: Part<boolean> = {
  detect(rom) {
    const pages = gpPages95(rom)
    // The giveaway or blocked shots pages without their counting code: left alone, as those are.
    if (pages) return (pages.gv && gtIn95(rom) === null) || (pages.blk && blkIn95(rom) === null) ? undefined : pages.toi
    const states = toiParts95.map(({ part }) => part.detect(rom))
    if (states.every((state) => state === false)) return false
    return states.every((state) => state === true) ? true : undefined
  },
  remove(rom) {
    removePages95(rom)
    for (const { part } of toiParts95) part.remove(rom)
  },
  apply(work, value) {
    for (const { part } of toiParts95) part.apply(work, value)
  },
}

// Blocked shots: NHL 94's (hacks.ts, blockedShots, BLK_CODE) with NHL '95's addresses. Each skater's blocked shots:
// a shot of the other team's that their body stops, while sf2shot (sflags2 $BEF4 bit 4, set by doshot, cleared by
// a2touchpuck, wallcoll and ChkShotStat) still stands, the shooter (shotplayer $BAD6, the spot doshot keeps as it sets
// sf2shot; SortCords $AC62) on the other team; not in a highlight (gmode $BEF0 bit 4) or a shootout (gmode2 $BF00 bit
// 0), not a goalie (position $34). The hook: puckbody's first instruction, btst #pf3onetimer,pflags3(a2) at $7BCA8,
// whose code repeats that test and returns its flags, and in between puckbody's own test for .hit (Zpos $18 above 8,
// or d0's low four bits 0). Retail NHL '95 never reaches puckbody: the skater body test's y check is a move where a cmp
// belongs (bodyBlockFix, above), so pucks pass through skaters and this counts nothing; it needs that fix on. The
// counts, a byte a roster place (pnum $66, 32 a team, home first, to 255), at $FFEA90-$FFEACF, just past giveaways'
// takeaways ($FFEA50-$FFEA8F); each team's total a word at team struct + $287C (home $FFEB04, visitors $FFEE6A),
// past giveaways' +$2878 / +$287A. Cleared at each game's start: StartGame's .noso jsr restoreteams ($9CB0, after
// fight momentum's $9CA8); the code clears, then jumps to restoreteams. Game Stats gets a Blocked Shots row with the
// teams' totals only with giveaways off (the table takes one more row at most, and Give/Takeaways takes it), at the
// same places and scroll limits as giveaways' row (GT_HOOKS95 6 and 7, GT_LIMITS95); Player Stats a Blocked Shots page
// (GP_CODES95). The same bytes in NHL_95, W18 and W18p.
const BLK_CODE95 = hex(
  '6000 000E 6000 00A6 6000 00C4 6000 00C8 082A 0003 0064 6702 4E75 48E7 6080 0C6B 0008 0018 6E08 3200 0241 000F 6672 0838 0004 BEF4 676A 0838 0004 BEF0 6662 0838 0000 BF00 665A 4A6A 0034 6754 3238 BAD6 0C41 000B 624A EF49 41F8 AC62 D0C1 1428 0062 122A 0062 B302 0802 0006 6732 4241 122A 0066 0C41 0020 6426 41F8 EB04 082A 0006 0062 6708 0641 0020 41F8 EE6A 5250 41F8 EA90 0C30 00FF 1000 6704 5230 1000 4CDF 0106 082A 0003 0064 4E75 48E7 8080 41F8 EA90 700F 4298 51C8 FFFC 4278 EB04 4278 EE6A 4CDF 0101 4EF9 0008 3D3E 7C0F 43FA FFFC 4E75 3C3C 000B 43FA FFFA 4E75',
)
// The Game Stats tables' lea (pc) extension words in BLK_CODE95.
const BLK_TABLE_A95 = 0xd2
const BLK_TABLE_B95 = 0xdc
const BLK_HOOKS95: [Hook, number][] = [
  [{ at: 0x7bca8, original: hex('082A 0003 0064') }, 0],
  [{ at: 0x9cb0, original: hex('4EB9 0008 3D3E') }, 4],
]
// The Game Stats places, by their place in GT_HOOKS95, and BLK_CODE95's entries for them.
const GT_TABLE_HOOKS95 = [6, 7]
const BLK_TABLE_ENTRIES95 = [8, 0xc]
const BLK_ROW95 = Uint8Array.from([...hex('0010'), ...ascii('Blocked Shots '), ...hex('287C FFFF')])
// The code, with the ROM's two tables and the row after each.
function blkCode95(rom: Uint8Array): Uint8Array | null {
  const withPen = gtTable95(rom, 0x9240e, 15)
  const noPen = gtTable95(rom, 0x924fc, 11)
  if (!withPen || !noPen) return null
  const code = new Uint8Array(BLK_CODE95.length + withPen.length + noPen.length + 2 * BLK_ROW95.length)
  code.set(BLK_CODE95)
  let at = BLK_CODE95.length
  const tableA = at
  code.set(withPen, at)
  code.set(BLK_ROW95, (at += withPen.length))
  const tableB = (at += BLK_ROW95.length)
  code.set(noPen, at)
  code.set(BLK_ROW95, at + noPen.length)
  writeU16(code, BLK_TABLE_A95, tableA - BLK_TABLE_A95)
  writeU16(code, BLK_TABLE_B95, tableB - BLK_TABLE_B95)
  return code
}
// Where the code is, how long, and whether it has the Game Stats row.
function blkIn95(rom: Uint8Array): { base: number; length: number; rows: boolean } | null {
  const base = hookTarget(rom, BLK_HOOKS95[0][0])
  if (base === null) return null
  const code = blkCode95(rom)
  if (!code || base + code.length > rom.length || !matches(rom, base, code)) return null
  if (!BLK_HOOKS95.every(([hook, entry]) => hookTarget(rom, hook) === base + entry)) return null
  const tables = GT_TABLE_HOOKS95.map((i, n) => hookTarget(rom, GT_HOOKS95[i]) === base + BLK_TABLE_ENTRIES95[n])
  if (tables[0] !== tables[1]) return null
  const rows = tables[0]
  if (rows && !GT_LIMITS95.every((l) => readU16(rom, l.at) === l.hacked)) return null
  return { base, length: code.length, rows }
}
// The box-score QR code: NHL 94's (hacks.ts, boxScoreQr) at NHL '95's places (boxqr.ts NHL95_QR). Counts from
// giveaways ($FFEA10 / $FFEA50) and blocked shots ($FFEA90), 32 a team, where those are in.
const boxScoreQr95: Part<boolean> = {
  detect(rom) {
    const target = genesisQrTarget(rom, NHL95_QR)
    return target === null ? false : target === undefined ? undefined : true
  },
  remove(rom) {
    genesisQrRemove(rom, NHL95_QR)
    qrMenu95Remove(rom)
  },
  apply(work, value) {
    if (!value) return
    boxScoreQrCode95(work)
    const show = genesisQrTarget(work.rom, NHL95_QR)
    if (typeof show === 'number' && qrMenu95Site(work.rom)) qrMenu95Apply(work, show + BOXQR68K_SHOW)
  },
}

// The QR code from the end-of-game menu and after the game (docs/asm/boxqrmenu95.asm). '95 has no end-of-game menu:
// at game over Intermission runs the pause menu, whose STATS tab shows StatsMenus + menuitemoffset (0 regular games,
// $74 playoffs, $F0 season games). SetStatsMenuItems' move.l #StatsMenus,(menulist).l at $7E7A8 becomes jsr code + 4
// and 2 nops: at gsp 4, menuitemoffset then leads to NOSE4Web's copy of its list, with QR CODE last. "QR code after the
// game": Intermission's jsr UpdateRecords at $9FE2 (only at gsp 4) becomes jsr code + 8, which shows the code (not in
// a shootout-only game or Practice Mode) and leaves the screen black for the pause menu, keeping smallfontchars,
// which Pausemode keeps from its start, and with sflags12 bit 0 set meanwhile so any team's pad works it.
const QR_MENU95_CODE = hex(`
6000000A6000001E6000006861064EF90008546E700D72184EB90009C5B8207A00924ED023FC0007F48AFFFFCAE20C780004C020663A48E7C080
2039FFFFCAEA41FA007472004A80671458480C8000000074670A58480C80000000F0660E221004810007F48A23C1FFFFCAEA4CDF01034E754EB9
0009C01A08380000BF00663008380007BF06662848E7FFFE3F38AC161F38BF0E08F80000BF0E6100FF784EB90007A02A11DFBF0E31DFAC164CDF
7FFF4E75`)
const QR_MENU95_SHOW = QR_MENU95_CODE.length
const QR_MENU95_COPIES = QR_MENU95_SHOW + 4
const QR_MENU95_LISTS = QR_MENU95_COPIES + 12
const STATS_MENUS95 = 0x7f48a
const STATS_LIST_OFFSETS95 = [0, 0x74, 0xf0]
const QR_LISTS_HOOK95: Hook = { at: 0x7e7a8, original: hex('23FC 0007F48A FFFFCAE2') }
const QR_AFTER_HOOK95: Hook = { at: 0x9fe2, original: hex('4EB9 0009C01A') }
// What must be as the original game has it: SetStatsMenuItems' rts, what comes before the after hook (the gsp 4 test
// and the clock cleared), SetupScreen ($9C5B8) and ExitStatsScreen ($8546E).
const QR_MENU95_CHECKS: [number, Uint8Array][] = [
  [0x7e7b2, hex('4E75')],
  [0x9fd2, hex('0C78 0004 C020 6600 000E 31FC 0000 C022')],
  [0x9c5b8, hex('48E7 C020 4EB9 0007 A02A')],
  [0x8546e, hex('4EB9 0007 A02A 4EF9 0007 E536')],
]
const QR_ITEM95 = 0x12
const QR_ITEM95_TEXT = '    QR CODE     '
// The tab shows 4 items at a time and scrolls; the PAUSE tab has 7.
const statsList95 = (rom: Uint8Array, at: number) => genesisMenuList(rom, at, QR_ITEM95, 8)

// `throughShotMap`: the shot map's list code, with no QR code's under it, holding the hook counts as the original's.
function qrMenu95Site(rom: Uint8Array, throughShotMap = false): boolean {
  const shotMap = throughShotMap ? shotMapMenu95(rom) : null
  return (
    (matches(rom, QR_LISTS_HOOK95.at, QR_LISTS_HOOK95.original) || (shotMap !== null && readU32(rom, shotMap + SM_PREV95) === 0)) &&
    QR_MENU95_CHECKS.every(([at, code]) => matches(rom, at, code)) &&
    STATS_LIST_OFFSETS95.every((o) => statsList95(rom, STATS_MENUS95 + o) !== null)
  )
}

// Where the code is, if the STATS tab's hook calls it (itself, or through the shot map's list code).
function qrMenu95Base(rom: Uint8Array): number | null {
  if (rom.length < QR_LISTS_HOOK95.at + 10 || readU16(rom, QR_LISTS_HOOK95.at) !== 0x4eb9) return null
  const shotMap = shotMapMenu95(rom)
  const base = (shotMap === null ? readU32(rom, QR_LISTS_HOOK95.at + 2) : readU32(rom, shotMap + SM_PREV95)) - 4
  return base >= 0 && matches(rom, base, QR_MENU95_CODE) ? base : null
}

function qrMenu95Remove(rom: Uint8Array): void {
  // The shot map's lists sit on top of this one's, and take the hook this one's menu item needs: out first, whether
  // or not this one is in (its step comes after and puts it back).
  shotMap95.remove(rom)
  const base = qrMenu95Base(rom)
  if (base === null) return
  rom.set(QR_LISTS_HOOK95.original, QR_LISTS_HOOK95.at)
  // "QR code after the game" goes with it (its step comes after this one's).
  if (readU16(rom, QR_AFTER_HOOK95.at) === 0x4eb9 && readU32(rom, QR_AFTER_HOOK95.at + 2) === base + 8) rom.set(QR_AFTER_HOOK95.original, QR_AFTER_HOOK95.at)
  let end = base + QR_MENU95_LISTS
  for (let i = 0; i < STATS_LIST_OFFSETS95.length; i++) end += (statsList95(rom, end)?.length ?? 0) + MENU_LIST_END.length
  rom.fill(0xff, base, end)
}

function qrMenu95Apply(work: Work, show: number): void {
  const lists = STATS_LIST_OFFSETS95.map((o) => statsList95(work.rom, STATS_MENUS95 + o)!)
  const size = QR_MENU95_LISTS + lists.reduce((sum, list) => sum + list.length + QR_ITEM95 + 4 + MENU_LIST_END.length, 0)
  const claimed = claimSpace95(work.rom, size, true, true, true)
  if (!claimed) throw new Nhl95HackError(`This ROM has no room left for this hack.${fullRomReason(work.rom)}`)
  work.rom = claimed.rom
  const base = claimed.at
  const blob = new Uint8Array(size)
  blob.set(QR_MENU95_CODE)
  const view = new DataView(blob.buffer)
  view.setUint32(QR_MENU95_SHOW, show)
  let at = QR_MENU95_LISTS
  lists.forEach((list, i) => {
    view.setUint32(QR_MENU95_COPIES + 4 * i, base + at)
    blob.set(list, at)
    at += list.length
    view.setUint16(at, QR_ITEM95)
    blob.set(Uint8Array.from(QR_ITEM95_TEXT, (c) => c.charCodeAt(0)), at + 2)
    view.setUint32(at + QR_ITEM95, base)
    at += QR_ITEM95 + 4
    blob.set(MENU_LIST_END, at)
    at += MENU_LIST_END.length
  })
  work.rom.set(blob, base)
  writeHook(work.rom, QR_LISTS_HOOK95, base + 4)
}

// An earlier version of the QR code: the first one's highlight test, or no QR CODE item where the lists could take it.
export function nhl95BoxScoreQrOutdated(rom: Uint8Array): boolean {
  if (boxScoreQr95.detect(rom) !== true) return false
  return genesisQrEarlier(rom, NHL95_QR) || (qrMenu95Base(rom) === null && qrMenu95Site(rom, true))
}

const boxScoreQrAfter95: Part<boolean> = {
  detect(rom) {
    if (matches(rom, QR_AFTER_HOOK95.at, QR_AFTER_HOOK95.original)) return false
    const base = qrMenu95Base(rom)
    if (base === null || readU16(rom, QR_AFTER_HOOK95.at) !== 0x4eb9) return undefined
    return readU32(rom, QR_AFTER_HOOK95.at + 2) === base + 8 ? true : undefined
  },
  remove(rom) {
    if (boxScoreQrAfter95.detect(rom) === true) rom.set(QR_AFTER_HOOK95.original, QR_AFTER_HOOK95.at)
  },
  apply(work, value) {
    if (!value) return
    const base = qrMenu95Base(work.rom)
    if (base === null) {
      throw new Nhl95HackError(
        boxScoreQr95.detect(work.rom) === true
          ? "This ROM's pause menu is not the original game's, so the QR code cannot be shown after the game."
          : 'Showing the QR code after the game needs the box-score QR code on.',
      )
    }
    writeHook(work.rom, QR_AFTER_HOOK95, base + 8)
  },
}

// ------------------------------------------------------------- shot map
// NHL 94's shot map (hacks.ts shotMap, shotmap.ts) at NHL '95's places (docs/asm/shotmap95.asm): five hooks, none
// another option's, and SHOT MAP last on the pause menu's STATS tab (between periods, after the game and in a pause)
// through SetStatsMenuItems' move.l #StatsMenus,(menulist).l, the hook the QR code's menu item uses too
// (docs/asm/shotmapmenu95.asm): with the QR code in, this one's code calls the QR code's first, and its pairs take
// the QR code's lists as well. The QR code's step comes first, and its remove takes this out first.
const SHOTMAP_HOOKS95: [Hook, number][] = [
  [{ at: 0x84bee, original: hex('0C6B 176E 0058') }, SHOTMAP_SHOT],
  [{ at: 0x8abee, original: hex('08B8 0004 BEF4') }, SHOTMAP_COUNT],
  [{ at: 0x8ac5e, original: hex('302A 0052 6000 0016') }, SHOTMAP_SECOND],
  [{ at: 0x81492, original: hex('08B8 0004 BEF4') }, SHOTMAP_TOUCH],
  [{ at: 0x9bf2, original: hex('4EB9 0007 A4B0') }, SHOTMAP_START],
]
// After .foundplayer's jsr: bra.s .addShot ($8AC7A).
const SHOTMAP_SECOND_TAIL95 = 0x6014
const SM_PREV95 = SHOTMAP_MENU95.length
const SM_PAIRS95 = SM_PREV95 + 6
const SM_ITEM95_TEXT = '    SHOT MAP    '
const smList95 = (rom: Uint8Array, at: number) => (at + 4 <= rom.length ? genesisMenuList(rom, at, QR_ITEM95, 10) : null)

function shotMapIn95(rom: Uint8Array): number | null {
  const [hook, entry] = SHOTMAP_HOOKS95[0]
  if (readU16(rom, hook.at) !== 0x4eb9) return null
  const base = readU32(rom, hook.at + 2) - entry
  return base >= 0 && matches(rom, base, SHOTMAP95) ? base : null
}
const smHooked95 = (rom: Uint8Array, hook: Hook, target: number) =>
  readU16(rom, hook.at) === 0x4eb9 &&
  readU32(rom, hook.at + 2) === target &&
  (hook.original.length === 6 || readU16(rom, hook.at + 6) === SHOTMAP_SECOND_TAIL95)

// The STATS tab's list code, if the hook calls it.
function shotMapMenu95(rom: Uint8Array): number | null {
  if (rom.length < QR_LISTS_HOOK95.at + 10 || readU16(rom, QR_LISTS_HOOK95.at) !== 0x4eb9) return null
  const at = readU32(rom, QR_LISTS_HOOK95.at + 2)
  return at + SM_PAIRS95 <= rom.length && matches(rom, at, SHOTMAP_MENU95) ? at : null
}

function shotMapMenuRemove95(rom: Uint8Array): void {
  const at = shotMapMenu95(rom)
  if (at === null) return
  const prev = readU32(rom, at + SM_PREV95)
  if (prev) {
    writeU16(rom, QR_LISTS_HOOK95.at, 0x4eb9)
    writeU32(rom, QR_LISTS_HOOK95.at + 2, prev)
  } else rom.set(QR_LISTS_HOOK95.original, QR_LISTS_HOOK95.at)
  let end = at + SM_PAIRS95
  const pairs = readU16(rom, at + SM_PREV95 + 4)
  for (let i = 0; i < pairs; i++) {
    const copy = readU32(rom, at + SM_PAIRS95 + 8 * i + 4)
    end = Math.max(end, at + SM_PAIRS95 + 8 * pairs, copy + (smList95(rom, copy)?.length ?? 0) + MENU_LIST_END.length)
  }
  rom.fill(0xff, at, end)
}

function shotMapMenuApply95(work: Work, item: number): void {
  // The lists the tab can show: the game's, and the QR code's copies when it is in.
  const qr = qrMenu95Base(work.rom)
  const sources = STATS_LIST_OFFSETS95.map((o) => STATS_MENUS95 + o)
  if (qr !== null) STATS_LIST_OFFSETS95.forEach((_, i) => sources.push(readU32(work.rom, qr + QR_MENU95_COPIES + 4 * i)))
  const lists = sources.map((at) => smList95(work.rom, at))
  if (lists.some((list) => list === null)) throw new Nhl95HackError("This ROM's STATS tab is not the original game's, so the shot map cannot be added.")
  const qrItem = Uint8Array.from(QR_ITEM95_TEXT, (c) => c.charCodeAt(0))
  const size = SM_PAIRS95 + 8 * sources.length + lists.reduce((sum, list) => sum + list!.length + QR_ITEM95 + 4 + MENU_LIST_END.length, 0)
  const claimed = claimSpace95(work.rom, size, true, true, true)
  if (!claimed) throw new Nhl95HackError(`This ROM has no room left for this hack.${fullRomReason(work.rom)}`)
  work.rom = claimed.rom
  const base = claimed.at
  const blob = new Uint8Array(size)
  const view = new DataView(blob.buffer)
  blob.set(SHOTMAP_MENU95)
  view.setUint32(SM_PREV95, qr === null ? 0 : qr + 4)
  view.setUint16(SM_PREV95 + 4, sources.length)
  let at = SM_PAIRS95 + 8 * sources.length
  sources.forEach((source, i) => {
    const list = lists[i]!
    view.setUint32(SM_PAIRS95 + 8 * i, source)
    view.setUint32(SM_PAIRS95 + 8 * i + 4, base + at)
    // SHOT MAP last, or just before QR CODE where the QR code's item ends the list.
    const last = list.length - (QR_ITEM95 + 4)
    const split = last >= 0 && readU16(list, last) === QR_ITEM95 && qrItem.every((c, k) => list[last + 2 + k] === c) ? last : list.length
    blob.set(list.subarray(0, split), at)
    at += split
    view.setUint16(at, QR_ITEM95)
    blob.set(Uint8Array.from(SM_ITEM95_TEXT, (c) => c.charCodeAt(0)), at + 2)
    view.setUint32(at + QR_ITEM95, item)
    at += QR_ITEM95 + 4
    blob.set(list.subarray(split), at)
    at += list.length - split
    blob.set(MENU_LIST_END, at)
    at += MENU_LIST_END.length
  })
  work.rom.set(blob, base)
  writeHook(work.rom, QR_LISTS_HOOK95, base)
}

const shotMap95: Part<boolean> = {
  detect(rom) {
    if (SHOTMAP_HOOKS95.every(([hook]) => matches(rom, hook.at, hook.original))) return false
    const base = shotMapIn95(rom)
    if (base === null || !SHOTMAP_HOOKS95.every(([hook, entry]) => smHooked95(rom, hook, base + entry))) return undefined
    return shotMapMenu95(rom) !== null ? true : undefined
  },
  remove(rom) {
    const base = shotMapIn95(rom)
    if (base === null) return
    stickUnlink(rom)
    for (const [hook, entry] of SHOTMAP_HOOKS95) if (smHooked95(rom, hook, base + entry)) rom.set(hook.original, hook.at)
    shotMapMenuRemove95(rom)
    rom.fill(0xff, base, base + shotMapSize(NHL95_SHOTMAP))
  },
  apply(work, value) {
    if (!value) return
    const menuHook = matches(work.rom, QR_LISTS_HOOK95.at, QR_LISTS_HOOK95.original) || qrMenu95Base(work.rom) !== null
    if (!SHOTMAP_HOOKS95.every(([hook]) => matches(work.rom, hook.at, hook.original)) || !menuHook || !matches(work.rom, 0x7e7b2, hex('4E75'))) {
      throw new Nhl95HackError("This ROM's shot or menu code is not the original game's, so the shot map cannot be added.")
    }
    const size = shotMapSize(NHL95_SHOTMAP)
    const claimed = claimSpace95(work.rom, size, true, true, true)
    if (!claimed) throw new Nhl95HackError(`This ROM has no room left for this hack.${fullRomReason(work.rom)}`)
    work.rom = claimed.rom
    const base = claimed.at
    work.rom.set(shotMapBlob(base, NHL95_SHOTMAP), base)
    for (const [hook, entry] of SHOTMAP_HOOKS95) writeHook(work.rom, hook, base + entry)
    writeU16(work.rom, SHOTMAP_HOOKS95[2][0].at + 6, SHOTMAP_SECOND_TAIL95)
    shotMapMenuApply95(work, base + SHOTMAP_MENU)
    stickLink(work.rom)
  },
}

function boxScoreQrCode95(work: Work): void {
  const extras: BoxExtras = {
    pimIsChecks: matches(work.rom, PIM95.at, PIM95.hacked),
    ...(giveaways95.detect(work.rom) === true && { giveaways: { home: 0xffea10, away: 0xffea30 }, takeaways: { home: 0xffea50, away: 0xffea70 } }),
    ...(blockedShots95.detect(work.rom) === true && { blocks: { home: 0xffea90, away: 0xffeab0 } }),
  }
  work.rom = genesisQrApply(work.rom, NHL95_QR, genesisBoxSpec('nhl95', BOX_CAPACITY, extras), (rom, size) => {
    const claimed = claimSpace95(rom, size, true, true, true)
    if (!claimed) throw new Nhl95HackError(`This ROM has no room left for this hack.${fullRomReason(rom)}`)
    return claimed
  })
}

const blockedShots95: Part<boolean> = {
  detect(rom) {
    if (blkIn95(rom)) return true
    if (gpPages95(rom)?.blk) return undefined
    // Only where giveaways' code is known (in or out): their places and RAM are next to these.
    if (giveaways95.detect(rom) === undefined) return undefined
    return BLK_HOOKS95.every(([hook]) => matches(rom, hook.at, hook.original)) && blkCode95(rom) !== null ? false : undefined
  },
  remove(rom) {
    removePages95(rom)
    const found = blkIn95(rom)
    if (!found) return
    erase(rom, found.base, found.length)
    for (const [hook] of BLK_HOOKS95) rom.set(hook.original, hook.at)
    if (!found.rows) return
    for (const i of GT_TABLE_HOOKS95) rom.set(GT_HOOKS95[i].original, GT_HOOKS95[i].at)
    for (const l of GT_LIMITS95) writeU16(rom, l.at, l.original)
  },
  // After giveaways: its Game Stats row, when it is in, keeps the table's last place.
  apply(work, value) {
    if (!value) return
    const base = placeCode(work, blkCode95(work.rom)!)
    for (const [hook, entry] of BLK_HOOKS95) writeHook(work.rom, hook, base + entry)
    const free =
      GT_TABLE_HOOKS95.every((i) => matches(work.rom, GT_HOOKS95[i].at, GT_HOOKS95[i].original)) && GT_LIMITS95.every((l) => readU16(work.rom, l.at) === l.original)
    if (!free) return
    GT_TABLE_HOOKS95.forEach((i, n) => writeHook(work.rom, GT_HOOKS95[i], base + BLK_TABLE_ENTRIES95[n]))
    for (const l of GT_LIMITS95) writeU16(work.rom, l.at, l.hacked)
  },
}

// ----------------------------------------------------------------- ratings
// NHL 94's Ratings options where NHL '95 has the same code (the NHL95Genesis disassembly; the same bytes in the
// original game and the WN95HL's ROMs).
//
// The base weight: a weight step is 8 pounds counted up from 140 (weight(a3) = step x 8, which the collisions use;
// they add their own 140, $7ACE4, left alone), and only the screens show the pounds: the roster screen's AttribWeight
// (asl.w #3,d0 / addi.w #140,d0, $8566A) and Create Player's FieldWeight ($9944E), as NHL 94's one place ($8E92).
// So, as in NHL 94, it changes only what the screens show, and the editor's reading of a weight (games.ts reads it
// from $8566C).
const WEIGHT_SITES95 = [site(NHL95_WEIGHT_AT, '0640'), site(0x99450, '0640')]
const weightNumber95 = numberPart(WEIGHT_SITES95, NO_NHL95_HACKS.baseWeight)
const baseWeight95: Part<number> = {
  ...weightNumber95,
  detect(rom) {
    const base = weightNumber95.detect(rom)
    return base !== undefined && WEIGHT_BASES.includes(base) ? base : undefined
  },
}
// The hot and cold range: Create_HotCold_Table ($83E88) fills each player's 16 values with randomd0s of move.w #9,d0
// ($83E90, the word at $83E92), -9 to 8, as NHL 94's ($F70AC). AttributeCalc ($83CDE) adds the first / 3 to the
// rating x 5, as NHL 94's, so 2 or less leaves play as if there were none.
const hotColdRange95 = numberPart([site(0x83e92, '303C')], NO_NHL95_HACKS.hotColdRange)
// Clutch time, NHL 94's (hacks.ts) with NHL '95's addresses: AttributeCalc's end (andi.w #$FF,d3 / movem / rts,
// $83D34) becomes jmp to code that adds 3 to every working rating but Aggression (attribute $F in TempWord2, $BB12) in
// the last 2:00 (gameclock $C022 at most 120) of the third period (gsp $C020 = 2) with the score (team structs $C288
// and $C5EE, tmscore $C) within a goal; and the vblank's clock tick (subq.w #1,(gameclock).w / cmpi.w #61, $7A392,
// in VBlank, which saves every register) calls code that adds it to the 12 players' stored ratings (SortCords $AC62,
// $80 each, the same offsets as NHL 94's) when the clock reaches 2:00. NHL '95's setplayer lifts some ratings after
// AttributeCalc (BoostAttribute: d3 += (30 - d3) / 4), so there the +3 at a rebuild is about 2.
const CLUTCH_CALC_AT95 = 0x83d34
const CLUTCH_CALC_ORIGINAL95 = hex('0243 00FF 4CDF 0207 4E75')
const CLUTCH_CALC_CODE95 = hex('0243 00FF 0C78 000F BB12 672C 0C78 0002 C020 6624 0C78 0078 C022 621C 3038 C294 9078 C5FA 6A02 4440 0C40 0001 620A 5643 0C43 001E 6302 761E 4CDF 0207 4E75')
const CLUTCH_TICK95: Hook = { at: 0x7a392, original: hex('5378 C022 0C78 003D C022') }
const CLUTCH_TICK_CODE95 = hex(
  '5378 C022 0C78 0078 C022 664E 0C78 0002 C020 6646 0C78 0078 C022 623E 3038 C294 9078 C5FA 6A02 4440 0C40 0001 622C 41F8 AC62 720B 43FA 002C 7408 3019 1630 0000 5603 0C03 001E 6302 761E 1183 0000 51CA FFEA 41E8 0080 51C9 FFDC 0C78 003D C022 4E75 0068 0069 006C 006D 006E 0070 0071 0072 0075',
)
const OP_JMP = 0x4ef9
// Where AttributeCalc's jmp goes, if it is there and goes to the clutch code.
function clutchCalc95(rom: Uint8Array): number | null {
  if (readU16(rom, CLUTCH_CALC_AT95) !== OP_JMP || readU16(rom, CLUTCH_CALC_AT95 + 6) !== OP_NOP || readU16(rom, CLUTCH_CALC_AT95 + 8) !== OP_NOP) return null
  const target = readU32(rom, CLUTCH_CALC_AT95 + 2)
  return matches(rom, target, CLUTCH_CALC_CODE95) ? target : null
}
const clutchTime95: Part<boolean> = {
  detect(rom) {
    if (matches(rom, CLUTCH_CALC_AT95, CLUTCH_CALC_ORIGINAL95) && matches(rom, CLUTCH_TICK95.at, CLUTCH_TICK95.original)) return false
    return clutchCalc95(rom) !== null && hooked(rom, CLUTCH_TICK95, CLUTCH_TICK_CODE95) !== null ? true : undefined
  },
  remove(rom) {
    if (clutchTime95.detect(rom) !== true) return
    erase(rom, clutchCalc95(rom)!, CLUTCH_CALC_CODE95.length)
    rom.set(CLUTCH_CALC_ORIGINAL95, CLUTCH_CALC_AT95)
    erase(rom, hooked(rom, CLUTCH_TICK95, CLUTCH_TICK_CODE95)!, CLUTCH_TICK_CODE95.length)
    rom.set(CLUTCH_TICK95.original, CLUTCH_TICK95.at)
  },
  apply(work, value) {
    if (!value) return
    const target = placeCode(work, CLUTCH_CALC_CODE95)
    writeU16(work.rom, CLUTCH_CALC_AT95, OP_JMP)
    writeU32(work.rom, CLUTCH_CALC_AT95 + 2, target)
    writeU16(work.rom, CLUTCH_CALC_AT95 + 6, OP_NOP)
    writeU16(work.rom, CLUTCH_CALC_AT95 + 8, OP_NOP)
    hookTo(work, CLUTCH_TICK95, CLUTCH_TICK_CODE95)
  },
}

// ------------------------------------------------------------------ lines
// NHL 94's options for lines (hacks.ts, with what each does), where NHL '95 has the same routines (lines95.asm,
// faceoff95.asm). The same bytes in the original game and the WN95HL's ROMs. Not NHL 94's Hold A to change lines: NHL
// '95's doinput already opens the box without the dump (LineHoldTimer, then jmp SetLCmode with sflags5 bit 3 clear, at
// $84328-$8435A), and LineHoldFlag keeps letting go of A from picking a line.

// StartFaceoffLineChange's move.w #$258,temp1(a2) (home) and move.w #$168,temp2(a2) (visitors).
const LINE_BOX95 = { home: 0x885fa, away: 0x885ea }
const lineBoxTimes95 = (home: number, away: number) => [
  { at: LINE_BOX95.home, bytes: hex(`357C ${word(home)} 0040`) },
  { at: LINE_BOX95.away, bytes: hex(`357C ${word(away)} 0042`) },
]
const lineBoxSeconds95: Part<number> = {
  detect(rom) {
    const has = (home: number, away: number) => lineBoxTimes95(home, away).every((place) => matches(rom, place.at, place.bytes))
    if (has(0x258, 0x168)) return 0
    const seconds = readU16(rom, LINE_BOX95.home + 2) / 60
    return Number.isInteger(seconds) && seconds >= 1 && seconds <= 10 && has(seconds * 60, seconds * 60) ? seconds : undefined
  },
  remove: (rom) => lineBoxTimes95(0x258, 0x168).forEach((place) => rom.set(place.bytes, place.at)),
  apply: (work, value) => void (value > 0 && lineBoxTimes95(value * 60, value * 60).forEach((place) => work.rom.set(place.bytes, place.at))),
}

// Line changes Off plays Sc1. SetOriginalLines ($8A622) has NHL '95's lines from the save RAM or the team data: with
// line changes Off it copies line 1 (NLC) and lines 3-8 (two longs, addq.w #8,a0, twelve longs at $8A672). The addq
// first, in the same room, copies lines 2-8, Sc1 first, as with On. On has its own copy below it, and Auto is On by then
// (SetupStart). Off still reads where it did: On reads the save RAM's lines in a Regular Game too, where Off does not.
const offPlaysSc195 = once(() =>
  within(switchPart(0x8a672, hex('22D8 22D8 5048'), hex('5048 22D8 22D8')), [
    { at: 0x8a66a, bytes: hex('D0E8 0006 43EA 016C') },
    { at: 0x8a678, bytes: hex('303C 000B 22D8 51C8 FFFC 4E75') },
  ]),
)

// The NLC line when no line is chosen, as NHL 94's: a team on NLC has tmflags (+$30) bit 5 set, which nothing else uses
// (bits 0-4 are the game's; clearTeamStats clears the structs for each game), and tmline 0. NHL '95 takes its lines from
// the save RAM when that is good, with a season's trades worked into all eight of a team's lines, so its NLC line has to
// come from there too: SetOriginalLines, which reads the team's eight lines and copies lines 2-8 to tmlines with line
// changes On ($8A6BE, a0 = line 1), keeps line 1 at NLC_LINES95, 8 bytes a team, home first: just under the organ's
// $FFF800, in the RAM Match Viewer found unused. clearTeamStats (StartGame) calls it through setteams before every game,
// and the line editor's "Set Original Lines" calls it again with the same lines.
const NLC_LINES95 = 0xf7f0
// a1 = team a2's NLC line.
const NLC_LINE95 = `43F8 ${word(NLC_LINES95)} B4FC C288 6702 5049`
const NLC_PARTS95 = [
  // SetOriginalLines: moveq #13,d0 / addq.w #8,a0 / lea tmlines(a2),a1, the addq done by the two longs kept.
  hookedFix({ at: 0x8a6be, original: hex('700D 5048 43EA 016C') }, hex(`${NLC_LINE95} 22D8 22D8 700D 43EA 016C 4E75`), [], placeCode),
  // UpdateFaceoffLineChangeTimer's clr.w d2 / bsr.w lcfound: at even strength, then tmline 0, the flag and setpersonel.
  hookedFix(
    { at: 0x886a0, original: hex('4242 6100 1C26') },
    hex('4242 302A 0024 B4FC C288 6606 B078 C612 6004 B078 C2AC 6616 4EB9 0008 A2CA 426A 0016 08EA 0005 0030 4EF9 0008 36CC 4EF9 0008 A2CA'),
    [],
    placeCode,
  ),
  // lcfound's move.w d0,tmline(a2) / jsr setpersonel: a line picked clears the flag.
  hookedFix({ at: 0x8a2f2, original: hex('3540 0016 4EB9 0008 36CC') }, hex('3540 0016 08AA 0005 0030 4EF9 0008 36CC'), [], placeCode),
  // SetPlList's line.
  hookedFix({ at: 0x837a0, original: hex('43EA 016C 302A 0016 E740 D2C0') }, hex(`43EA 016C 302A 0016 6616 082A 0005 0030 670E ${NLC_LINE95} 4E75 E740 D2C0 4E75`), [], placeCode),
  // getlinee: line 7 is NLC, for the closed box's energy bar.
  hookedFix({ at: 0x8a386, original: hex('43EA 016C E740 D2C0') }, hex(`0C40 0007 670A 43EA 016C E740 D2C0 4E75 ${NLC_LINE95} 4E75`), [], placeCode),
  // SetLCmode2's closed box: line 7 for a flagged team. The bne.w .up moves past the jsr, to $8A118 as before.
  hookedFix(
    { at: 0x8a0e0, original: hex('B86A 002E 6600') },
    hex('B86A 002E 6612 302A 0016 660A 082A 0005 0030 6702 7007 B040 4E75'),
    [{ at: 0x8a0e6, original: hex('0032 302A 0016'), hacked: hex('6600 0030 4E71') }],
    placeCode,
  ),
  // DrawFaceoffWindow's two lines.
  hookedFix({ at: 0x88ec6, original: hex('3038 C29E 3238 C604') }, hex('3038 C29E 660A 0838 0005 C2B8 6702 7007 3238 C604 660A 0838 0005 C61E 6702 7207 4E75'), [], placeCode),
]
const NLC_AROUND95 = [
  { at: 0x8a6ba, bytes: hex('D0E8 0006') }, // adda.w LineSets(a0),a0
  { at: 0x8a6c6, bytes: hex('22D8 51C8 FFFC 4E75') },
  { at: 0x8a2ca, bytes: hex('3002 3542 002E') }, // lcfound
  { at: 0x836cc, bytes: hex('48E7 FCF8') }, // setpersonel
]

// linelist, 7 names of 6 bytes with SetLCmode right after it, and its readers' movea.l operands: the faceoff window's two
// and the line change box's, which read the copy with NLC's name too; the line editor's ($955E0) stays.
const LINELIST95 = 0x8a02c
const LINELIST_USES95 = [0x88ee8, 0x88efa, 0x8a104]
const LINELIST_EDITOR95 = 0x955e0
const linelistHere95 = (rom: Uint8Array) => Array.from({ length: 7 }, (_, k) => isLineEntry(rom, LINELIST95 + k * 6)).every(Boolean) && readU32(rom, LINELIST_EDITOR95) === LINELIST95
// The copy with NLC's name, if the readers all read one.
function nlcListIn95(rom: Uint8Array): number | null {
  const at = readU32(rom, LINELIST_USES95[0])
  if (!LINELIST_USES95.every((use) => readU32(rom, use) === at) || at === LINELIST95 || at + LINELIST_SIZE + NLC_NAME.length > rom.length) return null
  return isLineEntry(rom, at + LINELIST_SIZE) && matches(rom, at, rom.subarray(LINELIST95, LINELIST95 + LINELIST_SIZE)) ? at : null
}
const nlcDefault95: Part<boolean> = {
  detect(rom) {
    if (!linelistHere95(rom) || !NLC_AROUND95.every((each) => matches(rom, each.at, each.bytes))) return undefined
    const states = NLC_PARTS95.map((part) => part.detect(rom))
    if (states.every((state) => state === false) && LINELIST_USES95.every((use) => readU32(rom, use) === LINELIST95)) return false
    return states.every((state) => state === true) && nlcListIn95(rom) !== null ? true : undefined
  },
  remove(rom) {
    if (nlcDefault95.detect(rom) !== true) return
    erase(rom, nlcListIn95(rom)!, LINELIST_SIZE + NLC_NAME.length)
    for (const use of LINELIST_USES95) writeU32(rom, use, LINELIST95)
    NLC_PARTS95.forEach((part) => part.remove(rom))
  },
  apply(work, value) {
    if (!value) return
    NLC_PARTS95.forEach((part) => part.apply(work, true))
    const list = placeCode(work, new Uint8Array([...work.rom.subarray(LINELIST95, LINELIST95 + LINELIST_SIZE), ...NLC_NAME]))
    for (const use of LINELIST_USES95) writeU32(work.rom, use, list)
  },
}

// Line names: linelist's seven rewritten in place, and with the NLC line on its copy's eight. NHL '95's small fonts (in
// the game and in its line editor) draw the same characters as NHL 94's.
const lineNames95: Part<string> = {
  detect(rom) {
    if (!linelistHere95(rom)) return undefined
    const read = (at: number) => String.fromCharCode(rom[at + 2], rom[at + 3], rom[at + 4]).trimEnd()
    const nlc = nlcListIn95(rom)
    if (nlc === null && !LINELIST_USES95.every((use) => readU32(rom, use) === LINELIST95)) return undefined
    return [...Array.from({ length: 7 }, (_, k) => read(LINELIST95 + k * 6)), nlc === null ? 'NLC' : read(nlc + LINELIST_SIZE)].join('|')
  },
  remove: (rom) => lineNames95.apply({ rom }, NO_NHL95_HACKS.lineNames),
  apply(work, value) {
    const names = lineNamesOf(value)
    const nlc = nlcListIn95(work.rom)
    const put = (at: number, name: string) => work.rom.set(ascii(name.padEnd(3, ' ')), at + 2)
    names.slice(0, 7).forEach((name, k) => {
      put(LINELIST95 + k * 6, name)
      if (nlc !== null) put(nlc + k * 6, name)
    })
    if (nlc !== null) put(nlc + LINELIST_SIZE, names[7])
  },
}

// ------------------------------------------------------ intermission report
// NHL '95's own (nhl95intreportcode.ts): called from Pausemode, after jsr Pausemode_top, in place of the first of its
// two move.l #$708,(pausetimeout).w. Offered where the instructions on both sides, the end of Intermission (which marks
// the pause as one between periods) and the starts of the routines it calls are the game's.
const REPORT_HOOK95: Hook = { at: 0x7e3d2, original: hex('21FC 0000 0708 DBB4') }
const REPORT_AROUND95 = [
  { at: 0x7e3c0, bytes: hex('6100 0308 2078 CAE2 43FA 00FE 4EB9 0007 E526') },
  { at: 0x7e3da, bytes: hex('4EB9 0007 C6BE') },
  { at: 0xa008, bytes: hex('08F8 0000 BF0E 4EB9 0007 E36C 08B8 0000 BF0E 4E75') },
  { at: 0x7a6aa, bytes: hex('0838 0000 BF0E 6600') },
  { at: 0x7c6be, bytes: hex('3F00 3038 AC58 B078') },
  { at: 0x7c6e6, bytes: hex('3F38 BB7E 08F8 0002') },
  { at: 0x7cb4e, bytes: hex('48E7 0180 3E2A 0028') },
  { at: 0x7cee0, bytes: hex('48E7 8120 3E2A 0028') },
  { at: 0x7e540, bytes: hex('4EB9 0007 C6D4 0006') },
  { at: 0x7f020, bytes: hex('4EB9 0007 C6D4 0008') },
]
const intermissionReport95 = once(() => within(hookedFix(REPORT_HOOK95, hex(INTERMISSION_REPORT_CODE95), [], placeCode), REPORT_AROUND95))

// The simple settings, each a part of its own.
const SETTINGS95: { [K in Nhl95Hack]?: () => Part<Nhl95HackChoices[K]> } = {
  threeStars: () => threeStars95,
  bodychecks: () => bodychecks95,
  realTime: () => realTime95,
  penaltySeconds: () => penaltySeconds95,
  fightSeconds: () => fightSeconds95,
  noIcing: () => noIcing95,
  hybridIcing: hybridIcing95,
  delayedCalls: () => delayedCalls95,
  bCheckPenaltiesOff: () => bCheckPenaltiesOff95,
  injuries: () => injuries95,
  referees: () => referees95,
  shootoutInjuries: shootoutInjuries95,
  evenUpCalls: evenUpCalls95,
  shootoutSc1: () => shootoutSc1_95,
  playoffsRound2: () => playoffsRound2_95,
  fourthPeriodOvertime: () => fourthPeriodOvertime95,
  stamina: () => stamina95,
  energyDrain: () => energyDrain95,
  energyRecovery: () => energyRecovery95,
  noSkatingDrain: () => noSkatingDrain95,
  burstEnergy: () => burstEnergy95,
  holdEnergy: () => holdEnergy95,
  goalieHold: () => goalieHold95,
  diveHold: () => diveHold95,
  goalieWidth: () => goalieWidth95,
  goalieOut: () => goalieOut95,
  goalieLine: () => goalieLine95,
  goalieDelay: () => goalieDelay95,
  speedBurst: () => speedBurst95,
  turnRate: () => turnRate95,
  puckFriction: () => puckFriction95,
  choppyIce: choppyIce95,
  noFlips: noFlips95,
  baseWeight: () => baseWeight95,
  hotColdRange: () => hotColdRange95,
  clutchTime: () => clutchTime95,
  nlcDefault: () => nlcDefault95,
  offPlaysSc1: offPlaysSc195,
  lineBoxSeconds: () => lineBoxSeconds95,
  lineNames: () => lineNames95,
  intermissionReport: intermissionReport95,
}
const setting95 = <K extends Nhl95Hack>(hack: K): Part<Nhl95HackChoices[K]> => SETTINGS95[hack]!()

// --------------------------------------------------------------- the page

export function nhl95HacksSupported(game: GameConfig): boolean {
  return game.platform === 'genesis' && game.edition === 95
}

export function detectNhl95Hacks(rom: Uint8Array): Nhl95HackState {
  const ties = tiesState(rom)
  const ot3 = ot3State(rom)
  const fight = fightMode(rom)
  // The knockdown hook counts exactly when the injury risk is in.
  const hit = hitHook95.detect(rom)
  const risk = injuryRisk95.detect(rom)
  const injury = risk && hit && hit.counting === risk.bonus > 0 ? risk : undefined
  const found: { [K in Nhl95Hack]: Nhl95HackChoices[K] | undefined } = {
    fighting: fightIs(fight),
    fightingOff: fightIs(fight, 0),
    fightingArcade: fightIs(fight, 2),
    secondAssist: assist.secondAssist.detect(rom),
    oneTimerAssist: assist.oneTimerAssist.detect(rom),
    regainAssist: assist.regainAssist.detect(rom),
    aggressionFix: switchState(rom, 'aggressionFix'),
    comebackFix: switchState(rom, 'comebackFix'),
    rocketFix: rocket().detect(rom),
    openNetFix: switchState(rom, 'openNetFix'),
    blindRingFix: ringState(rom),
    seasonOvertime: ties === undefined ? undefined : ties === 'overtime',
    seasonShootout: ties === undefined ? undefined : ties === 'shootout',
    seasonShootoutNow: ties === undefined ? undefined : ties === 'shootoutNow',
    nhlShootout: nhlSoState(rom),
    threeOnThree: ot3 === undefined ? undefined : ot3 === 'season',
    threeOnThreeAll: ot3 === undefined ? undefined : ot3 === 'all',
    fourOnFour: ot3 === undefined ? undefined : ot3 === 'season4',
    fourOnFourAll: ot3 === undefined ? undefined : ot3 === 'all4',
    runawayFix: runawayState(rom),
    goaliePullFix: switchState(rom, 'goaliePullFix'),
    snipingFix: switchState(rom, 'snipingFix'),
    penaltyShotTableFix: switchState(rom, 'penaltyShotTableFix'),
    penaltyShotFixes: psFixes().detect(rom),
    organResume: organState(rom),
    goalReplay: replayState(rom),
    passFix: passFixState(rom),
    ppPkFix: switchState(rom, 'ppPkFix'),
    faceoffFix: faceoffState(rom),
    awarenessFix: awareState(rom),
    stickShots: stickState(rom),
    anyPosition: switchState(rom, 'anyPosition'),
    centreDefenceFix: switchState(rom, 'centreDefenceFix'),
    goalieTurnFix: switchState(rom, 'goalieTurnFix'),
    shotScatterFix: switchState(rom, 'shotScatterFix'),
    stickReachFix: switchState(rom, 'stickReachFix'),
    bodyBlockFix: switchState(rom, 'bodyBlockFix'),
    lockedChangeFix: switchState(rom, 'lockedChangeFix'),
    skatersFix: skatersState(rom),
    benchHopFix: benchHop95().detect(rom),
    threeStars: threeStars95.detect(rom),
    bodychecks: bodychecks95.detect(rom),
    timeOnIce: timeOnIce95.detect(rom),
    giveaways: giveaways95.detect(rom),
    blockedShots: blockedShots95.detect(rom),
    boxScoreQr: boxScoreQr95.detect(rom),
    boxScoreQrAfter: boxScoreQrAfter95.detect(rom),
    shotMap: shotMap95.detect(rom),
    intermissionReport: intermissionReport95().detect(rom),
    realTime: realTime95.detect(rom),
    penaltySeconds: penaltySeconds95.detect(rom),
    fightSeconds: fightSeconds95.detect(rom),
    fightMomentum: fightMomentum95.detect(rom),
    fightsFour: fightsFour95().detect(rom),
    fightOnce: fightOnce95.detect(rom),
    lateCheckFights: lateCheckFights95.detect(rom),
    instigator: instigator95.detect(rom),
    noIcing: noIcing95.detect(rom),
    hybridIcing: hybridIcing95().detect(rom),
    delayedCalls: delayedCalls95.detect(rom),
    bCheckPenaltiesOff: bCheckPenaltiesOff95.detect(rom),
    injuries: injuries95.detect(rom),
    referees: referees95.detect(rom),
    shootoutInjuries: shootoutInjuries95().detect(rom),
    evenUpCalls: evenUpCalls95().detect(rom),
    shootoutSc1: shootoutSc1_95.detect(rom),
    playoffsRound2: playoffsRound2_95.detect(rom),
    fourthPeriodOvertime: fourthPeriodOvertime95.detect(rom),
    stamina: stamina95.detect(rom),
    energyDrain: energyDrain95.detect(rom),
    energyRecovery: energyRecovery95.detect(rom),
    noSkatingDrain: noSkatingDrain95.detect(rom),
    burstEnergy: burstEnergy95.detect(rom),
    hitEnergy: hit?.energy,
    holdEnergy: holdEnergy95.detect(rom),
    injuryBonus: injury?.bonus,
    injuryCap: injury?.cap,
    goalieHold: goalieHold95.detect(rom),
    diveHold: diveHold95.detect(rom),
    goalieWidth: goalieWidth95.detect(rom),
    goalieOut: goalieOut95.detect(rom),
    goalieLine: goalieLine95.detect(rom),
    goalieDelay: goalieDelay95.detect(rom),
    goalieLetThrough: letThrough95().detect(rom)?.chance,
    goalieLetThroughRatings: letThrough95().detect(rom)?.ratings,
    shotsOnAim: switchState(rom, 'shotsOnAim'),
    noBobbles: noBobbles95().detect(rom),
    speedBurst: speedBurst95.detect(rom),
    turnRate: turnRate95.detect(rom),
    puckFriction: puckFriction95.detect(rom),
    choppyIce: choppyIce95().detect(rom),
    noFlips: noFlips95().detect(rom),
    baseWeight: baseWeight95.detect(rom),
    hotColdRange: hotColdRange95.detect(rom),
    clutchTime: clutchTime95.detect(rom),
    nlcDefault: nlcDefault95.detect(rom),
    offPlaysSc1: offPlaysSc195().detect(rom),
    lineBoxSeconds: lineBoxSeconds95.detect(rom),
    lineNames: lineNames95.detect(rom),
  }
  return {
    choices: Object.fromEntries(NHL95_HACKS.map((hack) => [hack, found[hack] ?? NO_NHL95_HACKS[hack]])) as unknown as Nhl95HackChoices,
    unknown: NHL95_HACKS.filter((hack) => found[hack] === undefined),
  }
}

export class Nhl95HackError extends Error {}

// Why a value cannot be set, if it cannot: a number out of its range, or not one of a setting's choices.
export function nhl95BadValue(hack: Nhl95Hack, value: unknown): string | null {
  if (hack === 'baseWeight') return typeof value === 'number' && WEIGHT_BASES.includes(value) ? null : 'A base weight has to be an even number from 102 to 152.'
  if (hack === 'lineNames') return lineNamesError(value)
  if (hack in NHL95_HACK_RANGES) {
    const [least, most] = NHL95_HACK_RANGES[hack as Nhl95NumberHack]
    return typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most ? null : `${NHL95_HACK_TITLES[hack]} has to be a whole number from ${least} to ${most}.`
  }
  if (hack in NHL95_HACK_CHOICES) return typeof value === 'string' && value in NHL95_HACK_CHOICES[hack as Nhl95ChoiceHack] ? null : `${NHL95_HACK_TITLES[hack]}: "${String(value)}" is not one of its choices.`
  return typeof value === 'boolean' ? null : `${NHL95_HACK_TITLES[hack]} is on or off.`
}

export function applyNhl95Hacks(project: RomProject, wanted: Partial<Nhl95HackChoices>): RomProject {
  if (!nhl95HacksSupported(project.game)) throw new Nhl95HackError("These hacks are for NHL '95 only.")
  const { choices, unknown } = detectNhl95Hacks(project.bytes)
  const change = NHL95_HACKS.filter((hack) => wanted[hack] !== undefined && wanted[hack] !== choices[hack])
  // The fighting patch without Match Viewer's fix is put in again with it.
  if (choices.fighting && wanted.fighting === true && fightUnfixed(project.bytes)) change.push('fighting')
  // So are giveaways and takeaways of an earlier version, with the current one.
  if (choices.giveaways && wanted.giveaways === true && nhl95GiveawaysOutdated(project.bytes)) change.push('giveaways')
  // And the three stars' first version.
  if (choices.threeStars !== 'original' && wanted.threeStars === choices.threeStars && nhl95ThreeStarsOutdated(project.bytes)) change.push('threeStars')
  // And the blocked shots page's first version.
  if (choices.blockedShots && wanted.blockedShots === true && nhl95BlockedShotsOutdated(project.bytes)) change.push('blockedShots')
  // And an earlier QR code (the first one's highlight test, or no QR CODE item).
  if (choices.boxScoreQr && wanted.boxScoreQr === true && nhl95BoxScoreQrOutdated(project.bytes)) change.push('boxScoreQr')
  // And the season shootout's first version.
  for (const hack of ['seasonShootout', 'seasonShootoutNow'] as const) if (choices[hack] && wanted[hack] === true && nhl95ShootoutOutdated(project.bytes)) change.push(hack)
  // And late checks' first version, which let injured players be checked into a fight.
  if (choices.lateCheckFights && wanted.lateCheckFights === true && nhl95LateCheckFightsOutdated(project.bytes)) change.push('lateCheckFights')
  // And no flip passes' first version, which changed the computer's clears too.
  if (choices.noFlips && wanted.noFlips === true && nhl95NoFlipsOutdated(project.bytes)) change.push('noFlips')
  for (const hack of change) {
    if (unknown.includes(hack)) throw new Nhl95HackError(`${NHL95_HACK_TITLES[hack]}: something else has already changed this part of the ROM, so it is left as it is.`)
    const bad = nhl95BadValue(hack, wanted[hack])
    if (bad) throw new Nhl95HackError(bad)
  }
  if (change.length === 0) return project
  const want: Nhl95HackChoices = { ...choices, ...Object.fromEntries(change.map((hack) => [hack, wanted[hack]])) }
  if ([want.seasonOvertime, want.seasonShootout, want.seasonShootoutNow].filter(Boolean).length > 1) {
    throw new Nhl95HackError('Only one of overtime until a goal and the two shootouts can be on: each settles a tied game its own way.')
  }
  if ([want.threeOnThree, want.threeOnThreeAll, want.fourOnFour, want.fourOnFourAll].filter(Boolean).length > 1)
    throw new Nhl95HackError('Only one of the 3 on 3 and 4 on 4 overtime choices can be on.')
  if ((want.fightingOff || want.fightingArcade) && !want.fighting) throw new Nhl95HackError('The Fighting setting when the game starts needs Fighting on.')
  if (want.fightingOff && want.fightingArcade) throw new Nhl95HackError('The Fighting setting when the game starts is one of Off, On and On - Arcade Mode.')
  if (want.fightMomentum && !want.fighting) throw new Nhl95HackError('Fight momentum needs Fighting on.')
  if (want.fightsFour && !want.fighting) throw new Nhl95HackError('Fights 4 on 4 needs Fighting on.')
  if (want.fightOnce && !want.fighting) throw new Nhl95HackError('One fight a game needs Fighting on.')
  if (want.lateCheckFights && !want.fighting) throw new Nhl95HackError('Late checks start fights needs Fighting on.')
  if (want.instigator !== 'patch' && !want.fighting) throw new Nhl95HackError('Instigator penalties needs Fighting on.')
  // Without the body fix no puck ever reaches a skater's body, so there would be nothing to count.
  if (want.blockedShots && !want.bodyBlockFix) throw new Nhl95HackError('Blocked shots needs Skaters block the puck on: without it pucks pass through skaters.')
  const work = { rom: project.bytes.slice() }
  const settingStep = <K extends Nhl95Hack>(hack: K): [Nhl95Hack, () => void, () => void] => [hack, () => setting95(hack).remove(work.rom), () => setting95(hack).apply(work, want[hack])]
  // Every known hack comes out, then those wanted go in, as for NHL 94.
  const steps: [Nhl95Hack, () => void, () => void][] = [
    // Instigator penalties' code is found from its jsr in the fighting code, which goes with it.
    ['fighting', () => (instigator95.remove(work.rom), removeFight(work.rom)), () => applyFight(work.rom, want.fighting, want.fightingOff ? 0 : want.fightingArcade ? 2 : 1)],
    ['fightingArcade', () => {}, () => {}],
    // Part of fighting's code, put in with it.
    ['fightingOff', () => {}, () => {}],
    ['secondAssist', () => assist.secondAssist.remove(work.rom), () => assist.secondAssist.apply(work, want.secondAssist)],
    ['oneTimerAssist', () => assist.oneTimerAssist.remove(work.rom), () => assist.oneTimerAssist.apply(work, want.oneTimerAssist, want.secondAssist)],
    ['regainAssist', () => assist.regainAssist.remove(work.rom), () => assist.regainAssist.apply(work, want.regainAssist)],
    ...(['aggressionFix', 'comebackFix', 'openNetFix', 'goaliePullFix', 'snipingFix', 'penaltyShotTableFix', 'ppPkFix', 'anyPosition', 'centreDefenceFix', 'goalieTurnFix', 'shotScatterFix', 'stickReachFix', 'bodyBlockFix', 'lockedChangeFix'] as const).map((hack): [Nhl95Hack, () => void, () => void] => {
      const place = SWITCHES[hack]!
      return [hack, () => work.rom.set(place.original, place.at), () => want[hack] && work.rom.set(place.hacked, place.at)]
    }),
    ['rocketFix', () => rocket().remove(work.rom), () => rocket().apply(work, want.rocketFix)],
    ['blindRingFix', () => ring().remove(work.rom), () => ring().apply(work, want.blindRingFix)],
    // The three for tied regular-season games share their places, so they are one step.
    [
      'seasonOvertime',
      () => removeTies(work),
      () => applyTies(work, want.seasonShootoutNow ? 'shootoutNow' : want.seasonShootout ? 'shootout' : want.seasonOvertime ? 'overtime' : 'tie'),
    ],
    ['nhlShootout', () => nhlSo().remove(work.rom), () => nhlSo().apply(work, want.nhlShootout)],
    // The 3 on 3 and 4 on 4 choices share their places, so they are one step.
    [
      'threeOnThree',
      () => removeOt3(work.rom),
      () => applyOt3(work, want.threeOnThreeAll ? 'all' : want.threeOnThree ? 'season' : want.fourOnFourAll ? 'all4' : want.fourOnFour ? 'season4' : 'off', want.skatersFix),
    ],
    ['threeOnThreeAll', () => {}, () => {}],
    ['fourOnFour', () => {}, () => {}],
    ['fourOnFourAll', () => {}, () => {}],
    ['skatersFix', () => removeSkaters(work.rom), () => applySkaters(work, want.skatersFix)],
    ['benchHopFix', () => benchHop95().remove(work.rom), () => benchHop95().apply(work, want.benchHopFix)],
    ['runawayFix', () => runawayParts().forEach((part) => part.remove(work.rom)), () => runawayParts().forEach((part) => part.apply(work, want.runawayFix))],
    ['penaltyShotFixes', () => psFixes().remove(work.rom), () => psFixes().apply(work, want.penaltyShotFixes)],
    [
      'organResume',
      () => [organSave(), organRestore()].forEach((part) => part.remove(work.rom)),
      () => [organSave(), organRestore()].forEach((part) => part.apply(work, want.organResume)),
    ],
    [
      'goalReplay',
      () => [replayMark(), replayPlay()].forEach((part) => part.remove(work.rom)),
      () => [replayMark(), replayPlay()].forEach((part) => part.apply(work, want.goalReplay)),
    ],
    ['passFix', () => work.rom.set(ORIGINAL, PASS_AT), () => want.passFix && work.rom.set(FIXED, PASS_AT)],
    ['awarenessFix', () => setAware(work.rom, false), () => want.awarenessFix && setAware(work.rom, true)],
    ['faceoffFix', () => faceoff().remove(work.rom), () => faceoff().apply(work, want.faceoffFix)],
    ['stickShots', () => stick().remove(work.rom), () => stick().apply(work, want.stickShots)],
    // NHL 94's settings.
    settingStep('threeStars'),
    settingStep('bodychecks'),
    settingStep('realTime'),
    settingStep('penaltySeconds'),
    settingStep('fightSeconds'),
    ['fightMomentum', () => fightMomentum95.remove(work.rom), () => fightMomentum95.apply(work, want.fightMomentum)],
    ['fightsFour', () => fightsFour95().remove(work.rom), () => fightsFour95().apply(work, want.fightsFour)],
    ['fightOnce', () => fightOnce95.remove(work.rom), () => fightOnce95.apply(work, want.fightOnce)],
    ['lateCheckFights', () => lateCheckFights95.remove(work.rom), () => lateCheckFights95.apply(work, want.lateCheckFights)],
    ['instigator', () => instigator95.remove(work.rom), () => instigator95.apply(work, want.instigator)],
    settingStep('noIcing'),
    settingStep('hybridIcing'),
    settingStep('delayedCalls'),
    settingStep('evenUpCalls'),
    settingStep('bCheckPenaltiesOff'),
    settingStep('injuries'),
    settingStep('referees'),
    settingStep('shootoutInjuries'),
    settingStep('shootoutSc1'),
    settingStep('playoffsRound2'),
    // After fighting, whose copy of the Game Setup choices it sets too.
    settingStep('fourthPeriodOvertime'),
    settingStep('stamina'),
    settingStep('energyDrain'),
    settingStep('energyRecovery'),
    settingStep('noSkatingDrain'),
    settingStep('burstEnergy'),
    // The knockdown hook counts knockdowns for the injury risk, so the two go together.
    ['hitEnergy', () => hitHook95.remove(work.rom), () => hitHook95.apply(work, { energy: want.hitEnergy, counting: want.injuryBonus > 0 })],
    ['injuryBonus', () => injuryRisk95.remove(work.rom), () => injuryRisk95.apply(work, { bonus: want.injuryBonus, cap: want.injuryCap })],
    ['injuryCap', () => {}, () => {}],
    settingStep('holdEnergy'),
    settingStep('goalieHold'),
    settingStep('diveHold'),
    settingStep('goalieWidth'),
    settingStep('goalieOut'),
    settingStep('goalieLine'),
    settingStep('goalieDelay'),
    ['goalieLetThrough', () => letThrough95().remove(work.rom), () => letThrough95().apply(work, { chance: want.goalieLetThrough, ratings: want.goalieLetThroughRatings })],
    ['goalieLetThroughRatings', () => {}, () => {}],
    ['shotsOnAim', () => work.rom.set(SWITCHES.shotsOnAim!.original, SWITCHES.shotsOnAim!.at), () => want.shotsOnAim && work.rom.set(SWITCHES.shotsOnAim!.hacked, SWITCHES.shotsOnAim!.at)],
    ['noBobbles', () => noBobbles95().remove(work.rom), () => noBobbles95().apply(work, want.noBobbles)],
    settingStep('speedBurst'),
    settingStep('turnRate'),
    settingStep('puckFriction'),
    settingStep('choppyIce'),
    settingStep('noFlips'),
    ['giveaways', () => giveaways95.remove(work.rom), () => giveaways95.apply(work, want.giveaways)],
    // After giveaways, whose Game Stats row it leaves be.
    ['blockedShots', () => blockedShots95.remove(work.rom), () => blockedShots95.apply(work, want.blockedShots)],
    // After giveaways, blocked shots and bodychecks, whose counts it carries.
    ['boxScoreQr', () => boxScoreQr95.remove(work.rom), () => boxScoreQr95.apply(work, want.boxScoreQr)],
    ['boxScoreQrAfter', () => boxScoreQrAfter95.remove(work.rom), () => boxScoreQrAfter95.apply(work, want.boxScoreQr && want.boxScoreQrAfter)],
    // After the QR code: its STATS tab lists go on top of the QR code's (whose remove takes this out first).
    ['shotMap', () => shotMap95.remove(work.rom), () => shotMap95.apply(work, want.shotMap)],
    // With giveaways or blocked shots on, their Player Stats pages take the time on ice page in too.
    [
      'timeOnIce',
      () => timeOnIce95.remove(work.rom),
      () => {
        const gv = want.giveaways && !unknown.includes('giveaways')
        const blk = want.blockedShots && !unknown.includes('blockedShots')
        if (gv || blk) applyPages95(work, { gv, blk, toi: want.timeOnIce })
        else timeOnIce95.apply(work, want.timeOnIce)
      },
    ],
    settingStep('baseWeight'),
    settingStep('hotColdRange'),
    settingStep('clutchTime'),
    settingStep('nlcDefault'),
    settingStep('offPlaysSc1'),
    settingStep('lineBoxSeconds'),
    // After the NLC line, whose copy of the names it writes too.
    settingStep('lineNames'),
    settingStep('intermissionReport'),
  ]
  const known = steps.filter(([hack]) => !unknown.includes(hack))
  try {
    for (const [, remove] of known) remove()
    for (const [, , apply] of known) apply()
  } catch (e) {
    throw new Nhl95HackError(e instanceof Error ? e.message : String(e))
  }
  // The editor reads a weight by the ROM's base weight (games.ts), so a new one makes it another kind of ROM, and as
  // in NHL 94 every player's weight moves to the step nearest the pounds they weighed.
  const game = findGame(project.game.productCode, work.rom) ?? project.game
  if (want.baseWeight === choices.baseWeight) return { ...project, bytes: work.rom, game }
  const restate = (player: Player, isGoalie: boolean): Player => {
    const kinds = isGoalie ? project.game.goalieAttributeKinds : project.game.playerAttributeKinds
    return { ...player, attributes: player.attributes.map((value, i) => (isWeight(kinds[i]) ? convertWeight(value, choices.baseWeight, want.baseWeight) : value)) }
  }
  const restateTeam = (team: Team): Team => ({ ...team, players: team.players.map((player, i) => restate(player, i < goalieCount(team))) })
  const restateAgent = (agent: FreeAgent): FreeAgent => ({ ...agent, player: restate(agent.player, agent.role === 'G') })
  return {
    ...project,
    bytes: work.rom,
    game,
    teams: project.teams.map(restateTeam),
    freeAgents: project.freeAgents.map(restateAgent),
    baseline: project.baseline && { ...project.baseline, teams: project.baseline.teams.map(restateTeam), freeAgents: project.baseline.freeAgents.map(restateAgent) },
  }
}

// The project a ROM was opened as, brought to the base weight `project` now has, so that the two can be compared and
// one reset to the other (hacks.ts's withHacksOf for NHL 94). NHL '95's other options change nothing the editor reads.
export function nhl95WithHacksOf(opened: RomProject, project: RomProject): RomProject {
  if (!nhl95HacksSupported(opened.game) || !nhl95HacksSupported(project.game) || opened.game.title === project.game.title) return opened
  const now = detectNhl95Hacks(project.bytes)
  if (now.unknown.includes('baseWeight')) return opened
  try {
    return applyNhl95Hacks(opened, { baseWeight: now.choices.baseWeight })
  } catch {
    return opened
  }
}

const lower = (text: string) => text[0].toLowerCase() + text.slice(1)
// A choice in words, as the lists of changes give it.
export function nhl95HackValueText<K extends Nhl95Hack>(hack: K, choices: Nhl95HackChoices): string {
  const value = choices[hack]
  if (hack === 'threeStars') return lower(NHL95_HACK_CHOICES.threeStars[choices.threeStars])
  if (hack === 'instigator') return lower(NHL95_HACK_CHOICES.instigator[choices.instigator])
  if (hack === 'bCheckPenaltiesOff') return lower(BCHECK_TEXTS[choices.bCheckPenaltiesOff])
  if (hack === 'injuries') return lower(INJURY_TEXTS[choices.injuries])
  if (hack === 'referees') return lower(REFEREE_TEXTS[choices.referees])
  if (hack === 'goalieHold') return choices.goalieHold === 0 ? 'no whistle' : `${holdSeconds(choices.goalieHold)} seconds`
  if (hack === 'diveHold') return `${holdSeconds(choices.diveHold)} seconds`
  if (hack === 'speedBurst' && choices.speedBurst === 0) return "the original game's"
  if (hack === 'penaltySeconds') return penaltyTimeText(choices.penaltySeconds)
  if (hack === 'fightSeconds') return fightTimeText(choices.fightSeconds)
  if (hack === 'baseWeight') return `${choices.baseWeight} pounds`
  if (hack === 'lineNames') return lineNamesOf(choices.lineNames).join(', ')
  if (hack === 'lineBoxSeconds')
    return choices.lineBoxSeconds === 0 ? "the original game's (10 seconds home, 6 visitors)" : `${choices.lineBoxSeconds} second${choices.lineBoxSeconds === 1 ? '' : 's'}`
  if (typeof value === 'number') return String(value)
  return value === true || value === 'on' ? 'on' : 'off'
}

// "Pass direction fix: off to on.", for each hack that differs.
export function nhl95HackStateChanges(was: Pick<Nhl95HackState, 'choices' | 'unknown'>, now: Pick<Nhl95HackState, 'choices' | 'unknown'>): string[] {
  const before: Nhl95HackChoices = { ...NO_NHL95_HACKS, ...was.choices }
  return NHL95_HACKS.filter((hack) => before[hack] !== now.choices[hack] && !was.unknown.includes(hack) && !now.unknown.includes(hack)).map(
    (hack) => `${NHL95_HACK_TITLES[hack]}: ${nhl95HackValueText(hack, before)} to ${nhl95HackValueText(hack, now.choices)}.`,
  )
}

export function nhl95HackDifferences(before: Uint8Array, after: Uint8Array): string[] {
  return nhl95HackStateChanges(detectNhl95Hacks(before), detectNhl95Hacks(after))
}

const more = (value: number, original: number, bigger: string, smaller: string) => (value > original ? bigger : smaller)
// An amount of energy as a share of full energy ($1000).
const energyText = (units: number) => `${Math.round((units / 4096) * 1000) / 10}%`
// The chance an injury risk adds, in 100 (of NHL 94's 160, which NHL '95's 400 is scaled to).
const chance = (impact: number) => Math.round((impact / 160) * 100)
const N = NO_NHL95_HACKS

// What each hack means for how the game plays, in plain words, for a league's owners: for a setting, as it is set.
export const NHL95_HACK_TEXTS: Record<Nhl95Hack, string | ((choices: Nhl95HackChoices) => string)> = {
  baseWeight: (c) => `Player weights are set for another era: the lightest weight stands for ${c.baseWeight} pounds, where the original game has 140.`,
  hotColdRange: (c) =>
    c.hotColdRange <= 2
      ? 'Hot and cold no longer change how anyone plays (the roster screen may still show small differences).'
      : `Hot and cold swing a player's ratings less than in the original game: values from -${c.hotColdRange} to ${c.hotColdRange - 1}, where the original has -9 to 8.`,
  clutchTime: 'In the last 2:00 of a close third period (the score within a goal), everyone on the ice plays half a rating point better.',
  anyPosition: 'Edit Lines lists every skater for every position, so a defenceman can play forward or a forward defence.',
  nlcDefault: 'With line changes On, a team whose user lets the faceoff line change box run out at even strength gets its NLC line, shown as “NLC”.',
  offPlaysSc1: 'With line changes Off, the teams play their Sc1 line all game instead of NLC.',
  lineBoxSeconds: (c) =>
    `The line change box before a faceoff stays open ${c.lineBoxSeconds} second${c.lineBoxSeconds === 1 ? '' : 's'} for both teams, where the original game gives the home team 10 and the visitors 6.`,
  lineNames: (c) =>
    `The game names the lines ${lineNamesOf(c.lineNames).slice(0, 7).join(', ')}${c.nlcDefault ? ` and ${lineNamesOf(c.lineNames)[7]} (the NLC line)` : ''} in the line change box, the faceoff window and its Edit Lines.`,
  threeStars: (c) =>
    `The three stars are chosen by a fuller formula: goals, assists, shots and checks for skaters, and goals against, shots faced and shutouts for goalies, made for line changes ${c.threeStars === 'linesOn' ? 'on' : 'off'}.`,
  bodychecks: "Each player's bodychecks are counted and shown in Player Stats as Chk, in place of penalty minutes.",
  timeOnIce: "Player Stats has a Time On Ice page (press right past Penalty Minutes), sorted by each player's time on ice.",
  giveaways: "Each player's giveaways and takeaways are counted and shown on Player Stats pages of their own, and Game Stats shows each team's as Give/Takeaways. A pass at the net counts as a shot, not a giveaway, if the other team picks it up after it reaches the goalie or the goal line.",
  blockedShots: (c) =>
    `Each skater's blocked shots (shots by the other team that hit their body) are counted and shown on a Player Stats page of their own${c.giveaways ? '' : ", and Game Stats shows each team's as Blocked Shots"}.`,
  boxScoreQr: "After the game, QR CODE on the menu's STATS tab, or C on Player Stats, shows the box score as a QR code to read on NOSE4Web's Box scores page.",
  shotMap: "SHOT MAP on the menu's STATS tab shows where every shot was taken: goals, saves, missed and blocked shots, for the whole game or one period.",
  boxScoreQrAfter: 'The box-score QR code also comes up by itself at the end of the game, before the menu.',
  intermissionReport: 'Between periods and at the end of the game, the menu box first shows a few facts about the game.',
  fightMomentum: "The team whose player wins a fight gets +2 Agility and +2 Speed for its skaters for 90 seconds of play.",
  fightsFour: 'Both teams play a skater short while their fighters are in the box, however long that is.',
  fightOnce: 'A player who has fought cannot fight again that game. A hard hit with that player stays a hit.',
  lateCheckFights:
    'A player who checks the same opponent twice after a whistle starts a fight with them. Both get fighting majors. Not in overtime, shootouts or penalty shots, and never with a goalie or a player already given a penalty.',
  instigator: (c) =>
    ({
      patch: 'Some fights give an instigator minor, as in the fighting patch.',
      late: 'Some fights after the whistle give an instigator minor; fights in play never do.',
      lateAlways: 'Every fight after the whistle gives an instigator minor; fights in play never do.',
      lateAlwaysPlay: 'Every fight after the whistle gives an instigator minor, and some fights in play do.',
      always: 'Every fight gives an extra minor to the team of the player who started it, as long as a teammate on the ice can serve it.',
      never: 'No fight gives an instigator minor; the fighting majors are as before.',
    })[c.instigator],
  realTime: 'The clocks count real seconds, so a period lasts as long as it says.',
  penaltySeconds: (c) =>
    `Penalties last ${c.penaltySeconds < N.penaltySeconds ? 'less' : 'longer'} than they say: each penalty minute is ${c.penaltySeconds} seconds in the box, so ${penaltyLengths(c.penaltySeconds)}. The penalty minutes in the statistics are as before.`,
  fightSeconds: (c) => `A fight keeps each fighter in the box ${clockTime(c.fightSeconds)}, whatever its minutes; the penalty minutes in the statistics are as before.`,
  noIcing: 'Icing is never called.',
  hybridIcing: "Hybrid icing, as in today's NHL: icing is decided as the puck crosses the goal line, by which team has a skater nearer the end-zone faceoff dots.",
  delayedCalls: 'While one team has a penalty coming, the other team can be called for one too.',
  evenUpCalls: 'After two or more penalties in a row against one team, the referee calls that team less and the other team more, until the other team is called.',
  bCheckPenaltiesOff: (c) =>
    c.bCheckPenaltiesOff === 'forum'
      ? "B-checks with penalties off trip as they do with penalties on; with penalties on, the computer's B-checks trip less often (the forum's version)."
      : 'With penalties off, B-checks trip as they do with penalties on.',
  injuries: (c) =>
    c.injuries === 'never'
      ? 'Hits never injure: a player knocked down gets up as from any other check.'
      : c.injuries === 'longFall'
        ? 'A hit that would injure has the player stay down about 5 seconds and then get up and play on: no injury, and no penalty.'
        : c.injuries === 'penaltyOnly'
          ? 'A hit that would injure still draws the penalty, but nobody is hurt: the player lies on the ice for a while and then skates on.'
          : `Every injury keeps the player out for the ${c.injuries === 'game' ? 'rest of the game' : 'rest of the period'}, whoever made the hit.`,
  referees: (c) =>
    c.referees === 'veryLenient' || c.referees === 'lenient'
      ? `The referee is more lenient: holding, hooking, tripping, charging, roughing and goalie interference are called ${c.referees === 'veryLenient' ? 'about half' : 'about three quarters'} as often.`
      : `The referee is stricter: holding, hooking, tripping, charging, roughing and goalie interference are called ${c.referees === 'veryStrict' ? 'about twice' : 'about one and a half times'} as often.`,
  shootoutInjuries: 'In the shootout of a tied regular-season game, a skater injured for the game takes no attempt: the next on the list shoots.',
  shootoutSc1: "The shootout's starting list of shooters comes from each team's Sc1 line, not NLC.",
  playoffsRound2: "New playoffs start in round 2, with 8 teams. A season's own playoffs are as before.",
  fourthPeriodOvertime: (c) =>
    `Game Setup offers an extra period length, and a regular-season game played at it has ${clockTime(c.fourthPeriodOvertime)} of overtime; the other lengths and the playoffs keep theirs.`,
  stamina: 'With line changes on, players on the ice never tire, so lines change only when you want them to.',
  energyDrain: (c) => `Players tire ${more(c.energyDrain, N.energyDrain, 'faster', 'more slowly')} on the ice (${c.energyDrain}, where the original has ${N.energyDrain}).`,
  energyRecovery: (c) =>
    `Players get their energy back ${more(c.energyRecovery, N.energyRecovery, 'faster', 'more slowly')} on the bench (${c.energyRecovery}, where the original has ${N.energyRecovery}).`,
  noSkatingDrain: 'With line changes on, skating costs no energy: players tire only from what else is set to cost it, such as hits and speed bursts, and rest on the bench as usual.',
  burstEnergy: (c) =>
    c.burstEnergy === 0
      ? 'A speed burst costs no energy.'
      : `A speed burst costs ${c.burstEnergy} energy (${Math.round((c.burstEnergy / 4096) * 100)}% of full), where the original costs ${N.burstEnergy}.`,
  hitEnergy: (c) =>
    `With line changes on, a skater knocked down by a check or a poke check loses ${energyText(c.hitEnergy)} of full energy, so they slow and tire sooner; the original game takes none.`,
  holdEnergy: (c) => `With line changes on, a skater caught by a hold or hook loses ${energyText(c.holdEnergy)} of full energy; the original game takes none.`,
  injuryBonus: (c) =>
    `Each knockdown a skater takes, the hit itself included, makes a hit that can injure them about ${chance(c.injuryBonus)} in 100 more likely to do so (at most about ${chance(c.injuryCap)} in 100 in all). Half of it wears off at each intermission. Only the few hits that can injure in the original game are affected.`,
  injuryCap: (c) => `The injury risk knockdowns add is at most about ${chance(c.injuryCap)} in 100 more on a hit that can injure.`,
  goalieHold: (c) =>
    c.goalieHold === 0
      ? 'A goalie may hold the puck as long as they like: there is no whistle for it.'
      : `A goalie may hold the puck ${holdSeconds(c.goalieHold)} seconds before the whistle, ${more(c.goalieHold, N.goalieHold, 'longer', 'shorter')} than the original game's ${holdSeconds(N.goalieHold)}.`,
  diveHold: (c) =>
    `A goalie who catches the puck in a dive may hold it ${holdSeconds(c.diveHold)} seconds after getting up before the whistle, ${more(c.diveHold, N.diveHold, 'longer', 'shorter')} than the original game's ${holdSeconds(N.diveHold)}.${c.goalieHold === 0 ? ' A goalie you control is not whistled for it while there is no hold whistle.' : ''}`,
  goalieWidth: (c) =>
    `A goalie you control may go ${more(c.goalieWidth, N.goalieWidth, 'wider', 'less far')} to either side of the net than in the original game (${c.goalieWidth}, where the original has ${N.goalieWidth}).`,
  goalieOut: (c) =>
    `A goalie you control may ${more(c.goalieOut, N.goalieOut, 'not come as far out of their net', 'come farther out of their net')} without the puck (to ${c.goalieOut} from centre ice, where the original has ${N.goalieOut}).`,
  goalieLine: (c) =>
    `A goalie you control may carry the puck ${more(c.goalieLine, N.goalieLine, 'less far', 'farther')} up the ice before the whistle (to ${c.goalieLine} from centre ice, where the original has ${N.goalieLine}).`,
  goalieDelay: (c) =>
    `B is held ${more(c.goalieDelay, N.goalieDelay, 'longer', 'for less time')} before a player takes the goalie (${c.goalieDelay}, where the original has ${N.goalieDelay}, about a quarter of a second).`,
  goalieLetThrough: (c) =>
    c.goalieLetThroughRatings
      ? `On average ${c.goalieLetThrough}% of shots that reach a goalie's body go through them: fewer for a goalie with high glove and stick ratings for where the puck hits, more for a weak one. Shots their stick stops are not affected.`
      : `${c.goalieLetThrough}% of shots that reach a goalie's body go through them, whoever the goalie. Shots their stick stops are not affected.`,
  goalieLetThroughRatings: (c) =>
    c.goalieLetThroughRatings ? "The let-through chance depends on the goalie's glove and stick ratings." : 'The let-through chance is the same for every goalie.',
  shotsOnAim: 'Every shot goes exactly where it is aimed, from any distance, so Shot Accuracy no longer matters.',
  noBobbles: 'Skaters catch every pass or loose puck that reaches their stick, whatever their Stick Handling. Shots and goalies are not affected.',
  speedBurst: (c) => `The C-button speed burst gives every player the same push, ${c.speedBurst}, tired or not; the original gives a fresh player 32 and a tired one less.`,
  turnRate: (c) => `Skaters ${more(c.turnRate, N.turnRate, 'stop and turn more sharply', 'take a longer, sliding stop')} when they reverse (${c.turnRate}, where the original has ${N.turnRate}).`,
  puckFriction: (c) => `The puck slows ${c.puckFriction < N.puckFriction ? 'faster' : 'more slowly'} on the ice than in the original game; skaters glide as before.`,
  choppyIce: 'The puck slows a little more as each period wears on, up to a quarter more by its end, and the ice is fresh again after each intermission.',
  noFlips: 'No flip passes: A with the puck in your own end or the neutral zone does nothing (held, it still opens the line change box). The computer still flips the puck out of its end.',
  ppPkFix:
    "A team's power play and penalty kill ratings work as set: the original game mixes the two up, so teams meant to be weak at both had the best power play.",
  faceoffFix:
    "Every faceoff is on a dot, as today's NHL rules have it, where the original often holds one where play stopped, between the dots.",
  awarenessFix: 'Computer wingers and centres on offence use their Offensive Awareness, where the original uses their Defensive.',
  centreDefenceFix: 'A computer centre defending outside their own zone covers between the puck and their net at both ends of the rink.',
  goalieTurnFix: 'A computer goalie turning to follow the puck never turns round through their own net, at either end.',
  shotScatterFix: 'Shots at the bottom net miss as often as shots at the top net.',
  stickReachFix: "A stick reaches the puck in a circle, as NHL 94 has it, and less far right after a pass, so there are fewer quick steals.",
  bodyBlockFix: "A puck that hits a skater's body bounces off them, as in NHL 94, so skaters block shots and passes.",
  lockedChangeFix: "B switches to another skater while yours is down, checking or bursting, as in NHL 94; in the original NHL '95 the press is usually lost.",
  skatersFix: 'A team always has at least three skaters, however many of its players are in the box.',
  benchHopFix: 'A penalty called while a player hops over the boards for a line change no longer freezes the game.',
  stickShots: "A hard low shot knocked away by the goalie's stick counts as a shot on goal, as one they catch does.",
  organResume: 'After a pause the organ carries on with its song from where it was, instead of staying quiet.',
  goalReplay: 'After a goal the instant replay shows the last few seconds once by itself. Any button skips it.',
  runawayFix:
    'A skater no longer keeps gliding, barely slowing, after getting up from a fall into the boards or when you switch to them as a pass comes.',
  goaliePullFix: 'In the last minute the computer pulls its goalie when one or two goals behind, not only when exactly two behind.',
  snipingFix:
    "While a team's goalie is off the ice, its shots are as accurate as the shooter's rating makes them, where the original sends every one from close enough exactly where aimed.",
  penaltyShotTableFix: 'Each penalty shot is called for the foul that was committed, where the original names every one after the wrong foul.',
  penaltyShotFixes:
    'A penalty shot ended by an odd whistle is no longer taken all over again, and a puck shot over the glass just before a penalty shot no longer floats through the net and boards.',
  threeOnThree:
    'Overtime is played 3 on 3, as in the NHL: each team plays its goalie, centre, left wing and right defenceman. A penalty gives the other team a skater more (4 on 3), and when it ends the teams play 4 on 4 to the next stoppage. Playoff games stay 5 on 5.',
  fourOnFour:
    'Overtime is played 4 on 4, as in the NHL from 1999 to 2015: each team plays its goalie, centre, left wing and both defencemen. A penalty makes it 4 on 3, and when it ends the teams play 4 on 4 again. Playoff games stay 5 on 5.',
  fourOnFourAll:
    'Every overtime, playoffs included, is played 4 on 4: each team plays its goalie, centre, left wing and both defencemen. A penalty makes it 4 on 3, and when it ends the teams play 4 on 4 again.',
  threeOnThreeAll:
    'Every overtime, playoffs included, is played 3 on 3: each team plays its goalie, centre, left wing and right defenceman. A penalty gives the other team a skater more (4 on 3), and when it ends the teams play 4 on 4 to the next stoppage.',
  fightingOff: 'The Game Setup screen starts with Fighting set to Off; players can still choose On or On - Arcade Mode.',
  fightingArcade: 'The Game Setup screen starts with Fighting set to On - Arcade Mode; players can still choose Off or On.',
  fighting:
    'Players can fight. A hard check between two players with Fighting ratings can start one, more often as a game gets rougher. Both get five minutes. Game Setup gets a Fighting setting: Off, On, or On - Arcade Mode (more fights).',
  secondAssist: 'When two players pass back and forth before a goal, the second assist is now credited.',
  oneTimerAssist: "A one-timer goal keeps its assists when the shooter's stick touched the pass before the shot.",
  regainAssist: 'A player who wins the puck back themselves and passes to the scorer gets their assist.',
  aggressionFix:
    'Aggression works as the rating reads: a higher rating means more penalties, where the original game mixes the values up (a 4 plays like a 1).',
  comebackFix:
    'A team tied or behind in the third period gets its comeback boost in the second half of the period, as intended, not the first.',
  blindRingFix:
    'The goalie can stop a loose puck sliding in near their stick, where the original game lets it through untouched, the way some five-hole goals go in.',
  nhlShootout:
    "Shootouts follow today's NHL rule: three rounds, then sudden death, over as soon as one team can't catch up, instead of the game's five rounds played out. For Shootout mode and the regular-season shootouts alike.",
  seasonShootout:
    'A regular-season game still tied after overtime is settled by a shootout, as in Shootout mode; the winners get one goal more, so it never ends in a tie.',
  seasonShootoutNow:
    'A regular-season game tied after period 3 goes straight to a shootout, with no overtime; the winners get one goal more, so it never ends in a tie.',
  seasonOvertime:
    'A regular-season game tied after overtime plays another overtime, and another, until someone scores, as playoff games do. It never ends in a tie.',
  openNetFix:
    'A one-timer at an open net, with the goalie out of position, is aimed at the middle of the net, not just under the crossbar, where it often sailed over.',
  rocketFix:
    "No more rocket passes: every pass goes at its normal speed, where the original game sends some up to twice as fast, or faster still. NHL '95's slow flat pass stays slow.",
  passFix:
    "Passes go to the teammate you're pointing at, as in NHL 94. In the original NHL '95 a pass now and then goes straight across instead of to a teammate off at an angle on that side, or back to a teammate behind the passer. The flip pass (A) is unchanged.",
}

// Where each is shown: the page's sections, and the hack sheet's.
export const NHL95_HACK_SECTIONS: { id: string; title: string; hacks: Nhl95Hack[] }[] = [
  // The sections of NHL 94's pages (hackgroups.ts), in their order.
  {
    id: 'fixes',
    title: 'Fixes',
    hacks: [
      'secondAssist', 'oneTimerAssist', 'regainAssist', 'aggressionFix', 'ppPkFix', 'comebackFix', 'openNetFix', 'passFix', 'faceoffFix', 'runawayFix',
      'penaltyShotTableFix', 'penaltyShotFixes', 'snipingFix', 'goaliePullFix', 'blindRingFix', 'awarenessFix', 'centreDefenceFix', 'goalieTurnFix',
      'shotScatterFix', 'rocketFix', 'stickReachFix', 'bodyBlockFix', 'lockedChangeFix', 'skatersFix', 'benchHopFix',
    ],
  },
  { id: 'statistics', title: 'Statistics', hacks: ['stickShots', 'bodychecks', 'timeOnIce', 'giveaways', 'blockedShots', 'shotMap', 'boxScoreQr', 'boxScoreQrAfter', 'threeStars', 'intermissionReport'] },
  { id: 'ratings', title: 'Ratings', hacks: ['baseWeight', 'hotColdRange', 'clutchTime'] },
  {
    id: 'rules',
    title: 'Rules',
    hacks: [
      'seasonOvertime', 'seasonShootout', 'seasonShootoutNow', 'nhlShootout', 'shootoutInjuries', 'threeOnThree', 'threeOnThreeAll', 'fourOnFour', 'fourOnFourAll', 'fourthPeriodOvertime',
      'penaltySeconds', 'realTime', 'delayedCalls', 'bCheckPenaltiesOff', 'referees', 'evenUpCalls', 'noIcing', 'hybridIcing', 'shootoutSc1', 'playoffsRound2',
    ],
  },
  { id: 'fighting', title: 'Fighting', hacks: ['fighting', 'fightingOff', 'fightingArcade', 'fightSeconds', 'fightsFour', 'fightMomentum', 'fightOnce', 'lateCheckFights', 'instigator'] },
  { id: 'energy', title: 'Energy and injury risk', hacks: ['stamina', 'energyDrain', 'energyRecovery', 'noSkatingDrain', 'burstEnergy', 'hitEnergy', 'holdEnergy', 'injuries', 'injuryBonus', 'injuryCap'] },
  { id: 'goalies', title: 'Goalies', hacks: ['goalieHold', 'diveHold', 'goalieWidth', 'goalieOut', 'goalieLine', 'goalieDelay', 'goalieLetThrough', 'goalieLetThroughRatings'] },
  { id: 'skating', title: 'Skating and the puck', hacks: ['shotsOnAim', 'noBobbles', 'speedBurst', 'turnRate', 'puckFriction', 'choppyIce', 'noFlips'] },
  { id: 'lines', title: 'Edit Lines and controls', hacks: ['anyPosition', 'nlcDefault', 'offPlaysSc1', 'lineBoxSeconds', 'lineNames'] },
  { id: 'looks', title: 'Looks and sound', hacks: ['organResume', 'goalReplay'] },
]

// What a ROM has that the original game does not: each hack on, and each setting not at the original's value.
const changed = ({ choices, unknown }: Nhl95HackState) => (hack: Nhl95Hack) => choices[hack] !== NO_NHL95_HACKS[hack] && !unknown.includes(hack)

// The hacks this ROM has, as a short post for a league's Discord.
export function nhl95HacksForDiscord(rom: Uint8Array, name: string): string {
  const state = detectNhl95Hacks(rom)
  const lines = NHL95_HACKS.filter(changed(state)).map((hack) => {
    const value = state.choices[hack]
    if (value === true || value === 'on') return `- **${NHL95_HACK_TITLES[hack]}**`
    // The original speed burst depends on how tired the player is, and its line change box on the team, so there is no
    // one number to give for them.
    if (typeof value === 'number' && hack !== 'speedBurst' && hack !== 'penaltySeconds' && hack !== 'lineBoxSeconds') {
      return `- **${NHL95_HACK_TITLES[hack]}**: ${nhl95HackValueText(hack, state.choices)} (the original game has ${nhl95HackValueText(hack, NO_NHL95_HACKS)})`
    }
    return `- **${NHL95_HACK_TITLES[hack]}**: ${nhl95HackValueText(hack, state.choices)}`
  })
  return discordPost(name, lines, NHL95_HACKS.filter((hack) => state.unknown.includes(hack)).map((hack) => NHL95_HACK_TITLES[hack]))
}

// The same, each hack explained, as a hack sheet (hacksheet.ts).
export function nhl95HackSheet(rom: Uint8Array, name: string): HackSheet {
  const state = detectNhl95Hacks(rom)
  const text = (hack: Nhl95Hack) => {
    const explain = NHL95_HACK_TEXTS[hack]
    return typeof explain === 'string' ? explain : explain(state.choices)
  }
  const sections = NHL95_HACK_SECTIONS.map((section) => ({
    heading: section.title,
    items: section.hacks.filter(changed(state)).map((hack) => ({ title: NHL95_HACK_TITLES[hack], text: text(hack) })),
  })).filter((section) => section.items.length > 0)
  return { name, game: "NHL '95 for the Genesis", sections, unread: NHL95_HACKS.filter((hack) => state.unknown.includes(hack)).map((hack) => NHL95_HACK_TITLES[hack]) }
}
