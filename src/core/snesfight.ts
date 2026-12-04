// McMarkis's fighting for NHL '94 on the SNES (see snesfightdata.ts): the
// NHLPA 93 SNES fights, with their frames, sounds' use, penalties and box.
//
// It changes a few places in the original game's first megabyte (its hooks,
// the sprite frame table and the ROM size) and adds one block, the fight
// frames and code, to a bank of the second megabyte ($A0 to $BF), which it
// grows the ROM to. A league ROM may already use bank $A0 (SDL16 does), so
// the block goes in the first bank whose room for it is unused; the bytes
// that hold its bank (relocFirst, relocBlock) are moved with it. Only for
// ROMs with the original game's code in place: the SA-1 builds are another
// program.
//
// Its one setting: the bonus added to each player's fighting rating (stored
// 0 to 14, even) before the game asks for 10 to fight. McMarkis's default is
// 2, as the 94 rosters rate fighters about 2 lower than NHLPA 93's.
//
// After the block a mark, 'N4WF', the ROM's length before and its header's
// ROM size, so that taking the fights out gives the ROM back as it was.

import { findCodeAll, grownSnesRom, SNES_GROWN_SIZE, snesCodeInPlace } from './snes'
import { SNES_FIGHT, SNES_FIGHT_EARLIER, SNES_FIGHT_UNPAIRED } from './snesfightdata'
import { findSnesPairing, SNES_PAIRING_LENGTH } from './snesfightpairing'

export const SNES_FIGHT_BONUS_DEFAULT = 2
export const SNES_FIGHT_BONUS_RANGE: [number, number] = [0, 8]

const decode = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
// A version of the patch: the current one, NOSE4Web's third (without the pads kept, see GIVE_PAD), its second (without
// McMarkis's pairing of the fighters' majors either) and its first (without their fix for a player hurt in a fight
// either), recognised so that they can be taken out or brought up to date.
interface FightVersion {
  changes: { at: number; original: Uint8Array; patched: Uint8Array }[]
  block: Uint8Array
  relocFirst: Set<number>
  relocBlock: Set<number>
  bonus: readonly number[]
  // The pairing's box times as the block has them, the first 3 bytes into it. syncFightPairing (sneshacks.ts) sets the
  // pairing's form, so it is not compared byte for byte.
  pairing: readonly number[]
  // F_fightfall's lda #$FFFF / sta temp3,y, which the fight momentum hack (sneshacks.ts) hooks: not compared.
  momentum: number
  // checkfight's faceoff test, the first 6 bytes where its fight is on and FightGameStart's sta.l fightinjany, which
  // one fight a game (sneshacks.ts) hooks: not compared.
  once: { at: number; length: number }[]
}
// F_fightfall: lda #$3C / sta Pencntdwn / lda #$FFFF / sta temp3,y / lda.l Fcrowd; its 6 bytes from the lda #$FFFF.
const MOMENTUM_SITE = 'a93c008d....a9ffff99....af'
const momentumIn = (block: Uint8Array) => {
  const found = findCodeAll(block, MOMENTUM_SITE)
  return found.length === 1 ? found[0].at + 6 : -1
}
// checkfight's lda asscur+puckobj / cmp #$1B (then bne / rtl), its stz ChkCnt / ldy #$16 after bit #pffight / bne /
// jmp out, and FightGameStart's sta.l fightinjany after the loop clearing fightinj.
const ONCE_SITES: [string, number, number][] = [
  ['ad....c91b00d0016b', 0, 6],
  ['bd....890004d0034c....9c....a0', 11, 6],
  ['9f......caca10..8f......af......6b', 8, 4],
  // checkfight's ora sfhormode / ora shootoutmode, which the penalty freeze fix hooks.
  ['2910000d....0d....0d....d008ad', 6, 6],
  // F_SetInst's lda SPA,x / cmp, which instigator penalties changes.
  ['bd....c9....f005c9....d044a5', 0, 6],
  // F_fightfall's range and branches of the injury roll, which fight injuries changes.
  ['a93c0085..5a22......7aa5..38f9....f0021031', 1, 2],
  ['a93c0085..5a22......7aa5..38f9....f0021031', 17, 4],
]
const onceIn = (block: Uint8Array) =>
  ONCE_SITES.flatMap(([pattern, offset, length]) => {
    const found = findCodeAll(block, pattern)
    return found.length === 1 ? [{ at: found[0].at + offset, length }] : []
  })
