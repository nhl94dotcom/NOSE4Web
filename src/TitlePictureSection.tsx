import { useState } from 'react'
import type { RomProject } from './core/rom'
import {
  readTitlePicture,
  TITLE_LOGO_MOST,
  titlePictureColours,
  titlePictureFromImage,
  titlePicturePalette,
  titlePictureWithLogo,
  withOriginalTitlePicture,
  withTitlePicture,
  type TitleLogoPlace,
} from './core/titlepicture'
import { download } from './download'
import { PictureView } from './GraphicsEditor'
import { pictureToPng, readImage } from './images'
import { readTitleLettering, titleLetteringBytes, titleLetteringFromImage, withTitleLettering } from './core/titlelettering'
import { letteringFromText } from './letteringText'
import { PixelEditor } from './PixelEditor'

interface Props {
  project: RomProject
  opened: RomProject
  onChange: (project: RomProject) => void
  // The app's Undo, offered beside a change made here while it is still the last one.
  onUndo: () => void
}

// An Undo button beside a section's notice, while the change it tells of is still the ROM as it is now.
function UndoHere({ project, made, onUndo, onDone }: { project: RomProject; made: RomProject | null; onUndo: () => void; onDone: () => void }) {
  if (made !== project) return null
  return (
    <>
      {' '}
      <button
        onClick={() => {
          onUndo()
          onDone()
        }}
      >
        Undo
      </button>
    </>
  )
}

