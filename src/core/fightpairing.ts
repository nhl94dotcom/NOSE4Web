import { readU16 } from './bytes'
import { fightCodeIn } from './fight'
import type { GameConfig } from './games'

// Fighting majors and hurt players in the penalty box (NHL 94 Genesis), put right in a ROM with fighting, or whose
// fights are not 5 minutes, each time it is saved. A player's box time is the word tmpdst(team, player x 2): seconds
// in the low 11 bits, bit 12 ($1000) hurt, 13 just called, 14 coincidental (no man short).
//
// - Pairing. InProgress sends two players off together, with no power play, when their box times are equal and the
//   penalty is 5 minutes (cmp.b #5,d2 at $1228C). A league with 4-minute fights had none paired (2026-11-30); the
//   minutes followed the fights' after that, but not when another penalty had as many, which would pair too, and the
//   same league then made an injury's Roughing 4 minutes (2026-12-02). Now the test is of the penalty: Fighting and
//   Fighting * ($26, $28), whatever their minutes.
// - A hurt player's time. The box clock counts a player down to 0, but one hurt in a fight counts to $1000, and, if
//   not coincidental, on through $0FFF: 4,095 seconds more, with their team short from the next whistle (Match Viewer,
//   in the game). InProgress_ap never counts a hurt player as leaving the team short, so they are now treated as the
//   coincidental are: their time runs on its own, ends at $1000, and no one comes out for them.
// - The power-play clock (GetLowestPen) passes over them too, where it would show the $1000 as 68 minutes more.
// - A power-play goal (PenGoalStuff) lets out the first player who is not coincidental: not a hurt one now.
//
// Fights 4 on 4 (fightsFour in hacks.ts and nhl95hacks.ts) makes the pairing's bcc.s a bra.s, so no two are sent off
// together and each team is short while its fighter sits, hurt or not. It has these places in its own way, for hurt
// players who do leave their team short, and they are kept here as they are.
//
// NHL '95 has the same pairing at its own place. Its fights injure no one, so it needs only that.
interface Site {
  at: number
  original: string
  fixed: string
}
const pairSite = (at: number, sflags5: string) => ({
  at,
  // cmp.b #5,d2 / bne.w .1 / bset #5,(sflags5).w
  original: `b43c00056600000808f80005${sflags5}`,
  // moveq #-$26,d1 / add.b d0,d1 / subq.b #3,d1 / bcc.s .1 / the bset: d0 is the penalty, always even.
  fixed: `72dad2005701640608f80005${sflags5}`,
  // The bcc.s a bra.s.
  never: `72dad2005701600608f80005${sflags5}`,
})
export type PairSite = ReturnType<typeof pairSite>
export const PAIR = pairSite(0x1228c, 'c2f6')
export const PAIR95 = pairSite(0x893a6, 'befc')
const HURT: Site[] = [
  // updatepentime_ut: btst #6,tmpdst(a2,d0.w), then bne.w; moveq #$50,d2 / and.b tmpdst(a2,d0.w),d2
  { at: 0x12900, original: '083200060066', fixed: '7450c4320066' },
  // GetLowestPen: btst #14,d2 / bne.s; cmp.w #$1000,d2 / bcc.s
  { at: 0x12a42, original: '0802000e66ee', fixed: 'b47c100064ee' },
  // GetLowestPen's second loop, the power-play team's own box (Match Viewer's): btst #6,tmpdst(a3,d2.w), then bne.s;
  // moveq #$50,d1 / and.b tmpdst(a3,d2.w),d1. Its one caller, updatepwrplay, has no use for d1.
  { at: 0x12a68, original: '083300062066', fixed: '7250c2332066' },
  // PenGoalStuff: btst #6,tmpdst(a1,d2.w), then bne.s; moveq #$50,d0 / and.b tmpdst(a1,d2.w),d0
  { at: 0x12874, original: '083100062066', fixed: '7050c0312066' },
]
const FIGHTS = [0x26, 0x28]

const hexAt = (rom: Uint8Array, site: Site) => Array.from(rom.subarray(site.at, site.at + site.original.length / 2), (b) => b.toString(16).padStart(2, '0')).join('')
const set = (rom: Uint8Array, at: number, hex: string) => {
  for (let i = 0; i < hex.length; i += 2) rom[at + i / 2] = parseInt(hex.slice(i, i + 2), 16)
}

// Whether a ROM's fighters are never sent off together (fights 4 on 4); undefined for other code. The pairing on is as
// the original has it, with the minutes NOSE4Web's earlier version set (30 November 2026), or by the penalty.
export function pairingOff(rom: Uint8Array, site: PairSite): boolean | undefined {
  const pair = hexAt(rom, site)
  if (pair === site.never) return true
  return pair === site.fixed || (pair.startsWith(site.original.slice(0, 6)) && pair.endsWith(site.original.slice(8))) ? false : undefined
}
// Fights 4 on 4 in or out. Out, as the rest of the ROM has been made (hurt players' time): what a save would give.
export function setPairingOff(rom: Uint8Array, site: PairSite, off: boolean): void {
  if (off) set(rom, site.at, site.never)
  else if (pairingOff(rom, site)) set(rom, site.at, site === PAIR && hexAt(rom, HURT[0]) === HURT[0].fixed ? site.fixed : site.original)
}

// The hurt players' places: as the original or this file has them, and put as this file has them, for fights 4 on 4.
export const hurtTimesKnown = (rom: Uint8Array) => HURT.every((site) => [site.original, site.fixed].includes(hexAt(rom, site)))
export const hurtTimesRunAlone = (rom: Uint8Array) => hexAt(rom, HURT[0]) === HURT[0].fixed
export const fixHurtTimes = (rom: Uint8Array, fix: boolean) => HURT.forEach((site) => set(rom, site.at, fix ? site.fixed : site.original))

const fightMinutes = (rom: Uint8Array, game: GameConfig) => FIGHTS.map((penalty) => rom[game.rulesOffset + readU16(rom, game.rulesOffset + penalty) + 1])

export function syncFightPairing(rom: Uint8Array, game: GameConfig): void {
  if (pairingOff(rom, PAIR) !== false || !hurtTimesKnown(rom)) return
  const fix = fightMinutes(rom, game).some((m) => m !== 5) || fightCodeIn(rom)
  for (const site of [PAIR, ...HURT]) set(rom, site.at, fix ? site.fixed : site.original)
}

export function syncFightPairing95(rom: Uint8Array, game: GameConfig): void {
  if (pairingOff(rom, PAIR95) !== false) return
  set(rom, PAIR95.at, fightMinutes(rom, game).some((m) => m !== 5) ? PAIR95.fixed : PAIR95.original)
}
