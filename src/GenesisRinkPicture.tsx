import { useEffect, useMemo, useRef, useState } from 'react'
import { ARENA_SLOTS, readArenaColours, RINK_OWN } from './core/arenacolours'
import { drawGenesisRink, genesisRinkGuide, importGenesisRink, readBenchFloor, readGenesisRink, RinkImportError, sharedTeamColours, withBenchesFrom, withBenchFloor, type RinkImport, type RinkView } from './core/genesisrink'
import { pictureToImage, type Picture } from './core/graphics'
import { colorRgb } from './core/color'
import type { RomProject } from './core/rom'
import { teamDisplayName } from './core/team'
import { download } from './download'
import { pictureToPng, readImage, rgbaToPng } from './images'
import { PixelEditor } from './PixelEditor'
import { RINK_THEMES, rinkThemesSupported, withRinkTheme, type RinkTheme } from './core/rinkthemes'
import { readCrowdFans, withFansAsOpened, withFansHidden, withFansOverChangesHidden } from './core/crowdfans'
import { FansPicture } from './FansPicture'
import { horBoardBytes } from './core/horboard'
import { readGreyFloor, readGreyFloorBoxes, withGreyFloor } from './core/greyfloor'
import { RinkFitPreview, type FitBox } from './RinkFitPreview'

// The rows of the rink the game shows in play, which the editor draws on.
const SHOWN_ROWS = 85
// The colours a stroke may paint with: the rink's two lines (a bench square painted on moves to them too).
const RINK_COLOURS = [...Array.from({ length: 15 }, (_, i) => i + 1), ...Array.from({ length: 15 }, (_, i) => i + 17)]

interface Props {
  project: RomProject
  // The ROM as it was opened, for Put back the original rink, and a change to the ROM (an imported rink).
  opened?: RomProject
  onChange?: (project: RomProject) => void
}

// The Genesis rink as the game draws it, boards, crowd, benches and ice markings, in the rink colours above and two
// teams' colours for the players on the benches; to look at, to save as a PNG, and on NHL 94 to put an edited one back
// (genesisrink.ts): the rink in play, and the reverse angle replay's own.
// The most squares a stroke in Edit the rink may merge elsewhere to make room for itself.
const MOST_MERGED = 16

// The squares of the rows in play outside `room` (corners as "x,y"), for Make it fit's preview to dim.
function dimmed(room: Set<string>, height: number): FitBox[] {
  const out: FitBox[] = []
  for (let y = 0; y < Math.min(height, 680); y += 8) for (let x = 0; x < 384; x += 8) if (!room.has(`${x},${y}`)) out.push({ x, y, kind: 'none' })
  return out
}

