// A small interpreter of the Motorola 68000, for tests that run a hack's new machine code over made-up games. It knows
// the instructions compilers and the NHL games use for plain work (no supervisor state, no exceptions, no decimal
// arithmetic), and throws on any other. Addresses are 24 bits; the RAM is $FF0000-$FFFFFF, anything else the ROM.
export type Size = 1 | 2 | 4
const MASK = { 1: 0xff, 2: 0xffff, 4: 0xffffffff } as const
const SIGN = { 1: 0x80, 2: 0x8000, 4: 0x80000000 } as const
const extend = (value: number, size: Size) => (size === 1 ? (value << 24) >> 24 : size === 2 ? (value << 16) >> 16 : value | 0)

export class M68k {
  readonly d = new Uint32Array(8)
  readonly a = new Uint32Array(8)
  readonly ram = new Uint8Array(0x10000)
  // Since call(): the lowest address written of the 2 KB under the stack's top, and every other RAM word written.
  readonly written = new Set<number>()
  lowestStack = 0xffffff
  private stackTop = 0
  pc = 0
  private n = false
  private z = false
  private v = false
  private c = false
  private x = false
  private readonly rom: Uint8Array
  // Routines not run but played by the test: at their address, the call does this and returns.
  private readonly stubs: Map<number, (cpu: M68k) => void>
  // Writes to the Genesis's video ports ($C00000-$C0001F), where a test watches them; otherwise they throw.
  io?: (at: number, size: Size, value: number) => void
  // Reads of the video ports, where a test plays them; otherwise they read as ROM.
  ioRead?: (at: number, size: Size) => number
  // The status register's interrupt mask (move to / from SR), kept apart from the flags.
  mask = 0x2700
  // Each instruction's address before it runs, where a test wants it.
  trace?: (pc: number) => void

  constructor(rom: Uint8Array, stubs: Record<number, (cpu: M68k) => void> = {}) {
    this.rom = rom
    this.stubs = new Map(Object.entries(stubs).map(([at, stub]) => [Number(at), stub]))
  }

  read(at: number, size: Size): number {
    let value = 0
    at &= 0xffffff
    if (size > 1 && at & 1) throw new Error(`odd address ${at.toString(16)} read at ${this.pc.toString(16)}`)
    if (this.ioRead && at >= 0xc00000 && at < 0xc00020) return this.ioRead(at, size) >>> 0
    for (let i = 0; i < size; i++) value = value * 256 + (at + i >= 0xff0000 ? this.ram[(at + i) & 0xffff] : (this.rom[at + i] ?? 0xff))
    return value
  }
  write(at: number, size: Size, value: number): void {
    at &= 0xffffff
    if (size > 1 && at & 1) throw new Error(`odd address ${at.toString(16)} written at ${this.pc.toString(16)}`)
    if (this.io && at >= 0xc00000 && at < 0xc00020) return this.io(at, size, value >>> 0)
    if (at < 0xff0000) throw new Error(`write to ${at.toString(16)} at ${this.pc.toString(16)}`)
    if (at < this.stackTop && at >= this.stackTop - 0x800) this.lowestStack = Math.min(this.lowestStack, at)
    else this.written.add(at & 0xfffe)
    for (let i = size - 1; i >= 0; i--) {
      this.ram[(at + i) & 0xffff] = value & 0xff
      value = Math.floor(value / 256)
    }
  }
  private fetch(): number {
    const word = this.read(this.pc, 2)
    this.pc += 2
    return word
  }
  private immediate(size: Size): number {
    return size === 4 ? this.fetch() * 65536 + this.fetch() : this.fetch() & MASK[size]
  }
  private index(base: number): number {
    const word = this.fetch()
    const reg = (word & 0x8000 ? this.a : this.d)[(word >> 12) & 7]
    return (base + (word & 0x800 ? reg : extend(reg, 2)) + extend(word, 1)) >>> 0
  }
  // An operand: a register, or the address of its memory (worked out once, so it can be read and then written).
  private operand(mode: number, reg: number, size: Size): { get(): number; set(value: number): void; at?: number } {
    const { d, a } = this
    if (mode === 0) return { get: () => d[reg] & MASK[size], set: (value) => void (d[reg] = ((d[reg] & ~MASK[size]) | (value & MASK[size])) >>> 0) }
    if (mode === 1) return { get: () => a[reg] & MASK[size], set: (value) => void (a[reg] = extend(value, size)) }
    if (mode === 7 && reg === 4) {
      const value = this.immediate(size)
      return { get: () => value, set: () => { throw new Error('write to an immediate') } }
    }
    const step = size === 1 && reg === 7 ? 2 : size
    let at: number
    if (mode === 2) at = a[reg]
    else if (mode === 3) {
      at = a[reg]
      a[reg] += step
    } else if (mode === 4) at = a[reg] -= step
    else if (mode === 5) at = a[reg] + extend(this.fetch(), 2)
    else if (mode === 6) at = this.index(a[reg])
    else if (reg === 0) at = extend(this.fetch(), 2)
    else if (reg === 1) at = this.immediate(4)
    else if (reg === 2) {
      const base = this.pc
      at = base + extend(this.fetch(), 2)
    } else at = this.index(this.pc)
    at >>>= 0
    return { get: () => this.read(at, size) >>> 0, set: (value) => this.write(at, size, value >>> 0), at }
  }
  private logic(value: number, size: Size): number {
    this.n = (value & SIGN[size]) !== 0
    this.z = (value & MASK[size]) === 0
    this.v = this.c = false
    return value
  }
  // to + from, to - from: the result, and the flags. A comparison leaves X.
  private add(to: number, from: number, size: Size): number {
    const mask = MASK[size] >>> 0
    const sum = (to & mask) >>> 0
    const other = (from & mask) >>> 0
    const result = sum + other
    this.c = this.x = result > mask
    this.logicKeepC(result, size)
    this.v = (~(to ^ from) & (to ^ result) & SIGN[size]) !== 0
    return (result & mask) >>> 0
  }
  private subtract(to: number, from: number, size: Size, compare = false): number {
    const mask = MASK[size] >>> 0
    const borrow = (to & mask) >>> 0 < (from & mask) >>> 0
    const result = (to - from) & mask
    this.c = borrow
    if (!compare) this.x = borrow
    this.logicKeepC(result, size)
    this.v = ((to ^ from) & (to ^ result) & SIGN[size]) !== 0
    return result >>> 0
  }
  private logicKeepC(value: number, size: Size): void {
    this.n = (value & SIGN[size]) !== 0
    this.z = (value & MASK[size]) === 0
  }
  private condition(cc: number): boolean {
    const { n, z, v, c } = this
    const yes = [true, !c && !z, !c, !z, !v, !n, n === v, n === v && !z][cc >> 1]
    return cc & 1 ? !yes : yes
  }
  push(value: number): void {
    this.a[7] -= 4
    this.write(this.a[7], 4, value >>> 0)
  }
  private pop(): number {
    const value = this.read(this.a[7], 4)
    this.a[7] += 4
    return value
  }