// The Genesis title screen's picture (NHL 94 and NHL '95): the original's, or a picture of the league's own.
export function TitlePictureSection({ project, opened, onChange, onUndo }: Props) {
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  const [made, setMade] = useState<RomProject | null>(null)
  const [logoPlace, setLogoPlace] = useState<TitleLogoPlace>('shield')
  const title = readTitlePicture(project)
  if (!title) return null
  const wasOriginal = readTitlePicture(opened)?.original ?? true
  const nhl95 = project.game.edition === 95
  const put = (next: RomProject) => {
    onChange(next)
    setMade(next)
  }

  async function importPicture(file: File) {
    try {
      let image
      try {
        image = await readImage(file)
      } catch {
        throw new Error(`${file.name} could not be read as an image.`)
      }
      const made = titlePictureFromImage(project, image.rgba, image.width, image.height, titlePicturePalette(project)!)
      put(withTitlePicture(project, made))
      const colours = made.colours > made.kept ? ` Its ${made.colours} colours were brought down to ${made.kept}.` : ''
      setNotice(`${file.name} is now the title screen's picture.${colours} Undo takes it back.`)
      setFailed(false)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e))
      setFailed(true)
    }
  }

  async function addLogo(file: File) {
    try {
      let image
      try {
        image = await readImage(file)
      } catch {
        throw new Error(`${file.name} could not be read as an image.`)
      }
      const made = titlePictureWithLogo(project, image, logoPlace)
      put(withTitlePicture(project, made))
      const off =
        nhl95 || logoPlace === 'centre'
          ? ''
          : ` To show it, turn off ${logoPlace === 'shield' ? 'the NHL shield' : 'the NHLPA logo'} on the Hacks page (Looks and sound): it slides in over this spot.`
      const colours = made.colours > made.kept ? ` The picture's ${made.colours} colours were brought down to ${made.kept}.` : ''
      setNotice(`${file.name} is now part of the title screen's picture.${off}${colours} Undo takes it back.`)
      setFailed(false)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e))
      setFailed(true)
    }
  }

  function putBack() {
    try {
      put(withOriginalTitlePicture(project))
      setNotice("The original game's title screen picture is back. Undo takes it back.")
      setFailed(false)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e))
      setFailed(true)
    }
  }

  return (
    <section data-tab="Pictures">
      <h2>Title screen picture</h2>
      <p className="note">
        The picture on the title screen, 256 by 224 pixels.{' '}
        {nhl95
          ? 'The "NHL 95" lettering slides in over it, and the credits roll over its bottom rows.'
          : 'The NHL shield, the NHLPA logo and the “NHL Hockey 94” lettering slide in over it, and the credits roll over its bottom rows.'}{' '}
        A picture of your own is fitted inside the screen on black. It has up to {titlePictureColours(project)} colours of
        its own, plus the colours of the {nhl95 ? 'lettering' : 'shield, logo and lettering'} to use as they are, which
        stay so those look as they do. Every 8 by 8 square can be different, so detail is kept. Tested in the game by
        the NHL94 Match Viewer project.
      </p>
      <PictureView picture={title.picture} palette={title.palette} scale={2} />
      <p>
        <label className="button">
          Import a picture
          <input
            type="file"
            accept="image/*"
            hidden
            aria-label="Import a title screen picture"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importPicture(file)
            }}
          />
        </label>{' '}
        <button
          onClick={() =>
            void pictureToPng(title.picture, title.palette)
              .then((png) => download(png, 'title_screen.png', 'image/png'))
              .catch((e) => {
                setNotice(e instanceof Error ? e.message : String(e))
                setFailed(true)
              })
          }
        >
          Export as PNG
        </button>{' '}
        <button disabled={title.original} onClick={putBack}>
          Put back the original
        </button>{' '}
        <span className="note">
          {title.original ? "The original game's picture." : wasOriginal ? 'A picture of your own.' : 'This ROM has a picture of its own.'}
        </span>
      </p>
      {notice && (
        <p className={failed ? 'error' : 'note'}>
          {notice}
          {!failed && (
            <UndoHere
              project={project}
              made={made}
              onUndo={onUndo}
              onDone={() => {
                setMade(null)
                setNotice('Undone: the title screen picture is as it was.')
              }}
            />
          )}
        </p>
      )}
      <h3>A logo of your own</h3>
      <p className="note">
        A PNG painted into the picture{nhl95 ? ' at the top' : ', where the NHL shield or the NHLPA logo is or between them'}, its see-through pixels
        showing the picture; up to {TITLE_LOGO_MOST.width} by {TITLE_LOGO_MOST.height} pixels, as the credits roll over the
        rows below. Its colours share the picture's, which are fitted again.
        {nhl95 ? '' : ' To show it where the shield or the NHLPA logo is, turn that one off on the Hacks page (Looks and sound).'}
      </p>
      <p>
        <label>
          Where{' '}
          <select value={logoPlace} onChange={(e) => setLogoPlace(e.target.value as TitleLogoPlace)}>
            <option value="shield">{nhl95 ? 'Top left' : 'Where the NHL shield is (top left)'}</option>
            <option value="centre">Top centre</option>
            <option value="nhlpa">{nhl95 ? 'Top right' : 'Where the NHLPA logo is (top right)'}</option>
          </select>
        </label>{' '}
        <label className="button">
          Add a logo…
          <input
            type="file"
            accept="image/*"
            hidden
            aria-label="Add a logo to the title screen picture"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void addLogo(file)
            }}
          />
        </label>
      </p>
      {!nhl95 && <LetteringBlock project={project} onChange={onChange} onUndo={onUndo} />}
    </section>
  )
}

