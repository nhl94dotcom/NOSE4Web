import { FIGHT_BLOCKS, FIGHT_CHANGES } from './fightdata'
import { romBotOwnRom, withoutRomBotLine } from './rombot'
import { FIGHT_TAPE } from './tapedata'

// chaos's fighting patch for NHL 94 on the Genesis (github.com/Chaos81/nhl94-patches,
// 94_fight, version 1.01, MIT licence; see fightdata.ts). It brings NHLPA 93's
// fights into the game: its fighting code and fight animations, a main menu
// line Fighting: Off, On or On - Arcade Mode (McMarkis's menu code), the
// players' fighting ratings shown from 0 to 100 on the roster screens, and
// fixes of its own (replays, the shootout line-up). Its code goes past 2 MB, so
// the ROM becomes 3 MB, and the game's save memory, which the console puts at
// 2 MB, is switched in only while the game reads or writes it (94_expand, the
// cartridge's $A130F1). Genesis Plus GX, which the leagues use, honours that.
//
// NOSE4Web puts in the patch as chaos's own build has it for the original game:
// their bytes at the 31 places they change in its first megabyte, their switching
// code at $1F9A00 and their fighting code from $200100. It leaves out what their
// build also changes for their own ROM: its title screen, credits, name and
// serial number, and the players' fighting ratings, which a league sets on the
// team pages (the H/F column). It goes into a ROM with the original game's
// code at all those places, as every league ROM the editor has seen has.
//
// Two things a league's ROM has of its own are carried over. McMarkis's menu
// code has its own copy of the main menu (its captions, choices and how many
// choices each line has, Fighting's among them), which in chaos's build is
// the original game's: on a league's ROM it would offer 28 teams and three
// period lengths whatever the league has set. So the editor makes the menu
// afresh from the ROM's own, with the Fighting line added, puts it after the
// patch, and points the five places that read it there: the captions
// (movea.l at $F807A), the choices (the movea.l in ReadNewMenuRam2), the
// period lengths' (cmpa.l at $F7BB8) and the two tables of how many choices
// (movea.l at $F79AA and $F79B8). And the patch moves the sprites' colours to
// follow the fight frames, writing the original game's; it is given the
// ROM's own.

export type FightChoice = 'none' | 'off' | 'on' | 'arcade'

export const FIGHT_TEXTS: Record<FightChoice, string> = {
  none: 'Not in the ROM',
  off: 'In the ROM, menu starts at Off',
  on: 'In the ROM, menu starts at On',
  arcade: 'In the ROM, menu starts at On - Arcade Mode',
}

