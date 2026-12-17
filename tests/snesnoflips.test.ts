import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { openRom } from '../src/core/rom'
import { SNES_HACK_GROUPS } from '../src/core/hackgroups'
import { applySnesHacks, detectSnesHacks, SNES_HACK_TITLES } from '../src/core/sneshacks'

// No flip passes on the SNES (the user's request, 2026-12-17): Y with the puck starts no dump-in, and the computer's
// chk4shot never starts one. Each SNES ROM one level above the repository.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const names = ['NHL94.smc', ...(local.snesRoms ?? [])].filter((name) => existsSync(path(name)))
const find = (rom: Uint8Array, pattern: string) => {
  const parts = pattern.match(/../g)!.map((pair) => (pair === '..' ? -1 : parseInt(pair, 16)))
  const found: number[] = []
  for (let at = 0; at + parts.length <= rom.length; at++) if (parts.every((byte, i) => byte < 0 || rom[at + i] === byte)) found.push(at)
  return found
}
const HUMAN = 'c5..f0..a5..890080d0..890040d0..bd....f0'
const COMPUTER = 'ad....290300..034c....a92000'

describe('no flip passes, on the SNES', () => {
  it('is off to start with, in Skating and the puck', () => {
    expect(SNES_HACK_TITLES.noFlips).toBe('No flip passes')
    expect(SNES_HACK_GROUPS.find((group) => group.id === 'skating')!.hacks).toContain('noFlips')
  })
})

describe.skipIf(names.length === 0)('no flip passes, in SNES ROMs', () => {
  it.each(names)('%s: the two branches, in and out again', (name) => {
    const project = openRom(new Uint8Array(readFileSync(path(name))))
    const before = detectSnesHacks(project.bytes)
    expect(before.choices.noFlips).toBe(false)
    const [human] = find(project.bytes, HUMAN)
    const [computer] = find(project.bytes, COMPUTER.replace('0..03', '0d003'))
    expect([project.bytes[human + 15], project.bytes[computer + 6]]).toEqual([0x18, 0xd0])
    const on = applySnesHacks(project, { noFlips: true })
    const state = detectSnesHacks(on.bytes)
    expect(state.choices.noFlips).toBe(true)
    expect(state.unknown).toEqual(before.unknown)
    // Y's bne .t3 goes nowhere; the computer's bne over jmp StartDumpIn becomes bra.
    expect([on.bytes[human + 14], on.bytes[human + 15], on.bytes[computer + 6], on.bytes[computer + 7]]).toEqual([0xd0, 0x00, 0x80, 0x03])
    const off = applySnesHacks(on, { noFlips: false })
    expect(Buffer.from(off.bytes).equals(Buffer.from(project.bytes))).toBe(true)
  })
})
