import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkProject } from '../src/core/check'
import { readU32 } from '../src/core/bytes'
import { creditsBytes, pagesPointerAt, parseCredits } from '../src/core/credits'
import { buildRom, openRom } from '../src/core/rom'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hasRom = existsSync(path('nhl94.bin'))
const open = (name = 'nhl94.bin') => openRom(new Uint8Array(readFileSync(path(name))))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { league30Rom?: string; otherRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}

describe.skipIf(!hasRom)('the title screen credits', () => {
  it("are read from the original game's 934 bytes at $5776, and make the same bytes again", () => {
    const rom = open().bytes
    const credits = parseCredits(rom)!
    expect(credits.room).toBe(934)
    expect(credits.pages).toHaveLength(21)
    expect(credits.pages[0]).toEqual(['$ 1993 Electronic Arts', 'Licensed by', 'Sega Enterprises Ltd.'])
    expect(credits.pages[2]).toEqual(['Programmed by', 'Mark Lesser'])
    expect(Buffer.compare(Buffer.from(creditsBytes(credits.pages)), Buffer.from(rom.subarray(0x5776, 0x5776 + 934)))).toBe(0)
  })

  it('are read in every Genesis ROM on this computer that keeps them in place, and left as they are', () => {
    for (const name of [local.league30Rom, ...(local.otherRoms ?? [])].filter((n): n is string => !!n && existsSync(path(n)))) {
      const project = open(name)
      const credits = project.settings.credits
      // Not read only in the EVO builds, whose code is their own, and in IDL 5, whose credits are elsewhere.
      expect(!!credits, name).toBe(!name.includes('EVO') && name !== 'IDL5_v02.bin')
      if (!credits) continue
      expect(creditsBytes(credits.pages).length, name).toBeLessThanOrEqual(credits.room)
      expect(parseCredits(buildRom(project)), name).toEqual(credits)
    }
  })

  it('are written when changed, the rest of their room cleared, and refused when too long', () => {
    const project = open()
    const credits = project.settings.credits!
    const pages = [credits.pages[0], ['Edited by', 'The Commissioner'], ['']]
    const edited = openRom(buildRom({ ...project, settings: { ...project.settings, credits: { ...credits, pages } } }))
    expect(edited.settings.credits!.pages).toEqual(pages)
    const used = creditsBytes(pages).length
    expect(edited.bytes.subarray(0x5776 + used, 0x5776 + 934).every((byte) => byte === 0)).toBe(true)
    // The table after them is untouched.
    expect(Buffer.compare(Buffer.from(edited.bytes.subarray(0x5776 + 934, 0x5776 + 950)), Buffer.from(project.bytes.subarray(0x5776 + 934, 0x5776 + 950)))).toBe(0)

    const long = { ...project, settings: { ...project.settings, credits: { ...credits, pages: Array.from({ length: 60 }, () => ['A line of credits text']) } } }
    expect(checkProject(long).some((finding) => finding.level === 'problem' && finding.where === 'Title screen credits')).toBe(true)
    // Not written, so the ROM keeps the credits it had.
    expect(openRom(buildRom(long)).settings.credits!.pages).toEqual(credits.pages)

    // A line too long to read back (the review of 2026-12-22): refused too, though the room holds it. 64 letters do.
    const withLine = (line: string) => ({ ...project, settings: { ...project.settings, credits: { ...credits, pages: [credits.pages[0], [line]] } } })
    const longest = 'A'.repeat(64)
    expect(openRom(buildRom(withLine(longest))).settings.credits!.pages).toEqual([credits.pages[0], [longest]])
    const tooLong = withLine('A'.repeat(65))
    expect(checkProject(tooLong).some((finding) => finding.where === 'Title screen credits' && finding.message.includes('longer than 64'))).toBe(true)
    expect(openRom(buildRom(tooLong)).settings.credits!.pages).toEqual(credits.pages)
  })
})

