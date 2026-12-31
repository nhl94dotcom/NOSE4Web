import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, NO_HACKS } from '../src/core/hacks'
import { cannotSave, codeMoved, MovedCodeError } from '../src/core/movedcode'
import { buildPatch, buildRom, openRom } from '../src/core/rom'

// ROMs whose code is not where the original has it (src/core/movedcode.ts): opened, never saved.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const read = (name: string) => new Uint8Array(readFileSync(path(name)))
// The end of the first 1 MB `by` bytes later, as in Match Viewer's own ROMs (50) and the speed-up built alone (6).
function moved(rom: Uint8Array, by: number): Uint8Array {
  const out = rom.slice()
  out.copyWithin(0xf8168 + by, 0xf8168, 0x100000 - by)
  return out
}

describe.skipIf(!existsSync(path('nhl94.bin')))('a ROM with its code moved', () => {
  it('is opened but not saved, as a ROM or as a patch', () => {
    // With the self-check off, as its call would still go to the old place.
    const { bytes } = openRom(read('nhl94.bin'))
    for (const by of [6, 50, 100]) {
      const project = openRom(moved(bytes, by))
      expect(project.teams).toHaveLength(28)
      expect(cannotSave(project.source, project.game)).toContain("built from the game's source code")
      expect(() => buildRom(project)).toThrow(MovedCodeError)
      expect(() => buildPatch(project)).toThrow(MovedCodeError)
    }
  })

  it('points to the ROM bot option where it has the bot', () => {
    const bot = applyHacks(openRom(read('nhl94.bin')), { ...NO_HACKS, romBot: 'expert' })
    // With the bot and nothing moved, it is saved: whatever the version, as a later one of Match Viewer's own may be.
    const own = bot.bytes.slice()
    own[Buffer.from(own).indexOf('ROMBOT94') + 8] &= 0x7f
    for (const rom of [bot.bytes, own]) expect(cannotSave(rom, bot.game)).toBeNull()
    expect(cannotSave(moved(own, 50), bot.game)).toContain('turn on ROM bot on the Hacks page')
  })
})

describe('the ROMs that can be saved', () => {
  it('are none of them taken for one with its code moved', () => {
    expect(codeMoved(new Uint8Array(0x100000))).toBe(false)
    for (const name of ['nhl94.bin', 'CDL_Season_12.bin', 'NHL 94 - 34 Team by slapshot67 v1.0.bin', 'NHL 94 [h] EVO v0.4.0 - 2026 10 28.bin', 'NHL95/W18.bin']) {
      if (existsSync(path(name))) expect([name, codeMoved(read(name))]).toEqual([name, false])
    }
  })
})
