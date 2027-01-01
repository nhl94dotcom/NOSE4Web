import { useEffect, useRef, useState } from 'react'
import { backgroundNote, withSeeThroughBackground } from './core/background'
import type { ColorFormat } from './core/color'
import { gameBannerColoursShown } from './core/gamebannercolours'
import { isGenesis94 } from './core/games'
import {
  bannerColors,
  expandPictureSpace,
  LOGO_COLORS,
  menuPalette,
  NoRoomError,
  pictureSpace,
  pictureToImage,
  withBanner,
  withBannerColors,
  writeGraphics,
  type BannerKind,
  type GraphicsEdits,
  type Picture,
} from './core/graphics'
import { importTeam } from './core/importteam'
import { letterBanner, measureLettering } from './core/lettering'
import {
  currentPicture,
  ownColours,
  paintableColours,
  pictureEditable,
  pictureKinds,
  pictureSharedWith,
  pictureTitle,
  withPainted,
  withPictureFromImage,
  type PictureKind,
} from './core/pictureset'
import { pictureChanged, resetPicture } from './core/reset'
import type { RomProject } from './core/rom'
import { teamDisplayName, teamLabels } from './core/team'
import { download } from './download'
import { GameBannerColours } from './GameBannerColours'
import { pictureToPng, readImage } from './images'
import { PageHelp } from './PageHelp'
import { PaletteEditor } from './Palette'
import { PixelEditor } from './PixelEditor'
import { ResetButton } from './ResetButton'

interface PictureViewProps {
  picture: Picture
  palette: number[]
  scale: number
  format?: ColorFormat
}

export function PictureView({ picture, palette, scale, format }: PictureViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const data = context.createImageData(picture.width, picture.height)
    data.data.set(pictureToImage(picture, palette, format))
    context.putImageData(data, 0, 0)
  }, [picture, palette, format])
  return (
    <canvas
      ref={canvas}
      className="preview checkered"
      width={picture.width}
      height={picture.height}
      style={{ width: picture.width * scale }}
    />
  )
}

const FILE_ENDINGS: Record<PictureKind, string> = {
  rinkLogo: 'rink_logo',
  menuLogo: 'menu_logo',
  menuBanner: 'menu_banner',
  visitorBanner: 'visitor_banner',
  gameBanner: 'game_banner',
  pauseBanner: 'pause_banner',
}
const BANNERS: { kind: PictureKind; banner: BannerKind }[] = [
  { kind: 'menuBanner', banner: 'menu' },
  { kind: 'visitorBanner', banner: 'visitor' },
  { kind: 'gameBanner', banner: 'game' },
  { kind: 'pauseBanner', banner: 'pause' },
]

interface Props {
  project: RomProject
  team: number
  onChange: (project: RomProject) => void
  // Opens the Rink colours page.
  onShowRink?: () => void
}

