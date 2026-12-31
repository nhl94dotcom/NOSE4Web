// Small interpreters of the 65816 (the SNES's own, with the SA-1's memory on those builds) and the 68000 (the Genesis), to run a game's own routines from
// its ROM: the instructions those routines use, and an error at any other.

// ------------------------------------------------------------------- 65816
export class Snes {
  a = 0
  x = 0
  y = 0
  dbr = 0x80
  // The direct page: only tdc reads it (0; the SA-1 builds' $3000).
  dp = 0
  n = 0
  z = 0
  c = 0
  v = 0
  // 8-bit A, and 8-bit X and Y.
  m8 = false
  x8 = false
  wram = new Uint8Array(0x20000)
  bwram = new Uint8Array(0x40000)
  iram = new Uint8Array(0x800)
  stack: number[] = []
  // Where reads of n,s go (n added), outside the SNES's addresses: read() takes them from the stack.
  static readonly STACK = 0x1000000
  private product = 0
  private quotient = 0
  private divide = [0, 0]
  private factor = 0
  // Writes to the video ports ($2100-$21FF), where a test watches them; otherwise they throw.
  io?: (port: number, value: number) => void

  constructor(
    private rom: Uint8Array,
    private sa1: boolean,
  ) {}

  offset(address: number): number {
    const bank = address >>> 16
    if (this.sa1 && bank >= 0xc0) return address - 0xc00000
    return (bank & 0x7f) * 0x8000 + ((address & 0xffff) - 0x8000)
  }

  read(address: number): number {
    // Stack-relative (n,s): the stack's nth byte from the top, the last one pushed first.
    if (address >= Snes.STACK && address < Snes.STACK + 0x100) {
      const byte = this.stack[this.stack.length - (address - Snes.STACK)]
      if (byte === undefined) throw new Error(`read of ${address - Snes.STACK},s past the stack`)
      return byte
    }
    const bank = address >>> 16
    const low = address & 0xffff
    if (bank === 0x7e || bank === 0x7f) return this.wram[address - 0x7e0000]
    if (this.sa1 && bank >= 0x40 && bank < 0x44) return this.bwram[address - 0x400000]
    if (low >= 0x8000 || (this.sa1 && bank >= 0xc0)) return this.rom[this.offset(address)]
    if (low < 0x2000) return this.wram[low]
    if (this.sa1 && low >= 0x3000 && low < 0x3800) return this.iram[low - 0x3000]
    if (this.sa1 && low >= 0x6000) return this.bwram[low - 0x6000]
    if (low === 0x4214 || low === 0x4215) return (this.quotient >> ((low & 1) * 8)) & 0xff
    if (low === 0x4216 || low === 0x4217) return (this.product >> ((low & 1) * 8)) & 0xff
    throw new Error(`read of ${address.toString(16)}`)
  }

  write(address: number, value: number): void {
    value &= 0xff
    const bank = address >>> 16
    const low = address & 0xffff
    if (bank === 0x7e || bank === 0x7f) this.wram[address - 0x7e0000] = value
    else if (this.sa1 && bank >= 0x40 && bank < 0x44) this.bwram[address - 0x400000] = value
    else if (low < 0x2000) this.wram[low] = value
    else if (this.sa1 && low >= 0x3000 && low < 0x3800) this.iram[low - 0x3000] = value
    else if (this.sa1 && low >= 0x6000 && low < 0x8000) this.bwram[low - 0x6000] = value
    else if (this.io && (bank < 0x40 || (bank >= 0x80 && bank < 0xc0)) && low >= 0x2100 && low < 0x2200) this.io(low, value)
    else if (low === 0x4202) this.factor = value
    else if (low === 0x4203) this.product = this.factor * value
    else if (low === 0x4204 || low === 0x4205) this.divide[low & 1] = value
    else if (low === 0x4206) {
      const left = this.divide[0] | (this.divide[1] << 8)
      this.quotient = value === 0 ? 0xffff : Math.floor(left / value)
      this.product = value === 0 ? left : left % value
    } else throw new Error(`write of ${address.toString(16)}`)
  }