const versionOf = (data: typeof SNES_FIGHT | typeof SNES_FIGHT_UNPAIRED | typeof SNES_FIGHT_EARLIER): FightVersion => ({
  changes: data.changes.map((c) => ({ at: c.at, original: decode(c.original), patched: decode(c.patched) })),
  block: decode(data.block),
  relocFirst: new Set<number>(data.relocFirst),
  relocBlock: new Set<number>(data.relocBlock),
  bonus: data.bonus,
  pairing: 'pairing' in data ? data.pairing : [],
  momentum: momentumIn(decode(data.block)),
  once: onceIn(decode(data.block)),
})
// F_givepad, which gives a fighter (X) to the first pad of their team as a fight starts, took them from a later pad that
// had them already: pad 3 or 4, or pad 2 with both on one team (McMarkis's 6bad7565, 2026-12-02, on a user's report).
// As there, a fighter a pad has keeps it: lda playerpad,x / bpl rts first, in the same 46 bytes, where the loop's test
// of whether the pad found has the fighter (txa / cmp c1playernum,y / beq), no longer needed, made room.
const GIVE_PAD = {
  original: 'a90100bc0315f0011a85b1a00000b9841cc5b1d0118ad9ec19f012da86a584b52268cb9ffa60c8c8c00a00d0e160',
  keeps: 'bdd4191027a90100bc0315f0011a85b1a00000b9841cc5b1d00bda86a584b52268cb9ffa60c8c8c00a00d0e760ea',
}
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16))
function keepsPads(version: FightVersion): FightVersion {
  const found = findCodeAll(version.block, GIVE_PAD.original)
  if (found.length !== 1) throw new Error("The fights' F_givepad is not where it was.")
  const block = version.block.slice()
  block.set(fromHex(GIVE_PAD.keeps), found[0].at)
  return { ...version, block }
}
// NOSE4Web's third version (November to 3 December 2026): as the current one, without the pads kept.
const FIRST_PAD = versionOf(SNES_FIGHT)
const CURRENT = keepsPads(FIRST_PAD)
const UNPAIRED = versionOf(SNES_FIGHT_UNPAIRED)
const EARLIER = versionOf(SNES_FIGHT_EARLIER)
const OLDER = [UNPAIRED, EARLIER, FIRST_PAD]
const CHANGES = CURRENT.changes
const BLOCK = CURRENT.block
const BONUS = CURRENT.bonus
const BASE_BANK = 0xa0
const LAST_BANK = 0xbf
const SECOND_MB = 0x100000
const FULL_SIZE = SNES_GROWN_SIZE
const SIZE_BYTE = 0x7fd7
const MARK = [0x4e, 0x34, 0x57, 0x46] // 'N4WF'
const MARK_SIZE = 4 + 4 + 1

const bankAt = (bank: number) => SECOND_MB + (bank - BASE_BANK) * 0x8000
// The block's bytes for a bank, with a bonus.
function blockFor(bank: number, bonus: number, version = CURRENT): Uint8Array {
  const out = version.block.slice()
  for (const i of version.relocBlock) out[i] = (out[i] + bank - BASE_BANK) & 0xff
  for (const at of version.bonus) {
    out[at] = bonus & 0xff
    out[at + 1] = (bonus >> 8) & 0xff
  }
  return out
}
// A change's patched bytes for a bank.
const patchedFor = (change: (typeof CHANGES)[number], bank: number, version = CURRENT) =>
  change.patched.map((byte, i) => (version.relocFirst.has(change.at + i) ? (byte + bank - BASE_BANK) & 0xff : byte))

