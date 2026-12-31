import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks } from '../src/core/hacks'
import { openRom } from '../src/core/rom'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const at = (bytes: Uint8Array, offset: number, count: number) => Buffer.from(bytes.subarray(offset, offset + count)).toString('hex')

describe.skipIf(!existsSync(path('nhl94.bin')))('calls during a delayed penalty (known bug 12)', () => {
  it("checkagr's pending-penalty test becomes a branch to its rts", () => {
    const rom = open('nhl94.bin')
    // .teamchk: btst #2,DelayedPen; bne; bra .end; btst #1,DelayedPen; beq .end; move.w #$7F,d0; rts.
    expect(at(rom.bytes, 0x13ec4, 30)).toBe('08380002c300660000106000001008380001c30067000006303c007f4e75')
    const on = applyHacks(rom, { ...detectHacks(rom.bytes).choices, delayedCalls: true })
    expect(at(on.bytes, 0x13ec4, 4)).toBe('6000001a')
    // bra.w lands on the rts: $13EC6 + $1A.
    expect(at(on.bytes, 0x13ec6 + 0x1a, 2)).toBe('4e75')
    expect(detectHacks(on.bytes).choices.delayedCalls).toBe(true)
  })
})
// Out again, and the league ROMs: hacks.test.ts, with other hacks.
