import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { loRomOffset, splitSnesFile } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, FIGHT_HOOKERS, SnesHackError, snesHackDifferences, snesHackShown, withSnesHackChoice } from '../src/core/sneshacks'
import { otherSnesHacks, snesHackBase } from './sneshelp'

// The 60 fps timing fixes for the SA-1 builds: at timestep 1 the game's once-a-step counts and rolls go back to the
// original game's rate a second.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const ROMS = [
  'NHL94.smc', 'NHL94_Classic.smc', 'nhl94snes_2026.sfc', 'SDL16.smc',
  'nhl94snes_SA1.sfc', 'nhl94_2026.sfc', 'nhl94_SA1_Original.sfc', 'SA1_60fps_league.smc', '1996 World Cup of Hockey.smc', '1996 WCOH lines (5).smc',
].filter((name) => existsSync(path(name)))
const SA1 = ['nhl94snes_SA1.sfc', 'nhl94_2026.sfc', 'nhl94_SA1_Original.sfc', 'SA1_60fps_league.smc', '1996 World Cup of Hockey.smc', '1996 WCOH lines (5).smc']
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const same = (a: RomProject, b: RomProject) => Buffer.compare(buildRom(a), buildRom(b))
const plain = (p: RomProject) => splitSnesFile(buildRom(p))!.rom
const plainRom = (p: RomProject) => reopen(p).bytes
// The fixes need the puck friction fix on, as the Hacks page turns it on with them.
const ON = { sixtyFpsFixes: true, puckFrictionFix: true }
const OFF = { sixtyFpsFixes: false, puckFrictionFix: false }
const find = (rom: Uint8Array, pattern: string) => {
  const match = new RegExp(pattern.replace(/\.\./g, '[0-9a-f]{2}')).exec(Buffer.from(rom).toString('hex'))
  expect(match).not.toBeNull()
  expect(match!.index % 2).toBe(0)
  return match!.index / 2
}

// A small 65816 run of the code a jsl at `site` calls, 16-bit A, X and Y: the timestep and gameframes words read as
// given (the code reads only those two), A going in; the A and N flag coming out, or 'left' where it drops the
// return and leaves the routine.
function run(rom: Uint8Array, site: number, a: number, timestep: number, frames: number): { a: number; n: boolean } | 'left' {
  expect(rom[site]).toBe(0x22)
  let pc = loRomOffset(rom[site + 3], rom[site + 1] | (rom[site + 2] << 8))
  const stack: number[] = [1, 2, 3]
  let [c, z, n, short] = [false, false, false, false]
  const flags = (v: number) => {
    z = (v & 0xffff) === 0
    n = (v & 0x8000) !== 0
  }
  const pull = () => stack.pop()!
  // timestep's address is the first word code reads; gameframes the second.
  const reads: number[] = []
  const read = (address: number) => {
    if (!reads.includes(address)) reads.push(address)
    return reads.indexOf(address) === 0 ? timestep : frames
  }
  for (let steps = 0; steps < 80; steps++) {
    const op = rom[pc]
    const w = rom[pc + 1] | (rom[pc + 2] << 8)
    const branch = (taken: boolean) => {
      pc += 2
      if (taken) pc += (rom[pc - 1] ^ 0x80) - 0x80
    }
    switch (op) {
      case 0x48: stack.push(a >> 8, a & 0xff); pc += 1; break
      case 0x68:
        if (short) a = (a & 0xff00) | pull()
        else a = pull() | (pull() << 8)
        flags(a)
        pc += 1
        break
      case 0xe2: case 0xc2: short = op === 0xe2; pc += 2; break
      case 0xad: a = read(w); flags(a); pc += 3; break
      // lda abs,x: a speed, whatever it is.
      case 0xbd: a = 0x1234; flags(a); pc += 3; break
      case 0xc9: c = a >= w; flags(a - w); pc += 3; break
      case 0xd0: branch(!z); break
      case 0xf0: branch(z); break
      case 0x90: branch(!c); break
      case 0xb0: branch(c); break
      case 0x4a: c = (a & 1) === 1; a >>= 1; flags(a); pc += 1; break
      case 0x6a: { const out = a & 1; a = (a >> 1) | (c ? 0x8000 : 0); c = out === 1; flags(a); pc += 1; break }
      case 0x38: c = true; pc += 1; break
      case 0x18: c = false; pc += 1; break
      case 0xe9: { const r = a - w - (c ? 0 : 1); c = r >= 0; a = r & 0xffff; flags(a); pc += 3; break }
      case 0xed: { const r = a - read(w) - (c ? 0 : 1); c = r >= 0; a = r & 0xffff; flags(a); pc += 3; break }
      case 0x89: z = (a & w) === 0; pc += 3; break
      case 0x09: a |= w; flags(a); pc += 3; break
      case 0x63: { const s = stack[stack.length - 1] | (stack[stack.length - 2] << 8); const r = a + s + (c ? 1 : 0); c = r > 0xffff; a = r & 0xffff; flags(a); pc += 2; break }
      case 0x83: stack[stack.length - 1] = a & 0xff; stack[stack.length - 2] = a >> 8; pc += 2; break
      case 0xa3: a = stack[stack.length - 1] | (stack[stack.length - 2] << 8); flags(a); pc += 2; break
      case 0xa9: a = w; flags(a); pc += 3; break
      // The jml to randoma: A is the range it is given.
      case 0x5c:
        if (stack.length === 3) return { a, n }
        throw new Error(`jml with ${stack.length} bytes on the stack`)
      case 0x6b:
        if (stack.length === 3) return { a, n }
        if (stack.length === 0) return 'left'
        throw new Error(`rtl with ${stack.length} bytes on the stack`)
      default: throw new Error(`opcode ${op.toString(16)}`)
    }
  }
  throw new Error('ran too long')
}

