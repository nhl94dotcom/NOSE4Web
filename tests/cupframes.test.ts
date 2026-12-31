import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { clockwiseState } from '../src/core/clockwise'
import { compareProjects } from '../src/core/compare'
import { applyHacks, detectHacks } from '../src/core/hacks'
import { cupFramesBytes, readCupFrames, withCupFramesImage, withOriginalCupFrames } from '../src/core/cupframes'
import { pictureToImage } from '../src/core/graphics'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { openRom } from '../src/core/rom'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name = 'nhl94.bin') => openRom(new Uint8Array(readFileSync(path(name))))
const SPRITE_TILES = 0x5de84
const TILE = 32
const tileAt = (n: number) => SPRITE_TILES + n * TILE

describe.skipIf(!existsSync(path('nhl94.bin')))('the cup in the game', () => {
  it('shows the 8 frames, and an unchanged export changes nothing', () => {
    const project = open()
    const frames = readCupFrames(project, 0)!
    expect(frames.original).toBe(true)
    expect(frames.picture.width % 8).toBe(0)
    // Each frame has the cup (ice colours, line 0) and the player (team colours, line 2).
    const width = frames.picture.width / 8
    for (let cell = 0; cell < 8; cell++) {
      const lines = new Set<number>()
      frames.picture.pixels.forEach((p, i) => {
        if (p && Math.floor((i % frames.picture.width) / width) === cell) lines.add(p >> 4)
      })
      expect(lines.has(0) && lines.has(2)).toBe(true)
    }
    const rgba = pictureToImage(frames.picture, frames.palette)
    const made = withCupFramesImage(project, rgba, frames.picture.width, frames.picture.height, frames.palette)
    expect(made.changed).toBe(0)
    expect(made.project).toBe(project)
    expect(() => withCupFramesImage(project, rgba, frames.picture.width + 1, frames.picture.height, frames.palette)).toThrow(/must be/)
  })

  it('writes changed pixels into the tiles shown there, keeps the originals and puts them back', () => {
    const project = open()
    const frames = readCupFrames(project, 0)!
    const rgba = pictureToImage(frames.picture, frames.palette)
    // Every cup pixel of the first frame in ice colour 15's colour, or another where it already is.
    const width = frames.picture.width / 8
    const target = frames.palette.slice(1, 16).findIndex((c, i) => frames.palette.slice(1, 16).indexOf(c) === i && c !== frames.palette[1]) + 1
    let painted = 0
    frames.picture.pixels.forEach((p, i) => {
      if (p > 0 && p < 16 && i % frames.picture.width < width && p !== target) {
        const [r, g, b] = Array.from(pictureToImage({ width: 1, height: 1, pixels: Uint8Array.of(target) }, frames.palette).slice(0, 3))
        rgba.set([r, g, b, 255], i * 4)
        painted++
      }
    })
    expect(painted).toBeGreaterThan(0)
    const made = withCupFramesImage(project, rgba, frames.picture.width, frames.picture.height, frames.palette)
    expect(made.changed).toBe(painted)
    expect(made.missed).toBe(0)
    const after = readCupFrames(made.project, 0)!
    expect(after.original).toBe(false)
    frames.picture.pixels.forEach((p, i) => {
      if (p > 0 && p < 16 && i % frames.picture.width < width) expect(frames.palette[after.picture.pixels[i]]).toBe(frames.palette[target])
    })
    // Only the cup frames' tiles changed, and the room the originals are kept in.
    const kept = cupFramesBytes(made.project.bytes)!
    expect(kept.length).toBe(81 * TILE)
    const changedAt: number[] = []
    for (let i = 0; i < project.bytes.length; i++) if (project.bytes[i] !== made.project.bytes[i]) changedAt.push(i)
    const isTile = (i: number) => i >= tileAt(2134) && i < tileAt(2216)
    expect(changedAt.filter(isTile).length).toBeGreaterThan(0)
    expect(changedAt.filter((i) => !isTile(i) && i < 0xffac0)).toEqual([])
    expect(changedAt.filter((i) => i >= tileAt(2209) && i < tileAt(2210))).toEqual([])
    // A second import keeps the same room.
    const again = withCupFramesImage(made.project, pictureToImage(readCupFrames(project, 0)!.picture, frames.palette), frames.picture.width, frames.picture.height, frames.palette)
    expect(readCupFrames(again.project, 0)!.original).toBe(false)
    expect(again.project.bytes.length).toBe(made.project.bytes.length)
    // Put back: the ROM as it was.
    const back = withOriginalCupFrames(made.project)
    expect(readCupFrames(back, 0)!.original).toBe(true)
    expect(Buffer.compare(back.bytes.subarray(0, project.bytes.length), project.bytes)).toBe(0)
  })

  it("keeps Clockwise's sprite edit on when the frames are put back after it went in", () => {
    const project = open()
    const frames = readCupFrames(project, 0)!
    const rgba = pictureToImage(frames.picture, frames.palette)
    // One cup pixel of the first frame changed, away from Clockwise's two records in these tiles.
    const i = frames.picture.pixels.findIndex((p, n) => p > 0 && p < 16 && n % frames.picture.width < frames.picture.width / 8)
    const other = frames.palette.findIndex((c, n) => n > 0 && n < 16 && c !== frames.palette[frames.picture.pixels[i]])
    rgba.set([...Array.from(pictureToImage({ width: 1, height: 1, pixels: Uint8Array.of(other) }, frames.palette).slice(0, 3)), 255], i * 4)
    const made = withCupFramesImage(project, rgba, frames.picture.width, frames.picture.height, frames.palette).project
    const choices = detectHacks(made.bytes).choices
    const clockwise = applyHacks(made, { ...choices, clockwiseSprites: true })
    expect(clockwiseState(clockwise.bytes)).toBe(true)
    const back = withOriginalCupFrames(clockwise)
    expect(readCupFrames(back, 0)!.original).toBe(true)
    expect(clockwiseState(back.bytes)).toBe(true)
    // And the same as Clockwise put into the original ROM.
    const plain = applyHacks(project, { ...detectHacks(project.bytes).choices, clockwiseSprites: true })
    expect(Buffer.compare(back.bytes.subarray(0, plain.bytes.length), plain.bytes)).toBe(0)
  })

  it('erases a pixel in every piece under it, and leaves pixels outside the squares', () => {
    const project = open()
    const frames = readCupFrames(project, 0)!
    const rgba = pictureToImage(frames.picture, frames.palette)
    const first = frames.picture.pixels.findIndex((p) => p !== 0)
    rgba[first * 4 + 3] = 0
    // A corner of the picture no piece covers, painted.
    const corner = frames.picture.pixels.findIndex((p, i) => p === 0 && i % frames.picture.width === frames.picture.width - 1)
    rgba.set([255, 255, 255, 255], corner * 4)
    const made = withCupFramesImage(project, rgba, frames.picture.width, frames.picture.height, frames.palette)
    expect(made.changed).toBe(2)
    expect(made.missed).toBe(1)
    expect(readCupFrames(made.project, 0)!.picture.pixels[first]).toBe(0)
  })

  it('keeps the frames in a project file, and Compare names them', () => {
    const project = open()
    const frames = readCupFrames(project, 0)!
    const rgba = pictureToImage(frames.picture, frames.palette)
    rgba[frames.picture.pixels.findIndex((p) => p !== 0) * 4 + 3] = 0
    const edited = withCupFramesImage(project, rgba, frames.picture.width, frames.picture.height, frames.palette).project
    const text = saveProjectFile(edited, project, 'test')
    const reopened = openProjectFile(open(), text).project
    expect(Buffer.compare(cupFramesBytes(reopened.bytes)!, cupFramesBytes(edited.bytes)!)).toBe(0)
    const restored = openProjectFile(edited, saveProjectFile(withOriginalCupFrames(edited), edited, 'test')).project
    expect(readCupFrames(restored, 0)!.original).toBe(true)
    const said = (a: typeof project, b: typeof project) => compareProjects(a, b).find((d) => d.heading === 'Stanley Cup screen')?.changes
    expect(said(project, edited)).toEqual(['A cup in the game of its own.'])
    expect(said(edited, project)).toEqual(["The original game's cup in the game again."])
  })

  it('reads the frames of league ROMs, and an unchanged export changes nothing', () => {
    for (const name of ['CDL_Season_12.bin', 'GDL_Season4.bin', 'nhl94capitalism2.bin', 'NHL2008.bin', 'IDL5_v02.bin', 'RGDL_S01_FINAL.bin']) {
      if (!existsSync(path(name))) continue
      const project = open(name)
      const frames = readCupFrames(project, 0)
      if (!frames) throw new Error(`${name}: no frames`)
      const made = withCupFramesImage(project, pictureToImage(frames.picture, frames.palette), frames.picture.width, frames.picture.height, frames.palette)
      expect([name, made.changed]).toEqual([name, 0])
    }
  })
})
