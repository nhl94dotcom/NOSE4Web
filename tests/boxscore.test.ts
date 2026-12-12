import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BoxScoreView } from '../src/BoxScorePage'
import { openRom } from '../src/core/rom'
import { teamDisplayName } from '../src/core/team'
import { boxBytesFor, boxScoreFromText, boxScoreText, collectBoxScore, fromBase45, genesisBoxSpec, packZeros, readBoxScore, snesBoxSpec, toBase45, unpackZeros } from '../src/core/boxscore'
import { alnumCapacity, decodeModules, encodeQr } from '../src/core/qr'

// The box-score code: its text, packing, collecting from RAM as the game does, and reading back.
const CAPACITY = boxBytesFor(alnumCapacity(21, 'M'))
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))

class Ram {
  bytes = new Map<number, number>()
  constructor(private le: boolean) {}
  byte(at: number, value: number) {
    this.bytes.set(at, value & 0xff)
  }
  word(at: number, value: number) {
    this.byte(at + (this.le ? 1 : 0), value >> 8)
    this.byte(at + (this.le ? 0 : 1), value)
  }
  read = (at: number) => this.bytes.get(at) ?? 0
}

describe('the text', () => {
  it("is base45 as RFC 9285's examples", () => {
    expect(toBase45(new TextEncoder().encode('AB'))).toBe('BB8')
    expect(toBase45(new TextEncoder().encode('Hello!!'))).toBe('%69 VD92EX0')
    expect(toBase45(new TextEncoder().encode('base-45'))).toBe('UJCLQE7W581')
    expect(new TextDecoder().decode(fromBase45('QED8WEX0'))).toBe('ietf!')
    expect(() => fromBase45('GGW')).toThrow(/damaged/)
  })
  it('goes through a QR code as text, and back from a scan or a paste', () => {
    expect(boxBytesFor(alnumCapacity(21, 'M'))).toBe(684)
    const bytes = Uint8Array.from({ length: 684 }, (_, i) => (i * 101) & 0xff)
    const text = boxScoreText(bytes)
    expect(text.length).toBeLessThanOrEqual(alnumCapacity(21, 'M'))
    expect(boxScoreText(Uint8Array.from([...bytes, 1])).length).toBeGreaterThan(alnumCapacity(21, 'M'))
    const qr = encodeQr(text, 21, 'M')
    expect([...boxScoreFromText(new TextDecoder().decode(decodeModules(qr.size, qr.modules)))]).toEqual([...bytes])
    expect([...boxScoreFromText(`  ${text.toLowerCase()}\n`)]).toEqual([...bytes])
    // As a phone app may wrap it, with spaces at the ends.
    const wrapped = text.replace(/(.{40})/g, '$1\r\n')
    expect([...boxScoreFromText(`${wrapped} \t\n`)]).toEqual([...bytes])
  })
})

describe('packing', () => {
  it('packs runs of zeros and unpacks them', () => {
    const data = Uint8Array.from([0, 0, 0, 5, 0, 7, ...new Array(300).fill(0), 9])
    const packed = packZeros(data)
    expect([...packed.subarray(0, 6)]).toEqual([0, 3, 5, 0, 1, 7])
    expect(packed.length).toBe(6 + 4 + 1)
    expect([...unpackZeros(packed)]).toEqual([...data])
  })
})

