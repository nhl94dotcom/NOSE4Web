import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { drawGenesisRink, importGenesisRink, readBenchFloor, sharedTeamColours, withBenchesFrom, withBenchFloor } from '../src/core/genesisrink'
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

// A league user painted the floor in front of the bench players and saw it change with the teams (2026-11-29): a bench
// square the picture changes moves to the rink's colours; the others keep the teams'.
it.skipIf(!existsSync(path('nhl94.bin')))("puts a painted bench square in the rink's colours", () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
  const px = d.picture.pixels.slice(0, 384 * 680)
  // The home bench's column 5, row 50: its bottom two pixel rows in rink colour 5.
  for (let y = 50 * 8 + 6; y < 50 * 8 + 8; y++) for (let x = 40; x < 48; x++) px[y * 384 + x] = 5
  const shared = sharedTeamColours(p.teams)
  expect(shared).toEqual([1, 2, 6, 7, 14, 15])
  const imported = importGenesisRink(p.bytes, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: px }, palette), width: 384, height: 680 }, palette, true, undefined, { shared })
  const rom = imported.rom
  expect(imported.movedToRink).toEqual([{ x: 40, y: 400 }])
  const after = drawGenesisRink(rom, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  for (let y = 50 * 8 + 6; y < 50 * 8 + 8; y++) for (let x = 40; x < 48; x++) expect(after.picture.pixels[y * 384 + x]).toBe(5)
  // The cell is on a rink line now; the bench squares not painted stay on the teams'.
  expect(after.picture.pixels[(50 * 8 + 1) * 384 + 40] >> 4).toBeLessThan(2)
  // Painted only in a colour every team shares (team colour 6, $88C): the square keeps its team line and its players.
  const px2 = d.picture.pixels.slice(0, 384 * 680)
  for (let y = 50 * 8 + 6; y < 50 * 8 + 8; y++) for (let x = 40; x < 48; x++) px2[y * 384 + x] = 32 + 6
  const kept = importGenesisRink(p.bytes, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: px2 }, palette), width: 384, height: 680 }, palette, true, undefined, { shared })
  expect(kept.movedToRink).toEqual([])
  const keptDrawn = drawGenesisRink(kept.rom, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  for (let y = 50 * 8; y < 50 * 8 + 8; y++) for (let x = 40; x < 48; x++) expect(keptDrawn.picture.pixels[y * 384 + x]).toBe(px2[y * 384 + x])
  for (const row of [49, 51, 55]) for (const col of [4, 5]) expect([...Array(64).keys()].some((i) => after.picture.pixels[(row * 8 + (i >> 3)) * 384 + col * 8 + (i & 7)] >> 4 >= 2)).toBe(true)
  // An import of the rink unchanged keeps every bench square on the teams' lines.
  const same = importGenesisRink(p.bytes, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: d.picture.pixels.slice(0, 384 * 680) }, palette), width: 384, height: 680 }, palette).rom
  expect(readBenchFloor({ ...p, bytes: same }, p.bytes)?.colour).toBe(2)
})

// A league user imported their rink, and a copy flipped left to right as the reverse angle's (2026-11-29): the
// reverse rink has the benches the other way round (home on line 2 at the top), so the flipped picture shows each
// bench in the other team's colours. The bench squares keep their team lines and their players' colour numbers.
it.skipIf(!existsSync(path('nhl94.bin')))("takes a play rink picture flipped for the reverse angle, benches and all", () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
  const flipped = new Uint8Array(384 * 680)
  for (let y = 0; y < 680; y++) for (let x = 0; x < 384; x++) flipped[y * 384 + x] = d.picture.pixels[y * 384 + 383 - x]
  const r = importGenesisRink(p.bytes, 'reverse', { rgba: pictureToImage({ width: 384, height: 680, pixels: flipped }, palette), width: 384, height: 680 }, palette, true, undefined, { shared: sharedTeamColours(p.teams) })
  expect(r.movedToRink).toEqual([])
  const before = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'reverse')!
  const after = drawGenesisRink(r.rom, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'reverse')!
  let checked = 0
  for (const [from, to] of [
    [30, 41],
    [47, 58],
  ]) {
    for (let y = from * 8; y < to * 8 + 8; y++) {
      for (let x = 42 * 8; x < 44 * 8; x++) {
        const i = y * 384 + x
        // On the reverse rink's own team line, with the flipped play rink's colour numbers.
        if (before.picture.pixels[i] >> 4 >= 2) expect(after.picture.pixels[i] >> 4).toBe(before.picture.pixels[i] >> 4)
        expect(after.picture.pixels[i] & 15).toBe(flipped[i] & 15)
        checked++
      }
    }
  }
  expect(checked).toBeGreaterThan(1000)
})

// A picture made elsewhere, its colours a little off the Genesis's: the bench squares stay as they are (the review of
// 2026-11-29: every one moved to the rink's colours).
it.skipIf(!existsSync(path('nhl94.bin')))('keeps the benches of a picture whose colours are a little off', () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
  const rgba = pictureToImage({ width: 384, height: 680, pixels: d.picture.pixels.slice(0, 384 * 680) }, palette)
  for (let i = 0; i < rgba.length; i += 4) for (let k = 0; k < 3; k++) rgba[i + k] = rgba[i + k] + (((i >> 2) + k) % 3 === 0 ? 12 : -12)
  const r = importGenesisRink(p.bytes, 'play', { rgba, width: 384, height: 680 }, palette, true, undefined, { shared: sharedTeamColours(p.teams) })
  expect(r.movedToRink).toEqual([])
  expect(readBenchFloor({ ...p, bytes: r.rom }, p.bytes)?.colour).toBe(2)
})

// A league user's benches painted over, and the original game's picture no longer fitting their edited teams
// (2026-11-29): the benches copied from the original game, by colour number and line, are the original's again.
it.skipIf(!existsSync(path('nhl94.bin')))("copies the benches back from the original game's ROM", () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
  const px = d.picture.pixels.slice(0, 384 * 680)
  for (let y = 33 * 8; y < 41 * 8; y++) for (let x = 32; x < 48; x++) px[y * 384 + x] = 5
  const painted = importGenesisRink(p.bytes, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: px }, palette), width: 384, height: 680 }, palette, true).rom
  expect(readBenchFloor({ ...p, bytes: painted }, p.bytes)).toBeNull()
  const results = withBenchesFrom(painted, p.bytes, palette)
  const back = results[results.length - 1].rom
  for (const view of ['play', 'reverse'] as const) {
    const [a, b] = [drawGenesisRink(p.bytes, p.teams[3].palette.slice(0, 16), p.teams[7].palette.slice(16, 32), view)!, drawGenesisRink(back, p.teams[3].palette.slice(0, 16), p.teams[7].palette.slice(16, 32), view)!]
    let differ = 0
    for (let i = 0; i < 384 * 680; i++) if (a.picture.pixels[i] !== b.picture.pixels[i]) differ++
    expect(differ).toBe(0)
  }
  // And the shadows can be chosen again.
  expect(readBenchFloor({ ...p, bytes: back }, p.bytes)?.colour).toBe(2)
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
