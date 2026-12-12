// QR codes (ISO/IEC 18004), byte mode, for the box-score code: an encoder, the layout the ROMs' own encoders follow
// (the fixed patterns and the order of the data modules), and a reader for a clean picture of a code, such as an
// emulator's screenshot. The way it is drawn follows Project Nayuki's QR Code generator (MIT), written anew.

export type Ecl = 'L' | 'M'

// Per version (1-40): error-correction codewords a block, and blocks.
const ECC_PER_BLOCK: Record<Ecl, number[]> = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
}
const BLOCKS: Record<Ecl, number[]> = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
}
const ECL_BITS: Record<Ecl, number> = { L: 1, M: 0 }

export const qrSize = (version: number) => 17 + 4 * version

// Modules for data and error correction (with the remainder bits).
export function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2
    result -= (25 * align - 10) * align - 55
    if (version >= 7) result -= 36
  }
  return result
}

export const eccPerBlock = (version: number, ecl: Ecl) => ECC_PER_BLOCK[ecl][version - 1]
export const blockCount = (version: number, ecl: Ecl) => BLOCKS[ecl][version - 1]
export const dataCodewords = (version: number, ecl: Ecl) => Math.floor(rawDataModules(version) / 8) - eccPerBlock(version, ecl) * blockCount(version, ecl)
// The most bytes a code holds in byte mode (a 4-bit mode, an 8- or 16-bit count).
export const byteCapacity = (version: number, ecl: Ecl) => dataCodewords(version, ecl) - (version < 10 ? 2 : 3)

// GF(256), x^8 + x^4 + x^3 + x^2 + 1.
const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    EXP[i] = x
    LOG[x] = i
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
}
export const GF_EXP = EXP
export const GF_LOG = LOG
const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]])

// The generator polynomial of degree n, highest power first and left out (its coefficient is 1).
export function rsGenerator(degree: number): Uint8Array {
  const result = new Uint8Array(degree)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = mul(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = mul(root, 2)
  }
  return result
}

export function rsRemainder(data: ArrayLike<number>, generator: Uint8Array): Uint8Array {
  const result = new Uint8Array(generator.length)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ result[0]
    result.copyWithin(0, 1)
    result[result.length - 1] = 0
    for (let j = 0; j < result.length; j++) result[j] ^= mul(generator[j], factor)
  }
  return result
}

// Alphanumeric mode: these 45 characters, two to 11 bits (one left over to 6).
export const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'
const alnumCountBits = (version: number) => (version < 10 ? 9 : version < 27 ? 11 : 13)
// The most characters a code holds in alphanumeric mode.
export function alnumCapacity(version: number, ecl: Ecl): number {
  const bits = dataCodewords(version, ecl) * 8 - 4 - alnumCountBits(version)
  return Math.floor(bits / 11) * 2 + (bits % 11 >= 6 ? 1 : 0)
}