// The delay the animation code a jsr at `site` stores (sta SPAcnt,x), for a frame of delay `delay` at `timestep`, in
// the object's animation `spa` (lda SPA,x).
function storedDelay(rom: Uint8Array, site: number, delay: number, timestep: number, spa = 0): number {
  expect(rom[site]).toBe(0x20)
  let pc = loRomOffset((site >> 15) | 0x80, rom[site + 1] | (rom[site + 2] << 8))
  let [a, z] = [delay, false]
  const stack: number[] = []
  for (let steps = 0; steps < 20; steps++) {
    const op = rom[pc]
    const w = rom[pc + 1] | (rom[pc + 2] << 8)
    switch (op) {
      case 0x48: stack.push(a); pc += 1; break
      case 0x68: a = stack.pop()!; pc += 1; break
      case 0xad: a = timestep; pc += 3; break
      case 0xbd: a = spa; pc += 3; break
      case 0xc9: z = a === w; pc += 3; break
      case 0xd0: pc += 2; if (!z) pc += (rom[pc - 1] ^ 0x80) - 0x80; break
      case 0xf0: pc += 2; if (z) pc += (rom[pc - 1] ^ 0x80) - 0x80; break
      case 0x80: pc += 2 + ((rom[pc + 1] ^ 0x80) - 0x80); break
      case 0x09: a |= w; pc += 3; break
      case 0x9d: return a
      default: throw new Error(`opcode ${op.toString(16)}`)
    }
  }
  throw new Error('ran too long')
}