describe('an NHL 94 box score', () => {
  const ram = new Ram(false)
  const home = 0xffc6ce
  const away = 0xffca32
  ram.word(0xffc330, 3)
  ram.word(0xffc332, 17)
  // Team stats: shots 31 / 24, score 4 / 2.
  ram.word(home, 31)
  ram.word(away, 24)
  ram.word(home + 0x0c, 4)
  ram.word(away + 0x0c, 2)
  // By period: home goals 1, 2, 1; shots 10, 12, 9.
  ;[1, 2, 1].forEach((g, p) => ram.word(home + 0x342 + 2 * p, g))
  ;[10, 12, 9].forEach((s, p) => ram.word(home + 0x34a + 2 * p, s))
  // Players: home place 5 two goals, place 7 an assist; away place 2 a goal; time on ice.
  ram.byte(home + 0xb4 + 5, 2)
  ram.byte(home + 0xce + 7, 1)
  ram.byte(away + 0xb4 + 2, 1)
  ram.word(home + 0x136 + 2 * 5, 1234)
  ram.byte(home + 0x11c + 9, 6)
  // The scoring summary: two goals; the penalty summary: one.
  ram.word(0xffc472, 12)
  ;[[0x4000 | 300, 0x02, 5, 7, 0xff], [0x8000 | 61, 0x83, 2, 0xff, 0xff]].forEach(([time, flags, scorer, a1, a2], e) => {
    ram.word(0xffc474 + 6 * e, time)
    ram.byte(0xffc476 + 6 * e, flags)
    ram.byte(0xffc477 + 6 * e, scorer)
    ram.byte(0xffc478 + 6 * e, a1)
    ram.byte(0xffc479 + 6 * e, a2)
  })
  ram.word(0xffc5dc, 4)
  ram.word(0xffc5de, 0x0000 | 500)
  ram.byte(0xffc5e0, 0x80 | 0x12)
  ram.byte(0xffc5e1, 11)
  // Giveaways (NOSE4Web's option).
  ram.byte(0xffe810 + 4, 3)
  const spec = genesisBoxSpec('nhl94', CAPACITY, { giveaways: { home: 0xffe810, away: 0xffe830 } })

  it('reads back what the game had', () => {
    const code = collectBoxScore(spec, 0xabcd, ram.read)
    const box = readBoxScore(code)
    expect(box.game).toBe('nhl94')
    expect(box.checksum).toBe(0xabcd)
    expect(box.teams).toEqual([3, 17])
    expect(box.teamStats.shots).toEqual([31, 24])
    expect(box.teamStats.score).toEqual([4, 2])
    expect(box.goalsByPeriod).toEqual([[1, 2, 1, 0], [0, 0, 0, 0]])
    expect(box.shotsByPeriod![0]).toEqual([10, 12, 9, 0])
    const line = (team: number, place: number) => box.players.find((p) => p.team === team && p.place === place)!
    expect(line(0, 5)).toMatchObject({ goals: 2, toi: 1234 })
    expect(line(0, 7).assists).toBe(1)
    expect(line(1, 2).goals).toBe(1)
    expect(line(0, 9).checks).toBe(6)
    expect(line(0, 4).giveaways).toBe(3)
    expect(box.scoring).toEqual([
      { period: 2, seconds: 300, team: 0, strength: 2, scorer: 5, assists: [7] },
      { period: 3, seconds: 61, team: 1, strength: 3, scorer: 2, assists: [] },
    ])
    expect(box.penalties).toEqual([{ period: 1, seconds: 500, team: 1, player: 11, code: 0x12 }])
    expect(box.unknownTags).toEqual([])
    // The made-up summary has two of the home team's four goals, as a code cut short would.
    expect(box.cut).toEqual(['The scoring summary holds the first 2 of the 4 goals.'])
    // Small once packed, and it goes through a QR code.
    expect(code.length).toBeLessThan(250)
    const qr = encodeQr(boxScoreText(code), 21, 'M')
    expect([...boxScoreFromText(new TextDecoder().decode(decodeModules(qr.size, qr.modules)))]).toEqual([...code])
  })

  it('shows on the Box scores page, with names from the ROM where one is open', () => {
    const box = readBoxScore(collectBoxScore(spec, 0xabcd, ram.read))
    const html = renderToStaticMarkup(createElement(BoxScoreView, { box, text: 'NOSE4WEB:X' }))
    expect(html).toContain('Team 18 2, at Team 4 4')
    expect(html).toContain('Roster place 6')
    expect(html).toContain('Open the ROM')
    expect(html).toContain('20:34')
    const rom = path('nhl94.bin')
    if (!existsSync(rom)) return
    const project = openRom(new Uint8Array(readFileSync(rom)))
    const named = renderToStaticMarkup(createElement(BoxScoreView, { box, text: 'NOSE4WEB:X', project }))
    expect(named).toContain(teamDisplayName(project.teams[3]))
    expect(named).toContain(project.teams[3].players[5].name)
    expect(named).toContain('may not be the ROM')
  })

  it("with bodycheck statistics: checks from PIM's place, and the checks each player took from the game's own", () => {
    const box = readBoxScore(collectBoxScore(genesisBoxSpec('nhl94', CAPACITY, { pimIsChecks: true }), 0, ram.read))
    const line = box.players.find((p) => p.team === 0 && p.place === 9)!
    expect(line.checksTaken).toBe(6)
    expect(line.pim).toBeUndefined()
    // NHL '95's bodycheck statistics keep the game's own count of checks given: nothing more to add.
    expect(genesisBoxSpec('nhl95', CAPACITY, { pimIsChecks: true }).sections.some((s) => s.tag === 'checksTaken')).toBe(false)
  })

  it('leaves out what does not fit, and keeps the oldest log entries', () => {
    const full = new Ram(false)
    for (let at = 0xffc6ce; at < 0xffcd96; at++) full.byte(at, 0x55)
    full.word(0xffc472, 60 * 6)
    for (let at = 0xffc474; at < 0xffc474 + 360; at++) full.byte(at, 0x41)
    full.word(0xffc5dc, 59 * 4)
    for (let at = 0xffc5de; at < 0xffc5de + 236; at++) full.byte(at, 0x81)
    const tight = genesisBoxSpec('nhl94', 620)
    const code = collectBoxScore(tight, 0, full.read)
    expect(code.length).toBeLessThanOrEqual(620)
    const box = readBoxScore(code)
    // Some of each summary, not all: the room ran out.
    expect(box.scoring!.length).toBeGreaterThan(0)
    expect((box.scoring?.length ?? 0) + (box.penalties?.length ?? 0)).toBeLessThan(60 + 59)
    expect(box.players.find((p) => p.team === 1 && p.place === 25)!.goals).toBe(0x55)
    // The page says what was cut: the summaries against the team totals, and time on ice.
    expect(box.cut.join(' ')).toMatch(/penalty summary holds the first \d+ of the 43690 penalties/)
    expect(box.cut).toContain('Time on ice did not fit.')
    const html = renderToStaticMarkup(createElement(BoxScoreView, { box, text: 'NOSE4WEB:X' }))
    expect(html).toContain('Not all of this game fit in the code.')
    // With fewer bytes still, sections are left out whole.
    const less = readBoxScore(collectBoxScore(genesisBoxSpec('nhl94', 300), 0, full.read))
    expect(less.teamStats.shots).toEqual([0x5555, 0x5555])
    expect(less.players.some((p) => p.shots)).toBe(false)
    const roomy = collectBoxScore(genesisBoxSpec('nhl94', CAPACITY), 0, full.read)
    expect(roomy.length).toBeLessThanOrEqual(CAPACITY)
  })
})

