import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { withGenericPhotos } from '../src/core/photos'
import { currentPicture } from '../src/core/pictureset'
import { buildRom, openRom } from '../src/core/rom'
import { applySeason, DEFAULT_SEASON_OPTIONS, defaultPlacement, parseSeason, rateSeason } from '../src/core/seasonbuilder'
import { goalieCount, teamDisplayName } from '../src/core/team'

// A season's team in another city's place (1987-88's Minnesota North Stars where the original game has the Dallas
// Stars; Match Viewer saw DALLAS on its banners, 2026-11-26): lettered with its city on NHL 94 for the Genesis, and
// named in the notes where it cannot be, and for its logo.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const seasons = new URL('../public/seasons/', import.meta.url)
const json = (file: string) => JSON.parse(readFileSync(new URL(file, seasons), 'utf8'))
const bring = (name: string, rom = openRom(new Uint8Array(readFileSync(path(name))))) => {
  const season = parseSeason(json('19871988.json'))
  const placement = defaultPlacement(rom, season, json('franchises.json'))
  const result = applySeason(rom, season, placement, DEFAULT_SEASON_OPTIONS, rateSeason(rom.game, season).teams)
  const slot = result.project.teams.findIndex((t) => teamDisplayName(t) === 'Minnesota North Stars')
  return { rom, result, slot }
}

describe('a season’s teams in another city’s place', () => {
  it.skipIf(!existsSync(path('nhl94.bin')))('get banners lettered with their city on the Genesis, and only they', () => {
    const { rom, result, slot } = bring('nhl94.bin')
    expect(rom.teams[slot].names[0]).toBe('Dallas')
    expect(result.notes.filter((n) => n.includes('more room'))).toEqual(["The logos and banners were given more room for the lettering (the ROM grew to 2 MB), as the team page's button does."])
    expect(result.notes).toContain('Banners lettered with their city, as they had another city’s: Minnesota North Stars.'.replace('’', "'"))
    expect(result.notes).toContain("Still with another team's logo (import your own on each team's page): Minnesota North Stars.")
    expect(result.notes.some((n) => n.startsWith('Still with another city'))).toBe(false)
    // The old photos, which stay in their places; not said once every photo is the generic one.
    expect(result.notes).toContain(
      "The ROM's old player photos stay in their roster places, so many are now on the wrong players: import new ones on each team's page, or clear them all with Generic player pictures on Bulk changes.",
    )
    const plain = withGenericPhotos(rom, rom.teams.map((t, team) => ({ team, goalies: goalieCount(t) }))).project
    expect(bring('nhl94.bin', plain).result.notes.some((n) => n.includes('photos'))).toBe(false)
    // Minnesota's banners are new; every other team's are as they were.
    for (const kind of ['menuBanner', 'gameBanner'] as const) {
      result.project.teams.forEach((_, team) => {
        const changed = JSON.stringify(currentPicture(result.project, team, kind)) !== JSON.stringify(currentPicture(rom, team, kind))
        expect(changed, `${kind} ${team}`).toBe(team === slot)
      })
    }
    // And it all goes into the ROM.
    expect(() => buildRom(result.project)).not.toThrow()
  })

  it.skipIf(!existsSync(path('NHL94.smc')))('get their city as the banner name on the SNES, and only they', () => {
    const { rom, result, slot } = bring('NHL94.smc')
    expect(rom.teams[slot].placeName).toBe('Dallas')
    const reopened = openRom(buildRom(result.project))
    expect(reopened.teams.map((t) => t.placeName)).toEqual(rom.teams.map((t, i) => (i === slot ? 'Minnesota' : t.placeName)))
    expect(result.notes).toContain(
      "The ROM's old player photos stay in their roster places, so many are now on the wrong players: import new ones on each team's page.",
    )
    expect(result.notes).toContain("Banners lettered with their city, as they had another city's: Minnesota North Stars.")
    expect(result.notes.some((n) => n.startsWith("Still with another city's"))).toBe(false)
    expect(result.notes).toContain("Still with another team's logo (import your own on each team's page): Minnesota North Stars.")
  })
})