// The data codewords: mode, count, the bytes (byte mode) or the characters (alphanumeric mode, for a string), the
// terminator, then $EC $11 to fill.
export function dataBits(content: Uint8Array | string, version: number, ecl: Ecl): Uint8Array {
  const capacity = dataCodewords(version, ecl)
  const bits: number[] = []
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  if (typeof content === 'string') {
    if (content.length > alnumCapacity(version, ecl)) throw new Error(`${content.length} characters do not fit a version ${version}-${ecl} code`)
    const codes = [...content].map((c) => {
      const code = ALNUM.indexOf(c)
      if (code < 0) throw new Error(`"${c}" cannot go in alphanumeric mode`)
      return code
    })
    put(2, 4)
    put(codes.length, alnumCountBits(version))
    for (let i = 0; i + 1 < codes.length; i += 2) put(codes[i] * 45 + codes[i + 1], 11)
    if (codes.length % 2) put(codes[codes.length - 1], 6)
  } else {
    if (content.length > byteCapacity(version, ecl)) throw new Error(`${content.length} bytes do not fit a version ${version}-${ecl} code`)
    put(4, 4)
    put(content.length, version < 10 ? 8 : 16)
    for (const b of content) put(b, 8)
  }
  put(0, Math.min(4, capacity * 8 - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  const result = new Uint8Array(capacity)
  for (let i = 0; i < bits.length; i++) result[i >> 3] |= bits[i] << (7 - (i & 7))
  for (let i = bits.length / 8, pad = 0xec; i < capacity; i++, pad ^= 0xec ^ 0x11) result[i] = pad
  return result
}

// The data codewords split into blocks, each given its error correction, and interleaved.
export function interleaved(data: Uint8Array, version: number, ecl: Ecl): Uint8Array {
  const blocks = blockCount(version, ecl)
  const eccLength = eccPerBlock(version, ecl)
  const raw = Math.floor(rawDataModules(version) / 8)
  const shortBlocks = blocks - (raw % blocks)
  const shortLength = Math.floor(raw / blocks)
  const generator = rsGenerator(eccLength)
  const all: { data: Uint8Array; ecc: Uint8Array }[] = []
  for (let i = 0, k = 0; i < blocks; i++) {
    const length = shortLength - eccLength + (i < shortBlocks ? 0 : 1)
    const part = data.subarray(k, k + length)
    k += length
    all.push({ data: part, ecc: rsRemainder(part, generator) })
  }
  const result: number[] = []
  for (let i = 0; i < shortLength - eccLength + 1; i++) for (const block of all) if (i < block.data.length) result.push(block.data[i])
  for (let i = 0; i < eccLength; i++) for (const block of all) result.push(block.ecc[i])
  return Uint8Array.from(result)
}

export function alignmentPositions(version: number): number[] {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2
  const result = [6]
  for (let pos = qrSize(version) - 7; result.length < count; pos -= step) result.splice(1, 0, pos)
  return result
}

export function formatBits(ecl: Ecl, mask: number): number {
  const data = (ECL_BITS[ecl] << 3) | mask
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}

export function versionBits(version: number): number {
  let rem = version
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  return (version << 12) | rem
}

export const maskBit = (mask: number, x: number, y: number): boolean => {
  switch (mask) {
    case 0: return (x + y) % 2 === 0
    case 1: return y % 2 === 0
    case 2: return x % 3 === 0
    case 3: return (x + y) % 3 === 0
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  }
}

// A code's fixed parts: `fixed` the modules that are not data (finder, timing and alignment patterns, the format
// and version information), `dark` their colour; `order` the data modules (y * size + x) in the order the bits go in,
// the remainder bits last.
export interface QrLayout {
  version: number
  size: number
  fixed: Uint8Array
  dark: Uint8Array
  order: Uint32Array
}

export function qrLayout(version: number, ecl: Ecl, mask: number): QrLayout {
  const size = qrSize(version)
  const fixed = new Uint8Array(size * size)
  const dark = new Uint8Array(size * size)
  const set = (x: number, y: number, on: boolean) => {
    fixed[y * size + x] = 1
    dark[y * size + x] = on ? 1 : 0
  }
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx
        const y = cy + dy
        const d = Math.max(Math.abs(dx), Math.abs(dy))
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4)
      }
    }
  }
  const align = alignmentPositions(version)
  const last = align.length - 1
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(align[i] + dx, align[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
  }
  const format = formatBits(ecl, mask)
  const bit = (value: number, i: number) => ((value >>> i) & 1) !== 0
  for (let i = 0; i <= 5; i++) set(8, i, bit(format, i))
  set(8, 7, bit(format, 6))
  set(8, 8, bit(format, 7))
  set(7, 8, bit(format, 8))
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(format, i))
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(format, i))
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(format, i))
  set(8, size - 8, true)
  if (version >= 7) {
    const v = versionBits(version)
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, bit(v, i))
      set(b, a, bit(v, i))
    }
  }
  const order: number[] = []
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - vert : vert
        if (!fixed[y * size + x]) order.push(y * size + x)
      }
    }
  }
  return { version, size, fixed, dark, order: Uint32Array.from(order) }
}