  word = (at: number) => this.read(at) | (this.read(at + 1) << 8)
  setWord(at: number, value: number) {
    this.write(at, value)
    this.write(at + 1, value >> 8)
  }

  // Runs the routine at the address, with its data bank, until its rtl; jsl to an address of `hooks` calls the hook.
  run(start: number, hooks: Map<number, () => void> = new Map(), most = 2000000): void {
    let pc = start
    const END = 0xffffff
    const push = (value: number, bytes: number) => {
      for (let i = bytes - 1; i >= 0; i--) this.stack.push((value >> (i * 8)) & 0xff)
    }
    const pull = (bytes: number) => {
      let value = 0
      for (let i = 0; i < bytes; i++) value |= this.stack.pop()! << (i * 8)
      return value
    }
    const depth = this.stack.length
    push(END, 3)
    const flags = (value: number, eight: boolean) => {
      this.z = (value & (eight ? 0xff : 0xffff)) === 0 ? 1 : 0
      this.n = value & (eight ? 0x80 : 0x8000) ? 1 : 0
    }
    const load = (at: number, eight: boolean) => (eight ? this.read(at) : this.word(at))
    const store = (at: number, value: number, eight: boolean) => {
      this.write(at, value)
      if (!eight) this.write(at + 1, value >> 8)
    }
    const setA = (value: number) => {
      this.a = this.m8 ? (this.a & 0xff00) | (value & 0xff) : value & 0xffff
      flags(value, this.m8)
    }
    const index = (value: number) => value & (this.x8 ? 0xff : 0xffff)
    for (let steps = 0; steps < most; steps++) {
      if (pc === END) {
        if (this.stack.length !== depth) throw new Error('stack left uneven')
        return
      }
      const at = pc
      const op = this.read(pc)
      const b = this.read(pc + 1)
      const w = this.word(pc + 1)
      const l = w | (this.read(pc + 3) << 16)
      const abs = (this.dbr << 16) | w
      const acc = () => (this.m8 ? this.a & 0xff : this.a)
      const branch = (taken: boolean) => (pc = (pc & 0xff0000) | ((pc + 2 + (taken ? (b << 24) >> 24 : 0)) & 0xffff))
      // The address of an A instruction by its low five bits, and its length; 0x09 is immediate.
      const mode = (): [number, number] => {
        switch (op & 0x1f) {
          case 0x05: return [b, 2]
          case 0x15: return [(b + this.x) & 0xffff, 2]
          case 0x0d: return [abs, 3]
          case 0x1d: return [abs + this.x, 3]
          case 0x19: return [abs + this.y, 3]
          case 0x0f: return [l, 4]
          case 0x1f: return [l + this.x, 4]
          case 0x07: return [this.word(b) | (this.read(b + 2) << 16), 2]
          case 0x17: return [(this.word(b) | (this.read(b + 2) << 16)) + this.y, 2]
          case 0x12: return [(this.dbr << 16) | this.word(b), 2]
          case 0x11: return [((this.dbr << 16) | this.word(b)) + this.y, 2]
          case 0x09: return [pc + 1, this.m8 ? 2 : 3]
          // n,s: read only (a write there throws, as the address is no memory).
          case 0x03: return [Snes.STACK + b, 2]
          default: throw new Error(`op ${op.toString(16)} at ${at.toString(16)}`)
        }
      }
      const add = (value: number) => {
        const top = this.m8 ? 0x100 : 0x10000
        const sum = acc() + value + this.c
        this.v = ~(acc() ^ value) & (acc() ^ sum) & (top >> 1) ? 1 : 0
        this.c = sum >= top ? 1 : 0
        setA(sum % top)
      }
      const compare = (left: number, right: number, eight: boolean) => {
        this.c = left >= right ? 1 : 0
        flags(left - right, eight)
      }
      const change = (address: number, length: number, by: (value: number, top: number) => number) => {
        const top = this.m8 ? 0x80 : 0x8000
        const value = by(load(address, this.m8), top) & (top * 2 - 1)
        store(address, value, this.m8)
        flags(value, this.m8)
        pc += length
      }
      const shifts: Record<number, (value: number, top: number) => number> = {
        0: (value, top) => ((this.c = value & top ? 1 : 0), value << 1),
        1: (value, top) => {
          const carry = this.c
          this.c = value & top ? 1 : 0
          return (value << 1) | carry
        },
        2: (value) => ((this.c = value & 1), value >> 1),
        3: (value, top) => {
          const carry = this.c
          this.c = value & 1
          return (value >> 1) | (carry ? top : 0)
        },
        6: (value) => value - 1,
        7: (value) => value + 1,
      }
      switch (op) {
        case 0x0a: case 0x2a: case 0x4a: case 0x6a: {
          const top = this.m8 ? 0x80 : 0x8000
          setA(shifts[op >> 5](acc(), top) & (top * 2 - 1))
          pc += 1
          continue
        }
        case 0x1a: setA(acc() + 1); pc += 1; continue
        case 0x3a: setA(acc() - 1); pc += 1; continue
        case 0x18: this.c = 0; pc += 1; continue
        case 0x38: this.c = 1; pc += 1; continue
        case 0xea: pc += 1; continue
        case 0xeb: this.a = ((this.a & 0xff) << 8) | (this.a >> 8); flags(this.a, true); pc += 1; continue
        // tdc: all 16 bits whatever m.
        case 0x7b: flags((this.a = this.dp), false); pc += 1; continue
        case 0xc2: case 0xe2:
          if (b & 0x20) this.m8 = op === 0xe2
          if (b & 0x10) this.x8 = op === 0xe2
          if (b & 1) this.c = op === 0xe2 ? 1 : 0
          this.x = index(this.x)
          this.y = index(this.y)
          pc += 2
          continue
        case 0xaa: flags((this.x = index(this.a)), this.x8); pc += 1; continue
        case 0xa8: flags((this.y = index(this.a)), this.x8); pc += 1; continue
        case 0x8a: setA(this.x); pc += 1; continue
        case 0x98: setA(this.y); pc += 1; continue
        case 0x9b: flags((this.y = this.x), this.x8); pc += 1; continue
        case 0xbb: flags((this.x = this.y), this.x8); pc += 1; continue
        case 0xe8: flags((this.x = index(this.x + 1)), this.x8); pc += 1; continue
        case 0xca: flags((this.x = index(this.x - 1)), this.x8); pc += 1; continue
        case 0xc8: flags((this.y = index(this.y + 1)), this.x8); pc += 1; continue
        case 0x88: flags((this.y = index(this.y - 1)), this.x8); pc += 1; continue
        case 0x48: push(acc(), this.m8 ? 1 : 2); pc += 1; continue
        case 0x68: setA(pull(this.m8 ? 1 : 2)); pc += 1; continue
        case 0xda: push(this.x, this.x8 ? 1 : 2); pc += 1; continue
        case 0xfa: flags((this.x = pull(this.x8 ? 1 : 2)), this.x8); pc += 1; continue
        case 0x5a: push(this.y, this.x8 ? 1 : 2); pc += 1; continue
        case 0x7a: flags((this.y = pull(this.x8 ? 1 : 2)), this.x8); pc += 1; continue
        case 0x08:
          push((this.n << 7) | (this.v << 6) | (this.m8 ? 0x20 : 0) | (this.x8 ? 0x10 : 0) | (this.z << 1) | this.c, 1)
          pc += 1
          continue
        // The stack pointer, which the SA-1 builds' multiplier tells the two processors apart by: the SNES's own here.
        case 0x3b: flags((this.a = 0x1ff0 - this.stack.length), false); pc += 1; continue
        case 0x28: {
          const value = pull(1)
          this.n = value >> 7
          this.v = (value >> 6) & 1
          this.m8 = !!(value & 0x20)
          this.x8 = !!(value & 0x10)
          this.z = (value >> 1) & 1
          this.c = value & 1
          pc += 1
          continue
        }
        case 0x8b: push(this.dbr, 1); pc += 1; continue
        case 0xf4: push(w, 2); pc += 3; continue
        case 0x62: push((pc + 3 + w) & 0xffff, 2); pc += 3; continue
        case 0xab: this.dbr = pull(1); pc += 1; continue
        case 0x4b: push(pc >> 16, 1); pc += 1; continue
        case 0x10: branch(!this.n); continue
        case 0x30: branch(!!this.n); continue
        case 0x50: branch(!this.v); continue
        case 0x70: branch(!!this.v); continue
        case 0x90: branch(!this.c); continue
        case 0xb0: branch(!!this.c); continue
        case 0xd0: branch(!this.z); continue
        case 0xf0: branch(!!this.z); continue
        case 0x80: branch(true); continue
        case 0x82: pc = (pc & 0xff0000) | ((pc + 3 + w) & 0xffff); continue
        case 0x4c: pc = (pc & 0xff0000) | w; continue
        case 0x5c: pc = l; continue
        case 0x22: {
          const hook = hooks.get(l)
          if (hook) hook()
          else push(pc + 4, 3)
          pc = hook ? pc + 4 : l
          continue
        }
        case 0x20: push((pc + 3) & 0xffff, 2); pc = (pc & 0xff0000) | w; continue
        case 0x60: pc = (pc & 0xff0000) | pull(2); continue
        case 0x6b: pc = pull(3); continue
        case 0xa2: case 0xa0: case 0xe0: case 0xc0: {
          const value = this.x8 ? b : w
          if (op === 0xa2) flags((this.x = value), this.x8)
          else if (op === 0xa0) flags((this.y = value), this.x8)
          else compare(op === 0xe0 ? this.x : this.y, value, this.x8)
          pc += this.x8 ? 2 : 3
          continue
        }
        case 0xa6: flags((this.x = load(b, this.x8)), this.x8); pc += 2; continue
        case 0xae: flags((this.x = load(abs, this.x8)), this.x8); pc += 3; continue
        case 0xa4: flags((this.y = load(b, this.x8)), this.x8); pc += 2; continue
        case 0xac: flags((this.y = load(abs, this.x8)), this.x8); pc += 3; continue
        case 0xec: compare(this.x, load(abs, this.x8), this.x8); pc += 3; continue
        case 0xcc: compare(this.y, load(abs, this.x8), this.x8); pc += 3; continue
        case 0x86: store(b, this.x, this.x8); pc += 2; continue
        case 0x8e: store(abs, this.x, this.x8); pc += 3; continue
        case 0x84: store(b, this.y, this.x8); pc += 2; continue
        case 0x8c: store(abs, this.y, this.x8); pc += 3; continue
        case 0x64: store(b, 0, this.m8); pc += 2; continue
        case 0x74: store((b + this.x) & 0xffff, 0, this.m8); pc += 2; continue
        case 0x9c: store(abs, 0, this.m8); pc += 3; continue
        case 0x9e: store(abs + this.x, 0, this.m8); pc += 3; continue
        case 0x04: case 0x0c: case 0x14: case 0x1c: {
          const address = op & 8 ? abs : b
          const value = load(address, this.m8)
          store(address, op & 0x10 ? value & ~acc() : value | acc(), this.m8)
          this.z = value & acc() ? 0 : 1
          pc += op & 8 ? 3 : 2
          continue
        }
        case 0x89: this.z = acc() & (this.m8 ? b : w) ? 0 : 1; pc += this.m8 ? 2 : 3; continue
        case 0x24: case 0x2c: {
          const value = load(op === 0x24 ? b : abs, this.m8)
          this.z = value & acc() ? 0 : 1
          this.n = value & (this.m8 ? 0x80 : 0x8000) ? 1 : 0
          this.v = value & (this.m8 ? 0x40 : 0x4000) ? 1 : 0
          pc += op === 0x24 ? 2 : 3
          continue
        }
        case 0x06: case 0x26: case 0x46: case 0x66: case 0xc6: case 0xe6: change(b, 2, shifts[op >> 5]); continue
        case 0x16: case 0x36: case 0x56: case 0x76: case 0xd6: case 0xf6: change((b + this.x) & 0xffff, 2, shifts[op >> 5]); continue
        case 0x0e: case 0x2e: case 0x4e: case 0x6e: case 0xce: case 0xee: change(abs, 3, shifts[op >> 5]); continue
        case 0x1e: case 0x3e: case 0x5e: case 0x7e: case 0xde: case 0xfe: change(abs + this.x, 3, shifts[op >> 5]); continue
      }
      // ora, and, eor, adc, sta, lda, cmp, sbc.
      const [address, length] = mode()
      const kind = op >> 5
      if (kind === 4) {
        if ((op & 0x1f) === 9) throw new Error(`op ${op.toString(16)} at ${at.toString(16)}`)
        store(address, acc(), this.m8)
      } else {
        const value = load(address, this.m8)
        if (kind === 0) setA(acc() | value)
        else if (kind === 1) setA(acc() & value)
        else if (kind === 2) setA(acc() ^ value)
        else if (kind === 3) add(value)
        else if (kind === 5) setA(value)
        else if (kind === 6) compare(acc(), value, this.m8)
        else add(value ^ (this.m8 ? 0xff : 0xffff))
      }
      pc += length
    }
    throw new Error('never ends')
  }
}