// loadDefFight's move.w #DefFight,d0: the menu's starting choice, 0 Off, 1 On, 2 Arcade.
const DEFAULT_AT = 0x200ae4
// In chkhit's .FightFall, where a fight has its winner (a0) and loser (a3): move.w #$FFFF,$44(a0).
export const FIGHT_WINNER_AT = 0x2007e4
// In checkfight, just after its movem.l d0-d4/a0-a3,-(sp): movea.l #puckx,a0; and at .cwd, where a fight is on:
// addi.w #$3E8,(crowdlevel).w. One fight a game (hacks.ts, fightOnce) makes each a jsr.
export const FIGHT_ONCE_TEST_AT = 0x20025e
export const FIGHT_ONCE_MARK_AT = 0x20030c
// In ChkFightValue, once both fight bits are set: tst.w (OptPen).w / beq.w rtss, then the instigator roll (the frame
// counter's low two bits 0, about 1 in 4: PenInst to a teammate of a3). Instigator penalties (hacks.ts, instigator)
// makes the beq.w a bra.w for never, or the tst.w and beq.w a jsr / nop for only after the whistle.
export const FIGHT_INSTIGATOR_AT = 0x2004de
// Places in the fight code that late checks start fights (hacks.ts, lateCheckFights) calls or jumps to: ChkFightValue
// from its bset #0,$63(a2) (both fight bits, then the instigator roll; returns), checkfight's .exit (the movem pop and
// rts), and checkfight from its btst #0,$63(a3) after the two ChkFightValue calls (on through .cwd to .exit).
export const FIGHT_BITS_AT = 0x2004ca
export const FIGHT_EXIT_AT = 0x2003ba
export const FIGHT_START_AT = 0x2002e2
// In chkhit's .FightFall, the loser's injury: jsr randomd0 (d0 its range, from injtab) / cmp.b checking(a0),d0 / bgt.w .fall.
// Fight injuries (hacks.ts, fightInjuries) changes the jsr's target or the bgt.w.
export const FIGHT_INJURY_AT = 0x200814
// In the fighter's assignment, the first time through for the fighter whose facedir is 2: move.w #$5A,$46(a3),
// the 90 frames before banner ($200970) draws the two fighters' names. The fight banner fix (hacks.ts, fightBannerFix)
// makes it a jsr.
export const FIGHT_BANNER_AT = 0x20059a
// In chkhit's .FightFall, just after FIGHT_WINNER_AT: addi.w #$258,(crowdlevel).w, a0 the winner, a3 the loser. The
// fight limit (hacks.ts, fightLimit) makes it a jsr.
export const FIGHT_END_AT = 0x2007ea
// In ChkFightValue's loop for a teammate of the fighter (a4) to take the instigator minor (a3 the teammate): move.w
// #PenInst,d0 / jsr AddPenalty2. Instigator minutes to the fighter (hacks.ts, instigatorPims) makes it a jsr / nops.
export const FIGHT_INSTIGATOR_CALL_AT = 0x20052a
// The fight moves (hacks.ts, fightNoKnockback, fightCharge, fightGrabPunch; labels as Abdul's fight94.asm has them):
// - .cwd's add.w d0,Xvel(a3), the push back of a fighter hit, which no knock-back makes two nops;
// - fightinput's first test, tst.w temp3(a3) / bmi.w rts, and assfight's computer test, btst #pfjoycon,pflags(a3), its
//   computer punch's jsr SetSPA, and chkhit's .hithigh and .hitlow bset #pf2aip,pflags2(a3) / subq.w #1,temp3(a3),
//   which the charged punch makes jsrs;
// - fightinput's bset #pf2aip,pflags2(a3), before it starts a punch, assfight's cmpi.w #SPAfheldM,SPA(a3), after
//   chkhit, and chkhit's .grab exg a0,a3 / bset #pf2aip,pflags2(a3), which the punch out of a grab makes jsrs.
export const FIGHT_KNOCKBACK_AT = 0x2008a6
export const FIGHT_INPUT_AT = 0x200140
export const FIGHT_CPU_TEST_AT = 0x2005cc
export const FIGHT_CPU_PUNCH_AT = 0x200622
export const FIGHT_HIT_HIGH_AT = 0x200764
export const FIGHT_HIT_LOW_AT = 0x20078e
export const FIGHT_INPUT_PUNCH_AT = 0x2001a6
export const FIGHT_HELD_TEST_AT = 0x20062c
export const FIGHT_GRAB_AT = 0x20074a
// The menu's pointers, as above, and where the patch has Fighting's caption and choices.
const CAPTIONS_AT = 0xf807c
const CHOICES_AT = 0x209638
const PERIODS_AT = 0xf7bba
const LIMITS_AT = [0xf79ac, 0xf79ba]
const FIGHT_CAPTION = 0x2091ea
const FIGHT_CHOICES = 0x20956c
const CAPTION_BYTES = 16
const CHOICE_BYTES = 22
const FIGHT_CHOICE_COUNT = 3
// Where the editor puts the menu it makes: just after the patch.
const MENU_AT = 0x209640
// The original game's menu, as the patch reads it: nine lines.
const LINES = 9
const ORIGINAL_CHOICES_AT = 0xf7bb0
// The sprites' colours: SprTbl's first long is their distance from it.
const SPRITE_TABLE = 0x5de7a
const SPRITE_COLOURS = 0x80
// The patch's animation tables (its SPAList, frame table, pieces and HotList,
// $200B00 to $208FE4), which head bleeding added on top of the patch changes,
// and the sprite header's frame table offset ($5DE7E), which it points at its
// copy.
const TABLES: [number, number] = [0x200b00, 0x208fe4]
const FRAME_TABLE_OFFSET = 0x5de7e
// Where the menu's Fighting choice is kept while the game runs. chaos's patch
// keeps it at $FFDF00 (McMarkis's NewMenuRAM), in the room below the stack
// where smozROM's plus-minus statistic keeps its log from $FFDEF4, 14 bytes
// a goal, which every league ROM with plus-minus has: the first goal would
// write over it, and the log's clearing at each game's start clears it. The
// editor moves it to $FFF080, past NOSE4Web's own there (the injury counts at
// $FFF000, the any-position lines at $FFF040), in room Match Viewer found
// unused in every recorded game: the six instructions that name it
// (tst.w / cmpi.w #2 / move.w d0 with ($DF00).w), and the three addi.w
// #NewMenuRAM-OptPlayMode-18,d7 of McMarkis's menu code.
const FIGHT_RAM = 0xf080
const FIGHT_RAM_NAMED = [0x2001e0, 0x2002c6, 0x200442, 0x2004b8, 0x200806, 0x200af2]
const FIGHT_RAM_OFFSETS = [0x2095e2, 0x209602, 0x209626]
const OPT_PLAY_MODE = 0xd048
const moveFightRam = (rom: Uint8Array) => {
  for (const at of FIGHT_RAM_NAMED) put16(rom, at, FIGHT_RAM)
  for (const at of FIGHT_RAM_OFFSETS) put16(rom, at, FIGHT_RAM - OPT_PLAY_MODE - 18)
}
// What may differ in a ROM with the patch: the starting choice, the menu's
// pointers, the sprites' colours, what head bleeding changes, and where the
// choice is kept. (The fight frames may also have NOSE4Web's stick tape:
// fightState takes the patch's bytes or the tape's there, tapedBytes.)
const SKIPPED: [number, number][] = [
  [DEFAULT_AT, DEFAULT_AT + 2],
  // .FightFall's move.w #$FFFF,$44(a0), which fight momentum (hacks.ts) makes a jsr.
  [FIGHT_WINNER_AT, FIGHT_WINNER_AT + 6],
  // checkfight's two places that one fight a game (hacks.ts) makes jsrs.
  [FIGHT_ONCE_TEST_AT, FIGHT_ONCE_TEST_AT + 6],
  [FIGHT_ONCE_MARK_AT, FIGHT_ONCE_MARK_AT + 6],
  // ChkFightValue's penalties test and beq.w, which instigator penalties (hacks.ts) changes.
  [FIGHT_INSTIGATOR_AT - 4, FIGHT_INSTIGATOR_AT + 4],
  // The fight's injury roll and the branch after it, which fight injuries (hacks.ts) changes.
  [FIGHT_INJURY_AT, FIGHT_INJURY_AT + 14],
  // The banner's delay, which the fight banner fix (hacks.ts) makes a jsr.
  [FIGHT_BANNER_AT, FIGHT_BANNER_AT + 6],
  // The fight's end, which the fight limit (hacks.ts) makes a jsr.
  [FIGHT_END_AT, FIGHT_END_AT + 6],
  // The instigator's call, which instigator minutes to the fighter (hacks.ts) makes a jsr.
  [FIGHT_INSTIGATOR_CALL_AT, FIGHT_INSTIGATOR_CALL_AT + 10],
  // The fight moves' places (above).
  [FIGHT_KNOCKBACK_AT, FIGHT_KNOCKBACK_AT + 4],
  [FIGHT_INPUT_AT, FIGHT_INPUT_AT + 8],
  [FIGHT_CPU_TEST_AT, FIGHT_CPU_TEST_AT + 6],
  [FIGHT_CPU_PUNCH_AT, FIGHT_CPU_PUNCH_AT + 6],
  [FIGHT_HIT_HIGH_AT, FIGHT_HIT_HIGH_AT + 10],
  [FIGHT_HIT_LOW_AT, FIGHT_HIT_LOW_AT + 10],
  [FIGHT_INPUT_PUNCH_AT, FIGHT_INPUT_PUNCH_AT + 6],
  [FIGHT_HELD_TEST_AT, FIGHT_HELD_TEST_AT + 6],
  [FIGHT_GRAB_AT, FIGHT_GRAB_AT + 8],
  // The beq.w after the menu's cmpi.w #4,(OptPlayMode).w at $F757A, which practice mode (hacks.ts) makes bge.w.
  [0xf7580, 0xf7581],
  // The patch's own copy of HotList ($208916, GetHot pointed at it): the bottom goalie's stick fix
  // (hacks.ts goalieBladeFix) changes frames 407-412 and 428-430 in it.
  [0x208916 + 2 * 407, 0x208916 + 2 * 413],
  [0x208916 + 2 * 428, 0x208916 + 2 * 431],
  ...[...FIGHT_RAM_NAMED, ...FIGHT_RAM_OFFSETS].map((at): [number, number] => [at, at + 2]),
  TABLES,
  [FRAME_TABLE_OFFSET, FRAME_TABLE_OFFSET + 4],
  [CHOICES_AT, CHOICES_AT + 4],
  [CAPTIONS_AT, CAPTIONS_AT + 4],
  [PERIODS_AT, PERIODS_AT + 4],
  ...LIMITS_AT.map((at): [number, number] => [at, at + 4]),
]
const DEFAULTS: FightChoice[] = ['off', 'on', 'arcade']
export const FIGHT_ROM_SIZE = 0x300000

