import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { splitSnesFile } from '../src/core/snes'

// The line change box time on the SNES, as on the Genesis: puckfaceoff's lda #$0168 (visitors) and lda #$0258 (home).

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const snesNames = ['NHL94.smc', ...(local.snesRoms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const SITE = /a9(....)99....8a4a99....80..a9(....)99....8a4a99/

// The two timers' words, visitors then home, as the ROM (without a copier header) has them.
function timers(p: RomProject): [string, string] {
  const rom = splitSnesFile(buildRom(p))!.rom
  const match = SITE.exec(Buffer.from(rom).toString('hex'))
  expect(match).not.toBeNull()
  return [match![1], match![2]]
}

describe.skipIf(snesNames.length === 0)('the SNES line change box time', () => {
  it.each(snesNames)('sets both timers to N x 60 frames, and back, in %s', (name) => {
    const rom = open(name)
    expect(timers(rom)).toEqual(['6801', '5802'])
    expect(detectSnesHacks(rom.bytes).choices.lineBoxSeconds).toBe(false)
    const five = applySnesHacks(rom, {}, false, { lineBoxSeconds: 5 })
    // The home timer runs twice as fast (pucknorm_move counts the same word down): twice the frames.
    expect(timers(five)).toEqual(['2c01', '5802'])
    const read = detectSnesHacks(reopen(five).bytes)
    expect(read.choices.lineBoxSeconds).toBe(true)
    expect(read.amounts!.lineBoxSeconds).toBe(5)
    const ten = applySnesHacks(reopen(five), {}, false, { lineBoxSeconds: 10 })
    expect(timers(ten)).toEqual(['5802', 'b004'])
    const off = applySnesHacks(reopen(ten), {}, false, { lineBoxSeconds: 0 })
    expect(Buffer.compare(buildRom(off), buildRom(rom))).toBe(0)
  })
})