export function GenesisRinkPicture({ project, opened, onChange }: Props) {
  const [home, setHome] = useState(0)
  const [away, setAway] = useState(Math.min(1, project.teams.length - 1))
  const [view, setView] = useState<RinkView>('play')
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  // Benches copied from another ROM: the bytes just after, which the shadows choice reads the shadows from.
  const [benchBase, setBenchBase] = useState<Uint8Array | null>(null)
  // A picture put in leaves the ROM's benches and penalty boxes as they are (NHL 94): a picture drawn on another ROM's
  // export (the original game's, often) shows that ROM's, in its teams' colours (a league user, 2026-11-29).
  const [holdBoxes, setHoldBoxes] = useState(true)
  // Copy the benches: the penalty boxes too, by choice (unticked: copied from the original game, they replace a
  // league's own).
  const [copyBoxes, setCopyBoxes] = useState(false)
  // Drawing on the rink here, and why the last stroke was refused.
  const [editing, setEditing] = useState(false)
  const [refused, setRefused] = useState('')
  // Squares Make it fit or a stroke changed elsewhere (top left corners, in pixels), outlined on the pictures while
  // the rink is as those changes left it: hidden, a change of view, Undo or any other change takes them away (a user
  // found them left after Undo, 2026-11-28).
  const [marked, setMarked] = useState<{ view: RinkView; at: { x: number; y: number }[]; bytes: Uint8Array | null }>({ view: 'play', at: [], bytes: null })
  const marks = useMemo(() => (marked.view === view && marked.bytes === project.bytes ? marked.at : []), [marked, view, project.bytes])
  const editorMarks = useMemo(() => marks.map((p) => ({ x: p.x, y: p.y, width: 8, height: 8 })), [marks])
  // `bytes`: the ROM the outlines belong to; `add` keeps those of the change before, if the rink is still as it left it.
  const mark = (at: { x: number; y: number }[], add: boolean, bytes: Uint8Array) =>
    setMarked((was) => {
      const kept = add && was.view === view && was.bytes === project.bytes ? was.at : []
      const seen = new Set(kept.map((p) => `${p.x},${p.y}`))
      return { view, bytes, at: [...kept, ...at.filter((p) => !seen.has(`${p.x},${p.y}`))] }
    })
  const [theme, setTheme] = useState<RinkTheme>('outdoor')
  // A picture with too many different squares, kept for Make it fit's preview: 'pick' swaps the least different squares
  // but those clicked to `keep`; 'choose' only those of the squares clicked to `allow`.
  const [tooMany, setTooMany] = useState<{
    image: Awaited<ReturnType<typeof readImage>>
    view: RinkView
    mode: 'pick' | 'choose'
    keep: { x: number; y: number }[]
    allow: { x: number; y: number }[]
  } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  // The fans in the stands (crowdfans.ts) drawn over the rink in play, to hide or show one by one; and how many the
  // last change hid.
  const [showFans, setShowFans] = useState(false)
  const [fanNote, setFanNote] = useState('')
  const fans = useMemo(() => readCrowdFans(project, opened?.bytes), [project, opened])
  const hasReverse = readGenesisRink(project.bytes, 'reverse') !== null
  // Putting a picture in: NHL 94's rinks (113 rows, the replay icon and three stars box below the rink) and NHL '95's
  // (85 rows, its reverse angle map over the same tiles).
  const importable = (v: RinkView) => (readGenesisRink(project.bytes, v)?.height ?? 0) >= 85 && onChange !== undefined
  const shared = project.game.edition === 95
  const drawn = useMemo(() => {
    const rink = drawGenesisRink(project.bytes, project.teams[home]?.palette.slice(0, 16), project.teams[away]?.palette.slice(16, 32), view)
    // The rink's own two lines as the page has them now (the reverse rink is drawn in them too, as the game does),
    // with the home team's own boards trim and red markings where it has them (arenacolours.ts).
    if (!rink) return null
    const palette = [...project.rinkPalette.slice(0, 32), ...rink.palette.slice(32)]
    const own = readArenaColours(project)?.[home]
    ARENA_SLOTS.forEach((slot, i) => {
      if (own && own[i] !== RINK_OWN) palette[slot] = own[i]
    })
    // The colours a picture is saved, edited and put back in: the rink's own (no team's trim or markings), the first two
    // teams on the benches, whoever is chosen to look at, so that a file goes back the same way it came out, here or
    // in Picture files (the review of 2026-11-27).
    const first = drawGenesisRink(project.bytes, project.teams[0]?.palette.slice(0, 16), project.teams[1]?.palette.slice(16, 32), view)
    const files = [...project.rinkPalette.slice(0, 32), ...(first ?? rink).palette.slice(32)]
    return { picture: rink.picture, palette, files }
  }, [project, home, away, view])

  // Make it fit's preview: the rink as the picture would go in, or why it cannot yet (`over`: how many more squares
  // must go).
  const fitting = tooMany && tooMany.view === view && drawn ? tooMany : null
  // The team colours every team has the same: a bench square painted only in those keeps the teams' colours.
  const teamShared = useMemo(() => sharedTeamColours(project.teams), [project.teams])
  const hold = holdBoxes && !shared
  const preview = useMemo(() => {
    if (!fitting || !drawn) return null
    try {
      const result = importGenesisRink(project.bytes, view, fitting.image, drawn.files, true, undefined, fitting.mode === 'pick' ? { keep: fitting.keep, shared: teamShared, hold, floor: true } : { allow: fitting.allow, shared: teamShared, hold, floor: true })
      const after = drawGenesisRink(result.rom, project.teams[home]?.palette.slice(0, 16), project.teams[away]?.palette.slice(16, 32), view)!.picture
      return { result, rgba: pictureToImage(after, drawn.palette), width: after.width, height: after.height, problem: '', over: 0 }
    } catch (e) {
      return { result: null, rgba: fitting.image.rgba, width: fitting.image.width, height: fitting.image.height, problem: e instanceof Error ? e.message : String(e), over: e instanceof RinkImportError ? e.over : 0 }
    }
  }, [fitting, drawn, project, view, home, away, teamShared, hold])
  // In 'choose', how many squares the picture needs merged with none chosen, for the counter's progress bar.
  // And which squares take some of the room: only those can free any (the others are dimmed).
  const { needed, room } = useMemo(() => {
    const out = { needed: 0, room: new Set<string>() }
    if (!fitting || fitting.mode !== 'choose' || !drawn) return out
    // With the shared colours, as the import itself has them, so the counts agree (the review of 2026-11-29).
    const choice = { allow: [], room: (cells: { x: number; y: number }[]) => cells.forEach((p) => out.room.add(`${p.x},${p.y}`)), shared: teamShared, hold, floor: true }
    try {
      importGenesisRink(project.bytes, view, fitting.image, drawn.files, true, undefined, choice)
    } catch (e) {
      if (e instanceof RinkImportError) out.needed = e.over
    }
    return out
  }, [fitting?.image, fitting?.mode, drawn, project, view, teamShared, hold]) // eslint-disable-line react-hooks/exhaustive-deps
  // The preview block, brought into view when it opens.
  const fitBlock = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (fitting) fitBlock.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [fitting?.image]) // eslint-disable-line react-hooks/exhaustive-deps
  // In 'choose', the squares Pick for me would swap, tinted as those that differ least from another.
  // Only the picture and the rink matter, not the squares chosen.
  const hintImage = fitting?.mode === 'choose' ? fitting.image : null
  const hints = useMemo(() => {
    if (!hintImage || !drawn) return []
    try {
      return importGenesisRink(project.bytes, view, hintImage, drawn.files, true, undefined, { shared: teamShared, hold, floor: true }).at
    } catch {
      return []
    }
  }, [hintImage, drawn, project.bytes, view, teamShared, hold])

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context || !drawn) return
    const image = context.createImageData(drawn.picture.width, drawn.picture.height)
    image.data.set(pictureToImage(drawn.picture, drawn.palette))
    context.putImageData(image, 0, 0)
    context.strokeStyle = 'rgba(255, 220, 0, 0.95)'
    context.lineWidth = 2
    for (const p of marks) context.strokeRect(p.x - 1, p.y - 1, 10, 10)
  }, [drawn, marks, showFans])

  if (!drawn) return null
  // A change to the rink, with the fans over the stands it redrew hidden (`ignore`: squares a stroke merged elsewhere,
  // which hardly change).
  // Returns the ROM put in (with fans hidden), for the outlines.
  const commit = (next: RomProject, ignore: { x: number; y: number }[] = []): Uint8Array => {
    const done = withFansOverChangesHidden(project, next, ignore)
    onChange!(done.project)
    setFanNote(done.hidden ? `${done.hidden} ${done.hidden === 1 ? 'fan' : 'fans'} over the changed stands ${done.hidden === 1 ? 'was' : 'were'} hidden. Show the fans to see or change them.` : '')
    return done.project.bytes
  }
  const fansShown = showFans && view === 'play' && fans !== null && onChange !== undefined
  // The rink's tiles and map, as the ROM has them and as it was opened.
  const region = (rom: Uint8Array, v: RinkView) => {
    const rink = readGenesisRink(rom, v)
    return rink ? { tiles: [rink.tilesAt, rink.tilesAt + rink.tileCount * 32], map: [rink.mapAt + 4, rink.mapAt + 4 + rink.width * rink.height * 2] } : null
  }
  const changed = (v: RinkView) => {
    const [now, was] = [region(project.bytes, v), opened && region(opened.bytes, v)]
    if (!now || !was) return false
    return [now.tiles, now.map].some(([from, to], k) => {
      const [wFrom] = k === 0 ? was.tiles : was.map
      for (let i = 0; i < to - from; i++) if (project.bytes[from + i] !== opened!.bytes[wFrom + i]) return true
      return false
    })
  }
  const putBack = () => {
    if (!opened || !onChange) return
    const bytes = project.bytes.slice()
    for (const v of ['play', 'reverse'] as const) {
      const [now, was] = [region(bytes, v), region(opened.bytes, v)]
      if (!now || !was) continue
      bytes.set(opened.bytes.subarray(was.tiles[0], was.tiles[1]), now.tiles[0])
      bytes.set(opened.bytes.subarray(was.map[0], was.map[1]), now.map[0])
    }
    onChange(withFansAsOpened({ ...project, bytes }, opened, ['rink']))
    setFanNote('')
    // A theme redraws the side-on scoreboard's crowd too, which has its own Put back (the review of 2026-11-29).
    const [sideNow, sideWas] = [horBoardBytes(project), horBoardBytes(opened)]
    const sideChanged = sideNow?.length !== sideWas?.length || (sideNow !== null && sideWas !== null && sideNow.some((b, i) => b !== sideWas[i]))
    setMessage({
      text: `The rink and its fans are as the ROM had them when it was opened.${sideChanged ? ' The side-on scoreboard keeps its picture: to put that back too, use Put back the original under Side-on scoreboard.' : ''} Undo takes it back.`,
      failed: false,
    })
  }
  const copyBenches = async (file: File) => {
    try {
      const source = new Uint8Array(await file.arrayBuffer())
      const results = withBenchesFrom(project.bytes, source, drawn.files, copyBoxes)
      const bytes = results[results.length - 1].rom
      const merged = results.reduce((n, r) => n + r.swapped, 0)
      commit({ ...project, bytes })
      setBenchBase(bytes)
      setMessage({
        text: `Both benches${copyBoxes ? ' and both penalty boxes' : ''}, on the rink and the reverse angle replay's, are as ${file.name} has them.${merged > 0 ? ` To make room, ${merged} nearly matching ${merged === 1 ? 'square' : 'squares'} elsewhere on the rink ${merged === 1 ? 'was' : 'were'} merged with the closest.` : ''} Undo takes it back.`,
        failed: false,
      })
    } catch (e) {
      setMessage({ text: e instanceof RinkImportError ? e.message : `${file.name} could not be read as an NHL 94 ROM.`, failed: true })
    }
  }
  // Bench squares that left the teams' colours, said plainly.
  const benchNote = (result: RinkImport) => {
    const n = result.movedToRink.length
    if (n === 0) return ''
    // Those shared colours the rink's paint colours have too (retail: $000, $222 and $66A).
    const words = [...new Set(teamShared.map((c) => project.teams[0]?.palette[c] ?? -1))]
      .filter((w) => RINK_COLOURS.some((i) => project.rinkPalette[i] === w))
      .map((w) => `$${w.toString(16).toUpperCase().padStart(3, '0')}`)
    return (
      ` ${n} bench ${n === 1 ? 'square' : 'squares'} now ${n === 1 ? 'takes' : 'take'} the rink's colours, so the seated players in ${n === 1 ? 'it' : 'them'} no longer wear their team's colours.` +
      (words.length > 0 ? ` To keep those, paint bench squares only in colours every team shares (${words.join(', ')}).` : '')
    )
  }
  // A painted bench floor taken as the benches' floor, said plainly.
  const floorNote = (result: RinkImport) =>
    result.floor === undefined
      ? ''
      : ` The benches' floor you painted is now The benches' floor (below), in $${project.rinkPalette[result.floor].toString(16).toUpperCase().padStart(3, '0')}, so the seated players keep their team colours.`
  // A picture put in: as it is, or as Make it fit's preview has it (`fitted`).
  const putIn = (image: Awaited<ReturnType<typeof readImage>>, fitted?: RinkImport) => {
    setTooMany(null)
    try {
      const result = fitted ?? importGenesisRink(project.bytes, view, image, drawn.files, false, undefined, { shared: teamShared, hold, floor: true })
      mark(result.at, false, commit({ ...project, bytes: result.rom }))
      const swapped = result.swapped
        ? ` To fit, ${result.swapped} squares were swapped for the closest ones the rink has: ${result.pixels} ${result.pixels === 1 ? 'pixel' : 'pixels'} in ${result.places} ${result.places === 1 ? 'place' : 'places'} differ from the picture, outlined in yellow.`
        : ''
      setMessage({
        text: `${view === 'play' ? 'The rink' : "The reverse angle replay's rink"} is now the picture: it takes ${result.used} of the ${result.room} squares of 8 by 8 pixels there is room for.${swapped}${benchNote(result)}${floorNote(result)} Undo takes it back.`,
        failed: false,
      })
    } catch (e) {
      if (e instanceof RinkImportError && e.over > 0) setTooMany({ image, view, mode: 'pick', keep: [], allow: [] })
      setMessage({ text: e instanceof Error ? e.message : String(e), failed: true })
    }
  }
  // A square of the preview clicked: kept exact (or no longer), or chosen to merge (or no longer).
  const fitSquare = (at: { x: number; y: number }) => {
    if (!fitting) return
    const same = (p: { x: number; y: number }) => p.x === at.x && p.y === at.y
    if (fitting.mode === 'choose') {
      if (!room.has(`${at.x},${at.y}`)) {
        setMessage({ text: "That square takes none of the rink's room (it repeats one the rink keeps anyway), so choosing it frees nothing: choose a bright one.", failed: false })
        return
      }
      setMessage(null)
      setTooMany({ ...fitting, allow: fitting.allow.some(same) ? fitting.allow.filter((p) => !same(p)) : [...fitting.allow, at] })
    } else if (fitting.keep.some(same)) {
      setTooMany({ ...fitting, keep: fitting.keep.filter((p) => !same(p)) })
    } else if (preview?.result?.at.some(same)) {
      setTooMany({ ...fitting, keep: [...fitting.keep, at] })
    }
  }
  const fitBoxes: FitBox[] = !fitting
    ? []
    : [
        ...(fitting.mode === 'choose' ? hints.map((p) => ({ ...p, kind: 'hint' as const })) : []),
        ...(fitting.mode === 'choose' && room.size > 0 ? dimmed(room, preview?.height ?? 0) : []),
        ...(preview?.result?.at ?? []).map((p) => ({ ...p, kind: 'swap' as const })),
        ...(fitting.mode === 'pick' ? fitting.keep.map((p) => ({ ...p, kind: 'kept' as const })) : fitting.allow.map((p) => ({ ...p, kind: 'chosen' as const }))),
      ]
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const importFile = async (file: File) => {
    let image: Awaited<ReturnType<typeof readImage>>
    try {
      image = await readImage(file)
    } catch {
      setTooMany(null)
      setMessage({ text: `${file.name} could not be read as a picture.`, failed: true })
      return
    }
    putIn(image)
  }
  // The rows in play, to draw on, and a drawing as the import takes a picture.
  const inPlay = (picture: Picture): Picture => ({ width: picture.width, height: SHOWN_ROWS * 8, pixels: picture.pixels.slice(0, picture.width * SHOWN_ROWS * 8) })
  const asImage = (picture: Picture) => ({ rgba: pictureToImage(picture, drawn.files), width: picture.width, height: picture.height })
  const stroke = (picture: Picture) => {
    try {
      // Where the rink has no room for a new square (NHL '95 has none), room is made from its own nearly matching
      // squares, and the stroke stays as drawn.
      const result = importGenesisRink(project.bytes, view, asImage(picture), drawn.files, 'keep-new', undefined, { shared: teamShared })
      // A stroke may make room by merging a few squares, not by wearing the rink down (a scribble over it all).
      if (result.swapped > MOST_MERGED) {
        setRefused(
          `This stroke needs ${result.swapped} more different squares than the rink has room for, and making that room would merge ${result.swapped} of the rink's own squares elsewhere (at most ${MOST_MERGED} a stroke). Draw a smaller stroke, or repeat squares: Copy and Stamp on the grid cost nothing.`,
        )
        return
      }
      mark(result.at, true, commit({ ...project, bytes: result.rom }, result.at))
      setMessage(
        result.swapped > 0
          ? {
              text:
                `To make room, ${result.swapped} nearly matching ${result.swapped === 1 ? 'square' : 'squares'} elsewhere on the rink ${result.swapped === 1 ? 'was' : 'were'} merged with the closest, ` +
                `${result.pixels} ${result.pixels === 1 ? 'pixel' : 'pixels'} changed` +
                (result.at.length > 0 ? `, at ${result.at.slice(0, 6).map((p) => `x ${p.x}, y ${p.y}`).join('; ')}${result.at.length > 6 ? ` and ${result.at.length - 6} more` : ''}` : '') +
                `, outlined in yellow.${benchNote(result)} Undo takes it back.`,
              failed: false,
            }
          : result.movedToRink.length > 0
            ? { text: `${benchNote(result).trim()} Undo takes it back.`, failed: false }
            : null,
      )
      setRefused('')
    } catch (e) {
      setRefused(e instanceof RinkImportError ? e.message : String(e))
    }
  }
  const squaresUsed = (picture: Picture) => {
    try {
      const result = importGenesisRink(project.bytes, view, asImage(picture), drawn.files, false, undefined, { shared: teamShared })
      return { text: `It takes ${result.used} of the ${result.room} squares of 8 by 8 pixels the rink has room for.`, over: false }
    } catch (e) {
      return e instanceof RinkImportError ? { text: e.message, over: true } : null
    }
  }
  const teamChoice = (label: string, value: number, set: (n: number) => void) => (
    <label>
      {label}{' '}
      <select value={value} onChange={(e) => set(Number(e.target.value))}>
        {project.teams.map((team, i) => (
          <option key={i} value={i}>
            {teamDisplayName(team)}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <section>
      <h2>The whole rink</h2>
      <p className="note">
        The rink as the game has it: the ice and its markings, the boards, the benches, the penalty boxes and the crowd,
        {` ${drawn.picture.width} by ${drawn.picture.height}`} pixels. The block at centre ice is where the game puts
        the home team's centre ice logo as a game starts{drawn.picture.height > 700 ? '. Only the top 680 rows are the rink; the rows below hold the replay icon and other pieces the game uses' : ''}. The players on the benches take the colours of the teams
        playing{shared ? '' : ', and the home team’s own boards trim and red markings show where it has them'}: choose the two teams below to see them. <b>Export as PNG</b> saves the picture, to look at or to draw on in a paint
        program. The saved picture is always in the rink's own colours with the first two teams on the benches, whichever
        teams are chosen, so that it goes back in the same way here and in Picture files.
      </p>
      {importable(view) && (
        <p className="note">
          <b>Import a PNG</b> puts an edited picture back in place of the rink. It has to be the same size as the export
          (or only its top 680 rows). The rink is made of squares of 8 by 8 pixels, and each keeps to the row of colours it
          has now: one of the rink's two (<b>Ice</b> and <b>Arena</b>) or, for the players on the benches, their team's. Your
          colours are matched to the nearest in that row. A rink square may change to the rink's other row where that fits
          it better (only one has the crowd's skin colours). A bench square you change keeps the
          teams' colours if you only use colours every team shares; otherwise it moves to the rink's colours, so it
          looks the same whichever teams play, and the seated players in that square lose their team's colours. The centre ice logo's block{shared ? '' : ', the replay icon and the three stars box below the rink'}{' '}
          stay as they are, and so do the boards and glass drawn in front of the players.{' '}
          {shared &&
            "On NHL '95 the reverse angle replay's rink is drawn from the same squares, so a picture for one keeps the other as it is. The rink uses all its room already, so new squares have to replace others. "}
          The
          rink has room for only so many different squares; one that repeats another, or another turned round, costs
          nothing. When a picture needs more, the page says so and offers <b>Make it fit</b>, a preview with some squares swapped for the
          closest ones the rink has: click a swapped square to keep it exact, or choose the squares that may be merged
          yourself. The reverse angle replay has a rink of its own: put a
          picture in for it too, or its replays show the old rink. <b>Edit the rink…</b> draws on it here instead, with the
          same rules. Each stroke goes in as you draw (Undo takes it back), and the page counts the squares. A stroke on a
          full rink merges up to 16 nearly matching squares elsewhere to make room (outlined in yellow until Undo or
          another change); a stroke that needs more is refused.{' '}
          <b>Copy</b> and <b>Stamp</b> repeat an ad along the boards, snapped to the squares, for nothing.{' '}
          <b>Drawing guide</b> saves a picture to keep beside
          the export while you draw, not to import. It shows the 8 by 8 grid, with the boards (for ads), benches,
          penalty boxes and end glass bright, the rest dimmed, and in red the centre ice block that stays as it is. Tested in
          the game by the NHL94 Match Viewer project.
        </p>
      )}
      <p>
        {hasReverse && (
          <>
            <label>
              Rink{' '}
              <select aria-label="Which rink" value={view} onChange={(e) => setView(e.target.value as RinkView)}>
                <option value="play">In play</option>
                <option value="reverse">Reverse angle replays</option>
              </select>
            </label>{' '}
          </>
        )}
        {teamChoice('Home', home, setHome)} {teamChoice('Visitors', away, setAway)}{' '}
        <button
          onClick={async () => {
            try {
              download(await pictureToPng(drawn.picture, drawn.files), view === 'play' ? 'rink.png' : 'rink_reverse.png', 'image/png')
              setMessage(null)
            } catch (e) {
              setMessage({ text: e instanceof Error ? e.message : String(e), failed: true })
            }
          }}
        >
          Export as PNG
        </button>{' '}
        {importable(view) && (
          <>
            <button aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? 'Stop editing' : 'Edit the rink…'}
            </button>{' '}
            <button
              onClick={async () => {
                try {
                  const guide = genesisRinkGuide(project.bytes, view, drawn.files)
                  if (!guide) return
                  download(await rgbaToPng(guide.rgba, guide.width, guide.height), view === 'play' ? 'rink_guide.png' : 'rink_reverse_guide.png', 'image/png')
                } catch (e) {
                  setMessage({ text: e instanceof Error ? e.message : String(e), failed: true })
                }
              }}
            >
              Drawing guide
            </button>{' '}
          </>
        )}
        {importable(view) && (
          <label className="button">
            Import a PNG…
            <input
              type="file"
              accept="image/png,image/*"
              hidden
              aria-label="Import a rink picture"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void importFile(file)
              }}
            />
          </label>
        )}{' '}
        {opened && onChange && (changed('play') || changed('reverse')) && <button onClick={putBack}>Put back the original rink</button>}
      </p>
      {importable(view) && !shared && (
        <p>
          <label>
            <input type="checkbox" checked={holdBoxes} onChange={(e) => setHoldBoxes(e.target.checked)} /> Keep this ROM's benches and penalty boxes
          </label>{' '}
          <span className="note">
            A picture drawn on another ROM's export (the original game's, say) has that ROM's benches and penalty boxes in it,
            in its teams' colours. With this ticked, benches and boxes that look like the original game's or this ROM's are
            left out of an import, and this ROM's stay. Those you drew yourself (grey penalty boxes, say) go in. Untick it to
            put in the picture's benches and boxes whatever they show. Tested in the game by the NHL94 Match Viewer
            project.
          </span>
        </p>
      )}
      {onChange && rinkThemesSupported(project) && (
        <p>
          <label>
            Rink theme{' '}
            <select value={theme} onChange={(e) => setTheme(e.target.value as RinkTheme)}>
              {RINK_THEMES.map((t) => (
                <option key={t.theme} value={t.theme}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>{' '}
          <button
            onClick={() => {
              try {
                commit({ ...project, ...withRinkTheme(project, theme, drawn.files) })
                const name = RINK_THEMES.find((t) => t.theme === theme)!.name
                setMessage({ text: `${name} is in: the stands are redrawn on the rink in play, the reverse angle replay's rink and the side-on scoreboard, and the fans over them are hidden. Undo takes it all back.`, failed: false })
              } catch (e) {
                setMessage({ text: e instanceof RinkImportError ? e.message : String(e), failed: true })
              }
            }}
          >
            Put in the theme
          </button>{' '}
          <span className="note">
            {RINK_THEMES.find((t) => t.theme === theme)!.note} The ice, boards, benches and penalty boxes stay as they are.
            The fans that move (who jump at a goal) are hidden too, so <b>No fans in the stands</b> on the Hacks page is
            not needed. Tested in the game by the NHL94 Match Viewer project.
          </span>
        </p>
      )}
      {onChange && opened && <BenchFloorChoice project={project} opened={benchBase && readBenchFloor(project, benchBase) ? benchBase : opened.bytes} onChange={onChange} onDone={(text) => setMessage({ text, failed: false })} />}
      {onChange && <GreyFloorChoice project={project} onChange={onChange} onDone={(text, failed) => setMessage({ text, failed })} />}
      {onChange && !shared && (
        <p>
          <label className="button">
            Copy the benches from another ROM…
            <input
              type="file"
              accept=".bin,.md,.gen,.smd"
              hidden
              aria-label="Copy the benches from another ROM"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void copyBenches(file)
              }}
            />
          </label>{' '}
          <label>
            <input type="checkbox" checked={copyBoxes} onChange={(e) => setCopyBoxes(e.target.checked)} /> and the penalty boxes
          </label>{' '}
          <span className="note">
            Puts both benches, on the rink and the reverse angle replay's, back as another NHL 94 ROM has them (the
            original game, or your league's ROM from before), with each team's colours on them. Use it when painted
            benches have lost the players' team colours: a picture cannot bring them back, as its benches are in only two
            teams' colours. Tick <b>and the penalty boxes</b> to copy those too, from your league's own ROM, say; the
            original game's are an orange seat on the ice's colour. The rest of the rink stays as it is. Tested
            in the game by the NHL94 Match Viewer project.
          </span>
        </p>
      )}
      {message && <p className={message.failed ? 'error' : 'note'}>{message.text}</p>}
      {onChange && fans && view === 'play' && (
        <p>
          <button aria-pressed={showFans} onClick={() => setShowFans(!showFans)}>
            {showFans ? 'Hide the fan boxes' : 'Show the fans'}
          </button>{' '}
          {showFans && (
            <>
              <button disabled={!fans.rink.some((f) => f.hidden || f.partly)} onClick={() => onChange(withFansHidden(project, 'rink', fans.rink.map((_, n) => n), false, opened?.bytes))}>
                Show every fan
              </button>{' '}
              <button disabled={fans.rink.every((f) => f.hidden)} onClick={() => onChange(withFansHidden(project, 'rink', fans.rink.map((_, n) => n), true, opened?.bytes))}>
                Hide every fan
              </button>{' '}
            </>
          )}
          <span className="note">
            {showFans
              ? `${fans.rink.length} fans, ${fans.rink.filter((f) => f.hidden).length} hidden (red crosses; orange: partly hidden). Click a fan's box to hide or show that fan, or drag a box over the picture to hide every fan it touches (hold Shift to show them instead). The small boxes at the top end are the hats thrown at a goal, which land on the ice. `
              : ''}
            The game draws the fans who move over the stands. When you change the stands here (with a picture, a stroke or a
            theme), the fans over the changed part are hidden, and you can hide or show each one by hand. Tested in the game by the NHL94 Match Viewer project.
          </span>
        </p>
      )}
      {fanNote && <p className="note">{fanNote}</p>}
      {marks.length > 0 && (
        <p>
          <span className="note">
            {marks.length} {marks.length === 1 ? 'square' : 'squares'} changed to make room, outlined in yellow.
          </span>{' '}
          <button onClick={() => mark([], false, project.bytes)}>Hide the outlines</button>
        </p>
      )}
      {editing && importable(view) && (
        <PixelEditor
          title={view === 'play' ? 'Rink' : 'Reverse angle rink'}
          picture={inPlay(drawn.picture)}
          palette={drawn.files}
          colours={RINK_COLOURS}
          limit={squaresUsed}
          problem={refused || undefined}
          snap={8}
          startZoom={4}
          marks={editorMarks}
          onCommit={stroke}
          onClose={() => {
            setEditing(false)
            setRefused('')
          }}
        />
      )}
      {fitting && preview && (
        <div className="fit-preview" ref={fitBlock}>
          <div className="fit-bar">
            {fitting.mode === 'choose' && (
              <p className={preview.result ? 'fit-count fit-ready' : 'fit-count'} role="status">
                {preview.result ? 'Enough chosen: click Put it in.' : preview.over > 0 ? `Choose ${preview.over} more ${preview.over === 1 ? 'square' : 'squares'}` : preview.problem}
                {needed > 0 && <progress max={needed} value={preview.result ? needed : Math.max(0, needed - preview.over)} aria-label="Squares chosen" />}
              </p>
            )}
            {fitting.mode === 'pick' && (
              <p className={preview.result ? 'fit-count fit-ready' : 'fit-count'} role="status">
                {preview.result ? `${plural(preview.result.swapped, 'square', 'squares')} to swap, outlined in yellow` : `Too many kept: room for ${plural(preview.over, 'more square', 'more squares')} is needed`}
              </p>
            )}
            <p>
              <button disabled={!preview.result} onClick={() => preview.result && putIn(fitting.image, preview.result)}>
                Put it in
              </button>{' '}
              {fitting.mode === 'pick' ? (
                <button disabled={fitting.keep.length === 0} onClick={() => setTooMany({ ...fitting, keep: [] })}>
                  Keep none
                </button>
              ) : (
                <button disabled={fitting.allow.length === 0} onClick={() => setTooMany({ ...fitting, allow: [] })}>
                  Choose none
                </button>
              )}{' '}
              <button
                onClick={() => {
                  setTooMany(null)
                  setMessage(null)
                }}
              >
                Cancel
              </button>
            </p>
          </div>
          <ol className="fit-steps">
            <li>
              <b>The picture is not in yet.</b> It needs more different squares than the rink has room for, so some must be
              merged with the closest ones the rink has. Choose how:{' '}
              <label>
              <input type="radio" name="fit-mode" checked={fitting.mode === 'pick'} onChange={() => setTooMany({ ...fitting, mode: 'pick' })} /> Pick for me
            </label>{' '}
            <label>
              <input type="radio" name="fit-mode" checked={fitting.mode === 'choose'} onChange={() => setTooMany({ ...fitting, mode: 'choose' })} /> I'll choose the squares
              </label>
            </li>
            <li>
              {fitting.mode === 'choose'
                ? "Click squares in the picture below that may be merged (blue; click again to undo). Only the bright squares count: the dimmed ones take none of the rink's room, so choosing them frees nothing. The tinted ones differ least from another, so they change the least. The count above goes down as you choose."
                : 'Check the yellow squares in the picture below. Click one to keep it exact (green); another is swapped instead.'}
            </li>
            <li>
              <b>Put it in</b> (at the top, it stays in view as you scroll). Undo takes it back.
            </li>
          </ol>
          <p className="note">
            {fitting.mode === 'pick' &&
              (preview.result
                ? `To fit, ${plural(preview.result.swapped, 'square', 'squares')} would be swapped for the closest ones the rink has (${plural(preview.result.pixels, 'pixel differs', 'pixels differ')}), outlined in yellow` +
                  (preview.result.places > preview.result.at.length ? `, ${plural(preview.result.places - preview.result.at.length, 'place', 'places')} of them on the other rink` : '') +
                  `. Click one to keep it exact; another is then swapped instead.` +
                  (fitting.keep.length > 0 ? ` ${plural(fitting.keep.length, 'square', 'squares')} kept, outlined in green: click one to let it go.` : '')
                : preview.over > 0
                  ? `Keeping ${plural(fitting.keep.length, 'square', 'squares')} exact leaves too little room: the picture still needs room for ${preview.over} more. Click a green one to let it go, or Keep none.`
                  : preview.problem)}
            {fitting.mode === 'choose' &&
              `Click the squares that may be merged with the closest ones the rink has (blue; click again to undo). Tinted: those that differ least from another. ` +
                (preview.result
                  ? `Enough chosen: ${plural(preview.result.swapped, 'square', 'squares')} would be swapped (${plural(preview.result.pixels, 'pixel differs', 'pixels differ')}), outlined in yellow.`
                  : preview.over > 0
                    ? `Choose ${preview.over} more ${preview.over === 1 ? 'square' : 'squares'} that may be merged.`
                    : preview.problem)}
          </p>
          <div className="rink-picture">
            <RinkFitPreview rgba={preview.rgba} width={preview.width} height={preview.height} scale={2} boxes={fitBoxes} label="Make it fit preview" onSquare={fitSquare} />
          </div>
        </div>
      )}
      <div className="rink-picture">
        {fansShown ? (
          <FansPicture
            picture={drawn.picture}
            palette={drawn.palette}
            fans={fans.rink}
            scale={2}
            label="The whole rink, with its fans"
            marks={marks}
            onToggle={(n) => onChange!(withFansHidden(project, 'rink', [n], !fans.rink[n].hidden, opened?.bytes))}
            onArea={(touched, hide) => onChange!(withFansHidden(project, 'rink', touched, hide, opened?.bytes))}
          />
        ) : (
          <canvas ref={canvas} width={drawn.picture.width} height={drawn.picture.height} aria-label="The whole rink" />
        )}
      </div>
    </section>
  )
}

