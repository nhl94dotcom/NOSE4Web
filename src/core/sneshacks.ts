import { fightTimeText, penaltyTimeText } from './penaltytime'
import type { RomProject } from './rom'
import { discordPost } from './discord'
import { FIGHT_INJURY_TEXTS, holdSeconds, REFEREE_TEXTS } from './hacks'
import { findCode, findCodeAll, findSnesTeamTable, loRomAddress, loRomBank, loRomOffset, searchingOften, snesCodeInPlace, snesHomeTeamAddress, splitSnesFile } from './snes'
import { SNES_FIGHT_BONUS_RANGE, SNES_FIGHT_SHARED_SITE, snesFightBlocked, snesFightCountJump, snesFightState, withoutSnesFight, withSnesFight } from './snesfight'
import { findSnesPairing, setSnesPairing } from './snesfightpairing'
import { snesRound2Place } from './menuteams'
import { snesPeriodCountPlace } from './snesmenu'
import {
  SNES_INTREPORT_2MB,
  SNES_INTREPORT_2MB_V1,
  SNES_INTREPORT_2MB_V2,
  SNES_INTREPORT_CODE16,
  SNES_INTREPORT_CODE16_V1,
  SNES_INTREPORT_CODE16_V2,
  SNES_INTREPORT_CODE24,
  SNES_INTREPORT_CODE24_V1,
  SNES_INTREPORT_CODE24_V2,
  SNES_INTREPORT_NT3,
  SNES_INTREPORT_RAM16,
  SNES_INTREPORT_RAM16_V1,
  SNES_INTREPORT_RAM16_V2,
  SNES_INTREPORT_RETAIL,
  SNES_INTREPORT_RETAIL_V1,
  SNES_INTREPORT_RETAIL_V2,
  SNES_INTREPORT_SA1,
  SNES_INTREPORT_SA1_RAM_MOVE,
  SNES_INTREPORT_SA1_V1,
  SNES_INTREPORT_SA1_V2,
} from './snesintreportcode'
import { refreshSnesSettings } from './snessettings'
import { BOX_CAPACITY, findSnesQrSite, snesQrApply, snesQrExtras, snesQrRemove, snesQrTarget } from './boxqr'
import { snesBoxSpec, type BoxExtras } from './boxscore'
import { freeSpace, keptBanks } from './snespictures'
import { SNES_SHOTMAP_COUNT, SNES_SHOTMAP_GOAL, SNES_SHOTMAP_PARAMS, SNES_SHOTMAP_SHOT, SNES_SHOTMAP_SHOW, SNES_SHOTMAP_START, SNES_SHOTMAP_TOUCH, snesShotCodeVersion, snesShotMapBlob, snesShotMapMenuAt } from './snesshotmap'
import { grownSnesRom, SNES_GROWN_SIZE } from './snes'
import { SNES_HACK_GROUPS } from './hackgroups'
import { SNES_ROM_BOT_EXPERT, SNES_ROM_BOT_TEXTS, snesRomBotIn, snesRomBotSize,withoutSnesRomBot, withSnesRomBot } from './snesrombot'

// Hacks for NHL '94 on the SNES, from the community's disassembly,
// NHL94SNESVault (github.com/Mhopkinsinc/NHL94SNESVault), whose patches were
// written to be put into a copy of the original ROM. Each is a set of places
// in the ROM with the original game's bytes and the hack's. A hack is
// recognised only where every one of its places holds one set or the other;
// anything else is some other change, and the hack is left alone. New code
// goes into room the original game leaves unused (0xFF), which it is put back
// to when the hack is taken out.

export type SnesHack =
  | 'hotColdFix'
  | 'ppPkFix'
  | 'defenceControl'
  | 'oneMinutePenalties'
  | 'thirtySecondPeriods'
  | 'noInterference'
  | 'noFlips'
  | 'noPenaltyShots'
  | 'noGoalPosts'
  | 'skipEaIntro'
  | 'barrPick'
  | 'barrCoin'
  | 'skipPucksIntro'
  | 'faceoffFix'
  | 'penaltyShotFixes'
  | 'extraAttackerFix'
  | 'yButtonFix'
  | 'comebackFix'
  | 'awarenessFix'
  | 'secondAssist'
  | 'stickShots'
  | 'bodychecks'
  | 'bodychecksShown'
  | 'forwardsAndDefence'
  | 'showMaxBoost'
  | 'manualPullGoalie'
  | 'regainAssist'
  | 'fourthPeriodOvertime'
  | 'hitEnergy'
  | 'holdEnergy'
  | 'injuryBonus'
  | 'noSkatingDrain'
  | 'freeBurst'
  | 'energySpeed'
  | 'goaliePoke'
  | 'seasonOvertime'
  | 'penaltyTime'
  | 'fighting'
  | 'injuries'
  | 'referees'
  | 'evenUpCalls'
  | 'seasonShootout'
  | 'threeOnThree'
  | 'creaseIcing'
  | 'hybridIcing'
  | 'shootoutInjuries'
  | 'fightTime'
  | 'fightsFour'
  | 'fightMomentum'
  | 'fightOnce'
  | 'lateCheckFights'
  | 'instigator'
  | 'fightInjuries'
  | 'bCheckPenaltiesOff'
  | 'oneTimerFix'
  | 'shotFix'
  | 'lockedChangeFix'
  | 'lockedDefenceFix'
  | 'openNetFix'
  | 'releaseFix'
  | 'timeOnIce'
  | 'timeOnIceShown'
  | 'postsFix'
  | 'nhlShootout'
  | 'choppyIce'
  | 'clutchTime'
  | 'giveaways'
  | 'giveawaysShown'
  | 'giveawayPages'
  | 'blockedShots'
  | 'blockedShotsShown'
  | 'blockedShotPages'
  | 'shotMap'
  | 'boxScoreQr'
  | 'boxScoreQrAfter'
  | 'organResume'
  | 'goalReplay'
  | 'practiceMode'
  | 'shootoutLinesFix'
  | 'intermissionReport'
  | 'realTime'
  | 'noIcing'
  | 'threeStars'
  | 'goalieHold'
  | 'diveHold'
  | 'goalieWidth'
  | 'goalieOut'
  | 'goalieLine'
  | 'speedBurst'
  | 'turnRate'
  | 'puckFriction'
  | 'puckFrictionFix'
  | 'sixtyFpsFixes'
  | 'sa1GoalieFix'
  | 'penaltyFreezeFix'
  | 'penShotLineFix'
  | 'starsFullTeamFix'
  | 'lineBoxSeconds'
  | 'nlcDefault'
  | 'offPlaysSc1'
  | 'shootoutSc1'
  | 'playoffsRound2'
  | 'timeoutBothTeams'
  | 'shotsOnAim'
  | 'noBobbles'
  | 'goalieLetThrough'
  | 'goalieLetThroughRatings'
  | 'romBot'

interface Site {
  // The game's address.
  at: number
  original: string
  hacked: string
}

const free = (count: number) => 'FF'.repeat(count)
const hex16 = (value: number) => [value & 0xff, value >> 8].map((b) => b.toString(16).padStart(2, '0')).join('')
const hex24 = (value: number) => hex16(value & 0xffff) + ((value >> 16) & 0xff).toString(16).padStart(2, '0')

// Faceoffs off the dots, as on the Genesis (see hacks.ts): Stop4Pen takes a
// raw spot and puts it on a dot only past the hash marks. The fix replaces
// that step with the NHL rules: a goal at centre; a penalty (codes $14 to
// $2E on the SNES, but not $16, an injury from a hit with no penalty) in the
// offending team's own end, at the dot on the side of
// the puck; anything else past a blue line at that end's dot on the puck's
// side, and in the neutral zone at the nearest neutral dot. limitfo runs as
// before. The stoppage is the newest entry in PenBuf, not the one a0 points
// after, which a roughing call from a hit (FallDown) leaves elsewhere. The 94 bytes from the raw spot to the call of limitfo become a call
// to the new code and a jump to that call. Stop4Pen keeps d0, d1 and a0 at
// $A5 and $A9 in the direct page in every build; PenBuf, pfgoal (the
// player's end) and the faceoff spot fox / foy move with the build.
const FACEOFF_REGION = 94
const faceoffOriginal = (fox: number, foy: number) =>
  'A5A5 85C5 38 E94600 3005 A94600 85A5 A5A5 38 E9BAFF 1005 A9BAFF 85A5 A5A9 38 E9A600 3013 A9CE00 85A9 A94600 85A5 A5C5 1005 ' +
  `A9BAFF 85A5 A5A9 38 E95AFF 1013 A932FF 85A9 A94600 85A5 A5C5 1005 A9BAFF 85A5 A5A5 8F${hex24(fox)} A5A9 8F${hex24(foy)}`
const faceoffCall = (to: number) => `20${hex16(to)} 80${(FACEOFF_REGION - 5).toString(16)} ${'EA'.repeat(FACEOFF_REGION - 5)}`
const faceoffCode = (penBuf: number, pfgoal: number, fox: number, foy: number) =>
  `A00000 B9${hex16(penBuf)} F004 C8 C8 80F7 C00000 F034 88 88 B9${hex16(penBuf)} 29FF00 C90E00 F059 C91400 9022 C92F00 B01D ` +
  `C91600 F018 B9${hex16(penBuf)} EB 297F00 0A A8 A9CE00 85A9 B9${hex16(pfgoal)} F005 A932FF 85A9 A5A5 3005 A94600 8003 A9BAFF 85A5 ` +
  `A5A9 300F C95900 9005 A9CE00 8012 A94100 800D C9A8FF B005 A932FF 8003 A9BFFF 85A9 8004 64A5 64A9 A5A5 8F${hex24(fox)} ` +
  `A5A9 8F${hex24(foy)} 60`
// Where the new code keeps fox's address, to find it in a ROM that has the hack.
const FACEOFF_FOX_AT = 0x7e
// PenBuf in the original game; it moves with the game's other variables.
const PEN_BUF = 0x15de
const minutes = (at: number): Site => ({ at, original: '02', hacked: '01' })

// Places by the original game's addresses. A hack not listed is always found
// by the code around it (see RELOCATED), as in a ROM whose code has moved.
const SITES: Partial<Record<SnesHack, Site[]>> = {
  // The game divides each player's hot or cold value by four with an unsigned
  // shift, so a cold value becomes a large one and puts the rating at the
  // maximum. The fix divides it keeping its sign.
  hotColdFix: [
    { at: 0x9fd234, original: 'B9121A 4A 4A', hacked: '2032FB EA EA' },
    {
      at: 0x9ffb32,
      original: free(17),
      hacked: 'B9121A 1009 49FF 1A 4A 4A 49FF 1A 60 4A 4A 60',
    },
  ],
  // The game adds the low half of a team's power play and penalty kill byte
  // on the power play and takes the high half off on the penalty kill, the
  // other way round from the data (as on the Genesis). The fix, the editor's
  // own, rewrites the two in the same 32 bytes, with the branches to them:
  // the power play takes the high half (LSR x4, AND #$F) and the penalty
  // kill the low half (AND #$F), each then stored as before.
  ppPkFix: [
    {
      at: 0x9fcf9d,
      original: 'F00D A00100 B789 290F00 8D0B0D 8013 A00100 B789 4A4A4A4A 290F00 49FFFF 1A 8D090D',
      hacked: 'F011 A00100 B789 4A4A4A4A 290F00 8D0B0D 800F A00100 B789 290F00 49FFFF 1A 8D090D',
    },
  ],
  // Turns defence control on for both teams at the start of every game.
  defenceControl: [
    { at: 0x9f837c, original: '22B2C69F', hacked: '2024FB EA' },
    { at: 0x9ffb24, original: free(14), hacked: '22B2C69F A90100 8D941C 8D961C 60' },
  ],
  // Minor penalties of one minute: each minor's length in the penalty table,
  // and the clock code taught to read a one-minute one.
  oneMinutePenalties: [
    ...[0x80d4c7, 0x80d4e9, 0x80d50b, 0x80d52b, 0x80d54b, 0x80d56b, 0x80d58c, 0x80d5b1, 0x80d5c9].map(minutes),
    { at: 0x9eb417, original: '29FF00', hacked: '4C5BFB' },
    { at: 0x9efb5b, original: free(19), hacked: 'C90104 F005 C9010A D003 4C21B4 29FF00 4C1AB4' },
  ],
  // The main menu's period lengths include a hidden fourth: 30 seconds.
  thirtySecondPeriods: [{ at: 0x9dacd7, original: '0300', hacked: '0400' }],
  noInterference: [{ at: 0x9ebaa8, original: '30BD', hacked: '80BD' }],
  // No flip passes (the user's request, 2026-12-17). The SNES flip is the dump-in (assignment adumpin, $14,
  // assdumpin: puckvz $10E0 + random and puckflip, at the corner or a target). A person's carrier starts it with Y in
  // doinput's .18 (bit #$4000 / bne .t3, after B's pass test): the branch goes nowhere, so Y with the puck does
  // nothing (without the puck, hold, and the line box's row, are other code). The computer starts it in chk4shot under
  // threat, 1 in 4 (lda seed / and #3 / bne / jmp StartDumpIn): the bne becomes bra, and it goes on to its shot and
  // pass checks. Nothing else starts a dump-in.
  noFlips: [
    { at: 0x9fc300, original: '18', hacked: '00' },
    { at: 0x9edf07, original: 'D0', hacked: '80' },
  ],
  noPenaltyShots: [{ at: 0x9ec063, original: 'D003', hacked: 'D008' }],
  // A puck that reaches the net between the posts is always a goal.
  noGoalPosts: [{ at: 0x9e9230, original: 'ADF90D', hacked: '4C0F92' }],
  // Ron Barr's pick: ScoutingReport sets hotterteam to the team whose players'
  // hot and cold sum is higher (the home team on a tie), then clears it unless
  // the two differ by 4 or more (cmp #$0004 / bcs), so Barr's "hotter team" line
  // comes only in some games. With 0 it comes every game.
  barrPick: [{ at: 0x9d8324, original: 'C90400', hacked: 'C90000' }],
  // Ron Barr's pick by a coin flip: from lda #$0001 / sta hotextreme to the
  // bra that skips the visitors' branch, the difference of the two sums
  // becomes stz hotextreme / jsl RandomWord / bpl to the rtl (the home team,
  // already in hotterteam) / lda VisTeam / sta hotterteam / rtl, so a team is
  // named every game, never "extremely", and the threshold after is skipped.
  barrCoin: [{ at: 0x9d82fe, original: 'A90100 8D431E AD451E 38 ED471E 3002 800D', hacked: '9C431E 22588680 1006 AD9A1C 8D411E 6B EA' }],
  skipPucksIntro: [{ at: 0x9f82c0, original: '2218B19D', hacked: 'EAEAEAEA' }],
  // NHL94SNESVault's ExtraAttackerFix (issue 10), as it has it: in Edit Lines,
  // picking a line's extra attacker for one of its positions puts them in both
  // and drops the player they replaced, since the game's own swap checks look at
  // neighbouring places only (Match Viewer tested it in the game). Edit Lines'
  // test of the line position (cmp #1) becomes a call to the Vault's code,
  // which finds the player moved among the line's places, the extra attacker's
  // too, and puts them back, then makes that test. Its code uses the original
  // game's work memory, so it is offered only in ROMs laid out as the original.
  // The Vault's searches the line's own number of rows and the extra
  // attacker's place after them (lineslots + 1 places from lineslots down),
  // which on the penalty-kill lines, of 4 rows, ends at the unused RW place
  // and never reaches the extra attacker (Match Viewer). NOSE4Web's searches
  // a fixed 6 places on every line, from the extra attacker's down (ADC #5
  // and LDX #6 / NOP for ADC lineslots and LDX lineslots / INX).
  extraAttackerFix: [
    { at: 0x9b8c96, original: 'C90100', hacked: '2078CE' },
    { at: 0x9bce78, original: free(66), hacked: '48 A5A5 18 690500 8595 A20600 EA A595 20728D CF8F1D9F F007 C695 CA D0F0 801E CA A5A5 18 6D9F1D ED8B1D 8595 20728D 48 A5A5 86AF 18 6DAF00 8595 68 207C8D 68 C90100 60' },
  ],
  // NHL94SNESVault's ForwardsAndDefenseHack: Edit Lines lists every skater,
  // forwards and defencemen, for every position. Where it counts the players
  // to list for a position, it counts the defencemen and the forwards
  // together. It needs the extra attacker fix, whose swaps it relies on, and
  // its code follows that fix's.
  forwardsAndDefence: [
    { at: 0x9b8e1a, original: '10 21 2200939B', hacked: 'EA EA EA 4CBACE' },
    { at: 0x9bceba, original: free(33), hacked: '2200939B 8DA31D 2200D39E A5A5 8DAB1D 22DC929B 18 6DA31D 8DA31D ADAB1D 4C3B8E' },
  ],
  // NHL94SNESVault's ShowMaxBoost, for a ROM with the hot and cold bug: where
  // the bug puts a rating at the maximum, Edit Lines and the team roster show
  // it as 100, as it plays, not the low value the game works out for display.
  // NOSE4Web's version tests the stored hot or cold byte ($16), as the game
  // in play does (any of $80 or more is maxed), where the Vault's tests the
  // value scaled for display ($14), which rounds a cold -1 to 0 and so missed
  // about 1 rating in 28 (Match Viewer). $9F:9ABD reloads A from $A5.
  showMaxBoost: [
    { at: 0x9f9a30, original: '4CBD9A', hacked: '4C43FB' },
    { at: 0x9ffb43, original: free(17), hacked: 'A516 C98000 B003 4CBD9A A96400 8DA500 6B' },
  ],
  // NHL94SNESVault's ManualPullGoalie: during play, L and R together pull a
  // team's goalie for an extra attacker, or put them back, with a beep. Where
  // the game reads whether the goalie is in the net, it first checks the pads:
  // the team's pad (player 1 for home, player 2 for away, or the first of
  // them on it) with L and R pressed turns GoalieInNetHmAw over, unless the
  // goalie is off for a penalty. That check runs only every 24 frames, so the
  // Vault's, reading the buttons held then, missed quick taps and turned a long
  // hold over twice (Match Viewer). NOSE4Web's acts on a press: GetNewPresses,
  // once a game loop, ends with a call (in place of its last store, which the
  // new code makes) to code that, for pads 1 and 2, sets a count of 24 loops
  // at $1EF0 or $1EF2 (unused RAM, Match Viewer) when the pad has just pressed
  // L or R and holds exactly L and R, and otherwise counts it down; the check
  // turns the goalie over when its pad's count is set, and clears it. While
  // the game is paused (sflags $15D8 bit 0) both counts are zeroed, as play
  // takes some 37 frames to resume without reading the pads, and a count left
  // from a press in a short pause would otherwise run out in play (Match
  // Viewer).
  manualPullGoalie: [
    { at: 0x9ed0bf, original: 'A491 B9AA17', hacked: '206EFB EA EA' },
    {
      at: 0x9efb6e,
      original: free(87),
      hacked:
        'A20000 AC9100 B9AA17 C900FF D001 60 B9C1FB DD841C F009 E8 E8 E00400 D0F1 802D BDF01E F028 9EF01E EA EA EA ' +
        'B9AA17 F007 C9FFFF F002 8016 49FFFF 99AA17 2207D49F A90070 8564 A90500 227DA180 A491 B9AA17 60 0100 0200',
    },
    { at: 0x9b84d8, original: '8DA20A', hacked: '20DBCE' },
    { at: 0x9bcedb, original: free(63), hacked: '8DA20A AD D815 4A 9007 9CF01E 9CF21E 60 A20000 BDB80A 293000 F013 BD7607 29FF00 C93000 D008 A91800 9DF01E 8009 BDF01E F004 3A 9DF01E E8 E8 E00400 D0D5 60' },
  ],
}

// Earlier versions of hacks, where NOSE4Web's own now differ: those
// NHL94SNESVault puts in, and NOSE4Web's own earlier ones. Recognised as the
// hack, and replaced by NOSE4Web's when asked.
const VAULT_VERSIONS: Partial<Record<SnesHack, Site[][]>> = {
  // NHL94SNESVault's PlayerStat_BodyChecks_Display (SDL16 has it), which leaves the column's sort on penalty minutes.
  bodychecksShown: [[
    { at: 0x9c8a60, original: 'BD8A19', hacked: 'BD8E16' },
    { at: 0x9cf32a, original: '504D', hacked: '4366' },
    { at: 0x9c8c18, original: '50656E616C74696573', hacked: '20436865636B732020' },
  ]],
  extraAttackerFix: [[
    { at: 0x9b8c96, original: 'C90100', hacked: '2078CE' },
    { at: 0x9bce78, original: free(66), hacked: '48 A5A5 18 6D9F1D 8595 AE9F1D E8 A595 20728D CF8F1D9F F007 C695 CA D0F0 801E CA A5A5 18 6D9F1D ED8B1D 8595 20728D 48 A5A5 86AF 18 6DAF00 8595 68 207C8D 68 C90100 60' },
  ]],
  showMaxBoost: [[
    { at: 0x9f9a30, original: '4CBD9A', hacked: '4C43FB' },
    { at: 0x9ffb43, original: free(14), hacked: '2414 3003 4CBD9A A96400 8DA500 6B' },
  ]],
  manualPullGoalie: [
    // NOSE4Web's of 9 November 2026, 10:00, which counted presses made in a pause.
    [
      { at: 0x9ed0bf, original: 'A491 B9AA17', hacked: '206EFB EA EA' },
      {
        at: 0x9efb6e,
        original: free(87),
        hacked:
          'A20000 AC9100 B9AA17 C900FF D001 60 B9C1FB DD841C F009 E8 E8 E00400 D0F1 802D BDF01E F028 9EF01E EA EA EA ' +
          'B9AA17 F007 C9FFFF F002 8016 49FFFF 99AA17 2207D49F A90070 8564 A90500 227DA180 A491 B9AA17 60 0100 0200',
      },
      { at: 0x9b84d8, original: '8DA20A', hacked: '20DBCE' },
      { at: 0x9bcedb, original: free(50), hacked: '8DA20A A20000 BDB80A 293000 F013 BD7607 29FF00 C93000 D008 A91800 9DF01E 8009 BDF01E F004 3A 9DF01E E8 E8 E00400 D0D5 60' },
    ],
    // NHL94SNESVault's.
    [
      { at: 0x9ed0bf, original: 'A491 B9AA17', hacked: '206EFB EA EA' },
      {
        at: 0x9efb6e,
        original: free(87),
        hacked:
          'A20000 AC9100 B9AA17 C900FF D001 60 B9C1FB DD841C F009 E8 E8 E00400 D0F1 802D BD7607 29FF00 C93000 D022 ' +
          'B9AA17 F007 C9FFFF F002 8016 49FFFF 99AA17 2207D49F A90070 8564 A90500 227DA180 A491 B9AA17 60 0100 0200',
      },
    ],
  ],
}

export const SNES_HACKS: SnesHack[] = [
  'hotColdFix',
  'ppPkFix',
  'defenceControl',
  'oneMinutePenalties',
  'thirtySecondPeriods',
  'noInterference',
  'noFlips',
  'noPenaltyShots',
  'noGoalPosts',
  'skipEaIntro',
  'barrPick',
  'barrCoin',
  'skipPucksIntro',
  'faceoffFix',
  'penaltyShotFixes',
  'extraAttackerFix',
  'yButtonFix',
  'comebackFix',
  'awarenessFix',
  'secondAssist',
  'stickShots',
  'bodychecks',
  'bodychecksShown',
  'forwardsAndDefence',
  'showMaxBoost',
  'manualPullGoalie',
  'regainAssist',
  'fourthPeriodOvertime',
  'hitEnergy',
  'holdEnergy',
  'injuryBonus',
  'noSkatingDrain',
  'freeBurst',
  'energySpeed',
  'goaliePoke',
  'seasonOvertime',
  'penaltyTime',
  'fighting',
  'injuries',
  'referees',
  'evenUpCalls',
  'seasonShootout',
  'threeOnThree',
  'creaseIcing',
  'hybridIcing',
  'shootoutInjuries',
  'fightTime',
  'fightsFour',
  'fightMomentum',
  'fightOnce',
  'lateCheckFights',
  'instigator',
  'fightInjuries',
  'bCheckPenaltiesOff',
  'oneTimerFix',
  'shotFix',
  'lockedChangeFix',
  'lockedDefenceFix',
  'openNetFix',
  'releaseFix',
  'timeOnIce',
  'timeOnIceShown',
  'postsFix',
  'nhlShootout',
  'choppyIce',
  'clutchTime',
  'giveaways',
  'giveawaysShown',
  'giveawayPages',
  'blockedShots',
  'blockedShotsShown',
  'blockedShotPages',
  'shotMap',
  'boxScoreQr',
  'boxScoreQrAfter',
  'organResume',
  'goalReplay',
  'practiceMode',
  'shootoutLinesFix',
  'intermissionReport',
  'realTime',
  'noIcing',
  'threeStars',
  'goalieHold',
  'diveHold',
  'goalieWidth',
  'goalieOut',
  'goalieLine',
  'speedBurst',
  'turnRate',
  'puckFriction',
  // After puck friction, whose amount its code follows.
  'puckFrictionFix',
  'sixtyFpsFixes',
  'sa1GoalieFix',
  'penaltyFreezeFix',
  'penShotLineFix',
  'starsFullTeamFix',
  'lineBoxSeconds',
  'nlcDefault',
  'offPlaysSc1',
  'shootoutSc1',
  'playoffsRound2',
  'timeoutBothTeams',
  'shotsOnAim',
  'noBobbles',
  // Its ratings switch after it: a word in its code (letThroughModePlaces).
  'goalieLetThrough',
  'goalieLetThroughRatings',
  // Match Viewer's computer opponent (snesrombot.ts), out before the others change and back in after them.
  'romBot',
]

export const SNES_HACK_TITLES: Record<SnesHack, string> = {
  hotColdFix: 'Hot and cold bug fix',
  ppPkFix: 'Power play and penalty kill fix',
  defenceControl: 'Defence control on',
  oneMinutePenalties: 'One-minute penalties',
  thirtySecondPeriods: '30-second periods',
  noInterference: 'No interference penalties',
  noFlips: 'No flip passes',
  noPenaltyShots: 'No penalty shots',
  noGoalPosts: 'No goal posts',
  skipEaIntro: 'Skip the EA intro',
  barrPick: "Ron Barr's pick every game",
  barrCoin: "Ron Barr's pick by a coin flip",
  skipPucksIntro: 'Skip the flying pucks intro',
  faceoffFix: 'Faceoffs on the dots',
  penaltyShotFixes: 'Penalty shot fixes',
  extraAttackerFix: 'Extra attacker fix',
  yButtonFix: 'Y button fix',
  comebackFix: 'Comeback bonus fix',
  awarenessFix: "Computer forwards' awareness fix",
  secondAssist: 'Second-assist bug fix',
  stickShots: 'Count stick deflections as shots',
  bodychecks: 'Bodycheck counts for each player',
  bodychecksShown: 'Bodychecks in Player Stats',
  forwardsAndDefence: 'Any skater at any position in Edit Lines',
  showMaxBoost: 'Show hot/cold-boosted ratings in Edit Lines',
  manualPullGoalie: 'Pull the goalie with L+R',
  regainAssist: 'Regained-puck assist fix',
  fourthPeriodOvertime: 'Extra period length with 99-minute overtime',
  hitEnergy: 'Energy lost when knocked down',
  holdEnergy: 'Energy lost when held or hooked',
  injuryBonus: 'Injury risk added by each knockdown',
  noSkatingDrain: 'Skating costs no energy',
  freeBurst: 'Speed bursts cost no energy',
  energySpeed: "Energy takes all of a skater's speed",
  goaliePoke: 'Goalie poke check reaches the ice',
  seasonOvertime: 'Overtime until a goal in the regular season',
  penaltyTime: 'Penalty time',
  fighting: 'Fighting',
  injuries: 'Injuries',
  referees: 'Referee strictness',
  evenUpCalls: 'Even-up calls',
  seasonShootout: 'A shootout for tied regular-season games',
  threeOnThree: '3 on 3 or 4 on 4 overtime',
  creaseIcing: 'No icing within the crease',
  hybridIcing: 'Hybrid icing',
  shootoutInjuries: 'The injured sit out the shootout',
  fightTime: 'Fighting penalty time',
  fightsFour: 'Fights 4 on 4',
  fightMomentum: 'Fight momentum',
  fightOnce: 'One fight a game',
  lateCheckFights: 'Late checks start fights',
  instigator: 'Instigator penalties',
  fightInjuries: 'Fight injuries',
  bCheckPenaltiesOff: 'B-checks with penalties off',
  oneTimerFix: 'One-timer that never fires fix',
  shotFix: 'Shot that never fires fix',
  lockedChangeFix: 'B button while checking or bursting fix',
  lockedDefenceFix: 'L and R defenceman pick while busy fix',
  openNetFix: 'Open net shot fix',
  releaseFix: 'Return from the penalty box fix',
  timeOnIce: 'Time on ice for each player',
  timeOnIceShown: 'Time on ice in Player Stats',
  postsFix: 'Posts counted for the right team',
  nhlShootout: 'Three-round shootout',
  choppyIce: 'Choppy ice',
  clutchTime: 'Clutch time',
  giveaways: 'Giveaways and takeaways for each player',
  giveawaysShown: 'Giveaways and takeaways in Game Stats',
  giveawayPages: 'Giveaways and takeaways in Player Stats',
  blockedShots: 'Blocked shots for each player',
  blockedShotsShown: 'Blocked shots in Game Stats',
  blockedShotPages: 'Blocked shots in Player Stats',
  shotMap: 'Shot map',
  boxScoreQr: 'Box-score QR code',
  boxScoreQrAfter: 'QR code after the game',
  organResume: 'Organ music after a pause',
  goalReplay: 'Replay after a goal',
  practiceMode: 'Practice mode',
  shootoutLinesFix: 'Line Changes kept after a shootout',
  intermissionReport: 'Intermission report',
  realTime: 'Real-time clock',
  noIcing: 'No icing',
  threeStars: 'Three stars',
  goalieHold: 'Goalie hold time',
  diveHold: 'Goalie hold after a dive catch',
  goalieWidth: 'Goalie range to each side',
  goalieOut: 'Goalie range up the ice',
  goalieLine: 'Goalie whistle line',
  speedBurst: 'Speed burst',
  turnRate: 'Stopping and turning',
  puckFriction: 'Puck friction',
  puckFrictionFix: 'Puck friction fix (SA-1)',
  sixtyFpsFixes: 'SA-1 timing fixes',
  sa1GoalieFix: 'Computer goalie save fix (SA-1)',
  penaltyFreezeFix: 'Penalty freeze fix',
  penShotLineFix: 'Line changes after a penalty shot',
  starsFullTeamFix: 'Stars fix for teams of 26',
  lineBoxSeconds: 'Line change box time',
  nlcDefault: 'The NLC line when no line is chosen',
  offPlaysSc1: 'Line changes Off plays Sc1',
  shootoutSc1: 'Shootout shooters from Sc1',
  playoffsRound2: 'Playoffs start in round 2',
  timeoutBothTeams: 'Timeouts rest both teams',
  shotsOnAim: 'Shots go where they are aimed',
  noBobbles: 'Skaters never bobble the puck',
  goalieLetThrough: 'Goalies let some shots through',
  goalieLetThroughRatings: "Shots let through by the goalie's ratings",
  romBot: 'ROM bot: a stronger computer opponent',
}

// Hacks that go together, as NHL94SNESVault has them: one that needs another
// on, and two that cannot both be.
// Energy taking all of a skater's speed needs skating to cost nothing: goalies never go to the bench, so the
// drain would slow them more than the original game does (Match Viewer).
// The SA-1 timing fixes take the puck friction fix with them, so the SA-1 game runs at the original's rate throughout.
const NEEDS: Partial<Record<SnesHack, SnesHack>> = { forwardsAndDefence: 'extraAttackerFix', fourthPeriodOvertime: 'thirtySecondPeriods', energySpeed: 'noSkatingDrain', bodychecksShown: 'bodychecks', timeOnIceShown: 'timeOnIce', giveawaysShown: 'giveaways', giveawayPages: 'giveaways', blockedShotsShown: 'blockedShots', blockedShotPages: 'blockedShots', sixtyFpsFixes: 'puckFrictionFix', boxScoreQrAfter: 'boxScoreQr', goalieLetThroughRatings: 'goalieLetThrough' }
// Game Stats has one row added by each, at the same places.
const EXCLUDES: [SnesHack, SnesHack][] = [['showMaxBoost', 'hotColdFix'], ['seasonOvertime', 'seasonShootout'], ['barrPick', 'barrCoin'], ['giveawaysShown', 'blockedShotsShown']]

// Hacks that are part of another option: one choice on the pages, two parts in the ROM. A part shows on its own
// only in a ROM that has it and not the whole (such as Match Viewer's test ROMs of the puck friction fix alone).
export const SNES_PART_OF: Partial<Record<SnesHack, SnesHack>> = { puckFrictionFix: 'sixtyFpsFixes' }
export const snesHackShown = (hack: SnesHack, choices: SnesHackChoices) => {
  const whole = SNES_PART_OF[hack]
  return !whole || (choices[hack] && !choices[whole])
}

// `choices` with `hack` just set to `on`, and the hacks that go with it set to match.
export function withSnesHackChoice(choices: SnesHackChoices, hack: SnesHack, on: boolean): SnesHackChoices {
  const next = { ...choices, [hack]: on }
  // Turning off an option turns off its parts.
  if (!on) for (const [part, whole] of Object.entries(SNES_PART_OF) as [SnesHack, SnesHack][]) if (whole === hack) next[part] = false
  for (const [needer, needed] of Object.entries(NEEDS) as [SnesHack, SnesHack][]) {
    if (on && hack === needer) next[needed] = true
    if (!on && hack === needed) next[needer] = false
  }
  // 3 on 3 overtime takes the return fix with it (applySnesHacks puts it in), and does not stay without it.
  if (on && hack === 'threeOnThree') next.releaseFix = true
  if (!on && hack === 'releaseFix') next.threeOnThree = false
  for (const pair of EXCLUDES) if (on && pair.includes(hack)) next[pair[0] === hack ? pair[1] : pair[0]] = false
  // The fights' options go with fighting: off with NOSE4Web's fights (McMarkis's builds have their own, never changed
  // here).
  if (hack === 'fighting' && !on) for (const hooker of FIGHT_HOOKERS) next[hooker] = false
  return next
}

// A hack's title inside a sentence: "the hot and cold bug fix", but "a shootout for ..." as it is.
const theTitle = (hack: SnesHack) => {
  // Only the first letter lowered, so the rest keeps its capitals; one that starts with a name as it is.
  const whole = SNES_HACK_TITLES[hack]
  if (/^Ron Barr/.test(whole)) return whole
  const title = whole.replace(/^[A-Z](?=[a-z ])/, (letter) => letter.toLowerCase())
  return /^(a|an) /.test(title) ? title : `the ${title}`
}

// Why these choices cannot go into a ROM together, if they cannot.
function clash(choices: SnesHackChoices): string | null {
  for (const [needer, needed] of Object.entries(NEEDS) as [SnesHack, SnesHack][]) {
    if (choices[needer] && !choices[needed]) {
      // A part of the option itself (hidden on the pages): named as the part it is.
      if (SNES_PART_OF[needed] === needer) return `${SNES_HACK_TITLES[needer]} cannot go in without its puck friction part, which this ROM cannot take.`
      return `${SNES_HACK_TITLES[needer]} needs ${theTitle(needed)} on.`
    }
  }
  for (const [a, b] of EXCLUDES) if (choices[a] && choices[b]) return `${SNES_HACK_TITLES[a]} and ${theTitle(b)} cannot both be on.`
  return null
}

export type SnesHackChoices = Record<SnesHack, boolean>

export interface SnesHackState {
  choices: SnesHackChoices
  // Hacks whose places hold something else. They are never changed.
  unknown: SnesHack[]
  // Hacks the ROM has in NHL94SNESVault's version, where NOSE4Web's differs.
  vaultVersions?: SnesHack[]
  // Hacks not offered for this build, which has its own of the same (off, and not to be put in), with why.
  notOffered?: Partial<Record<SnesHack, string>>
  // The amount each hack that holds one has, 0 where it is off.
  amounts?: Record<SnesAmount, number>
}

const hexBytes = (text: string) => Uint8Array.from(text.replace(/\s/g, '').match(/../g)!.map((pair) => parseInt(pair, 16)))

// ---------------------------------------------------------- moved code
// ROMs rebuilt from the disassembly (the 32-team build) have the same code
// in other places, calling routines and reading variables at other
// addresses. There each hack's places are found by the code around them,
// and its bytes made with that ROM's addresses; new code goes into room
// left unused in the same bank.

// A place in the ROM (an offset in it) and its two contents; the original is
// null where a hack in the ROM has lost it.
interface Placed {
  at: number
  original: Uint8Array | null
  hacked: Uint8Array
  // For a hack that holds an amount, on its new code: the amount, and whether it is NOSE4Web's earlier version.
  amount?: number
  earlier?: boolean
}

const word = (value: number) => [value & 0xff, (value >> 8) & 0xff]
const bytesOf = (...parts: (number | number[] | Uint8Array | string)[]) =>
  Uint8Array.from(parts.flatMap((part) => (typeof part === 'string' ? [...hexBytes(part)] : typeof part === 'number' ? [part] : [...part])))
const same = (rom: Uint8Array, at: number, bytes: Uint8Array) => bytes.every((byte, i) => rom[at + i] === byte)
const unused = (count: number) => new Uint8Array(count).fill(0xff)

// The one place of some code: its offset, or -1 if it is not there once.
function only(rom: Uint8Array, pattern: string): number {
  const found = findCodeAll(rom, pattern)
  return found.length === 1 ? found[0].at : -1
}

// Room for `count` bytes in the bank of `near`: the end of the last unused run there long enough, 8 bytes of it left
// before, as what comes before it can end in $FF itself: a Game Stats row's table ends in 8 (statRowPlaces), and a
// byte left was too few for the SA-1 goalie fix's 7 bytes, which went on top of them.
const ROOM_BEFORE = 8
function roomInBank(rom: Uint8Array, near: number, count: number): number {
  const start = near - (near % 0x8000)
  const end = Math.min(rom.length, start + 0x8000)
  for (let i = end; i > start; ) {
    let run = i
    while (run > start && rom[run - 1] === 0xff) run--
    if (i - run >= count + ROOM_BEFORE) return i - count
    i = run - 1
  }
  return -1
}

// How far the game's variables have moved from the original game's: none in
// a LoROM rebuild, $6000 in the SA-1 build.
function shift(rom: Uint8Array): number | null {
  const home = snesHomeTeamAddress(rom)
  return home === null ? null : home - 0x1c98
}

// Code that calls new code (JSR or JMP to it in the same bank), and the new
// code: placed where the call says when the hack is in, else in free room.
function withNewCode(rom: Uint8Array, site: number, call: (address: number) => Uint8Array, original: Uint8Array | null, code: Uint8Array): Placed[] | null {
  const hackedAt = loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1))
  const isIn = original === null || !same(rom, site, original)
  const room = isIn ? hackedAt : roomInBank(rom, site, code.length)
  if (room < 0) return null
  return [
    { at: site, original, hacked: call(loRomAddress(room)) },
    { at: room, original: unused(code.length), hacked: code },
  ]
}
const readU16 = (rom: Uint8Array, at: number) => rom[at] | (rom[at + 1] << 8)
// The fourth period length's overtime: 99 minutes.
const FOURTH_OVERTIME = 99 * 60

// ------------------------------------------------------- energy lost to hits
// The hacks whose new code holds an amount: energy (0 to $1000) a skater
// loses. 0 is off. The recommended amounts are Match Viewer's, from measured
// shifts: a burst's cost for a knockdown, half that for a hold; up to a quarter of full energy.
export type SnesAmount = 'hitEnergy' | 'holdEnergy' | 'injuryBonus' | 'penaltyTime' | 'fighting' | 'injuries' | 'referees' | 'seasonShootout' | 'threeOnThree' | 'fightTime' | 'threeStars' | 'goalieHold' | 'diveHold' | 'goalieWidth' | 'goalieOut' | 'goalieLine' | 'speedBurst' | 'turnRate' | 'puckFriction' | 'lineBoxSeconds' | 'instigator' | 'fightInjuries' | 'goalieLetThrough' | 'romBot'
export const SNES_AMOUNTS: SnesAmount[] = ['hitEnergy', 'holdEnergy', 'injuryBonus', 'penaltyTime', 'fighting', 'injuries', 'referees', 'seasonShootout', 'threeOnThree', 'fightTime', 'threeStars', 'goalieHold', 'diveHold', 'goalieWidth', 'goalieOut', 'goalieLine', 'speedBurst', 'turnRate', 'puckFriction', 'lineBoxSeconds', 'instigator', 'fightInjuries', 'goalieLetThrough', 'romBot']
// The amount that is the original game, the hack off: none, but 60 seconds for each penalty minute.
// Fighting's amount is its bonus to the fighting ratings, which can be 0 with the fights in: off is -1.
// The injuries choice's amount: 0 the original game.
export const SNES_INJURY_TEXTS = ['As in the original game', 'Never: a hit is only a fall', 'The penalty, but no injury', 'Every injury for the period', 'Every injury for the game', 'A long fall instead: down about 5 seconds']
// SPAinjury1's two lists (SPFfallback 281 and +16, falling and lying for ever) and the long fall's: the back fall's
// frames getting up (SPFduck 345, +4), lying 300 ticks, about 5 seconds (an ordinary fall lies 100; Match Viewer).
const SNES_LONG_FALL = '2c01'
const SNES_FALL_LISTS = [
  { original: '19011400' + '1a011400' + '1b01e803' + '1b0118fc', longFall: '1a010600' + '1b01' + SNES_LONG_FALL + '1c010800' + '5901f8ff' },
  { original: '29011400' + '2a011400' + '2b01e803' + '2b0118fc', longFall: '2a010600' + '2b01' + SNES_LONG_FALL + '2c010800' + '5d01f8ff' },
]
// The referee's choice: very lenient (0) to very strict (4), the Genesis's REFEREE_TEXTS; 2 the original game.
export const SNES_REFEREE_TEXTS = Object.values(REFEREE_TEXTS)
// The fights' two choices, 0 the fights as McMarkis made them. The instigator's last three came later (2026-12-04), so
// their amounts are out of the order the page shows them in.
export const SNES_INSTIGATOR_TEXTS = [
  'As in the fighting patch',
  'In every fight',
  'Never',
  'Sometimes, only after the whistle',
  'Always after the whistle, never during play',
  'Always after the whistle, sometimes during play',
]
export const SNES_INSTIGATOR_ORDER = [0, 3, 4, 5, 1, 2]
export const SNES_FIGHT_INJURY_TEXTS = Object.values(FIGHT_INJURY_TEXTS)
// The shootout's choice: none, after one overtime, or after period 3 with no overtime.
export const SNES_SHOOTOUT_TEXTS = ['None: as the original game', 'A shootout after one overtime', 'A shootout after period 3, no overtime']
// An amount in words, for the Apply list, Changes and the Discord post.
export function snesAmountText(hack: SnesAmount, value: number): string {
  switch (hack) {
    case 'fighting':
      return value === SNES_AMOUNT_OFF.fighting ? 'off' : `on, with a bonus of ${value}`
    case 'injuries':
      return SNES_INJURY_TEXTS[value]?.toLowerCase() ?? String(value)
    case 'referees':
      return SNES_REFEREE_TEXTS[value]?.toLowerCase() ?? String(value)
    case 'instigator':
      return SNES_INSTIGATOR_TEXTS[value]?.toLowerCase() ?? String(value)
    case 'fightInjuries':
      return SNES_FIGHT_INJURY_TEXTS[value]?.toLowerCase() ?? String(value)
    case 'seasonShootout':
      return SNES_SHOOTOUT_TEXTS[value]?.toLowerCase() ?? String(value)
    case 'threeOnThree':
      return ['off', '3 on 3 in the regular season', '3 on 3 in every overtime', '4 on 4 in the regular season', '4 on 4 in every overtime'][value] ?? String(value)
    case 'penaltyTime':
      return penaltyTimeText(value)
    case 'fightTime':
      return fightTimeText(value)
    case 'speedBurst':
      return value === 0 ? "the original game's" : String(value)
    case 'threeStars':
      return SNES_STAR_TEXTS[value]?.toLowerCase() ?? String(value)
    case 'goalieHold':
      return value === 0 ? 'no whistle' : `${holdSeconds(value)} seconds`
    case 'diveHold':
      return `${holdSeconds(value)} seconds`
    case 'goalieWidth':
    case 'goalieOut':
    case 'goalieLine':
    case 'turnRate':
    case 'puckFriction':
      return String(value)
    case 'lineBoxSeconds':
      return value === 0 ? "the original game's (5 seconds home, 6 visitors)" : `${value} seconds`
    case 'goalieLetThrough':
      return value === 0 ? 'off' : `${value}%`
    case 'romBot':
      return SNES_ROM_BOT_TEXTS[value]?.toLowerCase() ?? String(value)
    default:
      return value === SNES_AMOUNT_OFF[hack] ? 'off' : String(value)
  }
}
// The goalie settings' original game (see goalieEnv): hold 140 frames, range 48 to each side and 228 from centre,
// whistle line 187 from centre. The line is at most 210, as a computer goalie with the puck is always 211 or more out.
// The range can only shrink (Match Viewer): updateplayers also holds every goalie without the puck, while the clock
// runs, within 43 of the middle and 229 or more from centre (cmp #$FFD5 / #$002C, #$00E5 / #$FF1B), so a wider box
// or one farther out changes nothing; hence width at most 48 and distance at least 228.
export const SNES_GOALIE_HOLD = 140
// A catch in a dive: 5 frames, counted once the goalie is up.
export const SNES_DIVE_HOLD = 5
export const SNES_GOALIE_WIDTH = 48
export const SNES_GOALIE_OUT = 228
export const SNES_GOALIE_LINE = 187
export const SNES_GOALIE_LINE_MOST = 210
export const SNES_AMOUNT_OFF: Record<SnesAmount, number> = { hitEnergy: 0, holdEnergy: 0, injuryBonus: 0, penaltyTime: 60, fighting: -1, injuries: 0, referees: 2, seasonShootout: 0, threeOnThree: 0, fightTime: 0, threeStars: 0, goalieHold: SNES_GOALIE_HOLD, diveHold: SNES_DIVE_HOLD, goalieWidth: SNES_GOALIE_WIDTH, goalieOut: SNES_GOALIE_OUT, goalieLine: SNES_GOALIE_LINE, speedBurst: 0, turnRate: 0x70, puckFriction: 9, lineBoxSeconds: 0, instigator: 0, fightInjuries: 0, goalieLetThrough: 0, romBot: 0 }
export const RECOMMENDED_SNES_HIT_ENERGY = 204
export const RECOMMENDED_SNES_HOLD_ENERGY = 102
// Energy lost only to hits, as on the Genesis: skating and bursts cost nothing, a knockdown a third of full energy, a hold half that.
export const SNES_HITS_ONLY = { hitEnergy: 1365, holdEnergy: 683 } as const
// For the Genesis's effect (+27% injuries, 1.33 times for the most-hit): Match Viewer's estimates from 29
// recorded SNES league games, the knockdown counted before its own roll, up to 5 knockdowns, are +4 at +18%
// and 1.23, +5 at +23% and 1.29, +6 at +27% and 1.35, +7 at +32% and 1.41, +8 at +37% and 1.47, +19 at +87%
// and 2.11; indicative only, as the recordings had no SNES injuries.
export const RECOMMENDED_SNES_INJURY_BONUS = 6
export const SNES_AMOUNT_RANGES: Record<SnesAmount, [number, number]> = { hitEnergy: [0, 4096], holdEnergy: [0, 4096], injuryBonus: [0, 20], penaltyTime: [1, 255], fighting: SNES_FIGHT_BONUS_RANGE, injuries: [0, 5], referees: [0, 4], seasonShootout: [0, 2], threeOnThree: [0, 4], fightTime: [0, 2047], threeStars: [0, 2], goalieHold: [0, 3600], diveHold: [1, 3600], goalieWidth: [0, SNES_GOALIE_WIDTH], goalieOut: [SNES_GOALIE_OUT, 255], goalieLine: [0, SNES_GOALIE_LINE_MOST], speedBurst: [0, 95], turnRate: [1, 225], puckFriction: [1, 12], lineBoxSeconds: [0, 10], instigator: [0, 5], fightInjuries: [0, 3], goalieLetThrough: [0, 20], romBot: [0, SNES_ROM_BOT_EXPERT] }
const isAmount = (hack: SnesHack): hack is SnesAmount => (SNES_AMOUNTS as SnesHack[]).includes(hack)
// Where the code keeps its amount, and the position or flail operand it ends with.
const HIT_AMOUNT_AT = 38
const HIT_POSITION_AT = 58
const HOLD_AMOUNT_AT = 25
const HOLD_FLAIL_AT = 45
// Where the roll's bonus and impact operands are in its piece of the injury block.
const INJURY_BONUS_AT = 36
const INJURY_IMPACT_AT = 55

// What the energy code needs from this ROM, all from the energy drain in
// playeracc: lda.l OptLine / beq; ...; jsl getpde; lda d0; sec; sbc #33 ...
// (lda seed / and #$3F / bne: one call in 64; the bne is bra with noSkatingDrain).
// playeracc's drain, in two forms: the original game's, every 64th frame (lda frames / and #$3F / bne past it), and a
// later 60 fps build's (lda frames / and #$7F / cmp dp / bcs past it: a league's SA-1 Classic + 60 fps + Fighting ROM,
// 2026-11-26). Each with where its skip branch is and what that branch is; what follows is the same, 2 bytes on.
const DRAIN_TAIL = '22......a5..38e9210085..c9000c30..bd....85..1865..85..5c......'
const DRAINS = [
  { pattern: 'af......f0..ad....293f00' + '....' + DRAIN_TAIL, skipAt: 12, branch: 0xd0 },
  { pattern: 'af......f0..ad....297f00c5..' + '....' + DRAIN_TAIL, skipAt: 14, branch: 0xb0 },
  // The original's, with the 60 fps timing fixes' and #$7F (an SA-1 build: a 128th of the frames, each one a step).
  { pattern: 'af......f0..ad....297f00' + '....' + DRAIN_TAIL, skipAt: 12, branch: 0xd0 },
]
// The drain the ROM has: where it starts, its skip branch, and how far its later parts are moved from the original's.
function findDrain(rom: Uint8Array): { at: number; skipAt: number; branch: number; moved: number } | null {
  const found = DRAINS.map((d) => ({ ...d, at: only(rom, d.pattern) })).filter((d) => d.at >= 0)
  if (found.length !== 1) return null
  const { at, skipAt, branch } = found[0]
  return { at, skipAt: at + skipAt, branch, moved: skipAt - 12 }
}
// jml setpde. The direct-page a2 and d1 are read from getpde itself.
function energyEnv(
  rom: Uint8Array,
): { gmclock: Uint8Array; optLine: Uint8Array; getpde: Uint8Array; setpde: Uint8Array; a2: number; d0: number; d1: number; pnum: Uint8Array; pfteam: Uint8Array } | null {
  const found = findDrain(rom)
  if (!found) return null
  // Past the skip branch, the original's offsets moved on by the later form's 2 bytes.
  const drain = found.at
  const m = found.moved
  const getpde = rom.slice(drain + 15 + m, drain + 18 + m)
  const at = loRomOffset(getpde[2], getpde[0] | (getpde[1] << 8))
  if (at < 0 || at + 19 > rom.length || rom[at] !== 0xbd || rom[at + 7] !== 0x85 || rom[at + 17] !== 0x85) return null
  // FallDown's .t2 tests the clock with lda.w gmclock (its first 3 bytes may be the hit energy's jsr).
  const fall = only(rom, '......' + 'f0..64..bd....f005a9020085..ad....d0..a4........1a99')
  if (fall < 0) return null
  return {
    gmclock: rom.slice(fall + 18, fall + 20),
    optLine: rom.slice(drain, drain + 4),
    getpde,
    setpde: rom.slice(drain + 42 + m, drain + 45 + m),
    a2: rom[at + 18],
    d0: rom[drain + 19 + m],
    d1: rom[at + 8],
    pnum: rom.slice(at + 1, at + 3),
    pfteam: rom.slice(at + 10, at + 12),
  }
}

// The penalties whose length the one-minute penalties change, by the bytes
// around each (the same in every build).
const MINOR_PENALTIES = [
  ['00000200f6fa', '040a0043'],
  ['010a010bfffe', '040a0053'],
  ['01020103fffe', '040a0054'],
  ['01040105fffe', '0a0a0052'],
  ['010d010efffe', '040a0052'],
  ['010d010efffe', '04090048'],
  ['01090108fffe', '040d0043'],
  ['010f0110fffe', '040e0049'],
  ['0101060cfffe', '04090048'],
]

type Relocate = (rom: Uint8Array, source: Uint8Array | null, amount?: number) => Placed[] | null

// Where the shootout keeps what it saves, by the ROM's RAM: the original's (and its rebuilds'), in bank $7E; the
// SA-1 builds', with the low variables `shift` on and the game state and the saved state in bank $40 (BW-RAM).
const SHOOTOUT_RAM = [
  { shift: 0, bank: 0x7e, low: 0xf100, game: 0xf880, last: 0xfc08, extra: 0xfc10 },
  { shift: 0x6000, bank: 0x40, low: 0x4810, game: 0x4f90, last: 0x5318, extra: 0x5320 },
]
// The shootout's two hooks' lengths, and where B keeps the tie test it does after.
const SHOOTOUT_A_LENGTH = 37
const SHOOTOUT_B_LENGTH = 51
const SHOOTOUT_B_TEST = 44
// How long the Stars of the Game show after a season shootout: 3 seconds.
const SHOOTOUT_STARS_FRAMES = 180
// ------------------------------------------------------ 3 on 3 overtime
// As on the Genesis (hacks.ts, threeOnThree): in overtime each team has its
// goalie and its line's LW, C and RD; a penalty gives the other team a skater
// more (4 on 3, 5 on 3), 4 on 4 when it ends until the next whistle, then 3 on
// 3 again; a team always has three skaters. The SNES's setpersonel stops at the
// team's sixth sort object and takes the last free one, so it has no need of the
// Genesis's short-handed lineup fix (hacks.ts, skatersFix).
// The SNES has no overtime mark: overtime is gsp 3 or more, and not in a
// shootout (shootoutmode) or a penalty shot (penshot); for the regular season
// only, OptPlayMode 0 too. Its places, found by the code around them:
// - releasepl, SetPlList and getlinee load priolist as lda #bank / sta a0+2 /
//   lda #priolist / sta a0; the last two become jsr / nops to code that, in
//   overtime, points a0 at an order of its own (G, C, LW, RD, LD, RW, EA) in
//   its own bank (phk, and per for the address). SetPlList's penalty shot order
//   (priolist+7) is loaded after, as before.
// - InProgress_coin's stz a2 / jsl InProgress_ap / lda #2 / sta a2 / jsl
//   InProgress_ap (not reached in a penalty shot) becomes jsr / nops to code
//   that, in overtime, counts each team's players kept off by penalties as
//   InProgress_ap does (the "just called" bit cleared, coincidental and
//   injured not counted, at most 2), then sets each team 4 and the other's
//   penalties beyond its own; else the two calls as they were. (The earlier
//   version gave a team at most 6 less its boxed players, two skaters with three in the box.)
//   Neither team more than two skaters ahead of the other, as the NHL allows.
// - StartPer's stz reloadtime, before the period's clock is set, becomes jsr
//   to code that does it, then the same count for the opening faceoff (a
//   penalty from the third period carries over as 4 on 3), and in a shootout
//   puts both teams back to 6.
// - puckfaceoff2's row of its formation table for the number on the ice
//   (lda d4 / negate / adc #6 / asl x3 / sta d4) becomes jsr / nops: in
//   overtime the full row, each player on their own spot.
// - GetLowestPen's power-play team at full strength test (lda tmap,y /
//   cmp #6, then beq) becomes jsr / nops: in overtime Z is set when that team
//   has no one in its box list but for coincidental penalties.
// 4 on 4 (amounts 3 and 4) is the same but for the count: with no penalty to count each team is given 5, not 4 (its LD
// too), and with one the numbers are 3 on 3's, which are the NHL's for 4 on 4 as well (hacks.ts).
const OT3_TEXTS = [
  'Off: 5 on 5, as the original game',
  '3 on 3 in the regular season',
  '3 on 3 in every overtime, playoffs included',
  '4 on 4 in the regular season',
  '4 on 4 in every overtime, playoffs included',
]
export const SNES_THREE_ON_THREE_TEXTS = OT3_TEXTS

// Machine code from hex, labels, 8-bit branches (opcode and label), per and brl (label).
type Asm65 = (string | number[] | Uint8Array | { label: string } | { branch: number; to: string } | { per: string } | { brl: string })[]
function asm65(parts: Asm65): Uint8Array {
  const size = (part: Asm65[number]) =>
    typeof part === 'string' ? hexBytes(part).length : Array.isArray(part) || part instanceof Uint8Array ? part.length : 'label' in part ? 0 : 'branch' in part ? 2 : 3
  const labels = new Map<string, number>()
  let pc = 0
  for (const part of parts) {
    if (typeof part === 'object' && !Array.isArray(part) && !(part instanceof Uint8Array) && 'label' in part) labels.set(part.label, pc)
    pc += size(part)
  }
  const out: number[] = []
  for (const part of parts) {
    if (typeof part === 'string') out.push(...hexBytes(part))
    else if (Array.isArray(part) || part instanceof Uint8Array) out.push(...part)
    else if ('label' in part) continue
    else if ('branch' in part) {
      const to = labels.get(part.to)
      const by = to === undefined ? NaN : to - (out.length + 2)
      if (!(by >= -128 && by <= 127)) throw new Error(`Branch to ${part.to} out of reach.`)
      out.push(part.branch, by & 0xff)
    } else {
      const [op, name] = 'per' in part ? [0x62, part.per] : [0x82, (part as { brl: string }).brl]
      const by = labels.get(name)! - (out.length + 3)
      out.push(op, by & 0xff, (by >> 8) & 0xff)
    }
  }
  return Uint8Array.from(out)
}
const BCC = 0x90
const BCS = 0xb0
const BEQ = 0xf0
const BNE = 0xd0
const BMI = 0x30
const BPL = 0x10
const BRA = 0x80

interface Ot3Env {
  gsp: number
  shootout: number
  penshot: number
  tmap: number
  tmpdst: number
  tmboxlist: number
  reloadtime: number
  playMode: Uint8Array
  prio: { bank: number; address: number }
  a0: number
  a2: number
  d0: number
  d1: number
  d4: number
  inProgressAp: Uint8Array
}

// Falls through when 3 on 3 is on now (season: in the regular season too), else branches to `skip`.
const ot3Active = (env: Ot3Env, season: boolean, skip: string): Asm65 => [
  bytesOf('AD', word(env.gsp), 'C9 0300'),
  { branch: BCC, to: skip },
  bytesOf('AD', word(env.shootout)),
  { branch: BNE, to: skip },
  bytesOf('AD', word(env.penshot)),
  { branch: BNE, to: skip },
  ...(season ? [bytesOf('AF', env.playMode), { branch: BNE, to: skip }] : []),
]
// Team `base`'s count (tmpdst from base: 0, or $34 for the visitors): d0 its penalties as InProgress_ap counts them,
// at most 2, d1 every player in its box. Y and X used.
const ot3Count = (env: Ot3Env, base: number, tag: string): Asm65 => [
  bytesOf('64', env.d0, '64', env.d1, 'A0 3200'),
  { label: `lp${tag}` },
  bytesOf('98 18 69', word(base), 'AA BD', word(env.tmpdst)),
  { branch: BMI, to: `nap${tag}` },
  { branch: BEQ, to: `nap${tag}` },
  bytesOf('E6', env.d1, '29 FFDF 9D', word(env.tmpdst), '89 0050'),
  { branch: BNE, to: `nap${tag}` },
  bytesOf('A5', env.d0, 'C9 0200'),
  { branch: BEQ, to: `nap${tag}` },
  bytesOf('E6', env.d0),
  { label: `nap${tag}` },
  '88 88',
  { branch: BPL, to: `lp${tag}` },
]
// Both teams' players on the ice in overtime; X kept, a2 left at 2 as InProgress_coin leaves it.
// NOSE4Web's earlier version (before 2 December 2026) took each team's boxed players from the 6 (sec / sbc), where this
// one has nops: the same length, so either is found and replaced in place.
interface Ot3Kind {
  earlier: boolean
  four: boolean
}
// clc / adc: what a team has before the other's extra penalties. 4 on 4 keeps it in d1, its boxed players no longer used.
const ot3Base = (env: Ot3Env, four: boolean) => (four ? bytesOf('18 65', env.d1) : bytesOf('18 69 0400'))
const ot3Body = (env: Ot3Env, { earlier, four }: Ot3Kind): Asm65 => [
  'DA',
  ...ot3Count(env, 0x34, 'v'),
  bytesOf('D4', env.d0, 'D4', env.d1),
  ...ot3Count(env, 0, 'h'),
  // 4 on 4: 4, or with no penalties (home's in d0, the visitors' pushed) 5.
  ...(four ? [bytesOf('A0 0400 A5', env.d0, '03 03'), { branch: BNE, to: 'some' }, 'C8', { label: 'some' }, bytesOf('84', env.d1)] : []),
  // Visitors: 4 + max(0, home's - theirs), at most 6 (earlier: at most max(3, 6 - their boxed)).
  bytesOf('A5', env.d0, '38 E3 03'),
  { branch: BPL, to: 'p1' },
  'A9 0000',
  { label: 'p1' },
  bytesOf(ot3Base(env, four), '8D', word(env.tmap + 2),'A9 0600', earlier ? '38 E3 01' : 'EA EA EA', 'C9 0300'),
  { branch: BCS, to: 'f1' },
  'A9 0300',
  { label: 'f1' },
  bytesOf('CD', word(env.tmap + 2)),
  { branch: BCS, to: 'k1' },
  bytesOf('8D', word(env.tmap + 2)),
  { label: 'k1' },
  // Home: 4 + max(0, visitors' - home's), at most 6 (earlier: at most max(3, 6 - home's boxed)).
  bytesOf('A3 03 38 E5', env.d0),
  { branch: BPL, to: 'p2' },
  'A9 0000',
  { label: 'p2' },
  bytesOf(ot3Base(env, four), '8D', word(env.tmap),'A9 0600', earlier ? bytesOf('38 E5', env.d1) : 'EA EA EA', 'C9 0300'),
  { branch: BCS, to: 'f2' },
  'A9 0300',
  { label: 'f2' },
  bytesOf('CD', word(env.tmap)),
  { branch: BCS, to: 'k2' },
  bytesOf('8D', word(env.tmap)),
  { label: 'k2' },
  // Neither team more than two skaters ahead of the other, as the NHL allows (Match Viewer: with three of a team in
  // the box the other had five against its two): each at most the other's + 2.
  bytesOf('AD', word(env.tmap), '18 69 0200 CD', word(env.tmap + 2)),
  { branch: BCS, to: 'g1' },
  bytesOf('8D', word(env.tmap + 2)),
  { label: 'g1' },
  bytesOf('AD', word(env.tmap + 2), '18 69 0200 CD', word(env.tmap)),
  { branch: BCS, to: 'g2' },
  bytesOf('8D', word(env.tmap)),
  { label: 'g2' },
  bytesOf('68 68 A9 0200 85', env.a2, 'FA'),
]
const ot3Prio = (env: Ot3Env, season: boolean) =>
  asm65([
    bytesOf('A9', word(env.prio.address), '85', env.a0),
    ...ot3Active(env, season, 'r'),
    bytesOf('4B 4B 68 29 FF00 85', env.a0 + 2),
    { per: 'list' },
    bytesOf('68 85', env.a0),
    { label: 'r' },
    '6B',
    { label: 'list' },
    '00 04 03 02 01 05 06 FF',
  ])
const ot3RecountOriginal = (env: Ot3Env) => bytesOf('64', env.a2, '22', env.inProgressAp, 'A9 0200 85', env.a2, '22', env.inProgressAp)
const ot3Recount = (env: Ot3Env, season: boolean, kind: Ot3Kind) =>
  asm65([...ot3Active(env, season, 'orig'), { brl: 'ot' }, { label: 'orig' }, ot3RecountOriginal(env), '6B', { label: 'ot' }, ...ot3Body(env, kind), '6B'])
const ot3Start = (env: Ot3Env, season: boolean, kind: Ot3Kind) =>
  asm65([
    bytesOf('9C', word(env.reloadtime), 'AD', word(env.shootout)),
    { branch: BEQ, to: 'ot' },
    bytesOf('A9 0600 8D', word(env.tmap), '8D', word(env.tmap + 2), '6B'),
    { label: 'ot' },
    ...ot3Active(env, season, 'r'),
    { brl: 'body' },
    { label: 'r' },
    '6B',
    { label: 'body' },
    ...ot3Body(env, kind),
    '6B',
  ])
const ot3FaceoffOriginal = (env: Ot3Env) => bytesOf('A5', env.d4, '49 FFFF 1A 18 69 0600 0A 0A 0A 85', env.d4)
const ot3Faceoff = (env: Ot3Env, season: boolean) =>
  asm65([...ot3Active(env, season, 'n'), bytesOf('64', env.d4, '6B'), { label: 'n' }, ot3FaceoffOriginal(env), '6B'])
const ot3ClockOriginal = (env: Ot3Env) => bytesOf('B9', word(env.tmap), 'C9 0600')
const ot3Clock = (env: Ot3Env, season: boolean) =>
  asm65([
    ...ot3Active(env, season, 'n'),
    'DA 98',
    { branch: BEQ, to: 't0' },
    'A2 1A00',
    { branch: BRA, to: 't1' },
    { label: 't0' },
    'A2 0000',
    { label: 't1' },
    { label: 'loop' },
    bytesOf('BD', word(env.tmboxlist), 'E8 29 FF00 89 8000'),
    { branch: BNE, to: 'none' },
    'C0 0000',
    { branch: BEQ, to: 'h' },
    '18 69 3400',
    { label: 'h' },
    bytesOf('DA AA BD', word(env.tmpdst), 'FA 89 0040'),
    { branch: BNE, to: 'loop' },
    'FA A9 0100 6B',
    { label: 'none' },
    'FA A9 0000 6B',
    { label: 'n' },
    ot3ClockOriginal(env),
    '6B',
  ])
const jsrPadded = (length: number) => (address: number) => bytesOf('20', word(address), new Array(length - 3).fill(0xea))

// The places of 3 on 3 overtime in this ROM, and which choice its code is (1 the regular season, 2 every overtime; 3 and
// 4 the same for 4 on 4).
function threeOnThreePlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const s = shift(rom)
  if (s === null) return null
  // priolist (two orders of 7), and its loads: lda #bank / sta a0+2, then lda #priolist / sta a0 or the hook.
  const list = only(rom, '00010204030506000301020405 06'.replace(' ', ''))
  if (list < 0) return null
  const prio = { bank: loRomBank(list, 0x80), address: loRomAddress(list) }
  const loads = findCodeAll(rom, `a9${prio.bank.toString(16).padStart(2, '0')}0085(..)`).filter(({ at }) => {
    const next = at + 5
    return (rom[next] === 0xa9 && readU16(rom, next + 1) === prio.address && rom[next + 3] === 0x85) || (rom[next] === 0x20 && rom[next + 3] === 0xea && rom[next + 4] === 0xea)
  })
  if (loads.length !== 3) return null
  const a0 = loads[0].groups[0] - 2
  if (loads.some(({ groups }) => groups[0] !== a0 + 2)) return null
  // InProgress_ap: lda #6 / sta d1 / lda #$32 / sta d0 / lda a2 / beq; and InProgress_coin between lda penshot / bne and stx.
  const penshot = 0x1e9b + s
  const ap = findCodeAll(rom, 'a90600 85(..) a93200 85(..) a5(..) f003 a93400'.replace(/ /g, ''))
  if (ap.length !== 1) return null
  const [d1, d0, a2] = ap[0].groups
  const coin = only(rom, `ad${hex16(penshot)}d0..` + '..'.repeat(15) + '86..a20e00')
  const start = only(rom, '64..22......a9020085..22......' + '......' + '22......22......22......22......ad')
  const faceoffs = findCodeAll(rom, `ad${hex16(0x17a6 + s)}85..a6..bd....f0..ad${hex16(0x17a8 + s)}85(..)` + '..'.repeat(15) + 'a9..0085')
  const faceoff = faceoffs.length === 1 ? faceoffs[0].at : -1
  const clock = only(rom, 'a4..' + '..'.repeat(6) + 'f0..a5..38e5')
  const tail = only(rom, 'ee....ad....c90300f0..90..a903008d....af........06' + '.'.repeat(24) + 'f0..a904008d')
  if (coin < 0 || start < 0 || faceoff < 0 || clock < 0 || tail < 0) return null
  const env: Ot3Env = {
    gsp: 0x1630 + s,
    shootout: 0x1d81 + s,
    penshot,
    tmap: 0x17a6 + s,
    tmpdst: 0x1852 + s,
    tmboxlist: 0x18ba + s,
    reloadtime: 0x0cc7 + s,
    playMode: rom.slice(tail + 20, tail + 23),
    prio,
    a0,
    a2,
    d0,
    d1,
    d4: faceoffs[0].groups[0],
    inProgressAp: bytesOf(word(loRomAddress(ap[0].at)), loRomBank(ap[0].at, 0x80)),
  }
  const sites = {
    prio: loads.map(({ at }) => at + 5),
    coin: coin + 5,
    start: start + 15,
    faceoff: faceoff + 17,
    clock: clock + 2,
  }
  // The places as the code for `choice` gives them. Each site calls a stub in its own bank (jsl / rts, 5 bytes),
  // and the stub the code, in a bank with room (the original game's $9B, then $80), as the sites' banks have
  // little: so the hacks that need room there still find it. Where the hack is in, each call says where.
  const placesFor = (choice: number, earlier = false): Placed[] | null => {
    const season = choice === 1 || choice === 3
    const kind = { earlier, four: choice > 2 }
    const parts = [
      ...sites.prio.map((at) => ({ at, length: 5, original: bytesOf('A9', word(prio.address), '85', a0), code: ot3Prio(env, season) })),
      { at: sites.coin, length: 15, original: ot3RecountOriginal(env), code: ot3Recount(env, season, kind) },
      { at: sites.start, length: 3, original: bytesOf('9C', word(env.reloadtime)), code: ot3Start(env, season, kind) },
      { at: sites.faceoff, length: 15, original: ot3FaceoffOriginal(env), code: ot3Faceoff(env, season) },
      { at: sites.clock, length: 6, original: ot3ClockOriginal(env), code: ot3Clock(env, season) },
    ]
    const STUB = 5
    const bankOf = (at: number) => at - (at % 0x8000)
    const open = parts.filter((part) => same(rom, part.at, part.original))
    const stubRoom = new Map<number, number>()
    for (const bank of new Set(open.map((part) => bankOf(part.at)))) {
      const at = roomInBank(rom, bank, STUB * open.filter((part) => bankOf(part.at) === bank).length)
      if (at < 0) return null
      stubRoom.set(bank, at)
    }
    const farTotal = open.reduce((sum, part) => sum + part.code.length, 0)
    let far = -1
    for (const bank of [0x9b, 0x80]) {
      const start = (bank & 0x7f) << 15
      if (farTotal > 0 && start < rom.length) far = roomInBank(rom, start, farTotal)
      if (far >= 0 || farTotal === 0) break
    }
    if (farTotal > 0 && far < 0) return null
    const placed: Placed[] = []
    for (const part of parts) {
      let stub: number
      let code: number
      if (same(rom, part.at, part.original)) {
        stub = stubRoom.get(bankOf(part.at))!
        stubRoom.set(bankOf(part.at), stub + STUB)
        code = far
        far += part.code.length
      } else {
        if (rom[part.at] !== 0x20) return null
        stub = loRomOffset(loRomBank(part.at, 0x80), readU16(rom, part.at + 1))
        if (rom[stub] !== 0x22 || rom[stub + 4] !== 0x60) return null
        code = loRomOffset(rom[stub + 3], readU16(rom, stub + 1))
      }
      placed.push(
        { at: part.at, original: part.original, hacked: jsrPadded(part.length)(loRomAddress(stub)) },
        { at: stub, original: unused(STUB), hacked: bytesOf('22', word(loRomAddress(code)), loRomBank(code, 0x80), '60') },
        { at: code, original: unused(part.code.length), hacked: part.code, amount: choice, earlier },
      )
    }
    return placed
  }
  if (amount !== undefined && amount >= 1 && amount <= 4) return placesFor(amount)
  // Which code the ROM holds, if any: now, or (3 on 3) as it was.
  for (const [choice, earlier] of [[1, false], [2, false], [3, false], [4, false], [1, true], [2, true]] as const) {
    const places = placesFor(choice, earlier)
    if (places && places.every((place) => holds(rom, place, 'hacked'))) return places
  }
  return placesFor(2)
}

// ------------------------------------------------------------------- icing
// The SNES plays touch icing as the Genesis does (a2touchpuck arms it; the
// next player to touch the puck past the goal line decides), with two
// differences (Match Viewer): PuckIChk marks any crossing past y $108, with no
// crease exception, and updateplayers waves icing off before the crossing when
// a defending player, the goalie too, is within 30 of a low, slow puck. Two
// options, found by the code around them:
// - creaseIcing: PuckIChk's mark, lda #ifcgl / tsb iflags (its rtl kept),
//   becomes jsl / nops to code that drops icing (trb ifok) for a puck within
//   the crease's width, |puckx| 44 or less, as the Genesis does, else marks.
// - hybridIcing: pucknorm's jsl PuckIChk becomes jsl to code that calls it,
//   and when that has just marked the crossing with icing armed, decides as the
//   Genesis version does (hacks.ts): each team's skater nearest the line across
//   the end-zone dots (y 206; past it counts as there), goalies, objects off the
//   ice (position 0 or negative) and the unavailable (pflags $1000) left out; a
//   defender as near or nearer, icing at once (AddPenalty, X and a3 the icer,
//   d0 PenIcing, as a2touchpuck calls it), else waved off (trb ifok). With the
//   crease option too, a puck it drops is never decided.
interface IcingEnv {
  iflags: number
  puckx: number
  ypos: number
  position: number
  pflags: number
  pfteam: number
  a3: number
  d0: number
  addPenalty: Uint8Array
  puckIChk: Uint8Array
}

function icingEnv(rom: Uint8Array): { env: IcingEnv; mark: number; call: number } | null {
  const s = shift(rom)
  if (s === null) return null
  const checks = findCodeAll(rom, 'ad(....)890400f0..890100d0..ad(....)10..a9080185..ad....890200d0..a9f8fe38ed(....)10..6ba9080138ed....10..')
  if (checks.length !== 1) return null
  const [iflags, puckc, pucky] = checks[0].groups
  const check = checks[0].at
  const mark = check + 50
  const penalty = only(rom, `ad${hex16(iflags + 1)}29ff000a85..aaa90c0085..22`)
  if (penalty < 0) return null
  const puckIChk = bytesOf(word(loRomAddress(check)), loRomBank(check, 0x80))
  // pucknorm's call: jsl PuckIChk (or the hack's code) / jsl ChkOffsides / lda gmclock / bne / lda puckc / bpl.
  const calls = findCodeAll(rom, `22(......)22......ad....d0..ad${hex16(puckc)}10..`).filter(({ at }) => {
    if (same(rom, at + 1, puckIChk)) return true
    const code = loRomOffset(rom[at + 3], readU16(rom, at + 1))
    return code >= 0 && code + 8 <= rom.length && same(rom, code + 4, bytesOf('22', puckIChk))
  })
  if (calls.length !== 1) return null
  return {
    env: {
      iflags,
      puckx: pucky - 0x62,
      ypos: pucky - 0x1c,
      position: 0x0f43 + s,
      pflags: 0x1283 + s,
      pfteam: 0x1503 + s,
      a3: rom[penalty + 8],
      d0: rom[penalty + 14],
      addPenalty: rom.slice(penalty + 16, penalty + 19),
      puckIChk,
    },
    mark,
    call: calls[0].at,
  }
}

const creaseMarkOriginal = (env: IcingEnv) => bytesOf('A9 0100 0C', word(env.iflags))
const creaseCode = (env: IcingEnv) =>
  asm65([
    bytesOf('AD', word(env.puckx)),
    { branch: BPL, to: 'p' },
    '49 FFFF 1A',
    { label: 'p' },
    'C9 2D00',
    { branch: BCS, to: 'mark' },
    bytesOf('A9 0400 1C', word(env.iflags), '6B'),
    { label: 'mark' },
    bytesOf('A9 0100 0C', word(env.iflags), '6B'),
  ])
// Locals on the stack: the icing team's nearest at 1,s, the defenders' at 3,s, the dots' y at 5,s.
const hybridCode = (env: IcingEnv) =>
  asm65([
    bytesOf('AD', word(env.iflags), '48 22', env.puckIChk, '68 89 0100'),
    { branch: BEQ, to: 'fresh' },
    '6B',
    { label: 'fresh' },
    bytesOf('AD', word(env.iflags), '29 0500 C9 0500'),
    { branch: BEQ, to: 'go' },
    '6B',
    { label: 'go' },
    bytesOf('DA 5A D4', env.a3, 'D4', env.d0),
    bytesOf('AD', word(env.iflags), '89 0200'),
    { branch: BNE, to: 'top' },
    'A9 32FF',
    { branch: BRA, to: 'dot' },
    { label: 'top' },
    'A9 CE00',
    { label: 'dot' },
    '48 F4 FF7F F4 FF7F',
    // The icing team, 0 home or 1 visitors, in d0.
    bytesOf('AD', word(env.iflags + 1), '29 FF00 0A AA BD', word(env.pfteam)),
    { branch: BEQ, to: 'it' },
    'A9 0100',
    { label: 'it' },
    bytesOf('85', env.d0, 'A2 1600'),
    { label: 'loop' },
    bytesOf('BD', word(env.position)),
    { branch: BMI, to: 'next' },
    { branch: BEQ, to: 'next' },
    bytesOf('BD', word(env.pflags), '89 0010'),
    { branch: BNE, to: 'next' },
    bytesOf('BD', word(env.ypos), '38 E3 05 A8 A3 05'),
    { branch: BMI, to: 'bot' },
    '98 49 FFFF 1A',
    { branch: BRA, to: 'chk' },
    { label: 'bot' },
    '98',
    { label: 'chk' },
    { branch: BPL, to: 'pos' },
    'A9 0000',
    { label: 'pos' },
    bytesOf('A8 BD', word(env.pfteam)),
    { branch: BEQ, to: 'h' },
    'A9 0100',
    { label: 'h' },
    bytesOf('C5', env.d0),
    { branch: BEQ, to: 'att' },
    '98 C3 03',
    { branch: BCS, to: 'next' },
    '83 03',
    { branch: BRA, to: 'next' },
    { label: 'att' },
    '98 C3 01',
    { branch: BCS, to: 'next' },
    '83 01',
    { label: 'next' },
    'CA CA',
    { branch: BPL, to: 'loop' },
    // Defenders as near or nearer: icing; else waved off.
    'A3 03 C3 01',
    { branch: BEQ, to: 'call' },
    { branch: BCC, to: 'call' },
    bytesOf('A9 0400 1C', word(env.iflags)),
    { branch: BRA, to: 'out' },
    { label: 'call' },
    bytesOf('AD', word(env.iflags + 1), '29 FF00 0A AA 85', env.a3, 'A9 0C00 85', env.d0, '22', env.addPenalty),
    { label: 'out' },
    bytesOf('68 68 68 68 85', env.d0, '68 85', env.a3, '7A FA 6B'),
  ])

// A site that jsl's to new code: the site as it is to be, and the code, where the site's jsl says when the hack is
// in, else in room in the original game's bank $9B, then $80, then the site's own bank.
function withFarCode(rom: Uint8Array, site: number, original: Uint8Array, pad: number, code: Uint8Array): Placed[] | null {
  const isIn = !same(rom, site, original)
  let room = -1
  if (isIn) {
    if (rom[site] !== 0x22) return null
    room = loRomOffset(rom[site + 3], readU16(rom, site + 1))
  } else {
    for (const bank of [0x9b, 0x80, loRomBank(site, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, code.length)
      if (room >= 0) break
    }
  }
  if (room < 0) return null
  return [
    { at: site, original, hacked: bytesOf('22', word(loRomAddress(room)), loRomBank(room, 0x80), new Array(pad).fill(0xea)) },
    { at: room, original: unused(code.length), hacked: code },
  ]
}

// -------------------------------------------------------- fighting penalty time
// As on the Genesis (hacks.ts, fightSeconds): how long a fight keeps each
// fighter in the box, in seconds of the game clock. InProgress, sending a
// player to the box, works out the time into d2 (minutes x 60, ora #$2000),
// then picks their team's half (.6: clc / adc d0 / tay, then lda tmpdst,y) and
// stores it, keeping the old time's $1000. That clc / adc d0 / tay becomes jsl
// to code that does it, then for the fighting penalties ($2A, and $2C the
// winner's, the penalty [a0] as InProgress logs it) puts $2000 and the set
// time in d2. Minutes and coincidental majors as before. 0 is off.
// McMarkis's 2 MB and SA-1 builds, and NOSE4Web's 1 MB fights (snesfight.ts), pair the two fighters' majors
// (FightCoincidental, after .7: d2 = 5:00 | $2000, and an other-team player
// whose time, and #$07FF, is 5:00, both made coincidental), so there its two
// 5:00s become the set time too (syncFightPairing). Its mask is why the time
// is at most 2047 seconds.
function fightTimePlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const times = findCodeAll(rom, 'a2....a5(..)29ff0022......090020')
  if (times.length !== 1) return null
  const d2 = times[0].groups[0]
  // .6, just after: plx / lda a2 / beq / lda #$34.
  const sites = findCodeAll(rom, 'faa5..f003a93400').filter(({ at }) => at > times[0].at && at - times[0].at < 0x20)
  if (sites.length !== 1) return null
  const site = sites[0].at + 8
  // The penalty's logging before it: lda [a0] / and #$FF / sep #$20.
  const logs = findCodeAll(rom, 'a7(..)29ff00e220').filter(({ at }) => at < times[0].at && times[0].at - at < 0x60)
  if (logs.length !== 1) return null
  const a0 = logs[0].groups[0]
  const isIn = rom[site] === 0x22
  let d0: number
  let seconds = amount ?? 0
  let room = -1
  if (isIn) {
    room = loRomOffset(rom[site + 3], readU16(rom, site + 1))
    if (room < 0 || rom[room] !== 0x18 || rom[room + 1] !== 0x65) return null
    d0 = rom[room + 2]
    if (amount === undefined) seconds = readU16(rom, room + 20) & 0x0fff
  } else {
    if (rom[site] !== 0x18 || rom[site + 1] !== 0x65 || rom[site + 3] !== 0xa8) return null
    d0 = rom[site + 2]
  }
  const value = seconds >= 1 && seconds < 0x1000 ? seconds : 300
  const code = asm65([
    bytesOf('18 65', d0, 'A8 A7', a0, '29 FF00 C9 2A00'),
    { branch: BEQ, to: 'f' },
    'C9 2C00',
    { branch: BNE, to: 'r' },
    { label: 'f' },
    bytesOf('A9', word(value | 0x2000), '85', d2),
    { label: 'r' },
    '6B',
  ])
  if (!isIn) {
    for (const bank of [0x9b, 0x80, loRomBank(site, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, code.length)
      if (room >= 0) break
    }
  }
  if (room < 0) return null
  return [
    { at: site, original: bytesOf('18 65', d0, 'A8'), hacked: bytesOf('22', word(loRomAddress(room)), loRomBank(room, 0x80)) },
    { at: room, original: unused(code.length), hacked: code, amount: value },
  ]
}

// A fight's minutes, as the ROM's penalty list has them: Penaltylist's entry for penalty $2A, whose first byte is the
// minutes (then $28, the name's length + 2, 0, "Fighting", $04). 5 in the original game and McMarkis's builds; a ROM
// can have fewer (the SNES World Cup league's 2, 2026-11-23, set outside NOSE4Web, which left FightCoincidental
// looking for 5:00 and so pairing nothing: a fighter hurt for the game came out of the box and played; Match Viewer).
// 5 where the entry is not found.
const FIGHT_ENTRY = '..280a00' + [...'Fighting'].map((c) => c.charCodeAt(0).toString(16)).join('') + '04'
function fightMinutes(rom: Uint8Array): number {
  const entry = findCodeAll(rom, FIGHT_ENTRY)
  const minutes = entry.length > 0 ? rom[entry[0].at] : 5
  return minutes >= 1 && minutes <= 30 ? minutes : 5
}

// FightCoincidental, in McMarkis's builds and NOSE4Web's 1 MB fights, pairs two fighters' majors only at 5:00. For
// fights of any other time it is made to go by the penalty (snesfightpairing.ts). Set after the hacks go in, from what
// they make a fight's box time: the fight time if it is on, else the fight's minutes (fightMinutes) at the penalty time
// (Match Viewer: else, with either, the fighters no longer offset each other). Not a hack of its own: it follows those
// two.
function syncFightPairing(rom: Uint8Array): void {
  const fight = amountIn(rom, 'fightTime')
  setSnesPairing(rom, fight > 0 ? fight : fightMinutes(rom) * amountIn(rom, 'penaltyTime'))
}

// ------------------------------------------------------------- fights 4 on 4
// Each team a skater short for as long as its fighter is in the box, whatever the fight's time, where the two majors
// offset each other (FightCoincidental) and both teams play on at full strength. For McMarkis's builds' fights and
// NOSE4Web's:
// - FightCoincidental's bne (or bcs, snesfightpairing.ts) past the pairing becomes bra: the two count against their
//   teams (coinsearch), as any penalty does, and come out when their time is up (updatepentime, releasepl).
// - A player hurt in the fight (fightinj) comes out too, for one last shift, as the user asked (2026-12-03; before
//   that a substitute came out for them): releasepl puts them on the ice, and FightInjuredKeep, in the same frame,
//   makes their tmpdst out for the game, so the next line change or faceoff (setpersonel) takes them off for good.
//   This is the fights' own code, with nothing to change. One let out by a goal (PenGoalStuff) is out at once.
// - PenGoalStuff, after a power-play goal, lets out the first in the box who is not coincidental, in the order they
//   went in: a fighter before the teammate serving the instigator's minor, so with a 5-minute fight the fighter came
//   out, and after the minor the team that started the fight had a power play. Now the one with the least time left
//   (the first of those with the same), as in hacks.ts. Its ldy a0 / lda tmboxlist,y becomes jsl / nop to code that
//   finds them, points a0 at their place and does the two; with no one to let out, a0 is at the list's end.
// - updatepentime runs two penalties at once and has a third wait. With three in the box it looks only whether the
//   second's time is up, for when the first two end together; where the second ends alone, as a minor behind a
//   5-minute fighter does, a skater came out with two still off (Match Viewer). Its jsl releasepl becomes a jsl to
//   code that goes on to it only where the team is owed a skater: tmap less than coinsearch would make it now.
//   PenGoalStuff gives the team one more the same way, and nothing counts again until the next penalty: its ldy a1 /
//   lda tmap,y (then inc a / sta tmap,y) becomes jsl / nop to code that takes 1 off first where none is owed.
// With an instigator penalty too, that team is two skaters short (4 on 3 skaters, as both fighters are in the box).
// releasepl's own: lda d0 / lsr a / sta d3 / ldy a2 / lda tmap,y.
const FIGHT_RELEASE = 'bd....10f9a5a54a85b1a491b9(....)85a91a99'
const FIGHT_GOAL = '..........e68929ff0085ad898000d0..a58df003a934001865ada8b9(....)890040d0..a9000099'
// cmp #6 / bpl / lda tmpdst,y / bne / jsl releasepl / rtl, then dec a / sta of the coincidental.
const FIGHT_OWED = 'c9060010..b9....d00422(......)6b3a99'
const FIGHT_OWED_AT = 10
function fightsFourPlaces(rom: Uint8Array): Placed[] | null {
  const pairing = findSnesPairing(rom)
  const releases = findCodeAll(rom, FIGHT_RELEASE)
  // FightInjuredKeep, which has the hurt fighters' last shift: its tmpdst.
  const keeps = findCodeAll(rom, 'af......f0..da5aa23300bf......29ff00f0..8a0aa8b9(....)')
  if (!pairing || releases.length !== 1 || keeps.length !== 1) return null
  const [tmap, tmpdst] = [releases[0], keeps[0]].map((found) => bytesOf(word(found.groups[0])))
  const goals = findCodeAll(rom, FIGHT_GOAL)
  if (goals.length !== 1) return null
  const goal = goals[0].at
  // tmboxlist: from the place itself, or the end of the code there.
  const goalIn = rom[goal] === 0x22 && rom[goal + 4] === 0xea
  if (!goalIn && !(rom[goal] === 0xa4 && rom[goal + 1] === 0x89 && rom[goal + 2] === 0xb9)) return null
  const goalAt = goalIn ? loRomOffset(rom[goal + 3], readU16(rom, goal + 1)) : -1
  const boxList = goalIn ? rom.slice(goalAt + 8, goalAt + 10) : rom.slice(goal + 3, goal + 5)
  const least = asm65([
    'A9 FF7F 85A9',
    { label: 'scan' },
    bytesOf('A489 B9', boxList, '29 FF00 89 8000'),
    { branch: BNE, to: 'end' },
    '85AD A58D',
    { branch: BEQ, to: 'home' },
    'A9 3400',
    { label: 'home' },
    bytesOf('18 65AD A8 B9', tmpdst, '89 0040'),
    { branch: BNE, to: 'next' },
    // Less time than the least so far?
    '29 FF07 C5A9',
    { branch: 0xb0, to: 'next' },
    '85A9 A589 85A5',
    { label: 'next' },
    'E689',
    { branch: BRA, to: 'scan' },
    { label: 'end' },
    'A5A9 C9 FF7F',
    { branch: BEQ, to: 'none' },
    'A5A5 8589',
    { label: 'none' },
    bytesOf('A489 B9', boxList, '6B'),
  ])
  const owedSites = findCodeAll(rom, FIGHT_OWED)
  if (owedSites.length !== 1) return null
  const owedSite = owedSites[0].at + FIGHT_OWED_AT
  // coinsearch's count for the team in a2 or a1, in d1 (updatepentime's own, done with; PenGoalStuff's, which it saves);
  // then C clear where the team's tmap, in A, is less.
  const count = (team: string) => asm65([
    bytesOf('DA A9 0600 85A9 A5', team),
    { branch: BEQ, to: 'home' },
    'A9 3400',
    { label: 'home' },
    'A8 A2 1900',
    { label: 'loop' },
    bytesOf('B9', tmpdst),
    { branch: BEQ, to: 'next' },
    { branch: BMI, to: 'next' },
    '89 0050',
    { branch: BNE, to: 'next' },
    'A5A9 C9 0400',
    { branch: BEQ, to: 'next' },
    'C6A9',
    { label: 'next' },
    'C8 C8 CA',
    { branch: BPL, to: 'loop' },
    bytesOf('FA A4', team, 'B9', tmap, 'C5A9'),
  ])
  const goalOwed = bytesOf(count('8D'), '9001 3A 6B')
  const owedCount = bytesOf(count('91'), 'B004')
  const owedAt = least.length
  let room = goalAt
  if (goalIn && room < 0) return null
  // releasepl's address: from the place itself, or the jml of the code there.
  const addressAt = goalIn ? room + owedAt + owedCount.length + 1 : owedSite + 1
  const releasepl = rom.slice(addressAt, addressAt + 3)
  const owed = bytesOf(owedCount, '5C', releasepl, '6B')
  const code = bytesOf(least, owed, goalOwed)
  if (!goalIn) {
    for (const bank of [0x9b, 0x80, loRomBank(goal, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, code.length)
      if (room >= 0) break
    }
  }
  if (room < 0) return null
  return [
    { at: pairing.branch, original: Uint8Array.of(pairing.without), hacked: Uint8Array.of(BRA) },
    { at: goal, original: bytesOf('A489 B9', boxList), hacked: bytesOf('22', word(loRomAddress(room)), loRomBank(room, 0x80), 'EA') },
    { at: goal + 46, original: bytesOf('A48D B9', tmap), hacked: bytesOf('22', word(loRomAddress(room + owedAt + owed.length)), loRomBank(room, 0x80), 'EA') },
    { at: owedSite, original: bytesOf('22', releasepl), hacked: bytesOf('22', word(loRomAddress(room + owedAt)), loRomBank(room, 0x80)) },
    { at: room, original: unused(code.length), hacked: code },
  ]
}

// ------------------------------------------------------------- fight momentum
// As on the Genesis (hacks.ts, fightMomentum): the team whose player wins a
// fight gets a lift for 90 seconds of the game clock, +1 Agility and +1 Speed
// (of 0-15; the Genesis's +2 of 0-30, halved as clutch time halves its) for its
// skaters, not the goalie. The SNES has no crowd boost; playeracc, which
// moves every player, reads the two ratings, and the lift goes there:
// - The winner: F_fightfall (X lost to Y) is the only place a fight gets its
//   winner. In NOSE4Web's fights (snesfight.ts) its lda #$FFFF / sta temp3,y
//   ("the winner is done too") becomes jsl / nops to code that keeps the
//   winner's team (objects $0C up the visitors) and 90 for the timer, then
//   does the two; in McMarkis's 2 MB and SA-1 builds, whose fights keep the
//   winner in the direct page ($89), its ldx $89 / lda #$FFFF (before sta
//   temp3,x) does the same with X. snesfight.ts skips the place in its block.
// - The timer: updatepentime's jsl updatePPTeamTime, on its tick, once a second
//   of the clock and never while it is stopped (the box's own second, which
//   real time keeps in step), counts it down, then jml updatePPTeamTime.
// - The lift: playeracc's acceleration factor ($20 - weight / 8 plus 1.5 x leg
//   strength: clc / adc legstr,x / sta d2 / lda legstr,x / lsr / adc d2 / sta
//   d2) has its first 6 bytes become jsl / bra over the rest, to code that does
//   it with the leg strength one more; its top speed's jsl getpde / lda
//   legspd,x becomes jsl / nops to code that does them, the speed one more, at
//   most 15 (past 15 the MaxSpeed table, 16 entries, would be overrun). One
//   more while the timer runs, the clock runs (gmclock 0), for a skater
//   (position not 0) of the stored team.
// - Cleared each game: StartGame_go's jsl InitScores (in a shootout too, so no
//   lift there).
// RAM: the team (0 home, 1 visitors) and the timer, words at $7E:FDF8, after
// giveaways' counts and before the season shootout's copy of fightinj ($FE00),
// or in the SA-1 builds at $40:55E8 (BW-RAM, after giveaways'). A second fight
// hands the lift on and starts the 90 seconds again; the timer carries over
// an intermission. Only with fights: NOSE4Web's, or McMarkis's builds' own.
const FM_RAM = [
  { shift: 0, bank: 0x7e, at: 0xfdf8 },
  { shift: 0x6000, bank: 0x40, at: 0x55e8 },
]
const FM_SECONDS = 90
// F_fightfall's place in NOSE4Web's fights: lda #$3C / sta Pencntdwn / lda #$FFFF / sta temp3,y / lda.l Fcrowd.
const SNES_FM_NOSE_FALL = 'a93c008d....a9ffff99....af'
const FM_NOSE_AT = 6

interface FmEnv {
  // The block's first bytes: getpde, updatePPTeamTime and InitScores (3 bytes each), then legspd and temp3 (or the
  // direct page of McMarkis's winner).
  getpde: Uint8Array
  ppTime: Uint8Array
  initScores: Uint8Array
  legspd: number
  winner: number
}
const FM_HEADER = 3 + 3 + 3 + 2 + 2

function fmCode(s: number, ram: (typeof FM_RAM)[number], legstr: number, d2: number, mc: boolean, env: FmEnv, base: number) {
  const L = (offset: number) => bytesOf(word((ram.at + offset) & 0xffff), ram.bank)
  const W = (address: number) => word(address + s)
  const [gmclock, position] = [0x15d6, 0x0f43]
  const header = bytesOf(env.getpde, env.ppTime, env.initScores, word(env.legspd), word(env.winner))
  // A = the rating, X the player: A + 1 while their team has the lift (RTS, in this bank).
  const lift = asm65([
    bytesOf('48 AF', L(2)),
    { branch: BEQ, to: 'n' },
    bytesOf('AD', W(gmclock)),
    { branch: BNE, to: 'n' },
    bytesOf('BD', W(position)),
    { branch: BEQ, to: 'n' },
    bytesOf('E00C00 A90000 2A CF', L(0)),
    { branch: BNE, to: 'n' },
    '68 1A 60',
    { label: 'n' },
    '68 60',
  ])
  const liftAt = word(loRomAddress(base + FM_HEADER))
  const factor = bytesOf('85', d2, 'BD', word(legstr), '20', liftAt, '48 18 65', d2, '85', d2, '68 4A 65', d2, '85', d2, '6B')
  const speed = asm65([bytesOf('22', env.getpde, 'BD', word(env.legspd), '20', liftAt, 'C91000'), { branch: BCC, to: 'r' }, 'A90F00', { label: 'r' }, '6B'])
  const tick = asm65([bytesOf('AF', L(2)), { branch: BEQ, to: 'g' }, bytesOf('3A 8F', L(2)), { label: 'g' }, bytesOf('5C', env.ppTime)])
  const clear = bytesOf('A90000 8F', L(0), '8F', L(2), '5C', env.initScores)
  // The winner's team, then 90 seconds; then the place's own lda #$FFFF (and NOSE4Web's sta temp3,y).
  const fall = bytesOf(
    mc ? bytesOf('A6', env.winner, 'E00C00') : 'C00C00',
    'A90000 2A 8F', L(0), 'A9', word(FM_SECONDS), '8F', L(2), 'A9FFFF',
    mc ? [] : bytesOf('99', word(env.winner)),
    '6B',
  )
  const parts = [header, lift, factor, speed, tick, clear, fall]
  const offsets: number[] = []
  let at = 0
  for (const part of parts) {
    offsets.push(at)
    at += part.length
  }
  const [, , factorAt, speedAt, tickAt, clearAt, fallAt] = offsets
  return { code: bytesOf(...parts), factorAt, speedAt, tickAt, clearAt, fallAt }
}

function fightMomentumPlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  const ram = FM_RAM.find((layout) => layout.shift === s)
  if (s === null || !ram) return null
  // The winner: NOSE4Web's fights, or McMarkis's (cpy #$40 / bcc .find / ldx $89 / lda #$FFFF / sta temp3,x / lda pfteam,x); or the jsl there.
  const nose = [...findCodeAll(rom, SNES_FM_NOSE_FALL), ...findCodeAll(rom, 'a93c008d....22......eaeaaf')]
  const mcFall = [...findCodeAll(rom, 'c8c8c0400090..a6..a9ffff9d....bd'), ...findCodeAll(rom, 'c8c8c0400090..22......ea9d....bd')]
  if (nose.length + mcFall.length !== 1) return null
  const mc = mcFall.length === 1
  const fallSite = mc ? mcFall[0].at + 7 : nose[0].at + FM_NOSE_AT
  const fallLength = mc ? 5 : 6
  // playeracc: lda weight,x / lsr x3 / eor #$FFFF / inc / clc / adc #$20, then clc / adc legstr,x / sta d2 / lda legstr,x /
  // lsr / adc d2 / sta d2; or the hack's jsl / bra.
  const factors = [
    ...findCodeAll(rom, 'bd....4a4a4a49ffff1a18692000' + '187d(....)85(..)bd(....)4a65(..)85(..)'),
    ...findCodeAll(rom, 'bd....4a4a4a49ffff1a18692000' + '22......8008bd(....)4a65(..)85(..)'),
  ]
  // jsl getpde / lda legspd,x / pha / lda.l OptLine / cmp #2; or the hack's jsl / nops.
  const speeds = [...findCodeAll(rom, '22......bd....48af......c90200'), ...findCodeAll(rom, '22......eaeaea48af......c90200')]
  // updatepentime: lda #$20 / tsb sflags3 / jsl chkatop / jsl updatePPTeamTime / stz a2.
  const ticks = findCodeAll(rom, 'a920000c....22......22......64..')
  // StartGame_go: lda #gmoffs / tsb gmode / (4 bytes) / jsl restoreteams / jsl InitScores / lda #replaystart>>16.
  const starts = findCodeAll(rom, 'a9....0c....' + '........' + '22......22......a9..00')
  if (factors.length !== 1 || speeds.length !== 1 || ticks.length !== 1 || starts.length !== 1) return null
  const factorSite = factors[0].at + 14
  const plainFactor = rom[factorSite] === 0x18
  const [legstr, d2] = factors[0].groups
  if (plainFactor && (factors[0].groups[2] !== legstr || factors[0].groups[3] !== d2 || factors[0].groups[4] !== d2)) return null
  if (!plainFactor && factors[0].groups[2] !== d2) return null
  if (legstr !== 0x12e3 + s) return null
  const speedSite = speeds[0].at
  const tickSite = ticks[0].at + 10
  const clearSite = starts[0].at + 14
  const probe = fmCode(s, ram, legstr, d2, mc, { getpde: new Uint8Array(3), ppTime: new Uint8Array(3), initScores: new Uint8Array(3), legspd: 0, winner: 0 }, 0)
  let base: number
  let env: FmEnv
  if (!plainFactor) {
    base = callTarget(rom, factorSite) - probe.factorAt
    if (base < 0 || base + probe.code.length > rom.length) return null
    env = { getpde: rom.slice(base, base + 3), ppTime: rom.slice(base + 3, base + 6), initScores: rom.slice(base + 6, base + 9), legspd: readU16(rom, base + 9), winner: readU16(rom, base + 11) }
  } else {
    if (rom[speedSite + 4] !== 0xbd) return null
    const winner = mc ? rom[fallSite + 1] : readU16(rom, fallSite + 4)
    env = { getpde: rom.slice(speedSite + 1, speedSite + 4), ppTime: rom.slice(tickSite + 1, tickSite + 4), initScores: rom.slice(clearSite + 1, clearSite + 4), legspd: readU16(rom, speedSite + 5), winner }
    base = farRoom(rom, factorSite, hexBytes('18'), probe.code.length)
    if (base < 0) return null
  }
  if (env.legspd !== 0x1303 + s) return null
  const { code, factorAt, speedAt, tickAt, clearAt, fallAt } = fmCode(s, ram, legstr, d2, mc, env, base)
  const jsl = (offset: number, pad: number) => bytesOf('22', long(base + offset), new Array(pad).fill(0xea))
  return [
    { at: fallSite, original: mc ? bytesOf('A6', env.winner, 'A9FFFF') : bytesOf('A9FFFF 99', word(env.winner)), hacked: jsl(fallAt, fallLength - 4) },
    { at: factorSite, original: bytesOf('18 7D', word(legstr), '85', d2), hacked: bytesOf(jsl(factorAt, 0), '80 08') },
    { at: speedSite, original: bytesOf('22', env.getpde, 'BD', word(env.legspd)), hacked: jsl(speedAt, 3) },
    { at: tickSite, original: bytesOf('22', env.ppTime), hacked: jsl(tickAt, 0) },
    { at: clearSite, original: bytesOf('22', env.initScores), hacked: jsl(clearAt, 0) },
    { at: base, original: unused(code.length), hacked: code },
  ]
}

// ----------------------------------------------------------- one fight a game
// As on the Genesis (hacks.ts, fightOnce): a player who has fought cannot
// start another fight that game. The fight check (McMarkis's checkfight, in
// NOSE4Web's 1 MB fights (snesfight.ts) and their 2 MB and SA-1 builds alike;
// X the one player, Y and the direct page's a2 ($91) the other) makes its exit
// tests, the last the puck at a faceoff (lda asscur+puckobj / cmp #$1B, then
// bne on in NOSE4Web's fights, bcs out to its rtl before the OptFights split
// in McMarkis's builds). That lda / cmp becomes jsl / nops to code that, when
// X or Y has fought, returns with A = $1B compared with $1B (Z and C set: out
// in either), else does the two as they were. Where the fight is on (after
// the two willingness tests, both players' pffight: bit #$0400 / bne / jmp
// out, then stz ChkCnt / ldy #$16 in NOSE4Web's fights, lda #0 / sta.l ChkCnt
// in McMarkis's builds, both ways of a fight starting) the next instruction or
// two become jsl / nops to code that marks X and a2, then does them. So no
// fight and no fighting majors; the hit and any penalty for it stay. The
// marks: a bit a roster place (pnum,x, the low byte), the home team's (objects
// below $0C) in the first 4 bytes, the visitors' in the next 4: $7E:FEC0-$FEC7
// (past the blocked shots' $FE40-$FE77, the fights' fightinj $FE80-$FEB5, and
// before the organ's $FF00), or $40:5840-$5847 in the SA-1 builds (BW-RAM, past
// the shootout's copy of fightinj at $40:5800). Cleared at each game's start
// in FightGameStart (from StartGame_go, so in a shootout too): its sta.l
// fightinjany (A is 0 there) becomes a jsl to code that does it and clears
// the marks. Only with fights: NOSE4Web's, or McMarkis's builds' own.
const FO_RAM = [
  { shift: 0, bank: 0x7e, at: 0xfec0 },
  { shift: 0x6000, bank: 0x40, at: 0x5840 },
]
// The puck at a faceoff: lda asscur+puckobj / cmp #$1B, then NOSE4Web's bne / rtl or McMarkis's bcs / lda.l OptFights.
const FO_TESTS = ['ad....c91b00d0016b', 'ad....c91b00b0..af......f0..c90200']
// lda pflags,x / bit #pffight / bne / jmp out: what follows is the fight.
const FO_FIGHT = 'bd....890004d0034c....'
// FightGameStart: the loops clearing fightinj (with McMarkis's whistle counts before it), then sta.l fightinjany.
const FO_CLEARS = ['9f......caca10..8f......af......6b', '9f......9f......caca10..8f......6b']
const FO_CLEAR_AT = [8, 12]
// The direct page's a2, the other player, where the fight is on.
const FO_A2 = 0x91

interface FoEnv {
  clear: Uint8Array
  faceoff: number
  fight: Uint8Array
}

function foCode(s: number, ram: (typeof FO_RAM)[number], env: FoEnv, base: number) {
  const L = (offset: number) => bytesOf(word((ram.at + offset) & 0xffff), ram.bank)
  const clear = bytesOf(env.clear, '8F', L(0), '8F', L(2), '8F', L(4), '8F', L(6), '6B')
  // X = the player: A = their bit's mask, X = its byte (Y kept).
  const locate = asm65([
    bytesOf('BD', word(0x12a3 + s), '29 1F00 E0 0C00'),
    { branch: BCC, to: 'h' },
    '09 2000',
    { label: 'h' },
    '48 4A 4A 4A AA 68 29 0700 5A A8 A9 0100',
    { label: 'l' },
    '88',
    { branch: BMI, to: 'm' },
    '0A',
    { branch: BRA, to: 'l' },
    { label: 'm' },
    '7A 60',
  ])
  const sizes = (loc: number[]) => {
    const test = asm65([
      bytesOf('DA 20', loc, '3F', L(0)),
      { branch: BNE, to: 'f' },
      bytesOf('BB 20', loc, '3F', L(0)),
      { branch: BNE, to: 'f' },
      bytesOf('FA AD', word(env.faceoff), 'C9 1B00 6B'),
      { label: 'f' },
      'FA A9 1B00 C9 1B00 6B',
    ])
    const mark = bytesOf('DA 20', loc, 'E2 20 1F', L(0), '9F', L(0), 'C2 20 A6', FO_A2, '20', loc, 'E2 20 1F', L(0), '9F', L(0), 'C2 20 FA', env.fight, '6B')
    return { test, mark }
  }
  const probe = sizes([0, 0])
  const testAt = clear.length
  const markAt = testAt + probe.test.length
  const locateAt = markAt + probe.mark.length
  const { test, mark } = sizes(word(loRomAddress(base + locateAt)))
  return { code: bytesOf(clear, test, mark, locate), testAt, markAt }
}

function fightOncePlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  const ram = FO_RAM.find((layout) => layout.shift === s)
  if (s === null || !ram) return null
  // Each place as the fights have it, or with the jsl / nops there.
  const tests = FO_TESTS.flatMap((pattern) => [...findCodeAll(rom, pattern), ...findCodeAll(rom, '22......eaea' + pattern.slice(12))])
  const clears = FO_CLEARS.flatMap((pattern, i) => [...findCodeAll(rom, pattern), ...findCodeAll(rom, pattern.slice(0, 2 * FO_CLEAR_AT[i]) + '22' + pattern.slice(2 * FO_CLEAR_AT[i] + 2)) ].map((found) => ({ ...found, at: found.at + FO_CLEAR_AT[i] })))
  if (tests.length !== 1 || clears.length !== 1) return null
  const testSite = tests[0].at
  // The fight, a little after the test, in the same check.
  const fights = findCodeAll(rom, FO_FIGHT).filter(({ at }) => at > testSite && at - testSite < 0x180)
  if (fights.length !== 1) return null
  const fightSite = fights[0].at + 11
  const clearSite = clears[0].at
  // The check's a2 in the direct page: ldy $91 at its start.
  if (!rom.subarray(Math.max(0, testSite - 0x60), testSite).some((byte, i, near) => byte === 0xa4 && near[i + 1] === FO_A2)) return null
  // Not in yet: the places' bytes; in, the code's copy of them (jsl / nops at each place).
  const fightLength = (first: number) => (first === 0x9c ? 6 : first === 0xa9 ? 7 : 0)
  let base: number
  let env: FoEnv
  const probeEnv = (length: number): FoEnv => ({ clear: new Uint8Array(4), faceoff: 0, fight: new Uint8Array(length) })
  if (rom[clearSite] === 0x22) {
    base = callTarget(rom, clearSite)
    if (base < 0 || rom[testSite] !== 0x22 || rom[fightSite] !== 0x22) return null
    const clear = rom.slice(base, base + 4)
    const markAt = callTarget(rom, fightSite) - base
    const testAt = callTarget(rom, testSite) - base
    if (clear[0] !== 0x8f || testAt !== 21 || markAt <= testAt || base + markAt + 40 > rom.length) return null
    // The mark's own copy of the place's bytes: after its 34 bytes of marking.
    const length = fightLength(rom[base + markAt + 34])
    if (!length) return null
    env = { clear, faceoff: readU16(rom, base + testAt + 22), fight: rom.slice(base + markAt + 34, base + markAt + 34 + length) }
  } else {
    if (rom[clearSite] !== 0x8f || rom[testSite] !== 0xad) return null
    const length = fightLength(rom[fightSite])
    if (!length) return null
    env = { clear: rom.slice(clearSite, clearSite + 4), faceoff: readU16(rom, testSite + 1), fight: rom.slice(fightSite, fightSite + length) }
    base = farRoom(rom, clearSite, env.clear, foCode(s, ram, probeEnv(length), 0).code.length)
    if (base < 0) return null
  }
  const { code, testAt, markAt } = foCode(s, ram, env, base)
  const jsl = (offset: number, pad: number) => bytesOf('22', long(base + offset), new Array(pad).fill(0xea))
  return [
    { at: testSite, original: bytesOf('AD', word(env.faceoff), 'C9 1B00'), hacked: jsl(testAt, 2) },
    { at: fightSite, original: env.fight, hacked: jsl(markAt, env.fight.length - 4) },
    { at: clearSite, original: env.clear, hacked: jsl(0, 0) },
    { at: base, original: unused(code.length), hacked: code },
  ]
}

// ------------------------------------------------------ late checks start fights
// As on the Genesis (hacks.ts, lateCheckFights): the second late check (after the whistle) by the same checker on the
// same opponent in one stoppage starts a fight between them. The game's check (X the checker, Y the one hit) does, for a
// check that connects while the clock is stopped and once a check, lda gmclock / beq / lda #$0100 / sta impact,x / sta
// impact,y; the two stores become a jsl and two nops (9 bytes with the lda's 3 kept). The code does them, then counts
// the check unless: the McMarkis builds' menu has fights off, a highlight plays or the game is over (gmode $0050), a
// fight is on, the box scene is up, a shootout or a penalty shot is on or given (the shooter's object set), it is past
// period 3, the period's time is up (its end is the referee's scene, which a fight would take the place of: McMarkis's
// own rule), the puck is on neither pucknorm ($18) nor nothing ($1A; a faceoff is $1B up), either is a goalie, or either
// is fighting, unavailable (injured, or going to or from the bench or box) or penalized (pflags $5400, LATE_MASK). The count: 8 words, each the checker (roster place, + $40 for the visitors)
// and in its high byte the one hit the same way + $80, then the next to replace. $7E:FED0-$FEE1 (past one fight a game's
// $FEC0-$FEC7, before the organ's $FF00) or $40:58A0-$58B1 in the SA-1 builds (past the collision steps' $5850-$5897):
// Match Viewer's runs for the intermission report never wrote either, on any build. Cleared at each faceoff's drop
// (Endfaceoff's stz replaydelay / stz gmclock), which comes after every whistle and every period's start.
// A pair already there starts the fight by the fights' own code past their willingness test: one fight a game's test if
// its jsl is in (read while the game runs, so the two go in either order), what checkfight pushes, a3 and a2, both
// fight flags, then on at the place where the fight is on. With it on, the code drops its return and leaves the check,
// so that no check animation or fall overrides it. The instigator's minor is for the checker's team:
// - McMarkis's builds call SetInstigator from there; the checker's fighting rating is put up while it runs, as it picks
//   the more willing one.
// - NOSE4Web's 1 MB fights have it in the willingness test: the code calls F_SetInst with the checker in a shoulder
//   check, which it wants, after 1 roll in 4 when it is as the patch has it. Those fights end when the penalty's
//   countdown does, and start in play: it is cleared, as McMarkis's do, as after a whistle it can be past 0.
const LATE_RAM = [
  { shift: 0, bank: 0x7e, at: 0xfed0 },
  { shift: 0x6000, bank: 0x40, at: 0x58a0 },
]
const LATE_WORDS = 9
// The check's stores, with what is around them: lda gmclock / beq / lda #$0100, then lda Xpos,y / sec / sbc Xpos,x.
const LATE_CHECKS = ['9d....99....', '22......eaea'].map((stores) => 'ad....f009a90001' + stores + 'b9....38fd')
// Endfaceoff: trb sflags, then stz replaydelay / stz gmclock, or the hack's jsl, then lda #$0010 / tsb sflags3.
const LATE_DROPS = ['9c....9c....', '22......eaea'].map((stores) => '1c....' + stores + 'a910000c')

interface LateEnv {
  replay: Uint8Array
  // Where the fights' faceoff test, F_SetInst (the 1 MB fights) and the fight being on are.
  test: number
  own: number | null
  fight: number
}

// The pflags bits that keep a player out: fighting ($0400), unavailable ($1000: injured, as setInjuryType marks them, or
// going to or from the bench or the box) and has caused a penalty ($4000). The first version (LATE_MASK_FIRST, 4
// December 2026) left out $1000, so a player lying injured after the whistle could be checked into a fight, as on the
// Genesis (hacks.ts, LATE_MASK): recognised, and replaced when the hacks are next applied.
const LATE_MASK = 0x5400
const LATE_MASK_FIRST = 0x4400
function lateCode(s: number, ram: (typeof LATE_RAM)[number], env: LateEnv, base: number, mask = LATE_MASK) {
  const v = (address: number) => word(address + s)
  const far = (address: number) => bytesOf(word(address), ram.bank)
  const table = far(ram.at)
  const turn = far(ram.at + 16)
  const mc = env.own === null
  const drop = bytesOf('9C', env.replay, '9C', v(0x15d6), 'A90000', Array.from({ length: LATE_WORDS }, (_, i) => bytesOf('8F', far(ram.at + 2 * i))).reduce((a, b) => bytesOf(a, b)), '6B')
  const check = (startAt: number) =>
    asm65([
      bytesOf('9D', v(0x0f23), '99', v(0x0f23)),
      ...(mc ? [bytesOf('AF', far(0xe708)), { branch: BEQ, to: 'on' }, 'C9 0200', { branch: BNE, to: 'out' }, { label: 'on' }, bytesOf('AF', far(0xe700))] : [bytesOf('AD', v(0x147d))]),
      { branch: BNE, to: 'out' },
      bytesOf('AD', v(0x15d4), '29 5000'),
      { branch: BNE, to: 'out' },
      bytesOf('AD', v(0x15da), '0D', v(0x1d81), '0D', v(0x163a), '0D', v(0x1e9b)),
      { branch: BNE, to: 'out' },
      bytesOf('AD', v(0x1e8d)),
      { branch: BPL, to: 'out' },
      bytesOf('AD', v(0x1630), 'C9 0300'),
      { branch: BCS, to: 'out' },
      bytesOf('AD', v(0x1632)),
      { branch: BEQ, to: 'out' },
      bytesOf('AD', v(0x0b99), 'C9 1800'),
      { branch: BEQ, to: 'puck' },
      'C9 1A00',
      { branch: BNE, to: 'out' },
      { label: 'puck' },
      bytesOf('BD', v(0x0f43)),
      { branch: BEQ, to: 'out' },
      { branch: BMI, to: 'out' },
      bytesOf('B9', v(0x0f43)),
      { branch: BEQ, to: 'out' },
      { branch: BMI, to: 'out' },
      bytesOf('BD', v(0x1283), '19', v(0x1283), '89', word(mask)),
      { branch: BEQ, to: 'count' },
      { label: 'out' },
      '6B',
      { label: 'count' },
      'DA 5A',
      bytesOf('BD', v(0x12a3), '29 1F00 E0 0C00'),
      { branch: BCC, to: 'checker' },
      '09 4000',
      { label: 'checker' },
      '48',
      bytesOf('B9', v(0x12a3), '29 1F00 C0 0C00'),
      { branch: BCC, to: 'hit' },
      '09 4000',
      { label: 'hit' },
      '09 8000 EB 0301 8301 A2 0000',
      { label: 'find' },
      bytesOf('BF', table, 'C301'),
      { branch: BEQ, to: 'again' },
      'E8E8 E0 1000',
      { branch: BCC, to: 'find' },
      'A2 0000',
      { label: 'free' },
      bytesOf('BF', table),
      { branch: BEQ, to: 'put' },
      'E8E8 E0 1000',
      { branch: BCC, to: 'free' },
      bytesOf('AF', turn, 'AA 1A1A 29 0F00 8F', turn),
      { label: 'put' },
      bytesOf('A301 9F', table, '68 7A FA 6B'),
      { label: 'again' },
      bytesOf('A9 0000 9F', table, '68 7A FA'),
      // One fight a game's test, if its jsl is there: Z set when one of them has fought.
      bytesOf('AF', long(env.test), '29 FF00 C9 2200'),
      { branch: BNE, to: 'go' },
      '4B',
      { per: 'back' },
      bytesOf('E220 AF', long(env.test + 3), '48 C220 AF', long(env.test + 1), '3A 48 6B'),
      { label: 'back' },
      'EA',
      { branch: BNE, to: 'go' },
      '6B',
      { label: 'go' },
      'DA 5A',
      ...(mc ? [bytesOf('BD', v(0x1463), '48 A9 FFFF 9D', v(0x1463), 'D487')] : []),
      bytesOf('22', long(base + startAt)),
      mc ? bytesOf('68 8587 68 7A FA 9D', v(0x1463)) : '7A FA',
      // Out of the check: the jsl's return dropped.
      '3B 18 69 0300 1B 6B',
    ])
  const start = asm65([
    mc ? '8687' : 'DA',
    'A2 0000',
    { label: 'push' },
    'B589 48 E8E8 E0 3C00',
    { branch: BNE, to: 'push' },
    mc ? 'A687' : 'A33D AA',
    '8695 8491',
    ...['BD', 'B9'].map((load) => bytesOf(load, v(0x1283), '09 0004', load === 'BD' ? '9D' : '99', v(0x1283))),
    ...(env.own === null
      ? []
      : [
          '9C 2016 AF C4347E',
          { branch: BEQ, to: 'none' },
          'BD A311 48',
          bytesOf('AF', long(env.own), '29 FF00 C9 BD00'),
          { branch: BNE, to: 'call' },
          'A9 0400 85A5 DA 5A 22 9BB39B 7A FA A5A5',
          { branch: BNE, to: 'spa' },
          { label: 'call' },
          'A9 7AF2 9D A311 4B',
          { per: 'back' },
          // Back by the rtl after the fights' faceoff test, in F_SetInst's bank, as it ends in rts.
          bytesOf('F4', word(loRomAddress(env.test + 8) - 1), '5C', long(env.own)),
          { label: 'back' },
          'EA A695',
          { label: 'spa' },
          '68 9D A311',
          { label: 'none' },
          'A695 A491',
        ]),
    bytesOf('5C', long(env.fight)),
  ])
  const checkAt = drop.length
  const startAt = checkAt + check(0).length
  return { code: bytesOf(drop, check(startAt), start), checkAt }
}

function lateCheckPlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  const ram = LATE_RAM.find((layout) => layout.shift === s)
  if (s === null || !ram) return null
  const checks = LATE_CHECKS.flatMap((pattern) => findCodeAll(rom, pattern))
  const drops = LATE_DROPS.flatMap((pattern) => findCodeAll(rom, pattern))
  if (checks.length !== 1 || drops.length !== 1) return null
  const checkSite = checks[0].at + 8
  const dropSite = drops[0].at + 3
  if (readU16(rom, checks[0].at + 1) !== 0x15d6 + s) return null
  // The fights, as one fight a game finds them, and what checkfight pulls at its end.
  const tests = FO_TESTS.flatMap((pattern) => [...findCodeAll(rom, pattern), ...findCodeAll(rom, '22......eaea' + pattern.slice(12))])
  if (tests.length !== 1) return null
  const test = tests[0].at
  const fights = findCodeAll(rom, FO_FIGHT).filter(({ at }) => at > test && at - test < 0x180)
  if (fights.length !== 1) return null
  const fight = fights[0].at + 11
  const end = fight - (fight % 0x8000) + (readU16(rom, fight - 2) & 0x7fff)
  const mc = same(rom, end, hexBytes('8687 A23A00 68 9589 CACA 10F9 A695 6B'))
  if (!mc && !same(rom, end, hexBytes('A23A00 68 9589 CACA 10F9 FA 6B'))) return null
  if (rom[test] === 0xad && readU16(rom, test + 1) !== 0x0b99 + s) return null
  const own = mc ? null : instigatorOwnAt(rom)
  if (!mc && (own === null || s !== 0 || !snesCodeInPlace(rom))) return null
  const originalCheck = bytesOf('9D', word(0x0f23 + s), '99', word(0x0f23 + s))
  let base = -1
  let replay: Uint8Array
  if (rom[dropSite] === 0x22) {
    base = callTarget(rom, dropSite)
    if (base < 0 || rom[base] !== 0x9c || rom[checkSite] !== 0x22) return null
    replay = rom.slice(base + 1, base + 3)
  } else {
    if (!same(rom, checkSite, originalCheck) || readU16(rom, dropSite + 4) !== 0x15d6 + s) return null
    replay = rom.slice(dropSite + 1, dropSite + 3)
  }
  const env: LateEnv = { replay, test, own, fight }
  if (base < 0) base = farRoom(rom, dropSite, rom.slice(dropSite, dropSite + 6), lateCode(s, ram, env, 0).code.length)
  if (base < 0) return null
  const first = lateCode(s, ram, env, base, LATE_MASK_FIRST)
  const earlier = rom[dropSite] === 0x22 && same(rom, base, first.code)
  const { code, checkAt } = earlier ? first : lateCode(s, ram, env, base)
  return [
    { at: checkSite, original: originalCheck, hacked: bytesOf('22', long(base + checkAt), 'EAEA') },
    { at: dropSite, original: bytesOf('9C', replay, '9C', word(0x15d6 + s)), hacked: bytesOf('22', long(base), 'EAEA') },
    { at: base, original: unused(code.length), hacked: code, ...(earlier ? { earlier: true } : {}) },
  ]
}

// ------------------------------------------------------- instigator penalties
// Which fights give an instigator's minor, served by a teammate of the one who started it. Its amount is the choice,
// SNES_INSTIGATOR_TEXTS. Fights start in play, or by a McMarkis build's menu after the whistle, or by late checks
// (above) after it.
// - McMarkis's 2 MB and SA-1 builds, SetInstigator: lda.l OptPen / beq .rtl; a fighter in a shoulder check gives their
//   team the minor; else lda #4 / jsl randoma / cmp #0 / bne .rtl, 1 in 4, the more willing fighter's team. In every
//   fight: the bne becomes NOPs. Never: the beq becomes bra. The three after the whistle: only then, the lda.l OptPen
//   becomes a jsl to code giving 0 with the clock running too; always then, the bne NOPs as well; always then and
//   sometimes in play, the jsl randoma goes to code giving 0 with the clock stopped.
// - NOSE4Web's 1 MB fights, F_SetInst, called for each fighter in turn (X, the other in a2 $91), only gives it when X is
//   in a shoulder check (lda SPA,x / cmp / beq .chk / cmp / bne .rts). Never: the lda becomes bra .rts. In every fight:
//   the lda and cmp become jsl / bra .rts, to code that does as SetInstigator with no roll: not with penalties off, nor
//   with an instigator in PenBuf already (the second fighter's turn, when both are willing). checkfight keeps $89-$C4.
//   After the whistle: the same code, with a test of the clock before it, and a roll of 1 in 4 for sometimes; with
//   sometimes in play the jsl has two NOPs after it and does the lda and cmp itself while the clock runs.
// The shoulder checks are $F27A (left) and $F2AC (right). The patch's own test is for $F27A and $F310, the right hip
// check (Match Viewer), and is left as it is: hardly any fight starts in a check, as it locks the player throwing it.
const INSTIGATOR_OWN = ['bda311c910f3', 'f005c97af2d044a5a54886']
const INSTIGATOR_NEVER = '804fa3c910f3'
const INSTIGATOR_OWN_HOOKS = ['22......804b', '22......eaea']
// F_SetInst's test in NOSE4Web's fights, as the patch has it or as a choice leaves it.
function instigatorOwnAt(rom: Uint8Array): number | null {
  const found = [INSTIGATOR_OWN[0], INSTIGATOR_NEVER, ...INSTIGATOR_OWN_HOOKS].flatMap((here) => findCodeAll(rom, here + INSTIGATOR_OWN[1]))
  return found.length === 1 ? found[0].at : null
}
// The choices' code for NOSE4Web's fights, at `base`.
const instigatorOwnCode = (choice: number, base: number): Uint8Array => {
  const every = instigatorCode()
  if (choice === 3) {
    return bytesOf(
      asm65([
        'AD D615',
        { branch: BEQ, to: 'out' },
        'DA 5A A5A5 48 A9 0400 85A5 22 9BB39B A5A5 AA 68 85A5 8A 7A FA C9 0000',
        { branch: BEQ, to: 'go' },
        { label: 'out' },
        '6B',
        { label: 'go' },
      ]),
      every,
    )
  }
  if (choice === 4) return bytesOf('AD D615 D001 6B', every)
  if (choice === 5) {
    const own = (to: number) =>
      asm65(['AD D615', { branch: BEQ, to: 'play' }, bytesOf('22', long(to)), 'A9 0100 C9 0000 6B', { label: 'play' }, 'BD A311 C9 10F3 6B'])
    return bytesOf(own(base + own(0).length), every)
  }
  return every
}
const instigatorCode = () =>
  asm65([
    'DA A5A5 48',
    'AF C4347E',
    { branch: BEQ, to: 'out' },
    'A2 3E00',
    { label: 'buffer' },
    'BD DE15 29 FF00 C9 2E00',
    { branch: BEQ, to: 'out' },
    'CACA',
    { branch: BPL, to: 'buffer' },
    { branch: BRA, to: 'give' },
    { label: 'out' },
    '68 85A5 FA 6B',
    { label: 'give' },
    'A303 AA A491',
    ...['BD', 'B9'].flatMap((load) => [
      `${load} A311 C9 ACF2`,
      { branch: BEQ, to: load === 'BD' ? 'found' : 'other' },
      'C9 7AF2',
      { branch: BEQ, to: load === 'BD' ? 'found' : 'other' },
    ]),
    'B9 6314 29 FF00 85AD BD 6314 29 FF00 C5AD',
    { branch: BCS, to: 'found' },
    { label: 'other' },
    'BB',
    { label: 'found' },
    '8699 A9 0500 85B1 A9 0000 BC 0315 F003 A9 0C00 85B5',
    { label: 'mate' },
    'A6B5 E499',
    { branch: BEQ, to: 'next' },
    'BD 430F',
    { branch: BMI, to: 'next' },
    { branch: BEQ, to: 'next' },
    'BD 8312 89 0050',
    { branch: BNE, to: 'next' },
    'A9 2E00 85A5 22 8AB89E',
    { branch: BRA, to: 'out' },
    { label: 'next' },
    'E6B5 E6B5 C6B1',
    { branch: BPL, to: 'mate' },
    { branch: BRA, to: 'out' },
  ])
function instigatorPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const builds = ['af', '22'].flatMap((first) =>
    ['f0', '80'].flatMap((never) =>
      ['d03f', 'eaea'].flatMap((every) => findCodeAll(rom, first + '......' + never + '65bd....c9....f027c9....f022b9....c9....f019c9....f014a9040022......c90000' + every + 'bd')),
    ),
  )
  const own = snesCodeInPlace(rom) ? instigatorOwnAt(rom) : null
  if (builds.length + (own === null ? 0 : 1) !== 1) return null
  if (builds.length) return instigatorBuildPlaces(rom, builds[0].at, amount)
  const at = own!
  const original = hexBytes(INSTIGATOR_OWN[0])
  const target = rom[at] === 0x22 ? callTarget(rom, at) : -1
  const now = rom[at] === BRA ? 2 : target >= 0 ? ([1, 3, 4, 5].find((each) => same(rom, target, instigatorOwnCode(each, target))) ?? null) : 0
  if (now === null) return null
  const choice = amount || now || 2
  if (choice === 2) return [{ at, original, hacked: hexBytes(INSTIGATOR_NEVER), amount: 2 }]
  // Into the bank as it is without the choice now in, if that is another.
  const room = now === choice ? target : farRoom(rom, at, rom.slice(at, at + 6), instigatorOwnCode(choice, 0).length)
  if (room < 0) return null
  const code = instigatorOwnCode(choice, room)
  return [
    { at, original, hacked: bytesOf('22', long(room), choice === 5 ? 'EAEA' : '804B'), amount: choice },
    { at: room, original: unused(code.length), hacked: code },
  ]
}
// McMarkis's SetInstigator, at its lda.l OptPen.
function instigatorBuildPlaces(rom: Uint8Array, at: number, amount?: number): Placed[] | null {
  const s = shift(rom)
  if (s === null) return null
  const clock = word(0x15d6 + s)
  const never = at + 4
  const random = at + 35
  const roll = at + 42
  // With the clock running or no penalties, 0: out.
  const gate = (option: Uint8Array) => bytesOf('AF', option, 'F003 AD', clock, '6B')
  // With the clock stopped, 0: the minor; running, the roll.
  const late = (to: Uint8Array) => bytesOf('AD', clock, 'D007 A90400 5C', to, 'A90000 6B')
  const option = rom.slice(at + 1, at + 4)
  const roller = rom.slice(random + 1, random + 4)
  const gateAt = rom[at] === 0x22 ? callTarget(rom, at) : -1
  const gated = gateAt >= 0 ? rom.slice(gateAt + 1, gateAt + 4) : option
  if (gateAt >= 0 && !same(rom, gateAt, gate(gated))) return null
  const lateAt = callTarget(rom, random)
  const rolled = lateAt >= 0 && same(rom, lateAt, bytesOf('AD', clock, 'D007 A90400 5C')) ? rom.slice(lateAt + 9, lateAt + 12) : null
  const now = rom[never] === BRA ? 2 : gateAt >= 0 ? (rom[roll] === 0xea ? 4 : 3) : rolled ? 5 : rom[roll] === 0xea ? 1 : 0
  const choice = amount || now || 2
  const places: Placed[] = [
    { at: never, original: hexBytes('F0'), hacked: hexBytes(choice === 2 ? '80' : 'F0'), amount: choice },
    { at: roll, original: hexBytes('D03F'), hacked: hexBytes(choice === 1 || choice === 4 ? 'EAEA' : 'D03F') },
  ]
  if (choice <= 2) return places
  const gates = choice !== 5
  const site = gates ? at : random
  const original = gates ? bytesOf('AF', gated) : bytesOf('22', rolled ?? roller)
  const code = gates ? gate(gated) : late(rolled ?? roller)
  // randoma's own jsl is not the hack's: room as with nothing there.
  const room = now === choice ? (gates ? gateAt : lateAt) : farRoom(rom, site, rom.slice(site, site + 4), code.length)
  if (room < 0) return null
  return [...places, { at: site, original, hacked: bytesOf('22', long(room)) }, { at: room, original: unused(code.length), hacked: code }]
}

// -------------------------------------------------------------- fight injuries
// As on the Genesis (hacks.ts, fightInjuries): a fight's loser is hurt for the game when random(60) is no more than the
// winner's Checking in play (0 to 15), so up to about 1 in 4. Half or a quarter as often: random(120) or random(240),
// the lda #$3C before the jsl. Never: the branches to the injury go. McMarkis's builds: ldy a0 / cmp aggress,y / beq /
// bcc / jmp .noinj; NOSE4Web's 1 MB fights: sec / sbc aggress,y / beq .inj / bpl .noinj. Its amount is the choice,
// SNES_FIGHT_INJURY_TEXTS.
const FIGHT_INJURY_FORMS = [
  { before: 'a9', after: '22......a4..d9....', branch: 'f0059003', never: 'eaeaeaea', end: '4c' },
  { before: 'a9', after: '85a55a22......7aa5a538f98314', branch: 'f0021031', never: 'eaea8031', end: 'a9b400' },
]
const FIGHT_INJURY_RANGES = ['3c00', '7800', 'f000', '3c00']
function fightInjuryPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const found = FIGHT_INJURY_FORMS.flatMap((form) =>
    FIGHT_INJURY_RANGES.flatMap((range, choice) =>
      findCodeAll(rom, form.before + range + form.after + (choice === 3 ? form.never : form.branch) + form.end).map(({ at }) => ({ at: at + 1, form, choice })),
    ),
  )
  if (found.length !== 1) return null
  const [{ at, form, choice: now }] = found
  const choice = amount || now || 1
  return [
    { at, original: hexBytes('3C00'), hacked: hexBytes(FIGHT_INJURY_RANGES[choice]), amount: choice },
    { at: at + 2 + form.after.length / 2, original: hexBytes(form.branch), hacked: hexBytes(choice === 3 ? form.never : form.branch) },
  ]
}

// ------------------------------------------------------------- open net shot
// As on the Genesis (hacks.ts, openNetFix), from Match Viewer's reading:
// shotdiradj, which aims every computer shot (doshot calls it; a person's
// shots follow the pad), clears d0 (stz d0, aim 0: high in the middle, just
// under the bar) before testing whether the goalie's sightline covers the
// net, and when it doesn't (an open net) leaves it 0. With no goalie found it
// gives 8 (the middle). Its ldx a3 / stz d0 becomes jsl to code that does the
// ldx and sets d0 to 8, so an open net gets the middle; covered nets still
// set their own aim after it. Found by the code around it.
function openNetPlaces(rom: Uint8Array): Placed[] | null {
  // lda d4 / clc / adc d5 / sta d4 / ldx a3 / stz d0 / lda d4 / cmp #$FFD3 / bmi / cmp #$002D / bpl; or the hack's jsl there.
  const plain = findCodeAll(rom, 'a5..1865..85..a6(..)64(..)a5..c9d3ff30..c92d0010')
  const hooked = findCodeAll(rom, 'a5..1865..85..22(....)(..)a5..c9d3ff30..c92d0010').filter(({ groups }) => {
    const code = loRomOffset(groups[1], groups[0])
    return code >= 0 && rom[code] === 0xa6 && same(rom, code + 2, hexBytes('A90800 85'))
  })
  if (plain.length + hooked.length !== 1) return null
  const site = (plain[0] ?? hooked[0]).at + 7
  let a3: number
  let d0: number
  if (plain.length) [a3, d0] = plain[0].groups
  else {
    const code = loRomOffset(hooked[0].groups[1], hooked[0].groups[0])
    a3 = rom[code + 1]
    d0 = rom[code + 6]
  }
  return withFarCode(rom, site, bytesOf('A6', a3, '64', d0), 0, bytesOf('A6', a3, 'A9 0800 85', d0, '6B'))
}

// ---------------------------------------------------- the one-timer that never fires
// Found by Match Viewer (SNES_SHOOTING 4.5): a one-timer request starts the
// receiver's swing (SPAonetimerf or SPAonetimerb), whose first frame holds
// while asspassrec waits for the puck, keeping them from taking it (nopuck).
// When the wait ends without a shot (the pass late, someone else touching it,
// or B pressed), asspassrec's .6 clears the request and leaves the assignment
// but not the swing; they then take the puck the ordinary way and carries it
// through the rest of the swing, and no shot comes (2 of 1,043 swings in 25
// computer games). .6's lda #$FFFF / sta passReceiverPlayerNum becomes jsl /
// nops to code that, when they are still winding up (one of the two swings,
// SPAnum below $10), sets them gliding (SPAglide, by SetSPAFromA, as
// puckfaceoff2 does), then does them. Not when onetimer ($1E89) is set: a
// one-timer that struck (.2xx sets it just before doshot) also leaves by .6,
// and keeps its follow-through (Match Viewer: the first version cut it short);
// the give-ups have it clear (puckglue and wallcoll clear it). Found by the
// code around them.
function oneTimerPlaces(rom: Uint8Array): Placed[] | null {
  // .6 after its first 6 bytes (lda #$FFFF / sta passReceiverPlayerNum, or the hack's jsl / nops).
  const sixes = findCodeAll(rom, '9e....9c....bd....29feff9d....4c....').filter(({ at }) => at >= 6 && ((rom[at - 6] === 0xa9 && rom[at - 5] === 0xff && rom[at - 4] === 0xff && rom[at - 3] === 0x8d) || (rom[at - 6] === 0x22 && rom[at - 2] === 0xea && rom[at - 1] === 0xea)))
  const eights = findCodeAll(rom, 'bd(....)c9(....)f0..c9(....)f0..5aa00000e00c00')
  if (sixes.length !== 1 || eights.length !== 1) return null
  const site = sixes[0].at - 6
  let receiver: number
  if (rom[site] === 0x22) {
    const code = loRomOffset(rom[site + 3], readU16(rom, site + 1))
    // The code ends lda #$FFFF / sta passReceiverPlayerNum / rtl, at 33 from its start.
    if (code < 0 || !same(rom, code + 33, hexBytes('A9FFFF8D'))) return null
    receiver = readU16(rom, code + 37)
  } else receiver = readU16(rom, site + 4)
  const [spa, forehand, backhand] = eights[0].groups
  // puckfaceoff2's skater: lda #SPAgready / bra / lda #SPAglide / jsl SetSPAFromA / jsl updateanim.
  const glides = findCodeAll(rom, 'a9....8003a9(....)22(......)22').filter(({ groups }) => groups[0] !== forehand)
  if (glides.length !== 1) return null
  const glide = glides[0].groups[0]
  const setSpa = rom.slice(glides[0].at + 9, glides[0].at + 12)
  // onetimer, which .2xx sets: lda #1 / sta onetimer, once.
  const s = shift(rom)
  if (s === null) return null
  const onetimer = 0x1e89 + s
  if (findCodeAll(rom, 'a901008d' + hex16(onetimer)).length !== 1) return null
  const code = asm65([
    bytesOf('AD', word(onetimer)),
    { branch: BNE, to: 'd' },
    bytesOf('BD', word(spa), 'C9', word(forehand)),
    { branch: BEQ, to: 'w' },
    bytesOf('C9', word(backhand)),
    { branch: BNE, to: 'd' },
    { label: 'w' },
    bytesOf('BD', word(spa + 0x20), 'C9 1000'),
    { branch: BCS, to: 'd' },
    bytesOf('A9', word(glide), '22', setSpa),
    { label: 'd' },
    bytesOf('A9 FFFF 8D', word(receiver), '6B'),
  ])
  return withFarCode(rom, site, bytesOf('A9 FFFF 8D', word(receiver)), 2, code)
}

// ------------------------------------------------- the shot that never fires
// Found by Match Viewer (SNES_SHOOTING 4.5): ShotMode fires a shot only while
// the shot-mode flag (sfssdir, sflags bit 3) is set, and puckglue clears it
// (with sfspdir: lda #$000C / trb sflags, at .4) whenever a player takes the
// puck, even the shooter gathering it again after a steal touch knocked it
// loose in their wind-up; their swing then plays out and no shot comes. That lda /
// trb becomes jsl / nops to code that does them, then sets sfssdir again when
// the new carrier (a2) is still winding up a shot: their animation one of the
// shots (SPA from SPAshotf up to ShotMode's own bound), not yet at the frame
// ShotMode shoots at ($18). ShotMode checks the rest as before. A hold or hook
// (holdcheck) still spoils the shot. Only for a person's shooter (pflags
// pfjoycon, $0008): a computer's shot cannot come back once its assshoot has
// ended, and with nothing to call its ShotMode the flag would linger until the
// puck next changed hands, moving the computer goalie faster (Match Viewer).
// NOSE4Web's first version (13 November 2026) set it for anyone: recognised,
// and replaced when the hacks are next applied. Found by the code around them.
function shotPlaces(rom: Uint8Array): Placed[] | null {
  // ShotMode: lda SPA,x / cmp #SPAshotf / bcc / cmp #bound / bcs / lda SPAnum,x / cmp #$18 / bcs.
  const modes = findCodeAll(rom, 'bd(....)c9(....)90..c9(....)b0..bd(....)c91800b0')
  if (modes.length !== 1) return null
  const [spa, first, bound, spanum] = modes[0].groups
  // puckglue's .4: lda #$000C / trb sflags / ldy a2 / lda position,y / bne; or the hack's jsl / nops, then the same.
  const plain = findCodeAll(rom, 'a90c001c(....)a4(..)b9....d0')
  const hooked = findCodeAll(rom, '22(....)(..)eaeaa4(..)b9....d0').filter(({ groups }) => {
    const code = loRomOffset(groups[1], groups[0])
    return code >= 0 && same(rom, code, hexBytes('A90C001C'))
  })
  if (plain.length + hooked.length !== 1) return null
  const site = (plain[0] ?? hooked[0]).at
  const a2 = plain.length ? plain[0].groups[1] : hooked[0].groups[2]
  const sflags = plain.length ? plain[0].groups[0] : readU16(rom, loRomOffset(hooked[0].groups[1], hooked[0].groups[0]) + 4)
  const original = bytesOf('A9 0C00 1C', word(sflags))
  const s = shift(rom)
  if (s === null) return null
  const pflags = 0x1283 + s
  const codeOf = (personOnly: boolean) => asm65([
    bytesOf('A9 0C00 1C', word(sflags), 'A4', a2),
    ...(personOnly ? [bytesOf('B9', word(pflags), '89 0800'), { branch: BEQ, to: 'r' }] : []),
    bytesOf('B9', word(spa), 'C9', word(first)),
    { branch: BCC, to: 'r' },
    bytesOf('C9', word(bound)),
    { branch: BCS, to: 'r' },
    bytesOf('B9', word(spanum), 'C9 1800'),
    { branch: BCS, to: 'r' },
    bytesOf('A9 0800 0C', word(sflags)),
    { label: 'r' },
    '6B',
  ])
  const code = codeOf(true)
  // NOSE4Web's first version, for anyone: recognised where it is in.
  const first0 = codeOf(false)
  const at = hooked.length ? loRomOffset(hooked[0].groups[1], hooked[0].groups[0]) : -1
  if (at >= 0 && same(rom, at, first0)) {
    const places = withFarCode(rom, site, original, 2, first0)
    return places && [places[0], { ...places[1], earlier: true }]
  }
  return withFarCode(rom, site, original, 2, code)
}

// --------------------------------------------- a served player and a full team
// Found by Match Viewer (2026-12-02), the SNES half of the Genesis's short-handed lineup fix (hacks.ts, skatersFix).
// releasepl, letting a served player out, looks for a free object of the team's (.find, position < 0) without end. With
// six on the ice there is none: it goes on into other objects, usually a net's, and the team has seven. In the original
// game: three in the box and the second one's time up before the first's (4 to 5, then the last two together). Its first
// five bytes (stx xsave / ldx #0) become jsr / nops to 18 bytes in the same bank that, with tmap at 6, drop the return
// and leave (the player goes to the bench); else they do the two instructions. 3 on 3 overtime always takes this with it:
// since it stopped holding a team to 6 less its boxed players, a team can fill up in overtime too.
// The way back for a ROM with fewer skaters too (Match Viewer's bot games, 2026-12-16; the Genesis's in hacks.ts,
// FEWER_RELEASE_CODE): a penalty takes a skater off only where the position it drops is played, so in 2 on 2 (LW, C) the
// first penalty drops RW and no one leaves; but releasepl put the served player on at once at RW, and the team had three
// until the next whistle. Its ldy d1 / lda [a0],y / and #$00FF / sta position,x becomes jsl / six nops to code that puts
// them on only where the team's first line in RAM (GetTeamLines' homelines / awaylines, in bank 0; a ROM for five skaters
// fills it) has a player at that position; else it drops the jsl's return and goes on at releasepl's restore of the
// registers (.resta's stx xsave), tmap already up by one as in the original, and the player waits on the bench:
//   ldy d1 / lda [a0],y / and #$FF / phx / pha / tax / lda a2 / beq .h / lda.l awaylines,x / bra .t / .h lda.l homelines,x /
//   .t and #$FF / beq .no / pla / plx / sta position,x / rtl / .no pla / plx / tsc / clc / adc #3 / tcs / jml .resta
// A ROM with the first part only (before 2026-12-16) is NOSE4Web's earlier version, given this one when next applied.
function releaseLateCode(d1: number, a0: number, a2: number, position: number, away: number, home: number, resta: number): Uint8Array {
  return bytesOf(
    'A4', d1, 'B7', a0, '29 FF00 DA 48 AA A5', a2, 'F0 06 BF', word(away), '00 80 04 BF', word(home), '00',
    '29 FF00 F0 06 68 FA 9D', word(position), '6B 68 FA 3B 18 69 0300 1B 5C', word(loRomAddress(resta)), loRomBank(resta, 0x80),
  )
}
function releasePlaces(rom: Uint8Array): Placed[] | null {
  // After the five bytes: the loop that saves d0 on, and so on to .find, then (past lda d0 / lsr a / sta d3, which fights
  // 4 on 4 hooks) tmap read and one more stored.
  const found = findCodeAll(rom, 'b5..48e8e8e01000d0f6a6(..)86..a20000b5..48e8e8e01000d0f6a6..a4(..)be....cacae8e8bd....10f9..........a4..b9(....)85..1a99')
  if (found.length !== 1) return null
  const [xsave, a2, tmap] = found[0].groups
  const original = bytesOf('86', xsave, 'A2 0000')
  const code = bytesOf('A4', a2, 'B9', word(tmap), 'C9 0600 B006', original, '60 68 6B')
  const first = withNewCode(rom, found[0].at - 5, jsrPadded(5), original, code)
  if (!first) return null
  // The second part: the site, as the game has it or with the jsl, then stx a3 / jsl Setplass / jsl setplayer / pflags'
  // ora #pf2unav / .resta stx xsave / ldx #$000E; and GetTeamLines (lda #0 / sta a3+2 / lda a2 / beq / lda #awaylines /
  // bra / lda #homelines / sta a3 / rtl).
  const after = '86..22......22......bd....09....9d....86..a20e00'
  const plain = findCodeAll(rom, 'a4(..)b7(..)29ff009d(....)' + after)
  const hooked = findCodeAll(rom, '22(......)eaeaeaeaeaea' + after)
  const lines = findCodeAll(rom, 'a9000085..a5(..)f0..a9(....)80..a9(....)85..6b')
  // A build without them (none known) keeps the first part alone.
  if (plain.length + hooked.length !== 1 || lines.length !== 1 || lines[0].groups[0] !== a2) return first
  const away = readU16(rom, lines[0].at + 10)
  const home = readU16(rom, lines[0].at + 15)
  const site = (plain[0] ?? hooked[0]).at
  const resta = site + 29
  let siteOriginal: Uint8Array
  if (plain.length) {
    siteOriginal = rom.slice(site, site + 10)
  } else {
    const at = loRomOffset(rom[site + 3], readU16(rom, site + 1))
    if (rom[at] !== 0xa4 || rom[at + 2] !== 0xb7 || rom[at + 31] !== 0x9d) return null
    siteOriginal = bytesOf('A4', rom[at + 1], 'B7', rom[at + 3], '29 FF00 9D', rom[at + 32], rom[at + 33])
  }
  const position = readU16(siteOriginal, 8)
  const lateCode = releaseLateCode(siteOriginal[1], siteOriginal[3], a2, position, away, home, resta)
  // The earlier version: the first part in, this one not.
  if (plain.length && same(rom, first[0].at, first[0].hacked)) return [first[0], { ...first[1], earlier: true }]
  const late = withFarCode(rom, site, siteOriginal, 6, lateCode)
  return late && [...first, ...late]
}

// ------------------------------------------- B and L / R while the skater is busy
// Found by Match Viewer (SNES_MECHANICS 7.3, and a trace: 41 of 905 B presses
// on defence did nothing). findpc, B's choice of skater, can choose the pad's
// own skater while they are locked in a check or burst (those animations, and the
// turns, are let in locked); they are nearest the puck because they just burst or
// checked at it. Chosen, they poke, but locked they cannot, so nothing happens.
// lockedChangeFix: findpc's .4, lda playerpad,x / bmi .5 (then cmp d4 / bne .8,
// a skater another pad has), becomes jsl / nop to code that leaves A as d4
// (taken) for a skater with no pad or the pad's own unlocked one, and anything
// else (passed over) for another pad's or the pad's own locked one; so B then
// switches to the next best, as the Genesis does while locked.
// lockedDefenceFix: doinput tests pfalock before L and R, and a locked skater's
// branch (.22) takes B, X and A but not L / R, so a press while they are busy,
// even down on the ice, is lost. .22's lda d1 / bit #$8000 becomes jsl / nop
// to code that, when L or R (and not B or X, which go first as before, nor Y,
// which the bit #$C040 also takes and which does nothing here: a press of Y
// and L or R in the same frame is left as the original game has it; checked
// against the disassembly's doinput 2026-12-22) is pressed and the player is not a goalie, calls PadTakeLeftDefense / RightDefense (the
// unlocked branch's own) and returns A = 0, so .22 then does nothing more.
function lockedChangePlaces(rom: Uint8Array): Placed[] | null {
  // .3 / .4: lda pflags,x / and #pf2unav / ora pfalock,x / bne .8 / lda playerpad,x / bmi .5 / cmp d4 / bne .8; or the hack's jsl / nop.
  const plain = findCodeAll(rom, 'bd....2900101d(....)d0..bd(....)3004c5(..)d0')
  const hooked = findCodeAll(rom, 'bd....2900101d(....)d0..22(....)(..)eac5(..)d0').filter(({ groups }) => {
    const code = loRomOffset(groups[2], groups[1])
    return code >= 0 && rom[code] === 0xbd && rom[code + 3] === 0x30
  })
  if (plain.length + hooked.length !== 1) return null
  const found = plain[0] ?? hooked[0]
  const site = found.at + 11
  const pfalock = found.groups[0]
  const playerpad = plain.length ? plain[0].groups[1] : readU16(rom, loRomOffset(hooked[0].groups[2], hooked[0].groups[1]) + 1)
  const d4 = plain.length ? plain[0].groups[2] : hooked[0].groups[3]
  const code = asm65([
    bytesOf('BD', word(playerpad)),
    { branch: BMI, to: 'take' },
    bytesOf('C5', d4),
    { branch: BNE, to: 'r' },
    bytesOf('BD', word(pfalock)),
    { branch: BEQ, to: 'take' },
    bytesOf('A9 FFFF 6B'),
    { label: 'take' },
    bytesOf('A5', d4),
    { label: 'r' },
    '6B',
  ])
  return withFarCode(rom, site, bytesOf('BD', word(playerpad), '30 04'), 1, code)
}

function lockedDefencePlaces(rom: Uint8Array): Placed[] | null {
  // The unlocked branch: lda position,x / beq .13 / lda d1 / bit #L / bne .11 / bit #R / bne .12; .11 and .12 jml.
  const ts = findCodeAll(rom, 'bd(....)f0..a5(..)892000d0(..)891000d0(..)')
  if (ts.length !== 1) return null
  const { at, groups: [position, d1, left, right] } = ts[0]
  const target = (from: number, offset: number) => from + (offset < 0x80 ? offset : offset - 0x100)
  const l = target(at + 12, left)
  const r = target(at + 17, right)
  if (rom[l] !== 0x5c || rom[r] !== 0x5c) return null
  // .22: cpx puckc / beq .23 / lda d1 / bit #B / bne .19 / bit #X / beq / jmp .17; or the hack's jsl / nop.
  const plain = findCodeAll(rom, 'ec....f0..a5' + d1.toString(16).padStart(2, '0') + '890080d0..894000f0034c')
  const hooked = findCodeAll(rom, 'ec....f0..22(....)(..)ead0..894000f0034c').filter(({ groups }) => {
    const code = loRomOffset(groups[1], groups[0])
    return code >= 0 && same(rom, code, bytesOf('A5', d1, '89 40C0'))
  })
  if (plain.length + hooked.length !== 1) return null
  const site = (plain[0] ?? hooked[0]).at + 5
  const code = asm65([
    bytesOf('A5', d1, '89 40C0'),
    { branch: BNE, to: 'o' },
    bytesOf('89 3000'),
    { branch: BEQ, to: 'o' },
    bytesOf('BD', word(position)),
    { branch: BEQ, to: 'o' },
    bytesOf('A5', d1, '89 2000'),
    { branch: BEQ, to: 'right' },
    bytesOf('22', rom.slice(l + 1, l + 4)),
    { branch: BRA, to: 'done' },
    { label: 'right' },
    bytesOf('22', rom.slice(r + 1, r + 4)),
    { label: 'done' },
    bytesOf('A9 0000 6B'),
    { label: 'o' },
    bytesOf('A5', d1, '89 0080 6B'),
  ])
  return withFarCode(rom, site, bytesOf('A5', d1, '89 0080'), 1, code)
}

// ------------------------------------------ shots on aim, no bobbles, goalies let shots through
// The user's ideas of 2026-12-22, as on the Genesis (hacks.ts shotsOnAim, noBobbles, letThroughPart). Every address
// is taken from the ROM's own code, so they go into every build (the SA-1's RAM is the 1 MB game's + $6000).
//
// Shots on aim. doshot: lda gmode / bit #gmhl / beq .t1 / jmp .6 (the perfect shot) / lda d3 / cmp #$C9 / bcs. The
// SNES makes a shot perfect only in a highlight, or within 200 when randoma8(16 + shotacc) >= 15 (no goalie pulled or
// shootout case, as the Genesis has); else it scatters, twice as much past 250. The beq .t1 -> nop nop: every shot
// takes jmp .6.
function shotsOnAimPlaces(rom: Uint8Array): Placed[] | null {
  const found = findCodeAll(rom, 'ad....891000(....)4c....a5..c9c900b0').filter(({ groups: [branch] }) => branch === 0x03f0 || branch === 0xeaea)
  if (found.length !== 1) return null
  return [{ at: found[0].at + 6, original: bytesOf('F0 03'), hacked: bytesOf('EA EA') }]
}

// No bobbles. puckstick .5: d1 = 0 for a shot (sflags' sf2shot), else stickhand x $2BC; then .1xx: lda d1 / clc /
// adc #$2710, + $BB8 where position,x is 0 or X is the pass's receiver; squared, it is the fastest puck the stick takes
// (puckglue), and a faster one deflects (nopuck 8): the bobble. X is the puck there, not the player (a2), so the
// position test reads the puck's, which is why every stick gets the + $BB8 (Match Viewer). lda d1 / clc / adc #$2710
// becomes jsl / nop nop to code that, for a skater (position,y of a2 not 0) and not a shot, returns $F447 with carry
// clear: $FFFF after the + $BB8, past any puck speed, so every pass or loose puck is caught. Shots and goalies as before.
interface ShotEnv {
  sflags: number
  a2: number
  d1: number
  position: number
  site: number
}
function shotEnv(rom: Uint8Array): ShotEnv | null {
  // lda sflags / bit #sf2shot / bne .1xx / ldy a2 / lda stickhand,y / phx / ldx #$2BC / jsl Mul16x8U / lda r2 /
  // sta d1 / plx; then .1xx (or the hack's jsl / nop nop) / ldy position,x.
  const head = 'ad(....)890010d0..a4(..)b9....daa2bc0222......a5..85(..)fa'
  const plain = findCodeAll(rom, head + 'a5..18691027bc(....)')
  const hooked = findCodeAll(rom, head + '22......eaeabc(....)')
  if (plain.length + hooked.length !== 1) return null
  const { at, groups: [sflags, a2, d1, position] } = plain[0] ?? hooked[0]
  return { sflags, a2, d1, position, site: at + 26 }
}
function noBobblesPlaces(rom: Uint8Array): Placed[] | null {
  const env = shotEnv(rom)
  if (!env) return null
  const { sflags, a2, d1, position } = env
  const code = asm65([
    bytesOf('AD', word(sflags), '89 0010'),
    { branch: BNE, to: 'o' },
    bytesOf('A4', a2, 'B9', word(position)),
    { branch: BEQ, to: 'o' },
    'A9 47F4 18 6B',
    { label: 'o' },
    bytesOf('A5', d1, '18 69 1027 6B'),
  ])
  return withFarCode(rom, env.site, bytesOf('A5', d1, '18 69 1027'), 2, code)
}

// Goalies let some shots through. puckgoalie works out d1 = 15 + the goalie's save rating for where the puck is
// (GGSleft, passacc, spodds, endurance by height and side: 0-15 on the SNES) and never uses it; there is no frame odds
// table as on the Genesis, but a goalie in a dive frame lets a puck at height 5 or more through (.4, kept). .4's
// lda frame,y / sec becomes a jsl to code that, for a shot (sf2shot, cleared by any touch), rolls randomd0A(1500)
// against the chance (whole percent) x a weight: 15 (a set chance), or by his rating (mode 1) 24 - rating, so a goalie
// rated 9 lets in the chance, 15 three-fifths of it, 0 1.6 times. Through: his nopuck 16 (as long as the Genesis) and
// a return from puckgoalie, skipping the save, the shot count and the sound (not .t2's jsl ChkShotStat: the
// giveaways hook that). Else lda frame,y / sec, as before. The chance and the mode are lda / ldy immediates in it.
const LT_MODE_AT = 9
const LT_CHANCE_AT = 36
// Its length: it ends ldy a2 / lda frame,y / sec / rtl.
const LT_LENGTH = 83
interface LetThroughEnv {
  site: number
  frame: number
  sflags: number
  a2: number
  d1: number
  nopuck: number
  random: number[]
}
function letThroughEnv(rom: Uint8Array): LetThroughEnv | null {
  const shot = shotEnv(rom)
  // .3: lda d1 / clc / adc #$0F / sta d1 / lda attribute,y / bit #$0800 / beq .4 / lda d2 / eor #2 / sta d2; .4 then
  // sbc #SPFgdive / cmp #$10 / bcs .t2.
  const head = 'a5(..)18690f0085..b9....890008f0..a5..49020085..'
  const plain = findCodeAll(rom, head + 'b9(....)38e9....c91000b0')
  const hooked = findCodeAll(rom, head + '22(....)(..)e9....c91000b0')
  // puckgoalie .9's jsl randomd0A: lda #2 / clc / adc shotspd,y / xba / and #$FF00 / asl / jsl / adc #$2000.
  const random = findCodeAll(rom, 'a902001879....eb2900ff0a22(....)(..)690020')
  if (!shot || plain.length + hooked.length !== 1 || random.length !== 1) return null
  const at = (plain[0] ?? hooked[0]).at
  const site = at + 23
  const d1 = (plain[0] ?? hooked[0]).groups[0]
  // The hack's code ends lda frame,y / sec / rtl.
  const code = hooked.length ? loRomOffset(hooked[0].groups[2], hooked[0].groups[1]) : -1
  if (hooked.length && (code < 0 || code + LT_LENGTH > rom.length || rom[code + LT_LENGTH - 5] !== 0xb9)) return null
  const frame = plain.length ? plain[0].groups[1] : readU16(rom, code + LT_LENGTH - 4)
  // .t1xx: lda #$0014 / sta nopuck,y (the old carrier's) / tya / lsr / sta lastplayer.
  const nopucks = findCodeAll(rom, 'a9140099(....)984a8d').filter((found) => found.at > site && found.at < site + 0x300)
  if (nopucks.length !== 1) return null
  const [lo, bank] = random[0].groups
  return { site, frame, sflags: shot.sflags, a2: shot.a2, d1, nopuck: nopucks[0].groups[0], random: [...word(lo), bank] }
}
function letThroughCode(env: LetThroughEnv, chance: number, mode: number): Uint8Array {
  return asm65([
    bytesOf('AD', word(env.sflags), '89 0010'),
    { branch: BEQ, to: 'o' },
    bytesOf('A9', word(mode)),
    { branch: BEQ, to: 'flat' },
    bytesOf('A9 2700 38 E5', env.d1),
    // At least 1 (ratings above 23 are not in the game).
    { branch: BEQ, to: 'one' },
    { branch: BPL, to: 'w' },
    { label: 'one' },
    'A9 0100',
    { branch: BRA, to: 'w' },
    { label: 'flat' },
    'A9 0F00',
    { label: 'w' },
    '48 A9 0000',
    bytesOf('A0', word(chance)),
    { branch: BEQ, to: 'm' },
    { label: 'lp' },
    '18 63 01 88',
    { branch: BNE, to: 'lp' },
    { label: 'm' },
    bytesOf('83 01 A9 DC05 22', env.random, 'C3 01'),
    { branch: BCS, to: 'keep' },
    bytesOf('A4', env.a2, 'A9 1000 99', word(env.nopuck)),
    '68 68 E2 20 68 C2 20 6B',
    { label: 'keep' },
    '68',
    { label: 'o' },
    bytesOf('A4', env.a2, 'B9', word(env.frame), '38 6B'),
  ])
}
function letThroughPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const env = letThroughEnv(rom)
  if (!env) return null
  const code = farTarget(rom, env.site)
  // In: its chance and mode as the ROM has them.
  const had = code >= 0 ? { chance: readU16(rom, code + LT_CHANCE_AT), mode: readU16(rom, code + LT_MODE_AT) } : null
  // Turned on without a number (as when every hack is chosen): 5%, unless the ROM has its own already.
  const chance = amount ?? had?.chance ?? 5
  const places = withFarCode(rom, env.site, bytesOf('B9', word(env.frame), '38'), 0, letThroughCode(env, chance, had?.mode ?? 0))
  return places && places.map((place) => (place.at === env.site ? place : { ...place, amount: chance }))
}
// The ratings switch: the mode word in the code, where it is in; nothing where it is not.
function letThroughModePlaces(rom: Uint8Array): Placed[] {
  const env = letThroughEnv(rom)
  const code = env ? farTarget(rom, env.site) : -1
  if (!env || code < 0 || !same(rom, code, letThroughCode(env, readU16(rom, code + LT_CHANCE_AT), readU16(rom, code + LT_MODE_AT)))) return []
  return [{ at: code + LT_MODE_AT, original: bytesOf('00 00'), hacked: bytesOf('01 00') }]
}

// ------------------------------------------------------------------ time on ice
// McMarkis's Player Stats TOI (NHL94SNES-SA1 b8909787, used with their
// permission), brought to the original game's layout. The Genesis counts each
// player's time on ice: once a second of the game clock (updatepentime's tick,
// sflags3 $0020) updateplayers adds a second to their word. The SNES kept the
// test of the tick, the pnum check (d0 = pnum x 2) and the loadTeamStruct call,
// but not the add. That jsl loadTeamStruct becomes jsl to code that makes it,
// then adds the second to ptoi as McMarkis's builds keep it: $7E:E800, a word
// per roster player, +$34 for the visitors (players from $0C), at most 99:59;
// free in the original game (their build is it rebuilt, with these after the
// replay buffer's end at $E676). Cleared at each game's start: StartGame_scout's
// jsl ScoutingReport (every game passes it; the season shootout, which runs
// StartGame_go, does not) becomes jsl to code that clears the 104 bytes and goes
// on to ScoutingReport. McMarkis's 2 MB and SA-1 builds count it themselves.
const PTOI = 0x7ee800
const OWN_STAT_PAGES = "This build's Player Stats has pages of its own after Penalties (its checks for and against), so NOSE4Web's Time On Ice page is not offered; the time on ice is still counted for save-state readers."
const NO_POSTS = "This build does not count shots off the post (only McMarkis's 2 MB and SA-1 builds do), so there is nothing to fix."
const OWN_ICE_TIME = "This build counts each player's time on ice itself (shown in Player Stats as TOI), so NOSE4Web's is not offered."

function ownIceTime(rom: Uint8Array): boolean {
  // McMarkis's: updateplayers' jsl loadTeamStruct followed by their jsl PlayerIceTime.
  return findCodeAll(rom, 'ad....892000f0..bd....29ff00c98000900309' + '00ff85..c90000' + '30..06..22......22').length > 0
}

function timeOnIcePlaces(rom: Uint8Array): Placed[] | null {
  if (ownIceTime(rom)) return null
  // updateplayers: lda sflags3 / bit #$20 / beq .4 / lda pnum,x / and #$FF / cmp #$80 / bcc / ora #$FF00 / sta d0 / cmp #0 / bmi .4 / asl.b d0 / jsl loadTeamStruct.
  const ticks = findCodeAll(rom, 'ad....892000f0..bd....29ff00c98000900309' + '00ff85(..)c90000' + '30..06..22(......)')
  // StartGame_scout: jsl Create_HotCold_Table / jsl ScoutingReport / lda #$FFFF / sta FrameByNumber / jsl forcefade.
  const scouts = findCodeAll(rom, '22......22......a9ffff8d....22')
  if (ticks.length !== 1 || scouts.length !== 1) return null
  const tickSite = ticks[0].at + 31
  const d0 = ticks[0].groups[0]
  const scoutSite = scouts[0].at + 4
  // The calls as the ROM has them, or as the hack's code makes them (its first jsl, and the clear's closing jml).
  const callIn = (site: number, at: number) => {
    if (rom[site] !== 0x22) return null
    const code = loRomOffset(rom[site + 3], readU16(rom, site + 1))
    return code >= 0 && rom[code + at] === (at === 0 ? 0x22 : 0x5c) ? rom.slice(code + at + 1, code + at + 4) : null
  }
  const ptoi = bytesOf(word(PTOI & 0xffff), PTOI >> 16)
  const clearLength = 14
  const loadTeam = callIn(tickSite, 0) ?? rom.slice(tickSite + 1, tickSite + 4)
  const scouting = callIn(scoutSite, clearLength) ?? rom.slice(scoutSite + 1, scoutSite + 4)
  // Hooked already only where the code there is this hack's.
  const tickCode = asm65([
    bytesOf('22', loadTeam, 'E01800'),
    { branch: BCS, to: 'r' },
    bytesOf('DA A5', d0, '29FF00 E00C00'),
    { branch: BCC, to: 'home' },
    bytesOf('18 693400'),
    { label: 'home' },
    bytesOf('AA BF', ptoi, 'C96F17'),
    { branch: BCS, to: 'top' },
    bytesOf('1A 9F', ptoi),
    { label: 'top' },
    bytesOf('FA'),
    { label: 'r' },
    '6B',
  ])
  const clearCode = asm65([
    bytesOf('A90000 A26600'),
    { label: 'loop' },
    bytesOf('9F', ptoi, 'CA CA'),
    { branch: BPL, to: 'loop' },
    bytesOf('5C', scouting),
  ])
  if (clearCode.length !== clearLength + 4) return null
  const tick = withFarCode(rom, tickSite, bytesOf('22', loadTeam), 0, tickCode)
  if (!tick) return null
  // The clear's room looked for with the count's code in, so the two do not share it.
  const withTick = rom.slice()
  for (const place of tick) withTick.set(place.hacked, place.at)
  const clear = withFarCode(withTick, scoutSite, bytesOf('22', scouting), 0, clearCode)
  return clear && [...tick, ...clear]
}

// ------------------------------------------------------ time on ice in Player Stats
// McMarkis's Player Stats TOI page (NHL94SNES-SA1 b8909787, with their
// permission), for the original game's layout, from the counts timeOnIce
// keeps: a seventh sort column after Penalties, "[Time On Ice", where each
// skater's row is their name, G, A and Pts (the game's own row code, copied) and
// their time as m:ss (PushTime) ending at column 30, as McMarkis's first version
// showed it. Five places: PlayerStatsScreen_right's last column (cmp #5 becomes
// #6); SortPlayerStats' jsl AdvanceStringPtr (column 6: its own title);
// ComparePlayerStats' .t2/.t1 (cmp #5 / bne .t1 / jmp .t1x / .t1: jmp .6
// becomes jsl / bcs .t1x / jmp .8: column 5 as before, 6 by time on ice, else
// no swap); DrawStatsList_rows' jsl .3 (column 6: the TOI row); DrawStatsList's
// header pointer (column 6: "Player G A Pt TOI"). Penalties' title ends in "]".
const TOI_TITLE = '[Time On Ice'
const TOI_HEADER = '  Player         G  A Pt   TOI'

// Room for `length` bytes of new code, as withFarCode finds it: where the hook at `site` already calls when it is
// in, else bank $9B, $80 or the site's.
function farRoom(rom: Uint8Array, site: number, original: Uint8Array, length: number): number {
  if (!same(rom, site, original)) return rom[site] === 0x22 ? loRomOffset(rom[site + 3], readU16(rom, site + 1)) : -1
  for (const bank of [0x9b, 0x80, loRomBank(site, 0x80)]) {
    const start = (bank & 0x7f) << 15
    const room = start < rom.length ? roomInBank(rom, start, length) : -1
    if (room >= 0) return room
  }
  return -1
}

// The Player Stats code the pages hook, found in a ROM as the game has it or with the time on ice page in.
function statPageParts(rom: Uint8Array) {
  if (ownIceTime(rom)) return null
  const ptoi = bytesOf(word(PTOI & 0xffff), PTOI >> 16)
  // DrawStatsList_rows: lda statcolumn / beq .t1 / jsl .3 / bra / jsl .4.
  const rows = findCodeAll(rom, 'ad(....)f00622(......)800422')
  if (rows.length !== 1) return null
  const statcolumn = rows[0].groups[0]
  const rowSite = rows[0].at + 5
  // .3 as the game has it, or where the hack's code jmls to it.
  const callTo = (at: number) => loRomOffset(rom[at + 3], readU16(rom, at + 1))
  let skater = callTo(rowSite)
  // The hack's: lda statcolumn / cmp #6 / beq / jml .3.
  if (skater >= 0 && rom[skater] === 0xad && rom[skater + 8] === 0x5c) skater = callTo(skater + 8)
  // .3: phy / lda d1 / pha / ... name, G, A, Pts (171 bytes), shots and PM, then lda #$FFFF / jsl SetStatColumnPal / pla / sta d1 / ply / rtl.
  if (skater < 0 || !same(rom, skater, hexBytes('5AA5A948A9FFFF22'))) return null
  const head = rom.slice(skater, skater + 171)
  const tail = rom.slice(skater + 247, skater + 259)
  if (head[163] !== 0x22 || head[167] !== 0x22 || tail[0] !== 0xa9 || tail[11] !== 0x6b) return null
  const setPal = head.slice(8, 11), printx = head.slice(15, 17), toStatsPage = head.slice(24, 27), d0 = head[18], statstemp = head.slice(28, 30)
  // PlayerStatsScreen_right: lda statcolumn / cmp #5 (or #6) / bmi / jmp.
  const rights = [5, 6, 7, 8].flatMap((n) => findCodeAll(rom, 'ad' + hexOf(Uint8Array.from(word(statcolumn))) + 'c90' + n + '0030034c'))
  // SortPlayerStats: lda #titles>>16 / sta a1+2 / lda #titles / sta a1 / jsl AdvanceStringPtr / jsl print / ldx.
  const titles = findCodeAll(rom, 'a9(..)0085(..)a9(....)85(..)22(......)22......ae')
  // ComparePlayerStats .t2: cmp #5 / bne .t1 / jmp .t1x / .t1: jmp .6; or the hack's jsl / bcs / jmp / nops.
  const compares = [...findCodeAll(rom, 'c90500d0034c(....)4c(....)'), ...findCodeAll(rom, '22(......)b0(..)4c(....)eaea')]
  // DrawStatsList: lda #header>>16 / sta a1+2 / lda #header / sta a1 / jsl print / pla; or the hack's jsl and nops.
  // DrawStatsList's own: after lda statcolumn / beq .t1 / lda a1+2 / pha / lda a1 / pha.
  const drawList = 'ad' + hexOf(Uint8Array.from(word(statcolumn))) + 'f0..a5..48a5..48'
  const headers = [...findCodeAll(rom, drawList + 'a9(..)0085(..)a9(....)85(..)22......6885'), ...findCodeAll(rom, drawList + '22(......)eaeaeaeaeaea22......6885')]
  // PushTime: a1 = mesareaEnd in bank 0, then the seconds' ones and tens.
  const pushTimes = findCodeAll(rom, 'a90000858fa9....858da5a585..a90a0085..22......c68de220ad....186930878dc230a50085..a90600')
  if (rights.length !== 1 || titles.length !== 1 || compares.length !== 1 || headers.length !== 1 || pushTimes.length !== 1) return null
  const pushTime = long(pushTimes[0].at)
  const rightSite = rights[0].at + 4
  const [titleBank, a1hi, titleList, a1lo, advance] = titles[0].groups
  if (a1hi !== a1lo + 2) return null
  const titleSite = titles[0].at + 10
  // The hack's title code: lda d0 / cmp #6 / bne / ... / rtl / jml AdvanceStringPtr (at 18).
  const titleHooked = (site: number) => {
    const code = callTo(site)
    return code >= 0 && rom[code] === 0xa5 && rom[code + 1] === d0 && same(rom, code + 2, hexBytes('C90600D0')) && rom[code + 18] === 0x5c ? rom.slice(code + 19, code + 22) : null
  }
  const listAt = loRomOffset(titleBank, titleList)
  // The six titles, 14 bytes each (a length word of 14, 12 letters): Penalties' last letter " " or "]".
  if (listAt < 0 || readU16(rom, listAt + 70) !== 14) return null
  const penaltiesEnd = listAt + 83
  const cmpSite = compares[0].at
  const plainCompare = rom[cmpSite] === 0xc9
  const cmpCode = plainCompare ? -1 : callTo(cmpSite)
  // .t1x and .6, from the original or from the hack's code (which keeps them at its end).
  const t1x = plainCompare ? compares[0].groups[0] : readU16(rom, cmpCode - 4)
  const six = plainCompare ? compares[0].groups[1] : readU16(rom, cmpCode - 2)
  const sixAt = loRomOffset(loRomBank(cmpSite, 0x80), six)
  // .6: lda #0 / sta statstemp / bra .8 / .7: lda #1 / sta statstemp / .8.
  if (!same(rom, sixAt, bytesOf('A90000 8D', statstemp, '80'))) return null
  const eight = six + 14
  const cmpAddress = loRomAddress(cmpSite)
  const bcs = t1x - (cmpAddress + 6)
  if (bcs < 0 || bcs > 127) return null
  const headerSite = headers[0].at + 11
  const plainHeader = rom[headerSite] === 0xa9
  const headerCode = plainHeader ? -1 : callTo(headerSite)
  // The hack's: lda statcolumn / cmp #6 / beq / lda #bank / sta / lda #header.
  const [headerBank, , headerAddress] = plainHeader ? headers[0].groups : [rom[headerCode + 9], 0, readU16(rom, headerCode + 14)]
  const a1 = a1lo
  const header = loRomOffset(headerBank, headerAddress)
  if (header < 0 || !same(rom, header + 5, new TextEncoder().encode('  Player'))) return null

  const original = {
    row: bytesOf('22', long(skater)),
    title: bytesOf('22', titleHooked(titleSite) ?? rom.slice(titleSite + 1, titleSite + 4)),
    compare: bytesOf('C9 0500 D003 4C', word(t1x), '4C', word(six)),
    header: bytesOf('A9', headerBank, '00 85', a1 + 2, 'A9', word(headerAddress), '85', a1),
  }
  void advance
  return { headerPrefix: rom.slice(header, header + 5), ptoi, statcolumn, rowSite, skater, head, tail, setPal, printx, toStatsPage, d0, statstemp, pushTime, rightSite, titleSite, cmpSite, t1x, six, eight, bcs, headerSite, headerBank, headerAddress, a1, header, penaltiesEnd, original, callTo }
}

function timeOnIceShownPlaces(rom: Uint8Array): Placed[] | null {
  const pages = giveawayPagesIn(rom)
  if (pages) return pages.toiToggle
  const parts = statPageParts(rom)
  if (!parts) return null
  const { ptoi, statcolumn, rowSite, skater, head, tail, setPal, printx, toStatsPage, d0, statstemp, pushTime, rightSite, titleSite, cmpSite, t1x, six, eight, bcs, headerSite, headerBank, headerAddress, a1, header, penaltiesEnd, original, callTo } = parts
  const text = (s: string) => new TextEncoder().encode(s)
  const builds = {
    // lda statcolumn / cmp #6 / beq toi / jml .3 / toi: the row.
    row: (_at: number) =>
      asm65([
        bytesOf('AD', word(statcolumn), 'C90600'),
        { branch: BEQ, to: 't' },
        bytesOf('5C', long(skater)),
        { label: 't' },
        head,
        bytesOf('A90600 22', setPal, 'A91A00 8D', printx, 'DA 8A 0A AA BF', ptoi, '85', d0, 'FA 22', pushTime, 'A7', a1, 'C90600'),
        { branch: BNE, to: 'p' },
        bytesOf('EE', printx),
        { label: 'p' },
        bytesOf('22', toStatsPage),
        tail,
      ]),
    // lda d0 / cmp #6 / bne o / a1 = the title / rtl / o: jml AdvanceStringPtr; the title.
    title: (at: number) => {
      const code = (titleAt: number) =>
        asm65([
          bytesOf('A5', d0, 'C90600'),
          { branch: BNE, to: 'o' },
          bytesOf('A9', loRomBank(titleAt, 0x80), '00 85', a1 + 2, 'A9', word(loRomAddress(titleAt)), '85', a1, '6B'),
          { label: 'o' },
          bytesOf('5C', original.title.slice(1)),
        ])
      const length = code(0).length
      return bytesOf(code(at + length), word(14), text(TOI_TITLE))
    },
    // .t1x and .6 kept first (for reading back); entry at +4: cmp #5: sec / rtl; cmp #6: by time on ice; else no swap.
    compare: (_at: number) =>
      asm65([
        bytesOf(word(t1x), word(six), 'C90500'),
        { branch: BNE, to: 'n' },
        bytesOf('38 6B'),
        { label: 'n' },
        bytesOf('C90600'),
        { branch: BNE, to: 'z' },
        bytesOf('8A 0A AA BF', ptoi, '85', d0, '98 0A AA BF', ptoi, 'C5', d0),
        { branch: BEQ, to: 'z' },
        { branch: BCC, to: 'z' },
        bytesOf('A90100 8D', statstemp, '18 6B'),
        { label: 'z' },
        bytesOf('9C', statstemp, '18 6B'),
      ]),
    // lda statcolumn / cmp #6 / beq t / a1 = the game's header / rtl / t: a1 = ours / rtl; ours.
    header: (at: number) => {
      const code = (ours: number) =>
        asm65([
          bytesOf('AD', word(statcolumn), 'C90600'),
          { branch: BEQ, to: 't' },
          bytesOf('A9', headerBank, '00 85', a1 + 2, 'A9', word(headerAddress), '85', a1, '6B'),
          { label: 't' },
          bytesOf('A9', loRomBank(ours, 0x80), '00 85', a1 + 2, 'A9', word(loRomAddress(ours)), '85', a1, '6B'),
        ])
      const length = code(0).length
      return bytesOf(code(at + length), rom.slice(header, header + 5), text(TOI_HEADER))
    },
  }
  const hooks = {
    row: { site: rowSite, call: (to: number) => bytesOf('22', long(to)) },
    title: { site: titleSite, call: (to: number) => bytesOf('22', long(to)) },
    compare: { site: cmpSite, call: (to: number) => bytesOf('22', long(to + 4), 'B0', bcs, '4C', word(eight), 'EAEA') },
    header: { site: headerSite, call: (to: number) => bytesOf('22', long(to), 'EAEAEAEAEAEA') },
  }
  // Each piece's room looked for with the ones before it in, so they do not share it.
  const work = rom.slice()
  const places: Placed[] = []
  for (const key of ['row', 'title', 'compare', 'header'] as const) {
    const length = builds[key](0).length
    // The compare's hook calls 4 bytes into its code (after .t1x and .6).
    const site = hooks[key].site
    const isIn = !same(work, site, original[key])
    const room = isIn ? callTo(site) - (key === 'compare' ? 4 : 0) : farRoom(work, site, original[key], length)
    if (room < 0) return null
    const code = builds[key](room)
    places.push({ at: site, original: original[key], hacked: hooks[key].call(room) }, { at: room, original: unused(code.length), hacked: code })
    work.set(code, room)
    work.set(hooks[key].call(room), site)
  }
  places.push(
    { at: rightSite, original: Uint8Array.of(5), hacked: Uint8Array.of(6) },
    { at: penaltiesEnd, original: text(' '), hacked: text(']') },
  )
  return places
}

// ------------------------------------------------------ giveaways and takeaways
// As on the Genesis (hacks.ts, giveaways), by the NHL94 Match Viewer project's
// definitions: a change of puck carrier from one team to the other with no
// whistle between. A takeaway for a skater of the new carrier's team who forced
// it (a stick steal, puckstick's, which on the SNES knocks the puck loose; or a
// check that knocked the carrier down, FallDown's .25); else a giveaway for the
// player who lost it. Goalies get no takeaways. Not a shot (doshot forgets the
// carrier), a faceoff win (sf3fo), a pass between teammates, or a pass or dump-in
// the other team's goalie collects; nothing in a highlight (gmhl) or a shootout
// (shootoutmode). The places, found by the code around them, each a jsl to one
// block of code (entries after the two counting routines):
// - puckglue's ldy a2 / sty puckc (the carrier set) counts;
// - puckstick's tya / lsr / sta lastplayer (the steal: a2 the stealer) and
//   FallDown's two lda #$FFFF / sta puckc, .25's and the injury's (which drops
//   the puck four counts before its stoppage; Match Viewer), say who forced it
//   (a3 the checker);
// - dopass's and assdumpin's txa / lsr / sta lastplayer mark a pass, doshot's
//   forgets the carrier;
// - StartGame_scout's jsl Create_HotCold_Table clears the counts (not the season
//   shootout's StartGame_go).
// - A pass at the net counts as a shot, as Match Viewer counts it: picked up by
//   the other team once it has reached the goalie or the goal line, it is no
//   giveaway (before that, it is). puckgoalie's .t2 jsl ChkShotStat, on every touch of the goalie (holds too)
//   before its carried-puck test at .5, forgets the passer of a pass, then goes
//   to ChkShotStat; and dopass_swing's .2 lda puckvx / sta d0, where dopass and
//   assdumpin go once the puck's speed is set (X the passer), marks the pass
//   one at the net, as on the Genesis: released in the attacking
//   zone (puck y past the blue line, $58, toward the net the passer shoots at,
//   pfgoal,x: the top's goal line y $108, the bottom's -$108), 20 or more in
//   front of the goal line, moving toward it, its line crossing the goal line
//   within 40 of the middle (x 0). With no divide, the test is x * vy +
//   vx * (goal line - y) within 40 * vy, the x mirrored to make vx positive
//   and the speeds halved together to under 256 for an 8-bit multiply. The
//   mark, as on the Genesis, is the cause, $FFFD at the top's net, $FFFC at the
//   bottom's (the puck's y is on that side), with the passer kept: a pass to
//   everything else, the other team's skater picking it up a giveaway. The passer is
//   forgotten once the pass has reached the goal line or the goalie: pucknorm's
//   jsl ChkOffsides (after hybrid icing's place, its jsl PuckIChk), each frame
//   of a loose puck, looks at the puck's y first (y $108 or more at the top,
//   -$108 or less at the bottom); checkgoal's lda #$FFFF / sta collflag, the
//   puck in a net's box, its top too (off the post or the net's front,
//   where the puck, set back to where it was, may not have reached the line);
//   and a2touchpuck's
//   ldy a2 / cpy #$0018, on every touch, by a goalie: puckgoalie (which calls
//   it), and the puck off their stick or their body (puckstick's deflection,
//   puckbody), which do not go through puckgoalie. NOSE4Web's version of 18
//   November 2026 (bfda480) forgot the passer as it released a pass at the
//   net, so one picked off in the slot was no giveaway: recognised, and
//   replaced when asked.
// The counts, a word per roster player (the visitors $34 bytes on, as the time
// on ice), giveaways then takeaways, then each team's totals (home and visitors'
// giveaways, then takeaways), after the last carrier and the cause ($FFFF none,
// $FFFE a pass): at $7E:FD10, between the season shootout's save ($F100-$FD0F
// with a 2 MB build's player stats) and the fights ($FE00), in room Match Viewer
// found never written in a whole game on the original game, Classic and the 2 MB
// build; in the SA-1 builds, which cannot reach bank $7E, in BW-RAM at $40:5500
// (past the season shootout's save). NOSE4Web's first version (14 November 2026)
// kept them at $7E:E68C, which the 2 MB builds use for their fights (fighton,
// ChkCnt, OptFights... from $E700; Match Viewer): not recognised. Its version of
// 14 November 2026 (8650b4a) credited whoever held the carrier's or forcer's spot
// on the ice when the puck was picked up: recognised, and replaced when asked; as is
// its version of 15 November 2026 (7ad4a23), without the pass at the net.
const GT_RAM = [
  { shift: 0, bank: 0x7e, at: 0xfd10 },
  { shift: 0x6000, bank: 0x40, at: 0x5500 },
]
const GT_GIVE = 4
const GT_TAKE = GT_GIVE + 0x68
const GT_TOTALS = GT_TAKE + 0x68
const GT_SIZE = GT_TOTALS + 8
// After them, the last carrier's roster place (pnum), kept from their pickup, and the forcer's, kept as they force it:
// the players counted, whoever is in their spots on the ice by the time the puck is picked up (a line change while it
// was loose). Not cleared: each is set with the spot it goes with.
const GT_LASTP = GT_SIZE
const GT_CAUSEP = GT_SIZE + 2
type GtSite = 'glue' | 'steal' | 'pass' | 'dump' | 'shot' | 'fall' | 'injury' | 'goalie' | 'wide' | 'touch' | 'frame' | 'goal'
// The versions: 8650b4a's (14 November 2026), 7ad4a23's (15 November), bfda480's (18 November: with the goalie's touch
// and the swing, which forgot the passer of a pass at the net as it was released), 1d24880's (later on 18 November: with
// a goalie's touch at a2touchpuck, the frame and the net, which counted a pickup after the whistle) and this one.
const GT_WIDE = 2
const GT_NET = 3
const GT_NOW = 4

interface GtEnv {
  ram: (typeof GT_RAM)[number]
  a2: number
  a3: number
  d0: number
  puckc: number
  lastplayer: number
  sites: Record<GtSite | 'scout', number>
}

function gtEnv(rom: Uint8Array): GtEnv | null {
  const moved = shift(rom)
  const ram = GT_RAM.find((layout) => layout.shift === moved)
  if (moved === null || !ram) return null
  const any5 = '..........'
  // puckglue: ldy a2 / cpy puckc / beq .1 / lda #3 / jsl PuckSfx / jsl EndPenaltyShotPlay / stz breakaway / stz onetimer / .1: ldy a2 / sty puckc / sty d0 / stz a0.
  const glue = findCodeAll(rom, 'a4(..)cc(....)f0..a90300' + '22......22......9c....9c....' + any5 + '84..64')
  // puckstick: lda a0 / ldy a2 / sty a0 / sta a2 / tya / lsr / sta lastplayer / lda #sfspdir|sfssdir / trb sflags.
  const steal = findCodeAll(rom, 'a5..a4..84..85..' + any5 + 'a90c001c')
  // dopass: lda #$10 / sta nopuck,x / txa / lsr / sta lastplayer / lda #7; doshot's then ldy #$108; assdumpin's lda #$1E ... jmp.
  const pass = findCodeAll(rom, 'a910009d....' + any5 + 'a90700')
  const shot = findCodeAll(rom, 'a910009d....' + any5 + 'a00801')
  const dump = findCodeAll(rom, 'a91e009d....' + any5 + '4c')
  // FallDown .25: ldy a2 / lda SPA,y / cmp #SPAstumble / beq / lda #$FFFF / sta puckc / ldy a2 / lda pfteam,y.
  const fall = findCodeAll(rom, 'a4..b9....c9....f006' + '............' + 'a4..b9')
  // FallDown's injury: lda position,y / bmi .25 / beq .25 / lda #$FFFF / sta puckc / stz benchcheer / ldy a2 / lda pfteam,y.
  const injury = findCodeAll(rom, 'b9....30..f0..' + '............' + '9c....a4..b9')
  // StartGame_scout: jsl Create_HotCold_Table / jsl ScoutingReport / lda #$FFFF / sta FrameByNumber / jsl forcefade.
  const scout = findCodeAll(rom, '22......22......a9ffff8d....22')
  // puckgoalie .t2: jsl ChkShotStat / jsl a2touchpuck / lda #6 / jsl PuckSfx / lda puckvy / cmp #$3000.
  const goalie = findCodeAll(rom, '22......22......a9060022......ad(....)c90030')
  // dopass_swing: lda position,x / bne .2 / lda pfgoal,x / beq .t1 / lda puckvy / bmi .1 / bra .2 / .t1: lda puckvy /
  // bmi .2 / .1: eor #$FFFF / inc / sta puckvy / .2: lda puckvx / sta d0 / lda puckvy / sta d1 / jsl vtoa.
  const swing = findCodeAll(rom, 'bd(....)d0..bd(....)f0..ad....30..80..ad....30..49ffff1a8d....' + '..........' + 'ad(....)85(..)22')
  // a2touchpuck: ldy a2 / cpy #$0018 (or the jsl there) / bcc .t2 / jmp .6 / .t2: lda Xpos,y / sta.l ltx / lda Ypos,y /
  // sta.l lty / tya / lsr / sta.l ltplayer.
  const touch = findCodeAll(rom, any5 + '90034c....b9....8f......b9....8f......984a8f')
  // pucknorm .4: jsl PuckIChk (or hybrid icing's code) / jsl ChkOffsides (or the jsl there) / lda gmclock / bne .13 /
  // lda puckc / bpl .11.
  const frame = findCodeAll(rom, '22......22......ad....d0..ad(....)10')
  // checkgoal, the puck in a net's box: lda #$FFFF / sta collflag (or the jsl there) / lda puckoldz / cmp #$000D / bmi
  // .t2 / lda puckoldz / sta puckz / jmp .10.
  const goal = findCodeAll(rom, '............ad(....)c90d0030..ad(....)8d....4c')
  if ([glue, steal, pass, shot, dump, fall, injury, scout, goalie, swing, touch, frame, goal].some((found) => found.length !== 1)) return null
  const [a2, puckc] = glue[0].groups
  if (a2 !== 0x91 || puckc !== 0x0ad9 + moved) return null
  const [position, pfgoal, puckvy, d1] = swing[0].groups
  if (position !== 0x0f43 + moved || pfgoal !== 0x14c3 + moved || puckvy !== 0x0eff + moved || goalie[0].groups[0] !== puckvy || d1 !== 0xa9) return null
  // The swing's lda puckvx / sta d0, or the jsl there.
  const wide = swing[0].at + 29
  if (!same(rom, wide, bytesOf('AD', word(0x0edf + moved), '85A5')) && rom[wide] !== 0x22) return null
  // a2touchpuck's ldy a2 / cpy #$0018, or the jsl there (and a nop).
  const touched = touch[0].at
  if (!same(rom, touched, bytesOf('A4', a2, 'C01800')) && (rom[touched] !== 0x22 || rom[touched + 4] !== 0xea)) return null
  if (frame[0].groups[0] !== puckc) return null
  // checkgoal's lda #$FFFF / sta collflag, or the jsl there (and two nops).
  const netted = goal[0].at
  if (goal[0].groups[0] !== goal[0].groups[1]) return null
  if (!same(rom, netted, hexBytes('A9FFFF8D')) && (rom[netted] !== 0x22 || readU16(rom, netted + 4) !== 0xeaea)) return null
  return {
    ram,
    a2,
    a3: 0x95,
    d0: 0xa5,
    puckc,
    lastplayer: 0x0cf3 + moved,
    sites: {
      glue: glue[0].at + 24,
      steal: steal[0].at + 8,
      pass: pass[0].at + 6,
      dump: dump[0].at + 6,
      shot: shot[0].at + 6,
      fall: fall[0].at + 10,
      injury: injury[0].at + 7,
      scout: scout[0].at,
      goalie: goalie[0].at,
      wide,
      touch: touched,
      frame: frame[0].at + 4,
      goal: netted,
    },
  }
}

type GtEntry = 'glue' | 'steal' | 'pass' | 'shot' | 'fall' | 'goalie' | 'wide' | 'touch' | 'frame' | 'goal' | 'stopGlue' | 'stopFrame' | 'scout'

// The block: COUNT give (x the player's object), COUNT take, then the entries (the goalie's ending jml ChkShotStat,
// `check`; a multiply for the pass at the net; the frame's ending jml ChkOffsides, `offsides`; the net's sta collflag,
// `collflag`); the clear's jml last. `version` an earlier one (GT_NOW this one).
function gtCode(
  env: GtEnv,
  base: number,
  hotCold: Uint8Array,
  version = GT_NOW,
  check = new Uint8Array(3),
  offsides = new Uint8Array(3),
  collflag = new Uint8Array(2),
): { code: Uint8Array; entries: Record<GtEntry, number> } {
  const { ram, a2, a3 } = env
  const earlier = version === 0
  const L = (offset: number) => bytesOf(word(ram.at + offset), ram.bank)
  const W = (address: number) => word(address + ram.shift)
  const [gmode, sflags3, shootoutmode, position, pnum] = [0x15d4, 0x15dc, 0x1d81, 0x0f43, 0x12a3]
  // The player's word (their roster place in A, x 2, the visitors' $34 on; x their object, for their team) and their
  // team's total, one more each. The earlier version read the roster place of x's spot then (lda pnum,x).
  const counter = (array: number, totals: number) =>
    asm65([
      bytesOf(earlier ? bytesOf('BD', W(pnum)) : [], '29FF00 C91A00'),
      { branch: BCS, to: 'r' },
      bytesOf('0A E00C00'),
      { branch: BCC, to: 'h' },
      bytesOf('18 693400'),
      { label: 'h' },
      bytesOf('DA AA BF', L(array), '1A 9F', L(array), 'FA E00C00'),
      { branch: BCS, to: 'v' },
      bytesOf('AF', L(totals), '1A 8F', L(totals), '60'),
      { label: 'v' },
      bytesOf('AF', L(totals + 2), '1A 8F', L(totals + 2)),
      { label: 'r' },
      '60',
    ])
  const give = counter(GT_GIVE, GT_TOTALS)
  const take = counter(GT_TAKE, GT_TOTALS + 4)
  const abs = (at: number) => word(loRomAddress(at))
  // (A - $0C) eor (a2 - $0C), pulled: positive when the object in A and a2 are of the same team.
  const sameTeam = bytesOf('38 E90C00 48 A5', a2, '38 E90C00 43 01 83 01 68')
  const glue = asm65([
    bytesOf('A4', a2, '8C', word(env.puckc), 'DA'),
    bytesOf('AD', W(gmode), '291000'),
    // A highlight: nothing (past an 8-bit branch's reach with the roster places kept).
    ...(earlier ? [{ branch: BNE, to: 'x' }] : [{ branch: BEQ, to: 'play' }, { brl: 'x' }, { label: 'play' }]),
    bytesOf('AD', W(shootoutmode), '29FF00'),
    { branch: BNE, to: 'reset' },
    bytesOf('AD', W(sflags3), '291000'),
    { branch: BNE, to: 'reset' },
    bytesOf('AF', L(0)),
    { branch: BMI, to: 'reset' },
    sameTeam,
    { branch: BPL, to: 'reset' },
    // The cause: $FFFF none, a giveaway; from $8000 a pass (the pass at the net's $FFFD and $FFFC too); else the
    // forcer's spot. Earlier versions had only $FFFE for a pass.
    ...(version >= GT_NET
      ? [bytesOf('AF', L(2), 'C9FFFF'), { branch: BEQ, to: 'give' }, bytesOf('C90080'), { branch: BCS, to: 'pass' }]
      : [bytesOf('AF', L(2), 'C9FEFF'), { branch: BEQ, to: 'pass' }, bytesOf('C90080'), { branch: BCS, to: 'give' }]),
    bytesOf('AA BD', W(position)),
    { branch: BEQ, to: 'give' },
    bytesOf('8A', sameTeam),
    { branch: BMI, to: 'give' },
    bytesOf(earlier ? [] : bytesOf('AF', L(GT_CAUSEP)), '20', abs(base + give.length)),
    { branch: BRA, to: 'reset' },
    { label: 'pass' },
    bytesOf('A6', a2, 'BD', W(position)),
    { branch: BEQ, to: 'reset' },
    { label: 'give' },
    bytesOf('AF', L(0), 'AA', earlier ? [] : bytesOf('AF', L(GT_LASTP)), '20', abs(base)),
    { label: 'reset' },
    bytesOf(earlier ? [] : bytesOf('A6', a2, 'BD', W(pnum), '8F', L(GT_LASTP)), 'A5', a2, '8F', L(0), 'A9FFFF 8F', L(2)),
    { label: 'x' },
    bytesOf('FA A4', a2, '6B'),
  ])
  const lastplayer = (from: string) => bytesOf(from, '4A 8D', word(env.lastplayer), '48')
  // The forcer's roster place too, kept with their spot (X kept).
  const forcer = (object: number) => (earlier ? [] : bytesOf('DA A6', object, 'BD', W(pnum), '8F', L(GT_CAUSEP), 'FA'))
  const steal = bytesOf(lastplayer('98'), 'A5', a2, '8F', L(2), forcer(a2), '68 6B')
  const pass = bytesOf(lastplayer('8A'), 'A9FEFF 8F', L(2), '68 6B')
  const shot = bytesOf(lastplayer('8A'), 'A9FFFF 8F', L(0), '8F', L(2), '68 6B')
  const fall = bytesOf('A9FFFF 8D', word(env.puckc), 'A5', a3, '8F', L(2), forcer(a3), '6B')
  // The goalie's touch: a pass's passer forgotten, then ChkShotStat.
  const goalie = asm65([bytesOf('AF', L(2), 'C9FEFF'), { branch: BNE, to: 'x' }, bytesOf('A9FFFF 8F', L(0)), { label: 'x' }, bytesOf('5C', check)])
  // A = A * Y (both under 256), with d0 and d1 (which the swing sets next) and X.
  const { d0 } = env
  const d1 = d0 + 4
  const mul = asm65([
    bytesOf('85', d0, '64', d1, '98'),
    { label: 'm' },
    bytesOf('46', d0),
    { branch: BCC, to: 's' },
    bytesOf('AA 18 65', d1, '85', d1, '8A'),
    { label: 's' },
    bytesOf('0A A6', d0),
    { branch: BNE, to: 'm' },
    bytesOf('A5', d1, '60'),
  ])
  const before = [give, take, glue, steal, pass, shot, fall, goalie].reduce((sum, part) => sum + part.length, 0)
  const multiply = bytesOf('20', abs(base + before))
  const [puckx, pucky, puckvx, puckvy, pfgoal] = [0x0d71, 0x0dd3, 0x0edf, 0x0eff, 0x14c3]
  // The pass at the net (X the passer): y and vy toward their net (pfgoal,x nonzero the top; the bottom's negated),
  // past the blue line and 20 or more in front of the goal line, moving toward it, pushed: dist = $108 - y, then vy
  // (b), then the x (t) and |vx| (a, in Y) mirrored so vx is not negative. a and b halved together to under 256; then
  // p = a * dist, pushed; past +40 if p > (40 - t) * b, past -40 if p < (-40 - t) * b. Then the swing's own lda puckvx /
  // sta d0. The way out first, in reach of the first tests.
  const wide = asm65([
    'DA',
    { branch: BRA, to: 'start' },
    { label: 'out1' },
    '68',
    { label: 'out' },
    bytesOf('FA AD', W(puckvx), '85', d0, '6B'),
    { label: 'start' },
    bytesOf('BD', W(pfgoal)),
    { branch: BNE, to: 'top' },
    bytesOf('A90000 38 ED', W(puckvy), 'A8 A90000 38 ED', W(pucky)),
    { branch: BRA, to: 'go' },
    { label: 'top' },
    bytesOf('AC', W(puckvy), 'AD', W(pucky)),
    { label: 'go' },
    bytesOf('C95800'),
    { branch: BMI, to: 'out' },
    bytesOf('38 E90801 49FFFF 1A C91400'),
    { branch: BMI, to: 'out' },
    bytesOf('48 98'),
    { branch: BMI, to: 'out1' },
    { branch: BEQ, to: 'out1' },
    bytesOf('48 AD', W(puckx), 'AC', W(puckvx)),
    { branch: BPL, to: 'right' },
    bytesOf('49FFFF 1A 48 A90000 38 ED', W(puckvx), 'A8 68'),
    { label: 'right' },
    bytesOf('48'),
    { label: 'norm' },
    bytesOf('C00001'),
    { branch: BCS, to: 'half' },
    bytesOf('A303 C90001'),
    { branch: BCC, to: 'small' },
    { label: 'half' },
    bytesOf('98 4A A8 A303 4A 8303'),
    { branch: BRA, to: 'norm' },
    { label: 'small' },
    bytesOf('A303'),
    { branch: BEQ, to: 'out3' },
    bytesOf('A305', multiply, '48 A305 A8 A92800 38 E303'),
    { branch: BMI, to: 'out4' },
    bytesOf(multiply, 'C301'),
    { branch: BCC, to: 'out4' },
    bytesOf('A9D8FF 38 E303'),
    { branch: BMI, to: 'hit' },
    { branch: BEQ, to: 'hit' },
    bytesOf(multiply, 'C301'),
    { branch: BEQ, to: 'hit' },
    { branch: BCS, to: 'out4' },
    { label: 'hit' },
    // Marked, the passer kept: $FFFD at the top's net (the puck's y positive), $FFFC at the bottom's. The earlier
    // version forgot them (carrier and cause $FFFF).
    ...(version >= GT_NET
      ? [bytesOf('A9FDFF AC', W(pucky)), { branch: BPL, to: 'mark' }, '3A', { label: 'mark' }, bytesOf('8F', L(2))]
      : [bytesOf('A9FFFF 8F', L(0), '8F', L(2))]),
    { label: 'out4' },
    '68',
    { label: 'out3' },
    '68 68',
    { brl: 'out1' },
  ])
  // A goalie's touch, at a2touchpuck (its ldy a2 / cpy #$0018 last, for its bcc), whatever the touch (puckgoalie's, or
  // the puck off their stick or body, which do not go through puckgoalie): the passer of a pass at the net forgotten.
  const touch = asm65([
    bytesOf('A4', a2, 'C01800'),
    { branch: BCS, to: 'x' },
    bytesOf('B9', W(position)),
    { branch: BNE, to: 'x' },
    bytesOf('AF', L(2), '090100 C9FDFF'),
    { branch: BNE, to: 'x' },
    bytesOf('A9FFFF 8F', L(0), '8F', L(2)),
    { label: 'x' },
    bytesOf('A4', a2, 'C01800 6B'),
  ])
  // Each frame of pucknorm, before ChkOffsides: the passer of a pass at the net forgotten once the puck has reached its
  // goal line (y $108 or more at the top, -$108 or less at the bottom).
  const frame = asm65([
    bytesOf('AF', L(2), 'C9FDFF'),
    { branch: BNE, to: 'bottom' },
    bytesOf('AD', W(pucky), 'C90801'),
    { branch: BMI, to: 'out' },
    { branch: BRA, to: 'clear' },
    { label: 'bottom' },
    bytesOf('C9FCFF'),
    { branch: BNE, to: 'out' },
    bytesOf('AD', W(pucky), 'C9F9FE'),
    { branch: BPL, to: 'out' },
    { label: 'clear' },
    bytesOf('A9FFFF 8F', L(0), '8F', L(2)),
    { label: 'out' },
    bytesOf('5C', offsides),
  ])
  // checkgoal, the puck in a net's box, its top too (its lda #$FFFF / sta collflag first): off the post or the
  // net's front, where the puck, set back to where it was, may not have reached the goal line, the passer of a pass at
  // the net forgotten.
  const goal = asm65([
    bytesOf('A9FFFF 8D', collflag, 'AF', L(2), '090100 C9FDFF'),
    { branch: BNE, to: 'x' },
    bytesOf('A9FFFF 8F', L(0), '8F', L(2)),
    { label: 'x' },
    '6B',
  ])
  const scout = asm65([
    bytesOf('A9FFFF 8F', L(0), '8F', L(2), 'A90000 A2', word(GT_SIZE - GT_GIVE - 2)),
    { label: 'loop' },
    bytesOf('9F', L(GT_GIVE), 'CA CA'),
    { branch: BPL, to: 'loop' },
    bytesOf('5C', hotCold),
  ])
  const parts: [string, Uint8Array][] = [
    ['give', give],
    ['take', take],
    ['glue', glue],
    ['steal', steal],
    ['pass', pass],
    ['shot', shot],
    ['fall', fall],
    ...(version >= GT_WIDE ? ([['goalie', goalie], ['mul', mul], ['wide', wide]] as [string, Uint8Array][]) : []),
    ...(version >= GT_NET ? ([['touch', touch], ['frame', frame], ['goal', goal]] as [string, Uint8Array][]) : []),
  ]
  // No whistle between: from the whistle to the end of the ref's sequence (gmode's gmpen, $0004: set by Stop4Pen at
  // every stoppage, cleared by InProgress_exit as the faceoff comes), the carrier and the cause forgotten, at every
  // pickup (puckglue's call, its ldy a2 / sty puckc first; not counted) and each frame (pucknorm's, then the frame's
  // part). The play goes on after the whistle (pucknorm runs its collision checks with the clock stopped), and a pickup
  // then was counted against the carrier before the whistle.
  if (version >= GT_NOW) {
    const offset = (key: string) => parts.slice(0, parts.findIndex(([name]) => name === key)).reduce((sum, [, bytes]) => sum + bytes.length, 0)
    const stopGlue = asm65([
      bytesOf('AD', W(gmode), '290400'),
      { branch: BNE, to: 'stop' },
      bytesOf('4C', abs(base + offset('glue'))),
      { label: 'stop' },
      bytesOf('A4', a2, '8C', word(env.puckc), 'A9FFFF 8F', L(0), '8F', L(2), '6B'),
    ])
    const stopFrame = asm65([
      bytesOf('AD', W(gmode), '290400'),
      { branch: BEQ, to: 'on' },
      bytesOf('A9FFFF 8F', L(0), '8F', L(2)),
      { label: 'on' },
      bytesOf('4C', abs(base + offset('frame'))),
    ])
    parts.push(['stopGlue', stopGlue], ['stopFrame', stopFrame])
  }
  parts.push(['scout', scout])
  const entries = {} as Record<GtEntry, number>
  let at = 0
  for (const [key, bytes] of parts) {
    if (key !== 'give' && key !== 'take' && key !== 'mul') entries[key as GtEntry] = at
    at += bytes.length
  }
  return { code: bytesOf(...parts.map(([, bytes]) => bytes)), entries }
}

function giveawayPlaces(rom: Uint8Array): Placed[] | null {
  const env = gtEnv(rom)
  if (!env) return null
  const { sites } = env
  const jsl = (to: number, pad: number) => bytesOf('22', long(to), new Array(pad).fill(0xea))
  const originals: Record<GtSite, Uint8Array> = {
    glue: bytesOf('A4', env.a2, '8C', word(env.puckc)),
    steal: bytesOf('98 4A 8D', word(env.lastplayer)),
    pass: bytesOf('8A 4A 8D', word(env.lastplayer)),
    dump: bytesOf('8A 4A 8D', word(env.lastplayer)),
    shot: bytesOf('8A 4A 8D', word(env.lastplayer)),
    fall: bytesOf('A9FFFF 8D', word(env.puckc)),
    injury: bytesOf('A9FFFF 8D', word(env.puckc)),
    goalie: new Uint8Array(4),
    wide: bytesOf('AD', word(0x0edf + env.ram.shift), '85', env.d0),
    touch: bytesOf('A4', env.a2, 'C01800'),
    frame: new Uint8Array(4),
    goal: new Uint8Array(6),
  }
  const pads: Record<GtSite, number> = { glue: 1, steal: 1, pass: 1, dump: 1, shot: 1, fall: 2, injury: 2, goalie: 0, wide: 1, touch: 1, frame: 0, goal: 2 }
  let probe = gtCode(env, 0, new Uint8Array(3))
  let base: number
  let hotCold = rom.slice(sites.scout + 1, sites.scout + 4)
  // ChkShotStat, from the goalie's jsl (or, with a version that has it in, the block's jml); ChkOffsides, from
  // pucknorm's jsl, and collflag, from checkgoal's sta (or, with this version in, the frame's jml and the net's sta).
  let check = rom.slice(sites.goalie + 1, sites.goalie + 4)
  let offsides = rom.slice(sites.frame + 1, sites.frame + 4)
  let collflag = rom.slice(sites.goal + 4, sites.goal + 6)
  let version = GT_NOW
  // The jml's address in a block at `at` (the goalie's entry: lda, cmp, bne, lda, sta, then jml); the frame's jml
  // (its last, just before the net's entry) and the net's sta (lda #$FFFF, then sta collflag).
  const checkIn = (at: number, block: { entries: Record<GtEntry, number> }) => rom.slice(at + block.entries.goalie + 17, at + block.entries.goalie + 20)
  const offsidesIn = (at: number, block: { entries: Record<GtEntry, number> }) => rom.slice(at + block.entries.goal - 3, at + block.entries.goal)
  const collflagIn = (at: number, block: { entries: Record<GtEntry, number> }) => rom.slice(at + block.entries.goal + 4, at + block.entries.goal + 6)
  if (!same(rom, sites.glue, originals.glue)) {
    // In: the block from the glue's call, and Create_HotCold_Table from the clear's jml at its end; this version's
    // block, or an earlier one's.
    if (rom[sites.glue] !== 0x22) return null
    const called = loRomOffset(rom[sites.glue + 3], readU16(rom, sites.glue + 1))
    // (From this version the call goes to the stoppage's part for the pickup.)
    const blockAt = (block: { code: Uint8Array; entries: Record<GtEntry, number> }) => called - (block.entries.stopGlue ?? block.entries.glue)
    const holds = (v: number) => {
      const block = gtCode(env, 0, new Uint8Array(3), v)
      const at = blockAt(block)
      if (at < 0) return false
      const ends = rom.slice(at + block.code.length - 3, at + block.code.length)
      const now = v >= GT_NET
      const full = gtCode(env, at, ends, v, v >= GT_WIDE ? checkIn(at, block) : check, now ? offsidesIn(at, block) : offsides, now ? collflagIn(at, block) : collflag)
      return same(rom, at, full.code)
    }
    version = [GT_NOW, GT_NET, GT_WIDE, 1, 0].find(holds) ?? GT_NOW
    probe = gtCode(env, 0, new Uint8Array(3), version)
    base = blockAt(probe)
    if (base < 0) return null
    hotCold = rom.slice(base + probe.code.length - 3, base + probe.code.length)
    if (version >= GT_WIDE) check = checkIn(base, probe)
    if (version >= GT_NET) {
      offsides = offsidesIn(base, probe)
      collflag = collflagIn(base, probe)
    }
  } else {
    base = farRoom(rom, sites.glue, originals.glue, probe.code.length)
    if (base < 0) return null
  }
  originals.goalie = bytesOf('22', check)
  originals.frame = bytesOf('22', offsides)
  originals.goal = bytesOf('A9FFFF 8D', collflag)
  const { code, entries } = gtCode(env, base, hotCold, version, check, offsides, collflag)
  // The places an earlier version has the game's own code at: the goalie's touch and the swing before 18 November; a
  // goalie's touch at a2touchpuck, pucknorm's frame and checkgoal's net before this one.
  const unhooked = (key: GtSite) => (version < GT_WIDE && (key === 'goalie' || key === 'wide')) || (version < GT_NET && (key === 'touch' || key === 'frame' || key === 'goal'))
  // From this version, the pickup and the frame go through the stoppage's parts first.
  const entry = (key: GtSite): GtEntry => (key === 'dump' ? 'pass' : key === 'injury' ? 'fall' : version >= GT_NOW && key === 'glue' ? 'stopGlue' : version >= GT_NOW && key === 'frame' ? 'stopFrame' : key)
  return [
    ...(Object.keys(originals) as GtSite[]).map((key) => ({
      at: sites[key],
      original: originals[key],
      hacked: unhooked(key) ? originals[key] : jsl(base + entries[entry(key)], pads[key]),
    })),
    { at: sites.scout, original: bytesOf('22', hotCold), hacked: jsl(base + entries.scout, 0) },
    { at: base, original: unused(code.length), hacked: code, ...(version < GT_NOW ? { earlier: true } : {}) },
  ]
}

// ------------------------------------------------- giveaways and takeaways in the team stats
// Game Stats has a row more, "Give/Take": each team's giveaways / takeaways,
// as the game's own a/b rows (kind $11, shown with penalties on or off). The
// game reads its rows' numbers from low RAM (lda $0000,y): DisplayStats .5's two
// tay / lda $0000,y become jsl to code that reads the four totals from their
// RAM, anything else as before. The three lists (TeamStatNames,
// TeamStatNamesNoPen and TeamStatSources) are copied with the row added, after
// a note of where the ROM's own are, and DisplayStats' lda #bank / lda #list
// point at the copies; StatsReport's two row counts (listcount) are one more.
const GT_ROW_NAME = '  Give/Take  '
const GT_SHOWN_HEADER = 9

interface GtShownEnv {
  read: [number, number]
  names: number
  sources: number
  counts: [number, number]
}

function gtShownEnv(rom: Uint8Array): GtShownEnv | null {
  // DisplayStats .5: lda [a0] / inc a0 x2 / clc / adc a2 / tay / lda $0000,y / sta d0 / jsl PushNumber / lda [a0] / sta d1; and lda a2 / clc / adc d1.
  const first = findCodeAll(rom, 'a7..e6..e6..1865..' + '........' + '85..22......a7..85..a9')
  const second = findCodeAll(rom, 'a5..1865..' + '........' + '85..22......22')
  // .t1: lda #bank / sta a0+2 / lda #TeamStatSources / sta a0 / lda curitem / sta d0 / lda [a0] / bpl.
  const sources = findCodeAll(rom, 'a9..0085..a9....85..ad....85..a7..1003')
  // .t2: lda #bank / sta a1+2 / lda #TeamStatNames / sta a1 / lda.l OptPen / bne / lda #bank / sta a1+2 / lda #TeamStatNamesNoPen.
  const names = findCodeAll(rom, 'a9..0085..a9....85..af......d0..a9..0085..a9....')
  // StatsReport: lda #rows / sta listcount / lda #$10 / sta statpenrows / lda.l OptPen / bne / lda #rows / sta listcount.
  const counts = findCodeAll(rom, 'a9..008d(....)a910008d....af......d0..a9..008d(....)')
  if (first.length !== 1 || second.length !== 1 || sources.length !== 1 || counts.length !== 1) return null
  if (counts[0].groups[0] !== counts[0].groups[1]) return null
  const near = names.filter((found) => found.at < sources[0].at && sources[0].at - found.at < 0x80)
  if (near.length !== 1) return null
  return { read: [first[0].at + 9, second[0].at + 5], names: near[0].at, sources: sources[0].at, counts: [counts[0].at + 1, counts[0].at + 19] }
}

// A list of `rows` strings (a length word, 2 + the text, then the text) at `at`, as bytes.
function stringList(rom: Uint8Array, at: number, rows: number): Uint8Array | null {
  if (at < 0) return null
  let end = at
  for (let i = 0; i < rows; i++) {
    const length = readU16(rom, end)
    if (length < 2 || length > 40) return null
    end += length
  }
  return rom.slice(at, end)
}

function giveawayShownPlaces(rom: Uint8Array): Placed[] | null {
  const env = gtEnv(rom)
  const shown = gtShownEnv(rom)
  if (!env || !shown) return null
  const totals = (env.ram.at + GT_TOTALS) & 0xffff
  return statRowPlaces(rom, shown, GT_ROW_NAME, env.ram.bank, totals, 8, bytesOf(word(0x11), word(totals), word(totals + 4)))
}

// A row more in Game Stats (giveaways', or blocked shots'): its name, the bank of the numbers it reads, from `totals`
// for `size` bytes, and its TeamStatSources entry (kind, home, visitors).
function statRowPlaces(rom: Uint8Array, shown: GtShownEnv, name: string, bank: number, totals: number, size: number, entry: Uint8Array): Placed[] | null {
  const readOriginal = hexBytes('A8B90000')
  const isIn = !same(rom, shown.read[0], readOriginal)
  const n = shown.names
  // The ROM's own lists: names bank and address, no-penalty bank and address, sources bank and address.
  let base = -1
  let own: Uint8Array
  if (isIn) {
    if (rom[shown.read[0]] !== 0x22) return null
    base = loRomOffset(rom[shown.read[0] + 3], readU16(rom, shown.read[0] + 1)) - GT_SHOWN_HEADER
    if (base < 0) return null
    own = rom.slice(base, base + GT_SHOWN_HEADER)
  } else {
    own = bytesOf(rom[n + 1], rom.slice(n + 6, n + 8), rom[n + 17], rom.slice(n + 22, n + 24), rom[shown.sources + 1], rom.slice(shown.sources + 6, shown.sources + 8))
  }
  const rowsOn = rom[shown.counts[0]] - (isIn ? 1 : 0)
  const rowsOff = rom[shown.counts[1]] - (isIn ? 1 : 0)
  const row = bytesOf(word(2 + name.length), new TextEncoder().encode(name))
  const namesOn = stringList(rom, loRomOffset(own[0], readU16(own, 1)), rowsOn)
  const namesOff = stringList(rom, loRomOffset(own[3], readU16(own, 4)), rowsOff)
  const sourcesAt = loRomOffset(own[6], readU16(own, 7))
  if (!namesOn || !namesOff || sourcesAt < 0) return null
  let sourcesEnd = sourcesAt
  while (readU16(rom, sourcesEnd) !== 0xffff) {
    sourcesEnd += 6
    if (sourcesEnd - sourcesAt > 6 * 40) return null
  }
  // tay / the totals: lda.l from their RAM (phx / tyx / plx); else lda $0000,y as the game.
  const readCode = asm65([
    bytesOf('A8 C0', word(totals)),
    { branch: BCC, to: 'n' },
    bytesOf('C0', word(totals + size)),
    { branch: BCS, to: 'n' },
    bytesOf('DA BB BF', word(0), bank, 'FA 6B'),
    { label: 'n' },
    bytesOf('B90000 6B'),
  ])
  const sources = bytesOf(rom.slice(sourcesAt, sourcesEnd), entry, 'FFFF FFFF FFFF')
  const length = GT_SHOWN_HEADER + readCode.length + namesOn.length + namesOff.length + 2 * row.length + sources.length
  if (!isIn) {
    base = farRoom(rom, shown.read[0], readOriginal, length)
    if (base < 0) return null
  }
  const onAt = base + GT_SHOWN_HEADER + readCode.length
  const offAt = onAt + namesOn.length + row.length
  const sourcesNew = offAt + namesOff.length + row.length
  const block = bytesOf(own, readCode, namesOn, row, namesOff, row, sources)
  const operand = (place: number, bank: number, address: number, to: number): Placed[] => [
    { at: place + 1, original: Uint8Array.of(bank), hacked: Uint8Array.of(loRomBank(to, 0x80)) },
    { at: place + 6, original: Uint8Array.from(word(address)), hacked: Uint8Array.from(word(loRomAddress(to))) },
  ]
  return [
    ...shown.read.map((site) => ({ at: site, original: readOriginal, hacked: bytesOf('22', long(base + GT_SHOWN_HEADER)) })),
    ...operand(n, own[0], readU16(own, 1), onAt),
    ...operand(n + 16, own[3], readU16(own, 4), offAt),
    ...operand(shown.sources, own[6], readU16(own, 7), sourcesNew),
    { at: shown.counts[0], original: Uint8Array.of(rowsOn), hacked: Uint8Array.of(rowsOn + 1) },
    { at: shown.counts[1], original: Uint8Array.of(rowsOff), hacked: Uint8Array.of(rowsOff + 1) },
    { at: base, original: unused(block.length), hacked: block },
  ]
}

// ------------------------------------------------- giveaways and takeaways in Player Stats
// Two sort columns after Penalties (or the checks), as on the Genesis:
// "[Giveaways ]" (6) and "[Takeaways ]" (7), each skater's row their name, G, A
// and Pts (the game's own row code, copied, as the time on ice page does) and
// their giveaways (GV) and takeaways (TK) where Sh and PM were, from the counts
// (giveaways). Then the time on ice page, when it is on too, as column 8. The
// time on ice page's five places, with code of their own that shows any mix of
// the three; the block starts with what the places held without the pages (the
// game's code, never the time on ice page's), so the pages come out to the
// game's, or to the time on ice page as its own hack has it. With the pages in,
// the time on ice page is two bytes: the last column (7 or 8) and Takeaways'
// "]". Penalties' title ends in "]". Offered where the time on ice page is.
const GP_TITLES = ['[Giveaways ]', '[Takeaways ]', '[Time On Ice']
const GP_HEADER = '  Player         G  A Pt GV TK'
// The block's note: the row's and title's places as the game has them, the compare's .t1x and .6 (not its code, which
// would be found as the game's), the header's place, then the last column and Penalties' end.
const GP_NOTE = 4 + 4 + 4 + 10 + 2
type PageParts = NonNullable<ReturnType<typeof statPageParts>>

function gpBlock(parts: PageParts, base: number, toi: boolean, note: Uint8Array): { block: Uint8Array; entries: { row: number; title: number; compare: number; header: number }; takeawaysEnd: number } {
  const { ptoi, statcolumn, skater, head, tail, setPal, printx, toStatsPage, d0, statstemp, pushTime, headerBank, headerAddress, a1, header } = parts
  const pushWrap = head.slice(164, 167)
  const d1 = 0xa9
  // The counts' RAM, as the original game's layout has it (the pages are offered only there).
  const env = GT_RAM[0]
  const give = bytesOf(word((env.at + GT_GIVE) & 0xffff), env.bank)
  const take = bytesOf(word((env.at + GT_TAKE) & 0xffff), env.bank)
  const count = (column: number, x: number, array: Uint8Array) =>
    bytesOf('A9', word(column), '22', setPal, 'A9', word(x), '8D', printx, 'DA 8A 0A AA BF', array, '85', d0, 'FA A90200 85', d1, '22', pushWrap, '22', toStatsPage)
  const row = asm65([
    bytesOf('AD', word(statcolumn), 'C90600'),
    { branch: BCS, to: 't' },
    bytesOf('5C', long(skater)),
    { label: 't' },
    bytesOf('C90800'),
    { branch: BNE, to: 'g' },
    { brl: 'i' },
    { label: 'g' },
    head,
    count(6, 0x1a, give),
    count(7, 0x1d, take),
    tail,
    { label: 'i' },
    head,
    bytesOf('A90800 22', setPal, 'A91A00 8D', printx, 'DA 8A 0A AA BF', ptoi, '85', d0, 'FA 22', pushTime, 'A7', a1, 'C90600'),
    { branch: BNE, to: 'p' },
    bytesOf('EE', printx),
    { label: 'p' },
    bytesOf('22', toStatsPage),
    tail,
  ])
  const words = (array: Uint8Array) => bytesOf('8A 0A AA BF', array, '85', d0, '98 0A AA BF', array, 'C5', d0)
  const swap = bytesOf('A90100 8D', statstemp, '18 6B')
  const compare = asm65([
    'C90500',
    { branch: BNE, to: 'n' },
    '38 6B',
    { label: 'n' },
    'C90600',
    { branch: BEQ, to: 'g' },
    'C90700',
    { branch: BEQ, to: 't' },
    'C90800',
    { branch: BEQ, to: 'i' },
    { branch: BRA, to: 'z' },
    { label: 'g' },
    words(give),
    { branch: BEQ, to: 'z' },
    { branch: BCC, to: 'z' },
    swap,
    { label: 't' },
    words(take),
    { branch: BEQ, to: 'z' },
    { branch: BCC, to: 'z' },
    swap,
    { label: 'i' },
    words(ptoi),
    { branch: BEQ, to: 'z' },
    { branch: BCC, to: 'z' },
    swap,
    { label: 'z' },
    bytesOf('9C', statstemp, '18 6B'),
  ])
  // The code's lengths, for where the texts go after it.
  const titleCode = (at: (i: number) => number) =>
    asm65([
      bytesOf('A5', d0, 'C90600'),
      { branch: BCC, to: 'o' },
      { branch: BEQ, to: 'a' },
      'C90700',
      { branch: BEQ, to: 'b' },
      bytesOf('A9', word(loRomAddress(at(2)))),
      { branch: BRA, to: 's' },
      { label: 'a' },
      bytesOf('A9', word(loRomAddress(at(0)))),
      { branch: BRA, to: 's' },
      { label: 'b' },
      bytesOf('A9', word(loRomAddress(at(1)))),
      { label: 's' },
      bytesOf('85', a1, 'A9', loRomBank(base, 0x80), '00 85', a1 + 2, '6B'),
      { label: 'o' },
      bytesOf('5C', parts.original.title.slice(1)),
    ])
  const headerCode = (ours: number, toiHeader: number) =>
    asm65([
      bytesOf('AD', word(statcolumn), 'C90600'),
      { branch: BCS, to: 'm' },
      bytesOf('A9', headerBank, '00 85', a1 + 2, 'A9', word(headerAddress), '85', a1, '6B'),
      { label: 'm' },
      'C90800',
      { branch: BEQ, to: 'i' },
      bytesOf('A9', loRomBank(base, 0x80), '00 85', a1 + 2, 'A9', word(loRomAddress(ours)), '85', a1, '6B'),
      { label: 'i' },
      bytesOf('A9', loRomBank(base, 0x80), '00 85', a1 + 2, 'A9', word(loRomAddress(toiHeader)), '85', a1, '6B'),
    ])
  const text = (s: string) => new TextEncoder().encode(s)
  const prefix = parts.headerPrefix
  const titleLength = titleCode(() => base).length
  const headerLength = headerCode(base, base).length
  const at = { row: GP_NOTE, title: 0, compare: 0, header: 0, texts: 0 }
  at.title = at.row + row.length
  at.compare = at.title + titleLength
  at.header = at.compare + compare.length
  at.texts = at.header + headerLength
  const titleAt = (i: number) => base + at.texts + 14 * i
  const oursAt = titleAt(3)
  const toiHeaderAt = oursAt + prefix.length + GP_HEADER.length
  const titles = bytesOf(...GP_TITLES.map((title, i) => bytesOf(word(14), text(i === 1 && !toi ? '[Takeaways  ' : title))))
  void header
  const block = bytesOf(note, row, titleCode(titleAt), compare, headerCode(oursAt, toiHeaderAt), titles, prefix, text(GP_HEADER), prefix, text(TOI_HEADER))
  return { block, entries: { row: base + at.row, title: base + at.title, compare: base + at.compare, header: base + at.header }, takeawaysEnd: base + at.texts + 14 + 13 }
}

interface PagesIn {
  places: Placed[]
  toiToggle: Placed[]
}

// The pages' places, for a ROM with them in (from their block) or without (as it is now, the time on ice page in or not).
function giveawayPagesWork(rom: Uint8Array): PagesIn | null {
  if (ownIceTime(rom)) return null
  // DrawStatsList_rows' jsl .3, or a hack's jsl in its place.
  const rows = findCodeAll(rom, 'ad(....)f00622(......)800422')
  if (rows.length !== 1) return null
  const rowSite = rows[0].at + 5
  const callTo = (at: number) => loRomOffset(rom[at + 3], readU16(rom, at + 1))
  const target = callTo(rowSite)
  const statcolumn = rows[0].groups[0]
  // The pages' row code: lda statcolumn / cmp #6 / bcs (the time on ice page's has beq).
  const isIn = target >= GP_NOTE && same(rom, target, bytesOf('AD', word(statcolumn), 'C90600 B0'))
  const base = isIn ? target - GP_NOTE : -1
  // The ROM without the pages: the game's places put back from the note (the block left, so the time on ice page's code is not put over it).
  let plain = rom
  let toi = false
  // The time on ice page's places as it is in now (without the pages), or as it would go in (with them).
  let toiNow: Placed[] | null = null
  if (isIn) {
    const note = rom.slice(base, base + GP_NOTE)
    plain = rom.slice()
    plain.set(note.slice(0, 4), rowSite)
    // The other three places by the code around them (as statPageParts finds them, its own hooks in their place here).
    const column = hexOf(Uint8Array.from(word(statcolumn)))
    const titles = findCodeAll(rom, "a9..0085..a9....85..22......22......ae")
    const compares = findCodeAll(rom, "22......b0..4c....eaea")
    const headers = findCodeAll(rom, "ad" + column + "f0..a5..48a5..48" + "22......eaeaeaeaeaea22......6885")
    if (titles.length !== 1 || compares.length !== 1 || headers.length !== 1) return null
    plain.set(note.slice(4, 8), titles[0].at + 10)
    plain.set(bytesOf('C9 0500 D003 4C', note.slice(8, 10), '4C', note.slice(10, 12)), compares[0].at)
    plain.set(note.slice(12, 22), headers[0].at + 11)
    const scratchParts = statPageParts(plain)
    if (!scratchParts) return null
    toi = rom[scratchParts.rightSite] === 8
    plain[scratchParts.rightSite] = note[22]
    plain[scratchParts.penaltiesEnd] = note[23]
  } else {
    toiNow = timeOnIceShownPlaces(rom)
    toi = !!toiNow && toiNow.every((place) => holds(rom, place, 'hacked'))
    if (toi) {
      plain = rom.slice()
      for (const place of toiNow!) if (place.original) plain.set(place.original, place.at)
    }
  }
  const parts = statPageParts(plain)
  if (!parts) return null
  // Without the pages: the game's, or the time on ice page as its own hack puts it in (its code kept clear of the block).
  let before = plain
  let toiCode: Placed[] = []
  if (toi) {
    const toiPlaces = isIn ? timeOnIceShownPlaces(plain) : toiNow
    if (!toiPlaces) return null
    before = isIn ? plain.slice() : rom
    if (isIn) for (const place of toiPlaces) before.set(place.hacked, place.at)
    const sites = new Set([parts.rowSite, parts.titleSite, parts.cmpSite, parts.headerSite, parts.rightSite, parts.penaltiesEnd])
    toiCode = toiPlaces.filter((place) => !sites.has(place.at)).map((place) => ({ at: place.at, original: place.hacked, hacked: unused(place.hacked.length) }))
  }
  const note = bytesOf(parts.original.row, parts.original.title, word(parts.t1x), word(parts.six), parts.original.header, plain[parts.rightSite], plain[parts.penaltiesEnd])
  const length = gpBlock(parts, 0, toi, note).block.length
  let room = base
  if (!isIn) {
    for (const bank of [0x9b, 0x80, loRomBank(parts.rowSite, 0x80)]) {
      if (room >= 0) break
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, length)
    }
    if (room < 0) return null
  }
  const { block, entries, takeawaysEnd } = gpBlock(parts, room, toi, note)
  const call = (to: number, pad: number) => bytesOf('22', long(to), new Array(pad).fill(0xea))
  const at = (site: number, hacked: Uint8Array): Placed => ({ at: site, original: before.slice(site, site + hacked.length), hacked })
  const places: Placed[] = [
    at(parts.rowSite, call(entries.row, 0)),
    at(parts.titleSite, call(entries.title, 0)),
    at(parts.cmpSite, bytesOf(call(entries.compare, 0), 'B0', parts.bcs, '4C', word(parts.eight), 'EAEA')),
    at(parts.headerSite, call(entries.header, 6)),
    at(parts.rightSite, Uint8Array.of(toi ? 8 : 7)),
    at(parts.penaltiesEnd, new TextEncoder().encode(']')),
    ...toiCode,
    { at: room, original: unused(block.length), hacked: block },
  ]
  const toiToggle: Placed[] = [
    { at: parts.rightSite, original: Uint8Array.of(7), hacked: Uint8Array.of(8) },
    { at: takeawaysEnd, original: new TextEncoder().encode(' '), hacked: new TextEncoder().encode(']') },
  ]
  return isIn ? { places, toiToggle } : { places, toiToggle: [] }
}

// The pages, if they are in.
function giveawayPagesIn(rom: Uint8Array): PagesIn | null {
  const rows = findCodeAll(rom, 'ad(....)f00622(......)800422')
  if (rows.length !== 1) return null
  const site = rows[0].at + 5
  const target = loRomOffset(rom[site + 3], readU16(rom, site + 1))
  if (target < GP_NOTE || !same(rom, target, bytesOf('AD', word(rows[0].groups[0]), 'C90600 B0'))) return null
  return giveawayPagesWork(rom)
}

function giveawayPagesPlaces(rom: Uint8Array): Placed[] | null {
  // McMarkis's builds, with Player Stats pages of their own.
  if (only(rom, CLEAR_PLAYER_CHECKS) >= 0) return withGoalieColumn(rom, mcPagesPlaces(rom))
  return withGoalieColumn(rom, giveawayPagesWork(rom)?.places ?? null)
}

// In McMarkis's 2 MB and SA-1 builds, whose Player Stats has pages of its own after Penalties (Checks For and
// Checks Agst, and in the SA-1 builds Time On Ice; NHL94SNES-SA1, used with their permission): Giveaways and
// Takeaways after their last page, their code left as it is and called for their pages. Their builds go to their
// own code for columns 6 and up at four places, each chained here: DrawStatsList_rows' jsl .3 (their .3 starts lda
// statcolumn / cmp #6 / bcc / jml their rows, then the game's row), SortPlayerStats' jsl AdvanceStringPtr (their
// titles are the game's list made longer), ComparePlayerStats' cmp #6 / bcc / jsl their compare (Z clear to swap) /
// beq / jmp .7 / jmp .6, and DrawStatsList's jsl their header (a1 set to the column's header).
// PlayerStatsScreen_right's last column is two more, and their last title ends in "]" (shortened to fit: Checks Agst
// as their SA-1 builds have it, Checks Agt; Time On Ice as Ice Time). The block's note: the four places as they
// were, their last column and their last title.
const MC_NOTE = 4 * 4 + 1 + 12
const MC_LAST_TITLES: Record<string, string> = { '[Checks Agst': '[Checks Agt]', '[Checks Agt]': '[Checks Agt]', '[Time On Ice': '[ Ice Time ]' }

interface McPageEnv {
  statcolumn: number
  last: number
  rightSite: number
  rowSite: number
  titleSite: number
  cmpSite: number
  headerSite: number
  a1: number
}

function mcPageEnv(rom: Uint8Array): McPageEnv | null {
  const rows = findCodeAll(rom, 'ad(....)f00622(......)800422')
  if (rows.length !== 1) return null
  const statcolumn = rows[0].groups[0]
  const column = hexOf(Uint8Array.from(word(statcolumn)))
  const rights = findCodeAll(rom, 'ad' + column + 'c9(..)0030034c')
  const titles = findCodeAll(rom, 'a9(..)0085(..)a9(....)85(..)22......22......ae')
  const compares = findCodeAll(rom, 'c90600900922......f0034c....4c....')
  const headers = findCodeAll(rom, 'ad' + column + 'f0..a5..48a5..48' + '22......22......6885')
  if (rights.length !== 1 || titles.length !== 1 || compares.length !== 1 || headers.length !== 1) return null
  const [titleBank, a1hi, titleList, a1lo] = titles[0].groups
  if (a1hi !== a1lo + 2) return null
  if (loRomOffset(titleBank, titleList) < 0) return null
  return {
    statcolumn,
    last: rights[0].groups[0],
    rightSite: rights[0].at + 4,
    rowSite: rows[0].at + 5,
    titleSite: titles[0].at + 10,
    cmpSite: compares[0].at + 5,
    headerSite: headers[0].at + 11,
    a1: a1lo,
  }
}

function mcPagesPlaces(rom: Uint8Array): Placed[] | null {
  const env = mcPageEnv(rom)
  const moved = shift(rom)
  const ram = GT_RAM.find((layout) => layout.shift === moved)
  if (!env || !ram) return null
  const callTo = (at: number) => loRomOffset(rom[at + 3], readU16(rom, at + 1))
  if ([env.rowSite, env.titleSite, env.cmpSite, env.headerSite].some((site) => rom[site] !== 0x22)) return null
  // In: the block from the row's call, and what the places held from its note.
  const rowTarget = callTo(env.rowSite)
  const ours = rowTarget >= MC_NOTE && same(rom, rowTarget, bytesOf('AD', word(env.statcolumn), 'C9')) && rom[rowTarget + 6] === 0xb0
  const base = ours ? rowTarget - MC_NOTE : -1
  const note = ours
    ? rom.slice(base, base + MC_NOTE)
    : null
  const last = note ? note[16] : rom[env.rightSite]
  if (last < 6 || last > 12) return null
  const first = last + 1
  // Their last title (a length word of 14, then 12 letters).
  const titles = findCodeAll(rom, 'a9(..)0085..a9(....)85..22......22......ae')[0]
  const lastTitle = loRomOffset(titles.groups[0], titles.groups[1]) + 14 * last
  if (readU16(rom, lastTitle) !== 14) return null
  const ownTitle = note ? note.slice(17, 29) : rom.slice(lastTitle + 2, lastTitle + 14)
  const shortened = MC_LAST_TITLES[new TextDecoder().decode(ownTitle)]
  if (!shortened) return null
  const before = note ?? bytesOf(rom.slice(env.rowSite, env.rowSite + 4), rom.slice(env.titleSite, env.titleSite + 4), rom.slice(env.cmpSite, env.cmpSite + 4), rom.slice(env.headerSite, env.headerSite + 4), last, ownTitle)
  // The game's row, after their check (lda statcolumn / cmp #6 / bcc / jml, 12 bytes).
  const skater = loRomOffset(before[3], readU16(before, 1))
  if (skater < 0 || !same(rom, skater, bytesOf('AD', word(env.statcolumn), 'C90600 9004 5C'))) return null
  const game = skater + 12
  if (!same(rom, game, hexBytes('5AA5A948A9FFFF22'))) return null
  const head = rom.slice(game, game + 171)
  const tail = rom.slice(game + 247, game + 259)
  if (head[163] !== 0x22 || head[167] !== 0x22 || tail[0] !== 0xa9 || tail[11] !== 0x6b) return null
  const setPal = head.slice(8, 11), printx = head.slice(15, 17), toStatsPage = head.slice(24, 27), d0 = head[18], pushWrap = head.slice(164, 167)
  const d1 = 0xa9
  const a1 = env.a1
  const give = bytesOf(word((ram.at + GT_GIVE) & 0xffff), ram.bank)
  const take = bytesOf(word((ram.at + GT_TAKE) & 0xffff), ram.bank)
  const count = (column: number, x: number, array: Uint8Array) =>
    bytesOf('A9', word(column), '22', setPal, 'A9', word(x), '8D', printx, 'DA 8A 0A AA BF', array, '85', d0, 'FA A90200 85', d1, '22', pushWrap, '22', toStatsPage)
  const row = asm65([
    bytesOf('AD', word(env.statcolumn), 'C9', word(first)),
    { branch: BCS, to: 'g' },
    bytesOf('5C', before.slice(1, 4)),
    { label: 'g' },
    head,
    count(first, 0x1a, give),
    count(first + 1, 0x1d, take),
    tail,
  ])
  const words = (array: Uint8Array) => bytesOf('8A 0A AA BF', array, '85', d0, '98 0A AA BF', array, 'C5', d0)
  // Z clear to swap, as their compare: the later player's count more than the earlier's.
  const compare = asm65([
    bytesOf('C9', word(first)),
    { branch: BCS, to: 'm' },
    bytesOf('5C', before.slice(9, 12)),
    { label: 'm' },
    { branch: BNE, to: 't' },
    words(give),
    { branch: BRA, to: 'r' },
    { label: 't' },
    words(take),
    { label: 'r' },
    { branch: BEQ, to: 'z' },
    { branch: BCC, to: 'z' },
    bytesOf('A90100 6B'),
    { label: 'z' },
    bytesOf('A90000 6B'),
  ])
  const text = (s: string) => new TextEncoder().encode(s)
  const headerPrefix = hexBytes('23009F0109')
  const at = { row: MC_NOTE, title: 0, compare: 0, header: 0, texts: 0 }
  const titleCode = (giveAt: number, takeAt: number, bank: number) =>
    asm65([
      bytesOf('A5', d0, 'C9', word(first)),
      { branch: BCC, to: 'o' },
      { branch: BEQ, to: 'a' },
      bytesOf('A9', word(loRomAddress(takeAt))),
      { branch: BRA, to: 's' },
      { label: 'a' },
      bytesOf('A9', word(loRomAddress(giveAt))),
      { label: 's' },
      bytesOf('85', a1, 'A9', bank, '00 85', a1 + 2, '6B'),
      { label: 'o' },
      bytesOf('5C', before.slice(5, 8)),
    ])
  const headerCode = (oursAt: number, bank: number) =>
    asm65([
      bytesOf('22', before.slice(13, 16), 'AD', word(env.statcolumn), 'C9', word(first)),
      { branch: BCC, to: 'r' },
      bytesOf('A9', bank, '00 85', a1 + 2, 'A9', word(loRomAddress(oursAt)), '85', a1),
      { label: 'r' },
      '6B',
    ])
  const build = (room: number) => {
    const bank = loRomBank(room, 0x80)
    at.title = at.row + row.length
    at.compare = at.title + titleCode(room, room, bank).length
    at.header = at.compare + compare.length
    at.texts = at.header + headerCode(room, bank).length
    const giveAt = room + at.texts
    const takeAt = giveAt + 14
    const headerAt = takeAt + 14
    return bytesOf(
      before,
      row, titleCode(giveAt, takeAt, bank), compare, headerCode(headerAt, bank),
      word(14), text('[Giveaways ]'), word(14), text('[Takeaways  '), headerPrefix, text(GP_HEADER),
    )
  }
  let room = base
  const length = build(0).length
  if (!ours) {
    for (const bank of [0x9b, 0x80, 0xa0, loRomBank(env.rowSite, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, length)
      if (room >= 0) break
    }
    if (room < 0) return null
  }
  const block = build(room)
  const call = (to: number) => bytesOf('22', long(to))
  return [
    { at: env.rowSite, original: before.slice(0, 4), hacked: call(room + at.row) },
    { at: env.titleSite, original: before.slice(4, 8), hacked: call(room + at.title) },
    { at: env.cmpSite, original: before.slice(8, 12), hacked: call(room + at.compare) },
    { at: env.headerSite, original: before.slice(12, 16), hacked: call(room + at.header) },
    { at: env.rightSite, original: Uint8Array.of(last), hacked: Uint8Array.of(last + 2) },
    { at: lastTitle + 2, original: ownTitle, hacked: text(shortened) },
    { at: room, original: unused(block.length), hacked: block },
  ]
}

// The Goalies page with each goalie's giveaways (GV), as the Genesis shows them, since the SNES lists goalies on no
// other page. Its row is full, so goals against and shots against take two digits (a game's never reach 100) and the
// save percentage moves left: GA at 18, Sh at 21, Ptg at 24 and its "%" at 27, GV at 29, under "GA Sh Ptg  GV".
// DrawStatsList_rows' jsl .4 calls a copy of .4 with those places and the GV after; DrawStatsList's lda #bank / lda
// #GoalieGaShPtgTxt point at the new header. The block starts with .4's address and the header's bank and address.
const GOALIE_HEADER = '  Goalie         GA Sh Ptg  GV'
const GOALIE_NOTE = 6

function goaliePlaces(rom: Uint8Array): Placed[] | null {
  const moved = shift(rom)
  const ram = GT_RAM.find((layout) => layout.shift === moved)
  const rows = findCodeAll(rom, 'ad(....)f00622(......)800422')
  if (!ram || rows.length !== 1) return null
  const site = rows[0].at + 11
  if (rom[site] !== 0x22) return null
  const target = loRomOffset(rom[site + 3], readU16(rom, site + 1))
  const isGoalieRow = (at: number) => at >= 0 && same(rom, at, hexBytes('5AA5A948A9FFFF22'))
  // In: the note before the copy says where the game's .4 is.
  const noted = target >= GOALIE_NOTE ? loRomOffset(rom[target - GOALIE_NOTE + 2], readU16(rom, target - GOALIE_NOTE)) : -1
  const isIn = noted !== target && isGoalieRow(noted) && isGoalieRow(target)
  const four = isIn ? noted : target
  if (!isGoalieRow(four)) return null
  // DrawStatsList .t1: lda #bank / sta a1+2 / lda #GoalieGaShPtgTxt / sta a1 / jsl print / pla, its text "  Goalie".
  const headers = findCodeAll(rom, 'a9(..)0085..a9(....)85..22......6885..6885..ad').filter((found) => {
    // The game's header or this one, which starts the same.
    const text = loRomOffset(found.groups[0], found.groups[1])
    return text >= 0 && new TextDecoder().decode(rom.slice(text + 5, text + 13)) === '  Goalie'
  })
  if (headers.length !== 1) return null
  const headerSite = headers[0].at
  const [headerBank, headerAddress] = isIn ? [rom[target - GOALIE_NOTE + 3], readU16(rom, target - GOALIE_NOTE + 4)] : headers[0].groups
  const headerText = loRomOffset(headerBank, headerAddress)
  // The game's .4, to its pla / sta d1 / ply / rtl.
  let end = four
  while (end < four + 300 && !same(rom, end, hexBytes('6885A97A6B'))) end++
  if (end >= four + 300) return null
  const code = Array.from(rom.slice(four, end))
  // Each of .4's places: lda #x / sta printx, and the width after it (lda #3 / sta d1) where it is two.
  let from = 0
  const place = (x: number, to: number, width?: number) => {
    const at = code.findIndex((b, i) => i >= from && b === 0xa9 && code[i + 1] === x && code[i + 2] === 0 && code[i + 3] === 0x8d)
    if (at < 0) return false
    code[at + 1] = to
    from = at + 4
    if (width === undefined) return true
    const w = code.findIndex((b, i) => i >= from && b === 0xa9 && code[i + 1] === 3 && code[i + 2] === 0 && code[i + 3] === 0x85 && code[i + 4] === 0xa9)
    if (w < 0) return false
    code[w + 1] = width
    from = w + 5
    return true
  }
  if (!place(0x12, 0x12, 2) || !place(0x16, 0x15, 2) || !place(0x1b, 0x18) || !place(0x1e, 0x1b)) return null
  // The save percentage's cmp #0 / beq / jsl Div16U: Div16U changes X, which GV reads (the player's stats index), so
  // it is kept around the call (phx / plx, the beq two further). Match Viewer found the first goalie showing another
  // word: only a goalie with shots against reaches the division. NOSE4Web's first version (14 November 2026) had not.
  const divide = code.findIndex((b, i) => b === 0xc9 && code[i + 1] === 0 && code[i + 2] === 0 && code[i + 3] === 0xf0 && code[i + 4] === 0x0a && code[i + 5] === 0x22)
  if (divide < 0) return null
  code.splice(divide + 3, 6, 0xf0, 0x0c, 0xda, ...code.slice(divide + 5, divide + 9), 0xfa)
  const printxAt = code.findIndex((b, i) => b === 0xa9 && code[i + 1] === 0x12 && code[i + 3] === 0x8d)
  const printx = code.slice(printxAt + 4, printxAt + 6)
  // PushNumberWrap and PrintToStatsPage, as .4 calls them after its first number.
  const push = code.findIndex((b, i) => i > printxAt && b === 0x22)
  if (printxAt < 0 || push < 0 || code[push + 4] !== 0x22) return null
  const pushWrap = code.slice(push + 1, push + 4)
  const print = code.slice(push + 5, push + 8)
  const give = bytesOf(word((ram.at + GT_GIVE) & 0xffff), ram.bank)
  const gv = bytesOf('A9 1D00 8D', printx, 'DA 8A 0A AA BF', give, '85A5 FA A90200 85A9 22', pushWrap, '22', print)
  const header = bytesOf(rom.slice(headerText, headerText + 5), new TextEncoder().encode(GOALIE_HEADER))
  const body = bytesOf(code, gv, '6885A97A6B')
  const length = GOALIE_NOTE + body.length + header.length
  let base = isIn ? target - GOALIE_NOTE : -1
  if (!isIn) {
    for (const bank of [0x9b, 0x80, 0xa0, loRomBank(site, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) base = roomInBank(rom, start, length)
      if (base >= 0) break
    }
    if (base < 0) return null
  }
  const headerAt = base + GOALIE_NOTE + body.length
  const block = bytesOf(word(loRomAddress(four)), loRomBank(four, 0x80), headerBank, word(headerAddress), body, header)
  return [
    { at: site, original: bytesOf('22', long(four)), hacked: bytesOf('22', long(base + GOALIE_NOTE)) },
    { at: headerSite + 1, original: Uint8Array.of(headerBank), hacked: Uint8Array.of(loRomBank(headerAt, 0x80)) },
    { at: headerSite + 6, original: Uint8Array.from(word(headerAddress)), hacked: Uint8Array.from(word(loRomAddress(headerAt))) },
    { at: base, original: unused(block.length), hacked: block },
  ]
}

// The pages' places and the goalies' column, the column's room looked for with the pages in, but not in room the pages
// free (the time on ice page's code), which holds that code until they go in.
function withGoalieColumn(rom: Uint8Array, places: Placed[] | null): Placed[] | null {
  if (!places) return null
  const work = rom.slice()
  for (const place of places) if (!place.hacked.every((b) => b === 0xff)) work.set(place.hacked, place.at)
  const goalies = goaliePlaces(work)
  return goalies && [...places, ...goalies]
}

// ------------------------------------------------------------------ blocked shots
// As on the Genesis (hacks.ts, blockedShots): each skater's blocked shots, a
// shot by the other team that hits their body while it is still a shot (nothing
// has touched it since it left the stick). puckbody, the puck at a skater's
// body (checkpuckcoll_ccx calls it for skaters only; goalies have their own
// check), goes on to .t2 (jsl a2touchpuck, which clears sf2shot, so a shot
// counts once) when the puck is 8 or more up or d0 (the distance squared) & $F
// is 0. Its first lda puckz / cmp #8 becomes jsl / nops to code that makes the
// same test and, on a hit, counts a block where sf2shot (sflags $1000, set by
// doshot) is set, not in a highlight (gmode $0010) or a shootout
// (shootoutmode), the skater is no goalie, and shotplayer (doshot's stx: the
// shooter's object) is a player of the other team (objects $0C up are the
// visitors); then the lda / cmp again, for the bpl after. StartGame_go's second
// jsl LoadTeamLines clears the counts, but not in a shootout (PlayShootout
// runs StartGame_go), so the season shootout keeps them. The counts: a byte a
// roster place, to 255 (26 a team, the visitors $1A on), then each team's
// total, a word (home, visitors): $7E:FE40, between the season shootout's copy
// of fightinj ($FE00-$FE33) and the fights' own ($FE80 up), or in the SA-1
// builds $40:5600 (BW-RAM, past giveaways' $40:5500-$55E7). Found by the code
// around them, so it goes into every build.
const BLK_RAM = [
  { shift: 0, bank: 0x7e, at: 0xfe40 },
  { shift: 0x6000, bank: 0x40, at: 0x5600 },
]
const BLK_TOTALS = 0x34
const BLK_SIZE = BLK_TOTALS + 4
const BLK_ROW_NAME = 'Blocked Shots'

function blkRam(rom: Uint8Array) {
  const s = shift(rom)
  return s === null ? undefined : BLK_RAM.find((layout) => layout.shift === s)
}

// The counting code, and the clear (jml LoadTeamLines last).
function blkCode(s: number, ram: (typeof BLK_RAM)[number], puckz: number, d0: number, sflags: number, shotplayer: number, loadLines: Uint8Array) {
  const L = (offset: number) => bytesOf(word((ram.at + offset) & 0xffff), ram.bank)
  const W = (address: number) => word(address + s)
  const [gmode, shootoutmode, position, pnum] = [0x15d4, 0x1d81, 0x0f43, 0x12a3]
  const count = asm65([
    bytesOf('AD', word(puckz), 'C90800'),
    { branch: BPL, to: 'hit' },
    bytesOf('A5', d0, '290F00'),
    { branch: BNE, to: 'out' },
    { label: 'hit' },
    bytesOf('AD', word(sflags), '290010'),
    { branch: BEQ, to: 'out' },
    bytesOf('AD', W(gmode), '291000'),
    { branch: BNE, to: 'out' },
    bytesOf('AD', W(shootoutmode), '29FF00'),
    { branch: BNE, to: 'out' },
    bytesOf('B9', W(position)),
    { branch: BEQ, to: 'out' },
    // X: 1 for a visitor (Y $0C up); the shooter a player, of the other team (C from their cmp, plus X, odd).
    'DA A20000 C00C00',
    { branch: BCC, to: 'h' },
    'E8',
    { label: 'h' },
    bytesOf('AD', word(shotplayer), 'C91800'),
    { branch: BCS, to: 'x' },
    'C90C00 8A 690000 290100',
    { branch: BEQ, to: 'x' },
    // Their roster place's byte (the visitors' $1A on: adc #$19 with the carry set), at most 255; then their team's
    // word.
    bytesOf('B9', W(pnum), '29FF00 C91A00'),
    { branch: BCS, to: 'x' },
    'C00C00',
    { branch: BCC, to: 'v' },
    '691900',
    { label: 'v' },
    bytesOf('AA BF', L(0), '29FF00 C9FF00'),
    { branch: BCS, to: 'x' },
    bytesOf('1A E220 9F', L(0), 'C220 A20000 C00C00'),
    { branch: BCC, to: 't' },
    'E8 E8',
    { label: 't' },
    bytesOf('BF', L(BLK_TOTALS), '1A 9F', L(BLK_TOTALS)),
    { label: 'x' },
    'FA',
    { label: 'out' },
    bytesOf('AD', word(puckz), 'C90800 6B'),
  ])
  const clear = asm65([
    bytesOf('48 AD', W(shootoutmode), '29FF00'),
    { branch: BNE, to: 'go' },
    bytesOf('DA A90000 A2', word(BLK_SIZE - 2)),
    { label: 'loop' },
    bytesOf('9F', L(0), 'CA CA'),
    { branch: BPL, to: 'loop' },
    'FA',
    { label: 'go' },
    bytesOf('68 5C', loadLines),
  ])
  return { code: bytesOf(count, clear), clearAt: count.length }
}

function blockedShotsPlaces(rom: Uint8Array): Placed[] | null {
  const ram = blkRam(rom)
  if (!ram) return null
  const s = ram.shift
  // puckbody: lda puckz / cmp #8 / bpl .t2 / lda d0 / and #$F / beq .t2 / jmp .3 / .t2: jsl a2touchpuck; or the hack's jsl / nops.
  const plain = findCodeAll(rom, 'ad....c90800100aa5(..)290f00f0034c....22')
  const hooked = findCodeAll(rom, '22......eaea100aa5(..)290f00f0034c....22')
  // StartGame_go: lda #2 / sta a2 / jsl LoadTeamLines / pla / sta a2 / lda.l OptGoalie.
  const lines = findCodeAll(rom, 'a9020085..22......6885..af')
  // doshot: lda #sfssdir / trb sflags / sta pfalock,x / stx shotplayer / cpx puckc / beq / jmp / lda #1 / sta 1,s / lda #sf2shot / tsb sflags.
  // (Or, with the shot map in, its jsl in place of the lda / tsb: sflags from the trb.)
  const shots = [...findCodeAll(rom, 'a9....1c(....)9d....8e(....)ec....f0034c....a901008301a900100c(....)'), ...findCodeAll(rom, 'a9....1c(....)9d....8e(....)ec....f0034c....a90100830122......eaea').map((m) => ({ ...m, groups: [...m.groups, m.groups[0]] }))]
  if (plain.length + hooked.length !== 1 || lines.length !== 1 || shots.length !== 1) return null
  const [sflags, shotplayer, sflags2] = shots[0].groups
  if (sflags !== 0x15d8 + s || sflags2 !== sflags || shotplayer !== 0x0d29 + s) return null
  const found = plain[0] ?? hooked[0]
  const site = found.at
  const d0 = found.groups[0]
  const puckz = 0x0df9 + s
  const original = bytesOf('AD', word(puckz), 'C90800')
  if (plain.length === 1 && !same(rom, site, original)) return null
  const linesSite = lines[0].at + 5
  const probe = blkCode(s, ram, puckz, d0, sflags, shotplayer, new Uint8Array(3))
  let room: number
  let loadLines: Uint8Array
  if (hooked.length === 1) {
    room = loRomOffset(rom[site + 3], readU16(rom, site + 1))
    if (room < 0 || room + probe.code.length > rom.length) return null
    loadLines = rom.slice(room + probe.code.length - 3, room + probe.code.length)
  } else {
    room = farRoom(rom, site, original, probe.code.length)
    if (room < 0) return null
    loadLines = rom.slice(linesSite + 1, linesSite + 4)
  }
  const { code, clearAt } = blkCode(s, ram, puckz, d0, sflags, shotplayer, loadLines)
  return [
    { at: site, original, hacked: bytesOf('22', long(room), 'EAEA') },
    { at: linesSite, original: bytesOf('22', loadLines), hacked: bytesOf('22', long(room + clearAt)) },
    { at: room, original: unused(code.length), hacked: code },
  ]
}

// Game Stats gets a row more, "Blocked Shots": each team's total, as the game's single-number rows (kind $10, shown
// with penalties on or off), in the same places as the giveaways' row (statRowPlaces), so not with it.
// A single-number row's number is read at DisplayStats .t1xx (lda [a0] / clc / adc a2 / tay / lda $0000,y / sta d0 /
// jsl PushNumber / jmp .7), not at .5 as the giveaways' a/b row's are, so that read goes to the same code too. The
// first version (87d2c57) left it alone, so the row showed what low RAM held there: recognised, to be put in again.
function blockedShotsShownPlaces(rom: Uint8Array, first = false): Placed[] | null {
  const ram = blkRam(rom)
  const shown = gtShownEnv(rom)
  if (!ram || !shown) return null
  const totals = (ram.at + BLK_TOTALS) & 0xffff
  const places = statRowPlaces(rom, shown, BLK_ROW_NAME, ram.bank, totals, 4, bytesOf(word(0x10), word(totals), 'FFFF'))
  if (!places || first) return places
  const single = findCodeAll(rom, 'a7..1865..' + '........' + '85..22......4c....')
  if (single.length !== 1) return null
  return [...places, { at: single[0].at + 5, original: hexBytes('A8B90000'), hacked: places[0].hacked }]
}

// ------------------------------------------------- blocked shots in Player Stats
// A sort column more, "Blocks", each skater's row their name, G, A and Pts (the
// game's own row code, copied, as the other pages do) and their blocked shots
// (BLK), sorted by them. It goes after the giveaway and takeaway pages, if
// they are in, and before the time on ice page, if it is in, so in the
// original game's layout column 6 (8 with the giveaway pages) and the time on
// ice page one on; in McMarkis's 2 MB and SA-1 builds after the last page. It
// is chained on whatever the four Player Stats places call (the game's code,
// the time on ice page's, the giveaway pages' or McMarkis's): DrawStatsList_rows'
// jsl .3, SortPlayerStats' jsl AdvanceStringPtr, ComparePlayerStats' compare
// and DrawStatsList's header; its column is its own, those before it go on
// as before, and those after it (the time on ice page) are called with the
// column one less (statcolumn, d0 or A, put back after). PlayerStatsScreen_right's
// last column is one more, and the title before it gets its "]" (Penalties',
// Takeaways', or McMarkis's last, shortened as the giveaway pages shorten it).
// The block starts with a note of what the places held, so it comes out to
// them, and the other pages are found and changed with it taken out first.
const BLK_TITLES = ['[  Blocks   ', '[  Blocks  ]']
const BLK_HEADER = '  Player         G  A Pt   BLK'
const BLK_MAGIC = 'N4WB'
// The note: the mark, the row's and title's calls, the compare's 11 bytes and the header's 10, the last column, and the
// title given its "]": its place (3 bytes, $FFFFFF none) and its 12 letters. All but the mark inverted (eor $FF), so
// that the code kept in it is not found as the game's.
const BLK_NOTE = 4 + 4 + 4 + 11 + 10 + 1 + 3 + 12
const flipped = (bytes: Uint8Array) => bytes.map((byte) => byte ^ 0xff)

interface BlkSites {
  mc: boolean
  statcolumn: number
  rowSite: number
  titleSite: number
  cmpSite: number
  headerSite: number
  rightSite: number
}

function blkPageSites(rom: Uint8Array): BlkSites | null {
  const mc = only(rom, CLEAR_PLAYER_CHECKS) >= 0
  if (!mc && ownIceTime(rom)) return null
  const rows = findCodeAll(rom, 'ad(....)f00622......800422')
  if (rows.length !== 1) return null
  const statcolumn = rows[0].groups[0]
  const column = hexOf(Uint8Array.from(word(statcolumn)))
  const rights = findCodeAll(rom, 'ad' + column + 'c9..0030034c')
  const titles = findCodeAll(rom, 'a9..0085..a9....85..22......22......ae')
  const drawList = 'ad' + column + 'f0..a5..48a5..48'
  // McMarkis's: cmp #6 / bcc / jsl (their compare, or a chained one) / beq / jmp .7 / jmp .6. The game's: cmp #5 /
  // bne / jmp .t1x / jmp .6, or the time on ice or giveaway pages' jsl / bcs / jmp / nops.
  const compares = mc
    ? findCodeAll(rom, 'c90600900922......f0034c....4c....').map(({ at }) => ({ at: at + 5 }))
    : [...findCodeAll(rom, 'c90500d0034c....4c....'), ...findCodeAll(rom, '22......b0..4c....eaea')]
  const headers = mc
    ? findCodeAll(rom, drawList + '22......22......6885')
    : [...findCodeAll(rom, drawList + 'a9..0085..a9....85..22......6885'), ...findCodeAll(rom, drawList + '22......eaeaeaeaeaea22......6885')]
  if ([rights, titles, compares, headers].some((found) => found.length !== 1)) return null
  return { mc, statcolumn, rowSite: rows[0].at + 5, titleSite: titles[0].at + 10, cmpSite: compares[0].at, headerSite: headers[0].at + 11, rightSite: rights[0].at + 4 }
}

const callTarget = (rom: Uint8Array, at: number) => loRomOffset(rom[at + 3], readU16(rom, at + 1))

// The page's note, if it is in.
function blkPagesNote(rom: Uint8Array, sites: BlkSites): Uint8Array | null {
  if (rom[sites.rowSite] !== 0x22) return null
  const base = callTarget(rom, sites.rowSite) - BLK_NOTE
  return base >= 0 && same(rom, base, new TextEncoder().encode(BLK_MAGIC)) ? rom.slice(base, base + BLK_NOTE) : null
}

// The ROM without the blocked shots page's places (its block left), or the ROM itself if it is not in.
function withoutBlkPages(rom: Uint8Array): Uint8Array {
  const sites = blkPageSites(rom)
  const note = sites && blkPagesNote(rom, sites)
  if (!sites || !note) return rom
  const kept = flipped(note)
  const out = rom.slice()
  out.set(kept.subarray(4, 8), sites.rowSite)
  out.set(kept.subarray(8, 12), sites.titleSite)
  out.set(kept.subarray(12, 23), sites.cmpSite)
  out.set(kept.subarray(23, 33), sites.headerSite)
  out[sites.rightSite] = kept[33]
  const titleAt = kept[34] | (kept[35] << 8) | (kept[36] << 16)
  if (titleAt !== 0xffffff) out.set(kept.subarray(37, 49), titleAt)
  return out
}

function blkPagePlaces(rom: Uint8Array): Placed[] | null {
  const sites = blkPageSites(rom)
  const ram = blkRam(rom)
  if (!sites || !ram) return null
  const note = blkPagesNote(rom, sites)
  const base = note ? callTarget(rom, sites.rowSite) - BLK_NOTE : -1
  // The ROM as it is without the page: what the places hold then is what it chains on.
  const plain = note ? withoutBlkPages(rom) : rom
  const { mc, statcolumn, rowSite, titleSite, cmpSite, headerSite, rightSite } = sites
  const text = (s: string) => new TextEncoder().encode(s)
  const last = plain[rightSite]
  // Its column, whether a page comes after it, the title given its "]" and its new letters, and the game's row code.
  let column: number
  let after = false
  let titleAt = -1
  let title = new Uint8Array(12)
  let head: Uint8Array
  let tail: Uint8Array
  let a1: number
  let headerPrefix: Uint8Array
  // The original game's layout: its compare's ending and its header, and statstemp.
  let gameCmp: { bcs: number; eight: number; statstemp: Uint8Array } | null = null
  let gameHeader: { bank: number; address: number } | null = null
  if (mc) {
    const env = mcPageEnv(plain)
    if (!env) return null
    column = env.last + 1
    a1 = env.a1
    headerPrefix = hexBytes('23009F0109')
    // The giveaway pages, in: their row code (lda statcolumn / cmp #first / bcs / jml McMarkis's) and their
    // Takeaways title.
    let row = callTarget(plain, rowSite)
    const pages = row >= MC_NOTE && same(plain, row, bytesOf('AD', word(statcolumn), 'C9')) && plain[row + 6] === 0xb0 && plain[row + 8] === 0x5c
    if (pages) {
      const takeaways = findCodeAll(plain, '0e00' + hexOf(text('[Takeaways  ')))
      if (takeaways.length !== 1) return null
      titleAt = takeaways[0].at + 2
      title = text('[Takeaways ]')
      row = callTarget(plain, row + 8)
    } else {
      const titles = findCodeAll(plain, 'a9(..)0085..a9(....)85..22......22......ae')[0]
      const lastTitle = loRomOffset(titles.groups[0], titles.groups[1]) + 14 * env.last
      if (lastTitle < 0 || readU16(plain, lastTitle) !== 14) return null
      const shortened = MC_LAST_TITLES[new TextDecoder().decode(plain.slice(lastTitle + 2, lastTitle + 14))]
      if (!shortened) return null
      titleAt = lastTitle + 2
      title = text(shortened)
    }
    // Their .3: lda statcolumn / cmp #6 / bcc / jml their rows, then the game's row.
    if (row < 0 || !same(plain, row, bytesOf('AD', word(statcolumn), 'C90600 9004 5C'))) return null
    const game = row + 12
    if (!same(plain, game, hexBytes('5AA5A948A9FFFF22'))) return null
    head = plain.slice(game, game + 171)
    tail = plain.slice(game + 247, game + 259)
  } else {
    // The giveaway pages, in: the ROM without them (the time on ice page as its own hack has it, if it is in).
    const pages = giveawayPagesIn(plain)
    let pre = plain
    if (pages) {
      pre = plain.slice()
      for (const place of pages.places) if (place.original) pre.set(place.original, place.at)
    }
    const parts = statPageParts(pre)
    if (!parts || parts.rightSite !== rightSite) return null
    if (pages ? last !== 7 && last !== 8 : last !== 5 && last !== 6) return null
    after = pages ? last === 8 : last === 6
    column = pages ? 8 : 6
    if (!after) titleAt = pages ? (pages.toiToggle[1]?.at ?? 11) - 11 : parts.penaltiesEnd - 11
    if (titleAt >= 0) title = bytesOf(plain.slice(titleAt, titleAt + 11), text(']'))
    ;({ head, tail, a1, headerPrefix } = parts)
    gameCmp = { bcs: parts.bcs, eight: parts.eight, statstemp: parts.statstemp }
    gameHeader = { bank: parts.headerBank, address: parts.headerAddress }
  }
  // The title given its "]" ends in a space (McMarkis's are checked by their letters above).
  if (!mc && titleAt >= 0 && plain[titleAt + 11] !== 0x20) return null
  const setPal = head.slice(8, 11), printx = head.slice(15, 17), toStatsPage = head.slice(24, 27), d0 = head[18], pushWrap = head.slice(164, 167)
  const d1 = 0xa9
  if (head[163] !== 0x22 || head[167] !== 0x22 || tail[0] !== 0xa9 || tail[11] !== 0x6b) return null
  const sc = word(statcolumn)
  const call = (site: number) => plain.slice(site + 1, site + 4)
  const cmpPlain = !mc && plain[cmpSite] === 0xc9
  const headerPlain = !mc && plain[headerSite] === 0xa9
  if (after && (cmpPlain || headerPlain)) return null
  const blk = bytesOf(word(ram.at & 0xffff), ram.bank)
  // The page's column, or before it (on to what was there); with a page after it, past it (that one called with the
  // column one less, put back after).
  const choose = (dec: Uint8Array, inc: Uint8Array, previous: Uint8Array): Asm65 =>
    after ? [{ branch: BCC, to: 'p' }, { branch: BEQ, to: 'o' }, dec, bytesOf('22', previous), inc, '6B', { label: 'p' }] : [{ branch: BEQ, to: 'o' }]
  const row = asm65([
    bytesOf('AD', sc, 'C9', word(column)),
    ...choose(bytesOf('CE', sc), bytesOf('EE', sc), call(rowSite)),
    bytesOf('5C', call(rowSite)),
    { label: 'o' },
    head,
    bytesOf('A9', word(column), '22', setPal, 'A91D00 8D', printx, 'DA BF', blk, '29FF00 85', d0, 'FA A90200 85', d1, '22', pushWrap, '22', toStatsPage),
    tail,
  ])
  const titleCode = (titleText: number) =>
    asm65([
      bytesOf('A5', d0, 'C9', word(column)),
      ...choose(bytesOf('C6', d0), bytesOf('E6', d0), call(titleSite)),
      bytesOf('5C', call(titleSite)),
      { label: 'o' },
      bytesOf('A9', word(loRomAddress(titleText)), '85', a1, 'A9', loRomBank(titleText, 0x80), '00 85', a1 + 2, '6B'),
    ])
  // The later player's count more than the earlier's: swap (X and Y the two, X kept).
  const counts = bytesOf('DA BF', blk, '29FF00 85', d0, 'BB BF', blk, '29FF00 FA C5', d0)
  const compare = mc
    ? asm65([
        bytesOf('C9', word(column)),
        { branch: BEQ, to: 'o' },
        bytesOf('5C', call(cmpSite)),
        { label: 'o' },
        counts,
        { branch: BEQ, to: 'z' },
        { branch: BCC, to: 'z' },
        'A90100 6B',
        { label: 'z' },
        'A90000 6B',
      ])
    : asm65([
        bytesOf('C9', word(column)),
        ...(after ? ([{ branch: BCC, to: 'p' }, { branch: BEQ, to: 'o' }, '3A', { label: 'p' }] as Asm65) : ([{ branch: BEQ, to: 'o' }] as Asm65)),
        // On to what was there: the game's (cmp #5: sec, its own compare; else no swap), or the pages' code.
        ...(cmpPlain ? (['C90500', { branch: BNE, to: 'n' }, '38 6B', { label: 'n' }, bytesOf('9C', gameCmp!.statstemp, '18 6B')] as Asm65) : [bytesOf('5C', call(cmpSite))]),
        { label: 'o' },
        counts,
        { branch: BEQ, to: 'z' },
        { branch: BCC, to: 'z' },
        bytesOf('A90100 8D', gameCmp!.statstemp, '18 6B'),
        { label: 'z' },
        bytesOf('9C', gameCmp!.statstemp, '18 6B'),
      ])
  const ours = (at: number) => bytesOf('A9', loRomBank(at, 0x80), '00 85', a1 + 2, 'A9', word(loRomAddress(at)), '85', a1)
  const headerCode = (headerText: number) =>
    mc
      ? asm65([bytesOf('22', call(headerSite), 'AD', sc, 'C9', word(column)), { branch: BNE, to: 'r' }, ours(headerText), { label: 'r' }, '6B'])
      : asm65([
          bytesOf('AD', sc, 'C9', word(column)),
          ...choose(bytesOf('CE', sc), bytesOf('EE', sc), call(headerSite)),
          headerPlain ? bytesOf('A9', gameHeader!.bank, '00 85', a1 + 2, 'A9', word(gameHeader!.address), '85', a1, '6B') : bytesOf('5C', call(headerSite)),
          { label: 'o' },
          ours(headerText),
          '6B',
        ])
  const noteBytes = bytesOf(
    text(BLK_MAGIC),
    flipped(
      bytesOf(
        plain.slice(rowSite, rowSite + 4),
        plain.slice(titleSite, titleSite + 4),
        plain.slice(cmpSite, cmpSite + 11),
        plain.slice(headerSite, headerSite + 10),
        last,
        titleAt >= 0 ? [titleAt & 0xff, (titleAt >> 8) & 0xff, titleAt >> 16] : [0xff, 0xff, 0xff],
        // (None: $FF, which the inverting makes 0, so that the block holds no run of $FF taken for free room.)
        titleAt >= 0 ? plain.slice(titleAt, titleAt + 12) : unused(12),
      ),
    ),
  )
  const build = (room: number) => {
    const at = { row: room + BLK_NOTE, title: 0, compare: 0, header: 0, titleText: 0, headerText: 0 }
    at.title = at.row + row.length
    at.compare = at.title + titleCode(room).length
    at.header = at.compare + compare.length
    at.titleText = at.header + headerCode(room).length
    at.headerText = at.titleText + 14
    const block = bytesOf(noteBytes, row, titleCode(at.titleText), compare, headerCode(at.headerText), word(14), text(BLK_TITLES[after ? 1 : 0]), headerPrefix, text(BLK_HEADER))
    return { block, at }
  }
  let room = base
  if (room < 0) {
    const length = build(0).block.length
    for (const bank of [0x9b, 0x80, 0xa0, loRomBank(rowSite, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < plain.length) room = roomInBank(plain, start, length)
      if (room >= 0) break
    }
    if (room < 0) return null
  }
  const { block, at } = build(room)
  const jsl = (to: number) => bytesOf('22', long(to))
  const place = (site: number, hacked: Uint8Array): Placed => ({ at: site, original: plain.slice(site, site + hacked.length), hacked })
  return [
    place(rowSite, jsl(at.row)),
    place(titleSite, jsl(at.title)),
    place(cmpSite, mc ? jsl(at.compare) : bytesOf(jsl(at.compare), 'B0', gameCmp!.bcs, '4C', word(gameCmp!.eight), 'EAEA')),
    place(headerSite, mc ? jsl(at.header) : bytesOf(jsl(at.header), 'EAEAEAEAEAEA')),
    place(rightSite, Uint8Array.of(last + 1)),
    ...(titleAt >= 0 ? [place(titleAt, title)] : []),
    { at: room, original: unused(block.length), hacked: block },
  ]
}

// ------------------------------------------------------------ NHL shootout
// As on the Genesis (hacks.ts, nhlShootout): three rounds, then sudden death,
// over as soon as one team cannot catch up. The SNES's visitors shoot first.
// PlayShootout's loop: stz shootoutdecider becomes inc (so ShootoutWonBy, where
// every attempt ends, judges each one); the decider set after the visitors'
// turn (lda round / cmp #5 / bmi / lda #1 / sta decider) becomes jsl to the
// rule / bcs to the loop's end / nops; the round's end (lda round / cmp #6 /
// bmi .loop / lda tmscore / cmp tmscore+2 / beq .loop, after inc round) becomes
// jsl / bcs to the end / bra .loop / nops. ShootoutWonBy's "scores differ"
// (lda tmscore / sec / sbc tmscore+2) becomes jsl / nops, so "<team> Wins!"
// shows after the shot that settles it. The rule, after the visitors' shot in
// round r (3 or less): over when they lead by more than the home team's shots
// left (4 - r) or trail by more than their own (3 - r); after the home team's,
// when either leads by more than 3 - r (any lead past round 3). One piece of
// code: +0 ShootoutWonBy's entry (BA_Team says who shot), +10 the visitors',
// +12 the round's end (round - 1, as it is already counted on).
function nhlShootoutPlaces(rom: Uint8Array): Placed[] | null {
  // The loop: stz decider / visitors' turn / decider after round 5 / home turn / inc round / round end; or the hack's.
  const plain = findCodeAll(rom, '9c(....)a90200(..)(..)64(..)22......ad(....)c905003006a901008d....64..a9020085..22......22......ee(....)ad....c9060030caad(....)cd(....)f0c29c')
  const hooked = findCodeAll(rom, 'ee(....)a90200(..)(..)64(..)22......22(......)b02aeaeaeaeaeaeaeaea64..a9020085..22......22......ee(....)22......b00a80caeaeaeaeaeaeaeaea9c')
  if (plain.length + hooked.length !== 1) return null
  const isIn = hooked.length === 1
  const at = (plain[0] ?? hooked[0]).at
  const decider = (plain[0] ?? hooked[0]).groups[0]
  const round = isIn ? hooked[0].groups[5] : plain[0].groups[4]
  // The visitors' turn's jsl calls 10 bytes into the code.
  const codeAt = isIn ? loRomOffset(rom[at + 17], readU16(rom, at + 15)) - 10 : -1
  const score = isIn ? readU16(rom, codeAt + 29) : plain[0].groups[6]
  if (!isIn && plain[0].groups[7] !== score + 2) return null
  // ShootoutWonBy: lda decider / bne / jmp .3 / lda tmscore / sec / sbc tmscore+2 / bne / jmp; or the hack's jsl / nops.
  const deciderHex = hexOf(Uint8Array.from(word(decider)))
  const wonPlain = findCodeAll(rom, 'ad' + deciderHex + 'd0034c....ad' + hexOf(Uint8Array.from(word(score))) + '38ed....d0034c')
  const wonHooked = findCodeAll(rom, 'ad' + deciderHex + 'd0034c....22......eaeaead0034c')
  if (wonPlain.length + wonHooked.length !== 1) return null
  const wonSite = (wonPlain[0] ?? wonHooked[0]).at + 8
  // BA_Team: the turn's lda a2 / beq / lda #2 / sta BA_Team.
  const teams = findCodeAll(rom, '9c(....)a5..f006a902008d(....)22')
  const team = teams.find(({ groups }) => groups[0] === groups[1])?.groups[0]
  if (team === undefined) return null
  const r = word(round), s = word(score), s2 = word(score + 2)
  const code = asm65([
    // +0 ShootoutWonBy: the visitors (BA_Team 2) or the home team, this round.
    bytesOf('AD', word(team)), { branch: BNE, to: 'away' }, bytesOf('AD', r), { branch: BRA, to: 'full' },
    // +10 the visitors' turn; +12 the round's end, the round already counted on.
    { branch: BRA, to: 'away' }, bytesOf('AD', r, '3A'), { branch: BRA, to: 'full' },
    { label: 'away' },
    bytesOf('A90300 38 ED', r), { branch: BMI, to: 'no2' },
    bytesOf('48 AD', s, '38 ED', s2, '48 38 E303'), { branch: BEQ, to: 'a2' }, { branch: BPL, to: 'yes' },
    { label: 'a2' }, bytesOf('A90000 38 E301 38 E303 3A'), { branch: BEQ, to: 'no' }, { branch: BMI, to: 'no' }, { branch: BRA, to: 'yes' },
    { label: 'full' },
    bytesOf('49FFFF 1A 18 690300'), { branch: BPL, to: 'ok' }, bytesOf('A90000'),
    { label: 'ok' },
    bytesOf('48 AD', s, '38 ED', s2, '48 38 E303'), { branch: BEQ, to: 'f2' }, { branch: BPL, to: 'yes' },
    { label: 'f2' }, bytesOf('A90000 38 E301 38 E303'), { branch: BEQ, to: 'no' }, { branch: BMI, to: 'no' },
    { label: 'yes' }, bytesOf('68 68 A90100 38 6B'),
    { label: 'no' }, bytesOf('68 68'),
    { label: 'no2' }, bytesOf('A90000 18 6B'),
  ])
  const original = {
    start: bytesOf('9C', word(decider)),
    away: bytesOf('AD', r, 'C90500 3006 A90100 8D', word(decider)),
    end: bytesOf('AD', r, 'C90600 30CA AD', s, 'CD', s2, 'F0C2'),
    won: bytesOf('AD', s, '38 ED', s2),
  }
  const room = isIn ? codeAt : (() => {
    for (const bank of [0x9b, 0x80, loRomBank(at, 0x80)]) {
      const start = (bank & 0x7f) << 15
      const found = start < rom.length ? roomInBank(rom, start, code.length) : -1
      if (found >= 0) return found
    }
    return -1
  })()
  if (room < 0) return null
  const call = (offset: number) => bytesOf('22', long(room + offset))
  return [
    { at, original: original.start, hacked: bytesOf('EE', word(decider)) },
    { at: at + 14, original: original.away, hacked: bytesOf(call(10), 'B02A EAEAEAEAEAEAEAEA') },
    { at: at + 46, original: original.end, hacked: bytesOf(call(12), 'B00A 80CA EAEAEAEAEAEAEAEA') },
    { at: wonSite, original: original.won, hacked: bytesOf(call(0), 'EAEAEA') },
    { at: room, original: unused(code.length), hacked: code },
  ]
}

// ---------------------------------------------------------------- choppy ice
// As on the Genesis (hacks.ts, choppyIce): the puck slows a little more as the
// period goes on, up to a quarter more by its end, fresh again each period.
// updateplayers' .1xx multiplies Xvel and Yvel by the friction factor in d2
// (out of 256; the gliding puck's is $FF at the usual timestep). Its ldx Xvel,y /
// lda d2 becomes jsl / nop to code that, for the puck (Y = $1C), takes one off d2
// on L of every 16 updates (L the quarters of the period gone, 0 to 4, from
// PerTimeTotal and gameclock), chosen by bits 8-11 of the puck's X fraction (its
// low bits step by 16, so they never change: Match Viewer found the first
// version, which used them, doubled the friction from the first quarter),
// then does the ldx / lda. So by the period's end one update in four has $FE,
// a quarter more friction on average (Match Viewer's reading of the code).
function choppyIcePlaces(rom: Uint8Array): Placed[] | null {
  // .1xx: ldx Xvel,y / lda d2 / jsl Mul16x8HiXS / sta Xvel,y / the same for Y / tyx / .10 ... clc / adc Xfrac,x;
  // or the hack's jsl / nop in place of the first ldx / lda.
  const tail = '22......99....be....a5..22......99....bbad....85..bd....f0..aaa5..22......a6..a5..187d(....)'
  const plain = findCodeAll(rom, 'be(....)a5(..)' + tail)
  const hooked = findCodeAll(rom, '22(......)ea' + tail)
  if (plain.length + hooked.length !== 1) return null
  const site = (plain[0] ?? hooked[0]).at
  const codeAt = plain.length ? -1 : loRomOffset(rom[site + 3], readU16(rom, site + 1))
  // The hack's code ends ldx Xvel,y / lda d2 / rtl, 6 bytes from its end, which says what they were.
  const xvel = plain.length ? plain[0].groups[0] : readU16(rom, codeAt + CHOPPY_LENGTH - 5)
  const d2 = plain.length ? plain[0].groups[1] : rom[codeAt + CHOPPY_LENGTH - 2]
  const xfrac = (plain[0] ?? hooked[0]).groups[plain.length ? 2 : 1]
  // GetPeriodTimeRemaining: lda gsp / xba / and #$FF00 / asl x6 / ora PerTimeTotal / sec / sbc gameclock.
  const clocks = findCodeAll(rom, 'ad....eb2900ff0a0a0a0a0a0a0d(....)38ed(....)')
  if (clocks.length !== 1) return null
  const [total, clock] = clocks[0].groups
  const code = asm65([
    bytesOf('C01C00'), { branch: BNE, to: 'plain' },
    bytesOf('AD', word(total)), { branch: BEQ, to: 'plain' },
    bytesOf('38 AD', word(total), 'ED', word(clock)), { branch: BMI, to: 'plain' }, { branch: BEQ, to: 'plain' },
    bytesOf('0A 0A A20000'),
    { label: 'loop' },
    bytesOf('CD', word(total)), { branch: BCC, to: 'done' },
    bytesOf('ED', word(total), 'E8 E00400'), { branch: BCC, to: 'loop' },
    { label: 'done' },
    // Bits 8-11 of the X fraction: its low bits only ever step by 16 (velstep is the frame time x 16), so they stay put.
    bytesOf('8A 48 B9', word(xfrac + 1), '290F00 C301 68'), { branch: BCS, to: 'plain' },
    bytesOf('A5', d2, '3A 85', d2),
    { label: 'plain' },
    bytesOf('BE', word(xvel), 'A5', d2, '6B'),
  ])
  if (code.length !== CHOPPY_LENGTH) return null
  return withFarCode(rom, site, bytesOf('BE', word(xvel), 'A5', d2), 1, code)
}
const CHOPPY_LENGTH = 64

// ------------------------------------------------------------ skating and the puck
// Stopping and turning, as on the Genesis (hacks.ts, turnRate): stopna, the slowing of a skater who stops or reverses
// (from dostop, noturn0 and goalieacc), takes ($70 + legstr) x timestep off each axis of the speed: lda #$0070 / clc /
// adc legstr,x / ldx timestep / jsl Mul8U / sta r2 / plx. The $70 becomes the number wanted (the Genesis takes a flat
// 150 a frame). Mul8U multiplies 8 bits, so the number plus a goalie's doubled leg strength (up to 30) stays under 256.
export const SNES_TURN_RATE_ORIGINAL = 0x70
const STOP_SITE = 'a9....187d....ae....22......85..fa'
function turnRatePlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const found = only(rom, STOP_SITE)
  if (found < 0) return null
  const now = readU16(rom, found + 1)
  const [least, most] = SNES_AMOUNT_RANGES.turnRate
  if (now !== SNES_TURN_RATE_ORIGINAL && (now < least || now > most)) return null
  // Turned on without a number (as when every hack is chosen): the Genesis's 150, unless the ROM has its own already.
  const value = amount !== undefined && amount !== SNES_AMOUNT_OFF.turnRate ? amount : now !== SNES_TURN_RATE_ORIGINAL ? now : 150
  return [{ at: found + 1, original: bytesOf(word(SNES_TURN_RATE_ORIGINAL)), hacked: bytesOf(word(value)), amount: value }]
}

// The line change box time, as on the Genesis (hacks.ts, lineBoxSeconds): puckfaceoff gives a pad's team a timer in
// frames when its faceoff line change box opens, lda #$0168 / sta temp2,y (visitors, 6 s) then bra, and lda #$0258 /
// sta temp1,y (home, 10 s), each followed by txa / lsr / sta temp4 or temp3; it counts down by d7 (frames gone by) and
// at zero, the box still open, takes the first row (stz d2 / jsl lcfound). The faceoff waits for both. The same code,
// 13 bytes apart, in every build (the original, the 2 MB, SA-1 and 60 fps builds, NHLPA '93). The home timer runs
// twice as fast: pucknorm_move, which puckfaceoff calls every frame, counts down the same word, temp1 of the puck, for
// its own every-5-frames wait, so the original home box lasts 300 frames (5 s) and the visitors' 360 (6 s) (Match
// Viewer, in the game, 2026-11-30). 1 to 10 seconds sets home to N x 120 and the visitors to N x 60; off is the
// original pair.
const LINE_BOX_SITE = 'a9....99....8a4a99....80..a9....99....8a4a99'
const LINE_BOX_HOME = 13
const SNES_LINE_BOX = { away: 0x168, home: 0x258 }
function lineBoxPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const found = only(rom, LINE_BOX_SITE)
  if (found < 0) return null
  const [away, home] = [readU16(rom, found + 1), readU16(rom, found + LINE_BOX_HOME + 1)]
  const isOriginal = away === SNES_LINE_BOX.away && home === SNES_LINE_BOX.home
  const [least, most] = SNES_AMOUNT_RANGES.lineBoxSeconds
  const now = away / 60
  if (!isOriginal && (home !== away * 2 || !Number.isInteger(now) || now < Math.max(least, 1) || now > most)) return null
  // Turned on without a number (as when every hack is chosen): the ROM's, else 5 (a league's choice, 2026-11-30).
  const value = amount || (isOriginal ? 5 : now)
  if (value < 1 || value > most) return null
  return [
    { at: found + 1, original: bytesOf(word(SNES_LINE_BOX.away)), hacked: bytesOf(word(value * 60)), amount: value },
    { at: found + LINE_BOX_HOME + 1, original: bytesOf(word(SNES_LINE_BOX.home)), hacked: bytesOf(word(value * 120)) },
  ]
}

// Line changes Off plays Sc1, as on the Genesis (hacks.ts, offPlaysSc1): LoadTeamLines copies the team's lines 2-8 and,
// only when OptLine is 0 (On), leaves line 1 (NLC) out; with Off or Auto it plays NLC. Its lda.l OptLine / bne becomes
// lda.l OptLine / bra, so it copies as with On, and Off plays Sc1 (Match Viewer, 2026-11-30: retail and SA-1 played,
// and a 2 MB copy whose NLC differs from Sc1). With the NLC line when no line is chosen in, the lda.l is its jsl
// (to code that starts phx / ldx a2 / lda #0 / sta.l), and the bne after it stays.
const OFF_SC1_SITES = ['afc634....33', '22......' + '..33']
function offPlaysSc1Places(rom: Uint8Array): Placed[] | null {
  const found = OFF_SC1_SITES.flatMap((pattern) => findCodeAll(rom, pattern)).filter(({ at }) => {
    if (rom[at + 4] !== 0xd0 && rom[at + 4] !== 0x80) return false
    if (rom[at] === 0xaf) return true
    const code = farTarget(rom, at)
    return code >= 0 && same(rom, code, hexBytes('daa691a900009f'))
  })
  if (found.length !== 1) return null
  return [{ at: found[0].at + 4, original: hexBytes('d0'), hacked: hexBytes('80') }]
}

// Shootout shooters from Sc1, as on the Genesis (hacks.ts, shootoutSc1). homeshooters and awayshooters (the goalie and
// the skaters, a byte each) are filled only by InitShooters, called only by PlayShootout (Shootout mode, and NOSE4Web's
// season shootout), from the team's record in ROM: lda #bank / sta a1+2 / lda tmdata,y / sta a1 / ldy #$0C / clc / adc
// [a1],y / sta a1, then 8 bytes. The word at +$0C is where the record's lines start (line 1, NLC); the one at +6 is
// where line 2, Sc1, does, as LoadTeamLines reads it. So ldy #$0C becomes ldy #6. The three-round shootout and The
// injured sit out read the lists, not the lines.
const SHOOTOUT_LIST = 'a4..a9..0085..b9....85..a0..001877..85..a9070085..e220a7..87'
const SHOOTOUT_LIST_LINE = 13
function shootoutSc1Places(rom: Uint8Array): Placed[] | null {
  const found = findCodeAll(rom, SHOOTOUT_LIST)
  return found.length === 1 ? [{ at: found[0].at + SHOOTOUT_LIST_LINE, original: hexBytes('0c'), hacked: hexBytes('06') }] : null
}

// The shooter list in a ROM with fewer skaters (Match Viewer's bot games, 2026-12-16; the Genesis's in hacks.ts,
// FEWER_SHOOTERS_CODE): InitShooters copies the line's 8 bytes (G, LD, RD, LW, C, RW, ...), and a round's shooter is
// its byte less one (rounds 1-5: LD to RW), so an empty place gave shooter -1, and a 1 on 1 shootout sent the goalies
// out to shoot. A part of the season shootout, as that is where fewer-skater ROMs reach a shootout. The loop's end,
// dec d0 / bpl .loop / rtl, becomes jsl / rtl to code that does the rest of the loop itself, then moves the skaters
// (bytes 1-5) that are there to the front and repeats them over the rest (1 on 1: the centre every time; 3 on 3: RD,
// LW, C, RD, LW):
//   .loop dec d0 / bmi .done / sep #$20 / lda [a1] / sta [a3] / rep #$20 / inc a1 / inc a3 / bra .loop /
//   .done phx / lda a3 / sec / sbc #8 / sta a3 / sep #$20 / ldy #1 / ldx #1 / .c lda [a3],y / beq .n /
//   phy / txy / sta [a3],y / ply / inx / .n iny / cpy #6 / bcc .c / cpx #1 / beq .x / txy / ldx #1 / .f cpy #6 / bcs .x /
//   phy / txy / lda [a3],y / ply / sta [a3],y / inx / iny / bra .f / .x rep #$20 / plx / rtl
// With every skater there (five-skater ROMs) the list stays as it was.
function shooterListPlaces(rom: Uint8Array): Placed[] | null {
  // The loop's end as the game has it, or with the jsl.
  const found = findCodeAll(rom, SHOOTOUT_LIST + '..c220e6..e6..' + '..........').filter(({ at }) =>
    rom[at + 37] === 0x22 ? rom[at + 41] === 0x6b : same(rom, at + 37, bytesOf('C6', rom[at + 24], '10 F0 6B')))
  if (found.length !== 1) return null
  const at = found[0].at
  const d0 = rom[at + 24]
  const a1 = rom[at + 28]
  const a3 = rom[at + 30]
  if (rom[at + 34] !== a1 || rom[at + 36] !== a3) return null
  const code = asm65([
    { label: 'loop' },
    bytesOf('C6', d0),
    { branch: BMI, to: 'done' },
    bytesOf('E2 20 A7', a1, '87', a3, 'C2 20 E6', a1, 'E6', a3),
    { branch: BRA, to: 'loop' },
    { label: 'done' },
    bytesOf('DA A5', a3, '38 E9 0800 85', a3, 'E2 20 A0 0100 A2 0100'),
    { label: 'c' },
    bytesOf('B7', a3),
    { branch: BEQ, to: 'n' },
    bytesOf('5A 9B 97', a3, '7A E8'),
    { label: 'n' },
    'C8 C0 0600',
    { branch: BCC, to: 'c' },
    'E0 0100',
    { branch: BEQ, to: 'x' },
    '9B A2 0100',
    { label: 'f' },
    'C0 0600',
    { branch: BCS, to: 'x' },
    bytesOf('5A 9B B7', a3, '7A 97', a3, 'E8 C8'),
    { branch: BRA, to: 'f' },
    { label: 'x' },
    'C2 20 FA 6B',
  ])
  const placed = withFarCode(rom, at + 37, bytesOf('C6', d0, '10 F0 6B'), 1, code)
  if (!placed) return null
  // jsl, then rtl where the loop's rtl was.
  const hacked = placed[0].hacked.slice()
  hacked[4] = 0x6b
  return [{ ...placed[0], hacked }, placed[1]]
}

// Playoffs start in round 2, as on the Genesis (hacks.ts, playoffsRound2): NewPO's lda #0 / sta.l playoffRoundIdx
// becomes lda #1. MakeTree, GetShifter, FigureJoy, ResolveGames, the password, the playoff screen, InitScores and the
// ticker all go by playoffRoundIdx, as on the Genesis, and need the same draws, each of 8 teams twice side by side
// (menuteams.ts). NewPO takes the first of Team 1's two places, and whichever bit of WinBits is read, the pair's team
// goes on. Opening2 sets the round back to 0, so nothing is left for a regular-season game.
function playoffsRound2Places(rom: Uint8Array): Placed[] | null {
  const place = snesRound2Place(rom)
  return place && [{ at: place.at, original: Uint8Array.from(place.off), hacked: Uint8Array.from(place.on) }]
}

// The NLC line when no line is chosen, as on the Genesis (hacks.ts, nlcDefault), Match Viewer's SNES patch
// (2026-11-30, played on the three builds): with line changes On, a pad team's faceoff line change box that times out
// at even strength (tmap equal) puts the team's NLC line on (the team record's line 1, at its offset word +$0C, which
// LoadTeamLines leaves out with On), shown as "NLC" in the closed box and the faceoff window. tmline stays 0 and a word
// for each team marks NLC: free RAM Match Viewer found unused through whole games, $7E:EFF0 (LoROM) or $40:A000 (SA-1;
// puckfaceoff2 writes over all of tmflags at each faceoff, so it cannot be a tmflags bit). The hooks:
// - puckfaceoff's time-out, stz d2 / jsl lcfound: jsl TimeOut, which at even strength does row A, then line 0 and
//   the flag, and setpersonel.
// - lcfound's sta tmline,y / lda #$FFFF: any line set clears the flag.
// - SetPlList's lda tmline,y / asl x3 / sta d0 / adc a1 / sta a1: with the flag, the record's NLC line.
// - getlinee's lda d0 / asl x3 / adc a1 / sta a1 (the energy bar): line 7 is NLC.
// - SetLCmode2's closed row, lda tmline,y / sta d0, and puckfaceoff2's names (inc printx / dec printy): line 7 shown
//   for a team on NLC.
// - LoadTeamLines' lda.l OptLine: clears the team's flag at the start of each game.
// - linelist's three readers (lda #bank / sta a1+2 / lda #list / sta a1): a copy with "NLC" as the 8th name.
// Each build's code is at its own addresses, so the hack is offered only on the three Match Viewer made it for (and
// ROMs with the same code there), each known by the original bytes at every hook. The code goes in unused room, as
// the other hacks' does; MV put it at $9B:FC00 (the original game) and $BF:F000 (2 MB, SA-1).
interface NlcBuild {
  timeOut: number
  lcStore: number
  plList: number
  getLinee: number
  closed: number
  foNames: number
  loadLines: number
  reads: number[]
  // linelist, where the original game has it.
  list: number
  lcfound: number
  setPersonel: number
  // The low variables' shift ($6000 in BW-RAM on SA-1), OptLine and the flag words.
  low: number
  optLine: number
  flag: number
}
const NLC_BUILDS: NlcBuild[] = [
  // The original game (and the ROMs built on it: Classic, the 2-on-2 and pond hockey builds).
  { timeOut: 0x9fb5c1, lcStore: 0x9fe02e, plList: 0x9fd5bd, getLinee: 0x9fdf3a, closed: 0x9fd392, foNames: 0x9fadf9, loadLines: 0x9b9377, reads: [0x9fae02, 0x9fae20, 0x9fd3c0], list: 0x80d6be, lcfound: 0x9fe001, setPersonel: 0x9fd407, low: 0, optLine: 0x7e34c6, flag: 0x7eeff0 },
  // McMarkis's 2 MB LoROM build.
  { timeOut: 0x9fb5e7, lcStore: 0x9fe070, plList: 0x9fd5ff, getLinee: 0x9fdf7c, closed: 0x9fd3d4, foNames: 0x9fae1f, loadLines: 0x9b938a, reads: [0x9fae28, 0x9fae46, 0x9fd402], list: 0x80d6c6, lcfound: 0x9fe043, setPersonel: 0x9fd449, low: 0, optLine: 0x7e34c6, flag: 0x7eeff0 },
  // The SA-1 builds (and the 32-team and World Cup ROMs built on them).
  { timeOut: 0x9fb661, lcStore: 0x9fe142, plList: 0x9fd6d1, getLinee: 0x9fe04e, closed: 0x9fd4a6, foNames: 0x9fae99, loadLines: 0x9b92c5, reads: [0x9faea2, 0x9faec0, 0x9fd4d4], list: 0x80d86c, lcfound: 0x9fe115, setPersonel: 0x9fd51b, low: 0x6000, optLine: 0x4034c6, flag: 0x40a000 },
]
// The direct page the patched routines use: a1, a2, d0, d1.
const NLC_A1 = 0x8d
const NLC_A2 = 0x91
const NLC_D0 = 0xa5
const NLC_D1 = 0xa9
const NLC_LIST_ENTRY = 5
const snesOffset = (address: number) => loRomOffset((address >> 16) & 0xff, address & 0xffff)
const snesAddress = (offset: number) => (loRomBank(offset, 0x80) << 16) | loRomAddress(offset)

// The code, for its place `at` (a ROM offset) and the eight names (3 characters each): the routines in Match Viewer's
// order (TimeOut, LcStore, PlList, GetLinee, Closed, FoNames, LoadLines), then the list. Returns the code and where
// each routine starts in it.
function nlcCode(b: NlcBuild, at: number, names: string[], teamBank: number) {
  const low = (address: number) => word(address + b.low)
  const [tmap, tmline, tmdata, gmode, printx, printy] = [0x17a6, 0x1796, 0x1cdc, 0x15d4, 0x0d0f, 0x0d11]
  const flag = long24(b.flag)
  const isFlag = bytesOf('DA BB BF', flag, 'FA C9 0000')
  const timeOut = asm65([
    bytesOf('C2 30 AD', low(tmap), 'CD', low(tmap + 2)), { branch: BEQ, to: 'even' }, bytesOf('5C', long24(b.lcfound)),
    { label: 'even' },
    bytesOf('A5', NLC_A2, '48 22', long24(b.lcfound), '68 85', NLC_A2, 'AA A8 A9 0000 99', low(tmline), 'A9 0100 9F', flag, '22', long24(b.setPersonel), '6B'),
  ])
  const lcStore = bytesOf('99', low(tmline), 'DA BB A9 0000 9F', flag, 'FA A9 FFFF 6B')
  const plList = asm65([
    bytesOf('B9', low(tmline)), { branch: BNE, to: 'norm' }, isFlag, { branch: BEQ, to: 'zero' },
    bytesOf('B9', low(tmdata), '85', NLC_A1, 'A9', word(teamBank), '85', NLC_A1 + 2, '5A A0 0C00 B7', NLC_A1, '7A 18 65', NLC_A1, '85', NLC_A1, '64', NLC_D0, '6B'),
    { label: 'zero' }, 'A90000',
    { label: 'norm' }, bytesOf('0A 0A 0A 85', NLC_D0, '65', NLC_A1, '85', NLC_A1, '6B'),
  ])
  const getLinee = asm65([
    bytesOf('A5', NLC_D0, 'C9 0700'), { branch: BNE, to: 'norm' },
    bytesOf('A4', NLC_A2, 'B9', low(tmdata), '85', NLC_A1, 'A0 0C00 B7', NLC_A1, '18 65', NLC_A1, '85', NLC_A1, '6B'),
    { label: 'norm' }, bytesOf('0A 0A 0A 65', NLC_A1, '85', NLC_A1, '6B'),
  ])
  const closed = asm65([
    bytesOf('B9', low(tmline)), { branch: BNE, to: 's' }, isFlag, { branch: BEQ, to: 'z' }, 'A90700', { branch: BRA, to: 's' },
    { label: 'z' }, 'A90000',
    { label: 's' }, bytesOf('85', NLC_D0, '6B'),
  ])
  // FoNames calls its own little routine, m, which follows it: jsr takes m's address in the bank.
  const foStart = timeOut.length + lcStore.length + plList.length + getLinee.length + closed.length
  const foBody = (m: number) =>
    asm65([
      bytesOf('DA AD', low(gmode), '29 0200'), { branch: BEQ, to: 'swap' },
      bytesOf('A2 0000 A5', NLC_D0, '20', word(m), '85', NLC_D0, 'A2 0200 A5', NLC_D1, '20', word(m), '85', NLC_D1), { branch: BRA, to: 'done' },
      { label: 'swap' },
      bytesOf('A2 0200 A5', NLC_D0, '20', word(m), '85', NLC_D0, 'A2 0000 A5', NLC_D1, '20', word(m), '85', NLC_D1),
      { label: 'done' }, bytesOf('FA EE', low(printx), 'CE', low(printy), '6B'),
    ])
  const m = loRomAddress(at + foStart + foBody(0).length)
  const foM = asm65(['C90000', { branch: BNE, to: 'r' }, bytesOf('BF', flag), { branch: BEQ, to: 'r' }, 'A90700', { label: 'r' }, '60'])
  const foNames = bytesOf(foBody(m), foM)
  const loadLines = bytesOf('DA A6', NLC_A2, 'A9 0000 9F', flag, 'FA AF', long24(b.optLine), '6B')
  const list = bytesOf(...names.map((name) => bytesOf('0500', [...name.padEnd(3, ' ').slice(0, 3)].map((c) => c.charCodeAt(0)))))
  const parts = { timeOut, lcStore, plList, getLinee, closed, foNames, loadLines, list }
  const starts: Record<keyof typeof parts, number> = {} as Record<keyof typeof parts, number>
  let pc = 0
  for (const [name, part] of Object.entries(parts) as [keyof typeof parts, Uint8Array][]) {
    starts[name] = pc
    pc += part.length
  }
  return { code: bytesOf(...Object.values(parts)), starts }
}
const NLC_CODE_LENGTH = 0x133
const NLC_LIST_AT = NLC_CODE_LENGTH - 8 * NLC_LIST_ENTRY
const NLC_DEFAULT_NAMES = ['Sc1', 'Sc2', 'Chk', 'PP1', 'PP2', 'PK1', 'PK2', 'NLC']

// The names in a linelist of `count` entries at a ROM offset (each a length word, 5, then 3 characters).
function listNames(rom: Uint8Array, at: number, count: number): string[] | null {
  const names: string[] = []
  for (let i = 0; i < count; i++) {
    const entry = at + i * NLC_LIST_ENTRY
    if (entry + NLC_LIST_ENTRY > rom.length || readU16(rom, entry) !== NLC_LIST_ENTRY) return null
    const text = String.fromCharCode(...rom.subarray(entry + 2, entry + NLC_LIST_ENTRY))
    if (!/^[ -~]{3}$/.test(text)) return null
    names.push(text)
  }
  return names
}

const nlcReader = (bank: number, list: number) => bytesOf('A9', bank, '00 85', NLC_A1 + 2, 'A9', word(list), '85', NLC_A1)

// The places for one build, the code at `room` (a ROM offset), with the names given.
function nlcBuildPlaces(b: NlcBuild, room: number, names: string[], teamBank: number): Placed[] {
  const { code, starts } = nlcCode(b, room, names, teamBank)
  const target = (part: keyof typeof starts) => bytesOf('22', long24(snesAddress(room + starts[part])))
  const nops = (count: number) => new Array(count).fill(0xea)
  const tmline = word(0x1796 + b.low)
  const copy = snesAddress(room + starts.list)
  return [
    { at: snesOffset(b.timeOut), original: bytesOf('22', long24(b.lcfound)), hacked: target('timeOut') },
    { at: snesOffset(b.lcStore), original: bytesOf('99', tmline, 'A9 FFFF'), hacked: bytesOf(target('lcStore'), nops(2)) },
    { at: snesOffset(b.plList), original: bytesOf('B9', tmline, '0A 0A 0A 85', NLC_D0, '65', NLC_A1, '85', NLC_A1), hacked: bytesOf(target('plList'), nops(8)) },
    { at: snesOffset(b.getLinee), original: bytesOf('A5', NLC_D0, '0A 0A 0A 65', NLC_A1, '85', NLC_A1), hacked: bytesOf(target('getLinee'), nops(5)) },
    { at: snesOffset(b.closed), original: bytesOf('B9', tmline, '85', NLC_D0), hacked: bytesOf(target('closed'), nops(1)) },
    { at: snesOffset(b.foNames), original: bytesOf('EE', word(0x0d0f + b.low), 'CE', word(0x0d11 + b.low)), hacked: bytesOf(target('foNames'), nops(2)) },
    { at: snesOffset(b.loadLines), original: bytesOf('AF', long24(b.optLine)), hacked: target('loadLines') },
    ...b.reads.map((read) => ({ at: snesOffset(read), original: nlcReader(b.list >> 16, b.list & 0xffff), hacked: nlcReader(copy >> 16, copy & 0xffff) })),
    { at: room, original: unused(code.length), hacked: code },
  ]
}

// The team records' bank, which TimeOut's SetPlList reads the NLC line from.
const teamRecordBank = (rom: Uint8Array) => {
  const table = findSnesTeamTable(rom)
  return table ? rom[table.offset + 2] : -1
}

// The build a ROM is, with where its code is (or would go): by the original bytes at every hook, or every hook
// holding the hack's. `room`: a place to put it, for tests (Match Viewer's).
function nlcPlaces(rom: Uint8Array, room?: number): Placed[] | null {
  const teamBank = teamRecordBank(rom)
  if (teamBank < 0) return null
  for (const b of NLC_BUILDS) {
    const site = snesOffset(b.timeOut)
    if (site + 4 > rom.length || rom[site] !== 0x22) continue
    const isIn = !same(rom, site, bytesOf('22', long24(b.lcfound)))
    let at = room ?? -1
    let names = NLC_DEFAULT_NAMES
    if (isIn) {
      at = farTarget(rom, site)
      if (at < 0 || at + NLC_CODE_LENGTH > rom.length) continue
      names = listNames(rom, at + NLC_LIST_AT, 8) ?? names
    } else {
      names = [...(listNames(rom, snesOffset(b.list), 7) ?? NLC_DEFAULT_NAMES.slice(0, 7)), 'NLC']
      for (const bank of [0x9b, 0x80, 0xbf]) {
        if (at >= 0) break
        const start = (bank & 0x7f) << 15
        if (start < rom.length) at = roomInBank(rom, start, NLC_CODE_LENGTH)
      }
      if (at < 0) continue
    }
    const places = nlcBuildPlaces(b, at, names, teamBank)
    if (places.every((place) => holds(rom, place, 'original')) || places.every((place) => holds(rom, place, 'hacked'))) return places
  }
  return null
}

// For tests: the NLC hack's places with its code at `room`, Match Viewer's place.
export function snesNlcPlacesAt(rom: Uint8Array, room: number): { at: number; original: Uint8Array | null; hacked: Uint8Array }[] | null {
  return nlcPlaces(rom, room)
}

// ------------------------------------------------------------------ line names
// The names the game prints for the lines, in the line change box and the faceoff window: linelist, read by three
// readers (SetLCmode2's and puckfaceoff2's two: lda #bank / sta a1+2 / lda #list / sta a1, then Fprint, which walks
// the length words), each name a length word (5) and 3 characters (the box prints the button letter, a space, the
// name and the energy bar where the name ended; the window the first team's name, 4 columns on, the second's). Not at
// a fixed place ($80:D6BE in the original game, $80:D6C6 in the 2 MB build, $80:D86C in the SA-1 ones) and followed by
// the period labels, so the names are changed in place. With the NLC line when no line is chosen in, the readers read
// its copy, with an 8th name: the names go there too, and the first seven into the original as well, so they stay
// when it comes out. Edit Lines and Team Roster print other lists (Match Viewer, 2026-11-30). The small font draws
// these characters as they are (0 and O alike); others draw symbols or nothing.
export const SNES_LINE_NAME_CHARACTERS = /^[A-Za-z0-9 !"'(),\-./:?]*$/
export const SNES_LINE_NAMES = NLC_DEFAULT_NAMES.join('|')
const LINE_READER = 'a9(..)00858fa9(....)858d'

// The list the readers read (a ROM offset) and how many names it has, or null where the ROM has not got the three.
function lineList(rom: Uint8Array): { at: number; count: number } | null {
  const lists = new Map<number, number>()
  for (const { groups } of findCodeAll(rom, LINE_READER)) {
    const at = loRomOffset(groups[0], groups[1])
    if (groups[1] < 0x8000 || at < 0 || !listNames(rom, at, 7)) continue
    lists.set(at, (lists.get(at) ?? 0) + 1)
  }
  const three = [...lists].filter(([, readers]) => readers === 3)
  if (three.length !== 1) return null
  const at = three[0][0]
  return { at, count: listNames(rom, at, 8) && nlcPlaces(rom)?.at(-1)?.at === at - NLC_LIST_AT ? 8 : 7 }
}

// The ROM's line names, '|' between (an 8th, NLC's, only with the NLC line when no line is chosen in; else "NLC"), or
// null where the ROM's lists are not found.
export function readSnesLineNames(rom: Uint8Array): string | null {
  const list = lineList(rom)
  const names = list && listNames(rom, list.at, list.count)
  if (!names) return null
  return [...names, ...(names.length === 7 ? ['NLC'] : [])].join('|')
}

// Eight names, '|' between, as the page has them: each padded to 3 characters.
export const snesLineNamesOf = (text: string) => {
  const names = text.split('|').slice(0, 8)
  while (names.length < 8) names.push(NLC_DEFAULT_NAMES[names.length])
  return names
}

// The ROM with these line names. Throws where a name is longer than 3 characters or has a character the font lacks,
// or the ROM's lists are not found.
export function withSnesLineNames(rom: Uint8Array, text: string): Uint8Array {
  const names = snesLineNamesOf(text).map((name) => name.padEnd(3, ' '))
  const bad = names.find((name) => name.length > 3 || !SNES_LINE_NAME_CHARACTERS.test(name))
  if (bad !== undefined) throw new SnesHackError(`"${bad.trim()}" cannot be a line name: up to 3 letters, digits, spaces or ! " ' ( ) , - . / : ?`)
  if (names.slice(0, 7).every((name) => !name.trim())) throw new SnesHackError('The line names cannot all be blank.')
  const list = lineList(rom)
  if (!list) throw new SnesHackError("This ROM's line names are not where NOSE4Web can find them.")
  const out = rom.slice()
  const put = (at: number, count: number) => {
    for (let i = 0; i < count; i++) out.set(Uint8Array.from([...names[i]].map((c) => c.charCodeAt(0))), at + i * NLC_LIST_ENTRY + 2)
  }
  put(list.at, list.count)
  // The NLC copy: the original list too.
  if (list.count === 8) {
    const build = NLC_BUILDS.find((b) => b.reads.every((read) => same(rom, snesOffset(read), nlcReader(loRomBank(list.at, 0x80), loRomAddress(list.at)))))
    if (build && listNames(rom, snesOffset(build.list), 7)) put(snesOffset(build.list), 7)
  }
  return out
}

// Speed burst, as on the Genesis (hacks.ts, speedBurst): burst (A without the puck) works its push out from the
// player's energy after the burst's cost (or $1000 with Auto line changes): lda d0 / ldx #$0233 / jsl Mul16U / ldx a3 /
// lda r2+2 / sta burstspeed, 35 at full energy, then adds push x the facing's dirtab (200) to their speed. The jsl
// Mul16U becomes jsl to code that puts the number wanted in r2+2 instead; the code ends with a jml to Mul16U, never
// run, which keeps its address for taking the hack out.
const BURST_SITE = '22......af......f0..a5..38e9....85..22......af......c90200d005a9001085..a5..a23302'
const BURST_CODE_LENGTH = 10
function speedBurstPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const found = findCodeAll(rom, BURST_SITE + '22......a6..a5(..)85..')
  if (found.length !== 1) return null
  const site = found[0].at + BURST_SITE.length / 2
  const r2high = found[0].groups[0]
  const target = loRomOffset(rom[site + 3], readU16(rom, site + 1))
  const isIn = target >= 0 && target + BURST_CODE_LENGTH <= rom.length && rom[target] === 0xa9 && rom[target + 2] === 0 && same(rom, target + 3, bytesOf('85', r2high, '6B 5C'))
  const mul = isIn ? rom.slice(target + 7, target + 10) : rom.slice(site + 1, site + 4)
  // Taken out (0) or turned on without a number: the ROM's, else 24.
  const value = amount || (isIn ? rom[target + 1] : 24)
  const [least, most] = SNES_AMOUNT_RANGES.speedBurst
  if (value < Math.max(least, 1) || value > most) return null
  const code = bytesOf('A9', word(value), '85', r2high, '6B 5C', mul)
  const placed = withFarCode(rom, site, bytesOf('22', mul), 0, code)
  if (!placed) return null
  placed[1].amount = value
  return placed
}

// Puck friction, as on the Genesis (hacks.ts, puckFriction), on the same scale: a sliding puck (and any gliding
// object: a skater receiving a pass) loses 1/2^n of its speed a frame, n = 9 in the original game. updateplayers
// slows each object by multiplying its speed by a byte out of 256 for the frame step (timestep, 1-10 frames; usually
// 2), from table .22 for a gliding one ($FF, $FF, $FE, ...: 1/256 a 2-frame step, so 1/512 a frame, the Genesis's
// 9): lda.l .22-1,x / and #$FF / sta d2, then .1xx multiplies Xvel and Yvel by d2. The lda.l becomes jsl to code
// with its own table: for n under 9, 256 x (1 - 1/2^n)^timestep; for 10 to 12, the original table on only one
// update in 2, 4 or 8 (by gameloop's count of frames, gameframes), the others skipping .1xx's slowing altogether
// (the jsl's return dropped, tyx, jml .10), as the table cannot hold less than 1/256. Choppy ice, which hooks .1xx,
// adds to it as before. The code keeps the lda.l's address and n after its table.
const FRICTION_HEAD = '29ff0085..'
const FRICTION_TAIL = '22......99....be....a5..22......99....bb'
const FRICTION_TABLE_AT = 27
function puckFrictionTable(n: number, original: Uint8Array): number[] {
  if (n >= 9) return [...original]
  return Array.from({ length: 10 }, (_, i) => Math.min(255, Math.max(1, Math.round(256 * (1 - 2 ** -n) ** (i + 1)))))
}
// The gliding objects' friction: the lda.l .22-1,x (or this hack's jsl), its and #$FF / sta d2 (or the SA-1 fix's
// jsl / nop), then .1xx (or choppy ice's jsl / nop); and gameloop's gameframes.
// McMarkis's builds since 1 December 2026 have the SA-1 timing fixes in their source (his b856c2fa): `ownGate` is then the
// length of his step between the sta d2 and .1xx (at timestep 1 the slowing is left out on even steps), else 0.
const OWN_FRICTION_GATE = 'e00100d0..ad....4ab0..bb80..'
function frictionSite(rom: Uint8Array): { site: number; frames: number; ownGate: number } | null {
  const found = ['bf', '22'].flatMap((head) =>
    [FRICTION_HEAD, '22......ea', FRICTION_HEAD + OWN_FRICTION_GATE].flatMap((and) =>
      ['be....a5..', '22......ea'].flatMap((mid) =>
        findCodeAll(rom, `${head}......${and}${mid}${FRICTION_TAIL}`).map(({ at }) => ({ at, ownGate: and.endsWith(OWN_FRICTION_GATE) ? OWN_FRICTION_GATE.length / 2 : 0 })),
      ),
    ),
  )
  // gameloop: lda Vcount / sec / sbc OldVcount / beq / inc gameframes / lda #60 / ldx gameframes.
  const frames = findCodeAll(rom, 'a5..38ed....f0..ee(....)a93c00ae(....)22')
  if (found.length !== 1 || frames.length !== 1 || frames[0].groups[0] !== frames[0].groups[1]) return null
  return { site: found[0].at, frames: frames[0].groups[0], ownGate: found[0].ownGate }
}
const ownSa1Timing = (rom: Uint8Array) => shift(rom) === 0x6000 && (frictionSite(rom)?.ownGate ?? 0) > 0
const OWN_SA1_TIMING = "This build has McMarkis's own SA-1 timing fixes, so NOSE4Web's cannot go in."
// The puck friction the ROM has: 9 (the original game's) where the hack is out.
function frictionNow(rom: Uint8Array): number | null {
  const found = frictionSite(rom)
  if (!found) return null
  if (rom[found.site] === 0xbf) return SNES_AMOUNT_OFF.puckFriction
  const target = loRomOffset(rom[found.site + 3], readU16(rom, found.site + 1))
  const tableAt = found.ownGate ? OWN_FRICTION_TABLE_AT : FRICTION_TABLE_AT
  return target >= 0 && target + tableAt + 14 <= rom.length ? rom[target + tableAt + 13] : null
}
// Puck friction on a build with McMarkis's own timing fixes: his step after the sta d2 slows on one step in two at
// timestep 1, right for the original table only. So the code does that part too, then goes to .1xx or .10 itself: n
// under 9 slows every step by its own table, and 10 to 12 (9 is the original) slow on one step in 4, 8 or 16 at
// timestep 1, and in 2, 4 or 8 at longer ones.
const OWN_FRICTION_TABLE_AT = 53
function ownFrictionCode(room: number, n: number, found: { site: number; frames: number; ownGate: number }, d2: number, table: number[], lda: Uint8Array): Uint8Array {
  const slowing = found.site + 9 + found.ownGate
  const mask = (bits: number) => word(n > 9 ? (1 << (n - 9 + bits)) - 1 : 0)
  return asm65([
    bytesOf('BF', long(room + OWN_FRICTION_TABLE_AT - 1), '29 FF00 85', d2, 'E0 0100'), { branch: BNE, to: 'longer' },
    bytesOf('AD', word(found.frames), '29', mask(1)), { branch: BNE, to: 'skip' }, { branch: BRA, to: 'slow' },
    { label: 'longer' },
    bytesOf('AD', word(found.frames), '29', mask(0)), { branch: BEQ, to: 'slow' },
    { label: 'skip' },
    bytesOf('68 E220 68 C220 BB 5C', long(slowing + 25)),
    { label: 'slow' },
    bytesOf('68 E220 68 C220 5C', long(slowing)),
    bytesOf(table, lda, n),
  ])
}
function puckFrictionPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const found = frictionSite(rom)
  if (!found) return null
  const frames = [{ groups: [found.frames] }]
  const site = found.site
  const dot10 = site + 9 + 25
  const target = loRomOffset(rom[site + 3], readU16(rom, site + 1))
  const isIn = rom[site] === 0x22
  const codeTable = found.ownGate ? OWN_FRICTION_TABLE_AT : FRICTION_TABLE_AT
  const length = codeTable + 14
  if (isIn && (target < 0 || target + length > rom.length || rom[target] !== 0xbf || rom[target + 4] !== (found.ownGate ? 0x29 : 0x48))) return null
  const lda = isIn ? rom.slice(target + codeTable + 10, target + codeTable + 13) : rom.slice(site + 1, site + 4)
  const tableAt = loRomOffset(lda[2], readU16(lda, 0)) + 1
  if (tableAt < 1 || tableAt + 10 > rom.length) return null
  const [least, most] = SNES_AMOUNT_RANGES.puckFriction
  // Taken out (9) or turned on without a number: the ROM's, else 8.
  const value = amount !== undefined && amount !== SNES_AMOUNT_OFF.puckFriction ? amount : isIn ? rom[target + codeTable + 13] : 8
  if (value < least || value > most || value === SNES_AMOUNT_OFF.puckFriction) return null
  const table = puckFrictionTable(value, rom.slice(tableAt, tableAt + 10))
  const code = (room: number) =>
    asm65([
      bytesOf('BF', long(room + FRICTION_TABLE_AT - 1), '48 AD', word(frames[0].groups[0]), '29', word(value > 9 ? (1 << (value - 9)) - 1 : 0)),
      { branch: BEQ, to: 'keep' },
      bytesOf('68 68 E220 68 C220 BB 5C', long(dot10)),
      { label: 'keep' },
      bytesOf('68 6B', table, lda, value),
    ])
  // The code holds its own address, so it is made once its room is known.
  const placed = withFarCode(rom, site, bytesOf('BF', lda), 0, unused(length))
  if (!placed) return null
  placed[1].hacked = found.ownGate ? ownFrictionCode(placed[1].at, value, found, rom[site + 8], table, lda) : code(placed[1].at)
  if (placed[1].hacked.length !== length) return null
  placed[1].amount = value
  return placed
}

// The puck friction fix for the SA-1 builds (Match Viewer, 2026-11-30, from 8 recorded World Cup games: a sliding puck
// kept 79% of its speed a second there, 88% in the original game). The SA-1 runs a game step every frame (timestep 1)
// where the original game mostly runs one every 2 frames, and table .22 starts $FF, $FF: 1/256 a step either way, so
// on the SA-1 the puck loses 1/256 a frame, twice the original's 1/512. The and #$FF / sta d2 after the lda.l .22-1,x
// (gliding objects only; .21, the skaters' own, has its own and / sta) becomes jsl / nop to code that does them, then,
// with d2 $FF at timestep 1 (X), skips .1xx's slowing on every other step (gameframes odd, which gameloop counts up a
// step at a time and updatefaceoff clears): the jsl's return dropped, tyx, jml .10, as puck friction's own skip. So the
// puck slows exactly as in the original game, on alternate steps. A puck in the air never gets here, nor does a skater
// skating. Puck friction's settings keep their meaning on the SA-1: 8 and under give a factor a frame from their own
// table (8's first is $FF too, so no skip then); 10 to 12 already skip all but 1 step in 2, 4 or 8 (by the low bits of
// gameframes), and the fix skips half of the rest, by the next bit up. So the bit tested follows the puck friction the
// ROM has, and the fix is put in again whenever that changes (applySnesHacks). Only on the SA-1 builds (the game's
// variables moved by $6000).
const FRICTION_FIX_LENGTH = 35
const NOT_SA1 = 'Only for the SA-1 builds, which run the game twice as many times a second as the original: on the others the puck already slows as in the original game.'
function puckFrictionFixPlaces(rom: Uint8Array): Placed[] | null {
  if (shift(rom) !== 0x6000) return null
  const found = frictionSite(rom)
  const n = frictionNow(rom)
  if (!found || found.ownGate || n === null) return null
  const site = found.site + 4
  // d2 from the and / sta, or from the fix's code, which starts with them.
  const isIn = rom[site] === 0x22
  const codeAt = isIn ? loRomOffset(rom[site + 3], readU16(rom, site + 1)) : -1
  if (isIn && (codeAt < 0 || codeAt + FRICTION_FIX_LENGTH > rom.length || !same(rom, codeAt, bytesOf('29 FF00 85')))) return null
  const d2 = isIn ? rom[codeAt + 4] : rom[site + 4]
  const bit = n < SNES_AMOUNT_OFF.puckFriction ? 0 : 1 << (n - SNES_AMOUNT_OFF.puckFriction)
  const dot10 = found.site + 9 + 25
  const code = asm65([
    bytesOf('29 FF00 85', d2, 'C9 FF00'), { branch: BNE, to: 'done' },
    'E0 0100', { branch: BNE, to: 'done' },
    bytesOf('AD', word(found.frames), '29', word(bit)), { branch: BEQ, to: 'done' },
    bytesOf('68 E220 68 C220 BB 5C', long(dot10)),
    { label: 'done' },
    '6B',
  ])
  if (code.length !== FRICTION_FIX_LENGTH) return null
  return withFarCode(rom, site, bytesOf('29 FF00 85', d2), 1, code)
}

// The 60 fps timing fixes for the SA-1 builds (an audit of the SA-1 source and the original disassembly, 2026-11-30).
// The SA-1 runs a game step every frame (timestep 1) where the original game mostly runs one every 2 frames, so code that
// counts or rolls once a step, not by the frames gone by (d7 / timestep), runs twice as often a second. Each part puts
// the original game's rate back, at timestep 1, as the puck friction fix does (a part of this option on the pages):
// - Animations (updateanim takes timestep off SPAcnt a step and goes to the next frame below 0, then loads its delay D
//   at .3x: sta SPAcnt,x): a frame lasted 2 x (D / 2 + 1) frames in the original game (2 a step), D + 1 here. The .3x
//   store becomes jsr to code in the same bank that, at timestep 1, stores D or 1 (D with bit 0 set), so every frame
//   lasts (D or 1) + 1 = 2 x (D / 2 + 1) frames, as in the original, timed from its own start (each object's frames
//   keep their own phase; Match Viewer found the first version's game-wide alternation ended frames that began on an
//   even step a frame early). All but the faceoff swing (SPAfaceoff), whose length players time their presses to:
//   the original game runs faceoffs mostly at timestep 1, so its players see the swing in about 22 frames, the SA-1's.
// - Skating energy (playeracc: lda frames / and #$3F / bne: a 64th of the frames, every frame here, every other frame
//   in the original): and #$7F, as McMarkis's later builds' and #$7F / cmp d7 / bcs. Only where the ROM has the
//   original's form (skating drain on or off); his builds with the fix are left as they are.
// - The computer's check attempts (check4check: two randoma(d0) < 4 rolls a step): the second's cmp #$0004 becomes
//   cmp #$0000, which never passes, so one roll a frame, the original's two every 2 frames.
// - Stick-check steals (puckstick: jsl randoma / cmp #$0003 / bcs, a roll a step while the stick touches the carried
//   puck): the jsl becomes jsl to code that at timestep 1 gives no steal on odd steps, half the odds, else goes on to
//   randoma. Match Viewer (2026-12-02, 25 whole computer games a build, a minute with the clock running): retail 1.27
//   steals a minute, unfixed 1.94, half the odds 1.13, and McMarkis's two thirds (a range 1.5 times as long) 1.43, each
//   about +-0.1; the SA-1 rolls 1.6 to 1.8 times as often as retail. McMarkis's higher count in retail (2.33) had
//   pad 1 left on the home team, idle (McMarkis confirmed it): Match Viewer had 2.79 that way.
// - The loose puck whistle (pucknorm: dec temp2b a step, reloaded with $78, 120 steps): reloaded with $F0, 4 seconds.
// - The computer's breakaway (assbreakaway .4: RandomWord and #$0F80, and #$0600, rolls a step to shoot): #$0FC0 and
//   #$0700, half the chance a step.
// - The carried puck (pucknorm: the puck closes a quarter of the gap to the stick's spot a step, lsr / lsr / bit #$2000
//   / beq / ora #$C000): at timestep 1, none of it on odd steps, as McMarkis does (the first versions took 1/8 + 1/128 a
//   frame, which in whole pixels left up to 7 on one side, where a quarter leaves 3).
// - A goalie you control without the puck (StopNA: halves his speed a step): at timestep 1 on odd steps it leaves.
// - Collisions between players (checkplcoll, added 2026-12-04): at timestep 1, none on odd steps. Every step of contact
//   adds at least 5 to impact, which drains by the frames gone by, and a hit's force (the speed between the two times
//   their distance) came out higher caught a frame sooner, farther apart. Match Viewer, 70 computer games each, for equal
//   playing time: falls 45.6 a game in the original, 58.2 with the parts above, 46.6 with this; checks 48.5, 56.5, 43.7.
//   Two who touch are put back where they were a step before (checkcoll's .t3), which here is half as far, so they
//   stayed in touch about twice as long (frames a game: skaters 8,219, 4,773 in the original; with a goalie 842, 368)
//   and interference came 70% more often (1.35 a game, 0.79). So the skipped step keeps each player's place before it, and
//   the next step puts them back there, 2 frames: 5,054 and 459 frames, interference 0.79 (24 computer games).
//   Kept in BW-RAM at $40:5850-$5897 (12 players' x, y and the step they are from), past second fights' $40:5840-$5847.
// Left as they are, after Match Viewer's tests (2026-11-30): a penalty shot's drift-back count (pspuckback; the original
// game runs a penalty shot at timestep 1 throughout, so it ends at 48 frames there too); the computer's chase and
// off-puck forwards' new spots (assnearest .8, asswingo, asscentero: their rolls sit behind the assignment timer temp1,
// counted down by d7 and reloaded from aioff / aidef, so already in real time; halving them halved the chases);
// a full-power shot's speed (Match Viewer measured it slower with the first version: not from the windup's length,
// as ShotMode's passspeed grows a frame at a time in every build, but a factor on doshot's speed, still to be found).
// Also left: skating speed, about 2% up (playeracc on even steps only, with 2 frames' push, brought neither penalties nor
// interference down); a full turn's first step (noturn0), at most a frame; the one-timer request (asspassrec, 50% a step, no real difference); and the replay's
// length, the camera, the crowd and the third-period song, which do not change play. Only on the SA-1 builds.
const NOT_SA1_TIMING = 'Only for the SA-1 builds, which run the game twice as many times a second as the original: on the others the game already keeps the original timing.'
interface SixtyEnv {
  timestep: number
  frames: number
}
function sixtyEnv(rom: Uint8Array): SixtyEnv | null {
  if (shift(rom) !== 0x6000) return null
  // StopNA's .t1 (turnRate's site): lda #$0070 / clc / adc legstr,x / ldx timestep / jsl Mul8U / sta r2 / plx.
  const stop = findCodeAll(rom, 'a9....187d....ae(....)22......85..fa')
  const frames = findCodeAll(rom, 'a5..38ed....f0..ee(....)a93c00ae(....)22')
  if (stop.length !== 1 || frames.length !== 1 || frames[0].groups[0] !== frames[0].groups[1]) return null
  return { timestep: stop[0].groups[0], frames: frames[0].groups[0] }
}
// lda timestep / cmp #1 / bne keep / lda gameframes / lsr / bcc keep: falls through on the odd steps at timestep 1.
const sixtyGate = (env: SixtyEnv, keep: string): Asm65 => [
  bytesOf('AD', word(env.timestep), 'C9 0100'), { branch: BNE, to: keep },
  bytesOf('AD', word(env.frames), '4A'), { branch: BCC, to: keep },
]
// Each part that calls new code: its site, the bytes there in the original game, the nops after the jsl, and its code.
interface SixtyHook {
  site: number
  original: Uint8Array
  pad: number
  code: Uint8Array
  earlier?: boolean
}
// One site, found in either form: as the original game has it (`before`, `original`, `after`), or with the jsl.
function sixtySite(rom: Uint8Array, before: string, original: string, after: string, pad: number): { at: number; hooked: boolean; target: number }[] {
  const plain = findCodeAll(rom, before + original + after).map(({ at }) => ({ at: at + before.length / 2, hooked: false, target: -1 }))
  const hooked = findCodeAll(rom, before + '22......' + 'ea'.repeat(pad) + after).map(({ at }) => {
    const site = at + before.length / 2
    return { at: site, hooked: true, target: loRomOffset(rom[site + 3], readU16(rom, site + 1)) }
  })
  return [...plain, ...hooked]
}
function sixtyFpsPlaces(rom: Uint8Array): Placed[] | null {
  const env = sixtyEnv(rom)
  if (!env) return null
  const hooks: SixtyHook[] = []
  const places: Placed[] = []
  // A byte the part changes, found by the code around it: the original game's value or the fix's.
  const byteAt = (at: number, original: number, hacked: number) => {
    if (rom[at] !== original && rom[at] !== hacked) return false
    places.push({ at, original: Uint8Array.of(original), hacked: Uint8Array.of(hacked) })
    return true
  }

  // Animations: updateanim's .2x (ldy d0 / iny x2 / lda [a0],y / bit #$8000 / beq / eor #$FFFF / inc), then .3x's
  // sta SPAcnt,x, or the jsr to this part's code (in updateanim's bank), whose store holds SPAcnt.
  const animFound = findCodeAll(rom, 'a4..c8c8b7..890080f00449ffff1a......a5..9d')
  if (animFound.length !== 1) return null
  const animSite = animFound[0].at + 15
  if (rom[animSite] !== 0x9d && rom[animSite] !== 0x20) return null
  // The faceoff swing (SPAfaceoff) keeps the SA-1's own timing (Match Viewer, 2026-12-01): faceoffs in the original game
  // run mostly at timestep 1, the rink lightly loaded, so players there see the swing in about 22 frames, as the SA-1
  // gives it, where the fix's would be 25. faceoffinput: lda #1 / sta pf2aip,x / lda #SPAfaceoff / jml SetSPAFromA /
  // lda #SPAfaceoffr / jml SetSPAFromA / rtl; SetSPAFromA starts cmp SPA,x.
  const faceoffFound = findCodeAll(rom, 'a901009d....a9(....)5c(......)a9....5c......6b')
  if (faceoffFound.length !== 1) return null
  const setSpa = loRomOffset(rom[faceoffFound[0].at + 12], readU16(rom, faceoffFound[0].at + 10))
  if (setSpa < 0 || rom[setSpa] !== 0xdd) return null
  const spa = rom.slice(setSpa + 1, setSpa + 3)
  const swing = word(faceoffFound[0].groups[0])
  const animCode = (spaCnt: Uint8Array) =>
    asm65([
      '48', bytesOf('AD', word(env.timestep), 'C9 0100'), { branch: BNE, to: 'plain' },
      bytesOf('BD', spa, 'C9', swing), { branch: BEQ, to: 'plain' },
      '68 09 0100', { branch: BRA, to: 'store' },
      { label: 'plain' }, '68',
      { label: 'store' }, bytesOf('9D', spaCnt, '60'),
    ])
  // NOSE4Web's first version (2026-12-01 morning), which timed the swing too: recognised, and replaced on an update.
  const animFirst = (spaCnt: Uint8Array) =>
    asm65([
      '48', bytesOf('AD', word(env.timestep), 'C9 0100'), { branch: BNE, to: 'plain' },
      '68 09 0100', { branch: BRA, to: 'store' },
      { label: 'plain' }, '68',
      { label: 'store' }, bytesOf('9D', spaCnt, '60'),
    ])
  const animHooked = rom[animSite] === 0x20
  const animAt = animHooked ? loRomOffset(loRomBank(animSite, 0x80), readU16(rom, animSite + 1)) : -1
  const animNow = animHooked && animAt >= 0 && same(rom, animAt, animCode(rom.slice(animAt + 25, animAt + 27)))
  const animOld = animHooked && !animNow && animAt >= 0 && same(rom, animAt, animFirst(rom.slice(animAt + 17, animAt + 19)))
  if (animHooked && !animNow && !animOld) return null
  const spaCnt = animNow ? rom.slice(animAt + 25, animAt + 27) : animOld ? rom.slice(animAt + 17, animAt + 19) : rom.slice(animSite + 1, animSite + 3)
  const anim = withNewCode(rom, animSite, (address) => bytesOf('20', word(address)), bytesOf('9D', spaCnt), animOld ? animFirst(spaCnt) : animCode(spaCnt))
  if (!anim) return null
  places.push(anim[0], animOld ? { ...anim[1], earlier: true } : anim[1])

  // Stick-check steals: randoma from the game's jsl, or from the code's jml at its end.
  const steal = sixtySite(rom, '38e5..18692400', '22......', 'c90300b0..', 0)
  // Both patterns find the site (the jsl is a jsl either way): the code's, if its target is this part's code.
  if (steal.length !== 2 || steal[0].at !== steal[1].at) return null
  const stealSite = steal[0].at
  const stealTarget = steal[1].target
  const stealCode = (randoma: Uint8Array) =>
    asm65(['48', ...sixtyGate(env, 'keep'), '68 A9 FFFF 6B', { label: 'keep' }, bytesOf('68 5C', randoma)])
  const stealEnd = stealTarget + stealCode(unused(3)).length
  const stealIn = stealTarget >= 0 && stealEnd <= rom.length && same(rom, stealTarget, stealCode(rom.slice(stealEnd - 3, stealEnd)))
  const randoma = stealIn ? rom.slice(stealEnd - 3, stealEnd) : rom.slice(stealSite + 1, stealSite + 4)
  hooks.push({ site: stealSite, original: bytesOf('22', randoma), pad: 0, code: stealCode(randoma) })

  // The carried puck, x then y.
  const CLOSE = '4a4a890020f0030900c0'
  const close = sixtySite(rom, 'ed....', CLOSE, '186d....8d....', 6)
  if (close.length !== 2) return null
  const closeCode = asm65(['48', ...sixtyGate(env, 'keep'), '68 A90000 6B', { label: 'keep' }, '68', CLOSE, '6B'])
  // NOSE4Web's versions before 2 December 2026: recognised, and replaced on an update.
  const closeFirst = asm65([
    '48', bytesOf('AD', word(env.timestep), 'C9 0100'), { branch: BNE, to: 'orig' },
    '68', 'C90080 6A'.repeat(3), '48', 'C90080 6A'.repeat(4), '18 6301 8301 68 6B',
    { label: 'orig' }, '68', CLOSE, '6B',
  ])
  const old = close.every(({ hooked, target }) => hooked && target >= 0 && same(rom, target, closeFirst))
  for (const { at } of close) hooks.push({ site: at, original: hexBytes(CLOSE), pad: 6, code: old ? closeFirst : closeCode })

  // A goalie you control, stopping: Xvel from the game's lda, or from the code's end.
  const stopna = sixtySite(rom, '', 'bd....c90080', '6a9d....bd....c900806a9d....6b', 2)
  if (stopna.length !== 1) return null
  const stopCode = (xvel: Uint8Array) => asm65([...sixtyGate(env, 'keep'), '68 E220 68 C220 6B', { label: 'keep' }, bytesOf('BD', xvel, 'C9 0080 6B')])
  const stopTarget = stopna[0].target
  const xvel = stopna[0].hooked ? rom.slice(stopTarget + 22, stopTarget + 24) : rom.slice(stopna[0].at + 1, stopna[0].at + 3)
  if (stopna[0].hooked && !(stopTarget >= 0 && same(rom, stopTarget, stopCode(xvel)))) return null
  hooks.push({ site: stopna[0].at, original: bytesOf('BD', xvel, 'C9 0080'), pad: 2, code: stopCode(xvel) })

  // Collisions between players: checkplcoll's start, lda pflags,x / bit #$8000 / bne .rtl / cpx #$18 / bcc / rtl. On a
  // skipped step the code comes back with Z clear, for the bne. NOSE4Web's versions before 4 December 2026 are without it.
  const pflags = bytesOf('BD', word(0x7283), '89 0080')
  const contact = sixtySite(rom, '', hexOf(pflags), 'd005e0180090016b', 2)
  if (contact.length !== 1) return null
  // checkcoll's .t3, where two touched: lda SPA,x / cmp #SPAboardfront / bcs .rtl, then the player back to the last
  // step's place, lda OldXpos,x / sta Xpos,x / lda OldYpos,x / sta Ypos,x, or the jsl to code that ends with them, / rtl.
  const BACK = 'bd....9d....bd....9d....'
  const back = sixtySite(rom, 'bd....c9....b00c', BACK, '6b', 8)
  if (back.length !== 1) return null
  // The skipped step's place kept, with the step's number, in BW-RAM; then, on the step after it, the player goes back there.
  // ($40:5850, $40:5868 and $40:5880, as they stand: long() is for places in the ROM.)
  const [KEPT_X, KEPT_Y, KEPT_STEP] = ['505840', '685840', '805840']
  const contactCode = (from: Uint8Array) =>
    asm65([
      ...sixtyGate(env, 'keep'),
      'E0 1800', { branch: BCS, to: 'skip' },
      bytesOf(from.slice(0, 3), '9F', KEPT_X, from.slice(6, 9), '9F', KEPT_Y, 'AD', word(env.frames), '9F', KEPT_STEP),
      { label: 'skip' }, 'A9 0100 6B',
      { label: 'keep' }, pflags, '6B',
    ])
  const backCode = (from: Uint8Array) =>
    asm65([
      'E0 1800', { branch: BCS, to: 'one' },
      bytesOf('AD', word(env.timestep), 'C9 0100'), { branch: BNE, to: 'one' },
      bytesOf('AD', word(env.frames), '4A'), { branch: BCS, to: 'one' },
      bytesOf('AD', word(env.frames), '3A DF', KEPT_STEP), { branch: BNE, to: 'one' },
      bytesOf('BF', KEPT_X, from.slice(3, 6), 'BF', KEPT_Y, from.slice(9, 12), '6B'),
      { label: 'one' }, from, '6B',
    ])
  const backLength = backCode(unused(12)).length
  const backEnd = back[0].target + backLength - 1
  if (back[0].hooked && (back[0].target < 0 || backEnd >= rom.length)) return null
  const backFrom = back[0].hooked ? rom.slice(backEnd - 12, backEnd) : rom.slice(back[0].at, back[0].at + 12)
  // The version of the morning of 4 December 2026: no collisions on odd steps, but the player put back one step only.
  const contactFirst = asm65([...sixtyGate(env, 'keep'), 'A9 0100 6B', { label: 'keep' }, pflags, '6B'])
  const oneBack = contact[0].hooked && !back[0].hooked && contact[0].target >= 0 && same(rom, contact[0].target, contactFirst)
  const noContact = animHooked && !contact[0].hooked && !back[0].hooked
  if (noContact) places.push({ at: contact[0].at, original: pflags, hacked: pflags, earlier: true })
  else hooks.push({ site: contact[0].at, original: pflags, pad: 2, code: oneBack ? contactFirst : contactCode(backFrom), earlier: oneBack })
  if (noContact || oneBack) places.push({ at: back[0].at, original: backFrom, hacked: backFrom, earlier: true })
  else hooks.push({ site: back[0].at, original: backFrom, pad: 8, code: backCode(backFrom) })

  // The bytes changed in place.
  const drain = findDrain(rom)
  if (!drain) return null
  // The original game's and #$3F (or this fix's #$7F) before a bne / bra; McMarkis's fixed form has nothing to change.
  if (drain.moved === 0 && !byteAt(drain.at + 10, 0x3f, 0x7f)) return null
  const checks = findCodeAll(rom, 'a5..22......c9040090..a5..22......c9..00b0..')
  if (checks.length !== 1 || !byteAt(checks[0].at + 18, 0x04, 0x00)) return null
  const whistleA = findCodeAll(rom, '9c....9c....a9..008d(....)a900008f......')
  if (whistleA.length !== 1) return null
  // pucknorm's .11 / .12 (lda #0 / sta.l pspuckback, then the reload): the one that stores to the same temp2b.
  const whistleB = findCodeAll(rom, 'a900008f......a9..008d(....)').filter(({ groups }) => groups[0] === whistleA[0].groups[0])
  if (whistleB.length !== 1) return null
  if (!byteAt(whistleA[0].at + 7, 0x78, 0xf0) || !byteAt(whistleB[0].at + 8, 0x78, 0xf0)) return null
  const away = findCodeAll(rom, '22......29..0fd0..80..22......2900..d0..')
  if (away.length !== 1 || !byteAt(away[0].at + 5, 0x80, 0xc0) || !byteAt(away[0].at + 17, 0x06, 0x07)) return null

  // The new code, one piece after another: where the jsl's say when the fix is in (all of them), else in free room.
  const hookedNow = hooks.map((hook) => !same(rom, hook.site, hook.original))
  if (hookedNow.some((h) => h !== hookedNow[0]) || animHooked !== hookedNow[0]) return null
  const total = hooks.reduce((sum, hook) => sum + hook.code.length, 0)
  let room = -1
  if (!hookedNow[0]) {
    for (const bank of [0x9b, 0x80]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, total)
      if (room >= 0) break
    }
    if (room < 0) return null
  }
  let next = room
  for (const hook of hooks) {
    const at = hookedNow[0] ? loRomOffset(rom[hook.site + 3], readU16(rom, hook.site + 1)) : next
    if (at < 0 || at + hook.code.length > rom.length) return null
    places.push(
      { at: hook.site, original: hook.original, hacked: bytesOf('22', long(at), new Array(hook.pad).fill(0xea)) },
      { at, original: unused(hook.code.length), hacked: hook.code, ...(old || hook.earlier ? { earlier: true } : {}) },
    )
    next += hook.code.length
  }
  return places
}

// -------------------------------------------------- the SA-1 computer goalie
// Found by McMarkis from a player's report (their 7afcd305, 2026-12-02): the SA-1 builds' Mul16U, SA1Mul16U (A * Y
// into r2), leaves the product's low word in A, where the original game's leaves the high word and carry clear. One
// caller uses A: pucknorm, for where the puck will cross the goal line (jsl Mul16XS / adc puckx). For a puck moving
// right that came out far wide (a negative factor takes another way out, which is right), so the computer's goalie made
// no save and did not move across. Its sta r2 / stx r2+2 becomes jsl to code that does them and then txa / clc, as
// McMarkis's source does in place. SA1Mul16x8U after it has the same fault, but nothing uses its A. The SA-1 timing
// fixes are another matter: McMarkis's builds with their own have this too. Only on the SA-1 builds.
const NOT_SA1_GOALIE = 'Only for the SA-1 builds: the others never had this problem.'
const OWN_SA1_GOALIE = "This build has McMarkis's own fix for this, so NOSE4Web's is not needed."
// SA1Mul16x8U's start (pha / tya / and #$FF / tay / pla), right after SA1Mul16U's ply / rtl.
const SA1_MUL_NEXT = '7a6b489829ff00a86820'
const ownSa1Goalie = (rom: Uint8Array) => findCodeAll(rom, '20....85..86..8a18' + SA1_MUL_NEXT).length === 1
function sa1GoaliePlaces(rom: Uint8Array): Placed[] | null {
  // jsr SA1MulU16 / sta r2 / stx r2+2, or the jsl; r2 from SA1Mul16x8U's own sta r2 / stx r2+2.
  const after = SA1_MUL_NEXT + '....85(..)86(..)7a6b'
  const plain = findCodeAll(rom, '20....85..86..' + after)
  const found = plain.length ? plain : findCodeAll(rom, '20....22......' + after)
  if (found.length !== 1) return null
  const [r2, high] = found[0].groups
  const stores = bytesOf('85', r2, '86', high)
  return withFarCode(rom, found[0].at + 3, stores, 0, bytesOf(stores, '8A 18 6B'))
}

// -------------------------------------------------- the penalty scene's freeze
// Found by Match Viewer in the World Cup league's ROM (2026-12-03): a goal in the same step as a fight's start, and the
// game never went on. A goal marks the scored-on team's penalties not yet served in PenBuf as void ($34,
// PenGoalStuff). InProgress takes PenBuf's last entry each time; with a penalty of the scoring team, then a void, then
// the goal, the void is last once the goal is done, and it is taken as a player not yet off the ice (object 0), for as
// long as a player is there. The original game's own, possible there too with a penalty waiting on each team, but a
// fight calls one on each at once. The Genesis games have no voids.
// - InProgress's tay / lda position,y, for an entry already called, becomes jsl to code that gives a negative number
//   for a void, so the bmi after it clears it, as for a player gone.
// - A goal counts for a fight's two penalties only in the step it starts, as Stop4Pen stops the clock in the next.
//   Then the goal's celebration also took over a fighter, who never fought. The puck has its new place for the step
//   when the fight check runs, and Goal comes after it. So the check's two ora (sfhormode, shootoutmode or
//   PenShotActive) before its bne out become jsl / nops to code that does them, then goes out too with the puck at a
//   net (x within 32 of the middle, y 244 to 283 from centre; the net is at 268). The hit stays a hit. Only where the
//   ROM has the fights: NOSE4Web's, which the hack comes out for while they change, or McMarkis's builds' own.
const FREEZE_VOID = ['a7(..)eb29ff000a85(..)', '30034c....a900008789']
// The fight check's start: McMarkis's builds' (ldy a2 / cpx / bcs / cpy / bcs / lda sfhormode), then NOSE4Web's fights'.
const FREEZE_FIGHTS = ['a491e01800b0..c01800b0..ad....', '2910000d....']
// Line changes after a penalty shot (Match Viewer, 2026-12-04, from a World Cup game): with line changes on,
// puckfaceoff skips the line change boxes and the computer's line while lda penshot / ora penshotlive is not 0.
// SetupPenaltyShot sets penshotlive, and only puckfaceoff's own end (.9) clears it, so at the faceoff after the shot
// (EndPenaltyShotPlay has cleared penshot) it was still set, and neither team could change lines until the next
// whistle. The ora becomes three nops: penshot alone, which is set at the faceoff before the shot. puckfaceoff2's
// own test of the two (the line names in the faceoff window, bne) comes after .9 and is left alone.
function penShotLinePlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  if (s === null) return null
  const penshot = 0x1e9b + s
  const found = [...findCodeAll(rom, 'ad....0d....f0034c'), ...findCodeAll(rom, 'ad....eaeaeaf0034c')].filter(
    ({ at }) => readU16(rom, at + 1) === penshot && (rom[at + 3] === 0xea || readU16(rom, at + 4) === penshot + 2),
  )
  return found.length === 1 ? [{ at: found[0].at + 3, original: bytesOf('0D', word(penshot + 2)), hacked: hexBytes('eaeaea') }] : null
}

// Stars fix for teams of 26 (a World Cup game, 2026-12-05: Canada won 5-2 and all three stars were Russians).
// ShowThreeStars scores X 0-25 for the home team, then 26-51 for the visitors. Its .16, after each player: plx / inx /
// lda starplayerend / cmp #26 / bpl .1xxx / cpx #26 / bmi .1xxx, then sets starplayerend to the visitors' count + 26.
// starplayerend is the home team's count until then, so with 26 home players the first test skipped the switch:
// no visitor was ever scored, and the stars all went to the home team. No retail team has more than 25. The
// lda / cmp / bpl become nops and the bmi a bne: the switch is made when X reaches 26, whatever the home count.
function starsFullTeamPlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  if (s === null) return null
  const found = [...findCodeAll(rom, 'fae8ad....c91a001024e01a00301fa90200'), ...findCodeAll(rom, 'fae8eaeaeaeaeaeaeaeae01a00d01fa90200')].filter(
    ({ at }) => rom[at + 2] === 0xea || readU16(rom, at + 3) === 0x1e21 + s,
  )
  if (found.length !== 1) return null
  const at = found[0].at
  return [
    { at: at + 2, original: bytesOf('AD', word(0x1e21 + s), 'C91A00 1024'), hacked: hexBytes('eaeaeaeaeaeaeaea') },
    { at: at + 13, original: hexBytes('30'), hacked: hexBytes('d0') },
  ]
}

// Timeouts rest both teams (the commissioner, 2026-12-08). The Genesis games' TimeoutMenu gives both teams full energy
// (RestoreTeamEnergy for the home team, then the visitors); the SNES game's only the team that calls it: after ldy a2 /
// lda tmtimeouts,y / dec / bmi / sta tmtimeouts,y, jsl reenergizeteam with a2 that team (0 home, 2 visitors). The jsl
// becomes one to code that keeps a2, calls reenergizeteam with 0, then 2, and puts a2 back (TimeoutMenu reads it
// after). reenergizeteam, as the Genesis routine, gives every player full energy, injured or not, and moves none
// (its test for the bench needs tmpdst both TMPDOUT and TMPDINJGAME). The same code in every build.
const TIMEOUT_SITE = 'a4(..)b9(....)3a30..99(....)22......a5'
function timeoutPlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  if (s === null) return null
  const found = findCodeAll(rom, TIMEOUT_SITE).filter(({ groups }) => groups[1] === 0x17e2 + s && groups[2] === 0x17e2 + s)
  if (found.length !== 1) return null
  const a2 = found[0].groups[0]
  const site = found[0].at + 11
  const keep = bytesOf('A5', a2, '48 64', a2)
  // The game's call, or, with the hack in, NOSE4Web's code's first call.
  const own = loRomOffset(rom[site + 3], readU16(rom, site + 1))
  const inOwn = own >= 0 && own + 9 <= rom.length && same(rom, own, bytesOf(keep, '22'))
  const call = rom.slice(inOwn ? own + 5 : site, (inOwn ? own + 5 : site) + 4)
  return withFarCode(rom, site, call, 0, bytesOf(keep, call, 'A9 0200 85', a2, call, '68 85', a2, '6B'))
}

function penaltyFreezePlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  if (s === null) return null
  const position = word(0x0f43 + s)
  const voids = ['a8b9' + hexOf(Uint8Array.from(position)), '22......'].flatMap((here) => findCodeAll(rom, FREEZE_VOID[0] + here + FREEZE_VOID[1]))
  if (voids.length !== 1) return null
  const voidSite = voids[0].at + 9
  const [a0, d1] = voids[0].groups
  const voidCode = asm65([
    bytesOf('A7', a0, '29 FF00 C9 3400'),
    { branch: BEQ, to: 'void' },
    bytesOf('A5', d1, 'A8 B9', position, '6B'),
    { label: 'void' },
    'A9 FFFF 6B',
  ])
  const fights = FREEZE_FIGHTS.flatMap((before) =>
    ['0d....0d....d0', '22......eaead0'].flatMap((here) => findCodeAll(rom, before + here).map(({ at }) => at + before.length / 2)),
  )
  if (fights.length > 1) return null
  const isIn = rom[voidSite] === 0x22
  const original = bytesOf('A8 B9', position)
  const guard = (modes: Uint8Array) =>
    asm65([
      modes,
      { branch: BNE, to: 'out' },
      bytesOf('AD', word(0x0d71 + s)),
      { branch: BPL, to: 'x' },
      '49 FFFF 1A',
      { label: 'x' },
      'C9 2000',
      { branch: BCS, to: 'away' },
      bytesOf('AD', word(0x0dd3 + s)),
      { branch: BPL, to: 'y' },
      '49 FFFF 1A',
      { label: 'y' },
      '38 E9 F400 C9 2800',
      { branch: BCS, to: 'away' },
      'A9 0100',
      { label: 'out' },
      '6B',
      { label: 'away' },
      'A9 0000 6B',
    ])
  const length = voidCode.length + (fights.length ? guard(new Uint8Array(6)).length : 0)
  const room = farRoom(rom, voidSite, original, length)
  if (room < 0 || room + length > rom.length) return null
  const places: Placed[] = [{ at: voidSite, original, hacked: bytesOf('22', long(room)) }]
  if (!fights.length) return [...places, { at: room, original: unused(length), hacked: voidCode }]
  const modes = isIn ? rom.slice(room + voidCode.length, room + voidCode.length + 6) : rom.slice(fights[0], fights[0] + 6)
  return [
    ...places,
    { at: fights[0], original: modes, hacked: bytesOf('22', long(room + voidCode.length), 'EAEA') },
    { at: room, original: unused(length), hacked: bytesOf(voidCode, guard(modes)) },
  ]
}

// --------------------------------------------------------------- clutch time
// As on the Genesis (hacks.ts, clutchTime): in the last 2:00 of the third
// period with the score within a goal, everyone on the ice plays half a rating
// point better, +1 (of 0-15, 2.5 to a point) to every working rating but
// aggression. setplayer builds each through its .8 (hot / cold, clamp 0-15),
// stat number Y - r3 (aggression 11); .8's end (rep / and #$FF / rtl; the hot
// and cold bug fix changes its middle) becomes jml to code that adds it,
// capped at 15. Gameloop's dec gameclock / lda CwdExciteLvl becomes jsl / nops
// to code that, as the clock reaches 2:00 in a close third, adds the +1 to the
// 12 players' stored ratings (the arrays setplayer's .8 results go to; aioff
// and aidef are left to the next rebuild, being stored inverted). The pass
// keeps X, Gameloop's count of frames to tick (NOSE4Web's first version did
// not, so the clock ran out at 2:00, Match Viewer found: recognised, and
// replaced when the hacks are next applied). Found by the code around them,
// so it goes into every build. From Match Viewer's reading.
function clutchTimePlaces(rom: Uint8Array): Placed[] | null {
  // .8: sta r3+2 / tya / clc / adc r3 / tay / sep / lda HotColdTable,y / ... / cmp #$0F / bcc / lda #$0F / then
  // rep / and #$FF / rtl, or the hack's jml / nops.
  // The hot and cold bug fix makes its lda HotColdTable,y / lsr / lsr a jsr / nop / nop.
  const ends = ['b9....4a4a', '20....eaea'].flatMap((middle) => [
    ...findCodeAll(rom, '85(..)981865(..)a8e220' + middle + '89..f0..09..1865..10..a900c90f9002a90fc22029ff006b'),
    ...findCodeAll(rom, '85(..)981865(..)a8e220' + middle + '89..f0..09..1865..10..a900c90f9002a90f5c(......)eaea'),
  ])
  if (ends.length !== 1) return null
  const eight = ends[0].at
  const [, r3] = ends[0].groups
  const endSite = eight + 33
  // setplayer's late test: lda gsp / sec / sbc #2 / bmi / bne / jsl GetPeriodTime / lsr d0 / lda d0 / sec / sbc
  // gameclock / beq / bpl / lda tmscore / sec / sbc tmscore+2.
  // (The comeback bonus fix makes its bpl a bmi.)
  const tests = findCodeAll(rom, 'ad(....)38e9020030..d0..22......46..a5..38ed(....)f0......ad(....)38ed(....)')
  if (tests.length !== 1) return null
  const [gsp, clock, score, score2] = tests[0].groups
  if (score2 !== score + 2) return null
  // The arrays .8's results go to: jsl .8 / sta array,x, in setplayer's order (aggression the last).
  const arrays = findCodeAll(rom, '22' + hexOf(Uint8Array.from(long(eight))) + '9d(....)').map(({ groups }) => groups[0])
  if (arrays.length !== 10) return null
  const boosted = arrays.slice(0, 9)
  // Gameloop: dec gameclock / lda CwdExciteLvl / clc / adc #$FFFD; or the hack's jsl / nops.
  const clockHex = hexOf(Uint8Array.from(word(clock)))
  const ticks = [...findCodeAll(rom, 'ce' + clockHex + 'ad(....)1869fdff'), ...findCodeAll(rom, '22(......)eaea1869fdff')]
  if (ticks.length !== 1) return null
  const tickSite = ticks[0].at
  const close = (out: string): Asm65 => [
    bytesOf('AD', word(gsp), 'C90200'), { branch: BNE, to: out },
    bytesOf('AD', word(clock), 'C97900'), { branch: BCS, to: out },
    bytesOf('AD', word(score), '38 ED', word(score + 2)), { branch: BPL, to: out + 'p' }, bytesOf('49FFFF 1A'),
    { label: out + 'p' }, bytesOf('C90200'), { branch: BCS, to: out },
  ]
  const calc = asm65([
    bytesOf('C220 29FF00 48 98 38 E5', r3, 'C90B00'), { branch: BEQ, to: 'out' },
    ...close('out'),
    bytesOf('68 1A C91000'), { branch: BCC, to: 'r' }, bytesOf('A90F00'),
    { label: 'r' }, '6B',
    { label: 'out' }, bytesOf('68 6B'),
  ])
  // The tick: the CwdExciteLvl address comes from the game's lda, or from the end of the hack's code.
  const plainTick = rom[tickSite] === 0xce
  const tickCode = plainTick ? -1 : loRomOffset(rom[tickSite + 3], readU16(rom, tickSite + 1))
  // The pass is last, with its own ending, so the tests' branches stay short: the first lda CwdExciteLvl is at 47.
  const crowd = plainTick ? ticks[0].groups[0] : readU16(rom, tickCode + 48)
  const tickOf = (keepX: boolean) => asm65([
    bytesOf('CE', word(clock), 'AD', word(clock), 'C97800'), { branch: BNE, to: 'x' },
    ...close('x'),
    { branch: BRA, to: 'pass' },
    { label: 'x' }, bytesOf('AD', word(crowd), '6B'),
    { label: 'pass' }, keepX ? 'DA A21600' : 'A21600',
    { label: 'loop' },
    ...boosted.flatMap((array, i) => [bytesOf('BD', word(array), '1A C91000'), { branch: BCS, to: 's' + i }, bytesOf('9D', word(array)), { label: 's' + i }]),
    bytesOf('CA CA'), { branch: BPL, to: 'loop' },
    keepX ? 'FA' : [],
    bytesOf('AD', word(crowd), '6B'),
  ])
  const tick = tickOf(true)
  if (tick.length !== CLUTCH_TICK_LENGTH(boosted.length)) return null
  // NOSE4Web's first version, which lost X: recognised where it is in.
  const first = plainTick ? null : tickOf(false)
  const earlier = first !== null && tickCode >= 0 && same(rom, tickCode, first)
  // .8's end: jml (no return on the stack, its rtl ends it), so placed here rather than by withFarCode (jsl).
  const endOriginal = hexBytes('C22029FF006B')
  const endIn = !same(rom, endSite, endOriginal)
  if (endIn && rom[endSite] !== 0x5c) return null
  const calcRoom = endIn ? loRomOffset(rom[endSite + 3], readU16(rom, endSite + 1)) : farRoom(rom, endSite, endOriginal, calc.length)
  if (calcRoom < 0) return null
  const one: Placed[] = [
    { at: endSite, original: endOriginal, hacked: bytesOf('5C', long(calcRoom), 'EAEA') },
    { at: calcRoom, original: unused(calc.length), hacked: calc },
  ]
  // The tick's room looked for with that in.
  const work = rom.slice()
  for (const place of one) work.set(place.hacked, place.at)
  const two = withFarCode(work, tickSite, bytesOf('CE', word(clock), 'AD', word(crowd)), 2, earlier ? first : tick)
  if (!two) return null
  return earlier ? [...one, two[0], { ...two[1], earlier: true }] : [...one, ...two]
}
const CLUTCH_TICK_LENGTH = (arrays: number) => 64 + arrays * 12

// ------------------------------------------------ the injured out of the shootout
// For the shootout of a tied regular-season game (seasonShootout): a skater
// out for the game takes no attempt (Match Viewer's reading). PlayShootout
// takes each attempt's shooter from the team's list (.t1x the visitors, .t1xx
// the home team: tay / sep #$20 / lda list,y with y the round 1 to 5, then
// rep / and / dec / sta BA_Skater_Offset); each becomes jsl / nops to code
// that, while the season shootout's mark is set, steps y on through 1 to 5
// (wrapping) past each listed player whose tmpdst, as saved when the shootout
// began (StartGame_go clears the game's), is $FFFC, out for the game; a
// period's injury is over by then (PeriodOver). With all five out, the
// listed player as before. Outside the season shootout, the original's.
// McMarkis's 2 MB and SA-1 builds, and NOSE4Web's fights on the 1 MB game with
// their later fix ($7E:FE80 there), also mark a player hurt in a fight in
// fightinj (a byte a roster slot, as tmpdst's index / 2), as their major's box
// time covers their $FFFC until it is served (FightInjuredKeep); StartGame_go
// clears it (FightGameStart). There PlayShootout's jsl StartGame_go becomes jsl
// to code that, while the mark is set, first copies it to free RAM (Match
// Viewer: $7E:FE00, or $40:5800 on the SA-1 builds), and the skip passes over
// a player marked there too.
const SHOOTOUT_SITES = [
  { pattern: 'c22029ff003a8d....a90c008d....a902008d', list: 0x1d79, team: 0x34 },
  { pattern: 'c22029ff003a8d....a900008d....9c', list: 0x1d71, team: 0 },
]
const shooterOriginal = (list: number) => bytesOf('A8 E2 20 B9', word(list))
const shooterCode = (list: number, saved: Uint8Array, team: number, copy: Uint8Array | null) =>
  asm65([
    'A8 AF F0F07E 29 FF00',
    { branch: BEQ, to: 'orig' },
    'DA 5A F4 0500',
    { label: 'loop' },
    bytesOf('B9', word(list), '29 FF00'),
    { branch: BEQ, to: 'ok' },
    bytesOf('3A 0A 18 69', word(team), 'AA BF', saved, 'C9 FCFF'),
    ...(copy ? [{ branch: BEQ, to: 'skip' }, bytesOf('8A 4A AA BF', copy, '29 FF00'), { branch: BEQ, to: 'ok' }] : [{ branch: BNE, to: 'ok' }]),
    { label: 'skip' },
    'C8 C0 0600',
    { branch: BCC, to: 'in' },
    'A0 0100',
    { label: 'in' },
    'A3 01 3A 83 01',
    { branch: BNE, to: 'loop' },
    'A3 03 A8',
    { label: 'ok' },
    '68 68 FA',
    { label: 'orig' },
    bytesOf('E2 20 B9', word(list), '6B'),
  ])

// The copy of fightinj (52 bytes), then StartGame_go.
const fightCopyCode = (fightinj: Uint8Array, copy: Uint8Array, startGame: Uint8Array) =>
  asm65([
    'AF F0F07E 29 FF00',
    { branch: BEQ, to: 'go' },
    'DA A2 3200',
    { label: 'loop' },
    bytesOf('BF', fightinj, '9F', copy, 'CA CA'),
    { branch: BPL, to: 'loop' },
    'FA',
    { label: 'go' },
    bytesOf('5C', startGame),
  ])
const FIGHT_COPY = { 0x7e: 0xfe00, 0x40: 0x5800 } as Record<number, number>

function shootoutInjuryPlaces(rom: Uint8Array, noFight = false): Placed[] | null {
  const s = shift(rom)
  const ram = SHOOTOUT_RAM.find((layout) => layout.shift === s)
  if (s === null || !ram) return null
  // The saved tmpdst: the saved run starts at $15D3.
  const saved = bytesOf(word(ram.low + 0x1852 - 0x15d3), ram.bank)
  // fightinj, where FightInjuredKeep reads it (lda.l fightinjany / beq / phx / phy / ldx), and PlayShootout's
  // jsl StartGame_go (after its two jsl InitShooters).
  // (McMarkis's builds: fightinj $E74E; NOSE4Web's 1 MB fights, with their fix brought over: $7E:FE80.)
  const keeps = noFight ? [] : findCodeAll(rom, 'af....(..)f0..da5aa23300bf(....)(..)')
  if (keeps.length > 1) return null
  const fightBank = keeps.length === 1 ? keeps[0].groups[2] : -1
  if (fightBank >= 0 && FIGHT_COPY[fightBank] === undefined) return null
  const fightinj = fightBank >= 0 ? bytesOf(word(keeps[0].groups[1]), fightBank) : null
  const copy = fightBank >= 0 ? bytesOf(word(FIGHT_COPY[fightBank]), fightBank) : null
  let startSite = -1
  if (fightinj) {
    // After them the first round's start, or the practice mode's jsl in its place.
    const starts = ['a901008d', '22......eaeaeaea'].flatMap((next) => findCodeAll(rom, 'a9020085..22......22......22......22......' + next))
    if (starts.length !== 1) return null
    startSite = starts[0].at + 9
  }
  const sites: number[] = []
  for (const site of SHOOTOUT_SITES) {
    const found = findCodeAll(rom, site.pattern).filter(({ at }) => at >= 6 && (same(rom, at - 6, shooterOriginal(site.list + s)) || (rom[at - 6] === 0x22 && rom[at - 2] === 0xea && rom[at - 1] === 0xea)))
    if (found.length !== 1) return null
    sites.push(found[0].at - 6)
  }
  // One block, the visitors' code then the home team's, in bank $9B, else $80, else the sites' bank.
  const codes = SHOOTOUT_SITES.map((site) => shooterCode(site.list + s, saved, site.team, copy))
  const first = shooterOriginal(SHOOTOUT_SITES[0].list + s)
  const isIn = !same(rom, sites[0], first)
  let room = -1
  if (isIn) {
    if (rom[sites[0]] !== 0x22) return null
    room = loRomOffset(rom[sites[0] + 3], readU16(rom, sites[0] + 1))
    if (room < 0) return null
  }
  // StartGame_go: from its jsl, or where the hack is in, from the copy's jml.
  const copyLength = fightinj && copy ? fightCopyCode(fightinj, copy, new Uint8Array(3)).length : 0
  let startGame: Uint8Array | null = null
  if (fightinj) {
    const copyAt = isIn ? room + codes[0].length + codes[1].length : -1
    startGame = isIn ? rom.slice(copyAt + copyLength - 3, copyAt + copyLength) : rom.slice(startSite + 1, startSite + 4)
  }
  const copyCode = fightinj && copy && startGame ? fightCopyCode(fightinj, copy, startGame) : new Uint8Array(0)
  const block = bytesOf(...codes, copyCode)
  if (!isIn) {
    for (const bank of [0x9b, 0x80, loRomBank(sites[0], 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, block.length)
      if (room >= 0) break
    }
  }
  if (room < 0) return null
  const entries = [room, room + codes[0].length, room + codes[0].length + codes[1].length]
  const jsl = (at: number) => bytesOf('22', word(loRomAddress(at)), loRomBank(at, 0x80))
  return [
    ...SHOOTOUT_SITES.map((site, i): Placed => ({
      at: sites[i],
      original: shooterOriginal(site.list + s),
      hacked: bytesOf(jsl(entries[i]), 'EA EA'),
    })),
    ...(startGame ? [{ at: startSite, original: bytesOf('22', startGame), hacked: jsl(entries[2]) }] : []),
    { at: room, original: unused(block.length), hacked: block },
  ]
}

// ------------------------------------------------------- replay after a goal
// As on the Genesis (hacks.ts, goalReplay): after a goal the last few seconds
// play once by themselves, then the faceoff (or the period's or game's end)
// comes; a new press of any button on any pad ends it. None after a penalty
// shot or shootout goal, or in a highlight. The game's own Goal stops the
// recording 30 steps after the goal (replaydelay), so the buffer (300 records)
// ends with it. One block of code, three places:
// - Goal's lda #$1E / sta replaydelay: does that, and marks the goal with the
//   goals the game will have after it (so that a mark left by a game that was
//   quit is never taken for a later whistle). On the SA-1 builds the SA-1 runs
//   this, so the mark is in BW-RAM there.
// - InProgress_exit, when the whistle's work is done (lda #gmpen / trb gmode,
//   to the puck's faceoff assignment): with the mark, "play it" and the exit
//   left for the next step, as the faceoff's first step can end the period
//   (PeriodOver never comes back). The code skips the exit's 16 other bytes.
// - Gameloop's jsl demoread, after each step (the SNES's own processor in
//   every build): calls it, then plays the replay where that was asked for.
// The replay is ReplayMode's own pieces: back 264 frames' worth of records,
// ClrHor (its fade, the rink from above and the score), then a record at a
// time with the camera as it was, each for the frames it took, the clock
// hidden and no sounds (the music goes on). Then the last record again, the
// players' roster numbers and positions as they were, and ClrHor's fade.
// Every address is read from ReplayMode's and the loop's own code.
const REPLAY_RAM = [
  { shift: 0, at: 0x7eeff4 },
  { shift: 0x6000, at: 0x40a004 },
]
const REPLAY_MARK = 0x4752
const REPLAY_PLAY = 0x4753
const REPLAY_FRAMES = 264
const REPLAY_EXIT_REST = 16

interface GoalReplayEnv {
  v: (address: number) => number[]
  mark: number
  demoread: number
  suba4: number
  adda4: number
  restore: number
  clrHor: number
  readPads: number
  waitFrame: number
  sprSort: number
  frameStart: number
  setvideo: number
  frameEnd: number
}
// `first`: the first version (30 December 2026), whose exit did not look at the shootout: a game quit in the
// celebration of its first goal left a mark that fit a shootout's first goal, and that was replayed (Match Viewer).
function goalReplayCode(env: GoalReplayEnv, first = false): { code: Uint8Array; goal: number; exit: number } {
  const { v } = env
  const jsl = (address: number) => bytesOf('22', long24(address))
  const mark = long24(env.mark)
  const goals = long24(env.mark + 2)
  const sflags = v(0x15d8)
  // The record pointer to a4 ($99).
  const toLast = bytesOf('AD', v(0x0d21), '85 9B AD', v(0x0d1f), '85 99')
  const loop = asm65([
    jsl(env.demoread),
    bytesOf('AF', mark, 'C9', word(REPLAY_PLAY)),
    { branch: BEQ, to: 'play' },
    '6B',
    { label: 'play' },
    bytesOf('A9 0000 8F', mark),
    bytesOf('AD', v(0x0ceb), '48 AD', v(0x0d37), '48 AD', v(0x0adb), '48'),
    'A2 1600',
    { label: 'keep' },
    bytesOf('BD', v(0x13c3), '48 BD', v(0x0f43), '48 CA CA'),
    { branch: BPL, to: 'keep' },
    bytesOf('A9 0008 0C', sflags, 'A9 2000 1C', sflags),
    toLast,
    bytesOf('A9', word(REPLAY_FRAMES), '48'),
    { label: 'back' },
    jsl(env.suba4),
    'A5 C1',
    { branch: BEQ, to: 'there' },
    '68 38 E5 C1 48',
    { branch: BPL, to: 'back' },
    { label: 'there' },
    '68',
    jsl(env.clrHor),
    jsl(env.readPads),
    'A5 83 48',
    { label: 'next' },
    jsl(env.adda4),
    'A5 C1',
    { branch: BEQ, to: 'end' },
    bytesOf('8D', v(0x0adb)),
    jsl(env.sprSort),
    jsl(env.frameStart),
    jsl(env.setvideo),
    jsl(env.frameEnd),
    { label: 'wait' },
    jsl(env.waitFrame),
    'A5 83 38 E3 01 C5 C1',
    { branch: BCC, to: 'wait' },
    '68 A5 83 48',
    jsl(env.readPads),
    bytesOf('AD', v(0x0ab8), '0D', v(0x0aba), '0D', v(0x0abc), '0D', v(0x0abe), '0D', v(0x0ac0), '29 F0F0'),
    { branch: BEQ, to: 'next' },
    { label: 'end' },
    '68',
    toLast,
    jsl(env.restore),
    'A2 0000',
    { label: 'putBack' },
    bytesOf('68 9D', v(0x0f43), '68 9D', v(0x13c3), 'E8 E8 E0 1800'),
    { branch: BNE, to: 'putBack' },
    bytesOf('68 8D', v(0x0adb), '68 8D', v(0x0d37), '68 8D', v(0x0ceb)),
    bytesOf('A9 0008 1C', sflags, 'A9 FFFF 8D', v(0x0cad), '8D', v(0x0cb3)),
    jsl(env.clrHor),
    bytesOf('A5 83 8D', v(0x0d35), '8D', v(0x0d01), '6B'),
  ])
  const goal = asm65([
    bytesOf('A9 1E00 8D', v(0x0ca9)),
    // A shootout, a penalty shot or a highlight (gmode's $10): no mark. (In this order: gmode's first would read as
    // the fight check's start to the penalty freeze fix's search, FREEZE_FIGHTS.)
    bytesOf('AD', v(0x1d81), '0D', v(0x163a), '0D', v(0x1e9b)),
    { branch: BNE, to: 'out' },
    bytesOf('AD', v(0x15d4), '29 1000'),
    { branch: BNE, to: 'out' },
    bytesOf('AD', v(0x178e), '18 6D', v(0x1790), '1A 8F', goals),
    bytesOf('A9', word(REPLAY_MARK), '8F', mark),
    { label: 'out' },
    '6B',
  ])
  const exit = asm65([
    bytesOf('AF', mark, 'C9', word(REPLAY_MARK)),
    { branch: BNE, to: 'exit' },
    // In a shootout (shootoutmode) any mark is an ended game's.
    ...(first ? [] : [bytesOf('AD', v(0x1d81)), { branch: BNE, to: 'old' }]),
    bytesOf('AD', v(0x178e), '18 6D', v(0x1790), 'CF', goals),
    { branch: BNE, to: 'old' },
    bytesOf('A9', word(REPLAY_PLAY), '8F', mark),
    bytesOf('68 18 69', word(REPLAY_EXIT_REST), '48 6B'),
    { label: 'old' },
    bytesOf('A9 0000 8F', mark),
    { label: 'exit' },
    bytesOf('A9 0400 1C', v(0x15d4), '6B'),
  ])
  return { code: bytesOf(loop, goal, exit), goal: loop.length, exit: loop.length + goal.length }
}

function goalReplayPlaces(rom: Uint8Array): Placed[] | null {
  const moved = shift(rom)
  const ram = REPLAY_RAM.find((layout) => layout.shift === moved)
  if (!ram) return null
  const v = (address: number) => word(address + ram.shift)
  const h = (address: number) => hex16(address + ram.shift)
  const operand = (at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)
  // The three places, each with the original code or the option's jsl there.
  const goalAt = only(rom, `............6491a9020085..ad${h(0x0dd3)}10`)
  const exitAt = only(rom, '............a21c008695a91b0085a522......ad' + h(0x1e9b) + 'd0')
  const loopAt = only(rom, `22......22......ad${h(0x15d8)}890100d0..ad....f0..ad${h(0x15d4)}891000`)
  // ReplayMode: its start (ClrHor), the way back (suba4, adda4), a frame drawn, the pads, and its end.
  const start = only(rom, `a900080c${h(0x15d8)}22......a9ffff8d....9c`)
  const back = only(rom, 'a900004822......681a48a5c1d0f5684a48a301f0..22')
  const draw = only(rom, `a5c18d${h(0x0adb)}22......22......22......22......9c`)
  const pads = only(rom, 'a0000022......22......22......a9010085c1a5..890800')
  const end = only(rom, `a920001c${h(0x15d8)}ad${h(0x0d21)}859bad${h(0x0d1f)}859922......a900081c${h(0x15d8)}22`)
  // The variables it uses: the view, the record pointer, the objects' roster numbers and positions, the sounds
  // recorded, the pads' new presses and the loop's last frame.
  const checks = [
    `a920001c${h(0x15d8)}ad${h(0x0d37)}48ad${h(0x0ceb)}48ad${h(0x0d1f)}c9`,
    `ad80219d${h(0x13c3)}ad80219d${h(0x13c5)}9e`,
    `a9ff9d${h(0x0f44)}9d${h(0x0f43)}9e`,
    `a9ffff8d${h(0x0cad)}8d${h(0x0cb3)}a5838d${h(0x0d35)}8d${h(0x0d01)}6b`,
    `ad${h(0x0776)}4d....8d....2d${h(0x0776)}8d${h(0x0ab8)}ad`,
  ]
  if ([goalAt, exitAt, loopAt, start, back, draw, pads, end, ...checks.map((check) => only(rom, check))].some((at) => at < 0)) return null
  const waitAt = loRomOffset(rom[pads + 6], readU16(rom, pads + 4))
  // WaitFrames_Inc: iny / jsl WaitFrame / dex / bne.
  if (!same(rom, waitAt, hexBytes('C822')) || !same(rom, waitAt + 5, hexBytes('CAD0'))) return null
  const loopSite = loopAt + 4
  const block = loRomOffset(rom[loopSite + 3], readU16(rom, loopSite + 1))
  const isIn = block >= 0 && block + 12 < rom.length && rom[block] === 0x22 && same(rom, block + 4, bytesOf('AF', long24(ram.at), 'C9', word(REPLAY_PLAY)))
  const demoread = operand(isIn ? block + 1 : loopSite + 1)
  const env: GoalReplayEnv = {
    v,
    mark: ram.at,
    demoread,
    suba4: operand(back + 5),
    adda4: operand(back + 23),
    restore: operand(end + 17),
    clrHor: operand(start + 7),
    readPads: operand(pads + 8),
    waitFrame: operand(waitAt + 2),
    sprSort: operand(draw + 6),
    frameStart: operand(draw + 10),
    setvideo: operand(draw + 14),
    frameEnd: operand(draw + 18),
  }
  const firstCode = goalReplayCode(env, true)
  const earlier = isIn && same(rom, block, firstCode.code)
  const { code, goal, exit } = earlier ? firstCode : goalReplayCode(env)
  const placed = withFarCode(rom, loopSite, bytesOf('22', long24(demoread)), 0, code)
  if (!placed) return null
  if (earlier) placed[1].earlier = true
  const room = placed[1].at
  const call = (offset: number) => bytesOf('22', word(loRomAddress(room + offset)), loRomBank(room + offset, 0x80), 'EA EA')
  return [
    ...placed,
    { at: goalAt, original: bytesOf('A9 1E00 8D', v(0x0ca9)), hacked: call(goal) },
    { at: exitAt, original: bytesOf('A9 0400 1C', v(0x15d4)), hacked: call(exit) },
  ]
}

// ----------------------------------------------------------- practice mode
// As on the Genesis (hacks.ts, practiceMode): Practice, one more Play Mode,
// an endless shootout in which the home team always shoots, its five shooters
// in turn. In the game it stays Play Mode 4, Shootout, with a mark of its own
// in free RAM, so no table of the menu's moves and every test for a shootout
// holds. Beside the mark, PlayShootout's saved Line Changes setting: it sets
// it Off, and puts it back only at a shootout's own end, which Practice has
// not. Three places, their code one block:
// - setoptions' lda d3 / sta [a2],y, which stores the option on line y after
//   the step d2 (0: only drawn). Stepping Play Mode, Practice comes between
//   Shootout and Regular Season. Drawn, a kept Line Changes setting goes back.
// - its jsl print of a line's value: Play Mode's is Practice with the mark.
// - PlayShootout's lda #1 / sta shootoutround / stz d1, after the pause menu
//   before the first shot: in Practice, its own loop of home turns (jsl .t1),
//   never decided. Pause > Exit Game leaves it (Opening2 resets the stack).
//   The visitors' player, if there is one, has the goalie: goaliemode2 Manual.
// A season game's shootout has Play Mode 0, so it is never Practice. The mark
// means nothing but in mode 4, which only that step reaches.
const PRACTICE_RAM = [
  { shift: 0, at: 0x7eeff8 },
  { shift: 0x6000, at: 0x40a008 },
]
const PRACTICE_MARK = 0x5052
// The kept Line Changes setting (0-2) is on top of this.
const PRACTICE_LINES = 0x5060

function practicePlaces(rom: Uint8Array): Placed[] | null {
  const moved = shift(rom)
  const ram = PRACTICE_RAM.find((layout) => layout.shift === moved)
  if (!ram) return null
  const v = (address: number) => word(address + ram.shift)
  const h = (address: number) => hex16(address + ram.shift)
  const store = only(rom, 'af......c9020090..c90400f0..c00200d0..a9....85b520')
  const value = only(rom, 'e00200f0..e00400f0..22......ee')
  const names = only(rom, 'b78d85b122......22......80')
  // The round's start, then the loop's: stz shootoutdecider (inc, with the three-round shootout), a2 2, a1 0, jsl .t1.
  const loop = only(rom, `..................${h(0x1d89)}a902008591648d22`)
  const goalies = only(rom, `af......8d${h(0x1c90)}8d${h(0x1c92)}`)
  if (store < 0 || value < 0 || names < 0 || loop < 0 || goalies < 0) return null
  const mode = readU16(rom, store + 1) | (rom[store + 3] << 16)
  const print = rom.slice(names + 9, names + 12)
  const turn = rom.slice(loop + 19, loop + 22)
  const [playMode, lines] = [long24(mode), long24(mode + 10)]
  const [mark, kept] = [long24(ram.at), long24(ram.at + 2)]
  const [d2, d3, a1, a1Bank, a2] = [0xad, 0xb1, 0x8d, 0x8f, 0x91]
  // Not zero unless in Practice.
  const inPractice = (to: string): Asm65 => [
    bytesOf('AF', playMode, 'C9 0400'),
    { branch: BNE, to },
    bytesOf('AF', mark, 'C9', word(PRACTICE_MARK)),
    { branch: BNE, to },
  ]
  const round = bytesOf('A9 0100 8D', v(0x1d85), '64 A9')
  const loopCode = asm65([
    round,
    ...inPractice('game'),
    // Line Changes as it was: PlayShootout's push, under the jsl's return.
    bytesOf('A3 04 29 0300 18 69', word(PRACTICE_LINES), '8F', kept),
    bytesOf('A9 0100 8D', v(0x1c92)),
    { label: 'next' },
    bytesOf('9C', v(0x1d89), '64', a2, 'A9 0200 85', a1, '22', turn),
    bytesOf('AD', v(0x1d85), '1A C9 0600'),
    { branch: BCC, to: 'shooter' },
    'A9 0100',
    { label: 'shooter' },
    bytesOf('8D', v(0x1d85)),
    { branch: BRA, to: 'next' },
    { label: 'game' },
    '6B',
  ])
  const storeCode = asm65([
    'C0 0000',
    { branch: BNE, to: 'store' },
    bytesOf('A5', d2),
    { branch: BEQ, to: 'drawn' },
    // The mode before the step.
    bytesOf('B7', a2, 'C9 0400'),
    { branch: BNE, to: 'other' },
    bytesOf('AF', mark, 'C9', word(PRACTICE_MARK)),
    { branch: BEQ, to: 'practice' },
    // Shootout: on to Practice, or back to the mode before it.
    bytesOf('A5', d2),
    { branch: BMI, to: 'clear' },
    { branch: BRA, to: 'set' },
    // Practice: on to the first mode, or back to Shootout.
    { label: 'practice' },
    bytesOf('A5', d2),
    { branch: BPL, to: 'clear' },
    bytesOf('A9 0400 85', d3),
    { branch: BRA, to: 'clear' },
    // Any other: Practice only back from the first.
    { label: 'other' },
    bytesOf('A5', d2),
    { branch: BPL, to: 'clear' },
    bytesOf('A5', d3, 'C9 0400'),
    { branch: BNE, to: 'clear' },
    { label: 'set' },
    bytesOf('A9 0400 85', d3, 'A9', word(PRACTICE_MARK), '8F', mark),
    { branch: BRA, to: 'store' },
    { label: 'clear' },
    bytesOf('A9 0000 8F', mark),
    { label: 'store' },
    bytesOf('A5', d3, '97', a2, '6B'),
    { label: 'drawn' },
    bytesOf('AF', kept, '38 E9', word(PRACTICE_LINES), 'C9 0300'),
    { branch: BCS, to: 'store' },
    bytesOf('8F', lines, 'A9 0000 8F', kept),
    { branch: BRA, to: 'store' },
  ])
  const text = 'Practice      '
  const valueCode = asm65([
    'E0 0000',
    { branch: BNE, to: 'print' },
    ...inPractice('print'),
    bytesOf('4B 4B 68 29 FF00 85', a1Bank),
    { per: 'text' },
    bytesOf('68 85', a1),
    { label: 'print' },
    bytesOf('5C', print),
    { label: 'text' },
    bytesOf(word(text.length + 2), [...text].map((c) => c.charCodeAt(0))),
  ])
  const placed = withFarCode(rom, loop, round, 4, bytesOf(loopCode, storeCode, valueCode))
  if (!placed) return null
  const room = placed[1].at
  const call = (offset: number) => bytesOf('22', word(loRomAddress(room + offset)), loRomBank(room + offset, 0x80))
  return [
    ...placed,
    { at: store + 27, original: bytesOf('A5', d3, '97', a2), hacked: call(loopCode.length) },
    { at: value + 10, original: bytesOf('22', print), hacked: call(loopCode.length + storeCode.length) },
  ]
}

// ------------------------------------------- Line Changes after a shootout
// PlayShootout pushes the Line Changes setting, sets it Off, and puts it back
// only at its own end, so a shootout left early left it Off (Match Viewer,
// 2026-12-30). Its lda #0 / sta OptLine becomes a jsl to code that also keeps
// the setting (the practice mode's word, the same value), and the two jml
// Opening2 that leave a game early, PauseExitGame's and demoread's (any
// button while the computer plays itself), go by code that puts it back
// where shootoutmode is on.
function shootoutLinesPlaces(rom: Uint8Array): Placed[] | null {
  const moved = shift(rom)
  const ram = PRACTICE_RAM.find((layout) => layout.shift === moved)
  if (!ram) return null
  const mode = word(0x1d81 + ram.shift)
  const start = only(rom, `af......48..............a901008d${hex16(0x1d81 + ram.shift)}649122`)
  const exit = only(rom, 'a5a9898080d0034c....22......c90000d0034c....9c')
  const demo = only(rom, 'a5a9890010f0034c....a5a9d0016b9c....9c')
  const opening = only(rom, 'a900008f......c230a9ff1f1b4bab22')
  if (start < 0 || exit < 0 || demo < 0 || opening < 0) return null
  const lines = rom.slice(start + 1, start + 4)
  const kept = long24(ram.at + 2)
  const opening2 = bytesOf(word(loRomAddress(opening)), loRomBank(opening, 0x80))
  const off = bytesOf('A9 0000 8F', lines)
  const keep = bytesOf('18 69', word(PRACTICE_LINES), '8F', kept, off, '6B')
  const leave = asm65([
    bytesOf('AD', mode),
    { branch: BEQ, to: 'go' },
    bytesOf('AF', kept, '38 E9', word(PRACTICE_LINES), 'C9 0300'),
    { branch: BCS, to: 'go' },
    bytesOf('8F', lines),
    { label: 'go' },
    bytesOf('5C', opening2),
  ])
  const placed = withFarCode(rom, start + 5, off, 3, bytesOf(keep, leave))
  if (!placed) return null
  const room = placed[1].at + keep.length
  const hacked = bytesOf('5C', word(loRomAddress(room)), loRomBank(room, 0x80))
  const original = bytesOf('5C', opening2)
  return [...placed, { at: exit + 25, original, hacked }, { at: demo + 21, original, hacked }]
}

// ------------------------------------------------------ organ after a pause
// As on the Genesis (hacks.ts, organResume). The SNES game sequences its songs
// on the 65816 (SoundUpdate, every NMI); the SPC700 only plays what it is
// sent. The song is all in low RAM: SongPtr ($07ED), TempoAcc and TempoTick
// ($07F5), MusicOn ($07F3), TrackCount ($0801), the track tables
// ($0804-$08F1), its bank (direct page $58) and the sample set (direct page
// $34); SoundLock ($07E5) keeps SoundUpdate out. The pause (Pausemode)
// fades the sound out (jsl FadeOutSound), which at the end of the fade
// clears all of it, and on the way out resets the sound (jsl SoundInit), and
// nothing starts the song again.
// - The jsl FadeOutSound becomes a jsl to code that keeps the song's state,
//   248 bytes, then goes on to FadeOutSound.
// - The jsl SoundInit becomes a jsl to code that calls SoundInit, then, where
//   a song was playing and the sample set is the same (a replay with music on
//   leaves the menu's), puts it all back, so the song carries on.
// The two are one block. The places are found by the code around them, and
// the calls' own targets kept, so it is the same in every build: the kept
// state at $7E:FF00 in the LoROM builds and $40:5C00 in the SA-1 ones (whose
// low variables are $6000 on), both found unused by the NHL94 Match Viewer
// project through whole games, the pause menu, replays and the menus.
const ORGAN_RAM = [
  { shift: 0, at: 0x7eff00 },
  { shift: 0x6000, at: 0x405c00 },
]
const ORGAN_SAVE_SITE = 'a2000822......fa22......ad....48ad....4822'
const ORGAN_RESTORE_SITE = 'a900008f......9c....9c....22......22......22......22......da'
const long24 = (value: number) => [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff]
// The two pieces: save (going on to FadeOutSound at `fade`) and restore (calling SoundInit at `init`).
function organCode(moved: number, kept: number, fade: number, init: number): { save: Uint8Array; restore: Uint8Array } {
  const at = (address: number) => word(address + moved)
  const [lock, on, count, song, tempo, tracks] = [0x07e5, 0x07f3, 0x0801, 0x07ed, 0x07f5, 0x0804].map(at)
  const s = (offset: number) => long24(kept + offset)
  const save = bytesOf(
    '08 DA E2 20 C2 10 CE', lock,
    'AD', on, '8F', s(4), 'AD', count, '8F', s(5), 'A5 58 8F', s(6),
    'C2 20 AD', song, '8F', s(0), 'AD', tempo, '8F', s(2), 'A5 34 8F', s(8),
    'A2 EC 00 BD', tracks, '9F', s(10), 'CA CA 10 F5',
    'E2 20 EE', lock, 'FA 28 5C', long24(fade),
  )
  // Past the sample set test (bne), to the end of the body.
  const rest = bytesOf(
    'E2 20 CE', lock, 'AF', s(5), '8D', count, 'AF', s(6), '85 58',
    'C2 20 AF', s(0), '8D', song, 'AF', s(2), '8D', tempo,
    'A2 EC 00 BF', s(10), '9D', tracks, 'CA CA 10 F5',
    'E2 20 AF', s(4), '8D', on, 'A9 00 8F', s(4), 'EE', lock,
  )
  const body = bytesOf('C2 20 A5 34 CF', s(8), 'D0', rest.length, rest)
  const restore = bytesOf('22', long24(init), '08 DA E2 20 C2 10 AF', s(4), 'F0', body.length, body, 'FA 28 6B')
  return { save, restore }
}
// The prefixes the two pieces start with, to know a ROM that has them.
const ORGAN_SAVE_START = hexBytes('08DAE220C210CE')
const ORGAN_SAVE_LENGTH = 76
function organPlaces(rom: Uint8Array): Placed[] | null {
  const moved = shift(rom)
  const ram = ORGAN_RAM.find((layout) => layout.shift === moved)
  const saveFound = only(rom, ORGAN_SAVE_SITE)
  const restoreFound = only(rom, ORGAN_RESTORE_SITE)
  if (!ram || saveFound < 0 || restoreFound < 0) return null
  const [saveSite, restoreSite] = [saveFound + 8, restoreFound + 25]
  const target = (site: number) => loRomOffset(rom[site + 3], readU16(rom, site + 1))
  const operand = (offset: number) => rom[offset] | (rom[offset + 1] << 8) | (rom[offset + 2] << 16)
  // In a ROM that has it, the calls' own targets are in the code: the save's jml at its end, the restore's jsl at
  // its start.
  const block = target(saveSite)
  const isIn = block >= 0 && block + ORGAN_SAVE_LENGTH < rom.length && same(rom, block, ORGAN_SAVE_START)
  const fade = isIn ? operand(block + ORGAN_SAVE_LENGTH - 3) : operand(saveSite + 1)
  const init = isIn ? operand(block + ORGAN_SAVE_LENGTH + 1) : operand(restoreSite + 1)
  const { save, restore } = organCode(ram.shift, ram.at, fade, init)
  if (save.length !== ORGAN_SAVE_LENGTH) return null
  const placed = withFarCode(rom, saveSite, bytesOf('22', long24(fade)), 0, bytesOf(save, restore))
  if (!placed) return null
  const room = placed[1].at
  if (isIn && loRomOffset(rom[restoreSite + 3], readU16(rom, restoreSite + 1)) !== room + save.length) return null
  return [
    ...placed,
    { at: restoreSite, original: bytesOf('22', long24(init)), hacked: bytesOf('22', word(loRomAddress(room + save.length)), loRomBank(room + save.length, 0x80)) },
  ]
}

// ------------------------------------------------------ intermission report
// As on the Genesis (hacks.ts, intermissionReport): Match Viewer's code (snesintreportcode.ts) shows facts about the
// game in the ticker box between periods. Intermission's jsl Intermission_ticker becomes jsl to the code, and
// IntermissionTick's lda demoflag / beq IntermissionTick_done (5 bytes) jml to its +$40 and a nop; the code does those
// steps itself. Each build's copy calls the game's routines at that build's addresses, so the hack is offered only on
// the builds Match Viewer made it for (the 1 MB game, McMarkis's 2 MB LoROM build and the SA-1 builds), each known by
// its routines starting as Match Viewer's patterns have them at its addresses and its team records' bank.
// NewTicker3Pos, which moves between the SA-1 builds, is found by its bytes in bank $9C. The code's RAM is as Match
// Viewer built it ($7E:EF00, $6C bytes) on LoROM, checked against NOSE4Web's other hacks; on SA-1 moved from their
// $40:4800 to $40:5700, as the season shootout's save reaches $40:4810 up. Match Viewer's versions 1 and 2 (28
// November 2026: version 1 before the period word knew overtime, version 2 before one period index served both the
// 'scored N in <period>' fact and the period word) are recognised where they are in, as earlier versions, and
// replaced by version 3 when the hacks are applied with the update (or taken out).
interface IrBuild {
  code: string
  // Version 1's and version 2's code for this build.
  v1: string
  v2: string
  // The low variables' shift: 0, or $6000 on SA-1.
  low: number
  // Intermission (the jsl to Intermission_ticker, hookA, is in its first $100 bytes) and IntermissionTick, the
  // second hook, which has Intermission_ticker $19 bytes before it and IntermissionTick_done $27 bytes after.
  intermission: number
  hookA: number
  tick: number
  print: number
  framer: number
  goalies: number
  playerRec: number
  teamBank: number
}
const IR_BUILDS: IrBuild[] = [
  { code: SNES_INTREPORT_RETAIL, v1: SNES_INTREPORT_RETAIL_V1, v2: SNES_INTREPORT_RETAIL_V2, low: 0, intermission: 0x9fa2a6, hookA: 0x9fa2e6, tick: 0x9fa393, print: 0x9ec7be, framer: 0x9d8000, goalies: 0x9ed300, playerRec: 0x9fc732, teamBank: 0x9c },
  { code: SNES_INTREPORT_2MB, v1: SNES_INTREPORT_2MB_V1, v2: SNES_INTREPORT_2MB_V2, low: 0, intermission: 0x9fa2b5, hookA: 0x9fa2f5, tick: 0x9fa3a2, print: 0x9ec806, framer: 0x9d8000, goalies: 0x9ed352, playerRec: 0x9fc770, teamBank: 0xa1 },
  { code: SNES_INTREPORT_SA1, v1: SNES_INTREPORT_SA1_V1, v2: SNES_INTREPORT_SA1_V2, low: 0x6000, intermission: 0x9fa30f, hookA: 0x9fa34f, tick: 0x9fa3fc, print: 0x9ec826, framer: 0x9d8000, goalies: 0x9ed383, playerRec: 0x9fc842, teamBank: 0xa1 },
]
// Match Viewer's patterns (.. any byte): Intermission_ticker up to IntermissionTick, IntermissionTick after its first
// test (to IntermissionTick_done's lda #0 / rtl), Intermission, print, Framer, GetGoalieCount and GetPlayerNamePointer
// (these two with the team records' bank), NewTicker3Pos (its control record, then 26 spaces).
const IR_TICKER = 'ad....30060f......d00b22......a5a98d....30e94c....'
const IR_TICK = 'a58338ed....c95001901722......af......cd....d0e322......a908001c....a900006b'
const IR_INTERMISSION = '22......a90000a01e0099....888810f9a583a4858d....8c....a901001c....ad....c90400f002'
const IR_PRINT = 'daa00200ad....0a0a0a0a0a6d....0a6d....aaaf......6f......0d....8514'
const IR_FRAMER = 'da5aaf......186f......0d....85c5a99c00850ea98680850c20....a5c94acd....b003'
const irGoalies = (bank: number) => `a591a8a9${hex8(bank)}0085c7b9....85c5a00a001877c585c564a5a7c5ebe6a50a0a`
const irPlayerRec = (bank: number) => `a9${hex8(bank)}00858ba491b9....8589a000001867898589800aa5891867896908008589c6a5`
const IR_NT3 = '0500..0217' + '0500..0217' + '1c00' + '20'.repeat(26)
const IR_NT3_BANK = 0x9c
const IR_TICK_ENTRY = 0x40
const NOT_IR_BUILD =
  "The intermission report is made for the 1 MB game and McMarkis's 2 MB and SA-1 builds. This ROM's code is different, so it is not offered."
const NOT_BOT_BUILD = "The ROM bot is made for the SA-1 builds (McMarkis's, and those made from it such as the World Cup ones), so it is not offered for this ROM."
const NOT_NLC_BUILD =
  "This option is made for the 1 MB game and McMarkis's 2 MB and SA-1 builds. This ROM's code is different, so it is not offered."

const fitsAt = (rom: Uint8Array, address: number, pattern: string) => {
  const at = loRomOffset(address >> 16, address & 0xffff)
  const bytes = pattern.match(/../g)!
  return at + bytes.length <= rom.length && bytes.every((pair, i) => pair === '..' || rom[at + i] === parseInt(pair, 16))
}

// The build this ROM is, with its NewTicker3Pos (a word in bank $9C), or null if none.
function irBuild(rom: Uint8Array): { build: IrBuild; nt3: number } | null {
  const table = findSnesTeamTable(rom)
  const teamBank = table ? rom[table.offset + 2] : -1
  const build = IR_BUILDS.find(
    (b) =>
      b.teamBank === teamBank &&
      fitsAt(rom, b.tick - 0x19, IR_TICKER) &&
      fitsAt(rom, b.tick + 5, IR_TICK) &&
      fitsAt(rom, b.intermission, IR_INTERMISSION) &&
      fitsAt(rom, b.print, IR_PRINT) &&
      fitsAt(rom, b.framer, IR_FRAMER) &&
      fitsAt(rom, b.goalies, irGoalies(b.teamBank)) &&
      fitsAt(rom, b.playerRec, irPlayerRec(b.teamBank)),
  )
  if (!build) return null
  const start = loRomOffset(IR_NT3_BANK, 0x8000)
  const found = start < rom.length ? findCodeAll(rom.subarray(start, start + 0x8000), IR_NT3) : []
  return found.length === 1 ? { build, nt3: loRomAddress(found[0].at) } : null
}

// The build's code for `at` in the ROM, reading NewTicker3Pos at `nt3`.
// `ramMove`: added to every RAM field (the SA-1 builds' block moved clear of the season shootout's save).
// `version`: which version's code this is (its fields differ).
export function snesIntermissionCode(code: string, nt3: number, at: number, ramMove = 0, version: 1 | 2 | 3 = 3): Uint8Array {
  const [code16, code24, ram16] =
    version === 1
      ? [SNES_INTREPORT_CODE16_V1, SNES_INTREPORT_CODE24_V1, SNES_INTREPORT_RAM16_V1]
      : version === 2
        ? [SNES_INTREPORT_CODE16_V2, SNES_INTREPORT_CODE24_V2, SNES_INTREPORT_RAM16_V2]
        : [SNES_INTREPORT_CODE16, SNES_INTREPORT_CODE24, SNES_INTREPORT_RAM16]
  const bytes = hexBytes(code)
  bytes.set(word(nt3), SNES_INTREPORT_NT3)
  if (ramMove) for (const field of ram16) bytes.set(word(readU16(bytes, field) + ramMove), field)
  for (const field of code16) bytes.set(word(readU16(bytes, field) + loRomAddress(at) - 0x8000), field)
  // A long address (the code's own tables, read with lda long,x): its address moves with the code as a 16-bit field
  // does, and its bank is the code's (Match Viewer, 2026-11-28: only the bank moved at first, and the game froze at a
  // period's end).
  for (const field of code24) {
    bytes.set(word(readU16(bytes, field) + loRomAddress(at) - 0x8000), field)
    bytes[field + 2] = loRomBank(at, 0x80)
  }
  return bytes
}

// ------------------------------------------------------------------------------------- box-score QR code
// As on the Genesis (hacks.ts, boxScoreQr): X on Player Stats after the game (gsp 4, not a highlight's stats)
// shows the box score as a QR code for the Box scores page (boxqr.ts, docs/asm/boxqr65816.asm). Its place is
// PlayerStatsScreen_loop's jsl ProcessInputWithRepeat, which becomes a jsl to the code; detected as in where that
// calls the code. It carries the counts in the ROM as it is built, so it comes out before the other hacks change
// and goes back in after them (applySnesHacks), in one bank's free room, the ROM grown to 2 MB where none has it.
function boxQrPlaces(rom: Uint8Array): Placed[] | null {
  const site = findSnesQrSite(rom)
  if (!site) return null
  const target = snesQrTarget(rom, site)
  if (target === undefined) return null
  const hacked = target === null ? bytesOf('22FFFFFF') : rom.slice(site.site, site.site + 4)
  return [{ at: site.site, original: site.original, hacked }]
}

function boxQrExtras(rom: Uint8Array, s: number): BoxExtras {
  const on = (hack: SnesHack) => {
    const places = placesOf(rom, hack, null)
    return !!places && places.every((place) => holds(rom, place, 'hacked'))
  }
  return {
    ...snesQrExtras(s, { giveaways: on('giveaways'), blocks: on('blockedShots'), pimIsChecks: false }),
    ...(on('bodychecks') && only(rom, CLEAR_PLAYER_CHECKS) < 0 && { checks: { home: BODYCHECKS_GIVEN + s, away: BODYCHECKS_GIVEN + s + 26 } }),
  }
}

function withBoxQr(rom0: Uint8Array): Uint8Array {
  const site = findSnesQrSite(rom0)
  const s = shift(rom0)
  if (!site || s === null) throw new SnesHackError(`${SNES_HACK_TITLES.boxScoreQr} cannot be changed: this ROM's Player Stats are not as the game has them.`)
  const spec = snesBoxSpec(BOX_CAPACITY, s, boxQrExtras(rom0, s))
  return snesQrApply(rom0, site, spec, 0x1630 + s, (rom, size) => {
    const kept = keptBanks(rom)
    let at = freeSpace(rom, size, kept)
    if (at < 0 && rom.length < SNES_GROWN_SIZE) {
      rom = grownSnesRom(rom)
      at = freeSpace(rom, size, kept)
    }
    if (at < 0) throw new SnesHackError(`${SNES_HACK_TITLES.boxScoreQr} needs ${size} bytes of free room in one piece, which this ROM does not have.`)
    return { rom: rom === rom0 ? rom.slice() : rom, at }
  })
}

// The QR code from the game-over menu, and after the game (boxScoreQrAfter). Pausemode_menu gives the menu at gsp 4
// (not in a shootout) 15 items (lda #$000F / sta pmenucount), list 1 of PauseMenuHandlers (long pointers, loaded by
// PauseMenuPoll as lda #bank / sta a0+2 / lda #PauseMenuHandlers+132 / sta a0) and of PauseMenuItems (records of a
// length word and the text, loaded alike by SetupPauseScreen, +429). The count becomes 16, and the two loads point
// at NOSE4Web's copies of the two lists, with "QR Code" last; its handler is PauseGameStats' (lda d1 / bit #$8080 /
// bne / jmp PauseMenuPoll / jsl StatsReport / jsl ExitStatsScreen / bra PauseSubmenuDone) with StatsReport's start
// (lda VisTeam / sta.l setupvis / lda HomeTeam / sta.l setuphome / jsl SetupScreen) then the code's ShowCode in
// place of the rest of StatsReport. After the game: PeriodOver's jsl Intermission (after the three stars, every
// period) becomes jsl AFTER: at gsp 4 and not in a shootout (as the menu is chosen), sfpj (the menu's pad, not yet
// chosen there) set to the first pad with a team (pad 1 with none) and put back after, the same show and
// ExitStatsScreen (whose FadeIn and ScreenOn leave the rink as PeriodOver had it), then jml Intermission.
interface SnesQrMenuSite {
  count: number
  handlerLoad: number
  textLoad: number
  handlers: number
  texts: number
  items: number
  poll: number
  statsExit: number
  done: number
  prologue: Uint8Array
  d1: number
  gsp: number
  shootoutmode: number
  sfpj: number
  cont1team: number
  hook: number
}

const QR_MENU_LOADS = 'a9..00858ba9....858980..'.repeat(5) + 'a9..00858ba9....8589'
const QR_SNES_ITEM_TEXT = 'QR Code'
// The code's parts: the item's handler, AFTER, the show; then the original lists' addresses (longs), the copies.
const QR_MENU_AFTER = 23
const QR_MENU_SHOW = 77
const QR_MENU_ORIGINALS = QR_MENU_SHOW + 18 + 5
const QR_MENU_COPIES = QR_MENU_ORIGINALS + 8
// ShowCode in BOXQR65816 (boxqr.ts).
const SNES_QR_SHOW = 0x89
const long32 = (rom: Uint8Array, at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)
// The SNES address (bank $80 up) of a ROM offset.
const snesLong = (at: number) => (loRomBank(at, 0x80) << 16) | loRomAddress(at)

function snesQrMenuSite(rom: Uint8Array): SnesQrMenuSite | null {
  const menu = only(rom, 'ad....f007ad....d033803fad....c90400f00dad....d016800022......8038a9..008d....a901008d....802a')
  if (menu < 0) return null
  const loads = findCodeAll(rom, QR_MENU_LOADS).map(({ at }) => at)
  const third = (deltas: number[]) => {
    const found = loads.filter((at) => {
      // The first three (lists 0, 5 and 1) may point at NOSE4Web's copies (the shot map's, the QR code's): the last
      // three are the game's.
      const first = readU16(rom, at + 42) - deltas[3]
      return deltas.every((d, i) => i < 3 || (readU16(rom, at + 12 * i + 6) === first + d && rom[at + 12 * i + 1] === rom[at + 37]))
    })
    return found.length === 1 ? found[0] + 24 : -1
  }
  const handlerLoad = third([0, 64, 132, 192, 228, 252])
  const textLoad = third([0, 210, 429, 626, 732, 808])
  const hookAt = only(rom, '22......22......22......ad' + hexOf(rom.subarray(menu + 13, menu + 15)) + 'c90400d004')
  // Intermission's search for the menu's pad (another routine has the same): sfpj and cont1team.
  const padSearches = findCodeAll(rom, 'a9ffff8d(....)a0feffc8c8c00a00b00cb9(....)f0f449ffff1a8d').map(({ groups }) => groups.join())
  const pads = padSearches.length > 0 && padSearches.every((g) => g === padSearches[0]) ? findCodeAll(rom, 'a9ffff8d....a0feffc8c8c00a00b00cb9')[0].at : -1
  if (handlerLoad < 0 || textLoad < 0 || hookAt < 0 || pads < 0) return null
  const pointer = (load: number) => (rom[load + 1] << 16) | readU16(rom, load + 6)
  const handlers = pointer(handlerLoad)
  const texts = pointer(textLoad)
  // The game's own count, or with the menu in, one less.
  const items = rom[menu + 34] - (qrMenuCodeAt(rom, handlers) ? 1 : 0)
  if (items < 3 || items > 30) return null
  const stats = long32(rom, loRomOffset(handlers >> 16, handlers & 0xffff) + 8)
  const h = loRomOffset(stats >> 16, stats & 0xffff)
  const d1 = rom[h + 1]
  if (!same(rom, h, bytesOf('A5', d1, '898080 D003 4C')) || rom[h + 10] !== 0x22 || rom[h + 14] !== 0x22 || rom[h + 18] !== 0x80) return null
  const report = long32(rom, h + 11)
  const r = loRomOffset(report >> 16, report & 0xffff)
  const prologue = rom.slice(r, r + 18)
  if (![0, 7].every((o) => prologue[o] === 0xad && prologue[o + 3] === 0x8f) || prologue[14] !== 0x22) return null
  return {
    count: menu + 34,
    handlerLoad,
    textLoad,
    handlers,
    texts,
    items,
    poll: (stats & 0xff0000) | readU16(rom, h + 8),
    statsExit: long32(rom, h + 15),
    done: (stats & 0xff0000) | ((stats + 20 + ((rom[h + 19] << 24) >> 24)) & 0xffff),
    prologue,
    d1,
    gsp: readU16(rom, menu + 13),
    shootoutmode: readU16(rom, menu + 1),
    sfpj: readU16(rom, pads + 4),
    cont1team: readU16(rom, pads + 17),
    hook: hookAt + 8,
  }
}

// The code for `base` (a SNES address): Intermission the game's, ShowCode the box-score code's.
function qrMenuCode(site: SnesQrMenuSite, base: number, intermission: number, showCode: number): Uint8Array {
  const show = base + QR_MENU_SHOW
  const code = asm65([
    // The item.
    bytesOf('A5', site.d1, '898080 D004 5C', long24(site.poll)),
    bytesOf('22', long24(show), '22', long24(site.statsExit), '5C', long24(site.done)),
    // AFTER.
    bytesOf('AD', word(site.gsp), 'C90400'),
    { branch: BNE, to: 'go' },
    bytesOf('AD', word(site.shootoutmode)),
    { branch: BNE, to: 'go' },
    bytesOf('AD', word(site.sfpj), '48 A00000'),
    { label: 'pad' },
    bytesOf('B9', word(site.cont1team)),
    { branch: BNE, to: 'found' },
    'C8C8 C00A00',
    { branch: BCC, to: 'pad' },
    'A00000',
    { label: 'found' },
    bytesOf('8C', word(site.sfpj), '22', long24(show), '22', long24(site.statsExit), '68 8D', word(site.sfpj)),
    { label: 'go' },
    bytesOf('5C', long24(intermission)),
    // The show.
    site.prologue,
    bytesOf('22', long24(showCode), '6B'),
  ])
  if (code.length !== QR_MENU_ORIGINALS || code[QR_MENU_AFTER] !== 0xad || code[QR_MENU_SHOW] !== 0xad) throw new Error('QR menu code layout')
  return code
}

// Whether the handler list at `handlers` (a SNES address) is a copy of NOSE4Web's: the code before it.
function qrMenuCodeAt(rom: Uint8Array, handlers: number): boolean {
  const base = loRomOffset(handlers >> 16, handlers & 0xffff) - QR_MENU_COPIES
  return base >= 0 && rom[base] === 0xa5 && same(rom, base + 2, bytesOf('898080 D004 5C')) && rom[base + QR_MENU_AFTER] === 0xad
}

// The menu's code in the ROM: its offset and where its parts' addresses are, or null.
function snesQrMenuIn(rom: Uint8Array, site: SnesQrMenuSite): { base: number; intermission: number } | null {
  if (!qrMenuCodeAt(rom, site.handlers)) return null
  const base = loRomOffset(site.handlers >> 16, site.handlers & 0xffff) - QR_MENU_COPIES
  const intermission = long32(rom, base + QR_MENU_SHOW - 3)
  const showCode = long32(rom, base + QR_MENU_SHOW + 19)
  return same(rom, base, qrMenuCode(site, snesLong(base), intermission, showCode)) ? { base, intermission } : null
}

// The game's jsl Intermission, whether or not the after hook holds the place.
function qrAfterPlaces(rom: Uint8Array): Placed[] | null {
  const site = snesQrMenuSite(rom)
  if (!site) return null
  const menu = snesQrMenuIn(rom, site)
  const original = bytesOf('22', long24(menu ? menu.intermission : long32(rom, site.hook + 1)))
  return [{ at: site.hook, original, hacked: menu ? bytesOf('22', long24(snesLong(menu.base) + QR_MENU_AFTER)) : bytesOf('22FFFFFF') }]
}

function snesQrMenuRemove(rom: Uint8Array): void {
  const site = snesQrMenuSite(rom)
  const menu = site && snesQrMenuIn(rom, site)
  if (!site || !menu) return
  const { base } = menu
  if (same(rom, site.hook, bytesOf('22', long24(snesLong(base) + QR_MENU_AFTER)))) rom.set(bytesOf('22', long24(menu.intermission)), site.hook)
  rom[site.count] = site.items
  for (const [load, at] of [[site.handlerLoad, QR_MENU_ORIGINALS], [site.textLoad, QR_MENU_ORIGINALS + 4]]) {
    const was = long32(rom, base + at)
    rom[load + 1] = was >> 16
    rom.set(word(was), load + 6)
  }
  const texts = loRomOffset(site.texts >> 16, site.texts & 0xffff)
  let end = texts
  for (let i = 0; i <= site.items; i++) end += readU16(rom, end)
  rom.fill(0xff, base, end)
}

// The menu's item (and, with `after`, the code after the game) for the box-score code at `qr` (its offset).
function snesQrMenuApply(rom0: Uint8Array, qr: number, after: boolean): Uint8Array {
  const site = snesQrMenuSite(rom0)
  if (!site || snesQrMenuIn(rom0, site)) return rom0
  const handlers = loRomOffset(site.handlers >> 16, site.handlers & 0xffff)
  const texts = loRomOffset(site.texts >> 16, site.texts & 0xffff)
  let textsEnd = texts
  for (let i = 0; i < site.items; i++) textsEnd += readU16(rom0, textsEnd)
  const textCopy = rom0.slice(texts, textsEnd)
  const size = QR_MENU_COPIES + (site.items + 1) * 4 + textCopy.length + 2 + QR_SNES_ITEM_TEXT.length
  let rom = rom0
  const kept = keptBanks(rom)
  let at = freeSpace(rom, size, kept)
  if (at < 0 && rom.length < SNES_GROWN_SIZE) {
    rom = grownSnesRom(rom)
    at = freeSpace(rom, size, kept)
  }
  if (at < 0) throw new SnesHackError(`${SNES_HACK_TITLES.boxScoreQr} needs ${size} bytes of free room in one piece, which this ROM does not have.`)
  if (rom === rom0) rom = rom.slice()
  const base = snesLong(at)
  const blob = new Uint8Array(size)
  blob.set(qrMenuCode(site, base, long32(rom, site.hook + 1), snesLong(qr) + SNES_QR_SHOW))
  blob.set([...long24(site.handlers), 0, ...long24(site.texts), 0], QR_MENU_ORIGINALS)
  blob.set(rom.subarray(handlers, handlers + site.items * 4), QR_MENU_COPIES)
  blob.set([...long24(base), 0], QR_MENU_COPIES + site.items * 4)
  const textAt = QR_MENU_COPIES + (site.items + 1) * 4
  blob.set(textCopy, textAt)
  blob.set([...word(2 + QR_SNES_ITEM_TEXT.length), ...Array.from(QR_SNES_ITEM_TEXT, (c) => c.charCodeAt(0))], textAt + textCopy.length)
  rom.set(blob, at)
  rom[site.count] = site.items + 1
  for (const [load, copy] of [[site.handlerLoad, base + QR_MENU_COPIES], [site.textLoad, base + textAt]]) {
    rom[load + 1] = copy >> 16
    rom.set(word(copy), load + 6)
  }
  if (after) rom.set(bytesOf('22', long24(base + QR_MENU_AFTER)), site.hook)
  return rom
}

// An earlier version of the box-score QR code: no QR Code item where the menu could take it.
function snesQrMenuMissing(rom: Uint8Array): boolean {
  const site = snesQrMenuSite(rom)
  return !!site && !snesQrMenuIn(rom, site)
}

// ------------------------------------------------------------------------------------- shot map
// As on the Genesis (hacks.ts, shotMap): every shot noted where it was taken, and Shot Map in the pause menu (lists
// 0 and 5: list 0 is the menu between periods, and in play when the team has no time-out left), and the game-over
// menu (list 1). The code is docs/asm/shotmap65816.asm (snesshotmap.ts); the hooks, each a jsl to it (and nops):
// doshot's lda #sf2shot / tsb sflags, ChkShotStat's lda #sf2shot / trb sflags (its first bytes; the bne after sees
// the Z the code's own trb leaves), Goal's jsl ChkShotStat (the one followed by jsl freezewindow / lda #$1E / sta
// replaydelay), a2touchpuck's lda #sf2shot / trb sflags (before jsl a2offsides / ldy a2), and ScoutingReport's lda #1
// / sta.l matchupphotos (each game's start, after the season shootout's StartGame_go as before: the notes are
// cleared there and not in the shootout). The menu's lists are copied, with Shot Map last, and the loads (as the QR
// code's, snesQrMenuSite) point at the copies, the counts (ChoosePauseMenu's lda #$11 and #$10, Pausemode_menu's
// lda #$000F) one more; the item is PauseGameStats' with StatsReport's start, then the code's show. All in one bank's
// free room, the ROM grown to 2 MB where none has it. The QR code's menu copies go on top of these: it comes out
// before this changes and goes back after (applySnesHacks). The notes: $7E:EA00-$ECFB, or in the SA-1 builds
// $40:5D00-$5FFB (BW-RAM; their gameplay runs on the SA-1, which has no work RAM at $7E).
const SM_SHOT = 'a9....1c(....)9d....8e(....)ec....f0034c....a901008301'
// ChoosePauseMenu, then its window clamp: lda psfirst / clc / adc #5 / cmp pmenucount / bcc / dec psfirst.
const SM_CHOOSE = 'a9..008d....a905008d....80..a9..008d....a900008d....ad....1869..00cd....9003ce....'
// The clamp's 5 (MV, 2026-12-15): Pausemode_menu calls ChoosePauseMenu (lists 0 and 5) each time the menu comes back
// from an item, and the clamp takes psfirst one back when psfirst + 5 >= pmenucount, so a window on the list's last
// five items comes back one up, its last item (with the shot map, Shot Map, where the cursor still is) under the box.
// The game-over list (1) does not go through it. With 4 the clamp moves the window only when it would run past the
// list's end (psfirst + 5 > pmenucount, after a time-out shortens list 5 to list 0), so the window comes back as it was.
const SM_WINDOW = 31
const SM_ITEM_TEXT = 'Shot Map'
const SM_RECORD = 30
const SM_ITEM_CODE = 46
const NOT_SHOTMAP_BUILD = "The shot map is made for the 1 MB game and McMarkis's 2 MB and SA-1 builds. This ROM's code is different, so it is not offered."
const SM_ENTRIES = [SNES_SHOTMAP_SHOT, SNES_SHOTMAP_COUNT, SNES_SHOTMAP_TOUCH, SNES_SHOTMAP_GOAL, SNES_SHOTMAP_START]

interface ShotMapSites {
  shift: number
  // doshot's, ChkShotStat's, a2touchpuck's, Goal's and ScoutingReport's places, in that order.
  at: number[]
  originals: Uint8Array[]
  // The code's offset when it is in.
  base: number | null
  // Whether the code in is an earlier version (replaced when the hacks are next applied).
  outdated: boolean
  // puckbody's return address from its jsl a2touchpuck (the jsl + 3, 16 bits): the code's body-stop test.
  body: number
}

function shotMapSites(rom: Uint8Array): ShotMapSites | null {
  const s = shift(rom)
  if (s === null) return null
  const sflags = 0x15d8 + s
  const sf = hexOf(Uint8Array.from(word(sflags)))
  const clock = hexOf(Uint8Array.from(word(0x15d6 + s)))
  const photos = s ? 0x403474 : 0x7e3474
  const one = (plain: string, hooked: string, skip = 0) => {
    const found = [...findCodeAll(rom, plain), ...findCodeAll(rom, hooked)]
    return found.length === 1 ? found[0].at + skip : -1
  }
  const shots = findCodeAll(rom, SM_SHOT)
  if (shots.length !== 1 || shots[0].groups[0] !== sflags || shots[0].groups[1] !== 0x0d29 + s) return null
  const shot = one(SM_SHOT + 'a900100c' + sf, SM_SHOT + '22......eaea', 25)
  const count = one('a900101c' + sf + 'd0034c....ad' + clock + 'f0034c', '22......eaead0034c....ad' + clock + 'f0034c')
  const touch = one('a900101c' + sf + '22......a491ad', '22......eaea22......a491ad')
  const start = one('a901008f' + hexOf(Uint8Array.from(long24(photos))) + '9c....22', '22......eaeaea9c....22')
  // puckbody's jsl a2touchpuck (.t2), as blocked shots finds it (its lda puckz / cmp #8 or that option's jsl there): a
  // touch from there is a body stop, the only one that makes a shot blocked (the user's choice, 2026-12-16).
  const bodies = [...findCodeAll(rom, 'ad....c90800100aa5..290f00f0034c....22'), ...findCodeAll(rom, '22......eaea100aa5..290f00f0034c....22')]
  if (shot < 0 || count < 0 || touch < 0 || start < 0 || bodies.length !== 1) return null
  const body = (snesLong(bodies[0].at + 18) + 3) & 0xffff
  let base: number | null = null
  let outdated = false
  if (rom[start] === 0x22) {
    base = loRomOffset(rom[start + 3], readU16(rom, start + 1)) - SNES_SHOTMAP_START
    const version = snesShotCodeVersion(rom, base, s)
    if (version === null) return null
    outdated = version > 0
  }
  const chk = snesLong(count)
  const goalCall = '22' + hexOf(Uint8Array.from(long24(base === null ? chk : snesLong(base) + SNES_SHOTMAP_GOAL))) + '22......'
  // What follows is the replay after a goal's jsl where that option is in.
  const goals = [...findCodeAll(rom, goalCall + 'a91e008d'), ...findCodeAll(rom, goalCall + '22......eaea64')]
  if (goals.length !== 1) return null
  return {
    shift: s,
    at: [shot, count, touch, goals[0].at, start],
    originals: [bytesOf('A90010 0C', word(sflags)), bytesOf('A90010 1C', word(sflags)), bytesOf('A90010 1C', word(sflags)), bytesOf('22', long24(chk)), bytesOf('A90100 8F', long24(photos))],
    base,
    outdated,
    body,
  }
}

// Whether the shot map is in as an earlier version of its code.
export function snesShotMapOutdated(rom: Uint8Array): boolean {
  return shotMapSites(rom)?.outdated ?? false
}

// The hooks to the code at `base` (an offset).
const shotMapHooks = (sites: ShotMapSites, base: number) =>
  SM_ENTRIES.map((entry, i) => bytesOf('22', long24(snesLong(base) + entry), new Array(sites.originals[i].length - 4).fill(0xea)))

function shotMapPlaces(rom: Uint8Array): Placed[] | null {
  const sites = shotMapSites(rom)
  if (!sites) return null
  const hooks = sites.base === null ? null : shotMapHooks(sites, sites.base)
  return sites.at.map((at, i) => ({ at, original: sites.originals[i], hacked: hooks ? hooks[i] : bytesOf('22FFFFFF', new Array(sites.originals[i].length - 4).fill(0xea)) }))
}

// The menu's three lists: 0 (its count ChoosePauseMenu's second lda), 5 (its first) and 1 (Pausemode_menu's).
function shotMapLists(rom: Uint8Array, site: SnesQrMenuSite, choose: number) {
  const pointer = (load: number) => (rom[load + 1] << 16) | readU16(rom, load + 6)
  return [
    { handlerLoad: site.handlerLoad - 24, textLoad: site.textLoad - 24, count: choose + 15 },
    { handlerLoad: site.handlerLoad - 12, textLoad: site.textLoad - 12, count: choose + 1 },
    { handlerLoad: site.handlerLoad, textLoad: site.textLoad, count: site.count },
  ].map((list) => ({ ...list, handlers: pointer(list.handlerLoad), texts: pointer(list.textLoad), items: rom[list.count] }))
}

// The items of the menu's lists 0, 5 and 1 (between periods, the pause with a time-out, game over), as the ROM has
// them now, and their handlers (SNES addresses); for the tests.
export function snesMenuLists(rom: Uint8Array): { texts: string[]; handlers: number[] }[] | null {
  const menu = snesQrMenuSite(rom)
  const choose = only(rom, SM_CHOOSE)
  if (!menu || choose < 0) return null
  return shotMapLists(rom, menu, choose).map((list) => {
    let at = loRomOffset(list.texts >> 16, list.texts & 0xffff)
    const handlersAt = loRomOffset(list.handlers >> 16, list.handlers & 0xffff)
    const texts: string[] = []
    const handlers: number[] = []
    for (let i = 0; i < list.items; i++) {
      const length = readU16(rom, at)
      texts.push(String.fromCharCode(...rom.subarray(at + 2, at + length)))
      at += length
      handlers.push(long32(rom, handlersAt + 4 * i) & 0xffffff)
    }
    return { texts, handlers }
  })
}

// The item: PauseGameStats' (B or A, else back to PauseMenuPoll; the show; ExitStatsScreen; PauseSubmenuDone), the
// show StatsReport's start then the code's.
function shotMapItemCode(site: SnesQrMenuSite, item: number, show: number): Uint8Array {
  const code = bytesOf('A5', site.d1, '898080 D004 5C', long24(site.poll), '22', long24(item + 23), '22', long24(site.statsExit), '5C', long24(site.done), site.prologue, '22', long24(show), '6B')
  if (code.length !== SM_ITEM_CODE) throw new Error('shot map item code layout')
  return code
}

// The end of the smallest free run ($FF bytes, in one bank not kept) with room for `size` and a byte before, so the
// big runs stay for the QR code (26 KB in one bank), which goes in after; -1 if none.
function smallestRoom(rom: Uint8Array, size: number, kept: number[]): number {
  let best = -1
  let bestLength = Infinity
  for (let bank = 0; bank * 0x8000 < rom.length; bank++) {
    if (kept.includes(bank | 0x80)) continue
    const end = Math.min(rom.length, (bank + 1) * 0x8000)
    let start = -1
    for (let i = bank * 0x8000; i <= end; i++) {
      if (i < end && rom[i] === 0xff) {
        if (start < 0) start = i
        continue
      }
      if (start >= 0 && i - start - 1 >= size && i - start < bestLength) {
        best = i - size
        bestLength = i - start
      }
      start = -1
    }
  }
  return best
}

function shotMapApply(rom0: Uint8Array): Uint8Array {
  const sites = shotMapSites(rom0)
  const qr = findSnesQrSite(rom0)
  const menu = snesQrMenuSite(rom0)
  const choose = only(rom0, SM_CHOOSE)
  const table = findSnesTeamTable(rom0)
  if (!sites || !qr || !menu || choose < 0 || !table) throw new SnesHackError(NOT_SHOTMAP_BUILD)
  if (sites.base !== null) return rom0
  if (snesQrMenuIn(rom0, menu)) throw new Error('the QR code comes out before the shot map changes')
  const lists = shotMapLists(rom0, menu, choose).map((list) => {
    const texts = loRomOffset(list.texts >> 16, list.texts & 0xffff)
    let end = texts
    for (let i = 0; i < list.items; i++) end += readU16(rom0, end)
    const handlers = loRomOffset(list.handlers >> 16, list.handlers & 0xffff)
    return { ...list, handlerBytes: rom0.slice(handlers, handlers + list.items * 4), textBytes: rom0.slice(texts, end) }
  })
  const menuSize = SM_RECORD + lists.reduce((n, list) => n + (list.items + 1) * 4 + list.textBytes.length + 2 + SM_ITEM_TEXT.length, 0) + SM_ITEM_CODE
  const size = snesShotMapMenuAt() + menuSize
  let rom = rom0
  const kept = keptBanks(rom)
  let at = smallestRoom(rom, size, kept)
  if (at < 0 && rom.length < SNES_GROWN_SIZE) {
    rom = grownSnesRom(rom)
    at = smallestRoom(rom, size, kept)
  }
  if (at < 0) throw new SnesHackError(`${SNES_HACK_TITLES.shotMap} needs ${size} bytes of free room in one piece, which this ROM does not have.`)
  if (rom === rom0) rom = rom.slice()
  const base = snesLong(at)
  const blob = snesShotMapBlob(
    at,
    {
      shift: sites.shift,
      waitFrame: qr.waitFrame,
      readPads: qr.readPads,
      getpzjoy: qr.getpzjoy,
      forceblack: qr.forceblack,
      screenOn: qr.screenOn,
      chkShotStat: snesLong(sites.at[1]),
      d1: qr.d1,
      teams: snesLong(table.offset),
      body: sites.body,
    },
    menuSize,
  )
  const menuAt = snesShotMapMenuAt()
  const itemAt = size - SM_ITEM_CODE
  let o = menuAt + SM_RECORD
  const copies = lists.map((list, k) => {
    blob.set([...long24(list.handlers), 0, ...long24(list.texts), 0, ...word(list.items)], menuAt + 10 * k)
    const handlersAt = o
    blob.set(list.handlerBytes, o)
    blob.set([...long24(base + itemAt), 0], o + list.items * 4)
    o += (list.items + 1) * 4
    const textsAt = o
    blob.set(list.textBytes, o)
    o += list.textBytes.length
    blob.set([...word(2 + SM_ITEM_TEXT.length), ...Array.from(SM_ITEM_TEXT, (c) => c.charCodeAt(0))], o)
    o += 2 + SM_ITEM_TEXT.length
    return { handlersAt, textsAt }
  })
  blob.set(shotMapItemCode(menu, base + itemAt, base + SNES_SHOTMAP_SHOW), itemAt)
  rom.set(blob, at)
  lists.forEach((list, k) => {
    rom[list.count] = list.items + 1
    for (const [load, copy] of [[list.handlerLoad, copies[k].handlersAt], [list.textLoad, copies[k].textsAt]]) {
      rom[load + 1] = (base + copy) >> 16
      rom.set(word(base + copy), load + 6)
    }
  })
  shotMapHooks(sites, at).forEach((hook, i) => rom.set(hook, sites.at[i]))
  if (rom[choose + SM_WINDOW] === 5) rom[choose + SM_WINDOW] = 4
  return rom
}

function shotMapRemove(rom: Uint8Array): void {
  const sites = shotMapSites(rom)
  if (!sites || sites.base === null) return
  const base = sites.base
  const length = readU16(rom, base + SNES_SHOTMAP_PARAMS + 20)
  const menuAt = readU16(rom, base + SNES_SHOTMAP_PARAMS + 22)
  const menu = snesQrMenuSite(rom)
  const choose = only(rom, SM_CHOOSE)
  if (menu && choose >= 0) {
    if (snesQrMenuIn(rom, menu)) throw new Error('the QR code comes out before the shot map changes')
    const ours = (address: number) => {
      const at = loRomOffset(address >> 16, address & 0xffff)
      return at >= base && at < base + length
    }
    shotMapLists(rom, menu, choose).forEach((list, k) => {
      const record = base + menuAt + 10 * k
      if (!ours(list.handlers) || !ours(list.texts)) return
      for (const [load, was] of [[list.handlerLoad, long32(rom, record)], [list.textLoad, long32(rom, record + 4)]]) {
        rom[load + 1] = was >> 16
        rom.set(word(was), load + 6)
      }
      rom[list.count] = readU16(rom, record + 8)
    })
    if (rom[choose + SM_WINDOW] === 4) rom[choose + SM_WINDOW] = 5
  }
  sites.at.forEach((at, i) => rom.set(sites.originals[i], at))
  rom.fill(0xff, base, base + length)
}

function intermissionReportPlaces(rom: Uint8Array): Placed[] | null {
  const found = irBuild(rom)
  if (!found) return null
  const { build, nt3 } = found
  const hookA = loRomOffset(build.hookA >> 16, build.hookA & 0xffff)
  const tick = loRomOffset(build.tick >> 16, build.tick & 0xffff)
  const originalA = bytesOf('22', long24(build.tick - 0x19))
  const originalB = bytesOf('AD', word(0x0d2f + build.low), 'F0 22')
  const ramMove = build.low ? SNES_INTREPORT_SA1_RAM_MOVE : 0
  const placesAt = (room: number, code: Uint8Array) => {
    const bank = loRomBank(room, 0x80)
    return [
      { at: hookA, original: originalA, hacked: bytesOf('22', word(loRomAddress(room)), bank) },
      { at: tick, original: originalB, hacked: bytesOf('5C', word(loRomAddress(room + IR_TICK_ENTRY)), bank, 'EA') },
      { at: room, original: unused(code.length), hacked: code },
    ]
  }
  // Version 1 or 2 where the hook calls it: an earlier version, its room given back when it comes out.
  if (!same(rom, hookA, originalA) && rom[hookA] === 0x22) {
    const room = loRomOffset(rom[hookA + 3], readU16(rom, hookA + 1))
    for (const [code, version] of [[build.v2, 2], [build.v1, 1]] as const) {
      const old = room >= 0 ? snesIntermissionCode(code, nt3, room, ramMove, version) : null
      if (old && room + old.length <= rom.length && same(rom, room, old)) return placesAt(room, old).map((place, i) => (i === 2 ? { ...place, earlier: true } : place))
    }
  }
  const length = build.code.length / 2
  const room = farRoom(rom, hookA, originalA, length)
  if (room < 0 || room + length > rom.length) return null
  return placesAt(room, snesIntermissionCode(build.code, nt3, room, ramMove))
}

// The referee's code for each level, A times the multiplier, padded with NOPs to one length; none for the original.
const REFEREE_OFF = 2
const REFEREE_INTERFERENCE = [1, 2, 2, 3, 4]
const REFEREE_LENGTH = 13
const refereeCodes = (d0: number): (Uint8Array | null)[] =>
  [
    // x32: asl x5
    '0A0A0A0A0A',
    // x21: sta d0 / asl x2 / clc / adc d0 (x5) / asl x2 / clc / adc d0
    `85${hex8(d0)} 0A0A 18 65${hex8(d0)} 0A0A 18 65${hex8(d0)}`,
    null,
    // x11: sta d0 / asl x2 / clc / adc d0 (x5) / asl / clc / adc d0
    `85${hex8(d0)} 0A0A 18 65${hex8(d0)} 0A 18 65${hex8(d0)}`,
    // x7: sta d0 / asl x3 / sec / sbc d0
    `85${hex8(d0)} 0A0A0A 38 E5${hex8(d0)}`,
  ].map((text) => {
    if (text === null) return null
    const code = bytesOf(text, '6B')
    return bytesOf(code, new Array(REFEREE_LENGTH - code.length).fill(0xea))
  })
const hex8 = (value: number) => value.toString(16).padStart(2, '0')

// ------------------------------------------------------------ even-up calls
// As on the Genesis (hacks.ts, evenUpCalls): after two or more calls in a row against one team, that team's players
// roll a range half as big again (two thirds as many calls) and the other team's about two thirds (d0/2 + d0/8 +
// d0/32 + d0/128: no divide on the SA-1). checkagr ends with jml randomd0, d0 (direct page) the range, x the player
// who may be called, A and X 16-bit (abdulahmad NHL94SNES checkagr.asm); the jml goes to this code, which ends with
// it. The run is read from the end of the penalty log (PenSumLength $163C, a count of entries; PenSum $163E, 4 bytes
// an entry: time word, player byte with bit 7 for the visitors, penalty byte; $41 entries, then no more are kept).
// Entries at the same second for the same team are one call; one for the other team ends the run, and one of the run
// at that same second was matching penalties. A call reaches the log only at the whistle, so while one is pending
// (gmode $15D4 bit gmpendel, 8) the calls in PenBuf ($15DE, 32 words: penalty number, then the object with bit 7
// once called; 0 ends it, $34 a pruned entry, below $14 a stoppage such as a whistle or a goal, which is skipped, as is
// an object past 11; objects 0-5 home, 6-11 visitors) are the latest: one team's adds to a
// run against it or starts a new one, both teams' are matching penalties. The player's team: the byte at pfteam,x
// ($1503, nonzero visitors). RAM is $6000 further on in the SA-1 builds (shift). Locals on the stack; x and y kept.
const evenUpCode65 = (d0: number, s: number, random: Uint8Array) =>
  asm65([
    // after the pushes: s 1,s / n 3,s / T 5,s / y 7,s / x 9,s
    'DA 5A A9 0100 48 A9 0000 48 A9 FFFF 48',
    bytesOf('AD', word(0x163c + s)),
    { branch: BEQ, to: 'counted' },
    // A full log ($41 entries) keeps no later calls: its run is not the latest, so it is not read.
    'C9 4100',
    { branch: BCS, to: 'counted' },
    '3A 0A 0A A8',
    bytesOf('B9', word(0x1640 + s), '29 8000 83 05'),
    { label: 'loop' },
    bytesOf('B9', word(0x1640 + s), '29 8000 C3 05'),
    { branch: BEQ, to: 'ours' },
    bytesOf('B9', word(0x163e + s), 'C3 01'),
    { branch: BNE, to: 'counted' },
    'A3 03 3A 83 03',
    { branch: BRA, to: 'counted' },
    { label: 'ours' },
    bytesOf('B9', word(0x163e + s), 'C3 01'),
    { branch: BEQ, to: 'same' },
    '83 01 A3 03 1A 83 03',
    { label: 'same' },
    '88 88 88 88',
    { branch: BPL, to: 'loop' },
    { label: 'counted' },
    bytesOf('AD', word(0x15d4 + s), '29 0800'),
    { branch: BEQ, to: 'check' },
    'A2 0000 A0 0000',
    { label: 'pb' },
    bytesOf('B9', word(0x15de + s), '29 FF00'),
    { branch: BEQ, to: 'pbend' },
    // Only penalties ($14 on); $34 pruned; whistles, icing, offside, goals ($02-$12) and the puck (object 14) not.
    'C9 1400',
    { branch: BCC, to: 'pbnext' },
    'C9 3400',
    { branch: BEQ, to: 'pbnext' },
    bytesOf('B9', word(0x15de + s), 'EB 29 7F00 C9 0C00'),
    { branch: BCS, to: 'pbnext' },
    'C9 0600',
    { branch: BCS, to: 'vis' },
    '8A 09 0100 AA',
    { branch: BRA, to: 'pbnext' },
    { label: 'vis' },
    '8A 09 0200 AA',
    { label: 'pbnext' },
    'C8 C8 C0 4000',
    { branch: BCC, to: 'pb' },
    { label: 'pbend' },
    '8A',
    { branch: BEQ, to: 'check' },
    'C9 0300',
    { branch: BNE, to: 'one' },
    'A9 0000 83 03',
    { branch: BRA, to: 'check' },
    { label: 'one' },
    '3A',
    { branch: BEQ, to: 'pending' },
    'A9 8000',
    { label: 'pending' },
    'C3 05',
    { branch: BEQ, to: 'more' },
    '83 05 A9 0000 83 03',
    { label: 'more' },
    'A3 03 1A 83 03',
    { label: 'check' },
    'A3 03 C9 0200',
    { branch: BCC, to: 'done' },
    bytesOf('A3 09 AA BD', word(0x1503 + s), '29 FF00'),
    { branch: BEQ, to: 'home' },
    'A9 8000',
    { label: 'home' },
    'C3 05',
    { branch: BNE, to: 'other' },
    bytesOf('A5', d0, '4A 18 65', d0, '85', d0),
    { branch: BRA, to: 'done' },
    { label: 'other' },
    bytesOf('A5', d0, '4A 85', d0, '4A 4A 48 18 65', d0, '85', d0),
    bytesOf('68 4A 4A 48 18 65', d0, '85', d0),
    bytesOf('68 4A 4A 18 65', d0, '85', d0),
    { label: 'done' },
    '68 68 68 7A FA',
    bytesOf('5C', random),
  ])
// checkagr: lda #$0014 / sec / sbc aggress,x, the x16 (4 asl, or referee strictness's jsl), sta d0, ... and at +56 its
// jml randomd0, which every branch before it ends at.
function evenUpPlaces(rom: Uint8Array): Placed[] | null {
  const s = shift(rom)
  const agr = only(rom, 'a9140038fd....' + '........' + '85..bd....300206..')
  if (s === null || agr < 0) return null
  const d0 = rom[agr + 12]
  const site = agr + 56
  if (rom[agr + 19] !== d0 || rom[site] !== 0x5c || rom[agr + 55] !== d0) return null
  const target = loRomOffset(rom[site + 3], readU16(rom, site + 1))
  // With the hack in, the jml goes to this code, which ends with the game's own jml.
  const length = evenUpCode65(d0, s, new Uint8Array(3)).length
  const ownRandom = target >= 0 && target + length <= rom.length ? rom.slice(target + length - 3, target + length) : null
  const isIn = ownRandom !== null && rom[target + length - 4] === 0x5c && same(rom, target, evenUpCode65(d0, s, ownRandom))
  const random = isIn ? ownRandom : rom.slice(site + 1, site + 4)
  const code = evenUpCode65(d0, s, random)
  let room = isIn ? target : -1
  if (!isIn)
    for (const bank of [0x9b, 0x80, loRomBank(site, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, code.length)
      if (room >= 0) break
    }
  if (room < 0) return null
  return [
    { at: site, original: bytesOf('5C', random), hacked: bytesOf('5C', word(loRomAddress(room)), loRomBank(room, 0x80)) },
    { at: room, original: unused(code.length), hacked: code },
  ]
}

// ------------------------------------------------------------- three stars
// As on the Genesis (hacks.ts, threeStars): a fuller way of choosing the three stars. ShowThreeStars scores each
// player of both teams (X 0-25 home, 26-51 visitors, as the per-player stats are kept) with its .17, a jsl'd
// subroutine: the goal margin, then for a skater the overtime winner's bonus and goals x 11000, assists x 10100 and
// shots x 10; for a goalie (the team's first places) +32000 for 3% or less of the shots going in, and 75000 more for
// none. That .17 starts stz a2 / lda #2; those 5 bytes become jsl to new code / rtl. The new code scores as the
// Genesis option does: the margin; a skater the overtime bonus as before, goals, assists, shots and the checks they
// gave (NOSE4Web's bodycheck counts at $168E, or the 2 MB builds' own pchf); a goalie who faced a shot, each shot
// faced (one fewer when their team is behind), half a skater's assist weight, a shutout bonus when neither they nor
// their team let in a goal, and goals against x -11000. The packing of the score for the comparisons, as .17's .3xx.
// Choice 1 has the Genesis weights for line changes off, 2 for line changes on. Found by .17's code.
export const SNES_STAR_TEXTS = ["The original game's", 'Improved, for line changes off', 'Improved, for line changes on']
const STARS17 =
  '85(..)e01a0030..a9020085(..)64..a4..b9(....)a4..38f9....85(..)a90000e9000085..ec(....)30..ec(....)d0..a90b0085(..)a9b07185..20....' +
  'e220bd(....)c22029ff00daa2f82a22......fa20....e220bd(....)c22029ff00daa2742722......fa20....' +
  'e220bd(....)c22029ff00daa20a0022......fa20....80..a5..4822......a5..daa2280022......fa85..'
// The byte offset in STARS17 of the end of `marker` (the long address that follows it).
const starsAt = (marker: string) => (STARS17.replace(/[()]/g, '').indexOf(marker) + marker.length) / 2
interface StarWeights {
  goal: number
  assist: number
  shotFor: number
  check: number
  goalsAgainst: number
  shotsAgainst: number
  shutout: number
}
// A shot faced weighs less than on the Genesis (Match Viewer, 2026-11-20): with the Genesis's 4000 (4500), at about 30
// shots a team, a goalie was first star in all 28 SNES games played and took 2 of the 3 stars (the original: 9 of 20
// and 11 of 60); at 1500 (1700), 16 of 20 and 26 of 60. Rescoring those games, 800 matched the original's share and
// 1000 gave goalies a little more; 900 (1170, the skaters' 1.3 times) sits between, and a 30-shot shutout still leads.
const STAR_WEIGHTS: StarWeights[] = [
  { goal: 11000, assist: 7000, shotFor: 500, check: 500, goalsAgainst: 11000, shotsAgainst: 900, shutout: 16000 },
  { goal: 14300, assist: 9100, shotFor: 650, check: 650, goalsAgainst: 11000, shotsAgainst: 1170, shutout: 20800 },
]
// NOSE4Web's earlier versions: the Genesis's weights (19 November 2026), then 1500 / 1700 (20 November): recognised,
// and brought up to date.
const EARLIER_SHOT_WEIGHTS = [
  [4000, 4500],
  [1500, 1700],
]
function threeStarsPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const found = findCodeAll(rom, STARS17)
  if (found.length !== 1) return null
  const [a1, a2, tmscore, d0, goalieEnd, otScorer, r2High, tmgoals, tmassists, tmpshots] = found[0].groups
  const r2 = r2High - 2
  const at = found[0].at
  const longAt = (marker: string) => rom.subarray(at + starsAt(marker), at + starsAt(marker) + 3)
  const mul16u = longAt('a2f82a22')
  const site = at - 5
  const original = bytesOf('64', a2, 'A9 0200')
  const isIn = rom[site] === 0x22 && rom[site + 4] === 0x6b
  if (!isIn && !same(rom, site, original)) return null
  // Each player's checks given: the 2 MB builds' own count, else NOSE4Web's (the Vault's) bodycheck counts.
  // The variables' shift read from .17's own tmscore ($178E in the original game).
  const own = only(rom, CLEAR_PLAYER_CHECKS)
  const checks = own >= 0 ? bytesOf('BF', rom.subarray(own + 8, own + 11)) : bytesOf('BD', word(BODYCHECKS_GIVEN + tmscore - 0x178e))
  const add = bytesOf('A5', d0, '18 65', r2, '85', d0, 'A5', d0 + 2, '65', r2 + 2, '85', d0 + 2)
  const sub = bytesOf('A5', d0, '38 E5', r2, '85', d0, 'A5', d0 + 2, 'E5', r2 + 2, '85', d0 + 2)
  // A times the weight into r2 (Mul16U, X kept).
  const times = (weight: number) => bytesOf('DA A2', word(weight), '22', mul16u, 'FA')
  const byte = (load: Uint8Array) => bytesOf('E2 20', load, 'C2 20 29 FF00')
  const term = (load: Uint8Array, weight: number) => bytesOf(byte(load), times(weight), add)
  const codeFor = (w: StarWeights) =>
    asm65([
      // a2 their team, a1 the other, as .17 sets them; d0 the goal margin, 32 bits.
      bytesOf('64', a2, 'A9 0200 85', a1, 'E0 1A00'),
      { branch: BMI, to: 'team' },
      bytesOf('A9 0200 85', a2, '64', a1),
      { label: 'team' },
      bytesOf('A4', a2, 'B9', word(tmscore), 'A4', a1, '38 F9', word(tmscore), '85', d0, 'A9 0000 E9 0000 85', d0 + 2),
      bytesOf('EC', word(goalieEnd)),
      { branch: BPL, to: 'skater' },
      { brl: 'goalie' },
      { label: 'skater' },
      bytesOf('EC', word(otScorer)),
      { branch: BNE, to: 'counts' },
      bytesOf('A9 0B00 85', r2 + 2, 'A9 B071 85', r2, add),
      { label: 'counts' },
      term(bytesOf('BD', word(tmgoals)), w.goal),
      term(bytesOf('BD', word(tmassists)), w.assist),
      term(bytesOf('BD', word(tmpshots)), w.shotFor),
      term(checks, w.check),
      { brl: 'pack' },
      { label: 'goalie' },
      byte(bytesOf('BD', word(tmpshots))),
      { branch: BEQ, to: 'pack' },
      bytesOf('A4', d0 + 2),
      { branch: BPL, to: 'faced' },
      '3A',
      { label: 'faced' },
      times(w.shotsAgainst),
      add,
      byte(bytesOf('BD', word(tmassists))),
      times(w.assist),
      bytesOf('46', r2 + 2, '66', r2, add),
      byte(bytesOf('BD', word(tmgoals))),
      { branch: BNE, to: 'against' },
      bytesOf('A4', a1, 'B9', word(tmscore)),
      { branch: BNE, to: 'pack' },
      bytesOf('A9', word(w.shutout), '85', r2, '64', r2 + 2, add),
      { branch: BRA, to: 'pack' },
      { label: 'against' },
      times(w.goalsAgainst),
      sub,
      // .3xx: the high word doubled with the low word's top bit, the low word's 15 bits.
      { label: 'pack' },
      bytesOf('A5', d0 + 2, '0A 85', d0 + 2, 'A5', d0, '0A A5', d0 + 2, '69 0000 85', d0 + 2, 'A5', d0, '29 FF7F 85', d0, '6B'),
    ])
  const codes = STAR_WEIGHTS.map(codeFor)
  const firstCodes = EARLIER_SHOT_WEIGHTS.flatMap((weights) => STAR_WEIGHTS.map((w, i) => codeFor({ ...w, shotsAgainst: weights[i] })))
  let room = -1
  let first = -1
  // No amount (or 0, taking it out): the choice the ROM holds.
  const asked = amount === 1 || amount === 2
  let choice = asked ? amount : 1
  if (isIn) {
    room = loRomOffset(rom[site + 3], readU16(rom, site + 1))
    if (!asked) {
      const which = codes.findIndex((code) => same(rom, room, code))
      first = which >= 0 ? -1 : firstCodes.findIndex((code) => same(rom, room, code))
      choice = which >= 0 ? which + 1 : first >= 0 ? (first % 2) + 1 : 1
    }
  } else {
    for (const bank of [0x9b, 0x80, loRomBank(site, 0x80)]) {
      const start = (bank & 0x7f) << 15
      if (start < rom.length) room = roomInBank(rom, start, codes[0].length)
      if (room >= 0) break
    }
  }
  if (room < 0) return null
  return [
    { at: site, original, hacked: bytesOf('22', word(loRomAddress(room)), loRomBank(room, 0x80), '6B') },
    { at: room, original: unused(codes[0].length), hacked: first >= 0 ? firstCodes[first] : codes[choice - 1], amount: choice, ...(first >= 0 ? { earlier: true } : {}) },
  ]
}

// ------------------------------------------------------------------ goalies
// As on the Genesis (hacks.ts, goalieHold, goalieWidth, goalieOut, goalieLine), from the SNES code (puckglue,
// assgoalie, doinput) and Match Viewer's reading (SNES_SHOOTING 5.4):
// - The hold: puckglue starts a goalie's count when they take the puck (lda #140 / sta temp5,y; 5 for a catch in a
//   dive), and assgoalie's .15 counts it down by the frames (lda temp5,x / sec / sbc d7 / sta temp5,x / bpl) and
//   whistles when it runs out, for the computer's goalie and a person's alike. The 140 becomes the frames wanted.
//   For no whistle (0), as the Genesis's skips a person's goalie's count, .15's lda / sec / sbc becomes jsl to code
//   that leaves a person's goalie's count (playerpad,x >= 0) alone while it is above 5: the whistle line (which sets
//   it to 0 first) and a catch in a dive are still whistled, and the computer's goalie counts as before.
// - The dive catch (diveHold): puckglue's lda #5 after cmp #SPAgdive / bne becomes the frames wanted. With no
//   whistle (the hook above), a person's goalie's count above 5 is left alone, so a dive hold over 5 is never
//   whistled for them either; the computer's goalie counts it down.
// - The whistle line: just before, a goalie holding the puck nearer centre ice than 187 (lda Ypos,x / cmp #187 /
//   bpl / cmp #-187 / bmi, else stz temp5,x) is whistled at once. Only a person's goalie gets there, as the
//   computer's is always in their crease (211 or more out) when they reach it; hence the line's top, 210.
// - The range: assgoalie's .2 clears goalieflags bit 1 while they are within 48 of the middle (lda Xpos,x / cmp #-48 /
//   bmi / cmp #49 / bpl) and 228 or more from centre (sta r0 / cmp #228 / bmi). With the bit set, a person's goalie
//   without the puck gets no pad control (doinput .13) and .11 skates them back to their net; the Genesis stops them at
//   its edge instead. The computer's goalie reads the same bit when they pick a save, so the new code changes the
//   box only for a person's goalie: the lda / cmp #-48 becomes jsl to code that loads 0 (inside), -49 or 49 for
//   them by the new width, their x for the computer's, and does the cmp; sta r0 / cmp #228 becomes jsl to code that
//   compares with the new distance for them, 228 for the computer's. assgoalietopuck's copy of the box is only for
//   the computer's goalie, and stays.
// Found by the code around them; the SA-1 builds' variables are elsewhere, read from that code.
interface GoalieEnv {
  playerpad: number
  xpos: number
  temp5: number
  d7: number
  holdValue: number
  diveValue: number
  holdSite: number
  line: number
  widthSite: number
  outSite: number
}
function goalieEnv(rom: Uint8Array): GoalieEnv | null {
  // assgoalie .5: ldy playerpad,x / bpl / lda Xpos,x / cmp #-53.
  const pad = findCodeAll(rom, 'bc(....)10..bd(....)c9cbff')
  // puckglue: ldy a2 / lda #140 / sta temp5,y / lda SPA,y / cmp #SPAgdive / bne / lda #5 (the dive's, diveHold).
  const hold = findCodeAll(rom, 'a491a9....99....b9....c9....d006a9....')
  // The whistle line, its stz temp5,x, .15 (either way) and, after the whistle, the think timer's sbc d7.
  const line = findCodeAll(rom, 'bd....c9....10..c9....30..9e(....)80..a9ffff9d....80..6b............9d....10..a9....85..22......bd....f0..4c....bd....38e5(..)')
  // .2's box, either way, before .4's jsl check4bench.
  const box = findCodeAll(rom, '............30..c9310010..bd....890080f00449ffff1a..........30..a9fdff3d....9d....22')
  if ([pad, hold, line, box].some((found) => found.length !== 1)) return null
  const [playerpad, xpos] = pad[0].groups
  const [temp5, d7] = line[0].groups
  return { playerpad, xpos, temp5, d7, holdValue: hold[0].at + 3, diveValue: hold[0].at + 17, holdSite: line[0].at + 27, line: line[0].at, widthSite: box[0].at, outSite: box[0].at + 25 }
}
const goalieHoldOriginal = (env: GoalieEnv) => bytesOf('BD', word(env.temp5), '38 E5', env.d7)
const goalieHoldCode = (env: GoalieEnv) =>
  asm65([
    bytesOf('BD', word(env.playerpad)),
    { branch: BMI, to: 'count' },
    bytesOf('BD', word(env.temp5), 'C9 0600'),
    { branch: BCC, to: 'count' },
    bytesOf('BD', word(env.temp5), '6B'),
    { label: 'count' },
    goalieHoldOriginal(env),
    '6B',
  ])
const goalieWidthOriginal = (env: GoalieEnv) => bytesOf('BD', word(env.xpos), 'C9 D0FF')
// The width is at +9 (cmp #-width).
const goalieWidthCode = (env: GoalieEnv, width: number) =>
  asm65([
    bytesOf('BD', word(env.playerpad)),
    { branch: BMI, to: 'computer' },
    bytesOf('BD', word(env.xpos), 'C9', word(-width & 0xffff)),
    { branch: BMI, to: 'left' },
    bytesOf('C9', word(width + 1)),
    { branch: BPL, to: 'right' },
    'A9 0000',
    { branch: BRA, to: 'test' },
    { label: 'left' },
    'A9 CFFF',
    { branch: BRA, to: 'test' },
    { label: 'right' },
    'A9 3100',
    { branch: BRA, to: 'test' },
    { label: 'computer' },
    bytesOf('BD', word(env.xpos)),
    { label: 'test' },
    'C9 D0FF 6B',
  ])
const goalieOutOriginal = (r0: number) => bytesOf('85', r0, 'C9 E400')
// The distance is at +10.
const goalieOutCode = (env: GoalieEnv, r0: number, out: number) =>
  asm65([bytesOf('85', r0, 'BD', word(env.playerpad)), { branch: BMI, to: 'computer' }, bytesOf('A5', r0, 'C9', word(out), '6B'), { label: 'computer' }, bytesOf('A5', r0, 'C9 E400 6B')])
// The new code a jsl at `site` calls, or -1.
const farTarget = (rom: Uint8Array, site: number) => (rom[site] === 0x22 ? loRomOffset(rom[site + 3], readU16(rom, site + 1)) : -1)

function goalieHoldPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const env = goalieEnv(rom)
  if (!env) return null
  const now = readU16(rom, env.holdValue)
  const hooked = rom[env.holdSite] === 0x22
  if (hooked ? now !== SNES_GOALIE_HOLD : now < 1 || now > 0x7fff || !same(rom, env.holdSite, goalieHoldOriginal(env))) return null
  // Turned on without a number (as when every hack is chosen): no whistle, unless the ROM has its own already.
  const value = amount ?? (hooked ? 0 : now !== SNES_GOALIE_HOLD ? now : 0)
  const frames: Placed = { at: env.holdValue, original: bytesOf(word(SNES_GOALIE_HOLD)), hacked: bytesOf(word(value || SNES_GOALIE_HOLD)), amount: value }
  if (value !== 0 && !hooked) return [frames]
  const far = withFarCode(rom, env.holdSite, goalieHoldOriginal(env), 2, goalieHoldCode(env))
  if (!far) return null
  // Another number where the ROM has no whistle (as when taking it out by its original number): the hook goes.
  return value === 0 ? [frames, ...far] : [frames, ...far.map((place) => ({ ...place, hacked: place.original! }))]
}

function diveHoldPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const env = goalieEnv(rom)
  if (!env) return null
  const now = readU16(rom, env.diveValue)
  if (now < 1 || now > 0x7fff) return null
  // Turned on without a number (as when every hack is chosen): half a second, unless the ROM has its own already.
  const value = amount ?? (now !== SNES_DIVE_HOLD ? now : 30)
  return [{ at: env.diveValue, original: bytesOf(word(SNES_DIVE_HOLD)), hacked: bytesOf(word(value)), amount: value }]
}

function goalieWidthPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const env = goalieEnv(rom)
  if (!env) return null
  const code = farTarget(rom, env.widthSite)
  if (code < 0 && !same(rom, env.widthSite, goalieWidthOriginal(env))) return null
  const now = code < 0 ? SNES_GOALIE_WIDTH : (0x10000 - readU16(rom, code + 9)) & 0xffff
  const value = amount ?? (now !== SNES_GOALIE_WIDTH ? now : 60)
  const far = withFarCode(rom, env.widthSite, goalieWidthOriginal(env), 2, goalieWidthCode(env, value))
  return far && [{ ...far[0], amount: value }, far[1]]
}

function goalieOutPlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const env = goalieEnv(rom)
  if (!env) return null
  const code = farTarget(rom, env.outSite)
  const r0 = code < 0 ? rom[env.outSite + 1] : rom[code + 1]
  if (code < 0 && !same(rom, env.outSite, goalieOutOriginal(r0))) return null
  const now = code < 0 ? SNES_GOALIE_OUT : readU16(rom, code + 10)
  const value = amount ?? (now !== SNES_GOALIE_OUT ? now : 200)
  const far = withFarCode(rom, env.outSite, goalieOutOriginal(r0), 1, goalieOutCode(env, r0, value))
  return far && [{ ...far[0], amount: value }, far[1]]
}

function goalieLinePlaces(rom: Uint8Array, amount?: number): Placed[] | null {
  const env = goalieEnv(rom)
  if (!env) return null
  const now = readU16(rom, env.line + 4)
  if (now > SNES_GOALIE_LINE_MOST && now !== SNES_GOALIE_LINE) return null
  if (readU16(rom, env.line + 9) !== (-now & 0xffff)) return null
  const value = amount ?? (now !== SNES_GOALIE_LINE ? now : 150)
  return [
    { at: env.line + 4, original: bytesOf(word(SNES_GOALIE_LINE)), hacked: bytesOf(word(value)), amount: value },
    { at: env.line + 9, original: bytesOf(word(-SNES_GOALIE_LINE & 0xffff)), hacked: bytesOf(word(-value & 0xffff)) },
  ]
}

const RELOCATED: Partial<Record<SnesHack, Relocate>> = {
  goalieHold: (rom, _source, amount) => goalieHoldPlaces(rom, amount),
  diveHold: (rom, _source, amount) => diveHoldPlaces(rom, amount),
  goalieWidth: (rom, _source, amount) => goalieWidthPlaces(rom, amount),
  goalieOut: (rom, _source, amount) => goalieOutPlaces(rom, amount),
  goalieLine: (rom, _source, amount) => goalieLinePlaces(rom, amount),
  organResume: (rom) => organPlaces(rom),
  goalReplay: (rom) => goalReplayPlaces(rom),
  practiceMode: (rom) => practicePlaces(rom),
  shootoutLinesFix: (rom) => shootoutLinesPlaces(rom),
  intermissionReport: (rom) => intermissionReportPlaces(rom),
  boxScoreQr: (rom) => boxQrPlaces(rom),
  boxScoreQrAfter: (rom) => qrAfterPlaces(rom),
  shotMap: (rom) => shotMapPlaces(rom),
  // Put in before the fights (which go in last), it is the version without fightinj: recognised as that too.
  shootoutInjuries: (rom) => {
    const places = shootoutInjuryPlaces(rom)
    if (!places || places.every((place) => holds(rom, place, 'hacked'))) return places
    const plain = shootoutInjuryPlaces(rom, true)
    return plain && plain.every((place) => holds(rom, place, 'hacked')) ? plain : places
  },
  oneTimerFix: (rom) => oneTimerPlaces(rom),
  shotFix: (rom) => shotPlaces(rom),
  lockedChangeFix: (rom) => lockedChangePlaces(rom),
  lockedDefenceFix: (rom) => lockedDefencePlaces(rom),
  openNetFix: (rom) => openNetPlaces(rom),
  releaseFix: (rom) => releasePlaces(rom),
  timeOnIce: (rom) => timeOnIcePlaces(rom),
  timeOnIceShown: (rom) => timeOnIceShownPlaces(rom),
  giveaways: (rom) => giveawayPlaces(rom),
  giveawaysShown: (rom) => giveawayShownPlaces(rom),
  giveawayPages: (rom) => giveawayPagesPlaces(rom),
  blockedShots: (rom) => blockedShotsPlaces(rom),
  blockedShotsShown: (rom) => {
    const places = blockedShotsShownPlaces(rom)
    if (!places || places.every((place) => holds(rom, place, 'hacked'))) return places
    const first = blockedShotsShownPlaces(rom, true)
    return first && first.every((place) => holds(rom, place, 'hacked')) ? first.map((place) => ({ ...place, earlier: true })) : places
  },
  blockedShotPages: (rom) => blkPagePlaces(rom),
  nhlShootout: (rom) => nhlShootoutPlaces(rom),
  choppyIce: (rom) => choppyIcePlaces(rom),
  speedBurst: (rom, _source, amount) => speedBurstPlaces(rom, amount),
  turnRate: (rom, _source, amount) => turnRatePlaces(rom, amount),
  puckFriction: (rom, _source, amount) => puckFrictionPlaces(rom, amount),
  puckFrictionFix: (rom) => puckFrictionFixPlaces(rom),
  sixtyFpsFixes: (rom) => sixtyFpsPlaces(rom),
  sa1GoalieFix: (rom) => sa1GoaliePlaces(rom),
  penaltyFreezeFix: (rom) => penaltyFreezePlaces(rom),
  penShotLineFix: (rom) => penShotLinePlaces(rom),
  starsFullTeamFix: (rom) => starsFullTeamPlaces(rom),
  lineBoxSeconds: (rom, _source, amount) => lineBoxPlaces(rom, amount),
  nlcDefault: (rom) => nlcPlaces(rom),
  offPlaysSc1: (rom) => offPlaysSc1Places(rom),
  shootoutSc1: (rom) => shootoutSc1Places(rom),
  playoffsRound2: (rom) => playoffsRound2Places(rom),
  timeoutBothTeams: (rom) => timeoutPlaces(rom),
  shotsOnAim: (rom) => shotsOnAimPlaces(rom),
  noBobbles: (rom) => noBobblesPlaces(rom),
  goalieLetThrough: (rom, _source, amount) => letThroughPlaces(rom, amount),
  goalieLetThroughRatings: (rom) => letThroughModePlaces(rom),
  clutchTime: (rom) => clutchTimePlaces(rom),
  fightTime: (rom, _source, amount) => fightTimePlaces(rom, amount),
  fightsFour: (rom) => fightsFourPlaces(rom),
  fightMomentum: (rom) => fightMomentumPlaces(rom),
  fightOnce: (rom) => fightOncePlaces(rom),
  lateCheckFights: (rom) => lateCheckPlaces(rom),
  instigator: (rom, _source, amount) => instigatorPlaces(rom, amount),
  fightInjuries: (rom, _source, amount) => fightInjuryPlaces(rom, amount),
  // As on the Genesis (hacks.ts, bCheckPenaltiesOff): in Bcheck, with penalties off, a person's check from behind trips
  // only after a roll of their Checking against the other's Agility (lda.l OptPen / bne .1 / lda playerpad,y / bmi .1 /
  // lda #$10 / clc / adc aggress,y / sec / sbc legstr,x / jsl randoma8 / cmp #$0C / bcc). The bne becomes bra.
  evenUpCalls: (rom) => evenUpPlaces(rom),
  bCheckPenaltiesOff: (rom) => {
    const at = ['d0', '80'].flatMap((branch) => findCodeAll(rom, 'af......' + branch + '19b9....3014a9100018' + '79....38fd....22......c90c0090'))
    return at.length === 1 ? [{ at: at[0].at + 4, original: Uint8Array.of(BNE), hacked: Uint8Array.of(BRA) }] : null
  },
  threeStars: (rom, _source, amount) => threeStarsPlaces(rom, amount),
  creaseIcing: (rom) => {
    const found = icingEnv(rom)
    return found && withFarCode(rom, found.mark, creaseMarkOriginal(found.env), 2, creaseCode(found.env))
  },
  hybridIcing: (rom) => {
    const found = icingEnv(rom)
    return found && withFarCode(rom, found.call, bytesOf('22', found.env.puckIChk), 0, hybridCode(found.env))
  },
  // As on the Genesis (hacks.ts): a2touchpuck arms icing at its end, lda #ifok / tsb iflags / rtl, after the
  // short-handed test (sec / sbc d0 / sta d0 / lda d0 / bmi). The lda #$0004 becomes lda #$0000, so the tsb
  // sets nothing: icing is never armed, PuckIChk never marks a crossing, updateplayers has none to wave off and
  // the goalie plays the puck as any loose one. No icing within the crease and hybrid icing then do nothing.
  noIcing: (rom) => {
    const found = only(rom, '38e5..85..a5..30..a9....0c....6b')
    return found < 0 ? null : [{ at: found + 10, original: hexBytes('0400'), hacked: hexBytes('0000') }]
  },
  // The game clock takes $0AAA from its fraction every frame and a second when that borrows: 60 / $0AAA x
  // $10000 = 24 frames a second, two and a half times a real clock, as on the Genesis (hacks.ts). Real time
  // takes $0444 instead (60 frames a second), in Gameloop and in the highlights' own copy of the loop
  // (SaveRegsStartHL2): lda gameclock / beq / lda gameclock+2 / sec / sbc #$0AAA / sta gameclock+2 / bcs (the
  // dec gameclock after it is not part of the pattern: clutch time calls its code there). The penalty box keeps
  // its own second (Match Viewer): updatepentime takes the frames from Penaltytimer and, when it runs out, adds
  // 24 back (lda Penaltytimer / sec / sbc d7 / sta / bpl / adc #$0018 / sta / lda #$0020 / tsb sflags3), and
  // that tick also counts attack-zone time, power-play time and time on ice; real time adds 60 ($3C). NOSE4Web's
  // first version left it at 24 (a minor ended 48 seconds of the clock in): recognised, and brought up to date
  // when the hacks are next applied. The penalty shot's limit is 1000 frames (SetupPenaltyShot: lda #1 / sta
  // PenShotActive / lda #1000 / sta pstimer / jsl / rtl), 16.7 real seconds; the Genesis's counts in game time, so
  // there real time makes it 2.5 times longer, and so it does here: 2500 frames (puckfaceoff2 jmp's to it; whether
  // the shootouts' attempts go through it too is for Match Viewer to confirm). A ROM from before either change (clock only, 19-20 November 2026) is recognised.
  realTime: (rom) => {
    const found = findCodeAll(rom, 'ad....f0..ad(....)38e9....8d(....)b0').filter(({ groups }) => groups[0] === groups[1])
    const box = findCodeAll(rom, 'ad(....)38e5..8d(....)10..69..008d(....)a92000').filter(({ groups }) => groups[0] === groups[1] && groups[1] === groups[2])
    const shot = findCodeAll(rom, 'a901008d....a9....8d....22......6b')
    if (found.length !== 2 || box.length !== 1 || shot.length !== 1) return null
    const clock = found.map(({ at }) => ({ at: at + 10, original: hexBytes('AA0A'), hacked: hexBytes('4404') }))
    const clockIn = clock.every((place) => holds(rom, place, 'hacked'))
    // Each added later: where the clock is in and it is not, an earlier version.
    const later = (at: number, original: string, hacked: string): Placed =>
      clockIn && same(rom, at, hexBytes(original)) ? { at, original: hexBytes(original), hacked: hexBytes(original), earlier: true } : { at, original: hexBytes(original), hacked: hexBytes(hacked) }
    return [...clock, later(box[0].at + 12, '1800', '3C00'), later(shot[0].at + 7, 'E803', 'C409')]
  },
  threeOnThree: (rom, _source, amount) => threeOnThreePlaces(rom, amount),
  // A shootout for a tied regular-season game, the game's own (PlayShootout), from PeriodOver: after one
  // overtime, its lda #4 / sta gsp (a regular-season game after overtime) becomes jsl A; after period 3, its tie
  // test lda tmscore / cmp tmscore+2 becomes jsl B, which does the test after (so the beq after it is as it was).
  // Either, for a tied game (B: in the regular season, period 3 just over), goes to RUN with the gsp to come back
  // with: the mark set ($7E:F0F0), the state PlayShootout's StartGame_go clears saved to $7E:F100 up (Match
  // Viewer: $15D3-$1D52, which has gsp, the scores, the team stats and lines; $30F4-$347B, the scoring summary and
  // the games-started count; and lastperiod, $1EAD), PlayShootout, the winner read from its tally in the scores,
  // all put back, the winners' score one more, gsp set so that PeriodOver comes back to the same test, and
  // PeriodOver again from the top, the jsl's return dropped. There A or B finds the mark, clears it, and the
  // game, no longer tied, ends as any other. After one overtime also needs clockcont_0's regular-season game
  // over gone, as for overtime until a goal. The free RAM is Match Viewer's, past the injury risk's counts
  // ($7E:F034-$F0B3). In the SA-1 builds the low variables are in BW-RAM at $6000 on ($40:6000 up) and bank $7E's
  // game state in bank $40, so the state is saved in BW-RAM's free $40:4810 up (Match Viewer's $40:4800-$5FFF);
  // the mark stays in WRAM, which the game clears when it starts, as BW-RAM keeps what it had (a mark left by a
  // reset would last). Which layout a ROM has is read from its code: gsp's address and OptPlayMode's bank.
  seasonShootout: (rom, _source, amount) => {
    // The tail of PeriodOver, its two places (12 bytes) left open, as either may be hooked.
    const tail = only(rom, 'ee....ad....c90300f0..90..a903008d....af........06' + '.'.repeat(24) + 'f0..a904008d')
    const start = only(rom, '22......22......22......22......ad....d0..ad....d0..22......ad....d0..22......af')
    const clock = only(rom, 'ad....c90300d006af..........22')
    const call = only(rom, 'af......c90400d0..22......')
    // PauseExitGame, the shootout menus' Exit Shootout: lda d1 / bit #$8080 / bne / jmp PauseMenuPoll / jsl AskExitGame.
    const exit = only(rom, 'a5..898080d0..4c....22......c90000d0..4c....9c....5c......')
    if (tail < 0 || start < 0 || clock < 0 || call < 0 || exit < 0) return null
    const gsp = rom.slice(tail + 1, tail + 3)
    const playMode = rom.slice(tail + 20, tail + 23)
    const ram = SHOOTOUT_RAM.find((layout) => readU16(gsp, 0) === 0x1630 + layout.shift && playMode[2] === layout.bank)
    if (!ram) return null
    const b = ram.bank
    // The 2 MB builds' own player stats, which ClearTeamStats' jsl ClearPlayerChecks also clears (Match Viewer):
    // checks for and against ($E788, $E7BC), posts ($E7F0) and, where it calls ClearPlayerIceTime, time on ice
    // ($E800), all in the game state's bank. Saved as one run from the checks to the last of them.
    const clearChecks = only(rom, CLEAR_PLAYER_CHECKS)
    let extra: { from: number; length: number } | null = null
    if (clearChecks >= 0 && rom[clearChecks + 10] === b && rom[clearChecks + 22] === b) {
      const from = readU16(rom, clearChecks + 8)
      let end = readU16(rom, clearChecks + 24) + 2
      const ice = rom[clearChecks + 27] === 0x22 ? loRomOffset(rom[clearChecks + 30], readU16(rom, clearChecks + 28)) : -1
      if (ice >= 0 && rom[ice] === 0xa2 && rom[ice + 3] === 0x9f && rom[ice + 6] === b && same(rom, ice + 7, hexBytes('CACA10F86B'))) {
        end = readU16(rom, ice + 4) + readU16(rom, ice + 1) + 2
      }
      if (end > from && end - from <= 0x100) extra = { from, length: end - from }
    }
    const saveExtra = (back: boolean, use: boolean) =>
      use && extra ? bytesOf('A9', word(extra.length - 1), 'A2', word(back ? ram.extra : extra.from), 'A0', word(back ? extra.from : ram.extra), '54', b, b) : []
    const sites = { afterOvertime: tail + 25, tieTest: tail + 31, clock: clock + 12, exit: exit + 10 }
    const original = { afterOvertime: bytesOf('A90400 8D', gsp), clock: hexBytes('F09F') }
    const hooked = (site: number) => rom[site] === 0x22 && rom[site + 4] === 0xea && rom[site + 5] === 0xea
    const now = hooked(sites.afterOvertime) ? 1 : hooked(sites.tieTest) ? 2 : 0
    if (now !== 1 && !same(rom, sites.clock, original.clock)) return null
    const choice = amount ?? (now === 0 ? 1 : now)
    const site = now === 1 ? sites.afterOvertime : sites.tieTest
    const codeAt = now ? loRomOffset(rom[site + 3], readU16(rom, site + 1)) : -1
    // The tie test as the original has it, lda tmscore / cmp tmscore+2: read from B where it is in.
    const tieTest = now === 2 ? rom.slice(codeAt + SHOOTOUT_B_TEST, codeAt + SHOOTOUT_B_TEST + 6) : rom.slice(sites.tieTest, sites.tieTest + 6)
    if (tieTest[0] !== 0xad || tieTest[3] !== 0xcd || readU16(tieTest, 4) !== readU16(tieTest, 1) + 2) return null
    const score = readU16(tieTest, 1)
    const mark = hexBytes('F0F07E')
    const long = (address: number) => bytesOf(word(address), b)
    const playShootout = rom.slice(call + 10, call + 13)
    const periodOver = bytesOf(word(loRomAddress(start)), loRomBank(start, 0x80))
    // A, after one overtime: the mark set (back from the shootout): clear it; tied: the shootout; else as before.
    const after = (run: number) =>
      bytesOf('AF', mark, '29FF00', 'D00E', 'AD', word(score), 'CD', word(score + 2), 'D00D', 'A20300', '4C', word(run),
        'A90000', '8F', mark, 'A90400', '8D', gsp, '6B')
    // B, after period 3: the shootout only for a tied regular-season game with period 3 just over; then the test.
    const now3 = (run: number) =>
      bytesOf('AF', mark, '29FF00', 'D01C', 'AF', playMode, 'D01D', 'AD', gsp, 'C90300', 'D015', 'AD', word(score), 'CD', word(score + 2), 'D00D',
        'A20200', '4C', word(run), 'A90000', '8F', mark, tieTest, '6B')
    // The Stars of the Game, after the restore (Match Viewer, 2026-11-20): the game queues them (PenEOG) only as a
    // period's clock ends with the score not tied, so after a shootout they never came. ShowThreeStars (found from
    // InProgress's jsl for PenDataEOG) picks them from the restored stats and prints them into the text map;
    // QueueTextDMA, which the play loop calls, sends the map to the screen; WaitFrames (X frames, Y 1) shows them for
    // 3 seconds over the rink, beside the winner's banner, before PeriodOver fades out.
    const showStars = only(rom, 'c9....d00422......a7..29ff00')
    const textDma = only(rom, 'ad....3025a80a69f43785..a9..0085')
    const waitFrames = only(rom, '22......cad0f988d0f66b')
    if (showStars < 0 || textDma < 0 || waitFrames < 0) return null
    const farCall = (at: number) => bytesOf('22', word(loRomAddress(at)), loRomBank(at, 0x80))
    const stars = bytesOf('C230', '22', rom.slice(showStars + 6, showStars + 9), farCall(textDma), 'A2', word(SHOOTOUT_STARS_FRAMES), 'A00100', farCall(waitFrames))
    // `extras`: with the 2 MB builds' player stats saved too; NOSE4Web's of the morning of 12 November 2026 had not.
    // `withStars`: with the Stars of the Game; NOSE4Web's before 21 November 2026 had not.
    const runOf = (extras: boolean, withStars = true) => bytesOf(
      'C230', '8B', 'DA', 'A9FF00', '8F', mark,
      // Saved: $15D3-$1D52 to $F100, $30F4-$347B to $F880, lastperiod to $FC08, a 2 MB build's player stats to $FC10 (as the layout has them).
      '8B', 'A97F07', 'A2', word(0x15d3 + ram.shift), 'A0', word(ram.low), '54', b, b, 'A98703', 'A2F430', 'A0', word(ram.game), '54', b, b, saveExtra(false, extras), 'AB',
      'AF', long(0x1ead + ram.shift), '8F', long(ram.last),
      '22', playShootout,
      // The winner: X 0 the home team, 2 the visitors.
      'A20000', 'AF', long(score), 'CF', long(score + 2), 'B003', 'A20200', 'DA',
      // Put back.
      '8B', 'A97F07', 'A2', word(ram.low), 'A0', word(0x15d3 + ram.shift), '54', b, b, 'A98703', 'A2', word(ram.game), 'A0F430', '54', b, b, saveExtra(true, extras), 'AB',
      'AF', long(ram.last), '8F', long(0x1ead + ram.shift),
      // The winners' goal; gsp to come back with; PeriodOver from the top, the jsl's return dropped.
      'FA', 'BF', long(score), '1A', '9F', long(score), 'FA', '8A', '8F', gsp, b, 'AB', '3B', '18', '690300', '1B', withStars ? stars : [], '5C', periodOver,
    )
    // The code as it is in, where it is (to take out, or to read), or as it is to go in.
    const shape = now && (choice === 0 || choice === now) ? now : choice
    const hookLength = shape === 1 ? SHOOTOUT_A_LENGTH : SHOOTOUT_B_LENGTH
    // In, the version is the one whose Exit Shootout lock (after RUN) the exit's jsl calls.
    const locksAt = (runLength: number) => now && codeAt >= 0 && rom[sites.exit] === 0x22 && readU16(rom, sites.exit + 1) === (loRomAddress(codeAt + hookLength + runLength) & 0xffff)
    const versions = [[true, true], [false, true], [true, false], [false, false]] as const
    const inRom = now ? versions.find(([e, w]) => (e || extra) && locksAt(runOf(e, w).length)) : undefined
    const [extras, withStars] = inRom ?? [true, true]
    const run = runOf(extras, withStars)
    // Exit Shootout locked: while the mark is set, AskExitGame's call answers No at once (lda #0), so the menu stays
    // for Resume and a league game cannot be left from its shootout; with the mark clear it is AskExitGame (jml).
    const askAt = codeAt >= 0 ? codeAt + hookLength + run.length : -1
    const askExit = now && rom[sites.exit] === 0x22 && askAt >= 0 && readU16(rom, sites.exit + 1) === (loRomAddress(askAt) & 0xffff) ? rom.slice(askAt + 14, askAt + 17) : rom.slice(sites.exit + 1, sites.exit + 4)
    const lock = bytesOf('AF', mark, '29FF00', 'F004', 'A90000', '6B', '5C', askExit)
    const length = hookLength + run.length + lock.length
    const codeRoom = now ? codeAt : roomInBank(rom, sites.afterOvertime, length)
    if (codeRoom < 0) return null
    const address = loRomAddress(codeRoom)
    const hook = shape === 1 ? after(address + hookLength) : now3(address + hookLength)
    const jsl = bytesOf('22', word(address), loRomBank(codeRoom, 0x80), 'EAEA')
    const lockCall = bytesOf('22', word(address + hookLength + run.length), loRomBank(codeRoom, 0x80))
    // The list's code is placed with the shootout's room taken, so that the two never share it.
    const taken = rom.slice()
    if (!now) taken.fill(0, codeRoom, codeRoom + length)
    const shooters = shooterListPlaces(taken)
    // In without the shooter list's part (before 17 December 2026): NOSE4Web's earlier version.
    const listIn = shooters !== null && same(rom, shooters[0].at, shooters[0].hacked)
    const earlier = !(extras && withStars) || (now !== 0 && shooters !== null && !listIn)
    return [
      { at: sites.exit, original: bytesOf('22', askExit), hacked: choice ? lockCall : bytesOf('22', askExit) },
      { at: sites.afterOvertime, original: original.afterOvertime, hacked: choice === 1 ? jsl : original.afterOvertime, amount: choice },
      { at: sites.tieTest, original: tieTest, hacked: choice === 2 ? jsl : tieTest },
      { at: sites.clock, original: original.clock, hacked: choice === 1 ? hexBytes('EAEA') : original.clock },
      { at: codeRoom, original: unused(length), hacked: bytesOf(hook, run, lock), ...(earlier ? { earlier: true } : {}) },
      ...(shooters && (now === 0 || listIn) ? shooters : []),
    ]
  },
  // Referee strictness, as on the Genesis (hacks.ts, referees). checkagr rolls d0 = randomd0((20 - Agr) x 16), doubled
  // for a pad player and halved near the puck, and its callers call holding, hooking, tripping, charging or roughing
  // when d0 is small. The x 16 is four asl a (16-bit A, after lda.w #$0014 / sec / sbc.w aggress,x, before sta.b d0):
  // they become a jsl to code that multiplies A by 32, 21, 11 or 7 (shifts and adds through d0, which is stored right
  // after) and returns: about 50%, 76%, 145% and 229% of the calls. The original game is no hook. Goalie
  // interference (checkint .ci) calls when randoma8(20 - Agr) is under 2 (cmp.w #$0002 / bcs .rtl), so its threshold
  // takes the nearest whole step: 1, 2, 2, 3, 4 (50%, 100%, 100%, 150%, 200%). The code is the same length at every
  // level. Its amount is the choice, SNES_REFEREE_TEXTS.
  referees: (rom, _source, amount) => {
    const agr = only(rom, 'a9140038fd....' + '........' + '85..bd....300206..')
    const int = only(rom, 'a9140038fd....22......c9..00b0')
    if (agr < 0 || int < 0) return null
    const site = agr + 7
    const d0 = rom[agr + 12]
    if (rom[agr + 19] !== d0) return null
    const codes = refereeCodes(d0)
    const original = hexBytes('0A0A0A0A')
    // The level in the ROM: none (the original game), or the one whose code its jsl calls.
    const target = rom[site] === 0x22 ? loRomOffset(rom[site + 3], readU16(rom, site + 1)) : -1
    const now = same(rom, site, original) ? REFEREE_OFF : codes.findIndex((code) => code && target >= 0 && same(rom, target, code))
    if (now < 0) return null
    // Turned on without a choice (as when every hack is chosen): strict, unless the ROM has its own already.
    const choice = amount ?? (now === REFEREE_OFF ? 3 : now)
    const code = codes[choice === REFEREE_OFF ? 3 : choice]!
    const placed = withFarCode(rom, site, original, 0, code)
    if (!placed) return null
    return [
      { ...placed[0], amount: choice },
      placed[1],
      { at: int + 12, original: hexBytes('0200'), hacked: Uint8Array.of(REFEREE_INTERFERENCE[choice], 0) },
    ]
  },
  // Injuries, as on the Genesis (hacks.ts), at the places Match Viewer found (the SA-1 builds have the same code
  // elsewhere). Its amount is the choice, SNES_INJURY_TEXTS. The roll's clock test after it, bne .23 (when the
  // clock runs the hit can injure), becomes bra for never: the fall and the loose puck stay. setInjuryType's lda
  // #7 / jsl randoma8 / cmp #0 / bne .rtl picks the period (one in 7 the game): bra for every injury for the
  // period, NOPs for the game. The penalty but no injury: FallDown's jsl setInjuryType and the sta InjCntDown that
  // brings up the injury box 4 seconds later both go; the player lies down, the call stays, and they play on. A
  // long fall instead: the jsl becomes jmp .25, the ordinary fall's end (no injury, box or penalty), and
  // SPAinjury1's two lists, which fall and lie for ever, a back fall that gets up after LONG_FALL ticks lying.
  injuries: (rom, _source, amount) => {
    const never = only(rom, '10..ad....' + '..' + '..b9....30..f0')
    const period = only(rom, 'a90700' + '22......c90000' + '....' + 'a9fcff')
    const call = only(rom, '9d....' + '........' + 'a90400' + '......' + 'a91600')
    // .25: after jsl AddPenalty2 / jmp Stop4Pen, ldy a2 / lda SPA,y.
    const tail = only(rom, '22......4c....a4..b9')
    const lists = SNES_FALL_LISTS.map((list) => [list.original, list.longFall].map((bytes) => only(rom, bytes)).find((at) => at >= 0) ?? -1)
    if (never < 0 || period < 0 || call < 0 || tail < 0 || lists.some((at) => at < 0)) return null
    const sites = { never: never + 5, period: period + 10, call: call + 3, count: call + 10 }
    const end = loRomAddress(tail + 7) & 0xffff
    const jump = bytesOf('4C', word(end), 'EA')
    if (![0xd0, 0x80].includes(rom[sites.never])) return null
    // What the ROM has now.
    const at = (site: number, length: number) => rom.slice(site, site + length)
    const nops = (bytes: Uint8Array) => bytes.every((b) => b === 0xea)
    const longIn = same(rom, sites.call, jump) && lists.every((list, i) => same(rom, list, hexBytes(SNES_FALL_LISTS[i].longFall)))
    const penaltyIn = nops(at(sites.call, 4)) && nops(at(sites.count, 3))
    const periodNow = rom[sites.period] === 0x80 ? 3 : nops(at(sites.period, 2)) ? 4 : rom[sites.period] === 0xd0 ? 0 : -1
    const now = rom[sites.never] === 0x80 ? 1 : penaltyIn ? 2 : longIn ? 5 : periodNow
    if (now < 0 || (!longIn && !penaltyIn && rom[sites.call] !== 0x22)) return null
    const choice = amount ?? (now === 0 ? 1 : now)
    // The original bytes, from code no choice changes, so that a ROM saved with any choice can take another:
    // setInjuryType starts $73 before its lda #7, just after dec InjCntDown / bne +3 / jmp .. / rtl, in every build.
    const routine = period - 0x73
    const counter = routine - 9
    if (counter < 0 || rom[counter] !== 0xce || !same(rom, counter + 3, hexBytes('D0034C')) || rom[routine - 1] !== 0x6b) return null
    const callOriginal = bytesOf('22', word(loRomAddress(routine)), loRomBank(routine, 0x80))
    const countOriginal = bytesOf('8D', rom.slice(counter + 1, counter + 3))
    // Where the ROM has them, they must be these.
    if (rom[sites.call] === 0x22 && !same(rom, sites.call, callOriginal)) return null
    if (rom[sites.count] === 0x8d && !same(rom, sites.count, countOriginal)) return null
    const branch = 0x0f
    if (periodNow !== 4 && rom[sites.period + 1] !== branch) return null
    return [
      { at: sites.never, original: Uint8Array.of(0xd0), hacked: Uint8Array.of(choice === 1 ? 0x80 : 0xd0), amount: choice },
      { at: sites.period, original: Uint8Array.of(0xd0, branch), hacked: choice === 3 ? Uint8Array.of(0x80, branch) : choice === 4 ? hexBytes('EAEA') : Uint8Array.of(0xd0, branch) },
      { at: sites.call, original: callOriginal, hacked: choice === 2 ? hexBytes('EAEAEAEA') : choice === 5 ? jump : callOriginal },
      { at: sites.count, original: countOriginal, hacked: choice === 2 ? hexBytes('EAEAEA') : countOriginal },
      ...lists.map((list, i) => ({ at: list, original: hexBytes(SNES_FALL_LISTS[i].original), hacked: hexBytes(choice === 5 ? SNES_FALL_LISTS[i].longFall : SNES_FALL_LISTS[i].original) })),
    ]
  },
  // InProgress, sending a player to the box: ldx #$003C / lda d2 (their penalty's minutes) / and #$FF / jsl
  // Mul8U / ora #$2000: the box time, in seconds of the game clock, is the minutes times 60, the only place
  // minutes become time, as on the Genesis (hacks.ts). The 60 becomes the seconds wanted for each minute.
  penaltyTime: (rom, _source, amount) => {
    const found = only(rom, 'a2....a5..29ff0022......090020')
    if (found < 0) return null
    const now = readU16(rom, found + 1)
    if (now < 1 || now > 255) return null
    // Turned on without a number (as when every hack is chosen): half length, unless the ROM has its own already.
    const value = amount ?? (now !== SNES_AMOUNT_OFF.penaltyTime ? now : 30)
    return [{ at: found + 1, original: hexBytes('3C00'), hacked: hexBytes(hex16(value)), amount: value }]
  },
  hotColdFix: (rom) => {
    const found = only(rom, '851698186514a8e220..........8900f002090018651610')
    if (found < 0) return null
    const site = found + 9
    const code = (variable: number[]) => bytesOf('B9', variable, '1009 49FF 1A 4A 4A 49FF 1A 60 4A 4A 60')
    if (rom[site] === 0xb9 && same(rom, site + 3, hexBytes('4A4A'))) {
      const variable = word(readU16(rom, site + 1))
      return withNewCode(rom, site, (to) => bytesOf('20', word(to), 'EAEA'), bytesOf('B9', variable, '4A4A'), code(variable))
    }
    if (rom[site] !== 0x20 || !same(rom, site + 3, hexBytes('EAEA'))) return null
    const at = loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1))
    const variable = word(readU16(rom, at + 1))
    return withNewCode(rom, site, (to) => bytesOf('20', word(to), 'EAEA'), bytesOf('B9', variable, '4A4A'), code(variable))
  },
  ppPkFix: (rom) => {
    const site = only(rom, 'f0..a00100b789' + '..'.repeat(27) + 'a00200b789290f0049ffff1a85a5')
    if (site < 0) return null
    const isIn = rom[site + 1] === 0x11
    const [first, second] = [readU16(rom, site + (isIn ? 15 : 11)), readU16(rom, site + 32)]
    const original = bytesOf('F00D A00100 B789 290F00 8D', word(first), '8013 A00100 B789 4A4A4A4A 290F00 49FFFF 1A 8D', word(second))
    const hacked = bytesOf('F011 A00100 B789 4A4A4A4A 290F00 8D', word(first), '800F A00100 B789 290F00 49FFFF 1A 8D', word(second))
    return [{ at: site, original, hacked }]
  },
  defenceControl: (rom) => {
    const found = only(rom, 'c90100d006a920000c....' + '........' + '22......22......a97e008d')
    const moved = shift(rom)
    if (found < 0 || moved === null) return null
    const site = found + 11
    const isIn = rom[site] === 0x20 && rom[site + 3] === 0xea
    const routine = isIn ? loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1)) + 1 : site + 1
    const target = rom.slice(routine, routine + 3)
    const code = bytesOf('22', target, 'A90100 8D', word(0x1c94 + moved), '8D', word(0x1c96 + moved), '60')
    return withNewCode(rom, site, (to) => bytesOf('20', word(to), 'EA'), bytesOf('22', target), code)
  },
  oneMinutePenalties: (rom) => {
    const minors = MINOR_PENALTIES.map(([before, after]) => only(rom, before + '..' + after))
    const found = only(rom, 'a8a9..00858fa9....858d18778d858da78d' + '......' + 'f0c9c90100f0c4a90004')
    if (found < 0 || minors.some((at) => at < 0)) return null
    const site = found + 18
    const address = loRomAddress(site)
    const code = bytesOf('C90104 F005 C9010A D003 4C', word(address + 0x0a), '29FF00 4C', word(address + 3))
    const clock = withNewCode(rom, site, (to) => bytesOf('4C', word(to)), hexBytes('29FF00'), code)
    if (!clock) return null
    return [...minors.map((at) => ({ at: at + 6, original: hexBytes('02'), hacked: hexBytes('01') })), ...clock]
  },
  // The menu's Period line, found through setoptions' table of choice counts.
  thirtySecondPeriods: (rom) => {
    const at = snesPeriodCountPlace(rom)
    return at < 0 ? null : [{ at, original: hexBytes('0300'), hacked: hexBytes('0400') }]
  },
  // With line changes on, playeracc's drain each 64th frame on the ice (with the endurance give-back)
  // never runs: its bne past it becomes bra.
  noSkatingDrain: (rom) => {
    const found = findDrain(rom)
    if (!found || ![found.branch, 0x80].includes(rom[found.skipAt])) return null
    const length = rom[found.skipAt + 1]
    return [{ at: found.skipAt, original: Uint8Array.of(found.branch, length), hacked: Uint8Array.of(0x80, length) }]
  },
  // burst (the A button without the puck, with line changes on): jsl getpde; lda.l OptLine / beq; lda d0 / sec / sbc #$CC; sta d0;
  // jsl setpde, then full energy with Auto. The cost becomes 0.
  // McMarkis's 2 MB builds count each team's shots off the post (tmposts, Game Stats' Posts): PostCount, which
  // checkgoal's post branch calls, credits the team of lastplayer, the last player to touch the puck. But lastplayer
  // holds a player's number (every writer stores it after lsr a), and PostCount takes it as an offset (ldx lastplayer
  // / cpx #$0018 / lda pfteam,x), so it read the team of the player at half that number: a shot off the post went to
  // the wrong team most of the time (Match Viewer, from a league game: Finland's three posts all went to the Czechs).
  // The ldx / cpx (6 bytes) becomes a jsl to lda lastplayer / asl a / tax / cpx #$0018 / rtl (the bcs after reads the
  // carry the cpx left). Since doshot sets lastplayer to the shooter, a shot straight off the post counts for their
  // team.
  postsFix: (rom) => {
    const plain = only(rom, 'ad....d020da' + 'ae....e01800' + 'b016bd....f005a20200')
    const hooked = only(rom, 'ad....d020da' + '22......eaea' + 'b016bd....f005a20200')
    const site = (plain >= 0 ? plain : hooked) + 6
    if ((plain >= 0) === (hooked >= 0)) return null
    // The lastplayer address: from the ldx, or from the code the jsl calls.
    const code = plain >= 0 ? -1 : loRomOffset(rom[site + 3], readU16(rom, site + 1))
    if (hooked >= 0 && (code < 0 || code + 9 > rom.length || rom[code] !== 0xad || !same(rom, code + 3, hexBytes('0AAAE018006B')))) return null
    const lastplayer = plain >= 0 ? readU16(rom, site + 1) : readU16(rom, code + 1)
    return withFarCode(rom, site, bytesOf('AE', word(lastplayer), 'E01800'), 2, bytesOf('AD', word(lastplayer), '0AAAE018006B'))
  },
  freeBurst: (rom) => {
    const found = only(rom, '22......af......f0..a5..38e9....85..22......af......c90200d005a90010')
    if (found < 0) return null
    return [{ at: found + 13, original: hexBytes('E9CC00'), hacked: hexBytes('E90000') }]
  },
  // playeracc's speed class: lda d0 (energy) / lsr / clc / adc #$800 / tax, then leg speed x 16 times it, the
  // high word the MaxSpeed index; so no energy halves the class. With the shift and add gone it is the
  // energy itself, as on the Genesis: an empty skater skates at the slowest class there is.
  energySpeed: (rom) => {
    const found = only(rom, 'a5..' + '..........' + 'aa680a0a0a0a22')
    if (found < 0) return null
    return [{ at: found + 2, original: hexBytes('4A18690008'), hacked: hexBytes('EAEAEAEAEA') }]
  },
  // The goalie's stick test (checkpuckcoll_ccx .9) takes the frame's stick spot: |x| is the reach, and
  // |y| a height, from (2/3)|y| - (2/3)|x| to (2/3)|y| + (2/3)|x| (at least 5), so a stick held up or
  // down the ice never reaches a puck on it, and a goalie's X poke straight ahead is useless (Match
  // Viewer). The stick box is centred on the stick spot (GetHot) and its size, the reach, comes from
  // GetFrameHot, about 2 for every poke frame (Match Viewer). While they are in the poke (SPA = SPAgpoke), the
  // new code makes the reach at least 6, a skater's steal radius, and the bottom of the height the ice,
  // keeping its top, so the poke knocks loose a puck on the ice within 6 units of its tip and still
  // cannot knock down a raised shot. Nothing else changes: their stance and stick saves are as before,
  // and a poke that reaches the puck knocks it loose, as a sideways one does. sta d3 / ldx curobj after the
  // height becomes jsr / nop. SPA and the poke's animation are read from puckglue and assgoalie.
  // Tied regular-season games, as the Genesis's (hacks.ts): the game decides game over twice at the end of an
  // overtime. PeriodOver: after overtime gsp goes back to 3, and lda.l OptPlayMode / bne .2 lets only a playoff
  // game on to the tie test, a regular-season one getting gsp 4 first; the bne becomes bra. clockcont_0's .8:
  // lda gsp / cmp #3 / bne / lda.l OptPlayMode / beq .7 ends a regular-season overtime; the beq goes. Each
  // regular-season overtime is ResetClock's, 5:00.
  seasonOvertime: (rom) => {
    const period = only(rom, 'ee....ad....c90300f0..90..a903008d....af........06a904008d....ad....cd....')
    const clock = only(rom, 'ad....c90300d006af..........22')
    if (period < 0 || clock < 0) return null
    // The beq goes back 97 bytes, to .7, in every build.
    return [
      { at: period + 23, original: hexBytes('D0'), hacked: hexBytes('80') },
      { at: clock + 12, original: hexBytes('F09F'), hacked: hexBytes('EAEA') },
    ]
  },
  goaliePoke: (rom) => {
    const found = only(rom, '9822......a5a589008' + '0f00449ffff1a85ad0aaabf......85b5a5a989008' + '0f00449ffff1a0aaabf......')
    const spa = only(rom, 'a491a9....99....b9....c9....')
    const poke = only(rom, 'a9....22......a9f0009d')
    if (found < 0 || spa < 0 || poke < 0) return null
    const site = found + 43
    // assgoalie .22 starts the poke: sta facedir,x / sta pfalock,x with A the poke's direction, so straight up
    // the ice (direction 0) leaves the facing unlocked and the next think stands them up before the poke reaches
    // full stretch, in the original game too (Match Viewer). pfalock is only tested for non-zero, so its sta
    // becomes a jsr to code storing $80. Both hooks share one block of new code, in the same bank.
    const lockAt = poke - 3
    if (loRomBank(site, 0x80) !== loRomBank(lockAt, 0x80)) return null
    const head = bytesOf('85B1 A691 BD', rom.slice(spa + 9, spa + 11), 'C9', rom.slice(poke + 1, poke + 3))
    const reach = bytesOf(head, 'D012 A90600 C5AD 9002 85AD A5B1 18 65B5 85B5 64B1 A6E4 60')
    const siteOriginal = hexBytes('85B1A6E4')
    const isIn = !same(rom, site, siteOriginal)
    const room = isIn ? loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1)) : -1
    // pfalock's address: from the sta, or from the code where it is in.
    const lockStore = isIn ? rom.slice(room + reach.length + 4, room + reach.length + 6) : rom.slice(lockAt + 1, lockAt + 3)
    if (!isIn && rom[lockAt] !== 0x9d) return null
    const lock = bytesOf('A98000 9D', lockStore, '60')
    const code = bytesOf(reach, lock)
    const at = isIn ? room : roomInBank(rom, site, code.length)
    if (at < 0) return null
    return [
      { at: site, original: siteOriginal, hacked: bytesOf('20', word(loRomAddress(at)), 'EA') },
      { at: lockAt, original: bytesOf('9D', lockStore), hacked: bytesOf('20', word(loRomAddress(at + reach.length))) },
      { at, original: unused(code.length), hacked: code },
    ]
  },
  noInterference: (rom) => {
    const found = only(rom, '38e91f00' + '....' + 'bd....890040d0b5a9140038fd....22')
    return found < 0 ? null : [{ at: found + 4, original: hexBytes('30BD'), hacked: hexBytes('80BD') }]
  },
  noFlips: (rom) => {
    // The bytes changed are wildcards, so the places are found either way.
    const human = only(rom, 'c5..f0..a5..890080d0..890040d0..bd....f0')
    const computer = only(rom, 'ad....290300..034c....a92000')
    if (human < 0 || computer < 0) return null
    return [
      { at: human + 15, original: hexBytes('18'), hacked: hexBytes('00') },
      { at: computer + 6, original: hexBytes('D0'), hacked: hexBytes('80') },
    ]
  },
  noPenaltyShots: (rom) => {
    // (After it releasepl, whose first five bytes the return fix, releasePlaces, changes.)
    const found = only(rom, '....' + '4c....a9ffff8003a900006b' + '..........' + 'b5a548')
    return found < 0 ? null : [{ at: found, original: hexBytes('D003'), hacked: hexBytes('D008') }]
  },
  noGoalPosts: (rom) => {
    const found = only(rom, '4c....64a9ad....450c30d1a9000038e50c850ca9000038e5a585a5ad....d0bc' + '......' + 'c90d00f00ea5adc91200')
    const moved = shift(rom)
    if (found < 0 || moved === null) return null
    return [{ at: found + 0x21, original: bytesOf('AD', word(0x0df9 + moved)), hacked: bytesOf('4C', word(loRomAddress(found))) }]
  },
  // The intros are skipped by taking out the call that plays them; to put it
  // back, the call is taken from the ROM as it was opened where it is not here.
  barrPick: (rom) => {
    const found = only(rom, 'c90800b0..9c....c9..00b0..a9ffff8d')
    return found < 0 ? null : [{ at: found + 8, original: hexBytes('C90400'), hacked: hexBytes('C90000') }]
  },
  // Its addresses from the code neither way changes: hotextreme and hotterteam
  // from the threshold, VisTeam and the sums from the visitors' branch before
  // it, and RandomWord from deflect's jsl.
  barrCoin: (rom) => {
    const found = only(rom, 'c90800b0..9c....c9..00b0..a9ffff8d')
    const random = only(rom, 'a9ffff8d....22......29ff1f38e90010')
    if (found < 0 || random < 0 || rom[found - 13] !== 0xad || rom[found - 10] !== 0x8d || rom[found - 4] !== 0x38) return null
    const at = (o: number) => rom[o] | (rom[o + 1] << 8)
    const [extreme, hotter, visitors, sum] = [at(found + 6), at(found + 17), at(found - 12), at(found - 2)]
    return [
      {
        at: found - 30,
        original: bytesOf('A90100 8D', word(extreme), 'AD', word(sum), '38 ED', word(sum + 2), '3002 800D'),
        hacked: bytesOf('9C', word(extreme), '22', rom.slice(random + 7, random + 10), '1006 AD', word(visitors), '8D', word(hotter), '6B EA'),
      },
    ]
  },
  skipEaIntro: (rom) => eaIntro(rom),
  skipPucksIntro: (rom, source) => intro(rom, source, '2226859ba900008d....2226859b9c....', '22......ad....d0fbad....d0f6a900008f'),
  penaltyShotFixes: (rom) => penaltyShotFixes(rom),
  // The comeback bonus (bug 25), as on the Genesis: setplayer works out half
  // the period less the clock, then beq .2 and bpl .6, which skips the bonus in
  // the second half of the third period where it should skip it in the first.
  // The fix makes the bpl a bmi. Exactly half still gets it. (Match Viewer.)
  comebackFix: (rom) => {
    const found = only(rom, 'a5a538ed....f002....ad....38')
    if (found < 0 || (rom[found + 8] !== 0x10 && rom[found + 8] !== 0x30)) return null
    return [{ at: found + 8, original: hexBytes('10'), hacked: hexBytes('30') }]
  },
  // The awareness slip (bug 20), as on the Genesis: the winger's and the
  // centre's offence jobs (asswingo, asscentero) reload the decision timer with
  // adc aidef,x where the other offence jobs use aioff. The fix makes both
  // aioff: the operand's low byte $43 becomes $23. Each is found by the jump
  // to it (the same in every build). The defence jobs, which jump to theirs
  // the same way, keep aidef. (Match Viewer's reading of the reloads.)
  awarenessFix: (rom) => {
    const sites = ['30034c2d85187d', '30034c798b187d'].map((pattern) => only(rom, pattern))
    if (sites.some((found) => found < 0 || (rom[found + 7] !== 0x43 && rom[found + 7] !== 0x23))) return null
    return sites.map((found) => ({ at: found + 7, original: hexBytes('43'), hacked: hexBytes('23') }))
  },
  // The second assist (bug 1), as on the Genesis: a2touchpuck shifts a team's
  // last touches down (tmtouch2 to tmtouch3, tmtouch1 to tmtouch2) with no
  // check, then drops the third if the new toucher is it too. So in C, A, B,
  // A, with A scoring, B has the only assist. The fix keeps tmtouch3 where the
  // new toucher is tmtouch2 already, as the Genesis fix does: the 12 bytes of
  // the shift become a call to the shift with that test. The SNES has no
  // other shift. Found by the bra .3 before it and the code after, which
  // stores d0 (the toucher) in tmtouch1 and compares it with tmtouch3.
  // (Match Viewer's reading, tested in the game in all three builds.)
  secondAssist: (rom) => {
    const found = only(rom, '800c' + '..'.repeat(12) + 'a5..99....d9....d006a9ffff99')
    if (found < 0) return null
    const site = found + 2
    const d0 = rom[site + 13]
    const [t1, t3] = [word(readU16(rom, site + 15)), word(readU16(rom, site + 18))]
    const t2 = word(readU16(rom, site + 15) + 4)
    const original = bytesOf('B9', t2, '99', t3, 'B9', t1, '99', t2)
    const call = (to: number) => bytesOf('20', word(to), 'EA'.repeat(9))
    if (!same(rom, site, original) && !(rom[site] === 0x20 && same(rom, site + 3, hexBytes('EA'.repeat(9))))) return null
    const code = bytesOf('A5', d0, 'D9', t2, 'F006', original, '60')
    return withNewCode(rom, site, call, original, code)
  },
  // Assists lost after a regained puck (Match Viewer: 10 of 259 recorded
  // goals). a2touchpuck's "already the last toucher" exit, cmp tmtouch1,y /
  // beq at $9E:C523 in the original game, runs before the overwrite flag
  // (tmflags bit 2) is cleared, so when the last toucher before an opponent
  // wins the puck back themselves the flag stays set, and the teammate they pass
  // to then overwrites them as the last toucher, and their assist is lost. The
  // fix calls new code in place of the cmp and beq: the same compare, and on
  // the same player the flag cleared (the list kept) before going on where
  // the beq went, with A reloaded from the direct-page copy the routine
  // compares (16-bit A and index, as there). Found by the code around it in
  // every build: the 2 MB ones have their RAM $6000 on.
  // Injury risk from knockdowns, as NOSE4Web's Genesis option (the sites
  // read by Match Viewer). A word a player at $7E:F034, 32 a team (free in
  // every recorded game of the original and its 1 MB edits; not in the
  // rebuilt builds, whose RAM is elsewhere). FallDown's .2, which every real
  // fall reaches, has lda.w #$0078: that becomes jsr to code that adds 1 (to
  // at most 255) for a skater (position,y) knocked down by a player (X below
  // $18). The roll (lda #150 / jsl randoma8 / asl / ldy a2 / sec / sbc.w
  // impact,y / bpl .23: an injury when the result is below 0) has its sbc
  // become jsr to code that also takes off count x bonus, at most 5 x bonus,
  // leaving the result and its flags for the bpl. StartGame's jsl
  // restoreteams (its jsl clearTeamStats is defence control's site) and
  // PeriodOver's first jsl forcefade go through code that clears, or halves,
  // the counts first. The four pieces are one block in FallDown's bank.
  injuryBonus: (rom, _source, amount) => {
    const env = energyEnv(rom)
    const s = shift(rom)
    if (!env || s === null) return null
    const COUNT_AFTER = '99....bd....38f9....85..bd....38f9....85..22'
    const count = only(rom, 'a4..' + '......' + COUNT_AFTER)
    // With the fights in, their jml F_countcheck has taken the ldy a2 / lda #$78 (Match Viewer): the two share the
    // place, the fights' jml going to a stub of this code, ldy a2 / jsr count / jml F_countcheck.
    const fight = count < 0 ? snesFightState(rom, [SNES_FIGHT_SHARED_SITE]) : undefined
    const shared = fight?.kind === 'in' ? only(rom, '5c......ea' + COUNT_AFTER) : -1
    // The bne after the clock's lda may be the injuries choice's bra (never injured).
    const roll = ['d0', '80'].map((branch) => only(rom, 'a99600' + '22......0aa4..38' + '......' + `10..ad....${branch}..b9....`)).find((at) => at >= 0) ?? -1
    const start = only(rom, 'a9....0c....' + '........' + '22......22......a9..00')
    const period = only(rom, '22......22......22......22......ad....d0..ad....d0..22......ad....d0..22......af')
    if ((count < 0 && shared < 0) || roll < 0 || start < 0 || period < 0) return null
    const chained = count < 0
    const sites = { count: chained ? shared : count + 2, roll: roll + 11, start: start + 10, period }
    const fightJump = fight?.kind === 'in' ? snesFightCountJump(fight.bank) : null
    // The stub, where a chained one is in: ldy a2 (the ldy of the place, as the fights' F_countcheck has it); jsr; jml.
    const stubOf = (blockAddress: number, a2: number) => bytesOf('A4', a2, '20', word(blockAddress), fightJump!.subarray(0, 4))
    let hooked: boolean
    let block = -1
    let a2 = rom[count >= 0 ? count + 1 : -1] ?? 0x91
    if (chained) {
      hooked = !same(rom, sites.count, fightJump!)
      if (hooked) {
        const stub = loRomOffset(rom[sites.count + 3], readU16(rom, sites.count + 1))
        if (rom[stub] !== 0xa4 || rom[stub + 2] !== 0x20) return null
        a2 = rom[stub + 1]
        block = loRomOffset(loRomBank(sites.count, 0x80), readU16(rom, stub + 3))
        if (!same(rom, stub, stubOf(loRomAddress(block), a2))) return null
      } else a2 = 0x91
    } else {
      hooked = rom[sites.count] === 0x20
      block = hooked ? loRomOffset(loRomBank(sites.count, 0x80), readU16(rom, sites.count + 1)) : -1
    }
    const position = word(readU16(rom, roll + 22))
    // The counts: $7E:F034 in the original game and its 1 MB edits; in the rebuilt builds, whose title screen keeps its
    // team list at $7E:F000-$F03F, past it at $7E:F040 (the 32-team LoROM build: Match Viewer found $7E:F03F-$FFFF
    // never written), or in BW-RAM at $40:5400, past the shootout's save (the SA-1 builds: $40:4800-$5FFF free).
    const table = snesCodeInPlace(rom) ? '34F07E' : s === 0 ? '40F07E' : '005440'
    const ofY = bytesOf('B9', env.pnum, '29FF00 0A AA B9', env.pfteam, 'F006 8A 18 694000 AA')
    // This version counts only while the clock runs (lda gmclock / bne, after the whistle nothing); the first counted after it too.
    const offsets = (clocked: boolean) => {
      const rollAt = clocked ? 54 : 49
      return { rollAt, startAt: rollAt + 65, periodAt: rollAt + 65 + 26 }
    }
    const build = (clocked: boolean, bonus: number, impact: number[], restore: Uint8Array, fade: Uint8Array) =>
      bytesOf(
        // Count.
        'DA', clocked ? bytesOf('AD', env.gmclock, 'D02B') : [], 'B9', position, 'F026 E01800 B021', ofY, 'BF', table, 'C9FF00 B005 1A 9F', table,
        'FA A97800 60',
        // Roll (65 bytes).
        '48 DA', ofY, 'BF', table, 'AA A90000 E00000 F007 18 69', word(bonus), 'CA 80F4 C9', word(bonus * 5), '9003 A9', word(bonus * 5),
        'FA 48 A303 38 F9', impact, '38 E301 8303 68 68 60',
        // Each game (26 bytes), and each intermission (28 bytes): the flags kept, 16-bit registers meanwhile.
        '08 C230 48 DA A27E00 A90000 9F', table, 'CA CA 10F8 FA 68 28 5C', restore,
        '08 C230 48 DA A27E00 BF', table, '4A 9F', table, 'CA CA 10F3 FA 68 28 5C', fade,
      )
    let found: { clocked: boolean; bonus: number; impact: number[]; restore: Uint8Array; fade: Uint8Array } | null = null
    if (hooked) {
      for (const clocked of [true, false]) {
        const at = offsets(clocked)
        const bonus = readU16(rom, block + at.rollAt + INJURY_BONUS_AT)
        const impact = word(readU16(rom, block + at.rollAt + INJURY_IMPACT_AT))
        const restore = rom.slice(block + at.startAt + 23, block + at.startAt + 26)
        const fade = rom.slice(block + at.periodAt + 25, block + at.periodAt + 28)
        if (same(rom, block, build(clocked, bonus, impact, restore, fade))) {
          found = { clocked, bonus, impact, restore, fade }
          break
        }
      }
      if (!found) return null
    }
    const clocked = amount !== undefined || !found ? true : found.clocked
    const bonus = amount ?? found?.bonus ?? RECOMMENDED_SNES_INJURY_BONUS
    const impact = found?.impact ?? word(readU16(rom, sites.roll + 1))
    const restore = found?.restore ?? rom.slice(sites.start + 1, sites.start + 4)
    const fade = found?.fade ?? rom.slice(sites.period + 1, sites.period + 4)
    const plain = build(clocked, bonus, impact, restore, fade)
    // Chained, the stub follows the code.
    const length = plain.length + (chained ? 9 : 0)
    const at = hooked ? block : roomInBank(rom, sites.count, length)
    if (at < 0) return null
    const address = loRomAddress(at)
    const code = chained ? bytesOf(plain, stubOf(address, a2)) : plain
    const { rollAt, startAt, periodAt } = offsets(clocked)
    const long = (offset: number) => bytesOf('22', word(address + offset), 0x80 | Math.floor(at / 0x8000))
    const countPlace: Placed = chained
      ? { at: sites.count, original: fightJump!, hacked: bytesOf('5C', word(address + plain.length), 0x80 | Math.floor(at / 0x8000), 'EA') }
      : { at: sites.count, original: hexBytes('A97800'), hacked: bytesOf('20', word(address)) }
    return [
      countPlace,
      { at, original: unused(code.length), hacked: code, amount: bonus, earlier: !clocked },
      { at: sites.roll, original: bytesOf('F9', impact), hacked: bytesOf('20', word(address + rollAt)) },
      { at: sites.start, original: bytesOf('22', restore), hacked: long(startAt) },
      { at: sites.period, original: bytesOf('22', fade), hacked: long(periodAt) },
    ]
  },
  // Energy lost to hits (a community idea; the sites read by Match Viewer),
  // as NOSE4Web's Genesis option. FallDown's .t2 (a real fall: X the
  // hitter, a2 the player hit) starts lda.w position,x / beq .2; the lda
  // becomes jsr to code that, with line changes on (lda.l OptLine / beq, the
  // energy drain's own test), for a skater (position,y) knocked down by a
  // player (X below $18, not the puck), takes the amount off with getpde and
  // setpde (X, Y and the a2, d0 and d1 they use kept), then does the lda, so
  // the beq after it is as before. holdcheck's lda.w #SPAflail, the moment a
  // hold or hook catches X, becomes jsr to code that takes its amount off X
  // the same way, then does the lda. Every address is taken from the ROM's
  // own code, so it goes into every build.
  hitEnergy: (rom, _source, amount) => {
    const env = energyEnv(rom)
    // The team's check count after it: lda tmchecks,y, or a jsr where a ROM counts checks its own way (Classic, SDL16).
    const tail = 'f0..64..bd....f005a9020085..ad....d0..a4........1a99'
    const plain = only(rom, 'bd....' + tail)
    const hooked = plain >= 0 ? -1 : only(rom, '20....' + tail)
    const site = plain >= 0 ? plain : hooked
    if (!env || site < 0) return null
    const code = plain >= 0 ? -1 : loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1))
    const { a2, d0, d1 } = env
    // This version takes nothing while the clock is stopped (lda gmclock / bne: after the whistle); the first took it then too.
    const shift = (clocked: boolean) => (clocked ? 5 : 0)
    const build = (clocked: boolean, value: number, position: number[]) =>
      bytesOf(
        'DA 5A A5', a2, '48 A5', d0, '48 A5', d1, '48', clocked ? bytesOf('AD', env.gmclock, 'D023') : [], env.optLine, 'F0 1D E0 1800 B0 18 A4', a2,
        'B9', position, 'F0 11 BB 22', env.getpde, 'A5', d0, '38 E9', word(value), '85', d0, '22', env.setpde,
        '68 85', d1, '68 85', d0, '68 85', a2, '7A FA BD', position, '60',
      )
    let found: { clocked: boolean; value: number; position: number[] } | null = null
    if (code >= 0) {
      for (const clocked of [true, false]) {
        const position = word(readU16(rom, code + HIT_POSITION_AT + shift(clocked)))
        const value = readU16(rom, code + HIT_AMOUNT_AT + shift(clocked))
        if (same(rom, code, build(clocked, value, position))) {
          found = { clocked, value, position }
          break
        }
      }
      if (!found) return null
    }
    const clocked = amount !== undefined || !found ? true : found.clocked
    const position = found?.position ?? word(readU16(rom, site + 1))
    const value = amount ?? found?.value ?? RECOMMENDED_SNES_HIT_ENERGY
    const places = withNewCode(rom, site, (to) => bytesOf('20', word(to)), bytesOf('BD', position), build(clocked, value, position))
    return places && [places[0], { ...places[1], amount: value, earlier: !clocked }]
  },
  holdEnergy: (rom, _source, amount) => {
    const env = energyEnv(rom)
    const tail = '9d....22......a6..a4..84..86..'
    const plain = only(rom, 'a9....' + tail)
    const hooked = plain >= 0 ? -1 : only(rom, '20....' + tail)
    const site = plain >= 0 ? plain : hooked
    if (!env || site < 0) return null
    const code = plain >= 0 ? -1 : loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1))
    const { a2, d0, d1 } = env
    const shift = (clocked: boolean) => (clocked ? 5 : 0)
    const build = (clocked: boolean, value: number, flail: number[]) =>
      bytesOf(
        'DA 5A A5', a2, '48 A5', d0, '48 A5', d1, '48', clocked ? bytesOf('AD', env.gmclock, 'D016') : [], env.optLine, 'F0 10 22', env.getpde, 'A5', d0,
        '38 E9', word(value), '85', d0, '22', env.setpde, '68 85', d1, '68 85', d0, '68 85', a2, '7A FA A9', flail, '60',
      )
    let found: { clocked: boolean; value: number; flail: number[] } | null = null
    if (code >= 0) {
      for (const clocked of [true, false]) {
        const flail = word(readU16(rom, code + HOLD_FLAIL_AT + shift(clocked)))
        const value = readU16(rom, code + HOLD_AMOUNT_AT + shift(clocked))
        if (same(rom, code, build(clocked, value, flail))) {
          found = { clocked, value, flail }
          break
        }
      }
      if (!found) return null
    }
    const clocked = amount !== undefined || !found ? true : found.clocked
    const flail = found?.flail ?? word(readU16(rom, site + 1))
    const value = amount ?? found?.value ?? RECOMMENDED_SNES_HOLD_ENERGY
    const places = withNewCode(rom, site, (to) => bytesOf('20', word(to)), bytesOf('A9', flail), build(clocked, value, flail))
    return places && [places[0], { ...places[1], amount: value, earlier: !clocked }]
  },
  // McMarkis's "5 Minutes, 99 Min OT\" (their Genesis patch), as NOSE4Web's
  // Genesis option has it. ResetClock has, for overtime: lda.l OptPlayMode /
  // bne .1 (playoffs: as long as a period) / lda #300 / sta d0 (the regular
  // season's 5:00, the Clock's overtime). Its first 6 bytes become jmp / nop
  // to 26 bytes in the same bank that make the same test, then in the
  // regular season on the fourth length (Optperlen 3, read as GetPeriodTime
  // reads it) set 99:00 and go on to .1; otherwise they go back to the lda.
  // The menu's fourth length is the 30-second periods hack's, so that is
  // needed too; its length and text are set on Game settings.
  fourthPeriodOvertime: (rom) => {
    const before = 'ad....f007a9....85a58013ad....c90300300b'
    const plain = only(rom, before + 'af......d005a9....85a5')
    const hooked = plain >= 0 ? -1 : only(rom, before + '4c....eaeaeaa9....85a5')
    const found = plain >= 0 ? plain : hooked
    const period = findCode(rom, 'afc234..0aaabf')
    if (found < 0 || !period) return null
    const site = found + 20
    const from = plain >= 0 ? site : loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1))
    if (rom[from] !== 0xaf) return null
    const playMode = rom.slice(from, from + 4)
    const address = loRomAddress(site)
    const code = bytesOf(playMode, 'D00E', rom.slice(period.at, period.at + 4), 'C90300 D008 A9', word(FOURTH_OVERTIME), '85A5 4C', word(address + 11), '4C', word(address + 6))
    return withNewCode(rom, site, (to) => bytesOf('4C', word(to), 'EAEAEA'), bytesOf(playMode, 'D005'), code)
  },
  regainAssist: (rom) => {
    const after = 'b9(....)890400f01929fbff99'
    const plain = only(rom, '85(..)a4..d9(....)f03d' + after)
    const hooked = plain >= 0 ? -1 : only(rom, '85(..)a4..20....eaea' + after)
    const found = plain >= 0 ? plain : hooked
    if (found < 0) return null
    const site = found + 4
    const dp = rom[found + 1]
    const flags = readU16(rom, site + 6)
    let toucher: number
    let target: number
    if (plain >= 0) {
      toucher = readU16(rom, site + 1)
      target = (loRomAddress(site) + 5 + 0x3d) & 0xffff
    } else {
      const code = loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1))
      if (rom[code] !== 0xd9 || rom[code + 18] !== 0x4c) return null
      toucher = readU16(rom, code + 1)
      target = readU16(rom, code + 19)
    }
    const original = bytesOf('D9', word(toucher), 'F03D')
    const call = (to: number) => bytesOf('20', word(to), 'EAEA')
    const code = bytesOf('D9', word(toucher), 'F001 60 68 B9', word(flags), '29FBFF 99', word(flags), 'A5', dp, '4C', word(target))
    return withNewCode(rom, site, call, original, code)
  },
  // Stick deflections (bug 34), as on the Genesis but wider: in puckstick, a
  // puck too fast for the goalie to catch takes .t1x (nopuck 8) to .3, which
  // plays the sound, has them touch it and deflects it, and never counts the
  // shot (ChkShotStat). That is a hard shot off their stick, low or high, or
  // their glove. The fix points .t1x's jmp .3 at new code: for a goalie
  // (position 0) it calls ChkShotStat first, which counts a shot only while
  // the puck is a shot (sf2shot) and the clock runs, and clears sf2shot so it
  // counts once; then it goes on to .3. Y is the player there. Found by the
  // tests before .t1x (lda position,x; beq .t1x; lda d2; cmp #$25; bcc), and
  // ChkShotStat by its start. (Match Viewer's reading and hook, tested in the
  // game: every changed shot one more on goal, none counted twice.)
  stickShots: (rom) => {
    const found = only(rom, 'bd....f0..a5..c9250090034c....a4..a9080099....4c....')
    // ChkShotStat's start: lda #sf2shot / trb sflags, or the shot map's jsl there.
    const shots = [...findCodeAll(rom, 'a900101c....d0034c....ad....f0034c....a58d48a58f48'), ...findCodeAll(rom, '22......eaead0034c....ad....f0034c....a58d48a58f48')]
    const shot = shots.length === 1 ? shots[0].at : -1
    if (found < 0 || shot < 0) return null
    const site = found + 23
    const position = word(readU16(rom, found + 1))
    const bank = loRomBank(site, 0x80)
    const target = loRomOffset(bank, readU16(rom, site + 1))
    // .3 starts lda #3, jsl PuckSfx; or the jump is to the new code, which ends jmp .3.
    const head = bytesOf('B9', position, 'D004 22')
    const dot3 = same(rom, target, hexBytes('A90300 22')) ? readU16(rom, site + 1) : same(rom, target, head) ? readU16(rom, target + 10) : -1
    if (dot3 < 0) return null
    const original = bytesOf('4C', word(dot3))
    const code = bytesOf(head, word(loRomAddress(shot)), loRomBank(shot, 0x80), '4C', word(dot3))
    return withNewCode(rom, site, (to) => bytesOf('4C', word(to)), original, code)
  },
  // The game's scratch variables (a2 $91, d0 $A5, ...) are direct-page ones and never shifted. Where the Vault's code
  // names one by its full address, `direct` keeps that on the builds with D = $0000 and uses the direct-page form on
  // the SA-1 ones, which run this code with D = $3000 (Match Viewer: shifted, then full addresses, both failed there).
  // The five made first for the original game's layout (SITES), found by the code around them in the builds whose
  // code is elsewhere, with their variables moved (`shift`) and the routines they call read from that build's code.
  // On the original game each gives exactly the bytes SITES has (the new code where the free room is).
  showMaxBoost: (rom) => {
    const s = shift(rom)
    const found = only(rom, 'c964009003a9640085a5fa4c....a5b185a5fa4c')
    if (s === null || found < 0) return null
    const site = found + 11
    const head = hexBytes('A516 C98000 B003 4C')
    const target = loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1))
    const back = same(rom, target, head) ? readU16(rom, target + head.length) : readU16(rom, site + 1)
    return withNewCode(rom, site, (to) => bytesOf('4C', word(to)), bytesOf('4C', word(back)), bytesOf(head, word(back), 'A96400', direct(s, '8D', 0xa5), '6B'))
  },
  extraAttackerFix: (rom) => {
    const s = shift(rom)
    const found = only(rom, '22......3865a585a5ad....38ed....' + '......' + 'f0..c90200f0..c90300f0..c90400f0..a5a51a1a859520....cd....')
    if (s === null || found < 0) return null
    const site = found + 16
    const [lines, slots] = [readU16(rom, found + 10), readU16(rom, found + 14)]
    const tail = found + 16 + 3 + 2 + 5 * 3 + 6
    const byte = readU16(rom, tail + 1)
    const lineSlot = readU16(rom, tail + 4)
    // The byte at [$95] read (8D72 in the original) and written (8D7C) by two routines, one after the other.
    if (!same(rom, loRomOffset(loRomBank(site, 0x80), byte), hexBytes('E220A795C22029FF0060 29FF00E2208795C22060'))) return null
    const code = bytesOf(
      '48 A5A5 18 690500 8595 A20600 EA A595 20', word(byte), 'CF', word(lineSlot), '9F F007 C695 CA D0F0 801E CA A5A5 18 6D', word(lines), 'ED', word(slots),
      '8595 20', word(byte), '48 A5A5 86AF 18', direct(s, '6D', 0xaf), '8595 68 20', word(byte + 10), '68 C90100 60',
    )
    return withNewCode(rom, site, (to) => bytesOf('20', word(to)), hexBytes('C90100'), code)
  },
  forwardsAndDefence: (rom) => {
    const s = shift(rom)
    const found = only(rom, 'ad....38ed....c90300' + '............' + 'a5a58d....22......a5a58d....22......ad....1865a58d')
    if (s === null || found < 0) return null
    const site = found + 10
    const [count, saved] = [readU16(rom, site + 9), readU16(rom, site + 18)]
    const [second, third] = [rom.slice(site + 12, site + 15), rom.slice(site + 21, site + 24)]
    // The first jsl: in its place, or the new code's first instruction where the hack is in.
    const hooked = same(rom, site, hexBytes('EAEAEA4C'))
    const target = hooked ? loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 4)) : -1
    if (hooked && rom[target] !== 0x22) return null
    if (!hooked && !same(rom, site, hexBytes('1021 22'))) return null
    const first = hooked ? rom.slice(target + 1, target + 4) : rom.slice(site + 3, site + 6)
    const back = loRomAddress(site) + 0x21
    const code = bytesOf('22', first, '8D', word(count), '22', second, 'A5A5 8D', word(saved), '22', third, '18 6D', word(count), '8D', word(count), 'AD', word(saved), '4C', word(back))
    // The jmp comes after three nops, so withNewCode (a call first) does not fit.
    const room = hooked ? target : roomInBank(rom, site, code.length)
    if (room < 0) return null
    return [
      { at: site, original: bytesOf('1021 22', first), hacked: bytesOf('EAEAEA 4C', word(loRomAddress(room))) },
      { at: room, original: unused(code.length), hacked: code },
    ]
  },
  manualPullGoalie: (rom) => {
    const s = shift(rom)
    const check = only(rom, 'a90200858d22......648da9020085..' + '..........' + '30')
    const presses = only(rom, 'ad....8d....ad....8d....ad....' + '......' + '60da0aaabd')
    const turn = only(rom, 'b9....0900ff99....22......6b6491')
    const beep = findCodeAll(rom, 'a900708564a9050022(......)')
    if (s === null || check < 0 || presses < 0 || turn < 0 || beep.length === 0) return null
    const bank = (at: number) => loRomBank(at, 0x80)
    const site = check + 16
    const tmgoalie = word(readU16(rom, turn + 1))
    const turnOver = rom.slice(turn + 10, turn + 13)
    const beepAt = rom.slice(beep[0].at + 9, beep[0].at + 12)
    const counts = 0x1ef0 + s
    // The team's pad: the original game's code reads it from the table at the code's end (lda table,y), with the data
    // bank the code's own. The SA-1 builds run this on the SA-1 CPU with their caller's data bank (SA1Call), so that
    // read finds other bytes and the goalie is never pulled (Match Viewer): there it is worked out from the team,
    // tya / lsr / inc (team 0 pad 1, team 2 pad 2), in the same three bytes. The table stays, unread. NOSE4Web's
    // before that fix (in moved builds: the table read, and the team as ldy $91+shift, absolute) is its earlier
    // version, replaced when asked.
    const padOf = (address: number, table: boolean) => (table ? bytesOf('B9', word(address + 0x53)) : hexBytes('98 4A 1A'))
    const checkOriginal = bytesOf('A491 B9', tmgoalie)
    const checkCode = (address: number, earlier?: boolean) =>
      bytesOf(
        'A20000', earlier ? bytesOf('AC', word(0x91 + s)) : direct(s, 'AC', 0x91), 'B9', tmgoalie, 'C900FF D001 60', padOf(address, earlier || snesCodeInPlace(rom)), 'DD', word(0x1c84 + s), 'F009 E8 E8 E00400 D0F1 802D BD', word(counts),
        'F028 9E', word(counts), 'EA EA EA B9', tmgoalie, 'F007 C9FFFF F002 8016 49FFFF 99', tmgoalie, '22', turnOver, 'A90070 8564 A90500 22', beepAt,
        'A491 B9', tmgoalie, '60 0100 0200',
      )
    const pressSite = presses + 15
    const stored = readU16(rom, presses + 10) + 2
    const pressOriginal = bytesOf('8D', word(stored))
    const pressCode = bytesOf(
      '8D', word(stored), 'AD', word(0x15d8 + s), '4A 9007 9C', word(counts), '9C', word(counts + 2), '60 A20000 BD', word(0x0ab8 + s), '293000 F013 BD', word(0x0776 + s),
      '29FF00 C93000 D008 A91800 9D', word(counts), '8009 BD', word(counts), 'F004 3A 9D', word(counts), 'E8 E8 E00400 D0D5 60',
    )
    const CHECK_LENGTH = 87
    const placed = (at: number, original: Uint8Array) => {
      const hooked = !same(rom, at, original)
      if (hooked && rom[at] !== 0x20) return -2
      return hooked ? loRomOffset(bank(at), readU16(rom, at + 1)) : -1
    }
    const checkAt = placed(site, checkOriginal)
    const pressAt = placed(pressSite, pressOriginal)
    if (checkAt === -2 || pressAt === -2) return null
    const checkRoom = checkAt >= 0 ? checkAt : roomInBank(rom, site, CHECK_LENGTH)
    const pressRoom = pressAt >= 0 ? pressAt : roomInBank(rom, pressSite, pressCode.length)
    if (checkRoom < 0 || pressRoom < 0) return null
    const earlier = checkAt >= 0 && !snesCodeInPlace(rom) && same(rom, checkAt, checkCode(loRomAddress(checkAt), true))
    return [
      { at: site, original: checkOriginal, hacked: bytesOf('20', word(loRomAddress(checkRoom)), 'EAEA') },
      { at: checkRoom, original: unused(CHECK_LENGTH), hacked: checkCode(loRomAddress(checkRoom), earlier || undefined), ...(earlier ? { earlier: true } : {}) },
      { at: pressSite, original: pressOriginal, hacked: bytesOf('20', word(loRomAddress(pressRoom))) },
      { at: pressRoom, original: unused(pressCode.length), hacked: pressCode },
    ]
  },
  // Each player's bodychecks, given and taken, as NHL94SNESVault's PlayerStat_BodyChecks counts them (NHL94_Classic
  // and SDL16 have it, byte for byte): FallDown's team count (ldy a0 / lda tmchecks,y / inc / sta, a check made
  // in play) has its lda become jsr to code that adds 1 to the checker's (a3) byte at $168E and the player hit's
  // (a2) at $16C2, 26 a team (the roster place, from pnum), then does the lda. Both lists are in the game state
  // StartGame clears each game, the shootout's save included. They lie in the penalty log's room past its 20th
  // entry ($163E, 4 bytes an entry, room for 65), where the Vault put them, and where nhl94online.com reads them from
  // save states; a game with more than 20 penalties shares those bytes. Found by the code around it, the
  // variables moved as the build has them.
  bodychecks: (rom) => {
    const s = shift(rom)
    const found = only(rom, 'ad....d0..a489' + '......' + '1a99')
    if (s === null || found < 0) return null
    const site = found + 7
    const tmchecks = readU16(rom, found + 12)
    if (tmchecks !== 0x17b6 + s) return null
    const code = bodycheckCode(s)
    return withNewCode(rom, site, (to) => bytesOf('20', word(to)), bytesOf('B9', word(tmchecks)), code)
  },
  // The checks given shown in Player Stats in place of penalty minutes (PM becomes Cf, the sort title Checks), as
  // the Vault's PlayerStat_BodyChecks_Display, and sorted by them too: ComparePlayerStats' penalty minutes
  // (sep / lda ppenmin,y / cmp ppenmin,x) read the checks, where the Vault's still sorts by penalty minutes.
  bodychecksShown: (rom) => {
    const s = shift(rom)
    if (s === null) return null
    const ppenmin = word(0x198a + s)
    const given = word(BODYCHECKS_GIVEN + s)
    const draw = only(rom, 'a91d008d....e220bd' + hexOf(Uint8Array.from(ppenmin)) + 'c220')
    const drawn = draw >= 0 ? draw : only(rom, 'a91d008d....e220bd' + hexOf(Uint8Array.from(given)) + 'c220')
    const sortOf = (stat: number[]) => only(rom, 'e220b9' + hexOf(Uint8Array.from(stat)) + 'dd' + hexOf(Uint8Array.from(stat)) + 'c220')
    const sorted = [sortOf(ppenmin), sortOf(given)].find((at) => at >= 0) ?? -1
    const heading = ['Pt Sh PM', 'Pt Sh Cf'].map((text) => only(rom, hexOf(new TextEncoder().encode(text)))).find((at) => at >= 0) ?? -1
    const titles = ['5b20', '5b'].flatMap((open) => ['Penalties', ' Checks  '].map((text) => only(rom, open + hexOf(new TextEncoder().encode(text)) + (open === '5b' ? '20' : ''))).map((at) => (at < 0 ? -1 : at + open.length / 2)))
    const title = titles.find((at) => at >= 0) ?? -1
    if (drawn < 0 || sorted < 0 || heading < 0 || title < 0) return null
    return [
      { at: drawn + 8, original: bytesOf('BD', ppenmin), hacked: bytesOf('BD', given) },
      { at: sorted + 2, original: bytesOf('B9', ppenmin, 'DD', ppenmin), hacked: bytesOf('B9', given, 'DD', given) },
      { at: heading + 6, original: hexBytes('504D'), hacked: hexBytes('4366') },
      { at: title, original: new TextEncoder().encode('Penalties'), hacked: new TextEncoder().encode(' Checks  ') },
    ]
  },
  // Holdplayer: lda position,x; beq; lda pfalock,x; beq .t1; lda SPA,x; cmp #SPAburst; bne .t1; rtl.
  yButtonFix: (rom) => {
    const found = only(rom, 'bd....f00dbd....f009bd....c9....' + '....' + '6b')
    if (found < 0) return null
    const at = found + 16
    if (rom[at] === 0xd0 && rom[at + 1] === 0x01) return [{ at, original: hexBytes('D001'), hacked: hexBytes('EAEA') }]
    return rom[at] === 0xea && rom[at + 1] === 0xea ? [{ at, original: hexBytes('D001'), hacked: hexBytes('EAEA') }] : null
  },
  // Found by the icing rule just before it, which reads pfgoal.
  faceoffFix: (rom) => {
    const found = only(rom, 'a9580285a9b9....f005a9a8fd85a9')
    const moved = shift(rom)
    if (found < 0 || moved === null) return null
    const site = found + 15
    const pfgoal = readU16(rom, found + 6)
    const isIn = rom[site] === 0x20 && rom[site + 3] === 0x80
    // fox and foy: where the game's code stores them, or where the new code does.
    const from = isIn ? loRomOffset(loRomBank(site, 0x80), readU16(rom, site + 1)) + FACEOFF_FOX_AT : site + 85
    const fox = rom[from] | (rom[from + 1] << 8) | (rom[from + 2] << 16)
    const foy = fox + 2
    const original = hexBytes(faceoffOriginal(fox, foy))
    if (!isIn && !same(rom, site, original)) return null
    return withNewCode(rom, site, (to) => hexBytes(faceoffCall(to)), original, hexBytes(faceoffCode(PEN_BUF + moved, pfgoal, fox, foy)))
  },
}

function intro(rom: Uint8Array, source: Uint8Array | null, before: string, after: string): Placed[] | null {
  const pattern = before + '........' + after
  const found = only(rom, pattern)
  if (found < 0) return null
  const site = found + before.length / 2
  const call = (from: Uint8Array, at: number) => (from[at] === 0x22 ? from.slice(at, at + 4) : null)
  const fromSource = source && only(source, pattern) >= 0 ? call(source, only(source, pattern) + before.length / 2) : null
  return [{ at: site, original: call(rom, site) ?? fromSource, hacked: hexBytes('EAEAEAEA') }]
}

// The EA logo's routine (original game $9F:F436): it sets up the screen and the font, which the title screen after it
// needs too, then draws the logo from its jsr at +$37. That jsr becomes an rtl, so the setup is still done (Match
// Viewer, 2026-12-25). NOSE4Web's earlier version took the call to the routine out, setup and all: the title's text
// was garbled where the flying pucks stayed.
const EA_ROUTINE = '9c....22......22......22......e220a9ff8de2..c230a0a001a90060a2000022......643a643ca9....850ca99f00850e22......'
const EA_LOGO = 0x37
const EA_CALL = ['68858d68858f6b6bc23022......', '22....80a90000aa9f00007fcacad0f8']
function eaIntro(rom: Uint8Array): Placed[] | null {
  const routine = only(rom, EA_ROUTINE + '......64c3')
  const before = only(rom, EA_CALL[0] + '........' + EA_CALL[1])
  if (routine < 0 || before < 0) return null
  const site = before + EA_CALL[0].length / 2
  const address = 0x8000 | (routine & 0x7fff)
  const call = Uint8Array.of(0x22, address & 0xff, address >> 8, 0x80 | (routine >> 15))
  const logo = { at: routine + EA_LOGO, original: hexBytes('20'), hacked: hexBytes('6B') }
  if (holds(rom, { at: site, original: call, hacked: call }, 'original')) return [logo]
  // The earlier version: known by the call that is gone. Out, the call is back.
  return [{ at: site, original: call, hacked: hexBytes('EAEAEAEA'), earlier: true }]
}

// The injured out of the shootout without its fightinj step where the ROM now has fightinj (the fights put in after
// it): out, and in again with the step.
function refreshShootoutInjuries(rom: Uint8Array): void {
  const plain = shootoutInjuryPlaces(rom, true)
  const full = shootoutInjuryPlaces(rom)
  if (!plain || !full || !plain.every((place) => holds(rom, place, 'hacked')) || full.every((place) => holds(rom, place, 'hacked'))) return
  for (const place of plain) if (place.original) rom.set(place.original, place.at)
  for (const place of shootoutInjuryPlaces(rom) ?? []) rom.set(place.hacked, place.at)
}

// Each hack's places in `rom`, or null where it cannot be found there.
function placesOf(rom: Uint8Array, hack: SnesHack, source: Uint8Array | null, inPlace = snesCodeInPlace(rom), amount?: number): Placed[] | null {
  const sites = SITES[hack]
  if (inPlace && sites) {
    return sites.map((site) => ({ at: loRomOffset(site.at >> 16, site.at & 0xffff), original: hexBytes(site.original), hacked: hexBytes(site.hacked) }))
  }
  return RELOCATED[hack]?.(rom, source, amount) ?? null
}

// The amount a hack's code in the ROM holds (its places built from what is there).
function amountIn(rom: Uint8Array, hack: SnesAmount): number {
  const places = placesOf(rom, hack, null)
  if (!places || !places.every((place) => holds(rom, place, 'hacked'))) return SNES_AMOUNT_OFF[hack]
  return places.find((place) => place.amount !== undefined)?.amount ?? SNES_AMOUNT_OFF[hack]
}

const holds = (rom: Uint8Array, place: Placed, which: 'original' | 'hacked') => {
  const expected = place[which]
  return expected !== null && place.at + expected.length <= rom.length && same(rom, place.at, expected)
}

// Where a ROM's code has been moved and a hack's places cannot be found,
// the hack is unknown, and left alone. Worked out once for each ROM the
// project holds; the editor never changes those in place.
const detected = new WeakMap<Uint8Array, SnesHackState>()

export function detectSnesHacks(rom: Uint8Array): SnesHackState {
  const known = detected.get(rom)
  if (known) return known
  const bot = searchingOften(rom, () => snesRomBotIn(rom))
  // The other hacks are looked for with the ROM bot out, as some are found by code its calls stand in.
  const read = typeof bot === 'string' ? rom : withoutSnesRomBot(rom, bot)
  const state = searchingOften(read, () => detect(read))
  if (typeof bot !== 'string') {
    state.choices.romBot = true
    state.amounts!.romBot = bot.level
    // An earlier version of the bot: any Apply puts the current one in.
    if (bot.version > 0) state.vaultVersions!.push('romBot')
  }
  detected.set(rom, state)
  return state
}

function detect(rom: Uint8Array): SnesHackState {
  const inPlace = snesCodeInPlace(rom)
  const unknown: SnesHack[] = []
  const vaultVersions: SnesHack[] = []
  // With the injury risk chained after the fights (see injuryBonus), their shared place holds its jml, not theirs.
  const fightPlain = snesFightState(rom)
  const fightShared = fightPlain === undefined && rom[SNES_FIGHT_SHARED_SITE] === 0x5c ? snesFightState(rom, [SNES_FIGHT_SHARED_SITE]) : undefined
  const fight = fightPlain ?? (fightShared?.kind === 'in' ? fightShared : undefined)
  // The other Player Stats pages, with the blocked shots page (chained on them) taken out.
  const pageRom = withoutBlkPages(rom)
  const choices = Object.fromEntries(
    SNES_HACKS.map((hack) => {
      // The fights are a block of their own (snesfight.ts), not places as the other hacks are.
      if (hack === 'fighting') {
        if (fight === undefined) unknown.push(hack)
        if (fight?.kind === 'in' && fight.earlier) vaultVersions.push(hack)
        return [hack, fight?.kind === 'in']
      }
      // The ROM bot is out here (detectSnesHacks): its places the game's own, or something else.
      if (hack === 'romBot') {
        if (snesRomBotIn(rom) !== 'off') unknown.push(hack)
        return [hack, false]
      }
      const r =BLK_CHAINED.includes(hack) ? pageRom : rom
      const places = placesOf(r, hack, null, inPlace)
      if (places && places.every((place) => holds(r, place, 'original'))) return [hack, false]
      if (places && places.every((place) => holds(r, place, 'hacked'))) {
        if (places.some((place) => place.earlier)) vaultVersions.push(hack)
        return [hack, true]
      }
      const earlier = VAULT_VERSIONS[hack] ?? []
      if (inPlace && earlier.some((version) => version.every((site) => holds(rom, placedSite(site), 'hacked')))) {
        vaultVersions.push(hack)
        return [hack, true]
      }
      unknown.push(hack)
      return [hack, false]
    }),
  ) as SnesHackChoices
  // With the fights in, the injury risk's place holds their hook: it is off, not some other code; and the other way round.
  if (fight?.kind === 'in' && unknown.includes('injuryBonus')) unknown.splice(unknown.indexOf('injuryBonus'), 1)
  // Overtime until a goal takes clockcont_0's game over out, as the shootout after one overtime does: the shootout is off then.
  if (choices.seasonOvertime && unknown.includes('seasonShootout')) unknown.splice(unknown.indexOf('seasonShootout'), 1)
  // And the other way round: the shootout's hooks take the places overtime until a goal is found by.
  if (choices.seasonShootout && unknown.includes('seasonOvertime')) unknown.splice(unknown.indexOf('seasonOvertime'), 1)
  if (fight === undefined && choices.injuryBonus && snesFightState(rom, [SNES_FIGHT_SHARED_SITE])?.kind === 'none') unknown.splice(unknown.indexOf('fighting'), 1)
  // Without NOSE4Web's fights there is no fight for the momentum: off, not some other code.
  // (With the injury risk in, the fights' shared place holds its hook.)
  const noFights = fight?.kind === 'none' || snesFightState(rom, [SNES_FIGHT_SHARED_SITE])?.kind === 'none'
  for (const hack of FIGHT_HOOKERS) if (inPlace && noFights && unknown.includes(hack)) unknown.splice(unknown.indexOf(hack), 1)
  // The box-score QR code from before its menu item (14 December 2026).
  if (choices.boxScoreQr && snesQrMenuMissing(rom)) vaultVersions.push('boxScoreQr')
  // The shot map's first version (15 December 2026): any touch by a skater of the other team a block.
  if (choices.shotMap && snesShotMapOutdated(rom)) vaultVersions.push('shotMap')
  // Game Stats' added row is the giveaways' or the blocked shots': with one in, the other is off.
  if (choices.giveawaysShown && unknown.includes('blockedShotsShown')) unknown.splice(unknown.indexOf('blockedShotsShown'), 1)
  if (choices.blockedShotsShown && unknown.includes('giveawaysShown')) unknown.splice(unknown.indexOf('giveawaysShown'), 1)
  const amounts = Object.fromEntries(
    SNES_AMOUNTS.map((hack) => [hack, !choices[hack] ? SNES_AMOUNT_OFF[hack] : hack === 'fighting' ? (fight as { bonus: number }).bonus : amountIn(rom, hack)]),
  ) as Record<SnesAmount, number>
  // A build with its own player checks: the bodycheck counts are not offered (while they are off).
  const notOffered: Partial<Record<SnesHack, string>> = {}
  if (only(rom, CLEAR_PLAYER_CHECKS) >= 0) for (const hack of ['bodychecks', 'bodychecksShown'] as const) if (!choices[hack]) notOffered[hack] = OWN_CHECKS
  // A build with its own checks pages in Player Stats (columns 6 and 7) has no room for NOSE4Web's TOI page.
  if (!ownIceTime(rom) && only(rom, CLEAR_PLAYER_CHECKS) >= 0 && !choices.timeOnIceShown) {
    notOffered.timeOnIceShown = OWN_STAT_PAGES
    if (unknown.includes('timeOnIceShown')) unknown.splice(unknown.indexOf('timeOnIceShown'), 1)
  }
  // Only McMarkis's 2 MB builds count posts: elsewhere the fix is not offered, and not other code in the way.
  if (unknown.includes('postsFix') && only(rom, 'ad....d020da' + '..........00' + 'b016bd....f005a20200') < 0) {
    notOffered.postsFix = NO_POSTS
    unknown.splice(unknown.indexOf('postsFix'), 1)
  }
  // The NLC line is made for three builds' code: elsewhere not offered, and not other code in the way.
  if (unknown.includes('nlcDefault')) {
    notOffered.nlcDefault = NOT_NLC_BUILD
    unknown.splice(unknown.indexOf('nlcDefault'), 1)
  }
  // The puck friction fix is for the SA-1 builds only: elsewhere not offered, and not other code in the way.
  if (unknown.includes('puckFrictionFix') && shift(rom) !== 0x6000) {
    notOffered.puckFrictionFix = NOT_SA1
    unknown.splice(unknown.indexOf('puckFrictionFix'), 1)
  }
  // So is the ROM bot.
  if (unknown.includes('romBot') && shift(rom) !== 0x6000) {
    notOffered.romBot = NOT_BOT_BUILD
    unknown.splice(unknown.indexOf('romBot'), 1)
  }
  // So are the 60 fps timing fixes.
  if (unknown.includes('sixtyFpsFixes') && shift(rom) !== 0x6000) {
    notOffered.sixtyFpsFixes = NOT_SA1_TIMING
    unknown.splice(unknown.indexOf('sixtyFpsFixes'), 1)
  }
  // The computer goalie save fix too: elsewhere, or with McMarkis's own, not offered.
  if (unknown.includes('sa1GoalieFix') && (shift(rom) !== 0x6000 || ownSa1Goalie(rom))) {
    notOffered.sa1GoalieFix = shift(rom) !== 0x6000 ? NOT_SA1_GOALIE : OWN_SA1_GOALIE
    unknown.splice(unknown.indexOf('sa1GoalieFix'), 1)
  }
  // A build with McMarkis's own timing fixes has no need of them.
  if (ownSa1Timing(rom)) {
    for (const hack of ['puckFrictionFix', 'sixtyFpsFixes'] as const) {
      notOffered[hack] = OWN_SA1_TIMING
      if (unknown.includes(hack)) unknown.splice(unknown.indexOf(hack), 1)
    }
  }
  // A build the shot map is not made for: not offered, and not other code in the way.
  if (unknown.includes('shotMap') && !shotMapSites(rom)) {
    notOffered.shotMap = NOT_SHOTMAP_BUILD
    unknown.splice(unknown.indexOf('shotMap'), 1)
  }
  // A build the intermission report is not made for: not offered, and not other code in the way.
  if (unknown.includes('intermissionReport') && !irBuild(rom)) {
    notOffered.intermissionReport = NOT_IR_BUILD
    unknown.splice(unknown.indexOf('intermissionReport'), 1)
  }
  if (ownIceTime(rom)) {
    // Its own count is not other code in the way: the hack is off, and not offered.
    for (const hack of ['timeOnIce', 'timeOnIceShown'] as const) {
      if (choices[hack]) continue
      notOffered[hack] = OWN_ICE_TIME
      if (unknown.includes(hack)) unknown.splice(unknown.indexOf(hack), 1)
    }
  }
  return { choices, unknown, vaultVersions, amounts, ...(Object.keys(notOffered).length ? { notOffered } : {}) }
}

// The hacks that hook NOSE4Web's fights (on the 1 MB game): out while the fights change, then back in.
export const FIGHT_HOOKERS: SnesHack[] = ['fightsFour', 'fightMomentum', 'fightOnce', 'lateCheckFights', 'instigator', 'fightInjuries']

// The Player Stats pages the blocked shots page is chained on.
const BLK_CHAINED: SnesHack[] = ['giveawayPages', 'timeOnIceShown']

const placedSite = (site: Site): Placed => ({ at: loRomOffset(site.at >> 16, site.at & 0xffff), original: hexBytes(site.original), hacked: hexBytes(site.hacked) })

export class SnesHackError extends Error {}
class SnesNoRoomError extends SnesHackError {}

// The ROM with the hacks wanted put in or taken out. Hacks the ROM holds
// something else for are left as they are; asking to change one is an error.
// `updateVault`: hacks the ROM has in NHL94SNESVault's version, where
// NOSE4Web's differs, are replaced by NOSE4Web's if they are to stay on.
export function applySnesHacks(project: RomProject, wanted: Partial<SnesHackChoices>, updateVault = false, amounts: Partial<Record<SnesAmount, number>> = {}): RomProject {
  const state = detectSnesHacks(project.bytes)
  const { romBot: botWanted, ...others } = wanted
  const { romBot: botLevel, ...otherAmounts } = amounts
  const had = state.choices.romBot ? state.amounts!.romBot : 0
  const level = botLevel ?? (botWanted === undefined ? had : botWanted ? had || SNES_ROM_BOT_EXPERT : 0)
  if (level === 0 && had === 0) return applyOtherSnesHacks(project, others, updateVault, otherAmounts)
  if (state.notOffered?.romBot) throw new SnesHackError(state.notOffered.romBot)
  const [least, most] = SNES_AMOUNT_RANGES.romBot
  if (level < least || level > most || !Number.isInteger(level)) throw new SnesHackError(`${SNES_HACK_TITLES.romBot} must be a whole number from ${least} to ${most}.`)
  if (state.unknown.includes('romBot')) throw new SnesHackError(`${SNES_HACK_TITLES.romBot} cannot be changed: this ROM has other code in its place.`)
  // The ROM bot out while the others change, as some are found by code its calls stand in, and back in last.
  const bot = snesRomBotIn(project.bytes)
  const bare = typeof bot === 'string' ? project : { ...project, bytes: withoutSnesRomBot(project.bytes, bot) as typeof project.bytes }
  const done = applyOtherSnesHacks(bare, others, updateVault, otherAmounts)
  if (level === 0) return done
  // Where it was, if the others have left that room; else in the smallest room each piece fits, so the big ones stay.
  // An earlier version always moves: its pieces' sizes were others.
  const before = typeof bot !== 'string' && bot.version === 0 && bot.pieces.every((at, n) => done.bytes.subarray(at, at + snesRomBotSize(n)).every((byte) => byte === 0xff)) ? bot.pieces : undefined
  const kept = keptBanks(done.bytes)
  const bytes = withSnesRomBot(done.bytes, level, (rom, size) => smallestRoom(rom.subarray(0, SNES_GROWN_SIZE), size, kept), before)
  if (bytes === 'places') throw new SnesHackError(`${SNES_HACK_TITLES.romBot} cannot be changed: this ROM has other code in its place.`)
  if (bytes === 'room') throw new SnesHackError('The ROM bot needs 70 KB of free room, in four pieces of up to 18 KB. This ROM does not have it.')
  return { ...done, bytes: bytes as typeof done.bytes }
}

// All of them but the ROM bot, which is not in `project`'s ROM. After many hacks taken out and put in one at a time, the
// free room can be in pieces too small for one more (roomInBank leaves 8 bytes before each piece of code, so a hack's
// own old room is too small for it). Then the hacks the ROM has come out together, and all go in again from the start.
// Where that cannot be done either, the refusal stands.
let repacking = false
function applyOtherSnesHacks(project: RomProject, wanted: Partial<SnesHackChoices>, updateVault: boolean, amounts: Partial<Record<SnesAmount, number>>): RomProject {
  try {
    return placeSnesHacks(project, wanted, updateVault, amounts)
  } catch (refusal) {
    if (!(refusal instanceof SnesNoRoomError) || repacking) throw refusal
    const { choices, unknown, vaultVersions = [], amounts: had } = detectSnesHacks(project.bytes)
    // A hack in another version than NOSE4Web's stays as it is.
    const movable = SNES_HACKS.filter((hack) => hack !== 'romBot' && choices[hack] && !unknown.includes(hack) && !vaultVersions.includes(hack))
    if (movable.length === 0) throw refusal
    const every = (on: boolean) => Object.fromEntries(movable.map((hack) => [hack, on])) as Partial<SnesHackChoices>
    const kept = Object.fromEntries(movable.filter(isAmount).filter((hack) => wanted[hack] !== false).map((hack) => [hack, had![hack]]))
    repacking = true
    try {
      const out = placeSnesHacks(project, every(false), false, {})
      return placeSnesHacks(out, { ...every(true), ...wanted }, updateVault, { ...kept, ...amounts })
    } catch {
      throw refusal
    } finally {
      repacking = false
    }
  }
}

function placeSnesHacks(project: RomProject, wanted: Partial<SnesHackChoices>, updateVault: boolean, amounts: Partial<Record<SnesAmount, number>>): RomProject {
  const { choices, unknown, vaultVersions = [], amounts: had, notOffered = {} } = detectSnesHacks(project.bytes)
  for (const [hack, why] of Object.entries(notOffered) as [SnesHack, string][]) if (wanted[hack]) throw new SnesHackError(why)
  // An amount is the hack on, or off at SNES_AMOUNT_OFF (0, or 60 for penalty time).
  wanted = { ...wanted }
  for (const hack of SNES_AMOUNTS) {
    const amount = amounts[hack]
    if (amount === undefined) continue
    const [least, most] = SNES_AMOUNT_RANGES[hack]
    if (amount !== SNES_AMOUNT_OFF[hack] && (amount < least || amount > most || !Number.isInteger(amount))) {
      throw new SnesHackError(`${SNES_HACK_TITLES[hack]} must be a whole number from ${least} to ${most}.`)
    }
    wanted[hack] = amount !== SNES_AMOUNT_OFF[hack]
  }
  // 3 on 3 overtime takes the return fix with it (releasePlaces), but for its earlier version where that is left as it is.
  const ot3Left =
    choices.threeOnThree && vaultVersions.includes('threeOnThree') && !updateVault && (amounts.threeOnThree === undefined || amounts.threeOnThree === had?.threeOnThree)
  if ((wanted.threeOnThree ?? choices.threeOnThree) && !ot3Left && !unknown.includes('releaseFix')) wanted.releaseFix = true
  // The fights going in or out with the injury risk on: they share FallDown's count ($9E:9BD2), the injury risk
  // chained after the fights' jml where both are in. So the injury risk comes out, the rest is done, and it goes
  // back in, chained or not as the fights now are.
  // NOSE4Web's earlier fights (snesfight.ts, OLDER) are replaced whenever the fights are applied.
  const fightUpgrade = wanted.fighting === true && choices.fighting && vaultVersions.includes('fighting')
  const fightToggles = wanted.fighting !== undefined && (wanted.fighting !== choices.fighting || fightUpgrade) && !unknown.includes('fighting')
  const injuryAfter = wanted.injuryBonus ?? choices.injuryBonus
  if (fightToggles && (injuryAfter || choices.injuryBonus) && !unknown.includes('injuryBonus')) {
    // Its amount: the one asked for, else the ROM's if it is on, else the recommended.
    const bonus = amounts.injuryBonus ?? (choices.injuryBonus ? had?.injuryBonus : undefined) ?? RECOMMENDED_SNES_INJURY_BONUS
    const out = choices.injuryBonus ? applySnesHacks(project, { injuryBonus: false }) : project
    const rest = applySnesHacks(out, { ...wanted, injuryBonus: false }, updateVault, { ...amounts, injuryBonus: SNES_AMOUNT_OFF.injuryBonus })
    return injuryAfter ? applySnesHacks(rest, { injuryBonus: true }, false, { injuryBonus: bonus }) : rest
  }
  const problem = clash({ ...choices, ...Object.fromEntries(Object.entries(wanted).filter(([, value]) => value !== undefined)) })
  if (problem) throw new SnesHackError(problem)
  // The blocked shots page is chained on the other Player Stats pages: out while they change, then back in.
  if (choices.blockedShotPages && !unknown.includes('blockedShotPages') && BLK_CHAINED.some((hack) => wanted[hack] !== undefined && wanted[hack] !== choices[hack])) {
    const out = applySnesHacks(project, { blockedShotPages: false })
    const rest = applySnesHacks(out, { ...wanted, blockedShotPages: false }, updateVault, amounts)
    return wanted.blockedShotPages === false ? rest : applySnesHacks(rest, { blockedShotPages: true })
  }
  // The SA-1 puck friction fix's code follows the puck friction the ROM has: out while that changes, then back in.
  const frictionChanges =
    wanted.puckFriction !== undefined &&
    (wanted.puckFriction !== choices.puckFriction || (wanted.puckFriction && amounts.puckFriction !== undefined && amounts.puckFriction !== had?.puckFriction))
  // The 60 fps timing fixes need the friction fix, so they come out and go back with it.
  if (choices.puckFrictionFix && wanted.puckFrictionFix !== false && frictionChanges && !unknown.includes('puckFrictionFix')) {
    const sixty = wanted.sixtyFpsFixes ?? choices.sixtyFpsFixes
    const out = applySnesHacks(project, { puckFrictionFix: false, ...(choices.sixtyFpsFixes ? { sixtyFpsFixes: false } : {}) })
    const rest = applySnesHacks(out, { ...wanted, puckFrictionFix: undefined, sixtyFpsFixes: undefined }, updateVault, amounts)
    return applySnesHacks(rest, { puckFrictionFix: true, ...(sixty ? { sixtyFpsFixes: true } : {}) })
  }
  // Fight momentum and one fight a game hook NOSE4Web's fights: they need them on, and come out while they change,
  // then go back in.
  const inPlace = snesCodeInPlace(project.bytes)
  for (const hack of FIGHT_HOOKERS) {
    if ((wanted[hack] ?? choices[hack]) && inPlace && !(wanted.fighting ?? choices.fighting)) throw new SnesHackError(`${SNES_HACK_TITLES[hack]} needs fighting on.`)
  }
  // The fights come out first, so that hacks whose places they hook (the injury risk) can go in, and go in last.
  const fightWanted = wanted.fighting
  const bonus = amounts.fighting !== undefined && amounts.fighting !== SNES_AMOUNT_OFF.fighting ? amounts.fighting : undefined
  const fightChanges = fightWanted !== undefined && (fightWanted !== choices.fighting || fightUpgrade || (fightWanted && bonus !== undefined && bonus !== had?.fighting))
  if (fightChanges && unknown.includes('fighting')) throw new SnesHackError(`${SNES_HACK_TITLES.fighting} cannot be changed: ${snesFightBlocked(project.bytes) ?? 'this ROM has other code in its place.'}`)
  // The penalty freeze fix has a place in the fights only where they are in, so it comes out and goes back too.
  const hookers = [...FIGHT_HOOKERS, 'penaltyFreezeFix' as const].filter((hack) => (choices[hack] || wanted[hack]) && !unknown.includes(hack))
  if (fightChanges && inPlace && hookers.length > 0) {
    const allOff = (hacks: SnesHack[]) => Object.fromEntries(hacks.map((hack) => [hack, false])) as Partial<SnesHackChoices>
    const on = hookers.filter((hack) => choices[hack])
    const out = on.length > 0 ? applySnesHacks(project, allOff(on)) : project
    // Those with an amount keep it: the one asked for, else the ROM's.
    const others = Object.fromEntries(Object.entries(amounts).filter(([hack]) => !hookers.includes(hack as SnesHack)))
    const rest = applySnesHacks(out, { ...wanted, ...allOff(hookers) }, updateVault, others)
    const back = hookers.filter((hack) => wanted[hack] ?? choices[hack])
    const theirs = Object.fromEntries(back.filter(isAmount).map((hack) => [hack, amounts[hack] ?? (choices[hack] ? had?.[hack] : undefined)]))
    return back.length > 0 ? applySnesHacks(rest, Object.fromEntries(back.map((hack) => [hack, true])), false, theirs) : rest
  }
  let rom = project.bytes.slice()
  // The box-score QR code out while the others change (it carries their counts), and back in last.
  const qrWanted = wanted.boxScoreQr ?? choices.boxScoreQr
  const qrRedo = !unknown.includes('boxScoreQr') && (choices.boxScoreQr || wanted.boxScoreQr === true)
  if (wanted.boxScoreQr !== undefined && wanted.boxScoreQr !== choices.boxScoreQr && unknown.includes('boxScoreQr')) {
    throw new SnesHackError(`${SNES_HACK_TITLES.boxScoreQr} cannot be changed: this ROM has other code in its place.`)
  }
  if (qrRedo && choices.boxScoreQr) {
    // Its menu item and the code after the game first: they call it.
    snesQrMenuRemove(rom)
    const site = findSnesQrSite(rom)
    if (site) snesQrRemove(rom, site)
  }
  // The shot map's menu copies are under the QR code's: out with the QR code out, in before it goes back. An earlier
  // version of its code staying in is taken out and put in again (the current one).
  const mapOn = wanted.shotMap ?? choices.shotMap
  const mapOld = choices.shotMap && mapOn && snesShotMapOutdated(rom)
  const mapChanges = (wanted.shotMap !== undefined && wanted.shotMap !== choices.shotMap) || mapOld
  if (mapChanges && unknown.includes('shotMap')) throw new SnesHackError(`${SNES_HACK_TITLES.shotMap} cannot be changed: this ROM has other code in its place.`)
  if (mapChanges && (!mapOn || mapOld)) shotMapRemove(rom)
  if (fightChanges && !fightWanted) {
    // The injured out of the shootout reads fightinj where the fights have it: out with it first, then in again
    // without it if it stays.
    const full = choices.shootoutInjuries ? shootoutInjuryPlaces(rom) : null
    const wasFull = !!full && full.every((place) => holds(rom, place, 'hacked'))
    if (wasFull) for (const place of full!) if (place.original) rom.set(place.original, place.at)
    rom = (withoutSnesFight(rom) as typeof rom).slice()
    if (wasFull && wanted.shootoutInjuries !== false) for (const place of shootoutInjuryPlaces(rom) ?? []) rom.set(place.hacked, place.at)
  }
  const source = splitSnesFile(project.source)?.rom ?? null
  // Those coming out first, so that one going in finds the places another one leaves (the shootout and overtime
  // until a goal share theirs); otherwise in the usual order.
  const order = [...SNES_HACKS.filter((hack) => wanted[hack] === false), ...SNES_HACKS.filter((hack) => wanted[hack] !== false)]
  for (const hack of order) {
    if (hack === 'fighting' || hack === 'boxScoreQr' || hack === 'boxScoreQrAfter' || hack === 'shotMap' || hack === 'goalieLetThroughRatings') continue
    const want = wanted[hack]
    const update = updateVault && want === true && vaultVersions.includes(hack)
    const amount = isAmount(hack) ? amounts[hack] : undefined
    // A new amount for a hack already in: take it out, then put it in with the amount.
    // A new amount, or NOSE4Web's version of an earlier one, for a hack already in: take it out, then put it in.
    const reAmount = want === true && choices[hack] && ((isAmount(hack) && amount !== undefined && amount !== had?.[hack]) || update)
    if (want === undefined || (want === choices[hack] && !update && !reAmount)) continue
    if (unknown.includes(hack)) {
      throw new SnesHackError(`${SNES_HACK_TITLES[hack]} cannot be changed: this ROM has other code in its place.`)
    }
    // Each hack is placed in the ROM as the ones before it have left it, so that their new code does not overlap.
    if (reAmount) {
      for (const place of placesOf(rom, hack, source) ?? []) if (place.original) rom.set(place.original, place.at)
    }
    const places = placesOf(rom, hack, source, undefined, amount ?? (isAmount(hack) && reAmount ? had?.[hack] : undefined))
    if (!places) throw new SnesNoRoomError(`${SNES_HACK_TITLES[hack]} cannot be changed: this ROM has no room for it.`)
    for (const place of places) {
      const bytes = want ? place.hacked : place.original
      if (!bytes) throw new SnesHackError(`${SNES_HACK_TITLES[hack]} cannot be taken out: this ROM had it when it was opened, so the code it replaced is not known.`)
      rom.set(bytes, place.at)
    }
  }
  // The let-through's ratings switch is a word in its code, which goes in afresh with its mode 0 whenever its chance
  // changes: set after it, as wanted or as the ROM had it. Without the let-through there is nothing to set.
  if (!unknown.includes('goalieLetThroughRatings')) {
    const ratings = wanted.goalieLetThroughRatings ?? choices.goalieLetThroughRatings
    for (const place of letThroughModePlaces(rom)) rom.set(ratings ? place.hacked : place.original!, place.at)
  }
  // The fights in last, as they grow the ROM, or their bonus changed.
  let out = rom
  if (fightChanges && fightWanted) {
    try {
      out = withSnesFight(rom, bonus ?? (choices.fighting ? had?.fighting : undefined)) as typeof rom
    } catch (e) {
      throw new SnesHackError(e instanceof Error ? e.message : String(e))
    }
  }
  // The injured out of the shootout, put in before the fights, again with their fightinj step.
  if (out !== rom) refreshShootoutInjuries(out)
  syncFightPairing(out)
  if (mapChanges && mapOn) out = shotMapApply(out) as typeof out
  if (qrRedo && qrWanted) {
    out = withBoxQr(out) as typeof out
    // Then its menu item, and the code after the game when wanted (it goes with the QR code).
    const site = findSnesQrSite(out)
    const qr = site && snesQrTarget(out, site)
    const after = !unknown.includes('boxScoreQrAfter') && (wanted.boxScoreQrAfter ?? choices.boxScoreQrAfter)
    if (typeof qr === 'number') out = snesQrMenuApply(out, qr, after) as typeof out
  }
  // The 30-second periods add a choice to the menu's Period line, and the one-minute penalties change their lengths.
  return { ...project, bytes: out, settings: refreshSnesSettings(project.bytes, out, project.settings) }
}

// This ROM's choices set to another SNES ROM's hacks. A hack either ROM has
// other code in place of keeps this ROM's choice, and is named where the other
// ROM's differs.
export function snesHacksCopiedFrom(current: SnesHackState, other: SnesHackState): { choices: SnesHackChoices; notCopied: string[] } {
  const choices = { ...current.choices }
  const notCopied: string[] = []
  for (const hack of SNES_HACKS) {
    if (other.choices[hack] === current.choices[hack]) continue
    const notOffered = current.notOffered?.[hack]
    if (notOffered && other.choices[hack]) {
      notCopied.push(`${SNES_HACK_TITLES[hack]}: ${notOffered}`)
      continue
    }
    if (other.unknown.includes(hack) || current.unknown.includes(hack)) {
      notCopied.push(`${SNES_HACK_TITLES[hack]}: one of the two ROMs has other code in its place.`)
    } else {
      choices[hack] = other.choices[hack]
    }
  }
  return { choices, notCopied }
}

// The fixes a league can take without choosing anything, each tested in the
// game. Left as they are: the faceoff spot fix, a choice between eras; the
// hot and cold bug fix, since without the bug every player plays lower than
// leagues are used to (it suits rosters whose ratings are set higher); and
// the Y button fix, a habit players expect.
// Defence control on from the start is not a fix, but the commissioner's choice for every league (2026-11-11).
export const RECOMMENDED_SNES_FIXES: SnesHack[] = ['ppPkFix', 'comebackFix', 'penaltyShotFixes', 'extraAttackerFix', 'secondAssist', 'regainAssist', 'stickShots', 'defenceControl', 'lockedChangeFix', 'lockedDefenceFix', 'releaseFix',
  'awarenessFix', 'oneTimerFix', 'shotFix', 'bodychecks', 'bodychecksShown', 'goaliePoke', 'skipEaIntro', 'skipPucksIntro', 'creaseIcing', 'sa1GoalieFix', 'penaltyFreezeFix', 'starsFullTeamFix', 'bCheckPenaltiesOff',
  // Not a fix, but the commissioner's choice for every league (2026-12-08): timeouts as on the Genesis.
  'timeoutBothTeams',
  // The commissioner's choice (2026-12-16): the SA-1 timing fixes, with their puck part (offered only on the SA-1
  // builds without McMarkis's own).
  'sixtyFpsFixes', 'puckFrictionFix',
  // The commissioner's additions of 2026-12-16 (the bot ROM suite's SA-1 fixed ROM); hybrid icing, also in that ROM,
  // left out on purpose. The three stars' way follows the menu's line changes (recommendedSnesAmounts).
  'postsFix', 'giveaways', 'giveawayPages', 'blockedShots', 'blockedShotsShown', 'blockedShotPages', 'threeStars',
  // The commissioner's addition of 2026-12-30.
  'shootoutLinesFix']

// The amounts for recommended choices that hold one: the improved three stars for the way the ROM's menu starts
// (line changes on or off; off where the menu does not say), unless one is chosen already.
export function recommendedSnesAmounts(choices: SnesHackChoices, amounts: Record<SnesAmount, number>, lineChanges?: boolean): Record<SnesAmount, number> {
  return choices.threeStars && amounts.threeStars === 0 ? { ...amounts, threeStars: lineChanges ? 2 : 1 } : amounts
}

// `choices` with the recommended fixes on, except where this ROM has other code.
// `notOffered`: hacks this build does not take (its own bodycheck counts, say), left as they are too.
export function withRecommendedSnesFixes(choices: SnesHackChoices, unknown: SnesHack[], notOffered: SnesHack[] = []): SnesHackChoices {
  const next = { ...choices }
  for (const hack of RECOMMENDED_SNES_FIXES) if (!unknown.includes(hack) && !notOffered.includes(hack)) next[hack] = true
  // One that needs another this ROM cannot take (the checks shown without their counts) stays as it was.
  for (const [needer, needed] of Object.entries(NEEDS) as [SnesHack, SnesHack][]) if (next[needer] && !next[needed]) next[needer] = choices[needer]
  // Two that cannot both be on: the one the ROM already has stays (giveaways shown in Game Stats keeps its row, the
  // blocked shots' row is left off); Apply refused both (review of 2026-12-17).
  for (const [one, other] of EXCLUDES) if (next[one] && next[other]) next[choices[other] && !choices[one] ? one : other] = false
  return next
}

// The order the Hacks page has them in (core/hackgroups.ts). A list of its own here once missed giveaways, the three
// stars, fighting and others, which the Discord post then left out (found 2026-12-16).
const SNES_PAGE_ORDER: SnesHack[] = SNES_HACK_GROUPS.flatMap((group) => group.hacks)

// Whether Edit Lines may put any skater at any position in this ROM.
export function snesAnyPosition(project: Pick<RomProject, 'game' | 'bytes'>): boolean {
  return project.game.platform === 'snes' && detectSnesHacks(project.bytes).choices.forwardsAndDefence
}

// Hacks found only where the code is as the original game has it, so not
// missed in a ROM whose code has moved.
export function snesHackInPlaceOnly(hack: SnesHack): boolean {
  return hack !== 'romBot' && (hack === 'fighting' || !RELOCATED[hack])
}

// What this ROM has, as a Discord post for a league's owners. Hacks found
// only where the code is in place are not missed where it has moved.
// `extra`: more lines for the post, such as its pictures (hacksheet.ts).
export function snesHacksForDiscord(rom: Uint8Array, name: string, extra: string[] = []): string {
  const { choices, unknown } = detectSnesHacks(rom)
  const inPlace = snesCodeInPlace(rom)
  const { amounts } = detectSnesHacks(rom)
  const lines = SNES_PAGE_ORDER.filter((hack) => choices[hack] && !unknown.includes(hack) && snesHackShown(hack, choices)).map(
    (hack) => `- **${SNES_HACK_TITLES[hack]}**${isAmount(hack) && amounts ? `: ${snesAmountText(hack, amounts[hack])}` : ''}`,
  )
  const unread = SNES_PAGE_ORDER.filter((hack) => unknown.includes(hack) && (inPlace || !snesHackInPlaceOnly(hack))).map((hack) => SNES_HACK_TITLES[hack])
  return discordPost(name, [...lines, ...extra], unread)
}

// How the hacks in one SNES ROM differ from those in another.
export function snesHackDifferences(before: Uint8Array, after: Uint8Array): string[] {
  return snesHackStateChanges(detectSnesHacks(before), detectSnesHacks(after))
}

// The same from two states, such as a season's start (season.ts) and now.
export function snesHackStateChanges(was: Pick<SnesHackState, 'choices' | 'unknown' | 'amounts'>, now: Pick<SnesHackState, 'choices' | 'unknown' | 'amounts'>): string[] {
  const onOff = (value: boolean) => (value ? 'on' : 'off')
  const differs = (hack: SnesHack) => was.choices[hack] !== now.choices[hack] || (isAmount(hack) && was.amounts?.[hack] !== now.amounts?.[hack])
  // A part that changes with its whole is not listed apart.
  const withWhole = (hack: SnesHack) => {
    const whole = SNES_PART_OF[hack]
    return whole !== undefined && was.choices[whole] !== now.choices[whole] && now.choices[hack] === now.choices[whole]
  }
  return SNES_HACKS.filter((hack) => differs(hack) && !was.unknown.includes(hack) && !now.unknown.includes(hack) && !withWhole(hack)).map((hack) =>
    isAmount(hack)
      ? `${SNES_HACK_TITLES[hack]}: ${snesAmountText(hack, was.amounts?.[hack] ?? SNES_AMOUNT_OFF[hack])} to ${snesAmountText(hack, now.amounts?.[hack] ?? SNES_AMOUNT_OFF[hack])}.`
      : `${SNES_HACK_TITLES[hack]}: ${onOff(was.choices[hack])} to ${onOff(now.choices[hack])}.`,
  )
}

// For tests: a hack's places found by the code around them, as for a ROM
// whose code has moved, whatever the ROM.
export function relocatedSnesHack(rom: Uint8Array, hack: SnesHack): { at: number; original: Uint8Array | null; hacked: Uint8Array }[] | null {
  return RELOCATED[hack]?.(rom, null) ?? null
}

// Penalty shots retaken (bug 27 in the known bugs list). Every other way a
// penalty shot or shootout attempt ends calls EndPenaltyShotPlay (a goal, the
// loose puck meeting the boards in wallcoll, the time limit, the puck caught
// or carried back), but two whistles leave the shot pending, so the next
// faceoff sets up another from where the shooter stands: checkgoalp's, when a
// bursting player knocks the net off (the goalie-hold code), and pucknorm's
// for a loose puck that has not moved for 2 seconds (out of play), found by
// the Match Viewer project. The fix calls EndPenaltyShotPlay first at both,
// which does nothing outside a penalty shot and keeps X, the player
// AddPenalty2 is called on, then sets d0 again, as it uses it:
//   checkgoalp:  lda #PenGhold; sta d0; jmp AddPenalty2   becomes  jmp net / nop x5
//   pucknorm:    jsl AddPenalty2                          becomes  jsl still
//   net:    jsl EndPenaltyShotPlay; lda #PenGhold; sta d0; jmp AddPenalty2
//   still:  jsl EndPenaltyShotPlay; lda #PenOOP; sta d0; jml AddPenalty2
// The two are put together in unused room in the bank of checkgoalp.
const NET_BEFORE = '0c....ad....d0..68'
const NET_WHISTLE = 'a9080085a54c'
const STILL_BEFORE = 'a9060085a5ce....10..'
// McMarkis's builds since 1 December 2026 count the stopped puck's whistle down by timestep: lda / sec / sbc / sta, not dec.
const STILL_BEFORE_OWN = 'a9060085a5ad....38ed....8d....10..'
const END_PENALTY_SHOT = 'ad....f0..ad....f0..da9c....a9ffff8d....a90a0085a522'
const NET_CODE_SIZE = 12
const STILL_CODE_SIZE = 13

// The 2 MB builds' ClearPlayerChecks (ClearTeamStats calls it): phx; lda #0; ldx #$32; sta.l pchf,x; sta.l pcha,x;
// dex x2; bpl; sta.l tmposts; sta.l tmposts+2. Those builds count each player's checks for and against themselves.
const CLEAR_PLAYER_CHECKS = 'daa90000a2..009f......9f......caca10..8f......8f......'
const OWN_CHECKS = "This build counts each player's checks for and against itself (the SA-1 builds show them in Player Stats as CF and CA), so NOSE4Web's bodycheck counts are not offered."

// A direct-page variable named in new code. The original game and the LoROM 32-team build run it with the direct
// page at $0000, where the Vault's full-address forms ($00A5) find the variable; the SA-1 builds run Edit Lines and
// the goalie check with D = $3000 (Match Viewer's probes), so there the 2-byte direct-page form, padded with a nop
// to the same length, is the one that follows D.
function direct(s: number, absolute: string, variable: number): Uint8Array {
  if (s === 0) return bytesOf(absolute, word(variable))
  const dp: Record<string, string> = { '8D': '85', '6D': '65', 'AC': 'A4' }
  return hexBytes(`${dp[absolute]} ${variable.toString(16).padStart(2, '0')} EA`)
}

// Where the Vault's bodycheck counts are, in the original game: the checks given, then those taken, 26 a team.
const BODYCHECKS_GIVEN = 0x168e
const BODYCHECKS_TAKEN = 0x16c2
// The Vault's counting code, with a build's variables (moved by `s`).
function bodycheckCode(s: number): Uint8Array {
  const pnum = word(0x12a3 + s)
  const count = (team: string, list: number) => bytesOf('BD', pnum, 'A689 E0', team, 'D004 18 691A00 AA E220 FE', word(list + s), 'C220')
  return bytesOf('48 DA A695', count('0200', BODYCHECKS_GIVEN), 'A691', count('0000', BODYCHECKS_TAKEN), 'FA 68 B9', word(0x17b6 + s), '60')
}

const hexOf = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const long = (at: number) => bytesOf(word(loRomAddress(at)), loRomBank(at, 0x80))

function penaltyShotFixes(rom: Uint8Array): Placed[] | null {
  const ending = only(rom, END_PENALTY_SHOT)
  if (ending < 0) return null
  const endCall = bytesOf('22', long(ending))
  // Only where the game itself calls it at that address.
  if (findCodeAll(rom, hexOf(endCall)).length === 0) return null
  const netOriginal = only(rom, NET_BEFORE + NET_WHISTLE + '....')
  const netHooked = netOriginal < 0 ? only(rom, NET_BEFORE + '4c....eaeaeaeaea') : -1
  const netFound = netOriginal >= 0 ? netOriginal : netHooked
  const stillPlain = only(rom, STILL_BEFORE + '22......80..')
  const stillBefore = stillPlain >= 0 ? STILL_BEFORE : STILL_BEFORE_OWN
  const stillFound = stillPlain >= 0 ? stillPlain : only(rom, STILL_BEFORE_OWN + '22......80..')
  if (netFound < 0 || stillFound < 0) return null
  const net = netFound + NET_BEFORE.length / 2
  const still = stillFound + stillBefore.length / 2
  const isIn = netOriginal < 0
  const bank = loRomBank(net, 0x80)
  const room = isIn ? loRomOffset(bank, readU16(rom, net + 1)) : roomInBank(rom, net, NET_CODE_SIZE + STILL_CODE_SIZE)
  if (room < 0) return null
  // AddPenalty2, from the game's jmp or from the new code's.
  const addPenalty = isIn ? readU16(rom, room + 10) : readU16(rom, net + 6)
  const addPenaltyLong = bytesOf(word(addPenalty), bank)
  const netCode = bytesOf(endCall, NET_WHISTLE, word(addPenalty))
  const stillCode = bytesOf(endCall, 'a9060085a5', '5c', addPenaltyLong)
  return [
    { at: net, original: bytesOf(NET_WHISTLE, word(addPenalty)), hacked: bytesOf('4C', word(loRomAddress(room)), 'EAEAEAEAEA') },
    { at: still, original: bytesOf('22', addPenaltyLong), hacked: bytesOf('22', long(room + NET_CODE_SIZE)) },
    { at: room, original: unused(NET_CODE_SIZE + STILL_CODE_SIZE), hacked: bytesOf(netCode, stillCode) },
  ]
}

// The Y button (hook or hold) works for a player locked in an animation, a
// knocked-down one among them, where the game's other buttons do nothing
// while they are locked (doinput tests pfalock for them, not before Y). Holdplayer
// lets a locked player through unless their animation is the speed burst; the
// fix makes it leave for any locked animation, as the other buttons do, by
// turning the branch that skips its rtl into two nops. NHL94SNESVault's
// YButtonBugFix stops it only where pfalock holds 1 (an ordinary knockdown);
// pfalock holds the animation for a fall into the boards or the bench, or a
// player being held, so this covers those too.

// For tests: the faceoff spot fix's new code, for these addresses.
export function snesFaceoffCode(penBuf: number, pfgoal: number, fox: number, foy: number): Uint8Array {
  return hexBytes(faceoffCode(penBuf, pfgoal, fox, foy))
}
