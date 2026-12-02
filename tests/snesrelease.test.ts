import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks, withSnesHackChoice } from '../src/core/sneshacks'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const names = ['NHL94.smc', ...(local.snesRoms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
// The code a site's jsr calls, in its own bank.
const called = (b: Uint8Array, site: number) => (site - (site % 0x8000)) | ((b[site + 1] | (b[site + 2] << 8)) & 0x7fff)

describe.skipIf(!existsSync(path('NHL94.smc')))('SNES: a player leaving the box for a full team', () => {
  // releasepl's start and tmap, as Match Viewer gave them.
  const BUILDS: Record<string, [number, string]> = { 'NHL94.smc': [0xf4071, 'a617'], 'nhl94_2026.sfc': [0xf40d9, 'a677'], 'nhl94snes_SA1.sfc': [0xf40d9, 'a677'] }
  for (const [name, [site, tmap]] of Object.entries(BUILDS)) {
    it.skipIf(!existsSync(path(name)))(`${name}: releasepl leaves when six are on the ice`, () => {
      const rom = open(name)
      expect(hex(rom.bytes, site, 5)).toBe('8687a20000')
      const on = applySnesHacks(rom, { releaseFix: true }).bytes
      expect(on[site]).toBe(0x20)
      expect(hex(on, site + 3, 2)).toBe('eaea')
      const code = called(on, site)
      expect(hex(rom.bytes, code, 18)).toBe('ff'.repeat(18))
      expect(hex(on, code, 18)).toBe(`a491b9${tmap}c90600b0068687a2000060686b`)
    })
  }

  names.forEach((name) => {
    it(`${name}: goes in and comes out, and with 3 on 3 overtime`, () => {
      const rom = open(name)
      const before = detectSnesHacks(rom.bytes)
      expect(before.unknown).not.toContain('releaseFix')
      const on = openRom(buildRom(applySnesHacks(rom, { releaseFix: true })))
      expect(detectSnesHacks(on.bytes).choices).toEqual({ ...before.choices, releaseFix: true })
      expect(Buffer.compare(buildRom(applySnesHacks(on, { releaseFix: false })), buildRom(rom))).toBe(0)
      const ot3 = applySnesHacks(rom, { releaseFix: false }, false, { threeOnThree: 2 })
      expect(detectSnesHacks(ot3.bytes).choices).toEqual({ ...before.choices, threeOnThree: true, releaseFix: true })
      // 3 on 3 out: the fix stays unless it is taken out too.
      expect(detectSnesHacks(applySnesHacks(ot3, { threeOnThree: false }).bytes).choices).toEqual({ ...before.choices, releaseFix: true })
      expectSameBytes(buildRom(applySnesHacks(ot3, { threeOnThree: false, releaseFix: false })), buildRom(rom))
    })
  })

  it('the page sets the two together', () => {
    const { choices } = detectSnesHacks(open('NHL94.smc').bytes)
    const both = withSnesHackChoice(choices, 'threeOnThree', true)
    expect(both).toMatchObject({ threeOnThree: true, releaseFix: true })
    expect(withSnesHackChoice(both, 'releaseFix', false)).toMatchObject({ threeOnThree: false, releaseFix: false })
    expect(withSnesHackChoice(both, 'threeOnThree', false)).toMatchObject({ threeOnThree: false, releaseFix: true })
  })
})