// The collision code a jsl at `site` calls, run on `memory` (words by address) for the player at X: A and Z coming out.
function collide(rom: Uint8Array, site: number, x: number, memory: Map<number, number>): { a: number; z: boolean } {
  expect(rom[site]).toBe(0x22)
  let pc = loRomOffset(rom[site + 3], rom[site + 1] | (rom[site + 2] << 8))
  let [a, z, c] = [0, false, false]
  const read = (address: number) => {
    const value = memory.get(address)
    if (value === undefined) throw new Error(`reads ${address.toString(16)}`)
    z = value === 0
    return value
  }
  const compare = (left: number, right: number) => {
    z = left === right
    c = left >= right
  }
  for (let steps = 0; steps < 80; steps++) {
    const op = rom[pc]
    const w = rom[pc + 1] | (rom[pc + 2] << 8)
    const far = w | (rom[pc + 3] << 16)
    const branch = (taken: boolean) => {
      pc += 2
      if (taken) pc += (rom[pc - 1] ^ 0x80) - 0x80
    }
    switch (op) {
      case 0xad: a = read(w); pc += 3; break
      case 0xbd: a = read(w + x); pc += 3; break
      case 0x9d: memory.set(w + x, a); pc += 3; break
      case 0xbf: a = read(far + x); pc += 4; break
      case 0x9f: memory.set(far + x, a); pc += 4; break
      case 0xa9: a = w; z = a === 0; pc += 3; break
      case 0xc9: compare(a, w); pc += 3; break
      case 0xe0: compare(x, w); pc += 3; break
      case 0xdf: compare(a, memory.get(far + x) ?? 0x5555); pc += 4; break
      case 0x89: z = (a & w) === 0; pc += 3; break
      case 0x3a: a = (a - 1) & 0xffff; z = a === 0; pc += 1; break
      case 0x4a: c = (a & 1) === 1; a >>= 1; z = a === 0; pc += 1; break
      case 0xd0: branch(!z); break
      case 0xf0: branch(z); break
      case 0x90: branch(!c); break
      case 0xb0: branch(c); break
      case 0x6b: return { a, z }
      default: throw new Error(`opcode ${op.toString(16)}`)
    }
  }
  throw new Error('ran too long')
}

