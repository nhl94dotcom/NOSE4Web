import { useEffect, useMemo, useState } from 'react'
import { applyBulk, BULK_ACTIONS, BULK_GROUPS, previewBulk } from './core/bulk'
import { isRating, isWeight } from './core/attributes'
import type { RomProject } from './core/rom'
import { rosterAverage } from './core/shownrating'
import { genericPhotoChanges, photosSupported, withGenericPhotos } from './core/photos'
import { goalieCount, teamLabels } from './core/team'
import { HomeAway, LineBuilder } from './EveryTeamSections'
import { MoveTeamsSection } from './MoveTeamsSection'
import { PageHelp } from './PageHelp'
import { NumberField } from './NumberField'
import { BULK_START, bulkSetup, people, type BulkForm, type BulkKept } from './pagedrafts'
import { useAttributeOrder } from './useColumnOrder'

const PREVIEW_LIMIT = 300

interface Props {
  project: RomProject
  onChange: (project: RomProject) => void
  // The form as it was left, kept while other pages show (pagedrafts.ts).
  kept: BulkKept | null
  onKeep: (kept: BulkKept) => void
}

export function BulkPage({ project, onChange, kept, onKeep }: Props) {
  const [form, setForm] = useState<BulkForm>(kept?.form ?? BULK_START)
  const [touched, setTouched] = useState(kept?.touched ?? false)
  const [notice, setNotice] = useState('')
  const edit = (part: Partial<BulkForm>) => {
    setForm({ ...form, ...part })
    setTouched(true)
    setNotice('')
  }
  const { group, team, atLeast, atMost } = form

  // Listed in the order the tables show the columns in.
  const order = useAttributeOrder(project.game, group === 'goalies' ? 'goalies' : 'skaters')
  const { picked, attributes, chosen, values, ownBase, usable, steps, bases, change } = bulkSetup(project, form, order)
  useEffect(() => onKeep({ form, touched }), [form, touched, onKeep])
  // Nobody until an attribute is chosen: the page must not open ready to change everyone.
  const effects = picked ? previewBulk(project, change) : []
  const names = teamLabels(project.teams, project.game)
  const text = (value: number) => values.find((v) => v.value === value)?.text ?? String(value)

  // Each team's overall shown, set to its roster's average.
  const shownTeams = project.teams.flatMap((t, i) => (t.shownOverall === undefined ? [] : [i]))
  const shownChanges = shownTeams.flatMap((t) => {
    const to = rosterAverage(project.teams[t], project.game)
    return to === project.teams[t].shownOverall ? [] : [{ t, to }]
  })
  const labels = teamLabels(project.teams, project.game)
  function applyAverages() {
    const to = new Map(shownChanges.map(({ t, to }) => [t, to]))
    onChange({ ...project, teams: project.teams.map((team, t) => (to.has(t) ? { ...team, shownOverall: to.get(t) } : team)) })
  }

  return (
    <main className="team help">
      <h2>Bulk changes</h2>
      <PageHelp help={['bulk']} guides={['lines', 'size']} />
      <p className="note">
        Changes many players, or every team, at once. One Undo takes a change back.
      </p>
      <section data-tab="Attributes">
      <h2>One attribute for many players</h2>
      <p className="note">
        Choose who and what. The list then shows exactly who would change, and nothing happens until you press Apply.
        Values stop at the ends of the attribute's range.
      </p>
      <div className="fields">
        <label>
          Who
          <select aria-label="Players to change" value={group} onChange={(e) => edit({ group: e.target.value as BulkForm['group'] })}>
            {BULK_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          On
          <select className="wide" aria-label="Teams to change" value={team ?? ''} onChange={(e) => edit({ team: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Every team</option>
            {names.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Attribute
          <select className="wide" aria-label="Attribute to change" value={picked ? chosen.index : -1} onChange={(e) => edit({ attribute: Number(e.target.value) })}>
            {!picked && <option value={-1}>Choose an attribute…</option>}
            {attributes.map((a) => (
              <option key={a.index} value={a.index}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {picked && (<>
      <div className="fields">
        <label>
          Change
          <select
            className="wide"
            aria-label="Kind of change"
            value={usable}
            onChange={(e) => edit({ action: e.target.value as BulkForm['action'], amount: 1 })}
          >
            {BULK_ACTIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
            {isWeight(chosen.kind) && <option value="fromBase">Convert from another era's weights</option>}
          </select>
        </label>
        <label>
          {usable === 'fromBase' ? 'Set for a base weight of' : steps ? 'Steps' : 'Value'}
          {usable === 'fromBase' ? (
            <select aria-label="Base weight the players were set for" value={change.amount} onChange={(e) => edit({ amount: Number(e.target.value) })}>
              {bases.map((base) => (
                <option key={base} value={base}>
                  {base}
                </option>
              ))}
            </select>
          ) : steps ? (
            <NumberField min={1} max={15} value={change.amount} onValue={(amount) => edit({ amount })} />
          ) : (
            <select aria-label="Value to use" value={change.amount} onChange={(e) => edit({ amount: Number(e.target.value) })}>
              {values.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.text}
                </option>
              ))}
            </select>
          )}
        </label>
        <label>
          Only overall at least
          <input className="num" inputMode="numeric" placeholder="any" value={atLeast} onChange={(e) => edit({ atLeast: e.target.value })} />
        </label>
        <label>
          and at most
          <input className="num" inputMode="numeric" placeholder="any" value={atMost} onChange={(e) => edit({ atMost: e.target.value })} />
        </label>
      </div>
      <p className="note">
        {usable === 'fromBase'
          ? `For players whose weights were set in a ROM with another base weight, such as a team brought in by spreadsheet. This ROM's weights start at ${ownBase} pounds. Each player is moved to the weight here nearest the pounds they had, which can be up to 4 pounds out.`
          : isRating(chosen.kind)
          ? 'A rating has seven steps, shown as the range the game displays for each. One step is one of those.'
          : chosen.kind === 'stickHandling95'
            ? "NHL '95 keeps stick handling in sixteen steps, 0 to 15 (in brackets), which play groups into the seven of the other ratings. One step is one of the sixteen."
          : chosen.kind === 'value'
            ? 'This ROM uses all sixteen values, 0 to 15. One step is one value.'
            : 'Weight goes in steps of 8 pounds.'}
      </p>
      <p>
        <button
          disabled={effects.length === 0}
          onClick={() => {
            onChange(applyBulk(project, change))
            setTouched(false)
            setNotice(`Changed ${people(effects.length)}. Undo puts them back.`)
          }}
        >
          Apply to {people(effects.length)}
        </button>{' '}
        <span className="note">{notice}</span>
      </p>
      {effects.length === 0 ? (
        <p>Nobody would change.</p>
      ) : (
        <table className="left">
          <thead>
            <tr>
              <th>Player</th>
              <th>Team</th>
              <th>Pos</th>
              <th>{chosen.name}</th>
              <th>Overall</th>
            </tr>
          </thead>
          <tbody>
            {effects.slice(0, PREVIEW_LIMIT).map((effect) => (
              <tr key={`${effect.team}-${effect.index}`}>
                <td>{effect.name}</td>
                <td>{names[effect.team]}</td>
                <td>{effect.role}</td>
                <td>
                  {text(effect.from)} to {text(effect.to)}
                </td>
                <td>
                  {effect.overallFrom === effect.overallTo ? effect.overallTo : `${effect.overallFrom} to ${effect.overallTo}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {effects.length > PREVIEW_LIMIT && (
        <p className="note">
          The first {PREVIEW_LIMIT} are shown; all {effects.length} would change.
        </p>
      )}
      </>)}
      </section>
      {shownTeams.length > 0 && (
        <section>
          <h2>Overall shown</h2>
          <p className="note">
            The team rating the game shows on the matchup screens and the player cards is a stored number, so it does
            not change when rosters do. This sets every team's to the average overall rating of everyone on its roster,
            goalies included.
          </p>
          <p>
            <button disabled={shownChanges.length === 0} onClick={applyAverages}>
              Use each team's roster average
            </button>{' '}
            <span className="note">
              {shownChanges.length === 0
                ? 'Every team already shows its roster average.'
                : `${shownChanges.length === 1 ? '1 team changes' : `${shownChanges.length} teams change`}: ${shownChanges.map(({ t, to }) => `${labels[t]} ${project.teams[t].shownOverall} to ${to}`).join(', ')}.`}
            </span>
          </p>
        </section>
      )}
      {photosSupported(project) && <GenericPhotos project={project} names={labels} onChange={onChange} />}
      <HomeAway project={project} names={labels} onChange={onChange} />
      <LineBuilder project={project} names={labels} onChange={onChange} />
      {project.game.edition !== 95 && <MoveTeamsSection project={project} onChange={onChange} />}
    </main>
  )
}

// NHL 94 on the Genesis: the generic picture for every featured player on the teams ticked (core/photos.ts).
function GenericPhotos({ project, names, onChange }: { project: RomProject; names: string[]; onChange: (project: RomProject) => void }) {
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const [notice, setNotice] = useState('')
  const owned = useMemo(() => names.map((_, team) => genericPhotoChanges(project, team, goalieCount(project.teams[team]))), [project, names])
  const own = (team: number) => owned[team]
  const teams = [...ticked].sort((a, b) => a - b)
  const changing = teams.reduce((sum, team) => sum + own(team), 0)
  const tick = (team: number, on: boolean) => {
    const next = new Set(ticked)
    if (on) next.add(team)
    else next.delete(team)
    setTicked(next)
    setNotice('')
  }
  function apply() {
    try {
      const { project: changed, changed: count } = withGenericPhotos(project, teams.map((team) => ({ team, goalies: goalieCount(project.teams[team]) })))
      onChange(changed)
      setNotice(`${count === 1 ? '1 photo' : `${count} photos`} changed to the generic picture. Undo puts them back.`)
    } catch (e) {
      setNotice(`Nothing was changed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return (
    <section>
      <h2>Generic player pictures</h2>
      <p className="note">
        Gives every featured player on the teams you tick the generic goalie or skater picture, as everyone else on
        the team already has. Each team keeps its cards on the team setup screen, with the generic picture. Their
        own photos are no longer used; Undo brings them back.
      </p>
      <p>
        <button onClick={() => (setTicked(new Set(names.map((_, i) => i))), setNotice(''))}>Tick every team</button>{' '}
        <button onClick={() => (setTicked(new Set()), setNotice(''))}>Untick all</button>
      </p>
      <div className="fields">
        {names.map((name, team) => (
          <label key={team}>
            <input type="checkbox" checked={ticked.has(team)} onChange={(e) => tick(team, e.target.checked)} /> {name}
            {own(team) === 0 ? ' (generic already)' : ''}
          </label>
        ))}
      </div>
      <p>
        <button disabled={changing === 0} onClick={apply}>
          Use the generic picture for {changing === 1 ? '1 photo' : `${changing} photos`}
        </button>{' '}
        <span className="note">{notice}</span>
      </p>
    </section>
  )
}
