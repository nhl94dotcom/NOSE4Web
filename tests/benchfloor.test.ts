import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { drawGenesisRink, importGenesisRink, readBenchFloor, readGenesisRink, sharedTeamColours, withBenchesFrom, withBenchFloor } from '../src/core/genesisrink'
import { colorRgb } from '../src/core/color'
import { pictureToImage } from '../src/core/graphics'
import { readGreyFloor } from '../src/core/greyfloor'
import { openRom } from '../src/core/rom'

const readBenchFloorColour = (rom: Uint8Array) => readGreyFloor({ game: openRom(rom).game, bytes: rom })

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
  // And a penalty box (columns 42-43, rows 38-40), which the copy brings back too.
  for (let y = 38 * 8; y < 41 * 8; y++) for (let x = 336; x < 352; x++) px[y * 384 + x] = 6
  const painted = importGenesisRink(p.bytes, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: px }, palette), width: 384, height: 680 }, palette, true).rom
  expect(readBenchFloor({ ...p, bytes: painted }, p.bytes)).toBeNull()
  // Benches only: the painted penalty box stays painted.
  const benchesOnly = withBenchesFrom(painted, p.bytes, palette)
  const only = drawGenesisRink(benchesOnly[benchesOnly.length - 1].rom, undefined, undefined, 'play')!.picture
  expect(only.pixels[(38 * 8 + 3) * 384 + 340]).toBe(6)
  expect(only.pixels[(35 * 8 + 3) * 384 + 40]).toBe(drawGenesisRink(p.bytes, undefined, undefined, 'play')!.picture.pixels[(35 * 8 + 3) * 384 + 40])
  const results = withBenchesFrom(painted, p.bytes, palette, true)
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

// A picture drawn on another ROM's export (the original game's, often) shows the benches and penalty boxes in that
// ROM's team colours (a league user, 2026-11-29: the league's penalty boxes and benches lost to such a picture). Here
// the picture is the rink in two teams' colours, put in while the page draws the teams in two others': the team
// squares are read as unchanged, and stay exactly as they are.
it.skipIf(!existsSync(path('nhl94.bin')))("keeps the team squares of a picture made in another ROM's team colours", () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  for (const view of ['play', 'reverse'] as const) {
    const made = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!
    const madeIn = [...p.rinkPalette.slice(0, 32), ...made.palette.slice(32)]
    const page = drawGenesisRink(p.bytes, p.teams[5].palette.slice(0, 16), p.teams[9].palette.slice(16, 32), view)!
    const pageColours = [...p.rinkPalette.slice(0, 32), ...page.palette.slice(32)]
    const rgba = pictureToImage({ width: 384, height: 680, pixels: made.picture.pixels.slice(0, 384 * 680) }, madeIn)
    const r = importGenesisRink(p.bytes, view, { rgba, width: 384, height: 680 }, pageColours, true, undefined, { shared: sharedTeamColours(p.teams) })
    expect(r.movedToRink).toEqual([])
    const after = drawGenesisRink(r.rom, p.teams[5].palette.slice(0, 16), p.teams[9].palette.slice(16, 32), view)!
    let differ = 0
    for (let i = 0; i < 384 * 680; i++) if (page.picture.pixels[i] !== after.picture.pixels[i]) differ++
    expect(differ).toBe(0)
  }
})

// One colour of a team line repainted all over (every home shadow, every home box seat) is a repaint, not a picture
// from another ROM: it goes in (the review of 2026-11-29 found it undone, without a word).
it.skipIf(!existsSync(path('nhl94.bin')))('puts in one team colour repainted all over', () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
  for (const target of [32 + 2, 32 + 14]) {
    const px = d.picture.pixels.slice(0, 384 * 680)
    let painted = 0
    for (let i = 0; i < px.length; i++) {
      if (px[i] === target) {
        px[i] = 6
        painted++
      }
    }
    expect(painted).toBeGreaterThan(100)
    const r = importGenesisRink(p.bytes, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: px }, palette), width: 384, height: 680 }, palette, true)
    const after = drawGenesisRink(r.rom, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
    let shown = 0
    for (let i = 0; i < px.length; i++) if (d.picture.pixels[i] === target && after.picture.pixels[i] === 6) shown++
    expect(shown).toBe(painted)
  }
})