describe.skipIf(!hasRom)('the player cards the team setup screen cycles through', () => {
  it("are read from the ROM's cmpi.w at $F8906: six in the original game, more in some league ROMs", async () => {
    const { setupCardCount } = await import('../src/core/photos')
    expect(setupCardCount(open().bytes)).toBe(6)
    if (local.league30Rom && existsSync(path(local.league30Rom))) expect(setupCardCount(open(local.league30Rom).bytes)).toBeGreaterThan(6)
    // Not the instruction: the original game's six.
    const other = open().bytes.slice()
    other[0xf8906] = 0
    expect(setupCardCount(other)).toBe(6)
  })
})

describe.skipIf(!hasRom)('the second credits pointer', () => {
  const pagesPointer = (rom: Uint8Array) => ((rom[0xff292] << 24) | (rom[0xff293] << 16) | (rom[0xff294] << 8) | rom[0xff295]) >>> 0

  it("is at $FF290 in the original game, just past the first page, and moves when the first page's length changes", () => {
    const project = open()
    expect(pagesPointer(project.bytes)).toBe(0x57b8)
    const credits = project.settings.credits!
    for (const first of [['NHL 94 League'], ['$ 1993 Electronic Arts', 'Licensed by', 'Sega Enterprises Ltd.', 'Edited for the league']]) {
      const pages = [first, ...credits.pages.slice(1, 5)]
      const bytes = buildRom({ ...project, settings: { ...project.settings, credits: { ...credits, pages } } })
      expect(pagesPointer(bytes)).toBe(0x5776 + creditsBytes([first]).length - 4)
      // What the game prints from there: the second page's first line.
      const at = pagesPointer(bytes)
      expect(String.fromCharCode(...bytes.subarray(at + 2, at + ((bytes[at] << 8) | bytes[at + 1])))).toBe(pages[1][0].padEnd(pages[1][0].length + (pages[1][0].length % 2), '\0'))
      expect(openRom(bytes).settings.credits!.pages).toEqual(pages)
    }
  })

  it('needs a page after the first and a line on every page', () => {
    const project = open()
    const credits = project.settings.credits!
    for (const pages of [[credits.pages[0]], [credits.pages[0], []]]) {
      const only = { ...project, settings: { ...project.settings, credits: { ...credits, pages } } }
      expect(checkProject(only).some((finding) => finding.where === 'Title screen credits' && finding.message.includes('page of credits after the first'))).toBe(true)
      expect(openRom(buildRom(only)).settings.credits!.pages).toEqual(credits.pages)
    }
  })

  it('keeps the whole room when the roster space expansion moves edited credits', async () => {
    const { expandTeamSpace, nextExpansion } = await import('../src/core/expand')
    const project = open()
    const credits = project.settings.credits!
    const pages = [['NHL 94 League'], ...credits.pages.slice(1)]
    const edited = openRom(buildRom({ ...project, settings: { ...project.settings, credits: { ...credits, pages } } }))
    expect(nextExpansion(edited)?.gain).toBe(934)
    const moved = openRom(buildRom(expandTeamSpace(edited)))
    expect(moved.settings.credits!.pages).toEqual(pages)
    const at = (moved.bytes[0xff226] << 24) | (moved.bytes[0xff227] << 16) | (moved.bytes[0xff228] << 8) | moved.bytes[0xff229]
    expect(pagesPointer(moved.bytes)).toBe(at + creditsBytes([pages[0]]).length - 4)
  })
})

