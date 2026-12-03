import { findCodeAll } from './snes'

// FightCoincidental, which has the two fighters' majors offset each other on the SNES (McMarkis's builds' fights and
// NOSE4Web's): a player sent off pairs with one of the other team who has the same box time, neither paired yet, and
// both get $4000 in tmpdst (they do not count against their team). InProgress calls it with the penalty at [a0], the
// player's tmpdst in Y, their team in a2 and their box time | $2000 in d2.
//
// - McMarkis's form tests the time alone, for 5:00. With the time changed to follow shorter fights, as NOSE4Web did to
//   3 December 2026, two minors as long, one a team, at one whistle paired too: 5 on 5 and not 4 on 4.
// - NOSE4Web's form, for fights of any other time, tests the penalty: Fighting and Fighting * ($2A, $2C). It then looks
//   for the time in d2. The fighters come before an instigator in InProgress (last called first), so they find each
//   other. Same length: its second part, which marks the two, stays as it is.
//
// The branch past the pairing is a bra with fights 4 on 4 (sneshacks.ts): no two are ever paired.
const FIVE = 300
export const SNES_PAIRING_LENGTH = 54
// tmp3, tmp4 and tmpdst are the build's own.
const BY_TIME = 'a5adc9(....)(..)2eda84(..)a23400a591f003a2000086(..)a03200981865..aabd(....)300d890040d00829ff07c9....f006888810e5fa6b'
const BY_PENALTY = 'a78929ff0038e92a00c90300(..)26da84(..)a23400a591f003a2000086(..)a03200981865..aabd(....)45ad29ffc7f007888810edfa6bea'
const ALWAYS = 0x80

export interface SnesPairing {
  at: number
  byPenalty: boolean
  // Fights 4 on 4's branch, what it is without (bne or bcs), and whether it is in.
  branch: number
  without: number
  off: boolean
}

// The pairing in a ROM (or a block of code), in either form; null where it is not found once.
export function findSnesPairing(rom: Uint8Array): SnesPairing | null {
  const forms = [
    { pattern: BY_TIME, branch: 5, without: 0xd0, byPenalty: false },
    { pattern: BY_PENALTY, branch: 12, without: 0xb0, byPenalty: true },
  ]
  const found = forms.flatMap(({ pattern, branch, without, byPenalty }) =>
    findCodeAll(rom, pattern.replace(/[()]/g, ''))
      .filter(({ at }) => rom[at + branch] === without || rom[at + branch] === ALWAYS)
      .map(({ at }) => ({ at, byPenalty, branch: at + branch, without, off: rom[at + branch] === ALWAYS })),
  )
  return found.length === 1 ? found[0] : null
}

// Puts in the form for fights of so many seconds, fights 4 on 4 kept as it is.
export function setSnesPairing(rom: Uint8Array, seconds: number): void {
  const now = findSnesPairing(rom)
  if (!now) return
  // Where the forms keep the build's own bytes: both have phx / sty tmp3 and so on, 7 bytes further in NOSE4Web's.
  const own = now.at + (now.byPenalty ? 14 : 7)
  const shared = rom.slice(own, own + 26)
  const [before, after] =
    seconds === FIVE
      ? [[0xa5, 0xad, 0xc9, 0x2c, 0x21, now.off ? ALWAYS : 0xd0, 0x2e], [0x30, 0x0d, 0x89, 0x00, 0x40, 0xd0, 0x08, 0x29, 0xff, 0x07, 0xc9, 0x2c, 0x01, 0xf0, 0x06, 0x88, 0x88, 0x10, 0xe5, 0xfa, 0x6b]]
      : [[0xa7, 0x89, 0x29, 0xff, 0x00, 0x38, 0xe9, 0x2a, 0x00, 0xc9, 0x03, 0x00, now.off ? ALWAYS : 0xb0, 0x26], [0x45, 0xad, 0x29, 0xff, 0xc7, 0xf0, 0x07, 0x88, 0x88, 0x10, 0xed, 0xfa, 0x6b, 0xea]]
  rom.set([...before, ...shared, ...after], now.at)
}