// The code for bytes (byte mode) or a string (alphanumeric mode): size * size modules, 1 dark. Mask 0 unless one is
// given (any mask reads; the ROMs use one).
export function encodeQr(content: Uint8Array | string, version: number, ecl: Ecl = 'L', mask = 0): { size: number; modules: Uint8Array } {
  const layout = qrLayout(version, ecl, mask)
  const codewords = interleaved(dataBits(content, version, ecl), version, ecl)
  const modules = Uint8Array.from(layout.dark)
  layout.order.forEach((at, i) => {
    const on = i < codewords.length * 8 ? (codewords[i >> 3] >> (7 - (i & 7))) & 1 : 0
    const x = at % layout.size
    const y = Math.floor(at / layout.size)
    modules[at] = on ^ (maskBit(mask, x, y) ? 1 : 0)
  })
  return { size: layout.size, modules }
}

// The smallest version of an error-correction level that holds this many bytes.
export function versionFor(length: number, ecl: Ecl = 'L', most = 40): number {
  for (let v = 1; v <= most; v++) if (byteCapacity(v, ecl) >= length) return v
  throw new Error(`${length} bytes do not fit a code of version ${most} or less`)
}

// Reading a code back from its modules: the format (any mask, either copy), the data codewords, checked by their
// error correction (errors are found, not mended: a clean picture has none), then the bytes.
export function decodeModules(size: number, modules: Uint8Array): Uint8Array {
  const version = (size - 17) / 4
  if (!Number.isInteger(version) || version < 1 || version > 40) throw new Error('not the size of a QR code')
  const at = (x: number, y: number) => modules[y * size + x]
  let read = 0
  let read2 = 0
  for (let i = 0; i <= 5; i++) read |= at(8, i) << i
  read |= (at(8, 7) << 6) | (at(8, 8) << 7) | (at(7, 8) << 8)
  for (let i = 9; i < 15; i++) read |= at(14 - i, 8) << i
  for (let i = 0; i < 8; i++) read2 |= at(size - 1 - i, 8) << i
  for (let i = 8; i < 15; i++) read2 |= at(8, size - 15 + i) << i
  let best: { ecl: Ecl; mask: number; distance: number } | undefined
  for (const ecl of ['L', 'M'] as Ecl[]) {
    for (let mask = 0; mask < 8; mask++) {
      const f = formatBits(ecl, mask)
      const distance = Math.min(popcount(f ^ read), popcount(f ^ read2))
      if (!best || distance < best.distance) best = { ecl, mask, distance }
    }
  }
  if (!best || best.distance > 3) throw new Error('the format information cannot be read (only levels L and M are read)')
  const { ecl, mask } = best
  const layout = qrLayout(version, ecl, mask)
  const raw = new Uint8Array(Math.floor(rawDataModules(version) / 8))
  for (let i = 0; i < raw.length * 8; i++) {
    const p = layout.order[i]
    const on = modules[p] ^ (maskBit(mask, p % size, Math.floor(p / size)) ? 1 : 0)
    raw[i >> 3] |= on << (7 - (i & 7))
  }
  // Undo the interleaving, and check each block.
  const blocks = blockCount(version, ecl)
  const eccLength = eccPerBlock(version, ecl)
  const shortBlocks = blocks - (raw.length % blocks)
  const shortLength = Math.floor(raw.length / blocks)
  const lengths = Array.from({ length: blocks }, (_, i) => shortLength - eccLength + (i < shortBlocks ? 0 : 1))
  const parts = lengths.map((n) => new Uint8Array(n + eccLength))
  let k = 0
  for (let i = 0; i < shortLength - eccLength + 1; i++) for (let b = 0; b < blocks; b++) if (i < lengths[b]) parts[b][i] = raw[k++]
  for (let i = 0; i < eccLength; i++) for (let b = 0; b < blocks; b++) parts[b][lengths[b] + i] = raw[k++]
  const generator = rsGenerator(eccLength)
  const data: number[] = []
  parts.forEach((part, b) => {
    const own = part.subarray(0, lengths[b])
    const ecc = rsRemainder(own, generator)
    if (ecc.some((value, i) => value !== part[lengths[b] + i])) throw new Error('the code has errors (take a clearer picture)')
    data.push(...own)
  })
  // Segments in byte or alphanumeric mode (an alphanumeric one as its characters' codes), to the terminator.
  let bitAt = 0
  const total = data.length * 8
  const take = (n: number) => {
    if (bitAt + n > total) throw new Error('the code is cut short')
    let value = 0
    for (let i = 0; i < n; i++, bitAt++) value = (value << 1) | ((data[bitAt >> 3] >> (7 - (bitAt & 7))) & 1)
    return value
  }
  const out: number[] = []
  while (bitAt + 4 <= total) {
    const mode = take(4)
    if (mode === 0) break
    if (mode === 4) {
      const length = take(version < 10 ? 8 : 16)
      for (let i = 0; i < length; i++) out.push(take(8))
    } else if (mode === 2) {
      const length = take(alnumCountBits(version))
      for (let i = 0; i + 1 < length; i += 2) {
        const pair = take(11)
        out.push(ALNUM.charCodeAt(Math.floor(pair / 45)), ALNUM.charCodeAt(pair % 45))
      }
      if (length % 2) out.push(ALNUM.charCodeAt(take(6)))
    } else throw new Error('a part of the code this reader does not read')
  }
  return Uint8Array.from(out)
}

