import type { ColorFormat } from './core/color'
import { pictureToImage, type Picture } from './core/graphics'

// Turning image files into pixels and back, which only a browser can do.

export interface LoadedImage {
  rgba: Uint8ClampedArray
  width: number
  height: number
}

// An SVG, as many logos on the web are, has no size in pixels of its own: drawn this big the longer way.
const SVG_SIZE = 512

async function readSvg(file: Blob): Promise<LoadedImage> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const [w, h] = [image.naturalWidth || SVG_SIZE, image.naturalHeight || SVG_SIZE]
    const scale = SVG_SIZE / Math.max(w, h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return { rgba: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Reads an image file into raw pixels, four bytes each.
export async function readImage(file: Blob): Promise<LoadedImage> {
  if (file.type === 'image/svg+xml') return readSvg(file)
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d')!
  context.drawImage(bitmap, 0, 0)
  return { rgba: context.getImageData(0, 0, bitmap.width, bitmap.height).data, width: bitmap.width, height: bitmap.height }
}

// Colours already as RGBA, as a PNG file.
export async function rgbaToPng(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')!
  const data = context.createImageData(width, height)
  data.data.set(rgba)
  context.putImageData(data, 0, 0)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('The browser could not make a PNG file.')
  return new Uint8Array(await blob.arrayBuffer())
}

// A picture as a PNG file, with colour 0 see-through.
export async function pictureToPng(picture: Picture, palette: number[], format?: ColorFormat): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = picture.width
  canvas.height = picture.height
  const context = canvas.getContext('2d')!
  const data = context.createImageData(picture.width, picture.height)
  data.data.set(pictureToImage(picture, palette, format))
  context.putImageData(data, 0, 0)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('The browser could not make a PNG file.')
  return new Uint8Array(await blob.arrayBuffer())
}
