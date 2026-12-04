import { withSeeThroughBackground, type RgbaImage } from './background'
import { colorRgb, nearestColorWord, SNES_COLORS } from './color'
import { fitLogo, fittedNote, withFewerColours } from './fitpicture'
import { GENESIS_SCORE_LOGO, GENESIS_SCORE_LOGO_ROWS, genesisScoreLogoFromImage, type GenesisScoreLogo } from './genesisscorelogos'
import type { Picture } from './graphics'
import { SCORE_BLACK, SCORE_FIRST_OWN, SCORE_LOGO, SCORE_LOGO_ROWS, SCORE_RING, scoreLogoFromImage } from './snesscorelogos'
import { LOGO_SIZE, snesCentreIceFromImage, snesCentreIceSquares, snesLogoFromImage, snesLogoTiles } from './snespictures'

// The SNES game's logos, and both games' score logos, from an image of any size (fitpicture.ts). An image of the size
// the editor exports is taken as it is, as before. `note` says what was done to one that was not.

const snesRgb = (rgb: number[]) => [...colorRgb(nearestColorWord('#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join(''), SNES_COLORS), SNES_COLORS)]

// The image tried at the most it may fill, then a little smaller until `fits` takes it; as it was last tried if none does.
function smallerUntil<T>(image: RgbaImage, width: number, height: number, make: (fitted: RgbaImage) => T, fits: (made: T) => boolean): T {
  let made!: T
  for (let size = 1; size >= 0.5; size -= 0.04) {
    made = make(fitLogo(image, width, height, { width: Math.round(width * size), height: Math.round(height * size) }))
    if (fits(made)) return made
  }
  return made
}

// A SNES team logo: made smaller where it would take more different squares than the game allows.
export function snesLogoOfAnySize(image: RgbaImage): { picture: Picture; palette: number[]; colorsFound: number; note: string } {
  if (image.width === LOGO_SIZE && image.height === LOGO_SIZE) return { ...snesLogoFromImage(image.rgba, image.width, image.height), note: '' }
  const made = smallerUntil(
    image,
    LOGO_SIZE,
    LOGO_SIZE,
    (fitted) => {
      const { rgba } = withFewerColours(fitted, 15, [], snesRgb)
      return snesLogoFromImage(rgba, LOGO_SIZE, LOGO_SIZE)
    },
    ({ picture }) => {
      const used = snesLogoTiles(picture)
      return used !== null && used.tiles <= used.most
    },
  )
  return { ...made, note: fittedNote(image, LOGO_SIZE, LOGO_SIZE) }
}

// A SNES centre ice logo, `most` the different squares it may use. Other sizes the game can show are taken as they are.
export function snesCentreIceOfAnySize(image: RgbaImage, like: Parameters<typeof snesCentreIceFromImage>[3], most: number): { picture: Picture; note: string } {
  const { width, height } = like.picture
  const whole = image.width % 8 === 0 && image.height % 8 === 0 && image.width * image.height <= width * height
  if (whole || (image.width === width && image.height === height)) return { picture: snesCentreIceFromImage(image.rgba, image.width, image.height, like), note: '' }
  const picture = smallerUntil(
    image,
    width,
    height,
    (fitted) => snesCentreIceFromImage(fitted.rgba, width, height, like),
    (made) => snesCentreIceSquares(made, most).squares <= most,
  )
  return { picture, note: fittedNote(image, width, height) }
}

// Score logos: the part of the picture a fitted one fills, with a pixel clear around it.
const SCORE_ROOM = { width: SCORE_LOGO.width - 2, height: SCORE_LOGO_ROWS - 2 }
const isScoreSize = (image: RgbaImage, rows: number) => image.width === SCORE_LOGO.width && (image.height === SCORE_LOGO.height || image.height === rows)
const clear = (image: RgbaImage) => withSeeThroughBackground(image)?.image ?? image

export function snesScoreLogoOfAnySize(image: RgbaImage, palette: number[]): ReturnType<typeof scoreLogoFromImage> & { note: string } {
  if (isScoreSize(image, SCORE_LOGO_ROWS)) return { ...scoreLogoFromImage(image.rgba, image.width, image.height, palette), note: '' }
  const fitted = fitLogo(clear(image), SCORE_LOGO.width, SCORE_LOGO_ROWS, SCORE_ROOM)
  const fixed = [SCORE_BLACK, SCORE_RING].map((slot) => [...colorRgb(palette[slot], SNES_COLORS)])
  const { rgba } = withFewerColours(fitted, 16 - SCORE_FIRST_OWN, fixed, snesRgb)
  return { ...scoreLogoFromImage(rgba, SCORE_LOGO.width, SCORE_LOGO_ROWS, palette), note: fittedNote(image, SCORE_LOGO.width, SCORE_LOGO_ROWS) }
}

export function genesisScoreLogoOfAnySize(image: RgbaImage, palette: number[]): { logo: GenesisScoreLogo; note: string } {
  if (isScoreSize(image, GENESIS_SCORE_LOGO_ROWS)) return { logo: genesisScoreLogoFromImage(image.rgba, image.width, image.height, palette), note: '' }
  const fitted = fitLogo(clear(image), GENESIS_SCORE_LOGO.width, GENESIS_SCORE_LOGO_ROWS, SCORE_ROOM)
  return {
    logo: genesisScoreLogoFromImage(fitted.rgba, fitted.width, fitted.height, palette),
    note: fittedNote(image, GENESIS_SCORE_LOGO.width, GENESIS_SCORE_LOGO_ROWS),
  }
}
