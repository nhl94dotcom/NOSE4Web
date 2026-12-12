// A small 65816 interpreter for the tests of SNES code: the instructions they come to, 16-bit X and Y, A 8 or 16 bits,
// the direct page at 0. It runs the ROM's own bytes, so calls into the game's code work until one it does not know.
// Work RAM is one map by address (banks $7E and $40 alike for long addresses); the stack is apart, as bytes.
export class Mini65816 {
  memory = new Map<number, number>()
  stack: number[] = []
  a = 0
  x = 0
  y = 0
  steps = 0
  private n = false
  private z = false
  private c = false
  private m8 = false
  constructor(
    private rom: Uint8Array,
    // Places (SNES addresses) where a test does something itself: the address to go on at, or null to stop.
    private stops: Record<number, (cpu: Mini65816) => number | null> = {},
  ) {}

  byte(address: number): number {
    const bank = (address >> 16) & 0x7f
    if (address & 0x800000 && (address & 0xffff) >= 0x8000) return this.rom[bank * 0x8000 + (address & 0x7fff)]
    return this.memory.get(address & 0xffff) ?? 0
  }
  word = (address: number) => this.byte(address) | (this.byte(address + 1) << 8)
  set(address: number, value: number, bytes = 2) {
    for (let i = 0; i < bytes; i++) this.memory.set((address + i) & 0xffff, (value >> (8 * i)) & 0xff)
  }
  push(value: number, bytes = 2) {
    for (let i = bytes - 1; i >= 0; i--) this.stack.push((value >> (8 * i)) & 0xff)
  }
  pull(bytes = 2): number {
    let value = 0
    for (let i = 0; i < bytes; i++) value |= this.stack.pop()! << (8 * i)
    return value
  }
  // rtl: where the 3 bytes on the stack send it.
  ret(): number {
    const at = this.pull(2) + 1
    return (this.pull(1) << 16) | (at & 0xffff)
  }
  private sr = (offset: number) => this.stack[this.stack.length - offset] | (this.stack[this.stack.length - offset - 1] << 8)