// ------------------------------------------------------------------- 68000
type Size = 1 | 2 | 4
const maskOf = (size: Size) => (size === 4 ? 0xffffffff : size === 2 ? 0xffff : 0xff)
const signed = (value: number, size: Size) => (size === 4 ? value | 0 : size === 2 ? (value << 16) >> 16 : (value << 24) >> 24)

export class Genesis {
  d = new Uint32Array(8)
  a = new Uint32Array(8)
  ram = new Uint8Array(0x10000)
  // Save RAM at $200000, a byte to a word, as the bus has it.
  save = new Uint8Array(0x10000)
  private n = 0
  private z = 0
  private v = 0
  private c = 0

  constructor(private rom: Uint8Array) {}

  private readByte(at: number): number {
    at &= 0xffffff
    if (at >= 0xff0000) return this.ram[at - 0xff0000]
    if (at >= 0x200000 && at < 0x210000) return this.save[at - 0x200000]
    if (at < this.rom.length) return this.rom[at]
    throw new Error(`read of ${at.toString(16)}`)
  }
  read(at: number, size: Size): number {
    if (size > 1 && at & 1) throw new Error(`odd read of ${at.toString(16)}`)
    let value = 0
    for (let i = 0; i < size; i++) value = value * 256 + this.readByte(at + i)
    return value
  }
  write(at: number, value: number, size: Size): void {
    at &= 0xffffff
    if (at < 0xff0000 || (size > 1 && at & 1)) throw new Error(`write of ${at.toString(16)}`)
    for (let i = 0; i < size; i++) this.ram[at - 0xff0000 + i] = Math.floor((value >>> 0) / 2 ** ((size - 1 - i) * 8)) & 0xff
  }