const same = (rom: Uint8Array, at: number, bytes: Uint8Array, skip: (i: number) => boolean = () => false) =>
  at + bytes.length <= rom.length && bytes.every((byte, i) => skip(i) || rom[at + i] === byte)

// `earlier`: one of NOSE4Web's earlier versions (OLDER); `version` says which, for taking it out.
export type SnesFightState = { kind: 'none' } | { kind: 'in'; bank: number; bonus: number; earlier?: boolean; version?: number }

// FallDown's place where a check is counted ($9E:9BD2), which the fights and the SNES injury risk both hook.
// With both, the fights' jml goes instead to the injury risk's stub, which jumps on to F_countcheck (sneshacks.ts).
export const SNES_FIGHT_SHARED_SITE = 0xf1bd2
// The fights' 5 bytes there for a bank: jml F_countcheck, nop.
export function snesFightCountJump(bank: number): Uint8Array {
  return patchedFor(CHANGES.find((c) => c.at === SNES_FIGHT_SHARED_SITE)!, bank)
}

// Whether the fights are in, and their bank and bonus; undefined where the ROM's code there is something else.
// `ignore`: places another hack may hold (the injury risk's hook), for telling that the fights are out.
export function snesFightState(rom: Uint8Array, ignore: number[] = []): SnesFightState | undefined {
  if (rom.length < SECOND_MB || !snesCodeInPlace(rom)) return undefined
  // Out, the header's ROM size may say 2 MB all the same: a ROM can be 2 MB for other reasons.
  if (CHANGES.every((c) => ignore.includes(c.at) || c.at === SIZE_BYTE || same(rom, c.at, c.original))) return { kind: 'none' }
  for (const version of [CURRENT, ...OLDER]) {
    const probe = SNES_FIGHT.relocFirst[0]
    const change = version.changes.find((c) => probe >= c.at && probe < c.at + c.patched.length)!
    const bank = BASE_BANK + ((rom[probe] - change.patched[probe - change.at]) & 0xff)
    if (bank > LAST_BANK) continue
    if (!version.changes.every((c) => ignore.includes(c.at) || same(rom, c.at, patchedFor(c, bank, version)))) continue
    // An earlier version: the places the current one adds as the original game has them.
    if (version !== CURRENT && !CHANGES.every((c) => version.changes.some((e) => e.at === c.at) || same(rom, c.at, c.original))) continue
    const at = bankAt(bank)
    const bonus = rom[at + version.bonus[0]] | (rom[at + version.bonus[0] + 1] << 8)
    // The pairing, in either of its forms, with fights 4 on 4 or not (snesfightpairing.ts).
    const pairs = version.pairing.length > 0 ? version.pairing[0] - 3 : -1
    if (pairs >= 0 && findSnesPairing(rom.subarray(at + pairs, at + pairs + SNES_PAIRING_LENGTH))?.at !== 0) continue
    const skip = (i: number) =>
      (pairs >= 0 && i >= pairs && i < pairs + SNES_PAIRING_LENGTH) || (version.momentum >= 0 && i >= version.momentum && i < version.momentum + 6) || version.once.some(({ at, length }) => i >= at && i < at + length)
    if (!same(rom, at, blockFor(bank, bonus, version), skip) || !markAt(rom, at + version.block.length)) continue
    return version === CURRENT ? { kind: 'in', bank, bonus } : { kind: 'in', bank, bonus, earlier: true, version: OLDER.indexOf(version) }
  }
  return undefined
}

const markAt = (rom: Uint8Array, at: number) => MARK.every((byte, i) => rom[at + i] === byte)