const decode = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0))
let data: { changes: { at: number; original: Uint8Array; patched: Uint8Array }[]; blocks: { at: number; bytes: Uint8Array }[] } | null = null
function patch() {
  data ??= {
    changes: FIGHT_CHANGES.map((c) => ({ at: c.at, original: decode(c.original), patched: decode(c.patched) })),
    blocks: FIGHT_BLOCKS.map((b) => ({ at: b.at, bytes: decode(b.bytes) })),
  }
  return data
}

const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => ((rom[at] << 24) | (rom[at + 1] << 16) | (rom[at + 2] << 8) | rom[at + 3]) >>> 0
const put16 = (rom: Uint8Array, at: number, v: number) => rom.set([(v >> 8) & 0xff, v & 0xff], at)
const put32 = (rom: Uint8Array, at: number, v: number) => rom.set([(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff], at)

// The bytes NOSE4Web's stick tape and eye in the fight frames have (tapedata.ts, put in with Clockwise's
// sprite edit), which a ROM with the patch may have in place of the patch's own there.
let taped: Map<number, number> | null = null
function tapedBytes() {
  if (taped) return taped
  taped = new Map()
  for (const [at, , bytes] of FIGHT_TAPE) for (let i = 0; i < bytes.length / 2; i++) taped.set(at + i, parseInt(bytes.slice(i * 2, i * 2 + 2), 16))
  return taped
}

// `also`: other bytes some places may have instead.
const same = (rom: Uint8Array, at: number, bytes: Uint8Array, skips: [number, number][] = [], also?: Map<number, number>) => {
  if (at + bytes.length > rom.length) return false
  for (let i = 0; i < bytes.length; i++) {
    if (skips.some(([from, to]) => at + i >= from && at + i < to)) continue
    if (rom[at + i] !== bytes[i] && also?.get(at + i) !== rom[at + i]) return false
  }
  return true
}

// Where the patched ROM keeps the sprites' colours.
const coloursAt = (rom: Uint8Array) => SPRITE_TABLE + u32(rom, SPRITE_TABLE)
const unused = (rom: Uint8Array, at: number, length: number) => {
  for (let i = at; i < at + length; i++) if (i < rom.length && rom[i] !== 0xff) return false
  return true
}

// A 3 MB ROM can have chaos's save memory switching (94_expand) without the fighting, as slapshot67's 34-team ROM
// v1.1 does: the first of the patch's blocks and the three places that jump into it, byte for byte. The ROM needs it for
// as long as it is larger than 2 MB, fighting or not. The patch goes in over it, and leaves it when it comes out.
const SWITCH_AT = 0x1f9a00
const SWITCH_JUMPS = [0x1a050, 0x1a1e4, 0x1a244]
const isSwitch = (part: { at: number }) => part.at === SWITCH_AT || SWITCH_JUMPS.includes(part.at)
function savesSwitched(rom: Uint8Array): boolean {
  const { changes, blocks } = patch()
  return blocks.filter(isSwitch).every((b) => same(rom, b.at, b.bytes)) && changes.filter(isSwitch).every((c) => same(rom, c.at, c.patched))
}

// What the ROM has: the patch with its menu's starting choice; none, where
// nothing is where the patch puts its code (whatever else the ROM has, which
// fightBlocked judges), or only the save memory switching; or undefined where
// something else is there.
export function fightState(given: Uint8Array): FightChoice | undefined {
  // The ROM bot's Difficulty line changes some of the menu's places the patch is known by.
  const rom = withoutRomBotLine(given)
  const { changes, blocks } = patch()
  if (blocks.every((b) => unused(rom, b.at, b.bytes.length))) return 'none'
  if (savesSwitched(rom) && blocks.every((b) => isSwitch(b) || unused(rom, b.at, b.bytes.length))) return 'none'
  // A 2 MB ROM with data of its own up to its end, as slapshot67's v1.0: not the patch, and no room for it.
  if (rom.length <= 0x200000 && changes.every((c) => same(rom, c.at, c.original))) return 'none'
  const choice = rom.length >= DEFAULT_AT + 2 ? DEFAULTS[u16(rom, DEFAULT_AT)] : undefined
  if (!choice) return undefined
  const skips: [number, number][] = [...SKIPPED, [coloursAt(rom), coloursAt(rom) + SPRITE_COLOURS]]
  return changes.every((c) => same(rom, c.at, c.patched, skips, tapedBytes())) && blocks.every((b) => same(rom, b.at, b.bytes, skips)) ? choice : undefined
}

// A ROM built with chaos's own fight tool (his assembler, with settings of the
// builder's own), as the GLHL league's is: the patch's code where NOSE4Web puts
// it, but its menu as the tool makes it (period lengths, choices and their
// texts) and the Fighting choice kept at $FFDF00. NOSE4Web cannot take it out
// or change it, so its Fighting choice is left alone; the fight options that
// hook into the code (fight momentum, one fight a game, late checks, no
// instigator penalties: hacks.ts) can go in, as the code they hook is the
// same. What may differ besides: the tool's tables of how often fights happen
// ($200100: chkcnttab, chkftab, fgtatttab, minfgttab, injtab; the GLHL's halves
// the checks needed and starts fights from a rating of 8, not 10), checkfight's
// clock test (bne.w .exit after btst #0,(gmode).w at $200238), which a build
// may take out so fights can start after the whistle too, the fight frames
// ($9E726, art: tape, eyes), and the menu's code and data in the first
// megabyte ($F79AD, $F7ABA, $F7BAA) and the patch's ($2091EA on).
const TOOL_CHANGES_LEFT = [0x9e726, 0xf79ad, 0xf7aba, 0xf7baa]
const TOOL_SKIPS: [number, number][] = [
  [0x200100, 0x20011a],
  [FIGHT_CAPTION, MENU_AT],
]
const CLOCK_TEST_AT = 0x200238
const CLOCK_TESTS = [Uint8Array.of(0x66, 0x00, 0xff, 0x04), Uint8Array.of(0x4e, 0x71, 0x4e, 0x71)]
// The btst #0,(gmode).w before it. Where the clock test is taken out, no stoppage fights with injured players
// (hacks.ts, injuredFightFix) makes it a jsr.
export const CLOCK_BTST_AT = 0x200232
export const CLOCK_TEST_OUT = (rom: Uint8Array) => rom.length >= CLOCK_TEST_AT + 4 && same(rom, CLOCK_TEST_AT, CLOCK_TESTS[1])
export function fightToolBuild(given: Uint8Array): boolean {
  const rom = withoutRomBotLine(given)
  if (fightState(rom) !== undefined || rom.length < MENU_AT || !DEFAULTS[u16(rom, DEFAULT_AT)]) return false
  if (!CLOCK_TESTS.some((test) => same(rom, CLOCK_TEST_AT, test))) return false
  const { changes, blocks } = patch()
  const hooked = CLOCK_TEST_OUT(rom) && u16(rom, CLOCK_BTST_AT) === 0x4eb9
  const skips: [number, number][] = [...SKIPPED, ...TOOL_SKIPS, [hooked ? CLOCK_BTST_AT : CLOCK_TEST_AT, CLOCK_TEST_AT + 4]]
  return changes.every((c) => TOOL_CHANGES_LEFT.includes(c.at) || same(rom, c.at, c.patched, skips)) && blocks.every((b) => same(rom, b.at, b.bytes, skips))
}
// The menu's starting choice in such a build.
export const fightToolChoice = (rom: Uint8Array): FightChoice | undefined => (fightToolBuild(rom) ? DEFAULTS[u16(rom, DEFAULT_AT)] : undefined)
// Whether the ROM has the fighting code the fight options hook into: NOSE4Web's patch or chaos's tool's build.
export function fightCodeIn(rom: Uint8Array): boolean {
  const state = fightState(rom)
  return (state !== undefined && state !== 'none') || fightToolBuild(rom)
}

// The ROM without the patch: the original game's code back, the added code
// cleared, and the ROM as small as what is left in it allows.
export function withoutFight(rom: Uint8Array): Uint8Array {
  const state = fightState(rom)
  if (state === undefined || state === 'none') return rom
  const { changes, blocks } = patch()
  const out = rom.slice()
  const menuEnd = Math.max(...LIMITS_AT.map((at) => u32(rom, at) + (LINES + 1) * 2))
  // The size the ROM had, which the editor noted after its menu.
  const noted = menuEnd + SIZE_MARK.length + 4 <= rom.length && SIZE_MARK.every((b, i) => rom[menuEnd + i] === b) ? u32(rom, menuEnd + SIZE_MARK.length) : 0
  for (const c of changes) out.set(c.original, c.at)
  menuBack(rom, out)
  for (const b of blocks) out.fill(0xff, b.at, b.at + b.bytes.length)
  if (menuEnd > MENU_AT && menuEnd + SIZE_MARK.length + 4 <= out.length) out.fill(0xff, MENU_AT, menuEnd + SIZE_MARK.length + 4)
  let length = out.length
  if (noted > 0 && noted < length && unused(out, noted, length - noted)) length = noted
  for (const size of [0x200000, 0x100000]) if (length > size && unused(out, size, length - size)) length = size
  // A ROM still past 2 MB has data of its own there, and cannot save without the switching.
  if (length > 0x200000) {
    for (const c of changes.filter(isSwitch)) out.set(c.patched, c.at)
    for (const b of blocks.filter(isSwitch)) out.set(b.bytes, b.at)
  }
  return length === out.length ? out : out.slice(0, length)
}

// While the patch is in, the menu the game reads is the editor's copy (writeMenu): changes made to it then (its
// captions, choices and period lengths' texts, how many choices each line has, as the 99-minute overtime and the
// menu's number of teams set) go back into the ROM's own menu, which `out` points at again, before the copy goes.
// Each part only where it has the size the ROM's own has.
function menuBack(rom: Uint8Array, out: Uint8Array) {
  const own = ownMenu(out)
  if (!own) return
  const captionsFrom = u32(rom, CAPTIONS_AT)
  const nine = own.captions.length - 4
  let end = captionsFrom
  for (let i = 0; i < LINES && end + 2 <= rom.length; i++) end += u16(rom, end)
  if (end - captionsFrom === nine) out.set(rom.subarray(captionsFrom, end), u32(out, CAPTIONS_AT))
  const choicesFrom = u32(rom, CHOICES_AT)
  const words = (LINES + 1) * 2
  if (u16(rom, choicesFrom + LINES * 2) === words + own.texts.length) {
    out.set(rom.subarray(choicesFrom + words, choicesFrom + words + own.texts.length), u32(out, ORIGINAL_CHOICES_AT) + LINES * 2)
  }
  LIMITS_AT.forEach((pointer) => {
    const [from, to] = [u32(rom, pointer), u32(out, pointer)]
    if (from !== to && from + LINES * 2 <= rom.length) out.set(rom.subarray(from, from + LINES * 2), to)
  })
}

// Why the patch cannot go into this ROM, or null where it can.
export function fightBlocked(given: Uint8Array): string | null {
  const rom = withoutRomBotLine(given)
  const state = fightState(rom)
  if (state !== undefined && state !== 'none') return null
  if (romBotOwnRom(rom)) return "Fighting can't go into this ROM: its Difficulty line is where the Fighting line goes on Game Setup. For both, open another ROM and turn on ROM bot and Fighting there."
  const { changes, blocks } = patch()
  const switched = savesSwitched(rom)
  const differs = changes.filter((c) => !(switched && isSwitch(c)) && !same(rom, c.at, c.original))
  if (differs.some((c) => c.at === 0x5de7c)) return 'This ROM has its own changes to the player graphics, such as a head bleeding hack the editor does not recognise, where the fighting patch goes, so the patch cannot go in.'
  if (differs.length > 0) return "This ROM's code differs from the original game's where the fighting patch goes, so the patch would not fit it."
  const menu = ownMenu(rom)
  if (!menu) return "This ROM's main menu is not as the original game has it, so the fighting patch's menu could not be made from it."
  if (rom.length > FIGHT_ROM_SIZE) return 'This ROM is larger than 3 MB.'
  if (!blocks.every((b) => (switched && isSwitch(b)) || unused(rom, b.at, b.bytes.length)) || !unused(rom, MENU_AT, menuRoom(menu))) return 'Something is already in this ROM where the fighting patch puts its code.'
  return null
}

// The ROM with the patch in already, its menu's starting choice changed.
export function withFightChoice(rom: Uint8Array, choice: Exclude<FightChoice, 'none'>): Uint8Array {
  const out = rom.slice()
  put16(out, DEFAULT_AT, DEFAULTS.indexOf(choice))
  // ROMs made before the choice was moved get it moved too.
  moveFightRam(out)
  return out
}

// Where the ROM keeps the menu's Fighting choice while the game runs (as the first instruction names it).
export const fightRam = (rom: Uint8Array) => u16(rom, FIGHT_RAM_NAMED[0])

// The ROM with the patch in, its menu starting at `choice`.
export function withFight(rom: Uint8Array, choice: Exclude<FightChoice, 'none'>): Uint8Array {
  const base = withoutFight(rom)
  const blocked = fightBlocked(base)
  if (blocked) throw new Error(blocked)
  const { changes, blocks } = patch()
  const out = new Uint8Array(Math.max(FIGHT_ROM_SIZE, base.length)).fill(0xff)
  out.set(base)
  const colours = base.slice(coloursAt(base), coloursAt(base) + SPRITE_COLOURS)
  const menu = ownMenu(base)!
  for (const c of changes) out.set(c.patched, c.at)
  for (const b of blocks) out.set(b.bytes, b.at)
  put16(out, DEFAULT_AT, DEFAULTS.indexOf(choice))
  moveFightRam(out)
  out.set(colours, coloursAt(out))
  const end = writeMenu(out, menu)
  // The ROM's size before the patch, so that taking it out gives it back.
  out.set(SIZE_MARK, end)
  put32(out, end + SIZE_MARK.length, base.length)
  return out
}

interface OwnMenu {
  captions: Uint8Array
  // The choices table's words and the texts after them, and where the period lengths' start in it.
  offsets: number[]
  texts: Uint8Array
  periods: number
  limits: number[][]
}

// The ROM's own main menu, as the original game's code reads it; null where it is not found.
function ownMenu(rom: Uint8Array): OwnMenu | null {
  if (u16(rom, CAPTIONS_AT - 2) !== 0x227c || u16(rom, ORIGINAL_CHOICES_AT - 2) !== 0x207c || u16(rom, PERIODS_AT - 2) !== 0xb1fc) return null
  if (LIMITS_AT.some((at) => u16(rom, at - 2) !== 0x267c)) return null
  const captionsAt = u32(rom, CAPTIONS_AT)
  let end = captionsAt
  for (let i = 0; i < LINES; i++) {
    const size = u16(rom, end)
    if (size < 3 || size > 40) return null
    end += size
  }
  // The four bytes after the last caption, as the original game has them.
  const captions = rom.slice(captionsAt, end + 4)
  const table = u32(rom, ORIGINAL_CHOICES_AT)
  if (table + LINES * 2 > rom.length || u16(rom, table) !== LINES * 2) return null
  const offsets = Array.from({ length: LINES }, (_, i) => u16(rom, table + i * 2))
  const starts = offsets.map((o) => table + o)
  const size = u16(rom, Math.min(...starts))
  if (size !== CHOICE_BYTES) return null
  let last = Math.max(...starts)
  while (last + 2 <= rom.length && u16(rom, last) === size) last += size
  const periods = u32(rom, PERIODS_AT) - table
  if (periods < LINES * 2 || table + periods >= last) return null
  const limits = LIMITS_AT.map((at) => {
    const limitsAt = u32(rom, at)
    return Array.from({ length: LINES }, (_, i) => u16(rom, limitsAt + i * 2))
  })
  return { captions, offsets, texts: rom.slice(table + LINES * 2, last), periods, limits }
}

// After the menu: 'N4WF' and the ROM's size before the patch.
const SIZE_MARK = [0x4e, 0x34, 0x57, 0x46]
// The most writeMenu's menu and the note after it take: its parts, and a byte before two of them to start them even.
const menuRoom = (menu: OwnMenu) =>
  menu.captions.length + CAPTION_BYTES + 1 + (LINES + 1) * 2 + menu.texts.length + FIGHT_CHOICE_COUNT * CHOICE_BYTES + 1 + LIMITS_AT.length * (LINES + 1) * 2 + SIZE_MARK.length + 4

// The menu made from the ROM's own with the Fighting line, after the patch,
// and the patch's code pointed at it. Where it ends.
function writeMenu(rom: Uint8Array, menu: OwnMenu): number {
  const even = (at: number) => at + (at & 1)
  // Captions: the ROM's nine, Fighting's, then the four bytes that end them.
  const captionsAt = MENU_AT
  const nine = menu.captions.length - 4
  rom.set(menu.captions.subarray(0, nine), captionsAt)
  rom.set(rom.slice(FIGHT_CAPTION, FIGHT_CAPTION + CAPTION_BYTES), captionsAt + nine)
  rom.set(menu.captions.subarray(nine), captionsAt + nine + CAPTION_BYTES)
  // Choices: ten offsets, the ROM's texts moved on by the tenth's two bytes, then Fighting's.
  const choicesAt = even(captionsAt + menu.captions.length + CAPTION_BYTES)
  const words = (LINES + 1) * 2
  menu.offsets.forEach((o, i) => put16(rom, choicesAt + i * 2, o + 2))
  put16(rom, choicesAt + LINES * 2, words + menu.texts.length)
  rom.set(menu.texts, choicesAt + words)
  rom.set(rom.slice(FIGHT_CHOICES, FIGHT_CHOICES + FIGHT_CHOICE_COUNT * CHOICE_BYTES), choicesAt + words + menu.texts.length)
  // How many choices each line has, the ROM's, and Fighting's three.
  let at = even(choicesAt + words + menu.texts.length + FIGHT_CHOICE_COUNT * CHOICE_BYTES)
  const limitsAt: number[] = []
  for (const limits of menu.limits) {
    limitsAt.push(at)
    limits.forEach((n, i) => put16(rom, at + i * 2, n))
    put16(rom, at + LINES * 2, FIGHT_CHOICE_COUNT)
    at += (LINES + 1) * 2
  }
  put32(rom, CAPTIONS_AT, captionsAt)
  put32(rom, CHOICES_AT, choicesAt)
  put32(rom, PERIODS_AT, choicesAt + menu.periods + 2)
  LIMITS_AT.forEach((pointer, i) => put32(rom, pointer, limitsAt[i]))
  return at
}
