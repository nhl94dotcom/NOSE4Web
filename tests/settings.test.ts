import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { expandTeamSpace } from '../src/core/expand'
import { NHL94 } from '../src/core/games'
import { applyHacks, detectHacks, NO_HACKS } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { menuOptions } from '../src/core/settings'

const romPath = fileURLToPath(new URL('../../nhl94.bin', import.meta.url))
const hasRom = existsSync(romPath)

describe.skipIf(!hasRom)('game settings', () => {
  const original = hasRom ? new Uint8Array(readFileSync(romPath)) : new Uint8Array()

  // InProgress pairs coincidental majors by minutes (cmp.b #5,d2 at $1228C); fightpairing.ts makes it by the penalty.
  it('pairs fighting majors whatever their minutes, and ends a hurt player’s time (fightpairing.ts)', () => {
    const project = openRom(original)
    const at = (rom: Uint8Array, from: number, length: number) => Buffer.from(rom.subarray(from, from + length)).toString('hex')
    const sites = (rom: Uint8Array) => [at(rom, 0x1228c, 14), at(rom, 0x12900, 10), at(rom, 0x12a42, 6), at(rom, 0x12874, 8), at(rom, 0x12a68, 8)]
    const ORIGINAL = ['b43c00056600000808f80005c2f6', '08320006006666000060', '0802000e66ee', '08310006206666f0', '08330006206666f2']
    const FIXED = ['72dad2005701640608f80005c2f6', '7450c432006666000060', 'b47c100064ee', '7050c031206666f0', '7250c233206666f2']
    expect(sites(original)).toEqual(ORIGINAL)
    expect(sites(buildRom(project))).toEqual(ORIGINAL)
    const fights = (minutes: number, starred = minutes, roughing = 2) => ({
      ...project,
      settings: {
        ...project.settings,
        rules: project.settings.rules.map((rule) => {
          const penaltyMinutes = { Fighting: minutes, 'Fighting *': starred, Roughing: rule.penaltyMinutes === 2 ? roughing : rule.penaltyMinutes }[rule.text]
          return penaltyMinutes === undefined ? rule : { ...rule, penaltyMinutes }
        }),
      },
    })
    const four = buildRom(fights(4))
    expect(sites(four)).toEqual(FIXED)
    // Another penalty with as many minutes makes no difference (the GLHL's 4-minute Roughing, 2026-12-02).
    expect(sites(buildRom(fights(4, 4, 4)))).toEqual(FIXED)
    expect(sites(buildRom(fights(2)))).toEqual(FIXED)
    // Back to 5 with no fighting code: the original game. From NOSE4Web's earlier version, which set the minutes, too.
    expect(sites(buildRom({ ...fights(5), bytes: four }))).toEqual(ORIGINAL)
    const earlier = original.slice()
    earlier[0x1228f] = 4
    expect(sites(buildRom({ ...fights(4, 4, 4), bytes: earlier }))).toEqual(FIXED)
    // With fighting in, at 5 minutes too, and saved again the same.
    const fighting = buildRom(applyHacks(project, { ...NO_HACKS, fighting: 'on' }))
    expect(sites(fighting)).toEqual(FIXED)
    expect(Buffer.compare(buildRom(openRom(fighting)), fighting)).toBe(0)
    expect(detectHacks(fighting)).toEqual({ choices: { ...NO_HACKS, fighting: 'on' }, unknown: [] })
    expect(sites(buildRom(applyHacks(openRom(fighting), NO_HACKS)))).toEqual(ORIGINAL)
    // Other code in one of the places: all left alone.
    const odd = original.slice()
    odd[0x12900] = 0x4e
    expect(sites(buildRom({ ...fights(4), bytes: odd }))).toEqual(sites(odd))
    // moveq #-$26,d1 / add.b d0,d1 / subq.b #3,d1 / bcc: the bit is set for Fighting and Fighting * alone.
    const paired = Array.from({ length: 30 }, (_, i) => (i + 1) * 2).filter((penalty) => ((penalty + 0xda) & 0xff) < 3)
    expect(paired).toEqual([0x26, 0x28])
  })

  it('reads the clock, menu, rules and playoff draws', () => {
    const { settings, teams } = openRom(original)
    expect(settings.periodLengths.map((p) => p.seconds)).toEqual([300, 600, 1200, 30])
    expect(settings.periodLengths.map((p) => p.text)).toEqual(['5 Minutes', '10 Minutes', '20 Minutes', '30 Seconds'])
    expect(settings.periodLengths[0].maxLength).toBe(20)
    expect(settings.overtimeSeconds).toBe(600)
    expect(settings.shootoutSeconds).toBe(25)

    expect(settings.menu.map((m) => m.caption)).toEqual([
      'Play Mode', 'Players', 'Team 1', 'Team 2', 'Per. Length', 'Goalies', 'User Records', 'Penalties', 'Line Changes',
    ])
    const names = teams.map((t) => t.names[0])
    const chosen = settings.menu.map((m, i) => menuOptions(settings, NHL94, i, names)[m.value])
    expect(chosen).toEqual([
      'Regular Season', 'One - Home', 'Montreal', 'Los Angeles', '10 Minutes', 'Manual Control', 'Off', 'Off', 'Off',
    ])
    expect(settings.menu[0].options).toHaveLength(5)
    expect(settings.menu[8].options).toEqual(['On', 'Off', 'Auto'])

    expect(settings.rules).toHaveLength(26)
    expect(settings.rules[0]).toMatchObject({ text: 'Period Over', maxLength: 12, delay: 1, penaltyMinutes: 0 })
    expect(settings.rules.at(-1)).toMatchObject({ text: 'Fight Instigator', delay: 0x28, penaltyMinutes: 2 })

    expect(settings.playoffDraws).toHaveLength(32)
    for (const draw of settings.playoffDraws) {
      expect(draw).toHaveLength(16)
      expect(new Set(draw).size).toBe(16)
      expect(Math.max(...draw)).toBeLessThan(26) // the two All Stars teams never qualify
    }
  })

  it('saves changes', () => {
    const project = openRom(original)
    const { settings } = project
    settings.periodLengths[0] = { ...settings.periodLengths[0], seconds: 420, text: '7 Minutes' }
    settings.overtimeSeconds = 300
    settings.shootoutSeconds = 40
    settings.menu[4].value = 0
    settings.menu[2].value = 1
    settings.rules[4] = { ...settings.rules[4], text: 'Offside!', delay: 3, penaltyMinutes: 1 }
    settings.playoffDraws[5][0] = 0

    const rom = buildRom(project)
    expect(openRom(rom).settings).toEqual(settings)
    // Text is padded with spaces to fill its slot.
    const padded = String.fromCharCode(...rom.subarray(0xf7f3c + 2, 0xf7f3c + 22))
    expect(padded).toBe('7 Minutes'.padEnd(20, ' '))
  })

  it('carries settings through both roster space expansions', () => {
    const project = openRom(original)
    project.settings.playoffDraws[0][0] = 9
    const once = expandTeamSpace(project)
    const twice = expandTeamSpace(openRom(buildRom(once)))
    expect(openRom(buildRom(twice)).settings).toEqual(project.settings)
  })
})
