import { Fragment, useContext, useEffect, useState, type ReactNode } from 'react'
import { snesBannerNameProblem } from './core/snesblockpicture'
import { readClipboard, writeClipboard } from './clipboard'
import { rosterAverage, shownRatingMost } from './core/shownrating'
import { ATTRIBUTE_VIEWS, attributeNote, attributeText, isRating, type AttributeKind, type AttributeView } from './core/attributes'
import { hex } from './core/bytes'
import { GOALIE_ARCHETYPES, LEVELS, madeAttributes, RANDOM_LEVEL, randomLevel, SKATER_ARCHETYPES, type Make } from './core/archetypes'
import { randomName } from './core/randomnames'
import { copiedPhotos, copiedPlayerCount, copyLines, copyPlayers, pasteConversionNote, pasteLines, pastePlayers } from './core/clipboard'
import type { PlayerPhoto } from './core/playerphotos'
import { colorFormat } from './core/color'
import type { GameConfig } from './core/games'
import type { SpriteImage } from './core/snes'
import { QUICK_EDIT_JERSEY_LABEL, QUICK_EDIT_KEY_LABELS, quickEdit } from './core/quickedit'
import { lineupRatings } from './core/league'
import { brokenLines, buildLines, knowsHands } from './core/linebuilder'
import { LineOptionsPicker } from './LineOptions'
import { useLineOptions } from './useLineOptions'
import { freeSkater, playerRole, repeatedLineSlots, SKATER_LINE_SLOTS, slotRole, suitsSlot as suitsSlotFor } from './core/lines'
import { hasLeagueValue, leagueValue, LEAGUE_VALUE_TITLE } from './core/leaguevalue'
import { overallRating } from './core/rating'
import { resetTeamPart, teamPartChanged, type TeamPart } from './core/reset'
import {
  addPlayer,
  canAddPlayer,
  canDeletePlayer,
  deletePlayer,
  MAX_GOALIES,
  MAX_ROSTER,
  movePlayer,
  movePlayerTo,
  setForwards,
  setGoalieNibble,
} from './core/roster'
import { goalieCount, type Player, type Team } from './core/team'
import { ratingUse } from './core/ratinguse'
import { setTeamRating, TEAM_RATINGS, teamRatingChoices, teamRatings, type TeamRating } from './core/teamratings'
import { gridKeyDown, stepKey, typedValue } from './gridKeys'
import { PageHelp } from './PageHelp'
import { PaletteEditor, Preview } from './Palette'
import { ResetButton } from './ResetButton'
import { useNarrow } from './useNarrow'
import { NumberField } from './NumberField'
import { ColumnOrderButton } from './ColumnOrder'
import { GoToPlace } from './places'
import type { RosterCardLayout } from './rosterCard'
import { RosterCardPanel } from './RosterCardPanel'
import { useAttributeOrder } from './useColumnOrder'

const ATTRIBUTE_VALUES = Array.from({ length: 16 }, (_, i) => i)

// The game's font covers the printable ASCII characters only.
function cleanText(text: string): string {
  return text.replace(/[^\x20-\x7d]/g, '')
}


// The penalty-kill lines, as games.ts labels them.
const PENALTY_KILL_LINES = ['PK1', 'PK2']
interface Props {
  game: GameConfig
  // Whether the ROM's Edit Lines puts any skater at any position (an SNES hack).
  anyPosition?: boolean
  team: Team
  // The team as it is in the ROM that was opened, for resetting to.
  original: Team
  // Whether anything about the team, its pictures included, has been changed.
  changed: boolean
  onResetAll: () => void
  onChange: (team: Team) => void
  // A player's own photo, to copy with them, where the ROM's photos can be read.
  photoOf?: (index: number) => PlayerPhoto | null
  // The team after a paste, with each pasted row given its new player's photo (null: they have none).
  onPasteWithPhotos?: (team: Team, rows: { slot: number; goalie: boolean; photo: PlayerPhoto | null }[]) => string[]
  // How attributes show: ratings 0-6, the game's ranges, or the values stored in the ROM.
  attributeView: AttributeView
  onAttributeViewChange: (view: AttributeView) => void
  // Whether keyboard keys adjust the ticked players' attributes.
  quickKeys: boolean
  onQuickKeysChange: (on: boolean) => void
  // The order the roster tables are shown in. It never changes the roster itself.
  rosterSort: RosterSort
  onRosterSortChange: (sort: RosterSort) => void
  otherTeams: { teamName: string; index: number }[]
  // Players on the other teams with this in their name.
  findElsewhere?: (text: string) => { team: number; teamName: string; index: number; name: string }[]
  // Shown under the team's names: what still shows the old one after a change of name.
  renamed?: ReactNode
  // Moves players to another team. Returns a message if it cannot be done.
  onMovePlayers: (indexes: number[], to: number) => string
  // Players held on no team, to sign from, and how many there are to release to.
  freeAgents: { name: string; role: string; overall: number }[]
  // Releases players to the free agents, or signs one of them, a goalie
  // taking the place of the goalie ticked. Each returns a message if it cannot be done.
  onRelease: (indexes: number[]) => string
  onSign: (agent: number, goalies: number[]) => string
  // Saves the roster as a picture to post, laid out as chosen.
  onRosterCard: (layout: RosterCardLayout) => void
  // Positions on each line that this ROM leaves empty on every team.
  emptySlots: boolean[][]
  // Shown at the end of the page: the team's logos and banners.
  footer?: ReactNode
  // At the page's top, above everything else: the list of teams to choose from.
  header?: ReactNode
  // For the SNES game, its own players to show the colours on.
  players?: SpriteImage[]
  // The six team ratings as this ROM reads them (see ppfix.ts).
  teamRatingList?: TeamRating[]
}

export type RosterSort = 'roster' | 'name' | 'lastName' | 'jersey' | 'overall' | 'value'

const ROSTER_SORTS: { value: RosterSort; label: string }[] = [
  { value: 'roster', label: 'Roster order' },
  { value: 'name', label: 'First name' },
  { value: 'lastName', label: 'Last name' },
  { value: 'jersey', label: 'Jersey number' },
  { value: 'overall', label: 'Overall rating, best first' },
  { value: 'value', label: 'League value, best first' },
]

