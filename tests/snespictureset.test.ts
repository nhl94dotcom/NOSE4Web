import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SNES_COLORS } from '../src/core/color'
import { pictureToImage } from '../src/core/graphics'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { currentSnesPicture, identifySnesPictureFile, importSnesPictureSet, snesPictureKinds, snesPictureSet } from '../src/core/snespictureset'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))

// The set as image files, as an export and an image editor would give them back.
const asFiles = (project: RomProject) =>
  snesPictureSet(project).map((entry) => ({ name: entry.name, rgba: pictureToImage(entry.picture, entry.palette, SNES_COLORS), width: entry.picture.width, height: entry.picture.height }))
const look = (project: RomProject, team: number, kind: 'logo' | 'centreIce' | 'scoreLogo') => {
  const p = currentSnesPicture(project, team, kind)!
  return Array.from(pictureToImage(p.picture, p.palette, SNES_COLORS))
}

it('reads the picture file names', () => {
  expect(identifySnesPictureFile('02_Boston_Bruins_logo.png')).toEqual({ team: 1, name: 'Boston_Bruins', kind: 'logo' })
  expect(identifySnesPictureFile('x/02_Boston_Bruins_score_logo.png')).toEqual({ team: 1, name: 'Boston_Bruins', kind: 'scoreLogo' })
  expect(identifySnesPictureFile('12_Montreal_Canadiens_centre_ice.png')?.kind).toBe('centreIce')
  expect(identifySnesPictureFile('03_logo.png')).toEqual({ team: 2, name: '', kind: 'logo' })
  expect(identifySnesPictureFile('03_Buffalo_menu_banner.png')).toBe(null)
})

describe.skipIf(!existsSync(path('NHL94.smc')))('SNES picture files', () => {
  it('exports every team logo and centre ice logo, and an unchanged set changes nothing', () => {
    const project = open('NHL94.smc')
    expect(snesPictureKinds(project)).toEqual(['logo', 'centreIce'])
    const files = asFiles(project)
    expect(files.filter((f) => f.name.endsWith('_logo.png')).length).toBe(project.teams.length)
    expect(files.filter((f) => f.name.endsWith('_centre_ice.png')).length).toBeGreaterThan(0)
    const result = importSnesPictureSet(project, files)
    expect(result.problems).toEqual([])
    expect(result.replaced).toEqual([])
    expect(result.unchanged).toBe(files.length)
  })

  it("replaces only the pictures changed, by number or by team name, and they're in the ROM", () => {
    const project = open('NHL94.smc')
    const files = asFiles(project)
    const logo = files.find((f) => f.name.startsWith('02_') && f.name.endsWith('_logo.png'))!
    const ice = files.find((f) => f.name.startsWith('12_') && f.name.endsWith('_centre_ice.png'))!
    // Boston's logo and Montreal's centre ice logo, each with one pixel painted in another of its colours.
    const edit = (file: typeof logo) => {
      const rgba = new Uint8ClampedArray(file.rgba)
      const solid = [...Array(file.width * file.height).keys()].find((i) => rgba[i * 4 + 3] === 255)!
      const other = [...Array(file.width * file.height).keys()].find((i) => rgba[i * 4 + 3] === 255 && rgba.slice(i * 4, i * 4 + 3).some((v, k) => v !== rgba[solid * 4 + k]))!
      rgba.set(rgba.slice(other * 4, other * 4 + 4), solid * 4)
      return { ...file, rgba }
    }
    const changed = files.map((f) => (f === logo ? edit(f) : f === ice ? edit(f) : f))
    const result = importSnesPictureSet(project, changed)
    expect(result.problems).toEqual([])
    expect(result.replaced).toEqual([expect.stringMatching(/: Team logo$/), expect.stringMatching(/: Centre ice logo$/)])
    expect(result.unchanged).toBe(files.length - 2)
    const reopened = openRom(buildRom(result.project))
    expect(look(reopened, 1, 'logo')).toEqual(Array.from(changed.find((f) => f.name === logo.name)!.rgba))
    expect(look(reopened, 11, 'centreIce')).not.toEqual(look(project, 11, 'centreIce'))
    expect(look(reopened, 11, 'centreIce')).toEqual(Array.from(changed.find((f) => f.name === ice.name)!.rgba))
    expect(look(reopened, 4, 'logo')).toEqual(look(project, 4, 'logo'))
    // By name: the same file, numbered for another team, still goes to Boston.
    const moved = { ...changed.find((f) => f.name === logo.name)!, name: logo.name.replace(/^02_/, '05_') }
    const byName = importSnesPictureSet(project, [moved], { byName: true })
    expect(byName.replaced).toEqual([expect.stringContaining('Team logo')])
    expect(look(byName.project, 1, 'logo')).toEqual(look(result.project, 1, 'logo'))
    expect(look(byName.project, 4, 'logo')).toEqual(look(project, 4, 'logo'))
    // Both come back from a project file.
    const saved = saveProjectFile(result.project, project, 'test')
    const fromFile = openProjectFile(open('NHL94.smc'), saved)
    expect(fromFile.notes).toEqual([])
    expect(fromFile.project.snesPictures).toEqual(result.project.snesPictures)
    // A project file whose teams are in another order, opened matching by name: the logo goes with its team (the
    // review of 2026-12-22: it stayed at the file's number).
    const file = JSON.parse(saved) as Record<string, unknown> & {
      teams: unknown[]
      snesPictures: { logos: Record<string, unknown>; centreIce: Record<string, unknown> }
      rom?: unknown
    }
    expect(Object.keys(file.snesPictures.logos)).toEqual(['1'])
    ;[file.teams[0], file.teams[1]] = [file.teams[1], file.teams[0]]
    file.snesPictures.logos = { 0: file.snesPictures.logos['1'] }
    delete file.rom
    const opened = openProjectFile(project, JSON.stringify(file), { byName: true }).project
    expect(look(opened, 1, 'logo')).toEqual(look(result.project, 1, 'logo'))
    expect(look(opened, 0, 'logo')).toEqual(look(project, 0, 'logo'))
    expect(look(opened, 11, 'centreIce')).toEqual(look(result.project, 11, 'centreIce'))
  })
})