  // Runs from `pc` until a stop returns null.
  run(pc: number) {
    const wide = () => (this.m8 ? 1 : 2)
    const mask = () => (this.m8 ? 0xff : 0xffff)
    const flags = (value: number, top = 0x8000) => {
      this.z = value === 0
      this.n = (value & top) !== 0
    }
    const setA = (value: number) => {
      this.a = this.m8 ? (this.a & 0xff00) | (value & 0xff) : value & 0xffff
      flags(value & mask(), this.m8 ? 0x80 : 0x8000)
    }
    const compare = (register: number, value: number) => {
      this.c = register >= value
      flags((register - value) & 0xffff)
    }
    for (;;) {
      const stop = this.stops[pc]
      if (stop) {
        const next = stop(this)
        if (next === null) return
        pc = next
        continue
      }
      if (++this.steps > 20000) throw new Error('runs away')
      const op = this.byte(pc)
      const b = this.byte(pc + 1)
      const w = b | (this.byte(pc + 2) << 8)
      const l = w | (this.byte(pc + 3) << 16)
      const load = (address: number) => (this.m8 ? this.byte(address) : this.word(address))
      const branch = (on: boolean) => {
        pc += 2 + (on ? (b << 24) >> 24 : 0)
      }
      const add = (value: number) => {
        const sum = this.a + value + (this.c ? 1 : 0)
        this.c = sum > 0xffff
        setA(sum & 0xffff)
      }
      switch (op) {
        // A loaded, stored, and with memory.
        case 0xa9: setA(this.m8 ? b : w); pc += 1 + wide(); break
        case 0xa5: setA(load(b)); pc += 2; break
        case 0xb5: setA(load(b + this.x)); pc += 2; break
        case 0xad: setA(load(w)); pc += 3; break
        case 0xbd: setA(load(w + this.x)); pc += 3; break
        case 0xb9: setA(load(w + this.y)); pc += 3; break
        case 0xaf: setA(load(l)); pc += 4; break
        case 0xbf: setA(load(l + this.x)); pc += 4; break
        case 0xa3: setA(this.sr(b)); pc += 2; break
        case 0x85: this.set(b, this.a, wide()); pc += 2; break
        case 0x95: this.set(b + this.x, this.a, wide()); pc += 2; break
        case 0x8d: this.set(w, this.a, wide()); pc += 3; break
        case 0x9d: this.set(w + this.x, this.a, wide()); pc += 3; break
        case 0x99: this.set(w + this.y, this.a, wide()); pc += 3; break
        case 0x8f: this.set(l, this.a, wide()); pc += 4; break
        case 0x9f: this.set(l + this.x, this.a, wide()); pc += 4; break
        case 0x83: {
          this.stack[this.stack.length - b] = this.a & 0xff
          this.stack[this.stack.length - b - 1] = this.a >> 8
          pc += 2
          break
        }
        case 0x9c: this.set(w, 0, wide()); pc += 3; break
        case 0x29: setA(this.a & (this.m8 ? b : w)); pc += 1 + wide(); break
        case 0x09: setA(this.a | (this.m8 ? b : w)); pc += 1 + wide(); break
        case 0x0d: setA(this.a | load(w)); pc += 3; break
        case 0x19: setA(this.a | load(w + this.y)); pc += 3; break
        case 0x03: setA(this.a | this.sr(b)); pc += 2; break
        case 0x3f: setA(this.a & load(l + this.x)); pc += 4; break
        case 0x1f: setA(this.a | load(l + this.x)); pc += 4; break
        case 0x89: this.z = (this.a & w) === 0; pc += 3; break
        case 0x69: add(w); pc += 3; break
        case 0x65: add(load(b)); pc += 2; break
        case 0xe9: add(~w & 0xffff); pc += 3; break
        case 0x0a: this.c = (this.a & 0x8000) !== 0; setA((this.a << 1) & 0xffff); pc += 1; break
        case 0x4a: this.c = (this.a & 1) !== 0; setA(this.a >> 1); pc += 1; break
        case 0x1a: setA((this.a + 1) & 0xffff); pc += 1; break
        case 0x3a: setA((this.a - 1) & 0xffff); pc += 1; break
        case 0xeb: this.a = ((this.a << 8) | (this.a >> 8)) & 0xffff; flags(this.a & 0xff, 0x80); pc += 1; break
        case 0xc9: compare(this.a, w); pc += 3; break
        case 0xc5: compare(this.a, this.word(b)); pc += 2; break
        case 0xd9: compare(this.a, this.word(w + this.y)); pc += 3; break
        case 0xc3: compare(this.a, this.sr(b)); pc += 2; break
        // X and Y.
        case 0xa2: this.x = w; flags(w); pc += 3; break
        case 0xa0: this.y = w; flags(w); pc += 3; break
        case 0xa6: this.x = this.word(b); flags(this.x); pc += 2; break
        case 0xa4: this.y = this.word(b); flags(this.y); pc += 2; break
        case 0xbc: this.y = this.word(w + this.x); flags(this.y); pc += 3; break
        case 0x86: this.set(b, this.x); pc += 2; break
        case 0x84: this.set(b, this.y); pc += 2; break
        case 0xaa: this.x = this.a; flags(this.x); pc += 1; break
        case 0xa8: this.y = this.a; flags(this.y); pc += 1; break
        case 0x8a: setA(this.x); pc += 1; break
        case 0xbb: this.x = this.y; flags(this.x); pc += 1; break
        case 0xe8: this.x = (this.x + 1) & 0xffff; flags(this.x); pc += 1; break
        case 0xca: this.x = (this.x - 1) & 0xffff; flags(this.x); pc += 1; break
        case 0x88: this.y = (this.y - 1) & 0xffff; flags(this.y); pc += 1; break
        case 0xc8: this.y = (this.y + 1) & 0xffff; flags(this.y); pc += 1; break
        case 0xe0: compare(this.x, w); pc += 3; break
        case 0xc0: compare(this.y, w); pc += 3; break
        case 0xe4: compare(this.x, this.word(b)); pc += 2; break
        case 0xe6: this.set(b, this.word(b) + 1); flags(this.word(b)); pc += 2; break
        case 0xc6: this.set(b, this.word(b) - 1); flags(this.word(b)); pc += 2; break
        // The stack.
        case 0x48: this.push(this.a, wide()); pc += 1; break
        case 0x68: setA(this.pull(wide())); pc += 1; break
        case 0xda: this.push(this.x); pc += 1; break
        case 0xfa: this.x = this.pull(); flags(this.x); pc += 1; break
        case 0x5a: this.push(this.y); pc += 1; break
        case 0x7a: this.y = this.pull(); flags(this.y); pc += 1; break
        case 0x4b: this.push(pc >> 16, 1); pc += 1; break
        case 0xd4: this.push(this.word(b)); pc += 2; break
        case 0xf4: this.push(w); pc += 3; break
        case 0x62: this.push((pc + 3 + w) & 0xffff); pc += 3; break
        // tsc / clc / adc #n / tcs, as code drops a return: the stack pointer as its length from a high address.
        case 0x3b: setA(0x1f00 - this.stack.length); pc += 1; break
        case 0x1b: this.stack.length = 0x1f00 - this.a; pc += 1; break
        // The flow.
        case 0xf0: branch(this.z); break
        case 0xd0: branch(!this.z); break
        case 0x30: branch(this.n); break
        case 0x10: branch(!this.n); break
        case 0xb0: branch(this.c); break
        case 0x90: branch(!this.c); break
        case 0x80: branch(true); break
        case 0x4c: pc = (pc & 0xff0000) | w; break
        case 0x5c: pc = l; break
        case 0x20: this.push((pc + 2) & 0xffff); pc = (pc & 0xff0000) | w; break
        case 0x22: this.push(pc >> 16, 1); this.push((pc + 3) & 0xffff); pc = l; break
        case 0x60: pc = (pc & 0xff0000) | ((this.pull() + 1) & 0xffff); break
        case 0x6b: pc = this.ret(); break
        case 0x18: this.c = false; pc += 1; break
        case 0x38: this.c = true; pc += 1; break
        case 0xe2: if (b & 0x20) this.m8 = true; pc += 2; break
        case 0xc2: if (b & 0x20) this.m8 = false; pc += 2; break
        case 0xea: pc += 1; break
        default: throw new Error(`65816 opcode ${op.toString(16)} at ${pc.toString(16)} is not in the interpreter`)
      }
    }
  }
}
