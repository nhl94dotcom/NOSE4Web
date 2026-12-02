import { describe, expect, it } from 'vitest'
import { findCode, findCodeAll, searchingOften } from '../src/core/snes'

// The code search with the index detectSnesHacks makes (searchingOften) against the search without it.

// Few different bytes, so that short patterns are in many places.
function bytesLike(size: number, different: number): Uint8Array {
  let seed = 12345
  return Uint8Array.from({ length: size }, () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
    return (seed >>> 16) % different
  })
}
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')

describe('the SNES code search with an index', () => {
  const rom = bytesLike(20000, 7)
  const cut = (at: number, length: number) => hex(rom.subarray(at, at + length))
  const patterns = [
    cut(0, 4), // the ROM's first bytes
    cut(19996, 4), // and its last
    cut(500, 2),
    '..' + cut(0, 3), // would start before the ROM
    cut(19997, 3) + '..', // would end after it
    `..${cut(700, 2)}(..)${cut(703, 2)}(....)${cut(707, 1)}`,
    `(....)${cut(900, 3)}..`,
    '00..01..02', // no two fixed bytes in a row
    cut(1000, 12),
    'fffefd', // nowhere
  ]

  it('finds the same places and values, in the same order', () => {
    const plain = patterns.map((pattern) => findCodeAll(rom, pattern))
    expect(plain.map((found) => found.length > 0)).toEqual([true, true, true, true, true, true, true, true, true, false])
    expect(searchingOften(rom, () => patterns.map((pattern) => findCodeAll(rom, pattern)))).toEqual(plain)
    expect(searchingOften(rom, () => patterns.map((pattern) => findCode(rom, pattern)))).toEqual(patterns.map((pattern) => findCode(rom, pattern)))
  })

  it('is only for the ROM it was made of, and only until it is done', () => {
    const other = rom.slice()
    other.set([0xaa, 0xbb, 0xcc], 100)
    searchingOften(rom, () => {
      expect(findCodeAll(other, 'aabbcc')).toEqual([{ at: 100, groups: [] }])
      searchingOften(other, () => expect(findCodeAll(other, 'aabbcc')).toEqual([{ at: 100, groups: [] }]))
      expect(findCodeAll(rom, 'aabbcc')).toEqual([])
    })
    expect(() =>
      searchingOften(rom, () => {
        throw new Error('stopped')
      }),
    ).toThrow('stopped')
    rom.set([0xaa, 0xbb, 0xcc], 200)
    expect(findCodeAll(rom, 'aabbcc')).toEqual([{ at: 200, groups: [] }])
  })
})
