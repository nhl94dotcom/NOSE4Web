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
interface Site {
  at: number
  original: string
  fixed: string
}
const PAIR: Site = {
  at: 0x1228c,
  // cmp.b #5,d2 / bne.w .1 / bset #5,(sflags5).w
  original: 'b43c00056600000808f80005c2f6',
  // moveq #-$26,d1 / add.b d0,d1 / subq.b #3,d1 / bcc.s .1 / the bset: d0 is the penalty, always even.
  fixed: '72dad2005701640608f80005c2f6',
}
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

export function syncFightPairing(rom: Uint8Array, game: GameConfig): void {
  // The pairing as the original has it, or with the minutes NOSE4Web's earlier version set (30 November 2026).
  const pair = hexAt(rom, PAIR)
  const known =
    (pair === PAIR.fixed || (pair.startsWith(PAIR.original.slice(0, 6)) && pair.endsWith(PAIR.original.slice(8)))) &&
    HURT.every((site) => [site.original, site.fixed].includes(hexAt(rom, site)))
  if (!known) return
  const minutes = FIGHTS.map((penalty) => rom[game.rulesOffset + readU16(rom, game.rulesOffset + penalty) + 1])
  const fix = minutes.some((m) => m !== 5) || fightCodeIn(rom)
  for (const site of [PAIR, ...HURT]) set(rom, site.at, fix ? site.fixed : site.original)
}
