import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { drawGenesisRink, importGenesisRink, readBenchFloor, withBenchFloor } from '../src/core/genesisrink'
import { pictureToImage } from '../src/core/graphics'
import { openRom } from '../src/core/rom'

// The benches' floor colour (NHL 94): colour 2 of the team lines in the bench squares, which Match Viewer found to be the
// floor only (2026-11-28), changed to a colour every team has the same.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))

it.skipIf(!existsSync(path('nhl94.bin')))('changes only the floor of both benches, on both rinks, and back', () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const floor = readBenchFloor(p, p.bytes)!
  expect(floor.colour).toBe(2)
  expect(floor.odd).toEqual([])
  // Colours every team has the same, home and away, in the original game (Match Viewer: 1, 2, 6, 7, 14, 15; 0 is the
  // backdrop, never offered).
  expect(floor.choices.map((c) => c.colour)).toEqual([1, 2, 6, 7, 14, 15])

  const grey = withBenchFloor(p.bytes, p.bytes, 1)
  expect(readBenchFloor({ ...p, bytes: grey }, p.bytes)!.colour).toBe(1)
  for (const view of ['play', 'reverse'] as const) {
    const [a, b] = [drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!, drawGenesisRink(grey, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!]
    let changed = 0
    for (let i = 0; i < a.picture.pixels.length; i++) {
      if (a.picture.pixels[i] === b.picture.pixels[i]) continue
      changed++
      // Only the floor: colour 2 of a team line before, colour 1 of it now, in the bench columns.
      expect(a.picture.pixels[i] & 15).toBe(2)
      expect(b.picture.pixels[i] & 15).toBe(1)
      expect(a.picture.pixels[i] >> 4).toBeGreaterThanOrEqual(2)
    }
    expect(changed).toBeGreaterThan(200)
  }
  // After an import (which repacks the tiles), still offered and still only the shadows.
  const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
  const picture = { width: 384, height: 680, pixels: d.picture.pixels.slice(0, 384 * 680) }
  const imported = importGenesisRink(p.bytes, 'play', { rgba: pictureToImage(picture, palette), width: 384, height: 680 }, palette).rom
  expect(readBenchFloor({ ...p, bytes: imported }, p.bytes)?.colour).toBe(2)
  const afterImport = withBenchFloor(imported, p.bytes, 1)
  expect(readBenchFloor({ ...p, bytes: afterImport }, p.bytes)?.colour).toBe(1)
  // Changed again and back to the game's own: the ROM as it was.
  const back = withBenchFloor(withBenchFloor(grey, p.bytes, 14), p.bytes, 2)
  expect(Buffer.compare(Buffer.from(back), Buffer.from(p.bytes))).toBe(0)
})

it.skipIf(!existsSync(path('IDL5_v02.bin')))("names a team whose own colour gives the floor another", () => {
  const p = openRom(new Uint8Array(readFileSync(path('IDL5_v02.bin'))))
  const floor = readBenchFloor(p, p.bytes)!
  expect(floor.colour).toBe(2)
  expect(floor.odd).toContain(0)
})

it.skipIf(!existsSync(path('NHL 94 [h] EVO v0.4.0 - 2026 10 28.bin')))('is not offered where bench tiles show elsewhere too (EVO)', () => {
  const p = openRom(new Uint8Array(readFileSync(path('NHL 94 [h] EVO v0.4.0 - 2026 10 28.bin'))))
  expect(readBenchFloor(p, p.bytes)).toBeNull()
})

it.skipIf(!existsSync(path('NHL95/NHL_95.bin')))("is not offered on NHL '95", () => {
  const p = openRom(new Uint8Array(readFileSync(path('NHL95/NHL_95.bin'))))
  expect(readBenchFloor(p, p.bytes)).toBeNull()
})