describe.skipIf(!hasRom)('a ROM with added credits of its own, as Match Viewer\'s ROM Bot ROMs have', () => {
  // A jmp at $FF290 to code that shows its own pages, loads the game's second page and jumps back.
  const JUMP = [0x4e, 0xf9, 0x00, 0x10, 0x02, 0x22]
  const POINTER = 0x100222 + 8
  const added = () => {
    const rom = new Uint8Array(0x180000).fill(0xff)
    rom.set(open().bytes)
    rom.set(JUMP, 0xff290)
    rom.set([0x4e, 0x71, 0x4e, 0x71, 0x4e, 0x71, 0x22, 0x7c, 0x00, 0x00, 0x57, 0xb8, 0x4e, 0xf9, 0x00, 0x0f, 0xf2, 0x96], 0x100222)
    return openRom(rom)
  }

  it('has its second pointer followed, and its jump left alone, by edits and by the roster space expansion', async () => {
    const { expandTeamSpace, nextExpansion } = await import('../src/core/expand')
    const project = added()
    expect(pagesPointerAt(open().bytes)).toBe(0xff292)
    expect(pagesPointerAt(project.bytes)).toBe(POINTER)
    expect(Buffer.compare(Buffer.from(buildRom(project).subarray(0x200)), Buffer.from(project.bytes.subarray(0x200)))).toBe(0)
    const credits = project.settings.credits!
    const pages = [['NHL 94 League'], ...credits.pages.slice(1, 5)]
    const edited = openRom(buildRom({ ...project, settings: { ...project.settings, credits: { ...credits, pages } } }))
    expect(nextExpansion(edited)).toMatchObject({ step: 'introText', gain: 934 })
    const moved = openRom(buildRom(expandTeamSpace(edited)))
    for (const [{ bytes, settings }, first] of [[edited, 0x5776], [moved, readU32(moved.bytes, 0xff226)]] as const) {
      expect(settings.credits!.pages).toEqual(pages)
      expect(readU32(bytes, POINTER)).toBe(first + creditsBytes([pages[0]]).length - 4)
      expect(Array.from(bytes.subarray(0xff290, 0xff296))).toEqual(JUMP)
    }
    expect(readU32(moved.bytes, 0xff226)).toBeGreaterThan(0x100000)
  })

  it('is offered no such expansion where the pointer is not found', async () => {
    const { nextExpansion } = await import('../src/core/expand')
    const project = added()
    const bytes = project.bytes.slice()
    bytes.fill(0xff, 0x100222, 0x100240)
    expect(pagesPointerAt(bytes)).toBeNull()
    expect(nextExpansion({ ...project, bytes })).toBeNull()
  })
})

describe.skipIf(!hasRom)('a ROM an earlier NOSE4Web left with the second credits pointer behind', () => {
  it('is put right when it is built again, its credits kept', () => {
    const project = open()
    const credits = project.settings.credits!
    const pages = [['NHL 94 League'], ...credits.pages.slice(1)]
    const broken = buildRom({ ...project, settings: { ...project.settings, credits: { ...credits, pages } } })
    broken.set([0, 0, 0x57, 0xb8], 0xff292)
    const rebuilt = buildRom(openRom(broken))
    expect(Array.from(rebuilt.subarray(0xff292, 0xff296))).toEqual([0, 0, 0x57, 0x76 + creditsBytes([pages[0]]).length - 4])
    expect(openRom(rebuilt).settings.credits!.pages).toEqual(pages)
  })

  it('is told from a first page whose line carries more padding than the editor writes (as DPWM3 has)', () => {
    const project = open()
    const credits = project.settings.credits!
    const pages = [['NHL 94 League'], ...credits.pages.slice(1)]
    const built = buildRom({ ...project, settings: { ...project.settings, credits: { ...credits, pages } } })
    // The first line, "NHL 94 League" with one 0 after it, given four more: the rest moved on 4, the pointer with it.
    const line = 0x5776
    expect(Array.from(built.subarray(line, line + 2))).toEqual([0, 16])
    const padded = built.slice()
    padded.set(built.subarray(line + 16, 0x5776 + 900), line + 20)
    padded.set([0, 0, 0, 0], line + 16)
    padded[line + 1] = 20
    const second = 0x5776 + 20 + 4
    padded.set([0, 0, 0x57, second & 0xff], 0xff292)
    expect(openRom(padded).settings.credits!.pages).toEqual(pages)
    // Nothing to put right: rebuilt unedited, the pointer stays where the ROM's own first page ends.
    const rebuilt = buildRom(openRom(padded))
    expect(Array.from(rebuilt.subarray(0xff292, 0xff296))).toEqual([0, 0, 0x57, second & 0xff])
  })
})