const popcount = (n: number) => {
  let count = 0
  for (; n; n &= n - 1) count++
  return count
}

// The bytes of the code in a picture (see modulesFromPicture): the sizes near the one guessed are tried in turn, and
// the first whose error correction checks is taken.
export function readQrPicture(grey: Uint8Array, width: number, height: number): Uint8Array {
  const guess = modulesFromPicture(grey, width, height)
  const first = (guess.size - 17) / 4
  let error: unknown
  for (const v of [first, first - 1, first + 1, first - 2, first + 2]) {
    if (v < 1 || v > 40) continue
    try {
      const found = v === first ? guess : modulesFromPicture(grey, width, height, qrSize(v))
      return decodeModules(found.size, found.modules)
    } catch (e) {
      error ??= e
    }
  }
  throw error
}

// A picture's modules: grey levels (0 black - 255 white), width x height, with one code drawn square to the picture's
// rows and columns (an emulator's screenshot, at any scale). The code's corners are found from its dark pixels, its
// size (unless given) from the top-left finder pattern (7 modules wide), and each module read at its middle.
export function modulesFromPicture(grey: Uint8Array, width: number, height: number, sizeGiven?: number): { size: number; modules: Uint8Array } {
  const dark = (x: number, y: number) => grey[y * width + x] < 128
  let top = height
  let bottom = -1
  let left = width
  let right = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!dark(x, y)) continue
      if (y < top) top = y
      if (y > bottom) bottom = y
      if (x < left) left = x
      if (x > right) right = x
    }
  }
  if (bottom < 0) throw new Error('no code in the picture')
  // The finder's top row: its dark run from the left edge of the code.
  let run = 0
  while (left + run <= right && dark(left + run, top)) run++
  const widthPx = right - left + 1
  const heightPx = bottom - top + 1
  const guess = (7 * widthPx) / run
  const size = sizeGiven ?? qrSize(Math.max(1, Math.min(40, Math.round((guess - 17) / 4))))
  const modules = new Uint8Array(size * size)
  for (let my = 0; my < size; my++) {
    for (let mx = 0; mx < size; mx++) {
      const x = Math.min(width - 1, Math.floor(left + ((mx + 0.5) * widthPx) / size))
      const y = Math.min(height - 1, Math.floor(top + ((my + 0.5) * heightPx) / size))
      modules[my * size + mx] = dark(x, y) ? 1 : 0
    }
  }
  return { size, modules }
}