  // Calls a routine and runs until it returns.
  call(at: number, most = 5_000_000): void {
    const back = 0xfffffe
    this.stackTop = this.a[7] & 0xffffff
    this.lowestStack = this.stackTop
    this.written.clear()
    this.push(back)
    this.pc = at
    for (let i = 0; this.pc !== back; i++) {
      if (i > most) throw new Error(`still running at ${this.pc.toString(16)} after ${most} instructions`)
      const stub = this.stubs.get(this.pc)
      if (stub) {
        stub(this)
        this.pc = this.pop()
      } else {
        this.trace?.(this.pc)
        this.step()
      }
    }
  }

  private step(): void {
    const from = this.pc
    const op = this.fetch()
    const { d, a } = this
    const mode = (op >> 3) & 7
    const reg = op & 7
    const high = (op >> 9) & 7
    const unknown = () => new Error(`68000 opcode ${op.toString(16)} at ${from.toString(16)} is not in the interpreter`)
    const sizeBits = (op >> 6) & 3
    const size = ([1, 2, 4, 0] as const)[sizeBits] as Size
    const group = op >> 12
    if (group === 0) {
      if (op & 0x100 || (op & 0xf00) === 0x800) {
        // btst, bchg, bclr, bset: a bit of a long in a register, of a byte in memory
        if (op & 0x100 && mode === 1) throw unknown()
        const bit = op & 0x100 ? d[high] : this.fetch()
        const what = this.operand(mode, reg, mode === 0 ? 4 : 1)
        const mask = 2 ** (bit & (mode === 0 ? 31 : 7))
        const value = what.get()
        this.z = (value & mask) === 0
        if (sizeBits === 1) what.set((value ^ mask) >>> 0)
        if (sizeBits === 2) what.set((value & ~mask) >>> 0)
        if (sizeBits === 3) what.set((value | mask) >>> 0)
        return
      }
      if (sizeBits === 3 || (mode === 7 && reg === 4)) throw unknown()
      const value = this.immediate(size)
      const what = this.operand(mode, reg, size)
      if (high === 0) what.set(this.logic(what.get() | value, size))
      else if (high === 1) what.set(this.logic(what.get() & value, size))
      else if (high === 2) what.set(this.subtract(what.get(), value, size))
      else if (high === 3) what.set(this.add(what.get(), value, size))
      else if (high === 5) what.set(this.logic(what.get() ^ value, size))
      else if (high === 6) this.subtract(what.get(), value, size, true)
      else throw unknown()
      return
    }
    if (group <= 3) {
      const moved = ([0, 1, 4, 2] as const)[group] as Size
      const value = this.operand(mode, reg, moved).get()
      const toMode = (op >> 6) & 7
      if (toMode === 1) a[high] = extend(value, moved)
      else this.operand(toMode, high, moved).set((this.logic(value, moved) & MASK[moved]) >>> 0)
      return
    }
    if (group === 4) {
      if (op === 0x4e75) this.pc = this.pop()
      else if (op === 0x4e71) return
      else if ((op & 0xffc0) === 0x40c0) {
        // move from SR: the mask and the flags
        const flags = (this.x ? 16 : 0) | (this.n ? 8 : 0) | (this.z ? 4 : 0) | (this.v ? 2 : 0) | (this.c ? 1 : 0)
        this.operand(mode, reg, 2).set(this.mask | flags)
      } else if ((op & 0xffc0) === 0x46c0) {
        // move to SR
        const value = this.operand(mode, reg, 2).get()
        this.mask = value & 0xff00
        this.x = (value & 16) !== 0
        this.n = (value & 8) !== 0
        this.z = (value & 4) !== 0
        this.v = (value & 2) !== 0
        this.c = (value & 1) !== 0
      }
      else if ((op & 0xffc0) === 0x4e80) {
        const to = this.operand(mode, reg, 4).at!
        this.push(this.pc)
        this.pc = to & 0xffffff
      } else if ((op & 0xffc0) === 0x4ec0) this.pc = this.operand(mode, reg, 4).at! & 0xffffff
      else if ((op & 0x1c0) === 0x1c0) a[high] = this.operand(mode, reg, 4).at!
      else if ((op & 0xfff8) === 0x4840) d[reg] = this.logic(((d[reg] >>> 16) | (d[reg] << 16)) >>> 0, 4)
      else if ((op & 0xfff8) === 0x4880) d[reg] = ((d[reg] & 0xffff0000) | (this.logic(extend(d[reg], 1), 2) & 0xffff)) >>> 0
      else if ((op & 0xfff8) === 0x48c0) d[reg] = this.logic(extend(d[reg], 2), 4)
      else if ((op & 0xfb80) === 0x4880) this.movem(op, mode, reg)
      else if ((op & 0xff00) === 0x4200 && sizeBits < 3) this.operand(mode, reg, size).set(this.logic(0, size))
      else if ((op & 0xff00) === 0x4400 && sizeBits < 3) {
        const what = this.operand(mode, reg, size)
        what.set(this.subtract(0, what.get(), size))
      } else if ((op & 0xff00) === 0x4600 && sizeBits < 3) {
        const what = this.operand(mode, reg, size)
        what.set(this.logic(~what.get(), size))
      } else if ((op & 0xff00) === 0x4a00 && sizeBits < 3) this.logic(this.operand(mode, reg, size).get(), size)
      else throw unknown()
      return
    }
    if (group === 5) {
      if (sizeBits < 3) {
        const by = high || 8
        if (mode === 1) {
          a[reg] += op & 0x100 ? -by : by
          return
        }
        const what = this.operand(mode, reg, size)
        what.set(op & 0x100 ? this.subtract(what.get(), by, size) : this.add(what.get(), by, size))
      } else if (mode === 1) {
        const base = this.pc
        const by = extend(this.fetch(), 2)
        if (this.condition((op >> 8) & 15)) return
        const left = (d[reg] - 1) & 0xffff
        d[reg] = ((d[reg] & 0xffff0000) | left) >>> 0
        if (left !== 0xffff) this.pc = base + by
      } else this.operand(mode, reg, 1).set(this.condition((op >> 8) & 15) ? 0xff : 0)
      return
    }
    if (group === 6) {
      const base = this.pc
      const by = op & 0xff ? extend(op, 1) : extend(this.fetch(), 2)
      const cc = (op >> 8) & 15
      if (cc === 1) this.push(this.pc)
      if (cc === 1 || this.condition(cc)) this.pc = base + by
      return
    }
    if (group === 7) {
      d[high] = this.logic(extend(op, 1), 4)
      return
    }
    if (group === 14) {
      if (sizeBits === 3) throw unknown()
      this.shift(op, size)
      return
    }
    const toMemory = (op & 0x100) !== 0
    if (sizeBits === 3) {
      if (group === 8 || group === 12) {
        if (toMemory && group === 12) throw unknown()
        const by = this.operand(mode, reg, 2).get()
        if (toMemory) {
          // divs.w: the remainder has the dividend's sign.
          const [value, divisor] = [d[high] | 0, extend(by, 2)]
          if (divisor === 0) throw new Error(`division by zero at ${from.toString(16)}`)
          const quotient = Math.trunc(value / divisor)
          if (quotient > 0x7fff || quotient < -0x8000) this.v = true
          else {
            this.logic(quotient, 2)
            d[high] = ((value % divisor) & 0xffff) * 65536 + (quotient & 0xffff)
          }
        } else if (group === 12) d[high] = this.logic((d[high] & 0xffff) * by, 4)
        else {
          if (by === 0) throw new Error(`division by zero at ${from.toString(16)}`)
          const quotient = Math.floor(d[high] / by)
          if (quotient > 0xffff) this.v = true
          else {
            this.logic(quotient, 2)
            d[high] = (d[high] % by) * 65536 + quotient
          }
        }
        return
      }
      const by: Size = toMemory ? 4 : 2
      const value = extend(this.operand(mode, reg, by).get(), by)
      if (group === 13) a[high] += value
      else if (group === 9) a[high] -= value
      else if (group === 11) this.subtract(a[high], value, 4, true)
      else throw unknown()
      return
    }
    if (group === 12 && toMemory && (op & 0x30) === 0) {
      const [one, two] = sizeBits === 1 ? (mode === 0 ? [d, d] : [a, a]) : [d, a]
      const kept = one[high]
      one[high] = two[reg]
      two[reg] = kept
      return
    }
    if (toMemory && mode < 2 && group !== 11) throw unknown()
    const what = this.operand(mode, reg, size)
    const into = toMemory ? what : this.operand(0, high, size)
    const by = toMemory ? d[high] & MASK[size] : what.get()
    if (group === 8) into.set(this.logic(into.get() | by, size))
    else if (group === 12) into.set(this.logic(into.get() & by, size))
    else if (group === 13) into.set(this.add(into.get(), by, size))
    else if (group === 9) into.set(this.subtract(into.get(), by, size))
    else if (group === 11 && !toMemory) this.subtract(into.get(), by, size, true)
    else if (group === 11 && mode !== 1) into.set(this.logic(into.get() ^ by, size))
    else throw unknown()
  }