// The "NHL Hockey 94" lettering (NHL 94, titlelettering.ts): typed, drawn here, or a PNG of the league's own, sliding
// in as the original does.
function LetteringBlock({ project, onChange, onUndo }: { project: RomProject; onChange: (project: RomProject) => void; onUndo: () => void }) {
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  const [made, setMade] = useState<RomProject | null>(null)
  const lettering = readTitleLettering(project)
  if (!lettering) return null
  const tell = (message: string, bad = false) => {
    setNotice(message)
    setFailed(bad)
  }
  // The lettering put in, and the title picture fitted again if its colours changed under it.
  const putIn = (bytes: Uint8Array | null, done: string) => {
    try {
      const result = withTitleLettering(project, bytes)
      onChange(result.project)
      setMade(result.project)
      tell(`${done}${result.refitted ? ' The title picture draws partly in the lettering’s colours, so it was fitted again to the new ones.' : ''} Undo takes it back.`)
    } catch (e) {
      tell(e instanceof Error ? e.message : String(e), true)
    }
  }
  async function importLettering(file: File) {
    try {
      let image
      try {
        image = await readImage(file)
      } catch {
        throw new Error(`${file.name} could not be read as an image.`)
      }
      const made = titleLetteringFromImage(image.rgba, image.width, image.height)
      const colours = made.colours > made.kept ? ` Its ${made.colours} colours were brought down to ${made.kept}.` : ''
      putIn(titleLetteringBytes(made.picture, made.palette), `${file.name} is now the title screen's lettering.${colours}`)
    } catch (e) {
      tell(e instanceof Error ? e.message : String(e), true)
    }
  }
  const colours = Array.from({ length: 15 }, (_, i) => 49 + i)
  return (
    <>
      <h3>The “NHL Hockey 94” lettering</h3>
      <p className="note">
        The lettering that slides in over the picture, 240 by 48 pixels, in up to 15 colours of its own; where it is
        see-through, the picture shows. Type your league's name to have it drawn in the original's style (tall red letters,
        dark at the top and bottom and bright across the middle, with a white edge and a black outline, in the
        lettering's colours; long words are drawn narrower), draw it here with <b>Edit the lettering…</b>, or
        export it as a PNG, change it and import it. <b>No “NHL Hockey 94” on the title screen</b> (Hacks page) leaves
        it out instead. Tested in the game by the NHL94 Match Viewer project.
      </p>
      <PictureView picture={lettering.picture} palette={lettering.palette} scale={2} />
      <p>
        <label>
          Text{' '}
          <textarea aria-label="Lettering text" rows={2} cols={24} value={text} placeholder={'GLHL HOCKEY 26'} onChange={(e) => setText(e.target.value)} />
        </label>{' '}
        <button disabled={!text.trim()} onClick={() => putIn(titleLetteringBytes(letteringFromText(text, lettering.palette), lettering.palette), `“${text.trim().replace(/\s*\n\s*/g, ' / ')}” is now the title screen's lettering.`)}>
          Put in this text
        </button>{' '}
        <span className="note">One line, or two (Enter between them).</span>
      </p>
      <p>
        <button aria-pressed={editing} onClick={() => setEditing(!editing)}>
          {editing ? 'Stop editing' : 'Edit the lettering…'}
        </button>{' '}
        <label className="button">
          Import a PNG…
          <input
            type="file"
            accept="image/png,image/*"
            hidden
            aria-label="Import a title lettering picture"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importLettering(file)
            }}
          />
        </label>{' '}
        <button
          onClick={() =>
            void pictureToPng(lettering.picture, lettering.palette)
              .then((png) => download(png, 'title_lettering.png', 'image/png'))
              .catch((e) => tell(e instanceof Error ? e.message : String(e), true))
          }
        >
          Export the lettering as PNG
        </button>{' '}
        <button disabled={lettering.original} onClick={() => putIn(null, "The original game's lettering is back.")}>
          Put back the original lettering
        </button>
      </p>
      {editing && (
        <PixelEditor
          title="Title lettering"
          picture={lettering.picture}
          palette={lettering.palette}
          colours={colours}
          editable={{ slots: colours, onChange: (palette) => putIn(titleLetteringBytes(lettering.picture, palette), "The lettering's colours are changed.") }}
          snap={8}
          startZoom={4}
          onCommit={(picture) => putIn(titleLetteringBytes(picture, lettering.palette), 'The lettering is as drawn.')}
          onClose={() => setEditing(false)}
        />
      )}
      {notice && (
        <p className={failed ? 'error' : 'note'}>
          {notice}
          {!failed && (
            <UndoHere
              project={project}
              made={made}
              onUndo={onUndo}
              onDone={() => {
                setMade(null)
                tell('Undone: the lettering is as it was.')
              }}
            />
          )}
        </p>
      )}
    </>
  )
}