  // Runs the routine until its rts; a call to an address of `hooks` calls the hook instead.
  run(start: number, hooks: Map<number, () => void> = new Map(), most = 2000000): void {
    const END = 0xfffffe
    let pc = start
    const a = this.a
    const d = this.d
    const top = a[7]
    const push = (value: number, size: 2 | 4) => {
      a[7] -= size
      this.write(a[7], value, size)
    }
    push(END, 4)
    const logic = (value: number, size: Size) => {
      this.n = signed(value, size) < 0 ? 1 : 0
      this.z = (value & maskOf(size)) === 0 ? 1 : 0
      this.v = this.c = 0
    }
    const plus = (left: number, right: number, size: Size) => {
      const mask = maskOf(size)
      const sum = ((left & mask) >>> 0) + ((right & mask) >>> 0)
      const out = sum % (mask + 1)
      this.c = sum > mask ? 1 : 0
      this.n = signed(out, size) < 0 ? 1 : 0
      this.z = out === 0 ? 1 : 0
      this.v = signed(left, size) + signed(right, size) !== signed(out, size) ? 1 : 0
      return out
    }
    const minus = (left: number, right: number, size: Size) => {
      const mask = maskOf(size)
      const [l, r] = [(left & mask) >>> 0, (right & mask) >>> 0]
      const out = ((l - r) & mask) >>> 0
      this.c = l < r ? 1 : 0
      this.n = signed(out, size) < 0 ? 1 : 0
      this.z = out === 0 ? 1 : 0
      this.v = signed(l, size) - signed(r, size) !== signed(out, size) ? 1 : 0
      return out
    }
    const holds = (cc: number): boolean => {
      const { n, z, v, c } = this
      return [true, false, !c && !z, !!(c || z), !c, !!c, !z, !!z, !v, !!v, !n, !!n, n === v, n !== v, !z && n === v, !!z || n !== v][cc]
    }
    const next = (size: 2 | 4) => {
      const value = this.read(pc, size)
      pc += size
      return value
    }
    // An operand: where it is, to read and write once each.
    const operand = (mode: number, reg: number, size: Size): { at?: number; get: () => number; set: (value: number) => void } => {
      const memory = (at: number) => ({ at, get: () => this.read(at, size), set: (value: number) => this.write(at, value, size) })
      const indexed = (base: number) => {
        const extra = next(2)
        const value = (extra & 0x8000 ? a : d)[(extra >> 12) & 7]
        return memory((base + (extra & 0x800 ? value | 0 : signed(value, 2)) + signed(extra & 0xff, 1)) >>> 0)
      }
      const step = reg === 7 && size === 1 ? 2 : size
      switch (mode) {
        case 0:
          return { get: () => (d[reg] & maskOf(size)) >>> 0, set: (value) => void (d[reg] = (d[reg] & ~maskOf(size)) | (value & maskOf(size))) }
        case 1:
          return { get: () => (a[reg] & maskOf(size)) >>> 0, set: (value) => void (a[reg] = size === 2 ? signed(value, 2) : value) }
        case 2: return memory(a[reg])
        case 3: {
          const at = a[reg]
          a[reg] += step
          return memory(at)
        }
        case 4: a[reg] -= step; return memory(a[reg])
        case 5: return memory((a[reg] + signed(next(2), 2)) >>> 0)
        case 6: return indexed(a[reg])
      }
      if (reg === 0) return memory(signed(next(2), 2) >>> 0)
      if (reg === 1) return memory(next(4))
      if (reg === 2) {
        const base = pc
        return memory(base + signed(next(2), 2))
      }
      if (reg === 3) return indexed(pc)
      if (reg !== 4) throw new Error(`mode at ${pc.toString(16)}`)
      const value = size === 4 ? next(4) : next(2) & maskOf(size)
      return { get: () => value, set: () => { throw new Error(`write to an immediate at ${pc.toString(16)}`) } }
    }
    const call = (to: number) => {
      const hook = hooks.get(to)
      if (hook) hook()
      else {
        push(pc, 4)
        pc = to
      }
    }
    for (let steps = 0; steps < most; steps++) {
      if (pc === END) {
        if (a[7] !== top) throw new Error('stack left uneven')
        return
      }
      const at = pc
      const op = next(2)
      const [mode, reg, high] = [(op >> 3) & 7, op & 7, (op >> 9) & 7]
      const sizes: (Size | 0)[] = [1, 2, 4, 0]
      const size = sizes[(op >> 6) & 3]
      const unknown = () => new Error(`op ${op.toString(16)} at ${at.toString(16)}`)
      const line = op >> 12
      if (line === 0) {
        if (op & 0x100 || high === 4) {
          // btst, bchg, bclr, bset, the bit in a register or the next word.
          if (mode === 1) throw unknown()
          const number = op & 0x100 ? d[high] : next(2)
          const it = operand(mode, reg, mode === 0 ? 4 : 1)
          const bit = (1 << (number & (mode === 0 ? 31 : 7))) >>> 0
          const value = it.get()
          this.z = value & bit ? 0 : 1
          const kind = (op >> 6) & 3
          if (kind > 0) it.set((kind === 1 ? value ^ bit : kind === 2 ? value & ~bit : value | bit) >>> 0)
          continue
        }
        // ori, andi and eori to the flags or SR (7, 4), and to an address register, which there is none of.
        if (!size || mode === 1 || (mode === 7 && reg === 4)) throw unknown()
        const value = size === 4 ? next(4) : next(2) & maskOf(size)
        const it = operand(mode, reg, size)
        if (high === 6) minus(it.get(), value, size)
        else if (high === 2) it.set(minus(it.get(), value, size))
        else if (high === 3) it.set(plus(it.get(), value, size))
        else if (high === 0 || high === 1 || high === 5) {
          const old = it.get()
          const out = (high === 0 ? old | value : high === 1 ? old & value : old ^ value) >>> 0
          logic(out, size)
          it.set(out)
        } else throw unknown()
      } else if (line < 4) {
        const bytes: Size = line === 1 ? 1 : line === 3 ? 2 : 4
        const value = operand(mode, reg, bytes).get()
        const to = (op >> 6) & 7
        operand(to, high, bytes).set(value)
        if (to !== 1) logic(value, bytes)
      } else if (op === 0x4e75) {
        pc = this.read(a[7], 4)
        a[7] += 4
      } else if (op === 0x4e71) {
        continue
      } else if ((op & 0xffc0) === 0x4e80 || (op & 0xffc0) === 0x4ec0) {
        const to = operand(mode, reg, 2).at!
        if (op & 0x40) pc = to
        else call(to)
      } else if ((op & 0xf1c0) === 0x41c0) {
        a[high] = operand(mode, reg, 2).at!
      } else if ((op & 0xfff8) === 0x4840) {
        d[reg] = (d[reg] << 16) | (d[reg] >>> 16)
        logic(d[reg], 4)
      } else if ((op & 0xfff8) === 0x4880 || (op & 0xfff8) === 0x48c0) {
        const long = !!(op & 0x40)
        const value = signed(d[reg], long ? 2 : 1)
        d[reg] = long ? value : (d[reg] & 0xffff0000) | (value & 0xffff)
        logic(value, long ? 4 : 2)
      } else if ((op & 0xfb80) === 0x4880) {
        // movem.
        const list = next(2)
        const bytes = op & 0x40 ? 4 : 2
        const all = [...d.keys()].map((i) => [d, i] as const).concat([...a.keys()].map((i) => [a, i] as const))
        if (mode === 4) {
          for (let i = 0; i < 16; i++) if (list & (1 << i)) {
            const [file, r] = all[15 - i]
            const value = file[r]
            a[reg] -= bytes
            this.write(a[reg], value, bytes)
          }
        } else {
          let from = mode === 3 ? a[reg] : operand(mode, reg, bytes).at!
          for (let i = 0; i < 16; i++) if (list & (1 << i)) {
            const [file, r] = all[i]
            if (op & 0x400) file[r] = signed(this.read(from, bytes), bytes)
            else this.write(from, file[r], bytes)
            from += bytes
          }
          if (mode === 3) a[reg] = from
        }
      } else if ((op & 0xff00) === 0x4200 && size) {
        operand(mode, reg, size).set(0)
        logic(0, size)
      } else if ((op & 0xff00) === 0x4400 && size) {
        const it = operand(mode, reg, size)
        it.set(minus(0, it.get(), size))
      } else if ((op & 0xff00) === 0x4a00 && size) {
        logic(operand(mode, reg, size).get(), size)
      } else if (line === 5 && size) {
        const value = high || 8
        if (mode === 1) a[reg] += op & 0x100 ? -value : value
        else {
          const it = operand(mode, reg, size)
          it.set(op & 0x100 ? minus(it.get(), value, size) : plus(it.get(), value, size))
        }
      } else if (line === 5 && mode === 1) {
        const to = pc + signed(next(2), 2)
        if (!holds((op >> 8) & 15)) {
          const count = (d[reg] - 1) & 0xffff
          d[reg] = (d[reg] & 0xffff0000) | count
          if (count !== 0xffff) pc = to
        }
      } else if (line === 5) {
        operand(mode, reg, 1).set(holds((op >> 8) & 15) ? 0xff : 0)
      } else if (line === 6) {
        const short = signed(op & 0xff, 1)
        const to = pc + (short || signed(this.read(pc, 2), 2))
        if (!short) pc += 2
        if (((op >> 8) & 15) === 1) call(to)
        else if (holds((op >> 8) & 15)) pc = to
      } else if (line === 7 && !(op & 0x100)) {
        d[high] = signed(op & 0xff, 1)
        logic(d[high], 4)
      } else if ((line === 8 || line === 12) && !size && !(op & 0x100)) {
        const value = operand(mode, reg, 2).get()
        if (line === 12) d[high] = (d[high] & 0xffff) * value
        else {
          const quotient = Math.floor(d[high] / value)
          if (quotient > 0xffff) throw new Error('divu overflow')
          d[high] = (d[high] % value) * 0x10000 + quotient
        }
        logic(line === 12 ? d[high] : d[high] & 0xffff, line === 12 ? 4 : 2)
      } else if ((op & 0xf1f8) === 0xc140 || (op & 0xf1f8) === 0xc148 || (op & 0xf1f8) === 0xc188) {
        const left = (op & 0xf8) === 0x48 ? a : d
        const right = (op & 0xf8) === 0x40 ? d : a
        const value = left[high]
        left[high] = right[reg]
        right[reg] = value
      } else if ((line === 9 || line === 11 || line === 13) && !size) {
        // suba, cmpa, adda.
        const bytes: Size = op & 0x100 ? 4 : 2
        const value = signed(operand(mode, reg, bytes).get(), bytes)
        if (line === 11) minus(a[high], value, 4)
        else a[high] += line === 13 ? value : -value
      } else if ([8, 9, 11, 12, 13].includes(line) && size) {
        // Dn to a register is another instruction: sbcd, subx, cmpm, abcd or addx (of these only eor has Dn to Dn).
        if (op & 0x100 && (mode === 1 || (mode === 0 && line !== 11))) throw unknown()
        const it = operand(mode, reg, size)
        const value = it.get()
        const mine = (d[high] & maskOf(size)) >>> 0
        const toMemory = !!(op & 0x100)
        if (line === 11 && !toMemory) minus(mine, value, size)
        else {
          let out: number
          if (line === 9) out = toMemory ? minus(value, mine, size) : minus(mine, value, size)
          else if (line === 13) out = plus(mine, value, size)
          else logic((out = (line === 8 ? mine | value : line === 12 ? mine & value : mine ^ value) >>> 0), size)
          if (toMemory) it.set(out)
          else d[high] = (d[high] & ~maskOf(size)) | out
        }
      } else if (line === 14 && size) {
        const count = op & 0x20 ? d[high] & 63 : high || 8
        const kind = (op >> 3) & 3
        if (kind > 1) throw unknown()
        let value = (d[reg] & maskOf(size)) >>> 0
        this.c = 0
        for (let i = 0; i < count; i++) {
          if (op & 0x100) {
            this.c = Math.floor(value / 2 ** (size * 8 - 1)) & 1
            value = ((value << 1) & maskOf(size)) >>> 0
          } else {
            this.c = value & 1
            value = ((kind === 0 ? signed(value, size) >> 1 : value >>> 1) & maskOf(size)) >>> 0
          }
        }
        const carry = this.c
        logic(value, size)
        this.c = carry
        d[reg] = (d[reg] & ~maskOf(size)) | value
      } else throw unknown()
    }
    throw new Error('never ends')
  }
}