// The benches' floor (NHL 94, greyfloor.ts): see-through as in the original game, the ice showing, or one of the rink's
// own colours, drawn by the game over it.
function GreyFloorChoice({ project, onChange, onDone }: { project: RomProject; onChange: (project: RomProject) => void; onDone: (text: string, failed: boolean) => void }) {
  const colour = readGreyFloor(project)
  if (colour === undefined) return null
  const word = (c: number) => `$${project.rinkPalette[c].toString(16).toUpperCase().padStart(3, '0')}`
  const [r, g, b] = colour ? colorRgb(project.rinkPalette[colour]) : [0, 0, 0]
  return (
    <p>
      <label>
        The benches' floor:{' '}
        <select
          aria-label="The benches' floor colour"
          value={colour ?? ''}
          onChange={(e) => {
            try {
              const next = e.target.value === '' ? null : Number(e.target.value)
              onChange({ ...project, bytes: withGreyFloor(project.bytes, next) })
              onDone(
                next === null
                  ? "The benches' floor is see-through again, as in the original game: the ice shows there. Undo takes it back."
                  : `The benches' floor is rink colour ${next} (${word(next)}), on the rink and the reverse angle replay's. Undo takes it back.`,
                false,
              )
            } catch (err) {
              onDone(err instanceof Error ? err.message : String(err), true)
            }
          }}
        >
          <option value="">See-through: the ice shows (the game's own)</option>
          {RINK_COLOURS.map((c) => (
            <option key={c} value={c}>
              Rink colour {c}: {word(c)}
            </option>
          ))}
        </select>
      </label>{' '}
      {colour !== null && <span style={{ display: 'inline-block', width: '1.2em', height: '1.2em', verticalAlign: 'middle', border: '1px solid var(--line)', background: `rgb(${r}, ${g}, ${b})` }} aria-hidden="true" />}{' '}
      <label>
        <input
          type="checkbox"
          checked={readGreyFloorBoxes(project)}
          disabled={colour === null}
          onChange={(e) => {
            try {
              onChange({ ...project, bytes: withGreyFloor(project.bytes, colour, e.target.checked) })
              onDone(
                e.target.checked
                  ? `The penalty boxes' floor is rink colour ${colour} (${word(colour!)}) too. Undo takes it back.`
                  : "The penalty boxes' floor is as the rink has it again. Undo takes it back.",
                false,
              )
            } catch (err) {
              onDone(err instanceof Error ? err.message : String(err), true)
            }
          }}
        />{' '}
        and the penalty boxes' floor
      </label>{' '}
      <span className="note">
        The floor around the seated players is see-through in the original game, so it shows the ice's colour. Here the
        game can draw it in one of the rink's own colours instead (a light grey, say), on both benches, in play and in
        replays, with the players in front. It follows the benches as they are when the ROM is saved, so paint them first
        or after, as you like. At very busy moments (mostly the faceoff close-up) a little of it may appear an instant
        late. Tick <b>and the penalty boxes' floor</b> to give the penalty boxes' see-through floor the same colour, with
        the players in the box in front; the boxes are otherwise left as they are. Tested in the game by the NHL94 Match
        Viewer project.
      </span>
    </p>
  )
}

// The bench players' shadows (NHL 94, readBenchFloor in genesisrink.ts; colour 2 of the team lines, which Match Viewer
// first read as the floor: the floor is the backdrop): one of the colours every team has the same, so both benches look
// alike whoever plays; and the teams whose own colour 2 differs.
function BenchFloorChoice({ project, opened, onChange, onDone }: { project: RomProject; opened: Uint8Array; onChange: (project: RomProject) => void; onDone: (text: string) => void }) {
  const floor = readBenchFloor(project, opened)
  if (!floor || floor.choices.length === 0) return null
  const current = floor.choices.find((c) => c.colour === floor.colour)
  const rgb = (word: number) => {
    const [r, g, b] = colorRgb(word)
    return `rgb(${r}, ${g}, ${b})`
  }
  return (
    <p>
      <label>
        The bench players' shadows:{' '}
        <select
          aria-label="The bench players' shadows colour"
          value={floor.colour ?? ''}
          onChange={(e) => {
            onChange({ ...project, bytes: withBenchFloor(project.bytes, opened, Number(e.target.value)) })
            onDone("The bench players' shadows are in their new colour, on the rink and the reverse angle replay's. Undo takes it back.")
          }}
        >
          {floor.colour === null && <option value="">Mixed</option>}
          {floor.colour !== null && !current && <option value={floor.colour}>Colour {floor.colour} (differs by team)</option>}
          {floor.choices.map((c) => (
            <option key={c.colour} value={c.colour}>
              Colour {c.colour}: ${c.word.toString(16).toUpperCase().padStart(3, '0')}
              {c.colour === 2 ? " (the game's own)" : ''}
            </option>
          ))}
        </select>
      </label>{' '}
      {current && (
        <span style={{ display: 'inline-block', width: '1.2em', height: '1.2em', verticalAlign: 'middle', border: '1px solid var(--line)', background: rgb(current.word) }} aria-hidden="true" />
      )}{' '}
      <span className="note">
        The dark shadows at the bench players' legs are drawn in each team's colour 2, black for every team in the
        original game. Here they can be any colour every team has the same, so both benches look alike whoever plays;
        the players stay as they are. For the floor around them, see <b>The benches' floor</b>, below.
        {floor.odd.length > 0 &&
          ` Some teams' own colour 2 is not the others' (${floor.odd.map((t) => teamDisplayName(project.teams[t])).join(', ')}), so their bench's shadows look different (pink or brown, say): choose a colour above to make them alike.`}{' '}
        Tested in the game by the NHL94 Match Viewer project.
      </span>
    </p>
  )
}
