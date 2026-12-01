import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks, readSnesLineNames, SnesHackError, snesNlcPlacesAt, withSnesLineNames } from '../src/core/sneshacks'
import { splitSnesFile } from '../src/core/snes'
import { snesHackSheet } from '../src/core/hacksheet'

// The SNES line hacks, as on the Genesis: the NLC line when no line is chosen (Match Viewer's patch), line changes
// Off plays Sc1, and the line names.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const has = (name: string) => existsSync(path(name))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const rom = (p: RomProject) => splitSnesFile(buildRom(p))!.rom
const hex = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
const withNames = (p: RomProject, names: string) => reopen({ ...p, bytes: withSnesLineNames(p.bytes, names) })

// The three builds Match Viewer made the NLC patch for: where its code went, its first bytes and its hooks there.
const BUILDS = [
  { name: 'NHL94.smc', room: 0xdfc00, off: 0xd937b, timeOut: 0xfb5c2, hook: '00fc9b', reads: [0xfae03, 0xfae21, 0xfd3c1], list: 0x56be },
  { name: 'nhl94snes_2026.sfc', room: 0x1ff000, off: 0xd938e, timeOut: 0xfb5e8, hook: '00f0bf', reads: [0xfae29, 0xfae47, 0xfd403], list: 0x56c6 },
  { name: 'nhl94snes_SA1.sfc', room: 0x1ff000, off: 0xd92c9, timeOut: 0xfb662, hook: '00f0bf', reads: [0xfaea3, 0xfaec1, 0xfd4d5], list: 0x586c },
].filter((build) => has(build.name))

describe.skipIf(BUILDS.length === 0)('the SNES NLC line when no line is chosen', () => {
  it.each(BUILDS)("matches Match Viewer's build at its place, in $name", (build) => {
    const original = rom(open(build.name))
    const places = snesNlcPlacesAt(original, build.room)!
    const out = original.slice()
    for (const place of places) out.set(place.hacked, place.at)
    // TimeOut's first bytes: rep #$30 / lda tmap / cmp tmap+2.
    expect(hex(out, build.room, 4)).toBe('c230ada6')
    expect(hex(out, build.timeOut, 3)).toBe(build.hook)
    // The readers read the copy, with an 8th name.
    for (const read of build.reads) expect(out[read]).toBe(build.room >> 15 | 0x80)
    expect(Buffer.from(out.subarray(build.room + 0x133 - 5, build.room + 0x133)).toString('latin1')).toBe('\u0005\u0000NLC')
  })

  it.each(BUILDS)('goes in and comes out, and is read back, in $name', (build) => {
    const p = open(build.name)
    expect(detectSnesHacks(p.bytes).choices.nlcDefault).toBe(false)
    const on = reopen(applySnesHacks(p, { nlcDefault: true }))
    expect(detectSnesHacks(on.bytes).choices.nlcDefault).toBe(true)
    expect(readSnesLineNames(on.bytes)).toBe('Sc1|Sc2|Chk|PP1|PP2|PK1|PK2|NLC')
    const off = applySnesHacks(on, { nlcDefault: false })
    expect(Buffer.compare(buildRom(off), buildRom(p))).toBe(0)
  })

  // The SA-1 60 fps league build has its linelist and readers elsewhere.
  it.skipIf(!has('SA1_60fps_league.smc'))('is not offered where the code is not as one of the three builds', () => {
    for (const name of ['SA1_60fps_league.smc']) {
      const state = detectSnesHacks(open(name).bytes)
      expect(state.notOffered?.nlcDefault).toMatch(/not offered/)
      expect(state.unknown).not.toContain('nlcDefault')
    }
  })
})

describe.skipIf(BUILDS.length === 0)('SNES line changes Off plays Sc1', () => {
  it.each(BUILDS)("turns LoadTeamLines' bne into bra, with or without the NLC line, in $name", (build) => {
    const p = open(build.name)
    expect(rom(p)[build.off]).toBe(0xd0)
    const on = reopen(applySnesHacks(p, { offPlaysSc1: true }))
    expect(rom(on)[build.off]).toBe(0x80)
    expect(detectSnesHacks(on.bytes).choices.offPlaysSc1).toBe(true)
    // With the NLC line too: its jsl in place of the lda.l, the bra after it still found.
    const both = reopen(applySnesHacks(on, { nlcDefault: true }))
    expect(detectSnesHacks(both.bytes).choices).toMatchObject({ offPlaysSc1: true, nlcDefault: true })
    const back = applySnesHacks(both, { offPlaysSc1: false, nlcDefault: false })
    expect(Buffer.compare(buildRom(back), buildRom(p))).toBe(0)
  })
})

describe.skipIf(BUILDS.length === 0)('SNES line names', () => {
  it.each(BUILDS)('names the lines in place, and in the NLC copy too, in $name', (build) => {
    const p = open(build.name)
    expect(readSnesLineNames(p.bytes)).toBe('Sc1|Sc2|Chk|PP1|PP2|PK1|PK2|NLC')
    const named = withNames(p, 'Ln1|Ln2|Chk|PP1|PP2|PK1|PK2|NLC')
    expect(Buffer.from(rom(named).subarray(build.list, build.list + 10)).toString('latin1')).toBe('\u0005\u0000Ln1\u0005\u0000Ln2')
    // The NLC line copies the names, and its own 8th can be named.
    const nlc = reopen(applySnesHacks(named, { nlcDefault: true }))
    expect(readSnesLineNames(nlc.bytes)).toBe('Ln1|Ln2|Chk|PP1|PP2|PK1|PK2|NLC')
    const renamed = withNames(nlc, 'A|B 2|Chk|PP1|PP2|PK1|PK2|Def')
    expect(readSnesLineNames(renamed.bytes)).toBe('A  |B 2|Chk|PP1|PP2|PK1|PK2|Def')
    expect(detectSnesHacks(renamed.bytes).choices.nlcDefault).toBe(true)
    expect(snesHackSheet(renamed.bytes, 'test').sections.flatMap((s) => s.items).find((item) => item.title === 'Line names')?.text).toMatch(/Def \(the NLC line\)/)
    // Without it again, the first seven stay.
    const out = reopen(applySnesHacks(renamed, { nlcDefault: false }))
    expect(readSnesLineNames(out.bytes)).toBe('A  |B 2|Chk|PP1|PP2|PK1|PK2|NLC')
  })

  it.each(BUILDS)('refuses names the font cannot show, in $name', (build) => {
    const p = open(build.name)
    expect(() => withSnesLineNames(p.bytes, 'S$1|Sc2|Chk|PP1|PP2|PK1|PK2|NLC')).toThrow(SnesHackError)
    expect(() => withSnesLineNames(p.bytes, 'Sc12|Sc2|Chk|PP1|PP2|PK1|PK2|NLC')).toThrow(SnesHackError)
    expect(() => withSnesLineNames(p.bytes, '|||||||NLC')).toThrow(SnesHackError)
  })
})
