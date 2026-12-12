import { describe, expect, it } from 'vitest'
import { alignmentPositions, alnumCapacity, byteCapacity, dataBits, dataCodewords, decodeModules, encodeQr, formatBits, modulesFromPicture, qrLayout, qrSize, readQrPicture, rsGenerator, rsRemainder, versionBits, versionFor } from '../src/core/qr'

// The QR encoder for the box-score code, checked against the standard's own numbers and by reading codes back.
describe('the QR code tables', () => {
  it('has the standard sizes and capacities', () => {
    expect([qrSize(1), qrSize(21), qrSize(40)]).toEqual([21, 101, 177])
    expect([dataCodewords(1, 'L'), dataCodewords(1, 'M'), dataCodewords(10, 'L'), dataCodewords(21, 'L'), dataCodewords(40, 'L')]).toEqual([19, 16, 274, 932, 2956])
    expect([byteCapacity(1, 'L'), byteCapacity(21, 'L'), byteCapacity(40, 'L')]).toEqual([17, 929, 2953])
    expect(versionFor(929)).toBe(21)
    expect(versionFor(930)).toBe(22)
  })
  it('has the standard format and version information and alignment patterns', () => {
    // ISO/IEC 18004 table C.1; L, mask 0 and M, mask 0.
    expect(formatBits('L', 0)).toBe(0b111011111000100)
    expect(formatBits('M', 0)).toBe(0b101010000010010)
    expect(formatBits('L', 7)).toBe(0b110100101110110)
    expect(formatBits('M', 5)).toBe(0b100000011001110)
    // Table D.1.
    expect(versionBits(7)).toBe(0x07c94)
    expect(versionBits(21)).toBe(0x15683)
    expect(alignmentPositions(7)).toEqual([6, 22, 38])
    expect(alignmentPositions(21)).toEqual([6, 28, 50, 72, 94])
    expect(alignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138])
  })
  it("gives the error correction of the standard's HELLO WORLD (1-M)", () => {
    const data = [0x20, 0x5b, 0x0b, 0x78, 0xd1, 0x72, 0xdc, 0x4d, 0x43, 0x40, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11]
    expect([...rsRemainder(data, rsGenerator(10))]).toEqual([0xc4, 0x23, 0x27, 0x77, 0xeb, 0xd7, 0xe7, 0xe2, 0x5d, 0x17])
  })
  it('has as many data modules as the standard', () => {
    for (const v of [1, 2, 6, 7, 14, 21, 32, 40]) {
      const layout = qrLayout(v, 'L', 0)
      const free = layout.fixed.reduce((n, f) => n + (f ? 0 : 1), 0)
      expect(layout.order.length, `version ${v}`).toBe(free)
    }
    expect(qrLayout(21, 'L', 0).order.length).toBe(9252)
  })
})

describe('a QR code', () => {
  const bytes = (n: number, seed = 1) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + seed * 11) & 0xff)
  it.each([
    [1, 'L', 0], [5, 'M', 3], [7, 'L', 5], [10, 'L', 0], [21, 'L', 0], [21, 'L', 6], [27, 'M', 2], [40, 'L', 7],
  ] as const)('reads back, version %i-%s, mask %i', (version, ecl, mask) => {
    const data = bytes(byteCapacity(version, ecl), version)
    const code = encodeQr(data, version, ecl, mask)
    expect(code.size).toBe(qrSize(version))
    expect([...decodeModules(code.size, code.modules)]).toEqual([...data])
    const short = bytes(3)
    expect([...decodeModules(code.size, encodeQr(short, version, ecl, mask).modules)]).toEqual([...short])
  })
  it('holds text in alphanumeric mode', () => {
    expect([alnumCapacity(1, 'L'), alnumCapacity(1, 'M'), alnumCapacity(10, 'L'), alnumCapacity(21, 'M'), alnumCapacity(40, 'L')]).toEqual([25, 20, 395, 1035, 4296])
    // The standard's HELLO WORLD, 1-M: its data codewords.
    expect([...dataBits('HELLO WORLD', 1, 'M')]).toEqual([0x20, 0x5b, 0x0b, 0x78, 0xd1, 0x72, 0xdc, 0x4d, 0x43, 0x40, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11])
    for (const [version, text] of [[1, 'HELLO WORLD'], [21, 'NOSE4WEB:' + 'AB1 $%*+-./:'.repeat(85)], [12, 'X']] as const) {
      const code = encodeQr(text, version, 'M', 4)
      expect(new TextDecoder().decode(decodeModules(code.size, code.modules))).toBe(text)
    }
    expect(() => encodeQr('lower case', 5)).toThrow(/alphanumeric/)
  })
  it('finds an error', () => {
    const code = encodeQr(bytes(100), 21)
    const spoiled = Uint8Array.from(code.modules)
    const at = qrLayout(21, 'L', 0).order[40]
    spoiled[at] ^= 1
    expect(() => decodeModules(code.size, spoiled)).toThrow(/errors/)
  })
  it('reads from a picture at 2 pixels a module, and at 3, with a margin', () => {
    const data = bytes(900)
    const code = encodeQr(data, 21)
    for (const scale of [2, 3, 2.5]) {
      const margin = Math.round(4 * scale) + 5
      const width = Math.round(code.size * scale) + 2 * margin
      const grey = new Uint8Array(width * width).fill(255)
      for (let y = 0; y < width; y++) {
        for (let x = 0; x < width; x++) {
          const mx = Math.floor((x - margin) / scale)
          const my = Math.floor((y - margin) / scale)
          if (x >= margin && y >= margin && mx < code.size && my < code.size && code.modules[my * code.size + mx]) grey[y * width + x] = 0
        }
      }
      if (scale !== 2.5) expect(modulesFromPicture(grey, width, width).size, `scale ${scale}`).toBe(code.size)
      expect([...readQrPicture(grey, width, width)], `scale ${scale}`).toEqual([...data])
    }
  })
})