describe('an SNES box score', () => {
  it('reads the word pairs and the summaries the SNES way round, at the SA-1 shift too', () => {
    for (const shift of [0, 0x6000]) {
      const ram = new Ram(true)
      ram.word(0x1c98 + shift, 30)
      ram.word(0x1c9a + shift, 1)
      ram.word(0x177a + shift, 28)
      ram.word(0x177c + shift, 19)
      ram.word(0x178e + shift, 3)
      ram.word(0x177e + shift + 4 * 2 + 2, 1)
      ram.byte(0x18ee + shift + 0x1a + 4, 1)
      // The scoring summary: bank $40 in the SA-1 builds.
      const s = shift ? 0x40313a : 0x7e313a
      ram.word(s, 6)
      ram.word(s + 2, 0x8000 | 100)
      ram.byte(s + 4, 0x82)
      ram.byte(s + 5, 4)
      ram.byte(s + 6, 0xff)
      ram.byte(s + 7, 0xff)
      ram.word(0x17da + shift, 1)
      ram.word(0x17dc + shift, 2)
      ram.word(0x163c + shift, 1)
      ram.word(0x163e + shift, 0x4000 | 30)
      ram.byte(0x1640 + shift, 0x80 | 9)
      ram.byte(0x1641 + shift, 0x20)
      ram.word(0x7efd14 + 2 * 3, 2)
      const spec = snesBoxSpec(CAPACITY, shift, { giveaways: { home: 0x7efd14, away: 0x7efd14 + 0x34, words: true } })
      const box = readBoxScore(collectBoxScore(spec, 0x1234, ram.read))
      expect(box.game).toBe('snes')
      expect(box.teams).toEqual([30, 1])
      expect(box.teamStats.shots).toEqual([28, 19])
      expect(box.teamStats.score).toEqual([3, 0])
      expect(box.teamStats.oneTimerGoals).toEqual([1, 2])
      expect(box.goalsByPeriod).toEqual([[0, 0, 0, 0], [0, 0, 1, 0]])
      expect(box.players.find((p) => p.team === 1 && p.place === 4)!.goals).toBe(1)
      expect(box.players.find((p) => p.team === 0 && p.place === 3)!.giveaways).toBe(2)
      expect(box.scoring).toEqual([{ period: 3, seconds: 100, team: 1, strength: 2, scorer: 4, assists: [] }])
      expect(box.penalties).toEqual([{ period: 2, seconds: 30, team: 1, player: 9, code: 0x20 }])
    }
  })
  it('turns away what is not a box score', () => {
    expect(() => readBoxScore(Uint8Array.from([1, 2, 3]))).toThrow(/not a NOSE4Web box score/)
    expect(() => readBoxScore(Uint8Array.from([0x42, 0x53, 9]))).toThrow(/format 9/)
  })
})