describe.skipIf(ROMS.length === 0)('the SNES 60 fps timing fixes (SA-1)', () => {
  it.each(ROMS.filter((name) => !SA1.includes(name)))('are not offered on %s, which runs a step every other frame', (name) => {
    const rom = open(name)
    const state = detectSnesHacks(rom.bytes)
    expect(state.notOffered?.sixtyFpsFixes).toMatch(/SA-1/)
    expect(state.unknown).not.toContain('sixtyFpsFixes')
    expect(() => applySnesHacks(rom, ON)).toThrow(SnesHackError)
  })

  it.each(ROMS.filter((name) => SA1.includes(name)))('go in, keep the original game\'s rate a second, and come out, in %s', (name) => {
    const rom = open(name)
    expect(detectSnesHacks(rom.bytes).choices.sixtyFpsFixes).toBe(false)
    // Alone they are refused: they need the puck friction fix.
    expect(() => applySnesHacks(rom, { sixtyFpsFixes: true })).toThrow(/cannot go in without its puck friction part/)
    const on = applySnesHacks(rom, ON)
    expect(detectSnesHacks(reopen(on).bytes).choices.sixtyFpsFixes).toBe(true)
    expect(detectSnesHacks(reopen(on).bytes).unknown).toEqual(detectSnesHacks(rom.bytes).unknown)
    const before = plain(rom)
    const after = plain(on)

    // Animations: .3x's sta SPAcnt,x becomes jsr to code that stores the delay with bit 0 set at timestep 1, else as
    // it is. updateanim then takes 1 a frame, so a frame of delay D lasts (D or 1) + 1 = 2 x (D / 2 + 1) frames from its
    // own start, as at timestep 2 in the original game.
    const anim = find(before, 'a4..c8c8b7..890080f00449ffff1a9d....a5..9d') + 15
    expect(after[anim]).toBe(0x20)
    for (const delay of [0, 1, 3, 4, 5, 8, 20]) {
      const stored = storedDelay(after, anim, delay, 1)
      expect(stored + 1, `delay ${delay}`).toBe(2 * (Math.floor(delay / 2) + 1))
      expect(storedDelay(after, anim, delay, 2)).toBe(delay)
      expect(storedDelay(after, anim, delay, 3)).toBe(delay)
    }
    // The faceoff swing (faceoffinput's lda #SPAfaceoff) keeps the SA-1's timing; the reverse pull is timed as the rest.
    const swing = find(before, 'a901009d....a9....5c......a9....5c......6b')
    const swingSpa = before[swing + 7] | (before[swing + 8] << 8)
    const reverseSpa = before[swing + 14] | (before[swing + 15] << 8)
    for (const delay of [2, 6, 10]) {
      expect(storedDelay(after, anim, delay, 1, swingSpa), `swing ${delay}`).toBe(delay)
      expect(storedDelay(after, anim, delay, 1, reverseSpa), `reverse ${delay}`).toBe(delay | 1)
    }

    // Stick-check steals: no roll on odd steps at timestep 1 (A comes back $FFFF; the cmp #3 / bcs then fails), else the
    // game's own.
    const steal = find(before, '38e5..1869240022......c90300b0..') + 7
    for (const range of [20, 40]) {
      expect(run(after, steal, range, 1, 1)).toEqual({ a: 0xffff, n: true })
      for (const [timestep, frames] of [[1, 0], [2, 0], [2, 1]]) expect(run(after, steal, range, timestep, frames)).toMatchObject({ a: range })
    }

    // The carried puck, x and y: a quarter of the gap, but none on odd steps at timestep 1.
    const closeX = find(before, 'ed....4a4a890020f0030900c0186d....8d....') + 3
    const closeY = closeX + find(before.subarray(closeX), 'ed....4a4a890020f0030900c0186d....8d....') + 3
    for (const close of [closeX, closeY]) {
      for (const gap of [1024, 3, 0, 0x10000 - 1024, 0x10000 - 1]) {
        const quarter = (((gap ^ 0x8000) - 0x8000) >> 2) & 0xffff
        expect(run(after, close, gap, 1, 1)).toMatchObject({ a: 0 })
        for (const [timestep, frames] of [[1, 0], [2, 0], [2, 1]]) expect(run(after, close, gap, timestep, frames)).toMatchObject({ a: quarter })
      }
    }

    // A goalie you control, stopping: leaves on odd steps at timestep 1, else halves as before.
    const stop = find(before, 'bd....c900806a9d....bd....c900806a9d....6b')
    expect(run(after, stop, 0, 1, 1)).toBe('left')
    expect(run(after, stop, 0, 1, 2)).not.toBe('left')
    expect(run(after, stop, 0, 2, 1)).not.toBe('left')

    // Collisions between players: none on odd steps at timestep 1 (A not 0, for the bne out), else the flags as before.
    const contact = find(before, 'bd8372890080d005e0180090016b')
    // Two who touched go back to their places two frames before, kept on the odd step; or one step's, as the game has it.
    const back = find(before, 'bd....c9....b00cbd....9d....bd....9d....6b') + 8
    const word = (at: number) => before[at] | (before[at + 1] << 8)
    const [oldX, nowX, oldY, nowY] = [1, 4, 7, 10].map((i) => word(back + i))
    const gateAt = loRomOffset(after[contact + 3], after[contact + 1] | (after[contact + 2] << 8))
    const [stepAt, framesAt] = [1, 9].map((i) => after[gateAt + i] | (after[gateAt + i + 1] << 8))
    const play = (x: number, steps: [number, number][]) => {
      const memory = new Map<number, number>([[0x7283 + x, 0x1234]])
      steps.forEach(([timestep, frames], i) => {
        for (const [address, value] of [[stepAt, timestep], [framesAt, frames]]) memory.set(address, value)
        // Each step moves the player 10 across and 1 down from 100, 200.
        memory.set(oldX + x, 100 + 10 * i).set(nowX + x, 110 + 10 * i).set(oldY + x, 200 + i).set(nowY + x, 201 + i)
        const { a, z } = collide(after, contact, x, memory)
        const skipped = timestep === 1 && frames % 2 === 1
        expect([a, z]).toEqual(skipped ? [1, false] : [0x1234, true])
        if (!skipped) collide(after, back, x, memory)
      })
      // What is kept goes to BW-RAM, and only to its own words there.
      const kept = [...memory.keys()].filter((address) => address > 0xffff)
      const skips = x < 24 && steps.some(([timestep, frames]) => timestep === 1 && frames % 2 === 1)
      expect(kept).toEqual(skips ? [0x405850 + x, 0x405868 + x, 0x405880 + x] : [])
      return [memory.get(nowX + x), memory.get(nowY + x)]
    }
    for (const x of [0, 10, 22]) {
      expect(play(x, [[1, 7], [1, 8]])).toEqual([100, 200])
      expect(play(x, [[1, 6], [1, 7], [1, 8]])).toEqual([110, 201])
      // No skipped step just before, or the original's timestep: one step.
      expect(play(x, [[1, 8]])).toEqual([100, 200])
      expect(play(x, [[1, 5], [1, 8]])).toEqual([110, 201])
      expect(play(x, [[1, 7], [2, 8]])).toEqual([110, 201])
      expect(play(x, [[2, 7], [2, 8]])).toEqual([110, 201])
    }
    // The puck and the rest, past the 12 players: one step.
    expect(play(24, [[1, 7], [1, 8]])).toEqual([110, 201])

    // The bytes changed in place.
    const at = (pattern: string, offset: number) => find(before, pattern) + offset
    expect(after[at('a5..22......c9040090..a5..22......c90400b0..', 18)]).toBe(0x00)
    expect(after[at('9c....9c....a978008d....a900008f......', 7)]).toBe(0xf0)
    expect(after[at('a900008f......a978008d....', 8)]).toBe(0xf0)
    expect(after[at('22......29800fd0..80..22......290006d0..', 5)]).toBe(0xc0)
    expect(after[at('22......29800fd0..80..22......290006d0..', 17)]).toBe(0x07)
    // Left as they are (Match Viewer): the penalty shot's drift-back, the computer's chase and the new spots.
    expect(after[at('af......1a8f......c93000 90..'.replace(' ', ''), 10)]).toBe(0x30)
    expect(after[at('22......a5..c90200b0..a9f0009d', 7)]).toBe(0x02)
    expect(after[at('a5..dd....d0..ad....c90002b0..', 12)]).toBe(0x02)
    // The skating energy: the original's and #$3F becomes #$7F, where the ROM has it (not McMarkis's fixed form).
    const drain = /af[0-9a-f]{6}f0[0-9a-f]{2}ad[0-9a-f]{4}293f00/.exec(Buffer.from(before).toString('hex'))
    if (drain) expect(after[drain.index / 2 + 10]).toBe(0x7f)
    else expect(Buffer.from(before).toString('hex')).toMatch(/297f00c5/)

    expect(same(applySnesHacks(reopen(on), OFF), rom)).toBe(0)

    // The version of the morning of 4 December: no collisions on odd steps, but one step back. Then the versions before
    // it: player collisions as the game has them. On, as an earlier version, kept by other changes, updated to this one
    // or taken out.
    const older = reopen(on).bytes.slice()
    const hex = (at: number, n: number) => Buffer.from(older.subarray(at, at + n)).toString('hex')
    const target = (at: number) => loRomOffset(older[at + 3], older[at + 1] | (older[at + 2] << 8))
    // Each piece of new code ends at its rtl, with the next right after it or free room.
    const gateCode = target(contact)
    const backCode = target(back)
    expect(backCode).toBeGreaterThan(gateCode)
    // The gate, its bne going as far as that version's .keep.
    const gateStart = `${hex(gateCode, 7)}0a${hex(gateCode + 8, 4)}`
    older.fill(0xff, gateCode, backCode)
    expect(hex(backCode + 44, 13)).toBe(Buffer.from(before.subarray(back, back + 13)).toString('hex'))
    older.fill(0xff, backCode, backCode + 57)
    older.set(before.subarray(back, back + 12), back)
    older.set(Buffer.from(gateStart + '9004' + 'a901006b' + 'bd83728900806b', 'hex'), gateCode)
    const oneBack = reopen({ ...on, bytes: older.slice() })
    const oneBackState = detectSnesHacks(oneBack.bytes)
    expect(oneBackState.choices.sixtyFpsFixes).toBe(true)
    expect(oneBackState.vaultVersions).toContain('sixtyFpsFixes')
    expect(oneBackState.unknown).toEqual(detectSnesHacks(rom.bytes).unknown)
    expect(same(applySnesHacks(oneBack, ON), oneBack)).toBe(0)
    expect(same(applySnesHacks(oneBack, ON, true), on)).toBe(0)
    expect(same(applySnesHacks(oneBack, OFF), rom)).toBe(0)
    older.fill(0xff, gateCode, gateCode + 25)
    older.set(Buffer.from('bd8372890080', 'hex'), contact)
    const apart = reopen({ ...on, bytes: older.slice() })
    const apartState = detectSnesHacks(apart.bytes)
    expect(apartState.choices.sixtyFpsFixes).toBe(true)
    expect(apartState.vaultVersions).toContain('sixtyFpsFixes')
    expect(apartState.unknown).toEqual(detectSnesHacks(rom.bytes).unknown)
    expect(same(applySnesHacks(apart, ON), apart)).toBe(0)
    expect(same(applySnesHacks(apart, ON, true), on)).toBe(0)
    expect(same(applySnesHacks(apart, OFF), rom)).toBe(0)

    // The versions before 2 December: 1/8 + 1/128 of the carried puck's gap a frame too.
    const ts = hex(target(steal) + 2, 2)
    const oldClose = `48ad${ts}c90100d02568${'c900806a'.repeat(3)}48${'c900806a'.repeat(4)}1863018301686b` + '684a4a890020f0030900c06b'
    let spare = Buffer.from(older).indexOf(Buffer.alloc(400, 0xff)) + 100
    for (const at of [closeX, closeY]) {
      older.fill(0xff, target(at), target(at) + 32)
      older.set(Buffer.from(oldClose, 'hex'), spare)
      older.set([spare & 0xff, ((spare >> 8) & 0x7f) | 0x80, (spare >> 15) | 0x80], at + 1)
      spare += oldClose.length / 2
    }
    const earlier = reopen({ ...on, bytes: older })
    const earlierState = detectSnesHacks(earlier.bytes)
    expect(earlierState.choices.sixtyFpsFixes).toBe(true)
    expect(earlierState.vaultVersions).toContain('sixtyFpsFixes')
    expect(earlierState.unknown).toEqual(detectSnesHacks(rom.bytes).unknown)
    expect(same(applySnesHacks(earlier, ON, true), on)).toBe(0)
    expect(same(applySnesHacks(earlier, OFF), rom)).toBe(0)

    // The first version (1 December morning), which timed the swing too: pha / lda timestep / cmp #1 / bne plain /
    // pla / ora #1 / bra store / plain: pla / store: sta SPAcnt,x / rts. On, as an earlier version, and updated to this one.
    const bytes = reopen(on).bytes.slice()
    const animAt = loRomOffset((anim >> 15) | 0x80, bytes[anim + 1] | (bytes[anim + 2] << 8))
    const timestep = Buffer.from(bytes.subarray(animAt + 2, animAt + 4)).toString('hex')
    const spaCnt = Buffer.from(bytes.subarray(animAt + 25, animAt + 27)).toString('hex')
    expect(bytes[animAt + 24]).toBe(0x9d)
    bytes.set(Buffer.from(`48ad${timestep}c90100d006680901008001689d${spaCnt}60` + 'ff'.repeat(8), 'hex'), animAt)
    const first = reopen({ ...on, bytes })
    const firstState = detectSnesHacks(first.bytes)
    expect(firstState.choices.sixtyFpsFixes).toBe(true)
    expect(firstState.vaultVersions).toContain('sixtyFpsFixes')
    expect(firstState.unknown).toEqual(detectSnesHacks(rom.bytes).unknown)
    expect(same(applySnesHacks(first, ON, true), on)).toBe(0)
    expect(same(applySnesHacks(first, OFF), rom)).toBe(0)
    // Turning the friction fix off on the page turns the timing fixes off with it.
    expect(withSnesHackChoice(detectSnesHacks(reopen(on).bytes).choices, 'puckFrictionFix', false).sixtyFpsFixes).toBe(false)
    // One option on the pages: off takes the friction part with it, and a change lists it once.
    expect(withSnesHackChoice(detectSnesHacks(reopen(on).bytes).choices, 'sixtyFpsFixes', false).puckFrictionFix).toBe(false)
    expect(snesHackDifferences(plainRom(rom), plainRom(on))).toEqual(['SA-1 timing fixes: off to on.'])
    expect(snesHackShown('puckFrictionFix', detectSnesHacks(reopen(on).bytes).choices)).toBe(false)
    expect(snesHackShown('puckFrictionFix', { ...detectSnesHacks(reopen(on).bytes).choices, sixtyFpsFixes: false })).toBe(true)
  })

  it.each(SA1.filter((name) => ROMS.includes(name)).slice(0, 1))('go with every other SNES hack, in and out, either way round, in %s', (name) => {
    const rom = open(name)
    const hacks = otherSnesHacks(rom, ['sixtyFpsFixes'])
    for (const hack of hacks) {
      // The fights' options go with fighting on, and NOSE4Web's fights cannot go into the SA-1 builds (they have theirs).
      if (FIGHT_HOOKERS.includes(hack)) continue
      const base = snesHackBase(rom, hack)
      const baseState = detectSnesHacks(base.bytes)
      // The fixes after the other.
      const both = applySnesHacks(base, ON)
      const read = detectSnesHacks(reopen(both).bytes)
      expect(read.unknown, hack).toEqual(baseState.unknown)
      expect(read.choices, hack).toEqual({ ...baseState.choices, ...ON })
      expect(same(applySnesHacks(reopen(both), { sixtyFpsFixes: false, puckFrictionFix: baseState.choices.puckFrictionFix }), base), hack).toBe(0)
      // The other after the fixes, with what it needs, as the Hacks page turns it on.
      const fixes = reopen(applySnesHacks(rom, ON))
      const other = applySnesHacks(fixes, withSnesHackChoice(detectSnesHacks(fixes.bytes).choices, hack, true))
      const otherState = detectSnesHacks(reopen(other).bytes)
      expect(otherState.choices[hack], hack).toBe(true)
      expect(otherState.choices.sixtyFpsFixes, hack).toBe(true)
      expect(otherState.unknown, hack).toEqual(baseState.unknown)
    }
  }, 600_000)

  it.each(SA1.filter((name) => ROMS.includes(name)).slice(0, 1))('keep the skating energy options working, in %s', (name) => {
    const rom = open(name)
    // Skating costs no energy (the drain's bne becomes bra) and the energy options read the drain with the fixes' #$7F.
    for (const choices of [{ noSkatingDrain: true }, { noSkatingDrain: true, energySpeed: true }]) {
      const first = applySnesHacks(reopen(applySnesHacks(rom, ON)), choices)
      const second = applySnesHacks(reopen(applySnesHacks(rom, choices)), ON)
      for (const p of [first, second]) expect(detectSnesHacks(reopen(p).bytes).choices).toMatchObject({ ...choices, ...ON })
      expect(Buffer.compare(buildRom(first), buildRom(second))).toBe(0)
    }
    const hit = applySnesHacks(reopen(applySnesHacks(rom, ON)), {}, false, { hitEnergy: 204 })
    expect(detectSnesHacks(reopen(hit).bytes).amounts!.hitEnergy).toBe(204)
  }, 120_000)
})
