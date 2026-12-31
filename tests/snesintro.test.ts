import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { openRom } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { expectSameBytes } from './samebytes'

// "Skip the EA intro" on the SNES: the logo's routine returns after its setup, which the title screen needs too. The
// earlier version took the call to it out, setup and all.
const folder = fileURLToPath(new URL('../../', import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
// The last two come with the intro skipped.
const names = ['NHL94.smc', ...(local.snesRoms ?? []), 'nhl94snes_SA1_2026-12.sfc', 'SA1_60fps_league.smc', '1996 World Cup of Hockey_20261205.smc'].filter((name) => existsSync(folder + name))
const read = (name: string) => new Uint8Array(readFileSync(folder + name))
const changed = (a: Uint8Array, b: Uint8Array) => Array.from(b.keys()).filter((at) => a[at] !== b[at])

describe.skipIf(names.length === 0)('skipping the EA intro on the SNES', () => {
  // Numbered, so that no ROM's name appears in the test results.
  it.each(names.map((name, n) => [n + 1, name] as const))('ROM %i: keeps the setup, and replaces the earlier version', (_, name) => {
    const opened = openRom(read(name))
    const state = detectSnesHacks(opened.bytes)
    expect(state.unknown).not.toContain('skipEaIntro')
    // Out, also where the ROM came with the earlier version in: its call is back.
    const off = applySnesHacks(opened, { skipEaIntro: false })
    expect(detectSnesHacks(off.bytes).choices.skipEaIntro).toBe(false)
    const on = applySnesHacks(off, { skipEaIntro: true })
    expect(detectSnesHacks(on.bytes).choices.skipEaIntro).toBe(true)
    expect(detectSnesHacks(on.bytes).vaultVersions ?? []).not.toContain('skipEaIntro')
    // One byte: the jsr to the logo, $37 into the routine the call goes to, is an rtl.
    const at = changed(off.bytes, on.bytes).filter((i) => i < 0x7fc0 || i >= 0x8000)
    expect(at).toHaveLength(1)
    expect([off.bytes[at[0]], on.bytes[at[0]]]).toEqual([0x20, 0x6b])
    const routine = at[0] - 0x37
    const call = [0x22, routine & 0xff, ((routine >> 8) & 0x7f) | 0x80, 0x80 | (routine >> 15)]
    const site = Buffer.from(on.bytes).indexOf(Buffer.from([...call, 0x22]))
    expect(site).toBeGreaterThan(0)
    expectSameBytes(applySnesHacks(on, { skipEaIntro: false }).bytes, off.bytes)

    // The earlier version: read as on, offered the current one, and left alone until then.
    const before = { ...off, bytes: off.bytes.slice() }
    before.bytes.set([0xea, 0xea, 0xea, 0xea], site)
    const old = detectSnesHacks(before.bytes)
    expect([old.choices.skipEaIntro, old.vaultVersions?.includes('skipEaIntro')]).toEqual([true, true])
    expect(applySnesHacks(before, { skipEaIntro: true }).bytes[site]).toBe(0xea)
    expectSameBytes(applySnesHacks(before, { skipEaIntro: true }, true).bytes, on.bytes)
    expectSameBytes(applySnesHacks(before, { skipEaIntro: false }).bytes, off.bytes)
  })
})
