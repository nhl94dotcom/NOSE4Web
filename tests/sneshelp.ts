import { readFileSync } from 'node:fs'
import { splitSnesFile } from '../src/core/snes'

// One ROM of each kind: the original 1 MB game, the 2 MB LoROM build (32 teams), and the SA-1 builds of 32 and of 28
// teams. For a hack's own "goes in and comes out", as snes.test.ts puts every hack in and takes it out in every ROM.
export const SNES_KINDS = ['NHL94.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc']

// Whether a SNES ROM (without its copier header) is an SA-1 build: its header's map mode is $23 (LoROM builds: $30).
export const isSa1 = (rom: Uint8Array) => rom[0x7fd5] === 0x23

// The same for a file, read but not opened, so that it is quick when the tests are collected.
export function isSa1File(file: string): boolean {
  const split = splitSnesFile(new Uint8Array(readFileSync(file)))
  return split !== null && isSa1(split.rom)
}

