import { useState } from 'react'
import {
  CUP_BACKGROUND_COLOURS,
  CUP_COLOURS,
  cupBackgroundFromImage,
  cupFromImage,
  readCup,
  readCupBackground,
  withCup,
  withCupBackground,
  withOriginalCup,
  withOriginalCupBackground,
} from './core/cupscreen'
import type { Picture } from './core/graphics'
import type { RomProject } from './core/rom'
import { download } from './download'
import { PictureView } from './GraphicsEditor'
import { pictureToPng, readImage } from './images'

interface Props {
  project: RomProject
  onChange: (project: RomProject) => void
}

// The Genesis game's Stanley Cup screen (the playoff tree): its background and its cup, each the original's or the
// league's own.
export function CupScreenSection({ project, onChange }: Props) {
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  const background = readCupBackground(project)
  const cup = readCup(project.bytes)
  if (!background && !cup) return null

  const say = (text: string) => {
    setNotice(text)
    setFailed(false)
  }
  const fail = (e: unknown) => {
    setNotice(e instanceof Error ? e.message : String(e))
    setFailed(true)
  }

  async function read(file: File) {
    try {
      return await readImage(file)
    } catch {
      throw new Error(`${file.name} could not be read as an image.`)
    }
  }

  async function importBackground(file: File) {
    try {
      const image = await read(file)
      const { palette, room } = background!
      const made = cupBackgroundFromImage(image.rgba, image.width, image.height, palette, room)
      onChange(withCupBackground(project, made))
      const colours = made.colours > made.kept ? ` Its ${made.colours} colours were brought down to ${made.kept}.` : ''
      const tiles =
        made.distinct > made.tiles.length
          ? ` It came to ${made.distinct} different 8 by 8 squares, so the most alike were merged into ${made.tiles.length}.`
          : ` It takes ${made.tiles.length} of the ${room} squares the screen has room for.`
      say(`${file.name} is now the Stanley Cup screen's background.${tiles}${colours} Undo takes it back.`)
    } catch (e) {
      fail(e)
    }
  }

  async function importCup(file: File) {
    try {
      const image = await read(file)
      const made = cupFromImage(image.rgba, image.width, image.height)
      onChange(withCup(project, made))
      const colours = made.colours > made.kept ? ` Its ${made.colours} colours were brought down to ${made.kept}.` : ''
      say(`${file.name} is now the cup.${colours} Undo takes it back.`)
    } catch (e) {
      fail(e)
    }
  }

  function putBack(change: (project: RomProject) => RomProject, text: string) {
    try {
      onChange(change(project))
      say(text)
    } catch (e) {
      fail(e)
    }
  }

  const exportPng = (picture: Picture, palette: number[], name: string) =>
    void pictureToPng(picture, palette)
      .then((png) => download(png, name, 'image/png'))
      .catch(fail)

  const importButton = (text: string, label: string, take: (file: File) => Promise<void>) => (
    <label className="button">
      {text}
      <input
        type="file"
        accept="image/*"
        aria-label={label}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void take(file)
        }}
      />
    </label>
  )

  return (
    <section data-tab="Pictures">
      <h2>Stanley Cup screen</h2>
      <p className="note">
        The playoff tree's background and its cup. They show in every round of the playoffs, not only the finals. The
        matchup screen and the other screens keep their own background. Tested in the game by the
        NHL94 Match Viewer project.
      </p>
      {background ? (
        <>
          <h3>Background</h3>
          <p className="note">
            A picture of your own is fitted inside the screen, 320 by 224 pixels, with the teams, the bracket and the cup
            drawn over it. It has up to {CUP_BACKGROUND_COLOURS} colours of its own, plus the two of the &quot;Press [ or ]
            to page&quot; text and the colour behind the picture, which stay as they are. So do the colours of the team
            banners, the lettering and the bracket. It can have {background.room} different 8 by 8 squares; a busier
            picture has its most alike merged.
          </p>
          <PictureView picture={background.picture} palette={background.palette} scale={2} />
          <p>
            {importButton('Import a background', 'Import a Stanley Cup screen background', importBackground)}{' '}
            <button onClick={() => exportPng(background.picture, background.palette, 'stanley_cup_background.png')}>Export the background as PNG</button>{' '}
            <button
              disabled={background.original}
              onClick={() => putBack(withOriginalCupBackground, "The Stanley Cup screen has the other screens' background again. Undo takes it back.")}
            >
              Put back the original background
            </button>{' '}
            <span className="note">{background.original ? 'The same background as the other screens.' : 'A background of its own.'}</span>
          </p>
          {background.tiles > background.room && (
            <p className="error">
              This background has {background.tiles} different squares, more than the screen has room for. Export it as a
              PNG and import it again to make it fit.
            </p>
          )}
        </>
      ) : (
        <p className="note">This ROM loads the screen&apos;s pictures in a way of its own, so its background cannot be replaced.</p>
      )}
      {cup && (
        <>
          <h3>Cup</h3>
          <p className="note">
            A picture of your own is fitted inside 64 by 144 pixels, standing at the bottom, in up to {CUP_COLOURS}{' '}
            colours. Parts that are see-through in your picture show the background. Only this screen shows the cup.
          </p>
          <PictureView picture={cup.picture} palette={cup.palette} scale={2} />
          <p>
            {importButton('Import a cup', 'Import a cup', importCup)}{' '}
            <button onClick={() => exportPng(cup.picture, cup.palette, 'stanley_cup.png')}>Export the cup as PNG</button>{' '}
            <button disabled={cup.original} onClick={() => putBack(withOriginalCup, "The original game's cup is back. Undo takes it back.")}>
              Put back the original cup
            </button>{' '}
            <span className="note">{cup.original ? "The original game's cup." : 'A cup of its own.'}</span>
          </p>
        </>
      )}
      {notice && <p className={failed ? 'error' : 'note'}>{notice}</p>}
    </section>
  )
}