export function GraphicsEditor({ project, team, onChange, onShowRink }: Props) {
  const [notice, setNoticeOnly] = useState('')
  // The logo just imported with its background made see-through, to import again as it was.
  const [cleared, setCleared] = useState<{ file: File; kind: PictureKind; team: number } | null>(null)
  // A new notice is about something else.
  const setNotice = (text: string) => {
    setNoticeOnly(text)
    setCleared(null)
  }
  // The picture being drawn, if one is.
  const [drawing, setDrawing] = useState<PictureKind | null>(null)
  const [failed, setFailed] = useState(false)
  const teamName = teamDisplayName(project.teams[team])
  const name = teamName.replace(/[^A-Za-z0-9]+/g, '_')
  const kinds = pictureKinds(project)
  const hasBanners = BANNERS.some((b) => kinds.includes(b.kind))
  const moreRoom = pictureSpace(project)
  const roomButton = moreRoom
    ? `Give ${hasBanners ? 'logos and banners' : 'the logos'} more room${moreRoom.grows ? ` (ROM grows to ${moreRoom.romSize / 0x100000} MB)` : ''}`
    : ''

  // Applies a replacement if it can be written into the ROM. Pictures share
  // limited room, so some replacements do not fit.
  // `background` is said whether or not the replacement fits.
  function apply(graphics: GraphicsEdits, message: string, background = '') {
    try {
      writeGraphics(project.bytes.slice(), project.game, graphics)
      onChange({ ...project, graphics })
      setNotice(message + background)
      setFailed(false)
    } catch (e) {
      const hint = e instanceof NoRoomError && moreRoom ? ` Or click "${roomButton}" below.` : ''
      setNotice((e instanceof Error ? e.message : String(e)) + hint + background)
      setFailed(true)
    }
  }

  function fail(e: unknown, fallback: string) {
    setNotice(e instanceof Error ? e.message : fallback)
    setFailed(true)
  }

  const everyTeam = (kind: PictureKind) => pictureSharedWith(project, team, kind).length === project.teams.length
  const replacedText = (kind: PictureKind) => `${pictureTitle(project, kind)} replaced${everyTeam(kind) ? ' for every team' : ''}.`

  // A logo, unlike a banner, has see-through room around it. `keepBackground`
  // imports a logo with no see-through pixels as it is, rather than with the
  // background around it made see-through.
  async function importPicture(file: File, kind: PictureKind, keepBackground = false) {
    try {
      let image
      try {
        image = await readImage(file)
      } catch {
        throw new Error(`${file.name} could not be read as an image.`)
      }
      const logo = kind === 'rinkLogo' || kind === 'menuLogo'
      const clear = logo && !keepBackground ? withSeeThroughBackground(image) : null
      const background = logo ? backgroundNote(image, clear?.colour ?? null) : ''
      const made = withPictureFromImage(project, team, kind, clear?.image ?? image)
      apply(made.graphics, `${replacedText(kind)} ${made.note}`.trim(), background)
      if (clear) setCleared({ file, kind, team })
    } catch (e) {
      fail(e, `${file.name} could not be used.`)
    }
  }

  function note(kind: PictureKind): string {
    const others = pictureSharedWith(project, team, kind).filter((other) => other !== team)
    switch (kind) {
      case 'rinkLogo':
        return (
          'Drawn with the home colours (Colours tab), so it can only use those 16.' +
          (others.length > 0 ? ` Shared with ${others.map((other) => teamDisplayName(project.teams[other])).join(', ')}.` : '')
        )
      case 'menuLogo':
        return `Uses white, black and ${LOGO_COLORS} colours of its own, taken from the image you import.`
      case 'gameBanner':
        return isGenesis94(project.game)
          ? 'Shown during play. Every team shares the same 16 colours for these.'
          : 'Shown on the line change, stats, standings and other screens. Every team shares the same 16 colours for these.'
      case 'pauseBanner':
        return "The team's nickname on the pause screen, in the pause screen's own colours."
      default:
        if (!isGenesis94(project.game)) return "Shown on Game Setup, in white, black and the team's two banner colours below."
        return (
          `Shown on the menus${kinds.includes('visitorBanner') ? (kind === 'visitorBanner' ? ' for the visiting team' : ' for the home team') : ''}, with its two stripes in the banner colours below.` +
          (everyTeam(kind)
            ? ' This ROM has one banner here for every team, so replacing it replaces it for all of them.' +
              (moreRoom ? ' Giving the logos and banners more room, below, lets each team have its own.' : '')
            : '')
        )
    }
  }

  // ----------------------------------------------------------- lettering
  const [letteringText, setLetteringText] = useState<string | null>(null)
  // Until the user types, the banner reads what the game's own would: the team's location.
  const wanted = letteringText ?? project.teams[team].names[0]
  const lettering = measureLettering(wanted)
  const letterable = BANNERS.filter((b) => kinds.includes(b.kind) && pictureEditable(project, b.kind) && !everyTeam(b.kind))
  const preview = (() => {
    try {
      const kind = letterable[0]?.banner ?? 'menu'
      return { picture: letterBanner(project, kind, team, wanted), palette: currentPicture(project, team, letterable[0]?.kind ?? 'menuBanner').palette }
    } catch {
      return null
    }
  })()

  function letter(targets: typeof letterable) {
    try {
      let graphics = project.graphics
      for (const target of targets) {
        graphics = withBanner({ ...project, graphics }, target.banner, team, letterBanner(project, target.banner, team, wanted))
      }
      const names = targets.map((target) => pictureTitle(project, target.kind).toLowerCase())
      apply(graphics, `Lettered the ${names.join(' and the ')} "${lettering.text}".`)
    } catch (e) {
      fail(e, 'The banner could not be made.')
    }
  }

  // ------------------------------------------------------------- copying
  const labels = teamLabels(project.teams, project.game)
  const others = project.teams.map((_, i) => i).filter((i) => i !== team)

  // Another team's banners, and their stripe colours, for this team.
  const [bannerFrom, setBannerFrom] = useState(others[0] ?? 0)
  const [bannerColoursToo, setBannerColoursToo] = useState(true)
  const source = others.includes(bannerFrom) ? bannerFrom : (others[0] ?? 0)
  // Teams that show this team's banners too, whose banners a copy changes as well.
  const bannerSharers = [...new Set(letterable.flatMap((b) => pictureSharedWith(project, team, b.kind)))].filter((other) => other !== team)
  function takeBanners() {
    try {
      let graphics = project.graphics
      for (const b of letterable) graphics = withBanner({ ...project, graphics }, b.banner, team, currentPicture(project, source, b.kind).picture)
      if (bannerColoursToo) {
        graphics = { ...graphics, menuPalettes: { ...graphics.menuPalettes, [team]: withBannerColors(menuPalette({ ...project, graphics }, team), bannerColors(project, source)) } }
      }
      const names = letterable.map((b) => pictureTitle(project, b.kind).toLowerCase())
      apply(graphics, `${teamName} now has ${labels[source]}'s ${names.join(' and ')}${bannerColoursToo ? ', and its banner colours' : ''}. Undo takes it back.`)
    } catch (e) {
      fail(e, 'The banners could not be copied.')
    }
  }
  const [copyTo, setCopyTo] = useState(others[0] ?? 0)
  const [copyColours, setCopyColours] = useState(true)
  const [copyPictures, setCopyPictures] = useState(true)
  const [copyNotes, setCopyNotes] = useState<string[]>([])
  const target = others.includes(copyTo) ? copyTo : (others[0] ?? 0)

  function copyToTeam() {
    const result = importTeam(project, project, team, target, { names: false, roster: false, colours: copyColours, pictures: copyPictures })
    onChange(result.project)
    setCopyNotes(result.notes.map((line) => line.replace('brought in', 'copied')))
  }

  return (
    <section>
      <h2>Logos and banners</h2>
      <PageHelp help={['pictures']} guides={['looks']} />
      <p className="note">
        Import a logo of any size, such as one from the web: it is shrunk to fit. Or export a picture, change it in any
        image editor, and import it again; at the same size every pixel stays as you drew it. Colours are matched to the
        nearest the picture is allowed to use, and see-through areas stay see-through. To move every team's pictures at
        once, use Picture files in the list on the left.
      </p>
      {notice && (
        <p className={failed ? 'error' : 'note'}>
          {notice}
          {cleared?.team === team && (
            <>
              {' '}
              <button onClick={() => void importPicture(cleared.file, cleared.kind, true)}>Import it with its background instead</button>
            </>
          )}
        </p>
      )}
      <div className="pictures">
        {kinds.map((kind) => {
          const { picture, palette } = currentPicture(project, team, kind)
          const title = pictureTitle(project, kind)
          const editable = pictureEditable(project, kind)
          const fileName = everyTeam(kind) ? `${FILE_ENDINGS[kind]}.png` : `${name}_${FILE_ENDINGS[kind]}.png`
          return (
            <div key={kind} className="picture">
              <strong>{title}</strong>{' '}
              <span className="note">
                {picture.width} by {picture.height}
              </span>
              <PictureView picture={picture} palette={palette} scale={kind === 'rinkLogo' ? 4 : 3} />
              <p>
                <button
                  onClick={() =>
                    void pictureToPng(picture, palette)
                      .then((png) => download(png, fileName, 'image/png'))
                      .catch((e) => fail(e, 'The picture could not be exported.'))
                  }
                >
                  Export PNG
                </button>{' '}
                <button
                  hidden={!editable}
                  aria-pressed={drawing === kind}
                  onClick={() => {
                    setDrawing(drawing === kind ? null : kind)
                    setNotice('')
                    setFailed(false)
                  }}
                >
                  Draw…
                </button>{' '}
                <label className="button" hidden={!editable}>
                  Import…
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void importPicture(file, kind)
                      e.target.value = ''
                    }}
                  />
                </label>{' '}
                <ResetButton
                  what="picture"
                  changed={pictureChanged(project, team, kind)}
                  onReset={() => {
                    onChange({ ...project, graphics: resetPicture(project, team, kind) })
                    setNotice(`${title} put back as it was.`)
                    setFailed(false)
                  }}
                />
              </p>
              <p className="note">
                {editable
                  ? note(kind)
                  : 'This ROM stores this picture differently from the original game, so it cannot be replaced here yet.'}
              </p>
            </div>
          )
        })}
      </div>
      {drawing && kinds.includes(drawing) && pictureEditable(project, drawing) && (() => {
        const { picture, palette } = currentPicture(project, team, drawing)
        const shared = pictureSharedWith(project, team, drawing).filter((other) => other !== team)
        return (
          <>
            <h3>Drawing the {pictureTitle(project, drawing).toLowerCase()}</h3>
            <p className="note">
              {drawing === 'rinkLogo'
                ? 'In the home colours, which are changed on the Colours tab.'
                : drawing === 'menuLogo'
                  ? 'In white, black and nine colours of its own, which you can change below.'
                  : drawing === 'gameBanner' || drawing === 'pauseBanner'
                    ? 'In the colours every team shares for these.'
                    : isGenesis94(project.game)
                      ? 'In the banner colours, which are changed below.'
                      : 'In white, black and the banner colours, which are changed below.'}
              {shared.length > 0 &&
                ` It is shared with ${everyTeam(drawing) ? 'every team' : shared.map((other) => teamDisplayName(project.teams[other])).join(', ')}, so it changes for ${shared.length === 1 ? 'that team' : 'them'} too.`}
            </p>
            <PixelEditor
              key={`${team}-${drawing}`}
              title={pictureTitle(project, drawing)}
              picture={picture}
              palette={palette}
              colours={paintableColours(drawing, project)}
              editable={
                ownColours(drawing).length > 0
                  ? { slots: ownColours(drawing), onChange: (next) => apply(withPainted(project, team, drawing, picture, next), '') }
                  : undefined
              }
              problem={failed ? notice : undefined}
              onCommit={(next) => apply(withPainted(project, team, drawing, next, palette), '')}
              onClose={() => setDrawing(null)}
            />
          </>
        )
      })()}
      {moreRoom && (
        <p>
          <button
            onClick={() => {
              onChange(expandPictureSpace(project))
              setNotice('The logos and banners now have room for any replacement.')
              setFailed(false)
            }}
          >
            {roomButton}
          </button>{' '}
          <span className="note">
            In this ROM some logos and banners are packed with little or no room to spare. This moves them to unused
            space at the end of the ROM, where each team's can be as detailed as you like.
          </span>
        </p>
      )}

      {!hasBanners && (
        <p className="note">This ROM keeps its banners in a way the editor cannot follow, so only its logos can be replaced here.</p>
      )}
      {/* The lettering is NHL 94's, so it is not offered for NHL '95's banners, which look different. */}
      {hasBanners && isGenesis94(project.game) && (
        <>
          <h2>Banner lettering</h2>
          <p className="note">
            Makes a banner that reads whatever you type, in the game's own lettering, with the stripes in the banner
            colours below.
          </p>
          <p>
            <input
              className="wide-input"
              aria-label="Banner text"
              value={wanted}
              onChange={(e) => setLetteringText(e.target.value)}
            />{' '}
            {letterable.map((b) => (
              <span key={b.kind}>
                <button disabled={!preview} onClick={() => letter([b])}>
                  Use for the {pictureTitle(project, b.kind).toLowerCase()}
                </button>{' '}
              </span>
            ))}
            {letterable.length > 1 && (
              <button disabled={!preview} onClick={() => letter(letterable)}>
                Use for all {letterable.length}
              </button>
            )}
          </p>
          {preview && <PictureView picture={preview.picture} palette={preview.palette} scale={3} />}
          <p className={lettering.tooWide > 0 ? 'error' : 'note'}>
            {lettering.tooWide > 0
              ? `That is ${lettering.tooWide} pixels too wide for a banner. Try a shorter form of the name.`
              : lettering.text === ''
                ? 'Type the name to put on the banner.'
                : `${lettering.width} of 82 pixels wide.`}
            {lettering.dropped && ` There is no lettering for ${[...lettering.dropped].join(' ')}, so it is left out.`}
            {letterable.length === 0 &&
              ' In this ROM every team shows the same banners, so there is none to letter for one team. Give the logos and banners more room first.'}
          </p>
        </>
      )}

      {letterable.length > 0 && others.length > 0 && (
        <>
          <h2>Another team's banners</h2>
          <p>
            <button onClick={takeBanners}>Use the banners of</button>{' '}
            <select className="wide" aria-label="Team whose banners to use" value={source} onChange={(e) => setBannerFrom(Number(e.target.value))}>
              {others.map((other) => (
                <option key={other} value={other}>
                  {labels[other]}
                </option>
              ))}
            </select>{' '}
            <label className="choice">
              <input type="checkbox" checked={bannerColoursToo} onChange={(e) => setBannerColoursToo(e.target.checked)} /> and
              their banner colours
            </label>{' '}
            <span className="note">
              Replaces {teamName}'s {letterable.map((b) => pictureTitle(project, b.kind).toLowerCase()).join(' and ')} with a copy of
              that team's; that team keeps its own. Undo takes it back.
              {bannerSharers.length > 0 &&
                ` In this ROM ${teamName} shares its banners with ${bannerSharers.map((other) => labels[other]).join(', ')}, so they change for ${bannerSharers.length === 1 ? 'that team' : 'those teams'} too.`}
            </span>
          </p>
        </>
      )}

      {/* NHL '95's stripe colours (its menu colours 1 and 2) colour its menu banners on Game Setup, where it has them. */}
      {(isGenesis94(project.game) || kinds.includes('menuBanner')) && (
        <>
          <h2>Menu banner colours</h2>
          <PaletteEditor
            palette={bannerColors(project, team)}
            labels={['Top stripe', 'Bottom stripe']}
            onChange={(colors) =>
              onChange({
                ...project,
                graphics: {
                  ...project.graphics,
                  menuPalettes: { ...project.graphics.menuPalettes, [team]: withBannerColors(menuPalette(project, team), colors) },
                },
              })
            }
          />
          <p>
            <ResetButton
              what="banner colours"
              changed={pictureChanged(project, team, 'bannerColors')}
              onReset={() => onChange({ ...project, graphics: resetPicture(project, team, 'bannerColors') })}
            />
          </p>
          {gameBannerColoursShown(project) && (
            <GameBannerColours project={project} team={team} text={wanted} onChange={onChange} onShowRink={onShowRink} />
          )}
          {project.game.edition === 95 && (
            <p className="note">These colour the Game Setup banners only. The in-game banners are pictures and keep their own colours.</p>
          )}
        </>
      )}

      <h2>Copy to another team</h2>
      <p>
        <label className="choice">
          <input type="checkbox" checked={copyColours} onChange={(e) => setCopyColours(e.target.checked)} /> Home and away
          colours
        </label>
        <label className="choice">
          <input type="checkbox" checked={copyPictures} onChange={(e) => setCopyPictures(e.target.checked)} /> Logos,
          banners and banner colours
        </label>
      </p>
      <p>
        <button disabled={others.length === 0 || (!copyColours && !copyPictures)} onClick={copyToTeam}>
          Copy from {teamName} to
        </button>{' '}
        <select className="wide" aria-label="Team to copy colours and pictures to" value={target} onChange={(e) => setCopyTo(Number(e.target.value))}>
          {others.map((other) => (
            <option key={other} value={other}>
              {labels[other]}
            </option>
          ))}
        </select>{' '}
        <span className="note">This team keeps its own; the other team's are replaced. Undo takes it back.</span>
      </p>
      {copyNotes.length > 0 && (
        <ul>
          {copyNotes.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