// The first bank of the second megabyte with room for the block and its mark unused, or beyond the ROM's end.
function freeBank(rom: Uint8Array): number {
  for (let bank = BASE_BANK; bank <= LAST_BANK; bank++) {
    const at = bankAt(bank)
    let free = true
    for (let i = at; i < at + BLOCK.length + MARK_SIZE && i < rom.length; i++) {
      if (rom[i] !== 0xff) {
        free = false
        break
      }
    }
    if (free) return bank
  }
  return -1
}

export class SnesFightError extends Error {}

// Why the fights cannot go into this ROM, or null if they can.
export function snesFightBlocked(rom: Uint8Array): string | null {
  if (!snesCodeInPlace(rom)) return "This ROM's game code is not laid out as the original game's (as in the SA-1 builds), so the fighting patch would not fit it."
  if (rom.length > FULL_SIZE) return 'This ROM is bigger than 2 MB.'
  const state = snesFightState(rom)
  if (state === undefined) return "This ROM's code differs from the original game's where the fighting patch goes."
  if (state.kind === 'none' && freeBank(rom) < 0) return 'This ROM has no bank left in its second megabyte with room for the fight frames and code.'
  return null
}

// The ROM with the fights in, or with their bonus changed if they are in already.
export function withSnesFight(rom0: Uint8Array, bonus = SNES_FIGHT_BONUS_DEFAULT): Uint8Array {
  if (!Number.isInteger(bonus) || bonus < SNES_FIGHT_BONUS_RANGE[0] || bonus > SNES_FIGHT_BONUS_RANGE[1]) {
    throw new SnesFightError(`The fighting bonus must be a whole number from ${SNES_FIGHT_BONUS_RANGE[0]} to ${SNES_FIGHT_BONUS_RANGE[1]}.`)
  }
  const blocked = snesFightBlocked(rom0)
  if (blocked) throw new SnesFightError(blocked)
  let state = snesFightState(rom0)!
  // The earlier version: out, then the current one in.
  if (state.kind === 'in' && state.earlier) {
    rom0 = withoutSnesFight(rom0)
    state = snesFightState(rom0)!
  }
  if (state.kind === 'in') {
    const rom = rom0.slice()
    rom.set(blockFor(state.bank, bonus).subarray(BONUS[0], BONUS[0] + 2), bankAt(state.bank) + BONUS[0])
    rom.set(blockFor(state.bank, bonus).subarray(BONUS[1], BONUS[1] + 2), bankAt(state.bank) + BONUS[1])
    return rom
  }
  const bank = freeBank(rom0)
  // Grown to 2 MB as the game music grows it too; a copy either way.
  const rom = grownSnesRom(rom0).slice()
  const at = bankAt(bank)
  rom.set(blockFor(bank, bonus), at)
  const mark = at + BLOCK.length
  rom.set(MARK, mark)
  new DataView(rom.buffer).setUint32(mark + 4, rom0.length, true)
  rom[mark + 8] = rom0[SIZE_BYTE]
  for (const c of CHANGES) rom.set(patchedFor(c, bank), c.at)
  return rom
}

// The ROM with the fights taken out: the game as it was, and its length.
export function withoutSnesFight(rom0: Uint8Array): Uint8Array {
  const state = snesFightState(rom0)
  if (state?.kind !== 'in') return rom0
  const version = state.earlier ? OLDER[state.version ?? 1] : CURRENT
  const rom = rom0.slice()
  for (const c of version.changes) rom.set(c.original, c.at)
  const at = bankAt(state.bank)
  const mark = at + version.block.length
  const length = new DataView(rom.buffer).getUint32(mark + 4, true)
  const sizeBefore = rom0[mark + 8]
  rom.fill(0xff, at, mark + MARK_SIZE)
  // Back to its length and its header's ROM size, if nothing else has been put past it since; else it stays 2 MB, as its header says.
  if (length >= SECOND_MB && length < rom.length && rom.subarray(length).every((byte) => byte === 0xff)) {
    rom[SIZE_BYTE] = sizeBefore
    return rom.slice(0, length)
  }
  rom[SIZE_BYTE] = rom0[SIZE_BYTE]
  return rom
}