describe.skipIf(!existsSync(path('nhl94_2026.sfc')))('SNES picture files with score logos', () => {
  it('holds the score logos too, and brings a changed one back', () => {
    const project = open('nhl94_2026.sfc')
    expect(snesPictureKinds(project)).toEqual(['logo', 'centreIce', 'scoreLogo'])
    const files = asFiles(project)
    const unchanged = importSnesPictureSet(project, files)
    expect(unchanged.problems).toEqual([])
    expect(unchanged.replaced).toEqual([])
    // Boston's score logo given Chicago's.
    const theirs = files.find((f) => f.name.startsWith('05_') && f.name.endsWith('_score_logo.png'))!
    const mine = files.find((f) => f.name.startsWith('02_') && f.name.endsWith('_score_logo.png'))!
    const result = importSnesPictureSet(project, [{ ...theirs, name: mine.name }])
    expect(result.problems).toEqual([])
    expect(result.replaced).toEqual([expect.stringContaining('Score logo')])
    const reopened = openRom(buildRom(result.project))
    expect(look(reopened, 4, 'scoreLogo')).toEqual(look(project, 4, 'scoreLogo'))
    expect(look(reopened, 1, 'scoreLogo')).not.toEqual(look(project, 1, 'scoreLogo'))
  })
})

describe.skipIf(!existsSync(path('NHL94.smc')))("copying an SNES team's colours and logos", () => {
  it('gives another team its logos and colours, and leaves the rest alone', async () => {
    const { importTeam } = await import('../src/core/importteam')
    const { snesBlockColours } = await import('../src/core/snesblockcolours')
    const project = open('NHL94.smc')
    const result = importTeam(project, project, 1, 4, { names: false, roster: false, colours: true, pictures: true })
    expect(result.notes).toEqual(['Home and away colours brought in.', 'Its name banner colours brought in.', 'Team logo brought in.', expect.stringMatching(/^Centre ice logo.* brought in\.$/)])
    const reopened = openRom(buildRom(result.project))
    expect(look(reopened, 4, 'logo')).toEqual(look(project, 1, 'logo'))
    expect(look(reopened, 4, 'centreIce')).toEqual(look(project, 1, 'centreIce'))
    expect(reopened.teams[4].palette).toEqual(project.teams[1].palette)
    expect(snesBlockColours(reopened, 4)).toEqual(snesBlockColours(project, 1))
    for (const t of [0, 1, 2, 11]) {
      expect(look(reopened, t, 'logo'), `team ${t}`).toEqual(look(project, t, 'logo'))
      expect(look(reopened, t, 'centreIce'), `team ${t}`).toEqual(look(project, t, 'centreIce'))
    }
  })
})

