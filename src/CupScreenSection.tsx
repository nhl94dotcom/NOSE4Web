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
import { readCupFrames, withCupFramesImage, withOriginalCupFrames } from './core/cupframes'
import type { Picture } from './core/graphics'
import { teamDisplayName } from './core/team'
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
  const [team, setTeam] = useState(0)
  const background = readCupBackground(project)
  const cup = readCup(project.bytes)
  const frames = readCupFrames(project, Math.min(team, project.teams.length - 1))
  if (!background && !cup && !frames) return null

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

  async function importFrames(file: File) {
    try {
      const image = await read(file)
      // Read with the colours of the team shown, or of the team whose colours change the fewest pixels: the picture
      // was most likely exported with those, and read with another team's every player pixel would change.
      const shown = Math.min(team, project.teams.length - 1)
      const read1 = (t: number) => withCupFramesImage(project, image.rgba, image.width, image.height, readCupFrames(project, t)!.palette)
      let made = read1(shown)
      let readAs = shown
      if (made.changed > 0) {
        project.teams.forEach((_, t) => {
          if (t === shown || made.changed === 0) return
          const other = read1(t)
          if (other.changed < made.changed) [made, readAs] = [other, t]
        })
      }
      const as = readAs === shown ? '' : ` It was read with ${teamDisplayName(project.teams[readAs])}'s colours, which it seems to have been exported with.`
      if (made.changed === 0) {
        const why =
          made.missed > 0
            ? ` The pixels you changed (${made.missed}) are outside the pictures' squares, in a square the goalie also uses, or closest to the colours already there.`
            : ''
        say(`${file.name} changes nothing in the cup in the game.${as}${why}`)
        return
      }
      onChange(made.project)
      const missed =
        made.missed > 0
          ? ` Some pixels (${made.missed}) could not be shown as drawn: they are outside the pictures' squares, in a square the goalie also uses, or drawn differently in two pictures that share a square.`
          : ''
      const shared = made.alsoChanged > 0 ? ` Some pixels of the other pictures (${made.alsoChanged}) changed with them, as they share squares.` : ''
      say(`${file.name} is now the cup in the game.${as}${missed}${shared} Undo takes it back.`)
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
            drawn over it. It has up to {CUP_BACKGROUND_COLOURS} colours of its own, plus the two colours of the &quot;Press [ or ]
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
            colours. Parts that are see-through in your picture show the background. This cup shows on this screen only; the one a player skates with is another picture.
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
      {frames && (
        <>
          <h3>Cup in the game</h3>
          <p className="note">
            After the last game of the finals, a player of the winning team skates with the cup over their head. These are
            the 8 pictures of it, one for each way they face. Export them, draw over them and import the picture again.
            It must keep its size, and the new drawing must stay inside the 8 by 8 squares the old pictures use. The cup
            uses the ice colours, the player the team&apos;s. Pictures that are mirror images share their squares, so
            changing one changes the other. Tested in the game by the NHL94 Match Viewer project.
          </p>
          <p>
            <label>
              Team colours shown{' '}
              <select value={team} onChange={(e) => setTeam(Number(e.target.value))}>
                {project.teams.map((t, i) => (
                  <option key={i} value={i}>
                    {teamDisplayName(t)}
                  </option>
                ))}
              </select>
            </label>
          </p>
          <PictureView picture={frames.picture} palette={frames.palette} scale={3} />
          <p>
            {importButton('Import the cup in the game', 'Import the cup in the game', importFrames)}{' '}
            <button onClick={() => exportPng(frames.picture, frames.palette, 'stanley_cup_in_game.png')}>Export the cup in the game as PNG</button>{' '}
            <button disabled={frames.original} onClick={() => putBack(withOriginalCupFrames, "The original game's cup in the game is back. Undo takes it back.")}>
              Put back the original pictures of the cup in the game
            </button>{' '}
            <span className="note">{frames.original ? "The original game's pictures." : 'Pictures of its own.'}</span>
          </p>
        </>
      )}
      {notice &&<p className={failed ? 'error' : 'note'}>{notice}</p>}
    </section>
  )
}