// Keep this ROM's benches and penalty boxes: where a picture shows them as the original game has them (another ROM's
// export), this ROM's stay; boxes or benches drawn otherwise go in, ticked or not (a league user's grey penalty boxes
// put back clear, 2026-11-30).
it.skipIf(!existsSync(path('nhl94.bin')))('keeps the benches and penalty boxes when asked, but not ones drawn anew', () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  for (const view of ['play', 'reverse'] as const) {
    const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!
    const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
    const px = d.picture.pixels.slice(0, 384 * 680)
    // A penalty box (play columns 42-43, reverse 4-5, rows 38-40) painted grey, a bench's floor (its see-through
    // pixels, rows 47-57: row 58 is in the rink's lines) grey, and the ice.
    const box = view === 'play' ? 336 : 32
    const bench = view === 'play' ? 32 : 336
    const spots: number[][] = []
    for (let y = 38 * 8; y < 41 * 8; y++) for (let x = box; x < box + 16; x++) px[y * 384 + x] = 6
    spots.push([box + 3, 38 * 8 + 3])
    const words = readGenesisRink(p.bytes, view)!.words
    for (let y = 47 * 8; y < 58 * 8; y++) {
      for (let x = bench; x < bench + 16; x++) {
        // Only the squares in the teams' lines (a few edge squares are the rink's, their colours its own).
        if (px[y * 384 + x] !== 0 || ((words[(y >> 3) * 48 + (x >> 3)] >> 13) & 3) < 2) continue
        px[y * 384 + x] = 6
        spots.push([x, y])
      }
    }
    expect(spots.length).toBeGreaterThan(20)
    for (let y = 100; y < 108; y++) for (let x = 192; x < 200; x++) px[y * 384 + x] = 6
    const image = { rgba: pictureToImage({ width: 384, height: 680, pixels: px }, palette), width: 384, height: 680 }
    // Drawn anew: in, tick box or not.
    const league = importGenesisRink(p.bytes, view, image, palette, true, undefined, { hold: true }).rom
    const drawnIn = drawGenesisRink(league, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!
    // (Grey, or a square moved to the rink's lines its nearest there: never see-through as it was.)
    const grey = colorRgb(palette[6])
    const greyish = (c: number) => c !== 0 && colorRgb(palette[c]).every((v, i) => Math.abs(v - grey[i]) <= 40)
    const wrong = spots.filter(([x, y]) => !greyish(drawnIn.picture.pixels[y * 384 + x]))
    expect(wrong.map(([x, y]) => `${x},${y}:${drawnIn.picture.pixels[y * 384 + x]}`).slice(0, 12)).toEqual([])
    expect(drawnIn.picture.pixels[103 * 384 + 195]).toBe(6)
    // That league ROM, given the original game's picture (its export) with the ice repainted: its grey boxes stay when
    // ticked, the original's go in when not.
    const plain = d.picture.pixels.slice(0, 384 * 680)
    for (let y = 100; y < 108; y++) for (let x = 192; x < 200; x++) plain[y * 384 + x] = 6
    const original = { rgba: pictureToImage({ width: 384, height: 680, pixels: plain }, palette), width: 384, height: 680 }
    const held = drawGenesisRink(importGenesisRink(league, view, original, palette, true, undefined, { hold: true }).rom, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!
    const free = drawGenesisRink(importGenesisRink(league, view, original, palette, true).rom, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!
    for (const [x, y] of spots) {
      expect(held.picture.pixels[y * 384 + x]).toBe(drawnIn.picture.pixels[y * 384 + x])
      // (The original's, as near as the squares' lines now have it: no longer the league's grey.)
      expect(free.picture.pixels[y * 384 + x]).not.toBe(drawnIn.picture.pixels[y * 384 + x])
    }
    expect(held.picture.pixels[103 * 384 + 195]).toBe(6)
  }
})

// A picture with the benches' floor painted in a rink colour no team has: the squares stay the ROM's (the players in
// their team colours) and the colour becomes the benches' floor; a stroke in Edit the rink is drawn as it is (a league
// user's grey floor came back a shade off, 2026-11-30).
it.skipIf(!existsSync(path('nhl94.bin')))('takes a painted bench floor as the benches’ floor', () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  for (const view of ['play', 'reverse'] as const) {
    const d = drawGenesisRink(p.bytes, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!
    const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
    const px = d.picture.pixels.slice(0, 384 * 680)
    const bench = view === 'play' ? 32 : 336
    let painted = 0
    for (const [a, z] of [
      [30, 41],
      [47, 58],
    ]) {
      for (let y = a * 8; y < (z + 1) * 8; y++) {
        for (let x = bench; x < bench + 16; x++) {
          if (px[y * 384 + x] !== 0) continue
          px[y * 384 + x] = 6
          painted++
        }
      }
    }
    expect(painted).toBeGreaterThan(100)
    const image = { rgba: pictureToImage({ width: 384, height: 680, pixels: px }, palette), width: 384, height: 680 }
    const shared = sharedTeamColours(p.teams)
    const result = importGenesisRink(p.bytes, view, image, palette, true, undefined, { hold: true, shared, floor: true })
    expect(result.floor).toBe(6)
    expect(result.movedToRink).toEqual([])
    expect(readBenchFloorColour(result.rom)).toBe(6)
    // The benches as the ROM has them, colour number for colour number.
    const after = drawGenesisRink(result.rom, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), view)!.picture
    for (let y = 30 * 8; y < 59 * 8; y++) for (let x = bench; x < bench + 16; x++) expect(after.pixels[y * 384 + x]).toBe(d.picture.pixels[y * 384 + x])
    // Without `floor` (a stroke), no floor.
    expect(importGenesisRink(p.bytes, view, image, palette, true, undefined, { hold: true, shared }).floor).toBeUndefined()
    // One stray pixel on the floor is not a painted floor (the review of 2026-11-30).
    const stray = d.picture.pixels.slice(0, 384 * 680)
    const spot = [...Array(12 * 8).keys()].map((k) => (32 * 8 + k) * 384 + bench + 3).find((i) => stray[i] === 0)!
    stray[spot] = 6
    const strayImage = { rgba: pictureToImage({ width: 384, height: 680, pixels: stray }, palette), width: 384, height: 680 }
    expect(importGenesisRink(p.bytes, view, strayImage, palette, true, undefined, { hold: true, shared, floor: true }).floor).toBeUndefined()
  }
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
