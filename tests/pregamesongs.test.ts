import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { PREGAME_SILENCE, pregameOwnSong, pregameSongsSupported, readPregameSongs, withPregameSongs } from '../src/core/pregamesongs'
import { buildRom, openRom } from '../src/core/rom'

// A pre-game song for each home team, on the matchup screen (Genesis NHL 94 and NHL '95).

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const readU32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0

for (const [name, own, site] of [['nhl94.bin', 0x7a, 0xfcc86], ['NHL95/NHL_95.bin', 3, 0x9f5e4]] as const) {
  describe.skipIf(!existsSync(path(name)))(`pre-game songs on ${name}`, () => {
    it('hooks the matchup screen, a table of songs by home team, and comes out byte for byte', () => {
      const project = openRom(new Uint8Array(readFileSync(path(name))))
      expect(pregameSongsSupported(project)).toBe(true)
      expect(pregameOwnSong(project)).toBe(own)
      expect(readPregameSongs(project)).toBeNull()
      const songs = project.teams.map((_, team) => (team === 0 ? 0x78 : team === 1 ? PREGAME_SILENCE : own))
      const on = withPregameSongs(project, songs)
      // The push and jsr became jsr to the code, then two nops.
      expect(Buffer.from(on.bytes.subarray(site, site + 2)).toString('hex')).toBe('4eb9')
      expect(Buffer.from(on.bytes.subarray(site + 6, site + 10)).toString('hex')).toBe('4e714e71')
      const code = readU32(on.bytes, site + 2)
      // movem.l d0/a0,-(sp) (NHL '95: d0-d2/a0-a2); move.w (HomeTeam).w,d0
      expect(Buffer.from(on.bytes.subarray(code, code + 6)).toString('hex')).toBe(name.includes('95') ? '48e7e0e03038' : '48e780803038')
      expect(readPregameSongs(on)).toEqual(songs)
      // Silence on NHL 94 turns the sound off first (p_turnoff, $1A264). NHL '95 loads the in-game instruments (list 1,
      // SoundCmd $676D8) before an organ song ($32 and up), as Match Viewer's tested fix does.
      if (name.includes('95')) expect(Buffer.from(on.bytes.subarray(code + 18, code + 40)).toString('hex')).toBe('0c4000326d123f00303c0007323c00014eb9000676d8')
      else expect(Buffer.from(on.bytes.subarray(code + 18, code + 26)).toString('hex')).toBe('6a064eb90001a264')
      const again = openRom(buildRom(on))
      expect(readPregameSongs(again)).toEqual(songs)
      // Changed, and all back to the game's own.
      const changed = withPregameSongs(on, songs.map((s, t) => (t === 2 ? 0x79 : s)))
      expect(readPregameSongs(changed)![2]).toBe(0x79)
      const off = withPregameSongs(changed, null)
      expect(Buffer.compare(Buffer.from(off.bytes.subarray(0, project.bytes.length)), Buffer.from(project.bytes))).toBe(0)
      expect(readPregameSongs(off)).toBeNull()
      // Every team on the game's own song is the same as none.
      expect(readPregameSongs(withPregameSongs(project, project.teams.map(() => own)))).toBeNull()
    })
  })
}

for (const [name, own, site, length] of [['NHL95/W18.bin', 3, 0x9f5e4, 56], ['NHL 94 - 34 Team by slapshot67 v1.1.bin', 0x7a, 0xfcc86, 40]] as const) {
  it.skipIf(!existsSync(path(name)))(`keeps a song for every one of the 34 teams of ${name}`, () => {
    const project = openRom(new Uint8Array(readFileSync(path(name))))
    expect(project.teams.length).toBe(34)
    const songs = project.teams.map((_, team) => (team === 0 ? 0x3d : team === 31 ? PREGAME_SILENCE : team === 32 ? 0x3e : team === 33 ? 0x4f : own))
    const on = withPregameSongs(project, songs)
    expect(readPregameSongs(on)).toEqual(songs)
    // As the game reads them: the word at HomeTeam x 2 from the table its lea (at 10) reaches.
    const code = readU32(on.bytes, site + 2)
    const word = (at: number) => (on.bytes[at] << 8) | on.bytes[at + 1]
    const table = code + 12 + word(code + 12)
    expect([word(code + 10), table - code, word(code + length)]).toEqual([0x41fa, length + 2, 34])
    expect(songs.map((_, team) => word(table + 2 * team))).toEqual(songs)
    expect(readPregameSongs(openRom(buildRom(on)))).toEqual(songs)
    // Off again: the ROM byte for byte.
    const off = withPregameSongs(on, null)
    expect(readPregameSongs(off)).toBeNull()
    expect(Buffer.compare(Buffer.from(off.bytes), Buffer.from(project.bytes))).toBe(0)
    // An earlier build's table of 32, as a ROM with 32 teams still gets: the last two teams read as the game's own.
    const earlier = { ...withPregameSongs({ ...project, teams: project.teams.slice(0, 32) }, songs.slice(0, 32)), teams: project.teams }
    expect(readPregameSongs(earlier)).toEqual([...songs.slice(0, 32), own, own])
    expect(readPregameSongs(withPregameSongs(earlier, songs))).toEqual(songs)
    expect(Buffer.compare(Buffer.from(withPregameSongs(withPregameSongs(earlier, songs), null).bytes), Buffer.from(project.bytes))).toBe(0)
  })
}

it.skipIf(!existsSync(path('NHL94.smc')))('is not offered on the SNES', () => {
  expect(pregameSongsSupported(openRom(new Uint8Array(readFileSync(path('NHL94.smc')))))).toBe(false)
})
