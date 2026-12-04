import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { findPlayers } from './core/league'
import type { RomProject } from './core/rom'
import { search } from './core/search'
import { teamLabels } from './core/team'
import { GoToPlace, type Place } from './places'
import type { SearchEntry, SearchIndex } from './searchindex'

// The box at the top of the list on the left: finds pages and their sections, hacks, teams, players, and what Help, the
// walkthroughs and the FAQ say, and goes there.

interface Result {
  title: string
  where: string
  snippet?: string
  place: Place
}

const MOST = { Pages: 6, Hacks: 8, Teams: 4, Players: 8, Help: 8 }
// So that a long paragraph shows the part with what was typed.
const SNIPPET = 150

function snippetOf(text: string, typed: string): string {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  const lower = text.toLowerCase()
  const at = Math.max(0, Math.min(...words.map((word) => lower.indexOf(word.slice(0, 4))).filter((i) => i >= 0), text.length))
  if (text.length <= SNIPPET) return text
  if (at >= text.length || at < SNIPPET * 0.7) return `${text.slice(0, SNIPPET).replace(/\s+\S*$/, '')}…`
  const from = text.indexOf(' ', at - 50) + 1
  return `…${text.slice(from, from + SNIPPET).replace(/\s+\S*$/, '')}…`
}

interface Props {
  project: RomProject
  // The names of the pages this ROM has.
  pages: string[]
}

export function SearchBox({ project, pages }: Props) {
  const goTo = useContext(GoToPlace)
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // Loaded as the box is first used: it holds the whole of Help.
  const [tool, setTool] = useState<typeof import('./searchindex') | null>(null)
  const load = () => {
    if (tool) return
    void import('./searchindex')
      .then((loaded) => {
        loaded.readHelp()
        setTool(() => loaded)
      })
      .catch(() => {})
  }
  const pageList = pages.join('\n')
  const wanted = typed.trim()
  // Read again as the ROM changes, but only while the box is in use.
  const using = open && wanted !== ''
  const index = useMemo<SearchIndex | null>(() => (tool && using ? tool.searchIndex(project, pageList.split('\n')) : null), [tool, using, project, pageList])

  const groups = useMemo(() => {
    if (!using) return []
    const fromEntry = (entry: SearchEntry): Result => ({ title: entry.title, where: entry.where, snippet: entry.snippet, place: entry.place })
    const labels = teamLabels(project.teams, project.game)
    const teams = search(
      labels.map((title, team) => ({ item: { title, team }, title: title.toLowerCase().split(/\s+/), words: project.teams[team].names[1].toLowerCase().split(/\s+/), text: [] })),
      wanted,
      MOST.Teams,
    ).map(({ title, team }): Result => ({ title, where: 'Team', place: { page: team } }))
    const players = findPlayers(project, wanted)
      .slice(0, MOST.Players)
      .map((p): Result => ({ title: p.player.name, where: `${labels[p.team]}, ${p.role}, overall ${p.overall}`, place: { page: p.team, find: [`#roster-${p.index}`] } }))
    // One answer from each heading of Help, the one that fits best.
    const seen = new Set<string>()
    const help = (index ? search(index.help, wanted, 60) : [])
      .filter((entry) => !seen.has(`${entry.where} ${entry.title}`) && seen.add(`${entry.where} ${entry.title}`))
      .slice(0, MOST.Help)
    return [
      { name: 'Pages', results: index ? search(index.pages, wanted, MOST.Pages).map(fromEntry) : [] },
      { name: 'Hacks', results: index ? search(index.hacks, wanted, MOST.Hacks).map(fromEntry) : [] },
      { name: 'Teams', results: teams },
      { name: 'Players', results: players },
      { name: 'Help', results: help.map(fromEntry) },
    ].filter((group) => group.results.length > 0)
  }, [using, wanted, project, index])

  useEffect(() => {
    if (!open) return
    const away = (event: Event) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
    }
  }, [open])

  const choose = (place: Place) => {
    setTyped('')
    setOpen(false)
    goTo(place)
  }

  // The results are placed by the window, as the list on the left scrolls in a box of its own.
  const [top, setTop] = useState(0)
  const show = () => {
    load()
    setTop((input.current?.getBoundingClientRect().bottom ?? 0) + 4)
    setOpen(true)
  }

  // The up and down arrows go through the results, and Enter takes the first from the box.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      setOpen(false)
      input.current?.focus()
      return
    }
    const buttons = [...(box.current?.querySelectorAll<HTMLButtonElement>('.search-results button') ?? [])]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Enter' && at < 0) {
      event.preventDefault()
      buttons[0]?.click()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = at + (event.key === 'ArrowDown' ? 1 : -1)
      if (next < 0) input.current?.focus()
      else buttons[Math.min(next, buttons.length - 1)]?.focus()
    }
  }

  return (
    <div className="search" ref={box} onKeyDown={onKeyDown}>
      <input
        ref={input}
        type="search"
        aria-label="Search pages, hacks, players and help"
        placeholder="Search"
        title="Pages, hacks, teams, players and help"
        value={typed}
        onFocus={show}
        onChange={(e) => {
          setTyped(e.target.value)
          show()
        }}
      />
      {using && (
        <div className="search-results" style={{ top, maxHeight: `calc(100vh - ${top + 12}px)` }} role="region" aria-label="Search results">
          {groups.map((group) => (
            <div key={group.name}>
              <div className="group">{group.name}</div>
              {group.results.map((result, i) => (
                <button key={i} onClick={() => choose(result.place)}>
                  <b>{result.title}</b> <span className="note">{result.where}</span>
                  {result.snippet && <span className="note snippet">{snippetOf(result.snippet, wanted)}</span>}
                </button>
              ))}
            </div>
          ))}
          {!index && <p className="note">Loading…</p>}
          {index && groups.length === 0 && <p className="note">Nothing found for “{wanted}”. Try fewer words, or another word for it.</p>}
        </div>
      )}
    </div>
  )
}