  private shift(op: number, size: Size): void {
    const { d } = this
    const reg = op & 7
    const high = (op >> 9) & 7
    const count = op & 0x20 ? d[high] & 63 : high || 8
    const left = (op & 0x100) !== 0
    const kind = (op >> 3) & 3
    const bits = size * 8
    let value = (d[reg] & MASK[size]) >>> 0
    this.c = false
    for (let i = 0; i < count; i++) {
      const out = left ? (value & SIGN[size]) !== 0 : (value & 1) !== 0
      const top = 2 ** (bits - 1)
      if (left) value = ((value * 2) % 2 ** bits) + (kind === 3 && out ? 1 : 0)
      else value = Math.floor(value / 2) + ((kind === 0 && value >= top) || (kind === 3 && out) ? top : 0)
      this.c = out
      if (kind !== 3) this.x = out
      if (kind === 2) throw new Error('roxl / roxr is not in the interpreter')
    }
    const carry = this.c
    this.logic(value, size)
    this.c = carry
    d[reg] = ((d[reg] & ~MASK[size]) | value) >>> 0
  }

  private movem(op: number, mode: number, reg: number): void {
    const size: Size = op & 0x40 ? 4 : 2
    const list = this.fetch()
    const registers = [...Array(16).keys()].map((i) => [i < 8 ? this.d : this.a, i & 7] as const)
    if (mode === 4) {
      let at = this.a[reg]
      for (let i = 0; i < 16; i++) {
        if (!((list >> i) & 1)) continue
        const [file, r] = registers[15 - i]
        at -= size
        const value = file[r]
        this.a[reg] = file === this.a && r === reg ? this.a[reg] : at
        this.write(at, size, size === 4 ? value : value & 0xffff)
      }
      this.a[reg] = at
      return
    }
    let at = mode === 3 ? this.a[reg] : this.operand(mode, reg, size).at!
    for (let i = 0; i < 16; i++) {
      if (!((list >> i) & 1)) continue
      const [file, r] = registers[i]
      if (op & 0x400) file[r] = extend(this.read(at, size), size)
      else this.write(at, size, size === 4 ? file[r] : file[r] & 0xffff)
      at += size
    }
    if (mode === 3) this.a[reg] = at
  }
}