// The most players of other teams Find lists.
const MOST_ELSEWHERE = 8

export function TeamEditor(props: Props) {
  const { game, team, onChange, attributeView, onAttributeViewChange, quickKeys, onQuickKeysChange } = props
  const rawAttributes = attributeView === 'stored'
  const ranges = attributeView === 'ranges'
  const { rosterSort: chosenSort, onRosterSortChange, otherTeams, onMovePlayers, footer, header, original, emptySlots, photoOf, onPasteWithPhotos, anyPosition = false } = props
  const goalies = goalieCount(team)
  const ratings = teamRatings(team)
  // The order the attribute columns are shown in, the same on every page.
  const skaterOrder = useAttributeOrder(game, 'skaters')
  const goalieOrder = useAttributeOrder(game, 'goalies')
  // Roster rows ticked for copying and pasting. Undo can shorten the roster
  // under them, so ticks past its end are dropped.
  const [allTicked, setTicked] = useState<number[]>([])
  const ticked = allTicked.filter((index) => index < team.players.length)
  const [notice, setNotice] = useState('')
  const [nameFilter, setNameFilter] = useState('')
  const goTo = useContext(GoToPlace)
  // Players of that name on other teams, from two letters on (one letter is in nearly every name).
  const elsewhere = nameFilter.trim().length >= 2 ? (props.findElsewhere?.(nameFilter) ?? []) : []
  // On a narrow window, the players whose cards are open for editing.
  const narrow = useNarrow()
  const [openCards, setOpenCards] = useState<number[]>([])
  // A roster row being dragged, and the row it is over.
  const [dragged, setDragged] = useState<number | null>(null)
  const [dropOn, setDropOn] = useState<number | null>(null)
  const [moveTo, setMoveTo] = useState(otherTeams[0]?.index ?? 0)
  const [signing, setSigning] = useState(0)
  // Making up attributes for the ticked players (archetypes.ts).
  const [skaterKind, setSkaterKind] = useState(SKATER_ARCHETYPES[0].value)
  const [goalieKind, setGoalieKind] = useState(GOALIE_ARCHETYPES[0].value)
  const [level, setLevel] = useState('average')
  const [withNames, setWithNames] = useState(false)
  // The Roster tab's rarer tools, folded away; open while quick edit keys are on.
  const [moreTools, setMoreTools] = useState(quickKeys)
  const tickedGoalies = ticked.filter((index) => index < goalies).length
  const tickedSkaters = ticked.length - tickedGoalies
  function makeTicked(random: boolean) {
    if (tickedGoalies > 0 && tickedSkaters > 0) return
    // With a random level, each player gets their own.
    const levelFor = () => (level === RANDOM_LEVEL ? randomLevel() : (LEVELS.find((l) => l.value === level) ?? LEVELS[3]))
    const makeFor = (isGoalie: boolean): Make =>
      random
        ? { random: true }
        : { archetype: (isGoalie ? GOALIE_ARCHETYPES : SKATER_ARCHETYPES).find((a) => a.value === (isGoalie ? goalieKind : skaterKind))! }
    // New names are kept apart from the rest of the roster's, and from each other.
    const taken = new Set(team.players.map((player) => player.name))
    const players = team.players.map((player, index) =>
      ticked.includes(index)
        ? {
            ...player,
            name: withNames ? randomName(taken) : player.name,
            attributes: madeAttributes(game, index < goalies, player.attributes, makeFor(index < goalies), levelFor()),
          }
        : player,
    )
    onChange({ ...team, players })
    const who = ticked.length === 1 ? (withNames ? players[ticked[0]].name : team.players[ticked[0]].name) : `${ticked.length} players`
    setNotice(`${who}: new ${withNames ? 'names and ' : ''}attributes${random ? ', at random' : ''}. Undo puts the old ones back.`)
  }

  function releaseTicked() {
    const count = ticked.length
    const problem = props.onRelease(ticked)
    if (!problem) setTicked([])
    setNotice(problem || `Released ${count === 1 ? '1 player' : `${count} players`} to the free agents.`)
  }

  function sign() {
    const agent = props.freeAgents[Math.min(signing, props.freeAgents.length - 1)]
    const problem = props.onSign(Math.min(signing, props.freeAgents.length - 1), ticked.filter((index) => index < goalies))
    if (!problem) setTicked([])
    setNotice(problem || `Signed ${agent.name}.`)
  }
  // League value's order, chosen on a Genesis ROM, is roster order where it is not shown.
  const rosterSort: RosterSort = chosenSort === 'value' && !hasLeagueValue(game) ? 'roster' : chosenSort
  const plainView = rosterSort === 'roster' && nameFilter.trim() === ''

  function moveTicked() {
    const count = ticked.length
    const problem = onMovePlayers(ticked, moveTo)
    if (!problem) setTicked([])
    const destination = otherTeams.find((other) => other.index === moveTo)?.teamName
    setNotice(problem || `Moved ${count === 1 ? '1 player' : `${count} players`} to ${destination}.`)
  }

  function endDrag() {
    setDragged(null)
    setDropOn(null)
  }
  // The dragged row fades; the row it is over shows a line where the player will go.
  function dropClass(index: number): string | undefined {
    if (dragged === null) return undefined
    if (index === dragged) return 'dragged'
    if (index !== dropOn) return undefined
    return index < dragged ? 'drop-above' : 'drop-below'
  }

  // Roster positions shift when players move, so the ticks are cleared.
  function changeRoster(next: Team) {
    setTicked([])
    onChange(next)
  }

  async function copyTicked() {
    await writeClipboard(copyPlayers(team, ticked, photoOf, game))
    setNotice(`Copied ${ticked.length === 1 ? team.players[ticked[0]].name : `${ticked.length} players`}.`)
  }

  async function pasteOverTicked(attributesOnly: boolean) {
    try {
      const text = await readClipboard()
      const pasted = pastePlayers(team, ticked, text, attributesOnly, game)
      // A whole player brings their photo, where the copy holds photos.
      const photos = attributesOnly || !onPasteWithPhotos ? null : copiedPhotos(text, ticked)
      const problems = photos && onPasteWithPhotos ? onPasteWithPhotos(pasted, ticked.map((slot, n) => ({ slot, goalie: slot < goalies, photo: photos[n] }))) : (onChange(pasted), [])
      const count = copiedPlayerCount(text)
      const repeated = ticked.length > count ? ', repeating them to fill the rows' : ''
      const withPhotos = photos?.some((photo) => photo) ? (count === 1 ? ', with their photo' : ', with their photos') : ''
      const left = problems.length > 0 ? ` A photo could not be brought: ${problems[0]}` : ''
      setNotice(`Pasted ${attributesOnly ? 'the attributes of ' : ''}${count === 1 ? '1 player' : `${count} players`}${withPhotos}${repeated}.${left}${pasteConversionNote(text, game)}`)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e))
    }
  }

  const [tickedLines, setTickedLines] = useState<number[]>([])
  const [lineNotice, setLineNotice] = useState('')

  // Each line's rating and the team's overall, as the League page has them.
  const lineup = lineupRatings(team, game, emptySlots)
  const broken = brokenLines(team, emptySlots)
  const [lineOptions, setLineOptions] = useLineOptions()
  // Builds the lines in `which` from the players' ratings.
  const build = (which: number[]) => {
    const built = buildLines(team, game, which, emptySlots, lineOptions)
    if (built.changed.length > 0) onChange({ ...team, lines: built.lines })
    const named = built.changed.map((l) => game.lineLabels[l]).join(', ')
    setLineNotice(built.changed.length > 0 ? `Built from the ratings: ${named}. Undo takes it back.` : 'Already as the builder makes them.')
  }
  const rated = (value: number | null) => (value === null ? '–' : value.toFixed(1))
  const lineSplit = (l: number) => {
    const line = lineup.lines[l]
    return line && `Forwards ${rated(line.forwards)}, defence ${rated(line.defence)}`
  }

  async function copyTickedLines() {
    await writeClipboard(copyLines(team, tickedLines))
    setLineNotice(`Copied ${tickedLines.length === 1 ? '1 line' : `${tickedLines.length} lines`}.`)
  }

  async function pasteOverTickedLines() {
    try {
      onChange(pasteLines(team, tickedLines, await readClipboard()))
      setLineNotice('Pasted.')
    } catch (e) {
      setLineNotice(e instanceof Error ? e.message : String(e))
    }
  }

  // Quick edit keys act on the ticked players unless the user is typing in a field.
  useEffect(() => {
    if (!quickKeys) return
    function onKeyDown(event: KeyboardEvent) {
      const typing = (event.target as HTMLElement).matches('input:not([type=checkbox]), select, textarea')
      if (typing || event.ctrlKey || event.altKey || event.metaKey || ticked.length === 0) return
      const kindsFor = (index: number) =>
        rawAttributes ? null : index < goalies ? game.goalieAttributeKinds : game.playerAttributeKinds
      const next = quickEdit(team, ticked, event.code, event.shiftKey, kindsFor)
      if (!next) return
      event.preventDefault()
      onChange(next)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const fewerSkaters = emptySlots.some((slots) => slots.some(Boolean))
  // Some hacks' attributes have no wording but the values stored.
  const storedOnly = !game.playerAttributeKinds.some(isRating)
  const lineTick = (l: number) => (
    <input
      type="checkbox"
      title="Select for copy and paste"
      aria-label={`Select line ${game.lineLabels[l]}`}
      checked={tickedLines.includes(l)}
      onChange={(e) => setTickedLines(e.target.checked ? [...tickedLines, l].sort((a, b) => a - b) : tickedLines.filter((i) => i !== l))}
    />
  )
  const suitsSlot = (t: Team, slot: number, position: number) => suitsSlotFor(t, slot, position, anyPosition)
  // Each position offers only the players it is for: goalies in goal, defence
  // on defence, forwards up front and as the extra attacker (core/lines.ts). One
  // the ROM already has out of their role is kept, and shown as such.
  const roleWord = { goalie: 'goalie', defence: 'defenceman', forward: 'forward' }
  // On both systems the penalty-kill lines show four rows in the game's Edit
  // Lines; their RW place is hidden, but it is the skater a short-handed team
  // puts on when it pulls its goalie (SetPlList fills G, LD, RD, C, LW, RW,
  // then the extra attacker, who so plays only at full strength; Match Viewer,
  // in play on the SNES and from the Genesis code). Not in a ROM that puts
  // fewer skaters on the ice, which plays only the first line.
  const hiddenRw = (l: number, slot: number) => !fewerSkaters && slot === 5 && PENALTY_KILL_LINES.includes(game.lineLabels[l])
  const lineBox = (l: number, slot: number, line: number[]) => {
    const current = line[slot]
    const valid = current >= 1 && current <= team.players.length
    const repeated = SKATER_LINE_SLOTS.includes(slot) && valid && repeatedLineSlots(line).some((s) => line[s] === current)
    const outOfRole = valid && !suitsSlot(team, slot, current)
    const title = repeated
      ? `${team.players[current - 1].name} is in two positions on this line. The game plays it a skater short: choose someone else for one of them.`
      : outOfRole
        ? `${team.players[current - 1].name} is a ${roleWord[playerRole(team, current)]}, not a ${slotRole(slot) === 'defence' ? 'defenceman' : slotRole(slot)}. The ROM already had them here; the list otherwise offers only ${slotRole(slot) === 'goalie' ? 'goalies' : slotRole(slot) === 'defence' ? 'defencemen' : 'forwards'}.`
        : hiddenRw(l, slot)
          ? "Not shown in the game's Edit Lines, which gives a penalty-kill line four rows: this is the skater who comes on when the team pulls its goalie while short-handed. The extra attacker (EA) comes on only at full strength."
          : undefined
    return (
      <select
        aria-label={`${game.linePositionLabels[slot]} on line ${game.lineLabels[l]}`}
        className={repeated ? 'shared' : hiddenRw(l, slot) ? 'hidden-slot' : undefined}
        title={title}
        value={current}
        onChange={(e) => setLineSlot(l, slot, Number(e.target.value))}
      >
        {emptySlots[l]?.[slot] && <option value={0}>Empty</option>}
        {(current === 0 && !emptySlots[l]?.[slot]) || current > team.players.length ? <option value={current}>Invalid ({hex(current)})</option> : null}
        {team.players.map((player, i) =>
          suitsSlot(team, slot, i + 1) || i + 1 === current ? (
            <option key={i} value={i + 1}>
              {hex(player.jersey)} {player.name}
              {suitsSlot(team, slot, i + 1) ? '' : ` (${roleWord[playerRole(team, i + 1)]})`}
            </option>
          ) : null,
        )}
      </select>
    )
  }

  const reset = (part: TeamPart, what: string) => (
    <ResetButton
      what={what}
      changed={teamPartChanged(team, original, part)}
      onReset={() => (part === 'roster' ? changeRoster : onChange)(resetTeamPart(team, original, part))}
    />
  )

  function setPlayer(index: number, player: Player) {
    onChange({ ...team, players: team.players.map((p, i) => (i === index ? player : p)) })
  }

  // A skater chosen for a position they already hold elsewhere on the line
  // swaps with whoever was here, so that no one is on a line twice. Where
  // this position was empty, a free skater takes their old one instead.
  function setLineSlot(line: number, slot: number, value: number) {
    const old = team.lines[line]
    const other = SKATER_LINE_SLOTS.includes(slot) && value !== 0 ? SKATER_LINE_SLOTS.find((s) => s !== slot && old[s] === value) : undefined
    const next = old.map((v, s) => (s === slot ? value : v))
    if (other !== undefined) {
      const swapped = old[slot] >= 1 && old[slot] <= team.players.length ? old[slot] : freeSkater(team, next, other)
      if (swapped !== undefined) next[other] = swapped
    }
    onChange({ ...team, lines: team.lines.map((l, i) => (i === line ? next : l)) })
  }

  function attributeTitle(name: string, kind: AttributeKind, index: number, label: string, isGoalies: boolean): string {
    const named = attributeNote(kind) ? `${name} (${attributeNote(kind)})` : name
    // What each rating does, as Match Viewer found it in NHL 94: not known for NHL '95.
    const use = game.edition === 95 ? '' : ratingUse(label, isGoalies, game.platform)
    const title = use ? `${named}. In play: ${use}.` : named
    return quickKeys ? `${title} [${QUICK_EDIT_KEY_LABELS[index]}]` : title
  }

  function roster(title: string, isGoalies: boolean, from: number, to: number) {
    const labels = isGoalies ? game.goalieAttributeLabels : game.playerAttributeLabels
    const names = isGoalies ? game.goalieAttributeNames : game.playerAttributeNames
    const kinds = isGoalies ? game.goalieAttributeKinds : game.playerAttributeKinds
    const order = isGoalies ? goalieOrder : skaterOrder
    // The rows to show, as roster positions, after filtering and sorting.
    const wanted = nameFilter.trim().toLowerCase()
    const position = (index: number) => (index < goalies ? 'G' : index - goalies < team.forwards ? 'F' : 'D')
    const sortKey: Record<RosterSort, (index: number) => string | number> = {
      roster: (index) => index,
      name: (index) => team.players[index].name.toLowerCase(),
      // The last word of the name, then the whole name: "Wayne Gretzky" sorts under G.
      lastName: (index) => {
        const name = team.players[index].name.trim().toLowerCase()
        return `${name.slice(name.lastIndexOf(' ') + 1)} ${name}`
      },
      jersey: (index) => team.players[index].jersey,
      overall: (index) => -overallRating(team.players[index].attributes, isGoalies, game),
      value: (index) => -leagueValue(team.players[index].attributes, position(index), game.platform),
    }
    const key = sortKey[rosterSort]
    const shown = Array.from({ length: to - from }, (_, row) => from + row)
      .filter((index) => team.players[index].name.toLowerCase().includes(wanted))
      .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a - b))
    const moveHint = plainView ? '' : ' (show the roster in roster order, unfiltered, to move players)'
    const overall = (index: number) => overallRating(team.players[index].attributes, isGoalies, game)
    const showValue = hasLeagueValue(game)
    const value = (index: number) => leagueValue(team.players[index].attributes, position(index), game.platform)
    const tickBox = (index: number) => (
      <input
        type="checkbox"
        title="Select for copy and paste"
        aria-label={`Select ${team.players[index].name}`}
        checked={ticked.includes(index)}
        onChange={(e) => setTicked(e.target.checked ? [...ticked, index].sort((a, b) => a - b) : ticked.filter((i) => i !== index))}
      />
    )
    const nameBox = (index: number) => {
      const player = team.players[index]
      return (
        <input
          className="name"
          aria-label={`Name of player ${index + 1}`}
          value={player.name}
          onChange={(e) => setPlayer(index, { ...player, name: cleanText(e.target.value) })}
        />
      )
    }
    const numberBox = (index: number) => {
      const player = team.players[index]
      // Others on the team wearing the same number.
      const sharing = team.players.filter((other, i) => i !== index && other.jersey === player.jersey).map((other) => other.name)
      return (
        // The game keeps the number as two decimal digits in a byte ($12 for 12): typed and stepped as the number itself.
        <NumberField
          className={sharing.length > 0 ? 'num shared' : 'num'}
          title={sharing.length > 0 ? `${sharing.join(', ')} ${sharing.length === 1 ? 'wears' : 'wear'} number ${hex(player.jersey)} too.` : undefined}
          aria-label={`Jersey number of ${player.name}`}
          value={Number.parseInt(hex(player.jersey), 10) || 0}
          min={0}
          max={99}
          maxLength={2}
          arrows={false}
          format={(n) => String(n).padStart(2, '0')}
          onValue={(n) => setPlayer(index, { ...player, jersey: parseInt(String(n), 16) })}
        />
      )
    }
    const attributeBox = (index: number, a: number) => {
      const player = team.players[index]
      const value = player.attributes[a]
      const allowed = (v: number) => v >= 0 && v <= 15 && (rawAttributes || attributeText(kinds[a], v, ranges) !== null)
      const set = (next: number) => setPlayer(index, { ...player, attributes: player.attributes.map((v, i) => (i === a ? next : v)) })
      return (
        <select
          className={attributeText(kinds[a], value) === null ? 'attribute invalid' : 'attribute'}
          aria-label={`${names[a]} of ${player.name}`}
          value={value}
          onChange={(e) => set(Number(e.target.value))}
          onKeyDown={(e) => {
            // Plus and minus step to the next value the list offers, and stop at its ends.
            const step = stepKey(e)
            if (step !== 0) {
              e.preventDefault()
              let next = value + step
              while (next >= 0 && next <= 15 && !allowed(next)) next += step
              if (allowed(next)) set(next)
              return
            }
            // Where the stored values are showing (NHL '95's stick handling shows its own, ratings 0-6 theirs), typing one sets it.
            if (!rawAttributes && kinds[a] !== 'value' && kinds[a] !== 'stickHandling95' && (ranges || !isRating(kinds[a]))) return
            const typed = typedValue(e, allowed)
            if (typed === null) return
            e.preventDefault()
            set(typed)
          }}
        >
          {ATTRIBUTE_VALUES.map((v) => {
            const text = attributeText(kinds[a], v, ranges)
            // As text, values the game does not expect are only offered if already in use.
            if (!rawAttributes && text === null && v !== value) return null
            return (
              <option key={v} value={v}>
                {rawAttributes ? v : (text ?? `! ${v}`)}
              </option>
            )
          })}
        </select>
      )
    }
    const actions = (index: number) => (
      <>
        <button title={`Move up${moveHint}`} disabled={!plainView || index === 0} onClick={() => changeRoster(movePlayer(team, index, -1))}>
          ↑
        </button>
        <button
          title={`Move down${moveHint}`}
          disabled={!plainView || index === team.players.length - 1}
          onClick={() => changeRoster(movePlayer(team, index, 1))}
        >
          ↓
        </button>
        {index >= goalies && (
          <button title="Delete player" disabled={!canDeletePlayer(team, index)} onClick={() => changeRoster(deletePlayer(team, index, game))}>
            ✕
          </button>
        )}
      </>
    )

    // On a narrow window each player is a card: a line to read, opened to edit.
    if (shown.length === 0 && wanted !== '') {
      return (
        <section data-tab="Roster">
          <h2>{title}</h2>
          <p className="note">None here with “{nameFilter.trim()}” in their name.</p>
        </section>
      )
    }

    if (narrow) {
      return (
        <section data-tab="Roster">
          <h2>{title}</h2>
          <div className="cards">
            {shown.map((index) => {
              const open = openCards.includes(index)
              return (
                <div key={index} id={`roster-${index}`} className={open ? 'card open' : 'card'}>
                  <div className="card-head">
                    {tickBox(index)}
                    <span className="card-place">
                      {index + 1} {position(index)}
                    </span>
                    {nameBox(index)}
                    <button
                      className="card-toggle"
                      aria-expanded={open}
                      aria-label={`${open ? 'Close' : 'Open'} ${team.players[index].name}, overall ${overall(index)}`}
                      onClick={() => setOpenCards(open ? openCards.filter((i) => i !== index) : [...openCards, index])}
                    >
                      {overall(index)} {open ? '▴' : '▾'}
                    </button>
                  </div>
                  {open && (
                    <div className="card-body">
                      <label>
                        <span>Jersey number</span>
                        {numberBox(index)}
                      </label>
                      {showValue && (
                        <p className="card-value" title={LEAGUE_VALUE_TITLE}>
                          League value {value(index)}
                        </p>
                      )}
                      {order.map((a) => (
                        <label key={a}>
                          <span>{names[a]}</span>
                          {attributeBox(index, a)}
                        </label>
                      ))}
                      <div className="actions">{actions(index)}</div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )
    }

    return (
      <section data-tab="Roster">
        <h2>{title}</h2>
        <div className="scroll">
          <table onKeyDown={gridKeyDown}>
            <thead>
              <tr>
                <th />
                <th>#</th>
                <th>Pos</th>
                <th className="pin">Name</th>
                <th>No.</th>
                <th>Ovr</th>
                {showValue && <th title={LEAGUE_VALUE_TITLE}>LV</th>}
                {order.map((i) => (
                  <th key={i} title={attributeTitle(names[i], kinds[i], i, labels[i], isGoalies)}>
                    {labels[i]}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((index) => (
                <tr
                  key={index}
                  id={`roster-${index}`}
                  className={dropClass(index)}
                  onDragOver={(e) => {
                    if (dragged === null) return
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    if (dropOn !== index) setDropOn(index)
                  }}
                  onDrop={(e) => {
                    if (dragged === null) return
                    e.preventDefault()
                    if (dragged !== index) changeRoster(movePlayerTo(team, dragged, index))
                    endDrag()
                  }}
                >
                  <td>{tickBox(index)}</td>
                  {plainView ? (
                    <td
                      className="grip"
                      draggable
                      title="Drag to move this player up or down"
                      aria-label={`Place ${index + 1}: drag to move ${team.players[index].name}`}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move'
                        // Firefox starts a drag only with some data.
                        e.dataTransfer.setData('text/plain', team.players[index].name)
                        const row = e.currentTarget.closest('tr')
                        if (row) e.dataTransfer.setDragImage(row, 10, 10)
                        setDragged(index)
                      }}
                      onDragEnd={endDrag}
                    >
                      <span aria-hidden="true">⠿</span> {index + 1}
                    </td>
                  ) : (
                    <td>{index + 1}</td>
                  )}
                  <td>{position(index)}</td>
                  <td className="pin">{nameBox(index)}</td>
                  <td>{numberBox(index)}</td>
                  <td>{overall(index)}</td>
                  {showValue && <td title={LEAGUE_VALUE_TITLE}>{value(index)}</td>}
                  {order.map((a) => (
                    <td key={a}>{attributeBox(index, a)}</td>
                  ))}
                  <td className="actions">{actions(index)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )
  }

  return (
    <main className="team">
      {header}
      {game.credit && (
        <p className="notice">
          This ROM is <b>{game.credit.rom}</b>, made by <b>{game.credit.author}</b>. Its home is{' '}
          <a href={game.credit.url} target="_blank" rel="noopener noreferrer">
            {game.credit.author}'s post on the NHL94 forum
          </a>
          , with the latest version and its notes.
        </p>
      )}
      {game.notice && <p className="notice">{game.notice}</p>}
      {fewerSkaters && (
        <p className="notice">
          This ROM is a hack that puts fewer skaters on the ice. Such ROMs are played with line changes off, and are
          known to crash with them on, so only the first line (NLC) is used. The editor knows them less well than
          the original game, so keep a copy of the file you opened.
        </p>
      )}
      <section>
        <h2>Team</h2>
        <PageHelp help={['teams', 'reset']} guides={['first', 'looks']} />
        <p>
          <ResetButton what="whole team" changed={props.changed} onReset={props.onResetAll} /> {reset('names', 'names')}{' '}
          <span className="note">
            Each Reset button puts one thing back to how it is in the ROM you opened and leaves the rest alone.
          </span>
        </p>
        <div className="fields">
          {game.teamNameLabels.map((label, i) => (
            <label key={i}>
              {label}
              <input
                value={team.names[i]}
                onChange={(e) => {
                  const text = cleanText(e.target.value)
                  // The SNES banner name follows the place name while the two are the same.
                  const placeName = i === 0 && team.placeName === team.names[0] ? text : team.placeName
                  onChange({ ...team, names: team.names.map((n, j) => (j === i ? text : n)), placeName })
                }}
              />
            </label>
          ))}
          {team.placeName !== undefined && (
            <label title="The name the game shows on the team's banners and in the playoff bracket. It follows the place name while the two are the same; shorten it here where it is too long for a banner.">
              Banner name
              <input value={team.placeName} onChange={(e) => onChange({ ...team, placeName: cleanText(e.target.value) })} />
            </label>
          )}
          {team.placeName !== undefined && snesBannerNameProblem(team.placeName) && (
            <span className={snesBannerNameProblem(team.placeName)!.level === 'problem' ? 'error' : 'note'}>
              The banner name {snesBannerNameProblem(team.placeName)!.message}
            </span>
          )}
        </div>
        {props.renamed}
        <div className="fields">
          <label title="How many skaters, counted down from the first player after the goalies, are forwards. The rest are defencemen.">
            Forwards
            <NumberField min={0} max={15} value={team.forwards} onValue={(n) => onChange(setForwards(team, n))} />
          </label>
          <label title="One box for each goalie: 1 makes that roster spot a goalie, 0 leaves it out. Fill from the left: 1 1 0 0 is two goalies.">
            Goalies (1 for each)
            <span>
              {team.goalieNibbles.map((value, i) => (
                <NumberField key={i} min={0} max={15} value={value} onValue={(n) => changeRoster(setGoalieNibble(team, i, n))} />
              ))}
            </span>
          </label>
        </div>
        <p className="note">
          {team.players.length} players: {goalies} {goalies === 1 ? 'goalie' : 'goalies'}, {team.forwards}{' '}
          {team.forwards === 1 ? 'forward' : 'forwards'} and {team.defense} defence. The game goes by roster order, not
          by each player's own position: first the goalies (a 1 in each goalie box, from the left), then the forwards,
          then the defence. To change a player's position, move them on the Roster tab.
        </p>
        <div className="fields">
          {(props.teamRatingList ?? TEAM_RATINGS).map((rating, i) => (
            <label key={rating.label} title={`${rating.label}: ${rating.about}.`}>
              {rating.label}
              <select aria-label={`${rating.label} rating`} value={ratings[i]} onChange={(e) => onChange(setTeamRating(team, i, Number(e.target.value)))}>
                {teamRatingChoices(i, ratings[i], props.teamRatingList).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {team.shownOverall !== undefined && (
            <>
              <label title="The team's rating as the game shows it on the matchup screens and the player cards. It is a stored number, so it does not change when the players do.">
                Overall shown
                <NumberField min={0} max={shownRatingMost(game)} value={team.shownOverall} onValue={(n) => onChange({ ...team, shownOverall: n })} />
              </label>
              <button
                title="Sets the overall shown to the average overall rating of everyone on the roster, goalies included."
                disabled={team.shownOverall === rosterAverage(team, game)}
                onClick={() => onChange({ ...team, shownOverall: rosterAverage(team, game) })}
              >
                Use roster average ({rosterAverage(team, game)})
              </button>
            </>
          )}
          {reset('ratings', 'team ratings')}
        </div>
        <p className="note">
          The six team ratings: a high number is good for Offence, Power play and Home, and a <b>low</b> number is
          good for Defence, Penalty kill and Away. Offence and Defence are the team's, not its players' Offensive and
          Defensive Awareness: they only decide the other playoff games the game plays out on its own. Home, Away, Power
          play and Penalty kill nudge a few of each player's ratings in those situations, by less than half a point; see
          Help.
        </p>
      </section>

      {/* The Roster tab: how the tables show, the tables, then what to do with selected players; rarer tools below. */}
      <div data-tab="Roster">
        <PageHelp help={['players', 'ratinguse', 'copy', 'make']} guides={['copy', 'moves', 'rookie']} />
        <p>
          <label>
            Show in order of{' '}
            <select className="wide" value={rosterSort} onChange={(e) => onRosterSortChange(e.target.value as RosterSort)}>
              {ROSTER_SORTS.filter((sort) => sort.value !== 'value' || hasLeagueValue(game)).map((sort) => (
                <option key={sort.value} value={sort.value}>
                  {sort.label}
                </option>
              ))}
            </select>
          </label>{' '}
          <label>
            Find{' '}
            <input placeholder="part of a name" value={nameFilter} onChange={(e) => setNameFilter(e.target.value)} />
          </label>{' '}
          {!storedOnly && (
            <label>
              Show attributes as{' '}
              <select aria-label="Show attributes as" value={attributeView} onChange={(e) => onAttributeViewChange(e.target.value as AttributeView)}>
                {ATTRIBUTE_VIEWS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          )}{' '}
          {!plainView && <span className="note">This changes only what is shown, not the roster.</span>}
        </p>
        {elsewhere.length > 0 && (
          <p>
            On other teams:{' '}
            {elsewhere.slice(0, MOST_ELSEWHERE).map((found) => (
              <Fragment key={`${found.team}-${found.index}`}>
                <button onClick={() => goTo({ page: found.team, find: [`#roster-${found.index}`] })}>
                  {found.name}, {found.teamName}
                </button>{' '}
              </Fragment>
            ))}
            {elsewhere.length > MOST_ELSEWHERE && <span className="note">and {elsewhere.length - MOST_ELSEWHERE} more. Type more of the name.</span>}
          </p>
        )}
        <ColumnOrderButton game={game} />
      </div>
      {roster('Goalies', true, 0, goalies)}
      {roster('Skaters', false, goalies, team.players.length)}
      {/* Here, not in the Skaters section, so that folding a section never hides it. */}
      {ticked.length > 0 && (
          <div className="ticked-tools" data-tab="Roster">
            <p>
              <b>{ticked.length === 1 ? team.players[ticked[0]].name : `${ticked.length} players`} selected.</b>{' '}
              {notice && <span className="note">{notice}</span>}
            </p>
            <p>
              <button onClick={() => void copyTicked()}>Copy selected</button>{' '}
              <button onClick={() => void pasteOverTicked(false)}>Paste over selected</button>{' '}
              <button onClick={() => void pasteOverTicked(true)}>Paste attributes only</button>{' '}
              <button onClick={() => setTicked([])}>Clear selection</button>
            </p>
            <p>
              <button disabled={otherTeams.length === 0} onClick={moveTicked}>
                Move selected to
              </button>{' '}
              <select className="wide" aria-label="Team to move players to" value={moveTo} onChange={(e) => setMoveTo(Number(e.target.value))}>
                {otherTeams.map((other) => (
                  <option key={other.index} value={other.index}>
                    {other.teamName}
                  </option>
                ))}
              </select>{' '}
              <button onClick={releaseTicked}>Release selected</button>
            </p>
            {tickedGoalies > 0 && tickedSkaters > 0 ? (
              <p className="note">To make up attributes, select only goalies or only skaters.</p>
            ) : (
              <>
              <p>
                Make up attributes:{' '}
                {tickedSkaters > 0 && (
                  <select className="wide" aria-label="Kind of skater" value={skaterKind} onChange={(e) => setSkaterKind(e.target.value)}>
                    {SKATER_ARCHETYPES.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                )}{' '}
                {tickedGoalies > 0 && (
                  <select className="wide" aria-label="Kind of goalie" value={goalieKind} onChange={(e) => setGoalieKind(e.target.value)}>
                    {GOALIE_ARCHETYPES.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label} goalie
                      </option>
                    ))}
                  </select>
                )}{' '}
                <select aria-label="Level of player" value={level} onChange={(e) => setLevel(e.target.value)}>
                  {LEVELS.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                  <option value={RANDOM_LEVEL}>Random</option>
                </select>{' '}
                <button onClick={() => makeTicked(false)}>Make</button> <button onClick={() => makeTicked(true)}>Random</button>{' '}
                <label>
                  <input type="checkbox" checked={withNames} onChange={(e) => setWithNames(e.target.checked)} /> with random names
                </label>
              </p>
              <p className="note">
                Make gives that kind of player at that level, a little different each time; Random gives attributes at
                random around the level. The level Random gives each player a level of their own. Undo puts it all back.
              </p>
              </>
            )}
          </div>
      )}
      <div data-tab="Roster">
        <p>
          {(
            [
              ['F', 'Add forward', 'A new forward, after the last forward'],
              ['D', 'Add defenceman', 'A new defenceman, at the end of the roster'],
              ['G', 'Add goalie', 'A new goalie, after the last goalie'],
            ] as const
          ).map(([kind, label, about]) => (
            <span key={kind}>
              <button
                disabled={!canAddPlayer(team, kind)}
                title={`${about}. A team has at most ${MAX_ROSTER} players, ${kind === 'G' ? `${MAX_GOALIES} goalies` : `15 ${kind === 'F' ? 'forwards' : 'defencemen'}`}.`}
                onClick={() => changeRoster(addPlayer(team, kind))}
              >
                {label}
              </button>{' '}
            </span>
          ))}
          <span className="note">
            {ticked.length === 0 &&
              (notice || 'Select players to copy and paste them, move them to another team, release them, or make up new attributes for them.')}
          </span>
        </p>
        {props.freeAgents.length > 0 && (
          <p>
            <button onClick={sign}>Sign</button>{' '}
            <select
              className="wide"
              aria-label="Free agent to sign"
              value={Math.min(signing, props.freeAgents.length - 1)}
              onChange={(e) => setSigning(Number(e.target.value))}
            >
              {props.freeAgents.map((agent, i) => (
                <option key={i} value={i}>
                  {agent.role} {agent.name} ({agent.overall})
                </option>
              ))}
            </select>{' '}
            <span className="note">
              A free agent joins this team. To sign a goalie, select the goalie they replace. Released players wait as
              free agents, off every team and out of the ROM.
            </span>
          </p>
        )}
        <details className="more-tools" open={moreTools} onToggle={(e) => setMoreTools(e.currentTarget.open)}>
          <summary>More roster tools</summary>
          <RosterCardPanel game={game} onMake={props.onRosterCard} />
          <p>
            {reset('roster', 'roster')}{' '}
            <span className="note">The players, their order and attributes, and the counts of forwards and goalies.</span>
          </p>
          <p>
            <label>
              <input type="checkbox" checked={quickKeys} onChange={(e) => onQuickKeysChange(e.target.checked)} /> Quick
              edit keys
            </label>
          </p>
          {quickKeys && (
            <p className="note">
              With players selected, the keys {QUICK_EDIT_KEY_LABELS.slice(0, 13).join(' ')} and Backspace each raise one
              attribute, in the game's order from {game.playerAttributeLabels[0]} to {game.playerAttributeLabels[13]}. Hold Shift
              to lower it. The {QUICK_EDIT_JERSEY_LABEL} keys change the jersey number. Hover a column heading to see its key.
            </p>
          )}
          <p className="note" hidden={narrow}>
            In the tables, the arrow keys and Enter move from box to box, as in a spreadsheet. Hold Alt with the down
            arrow to open a list. In an attribute's list, + and - raise and lower it
            {storedOnly || rawAttributes ? ', and typing a number sets it' : !ranges ? ', and typing a number sets a rating' : ''}.
          </p>
        </details>
      </div>

      <section>
        <h2>Lines</h2>
        <PageHelp help={['lines']} guides={['lines']} />
        {game.lineLabels.includes('Sc1') && (
          <p className="note">
            NLC: the line used with line changes off. Sc1 and Sc2: scoring lines. Chk: checking line. PP: power play.
            PK: penalty kill.
          </p>
        )}
        <p>
          <button title="Every line's skaters picked from the players' ratings, by what the line is for" onClick={() => build(team.lines.map((_, l) => l))}>
            Build all lines
          </button>{' '}
          <button
            title="Build only the lines with a mistake: an empty position, a player past the end of the roster, a goalie out of goal or a skater twice"
            disabled={broken.length === 0}
            onClick={() => build(broken)}
          >
            Fix broken lines{broken.length > 0 ? ` (${broken.length})` : ''}
          </button>{' '}
          {knowsHands(game) && <LineOptionsPicker options={lineOptions} onChange={setLineOptions} />}{' '}
          {reset('lines', 'lines')}
        </p>
        <p>
          Selected lines:{' '}
          <button disabled={tickedLines.length === 0} onClick={() => void copyTickedLines()}>
            Copy selected
          </button>{' '}
          <button disabled={tickedLines.length === 0} onClick={() => void pasteOverTickedLines()}>
            Paste over selected
          </button>{' '}
          <button title="Each selected line's skaters picked from the players' ratings, by what the line is for" disabled={tickedLines.length === 0} onClick={() => build(tickedLines)}>
            Build selected
          </button>{' '}
          <span className="note">
            {lineNotice || 'Lines are copied as roster positions, so they suit a team with the same roster order.'}
          </span>
        </p>
        {!fewerSkaters && game.lineLabels.some((label) => PENALTY_KILL_LINES.includes(label)) && (
          <p className="note">
            On the {PENALTY_KILL_LINES.join(' and ')} lines the game's Edit Lines hides the RW (dashed here). That player comes on
            when a short-handed team pulls its goalie; the extra attacker only comes on at full strength.
          </p>
        )}
        {fewerSkaters && (
          <p className="note">
            This ROM puts fewer skaters on the ice, so some positions are empty on every team. Leave them empty unless
            you know the ROM uses them. Only the NLC line is played.
          </p>
        )}
        <p>
          <strong>Overall {rated(lineup.overall)}</strong>{' '}
          <span className="note">
            Every skater on the {game.lineLabels.filter((label) => ['Sc1', 'Sc2', 'Chk'].includes(label)).join(', ') || game.lineLabels[0]}{' '}
            lines counted once, and the {game.lineLabels[0]} goalie: the team as it plays with line changes. Each line's
            rating is its five skaters; point at one to see its forwards and defence apart.
          </span>
        </p>
        {narrow ? (
          <div className="cards">
            {team.lines.map((line, l) => (
              <div key={l} className="card open">
                <div className="card-head">
                  {lineTick(l)}
                  <strong>{game.lineLabels[l]}</strong>{' '}
                  <span className="note" title={lineSplit(l)}>
                    Rating {rated(lineup.lines[l]?.skaters ?? null)}
                  </span>
                </div>
                <div className="card-body">
                  {game.linePositionLabels.map((label, slot) => (
                    <label key={slot}>
                      <span>{label}</span>
                      {lineBox(l, slot, line)}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="scroll">
            <table onKeyDown={gridKeyDown}>
              <thead>
                <tr>
                  <th />
                  <th>Line</th>
                  {game.linePositionLabels.map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                  <th title="Average overall of the line's skaters">Rating</th>
                </tr>
              </thead>
              <tbody>
                {team.lines.map((line, l) => (
                  <tr key={l}>
                    <td>{lineTick(l)}</td>
                    <td>{game.lineLabels[l]}</td>
                    {game.linePositionLabels.map((_, slot) => (
                      <td key={slot}>{lineBox(l, slot, line)}</td>
                    ))}
                    <td title={lineSplit(l)}>{rated(lineup.lines[l]?.skaters ?? null)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {team.palette.length > 0 && ['Home', 'Away'].map((label, strip) => {
        const colors = team.palette.slice(strip * 16, strip * 16 + 16)
        const other = team.palette.slice((1 - strip) * 16, (1 - strip) * 16 + 16)
        const setColors = (next: number[]) =>
          onChange({ ...team, palette: strip === 0 ? [...next, ...other] : [...other, ...next] })
        const format = colorFormat(game.platform)
        return (
          <section key={label} data-tab="Colours">
            <h2>{label} colours</h2>
            {strip === 0 && <PageHelp help={['colours']} guides={['looks']} />}
            <div className="strip">
              {game.platform === 'snes' ? (
                (props.players ?? []).map((image, i) => <Preview key={i} template={image} palette={colors} scale={3} format={format} seeThrough />)
              ) : game.edition === 95 ? (
                <Preview template="sprites95" palette={colors} scale={2} />
              ) : (
                <>
                  <Preview template="strip" palette={colors} scale={3} />
                  <Preview template="sprites" palette={colors} scale={2} />
                </>
              )}
              <div>
                <PaletteEditor palette={colors} labels={game.stripColorLabels} order={game.stripColorOrder} onChange={setColors} format={format} />
                <button onClick={() => setColors(other)}>Copy from {strip === 0 ? 'away' : 'home'}</button>{' '}
                {reset(strip === 0 ? 'home' : 'away', `${label.toLowerCase()} colours`)}
              </div>
            </div>
          </section>
        )
      })}
      {footer}
    </main>
  )
}