describe.skipIf(!existsSync(path('NHL94_Classic.smc')) || !existsSync(path('nhl94_2026.sfc')))('an SNES team imported with its logos', () => {
  it('brings a Classic team logo and centre ice logo into the 32-team build looking as they did, and keeps its score logo', async () => {
    const { importTeam } = await import('../src/core/importteam')
    const classic = open('NHL94_Classic.smc')
    const build = open('nhl94_2026.sfc')
    const result = importTeam(build, classic, 4, 1, { names: false, roster: false, colours: false, pictures: true })
    expect(result.notes).toContain('Team logo brought in.')
    expect(result.notes).toContain('Score logo left alone: the other ROM has no score logos.')
    const reopened = openRom(buildRom(result.project))
    expect(look(reopened, 1, 'logo')).toEqual(look(classic, 4, 'logo'))
    expect(look(reopened, 1, 'centreIce')).toEqual(look(classic, 4, 'centreIce'))
    expect(look(reopened, 1, 'scoreLogo')).toEqual(look(build, 1, 'scoreLogo'))
    // On the title's pucks. The build's teams with colours of their own have a row of IceTitleColours (team t at
    // $A0:9CFC + 16 t here), which says which half of the title's colours the logo takes and what title number each
    // of its numbers shows as. As the build shipped it, Chicago's row turned 7 into 6 and 15 into 7 (Match Viewer).
    // The import sets it to show the logo as Classic's title does: the first half, and each number as itself, so
    // the black outline (Classic's 1, 465 pixels) and the tan face (Classic's 10) keep their numbers.
    const { NO_SNES_PICTURE_EDITS, SNES_TITLE_OWN_HALF, SNES_TITLE_RINK_HALF, snesCentreIce } = await import('../src/core/snespictures')
    const pixels = (project: RomProject, team: number) => snesCentreIce(project.bytes, project.teams.length, NO_SNES_PICTURE_EDITS, team).picture.pixels
    const numbers = (project: RomProject, team: number) => {
      const counted = new Map<number, number>()
      pixels(project, team).forEach((p) => p && counted.set(p % 16, (counted.get(p % 16) ?? 0) + 1))
      return [...counted].sort((a, b) => b[1] - a[1]).map(([n]) => n)
    }
    const row = (project: RomProject, team: number) => Array.from(project.bytes.subarray(0x101cfc + team * 16, 0x101cfc + team * 16 + 16))
    expect(row(build, 1)).toEqual([0x70, 1, 1, 1, 1, 4, 6, 6, 5, 2, 3, 3, 7, 7, 7, 7])
    expect(numbers(classic, 4).slice(0, 2)).toEqual([1, 10])
    expect(numbers(reopened, 1).slice(0, 2)).toEqual([1, 10])
    expect(row(reopened, 1)[0]).toBe(0x60)
    // What each pixel shows on the title: in a ROM without the row, the first half's colour at its number.
    const titleLook = (project: RomProject, team: number, withRow = true) => {
      const r = withRow ? row(project, team) : [0x60, ...Array.from({ length: 15 }, (_, i) => i + 1)]
      const half = r[0] === 0x60 ? SNES_TITLE_RINK_HALF : SNES_TITLE_OWN_HALF
      return Array.from(pixels(project, team), (p) => (p ? half[r[p % 16] & 15] : -1))
    }
    expect(titleLook(reopened, 1)).toEqual(titleLook(classic, 4, false))
    // And within the build, a score logo copied.
    const copied = importTeam(build, build, 4, 1, { names: false, roster: false, colours: false, pictures: true })
    expect(copied.notes).toContain('Score logo brought in.')
    const again = openRom(buildRom(copied.project))
    expect(look(again, 1, 'scoreLogo')).toEqual(look(build, 4, 'scoreLogo'))
    expect(look(again, 1, 'centreIce')).toEqual(look(build, 4, 'centreIce'))
    // On the title too: the source's row of IceTitleColours is followed.
    expect(titleLook(again, 1)).toEqual(titleLook(build, 4))
    expect(look(again, 5, 'scoreLogo')).toEqual(look(build, 5, 'scoreLogo'))
  })
})
