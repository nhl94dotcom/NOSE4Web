import { useState } from 'react'
import { HorBoardError, HOR_MOST_TILES, readHorBoard, withHorBoardImage, withOriginalHorBoard } from './core/horboard'
import { pictureToImage, type Picture } from './core/graphics'
import type { RomProject } from './core/rom'
import { download } from './download'
import { PictureView } from './GraphicsEditor'
import { pictureToPng, readImage } from './images'
import { PixelEditor } from './PixelEditor'
import { readCrowdFans, withFansHidden, withFansOverChangesHidden } from './core/crowdfans'
import { FansPicture } from './FansPicture'

// Both of the rink's own palette lines, as the picture is drawn in them.
const BOARD_COLOURS = [...Array.from({ length: 15 }, (_, i) => i + 1), ...Array.from({ length: 15 }, (_, i) => i + 17)]

interface Props {
  project: RomProject
  opened: RomProject
  onChange: (project: RomProject) => void
}

// The side-on scoreboard screen's picture (horboard.ts, Genesis NHL 94): behind the pause menu, the intermission and a
// penalty's side-on view.
export function HorBoardSection({ project, opened, onChange }: Props) {
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null)
  const [editing, setEditing] = useState(false)
  const [refused, setRefused] = useState('')
  // The fans in the stands drawn over the picture (crowdfans.ts), to hide or show one by one.
  const [showFans, setShowFans] = useState(false)
  const board = readHorBoard(project)
  if (!board) return null
  const fans = readCrowdFans(project, opened.bytes)
  const sideOn = fans && fans.sideOn.length > 0 ? fans.sideOn : null
  // A change to the picture, with the fans over what it redrew hidden.
  const commit = (next: RomProject) => {
    const done = withFansOverChangesHidden(project, next)
    onChange(done.project)
    return done.hidden
  }
  const asImage = (picture: Picture) => pictureToImage(picture, board.palette)
  // Each stroke in the editor goes in as an import of the whole picture.
  const stroke = (picture: Picture) => {
    try {
      commit(withHorBoardImage(project, asImage(picture), picture.width, picture.height).project)
      setRefused('')
    } catch (e) {
      setRefused(e instanceof Error ? e.message : String(e))
    }
  }
  const squaresUsed = (picture: Picture) => {
    try {
      const made = withHorBoardImage(project, asImage(picture), picture.width, picture.height)
      return { text: `It takes ${made.tiles} of the ${HOR_MOST_TILES} squares of 8 by 8 pixels there is room for.`, over: false }
    } catch (e) {
      return e instanceof HorBoardError ? { text: e.message, over: true } : null
    }
  }
  const wasOriginal = readHorBoard(opened)?.original ?? true

  async function importPicture(file: File) {
    try {
      let image
      try {
        image = await readImage(file)
      } catch {
        throw new Error(`${file.name} could not be read as an image.`)
      }
      const made = withHorBoardImage(project, image.rgba, image.width, image.height)
      const hidden = commit(made.project)
      const fanText = hidden ? ` ${hidden} ${hidden === 1 ? 'group of fans' : 'groups of fans'} over the changed crowd ${hidden === 1 ? 'was' : 'were'} hidden.` : ''
      setNotice({ text: `${file.name} is now the side-on scoreboard's picture: it takes ${made.tiles} of the ${HOR_MOST_TILES} squares there is room for.${fanText} Undo takes it back.`, failed: false })
    } catch (e) {
      setNotice({ text: e instanceof HorBoardError || e instanceof Error ? e.message : String(e), failed: true })
    }
  }

  return (
    <section>
      <h2>Side-on scoreboard</h2>
      <p className="note">
        The rink seen from the side, behind the pause menu, the intermission and a penalty's side-on view: a place for a
        league's logo or ads on the boards and glass (about 136 to 175 pixels from the top). The team blocks, scores and
        clock cover the part about 16 to 47 pixels from the top, and the menu box, the intermission's scores and a
        penalty's name bar cover their parts while they show. It is drawn in the rink's own colours (those under{' '}
        <b>Ice</b> and <b>Arena</b>), and you can use all of them. A picture of your own has to be 256 by 224 pixels, as{' '}
        <b>Export as PNG</b> saves it, and has room for {HOR_MOST_TILES} different 8 by 8 squares. <b>Edit the side-on scoreboard…</b> draws on it here, each stroke
        going in as you draw. Tested in the game by the NHL94 Match Viewer project.
      </p>
      {showFans && sideOn ? (
        <FansPicture
          picture={board.picture}
          palette={board.palette}
          fans={sideOn}
          scale={2}
          label="Side-on scoreboard, with its fans"
          onToggle={(n) => onChange(withFansHidden(project, 'sideOn', [n], !sideOn[n].hidden, opened.bytes))}
          onArea={(touched, hide) => onChange(withFansHidden(project, 'sideOn', touched, hide, opened.bytes))}
        />
      ) : (
        <PictureView picture={board.picture} palette={board.palette} scale={2} />
      )}
      <p>
        <button
          onClick={() =>
            void pictureToPng(board.picture, board.palette)
              .then((png) => download(png, 'side_on_scoreboard.png', 'image/png'))
              .catch((e) => setNotice({ text: e instanceof Error ? e.message : String(e), failed: true }))
          }
        >
          Export as PNG
        </button>{' '}
        <label className="button">
          Import a PNG…
          <input
            type="file"
            accept="image/png,image/*"
            hidden
            aria-label="Import a side-on scoreboard picture"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importPicture(file)
            }}
          />
        </label>{' '}
        <button aria-pressed={editing} onClick={() => setEditing(!editing)}>
          Edit the side-on scoreboard…
        </button>{' '}
        <button
          disabled={board.original}
          onClick={() => {
            try {
              const back = withOriginalHorBoard(project)
              onChange(sideOn ? withFansHidden(back, 'sideOn', sideOn.map((_, n) => n), false, opened.bytes) : back)
              setNotice({ text: "The original game's side-on scoreboard picture is back, with all its fans. Undo takes it back.", failed: false })
            } catch (e) {
              setNotice({ text: e instanceof Error ? e.message : String(e), failed: true })
            }
          }}
        >
          Put back the original
        </button>{' '}
        <span className="note">{board.original ? "The original game's picture." : wasOriginal ? 'A picture of your own.' : 'This ROM has a picture of its own.'}</span>
      </p>
      {sideOn && (
        <p>
          <button aria-pressed={showFans} onClick={() => setShowFans(!showFans)}>
            {showFans ? 'Hide the fan boxes' : 'Show the fans'}
          </button>{' '}
          <span className="note">
            {showFans ? `${sideOn.length} groups of fans, ${sideOn.filter((f) => f.hidden).length} hidden (red crosses); an orange box is a group partly hidden. Click a box to hide or show that group. ` : ''}
            The game draws the fans who move over the crowd. When you change the crowd here, the fans over the changed part
            are hidden. Tested in the game by the NHL94 Match Viewer project.
          </span>
        </p>
      )}
      {notice && <p className={notice.failed ? 'error' : 'note'}>{notice.text}</p>}
      {editing && (
        <PixelEditor
          title="Side-on scoreboard"
          picture={board.picture}
          palette={board.palette}
          colours={BOARD_COLOURS}
          limit={squaresUsed}
          problem={refused || undefined}
          snap={8}
          startZoom={3}
          onCommit={stroke}
          onClose={() => {
            setEditing(false)
            setRefused('')
          }}
        />
      )}
    </section>
  )
}
