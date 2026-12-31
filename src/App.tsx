import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { BulkPage } from './BulkPage'
import { ChangesPage } from './ChangesPage'
import { NewSeasonPage } from './NewSeasonPage'
import { CheckPage } from './CheckPage'
import { ComparePage } from './ComparePage'
import { CsvPanel } from './CsvPanel'
import type { AttributeView } from './core/attributes'
import { checkProject } from './core/check'
import { expandTeamSpace, nextExpansion } from './core/expand'
import { isGenesis94, SUPPORTED_GAMES } from './core/games'
import { playoffsRound2Offered } from './core/menuteams'
import { findPlayers } from './core/league'
import { emptyLineSlots } from './core/lines'
import { overallRating } from './core/rating'
import { cannotSave } from './core/movedcode'
import { resetTeam, teamChanged } from './core/reset'
import { buildPatch, buildRom, openRom, type RomProject } from './core/rom'
import { withTeamOrder } from './core/teamorder'
import { forwardsNowDefence, transferPlayers } from './core/roster'
import { snesPreviewSprites } from './core/snes'
import { hasSettings } from './core/settings'
import { teamRatingsFor } from './core/teamratings'
import { hasPpPkFix } from './core/ppfix'
import { changeCount, changesSince } from './core/season'
import { FREE_AGENTS, trade } from './core/trade'
import { rosterCardPng } from './rosterCard'
import { teamDisplayName, teamLabels, teamSpace, type Team } from './core/team'
import { cleanFileName, download } from './download'
import { GraphicsEditor } from './GraphicsEditor'
import { PhotosEditor } from './PhotosEditor'
import { GenesisScoreLogoEditor } from './GenesisScoreLogoEditor'
import { SnesPhotosEditor } from './SnesPhotosEditor'
import { AddScoreLogos, SnesScoreLogoEditor } from './SnesScoreLogoEditor'
import { snesScoreLogosSupported } from './core/snesscorelogos'
import { snesPhotosSupported } from './core/snesphotos'
import { snesPictureKinds } from './core/snespictureset'
import { playerPhoto, playerPhotosSupported, withPlayerPhotos } from './core/playerphotos'
import { anyPhotos } from './core/photoset'
import { photosSupported } from './core/photos'
import { hacksSupported, withHacksOf } from './core/hacks'
import { nhl95HacksSupported, nhl95WithHacksOf } from './core/nhl95hacks'
import { anyPosition } from './core/anyposition'
import { ImportTeamPage } from './ImportTeamPage'
import { LeaguePage } from './LeaguePage'
import { PicturesPage } from './PicturesPage'
import { ProjectPage } from './ProjectPage'
import { useProjectHistory } from './history'
import { RinkEditor } from './RinkEditor'
import { clearSession, loadSession, saveSession, type Session } from './session'
import { PageErrorBoundary } from './PageErrorBoundary'
import { PregameSongsSection } from './PregameSongsSection'
import { GoalSoundsSection } from './GoalSoundsSection'
import { SettingsEditor } from './SettingsEditor'
import { SnesBannerColoursEditor } from './SnesBannerColoursEditor'
import { SnesCopyTeamSection } from './SnesCopyTeamSection'
import { CupScreenSection } from './CupScreenSection'
import { MenuPictureSection } from './MenuPictureSection'
import { TitlePictureSection } from './TitlePictureSection'
import { SnesSetupPictureSection } from './SnesSetupPictureSection'
import { AnnouncerSection } from './AnnouncerSection'
import { ScoutingSection } from './ScoutingSection'
import { GameMusicSection, OrganSongsSection, SnesGameMusicSection, SnesOrganSongsSection, type HeldMusic } from './OrganSongsSection'
import { SplashScreenSection } from './SplashScreenSection'
import { SnesTeamSongsSection, TeamSongsSection } from './TeamSongsSection'
import { SnesPicturesEditor } from './SnesPicturesEditor'
import { SnesRinkEditor } from './SnesRinkEditor'
import { TeamEditor, type RosterSort } from './TeamEditor'
import { TradePage } from './TradePage'
import { applyHackDraft, changesText, draftLeft, itOrThem, type HackDraft } from './hackdraft'
import { NO_PAGE_WORK, workLeft, type BulkKept, type ImportKept, type PageWork, type SeasonKept, type TradeKept } from './pagedrafts'
import { PageHelp } from './PageHelp'
import { PendingNotice } from './PendingChanges'
import './App.css'
import { GoToPlace, showOnPage, type Place } from './places'
import { RenamedNote } from './RenamedNote'
import { SearchBox } from './SearchBox'
import { useCollapsibleSections } from './useCollapsibleSections'
import { useSectionTabs } from './useSectionTabs'

// The biggest pages, which most visits never open, load when first opened, so the editor starts sooner.
const HelpPage = lazy(() => import('./HelpPage').then((m) => ({ default: m.HelpPage })))
const RealSeasonPage = lazy(() => import('./RealSeasonPage').then((m) => ({ default: m.RealSeasonPage })))
const FeaturesPage = lazy(() => import('./FeaturesPage').then((m) => ({ default: m.FeaturesPage })))
const GuidesPage = lazy(() => import('./GuidesPage').then((m) => ({ default: m.GuidesPage })))
const FaqPage = lazy(() => import('./FaqPage').then((m) => ({ default: m.FaqPage })))
const BoxScorePage = lazy(() => import('./BoxScorePage').then((m) => ({ default: m.BoxScorePage })))
const HacksPage = lazy(() => import('./HacksPage').then((m) => ({ default: m.HacksPage })))
const SnesHacksPage = lazy(() => import('./SnesHacksPage').then((m) => ({ default: m.SnesHacksPage })))
const Nhl95HacksPage = lazy(() => import('./Nhl95HacksPage').then((m) => ({ default: m.Nhl95HacksPage })))
const loading = (
  <main className="team">
    <p className="note">Loading…</p>
  </main>
)

// Sidebar entries that are not teams.
const RINK = -1
const SETTINGS = -2
const CSV = -3
const HELP = -4
const CHECK = -5
const COMPARE = -6
const LEAGUE = -7
const BULK = -8
const IMPORT_TEAM = -9
const PICTURES = -10
const TRADE = -11
const PROJECT = -12
const CHANGES = -13
const HACKS = -14
const NEW_SEASON = -15
const FEATURES = -16
const REAL_SEASON = -17
const GUIDES = -18
const FAQ = -19
const MUSIC = -20
const BOX_SCORES = -21
// The pages that keep work not done yet (pagedrafts.ts).
const WORK_PAGES = { bulk: BULK, trade: TRADE, importTeam: IMPORT_TEAM }

// The teams in the list, in the groups of a ROM with several leagues (name null where it has none).
function teamGroups(count: number, starts: Map<number, string>): { name: string | null; teams: number[] }[] {
  const groups: { name: string | null; teams: number[] }[] = []
  for (let i = 0; i < count; i++) {
    if (i === 0 || starts.has(i)) groups.push({ name: starts.get(i) ?? null, teams: [] })
    groups[groups.length - 1].teams.push(i)
  }
  return groups
}

// How long after the last edit the work in progress is stored.
const SESSION_SAVE_DELAY_MS = 800

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input:not([type=checkbox]):not([type=range]), textarea')

// The ROM as opened brought to the hacks the work has, for NHL 94 or NHL '95.
const withAnyHacksOf = (opened: RomProject, project: RomProject) => (nhl95HacksSupported(project.game) ? nhl95WithHacksOf(opened, project) : withHacksOf(opened, project))

export default function App() {
  const { project, change, reset, undo, redo, newStep, canUndo, canRedo } = useProjectHistory()
  // The project as it was when opened or last downloaded. Every edit makes a
  // new project object, so a different object means there is unsaved work.
  const [saved, setSaved] = useState<RomProject | null>(null)
  const unsaved = project !== saved
  // Choices on the Hacks page not applied yet, kept while other pages show (PendingChanges.tsx).
  const [hackDraft, setHackDraft] = useState<HackDraft | null>(null)
  // Only while they still change something on the ROM as it is now (Undo, or another page, may have done them).
  const liveDraft = useMemo(() => (project && hackDraft && draftLeft(project, hackDraft) ? hackDraft : null), [project, hackDraft])
  // A MIDI file read on the Music page and not put in yet, kept the same way.
  const [heldMusic, setHeldMusic] = useState<HeldMusic | null>(null)
  // Work set up on Bulk changes, Trade and Import a team, kept the same way (pagedrafts.ts).
  const [pageWork, setPageWork] = useState<PageWork>(NO_PAGE_WORK)
  // What is chosen on Real NHL season, kept while other pages show (its Help and walkthrough, say). Nothing to remind of.
  const [seasonKept, setSeasonKept] = useState<SeasonKept | null>(null)
  const keepBulk = useCallback((bulk: BulkKept) => setPageWork((work) => ({ ...work, bulk })), [])
  const keepTrade = useCallback((trade: TradeKept) => setPageWork((work) => ({ ...work, trade })), [])
  const keepImport = useCallback((importTeam: ImportKept | null) => setPageWork((work) => ({ ...work, importTeam })), [])
  const leftOnPages = useMemo(() => (project ? workLeft(project, pageWork) : []), [project, pageWork])
  const pageWorkText = leftOnPages.map((left) => `- ${left.text}`).join('\n')
  // Names the downloaded ROM and starts the name of every spreadsheet file.
  const [name, setName] = useState('')
  // The name of the file opened, until another is typed or given by a download: a ROM is not saved under it, which would
  // be easy to mix up with the original.
  const [openedName, setOpenedName] = useState<string | null>(null)
  // The file last downloaded, for the note on what to do with it.
  const [downloaded, setDownloaded] = useState<{ file: string; patch: boolean; renamed: boolean } | null>(null)
  const [selected, setSelected] = useState(0)
  // On a narrow window the list of teams and pages slides in over the page,
  // and the less used buttons at the top are folded away.
  const [navOpen, setNavOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  // The team last looked at, which pages about teams start from.
  const [lastTeam, setLastTeam] = useState(0)
  if (selected >= 0 && selected !== lastTeam) setLastTeam(selected)
  const [error, setError] = useState('')
  const [attributeView, setAttributeView] = useState<AttributeView>('ratings')
  const [quickKeys, setQuickKeys] = useState(false)
  const [rosterSort, setRosterSort] = useState<RosterSort>('roster')
  useCollapsibleSections()
  // The teams' pages share their tab; each other page has its own.
  useSectionTabs(selected >= 0 ? 'team' : String(selected))
  // Whether the help is showing before any ROM has been opened.
  const [welcomeHelp, setWelcomeHelp] = useState<'help' | 'features' | 'guides' | 'faq' | 'boxScores' | null>(null)
  // Work stored by an earlier visit, offered on the welcome screen.
  const [earlier, setEarlier] = useState<Session | null>(null)
  // How many ROMs have been opened: a page that could not be shown starts afresh with another ROM.
  const [opens, setOpens] = useState(0)

  useEffect(() => {
    void loadSession().then(setEarlier)
  }, [])

  // Stores the work in progress shortly after each change.
  useEffect(() => {
    if (!project) return
    const timer = setTimeout(() => void saveSession({ name, openedName, project, unsaved, savedAt: Date.now() }), SESSION_SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [project, name, openedName, unsaved])

  // Browsers show their own wording for this; the page can only ask for the warning.
  useEffect(() => {
    if (!unsaved && !liveDraft && !heldMusic && leftOnPages.length === 0) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved, liveDraft, heldMusic, leftOnPages.length])

  // Ctrl+Z and Ctrl+Y, except in a text box, where they undo typing as usual.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isTextField(event.target)) return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      event.preventDefault()
      if (key === 'y' || event.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Edits made in quick succession undo as one, which suits typing and
  // dragging. What a button does is always a step of its own.
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element) || !event.target.closest('button')) return
      newStep()
      setTimeout(newStep)
    }
    window.addEventListener('click', onClick, true)
    return () => window.removeEventListener('click', onClick, true)
  })

  const findings = useMemo(() => (project ? checkProject(project) : []), [project])
  // Why the ROM opened cannot be saved (movedcode.ts), or null.
  const notSaved = useMemo(() => (project ? cannotSave(project.source, project.game) : null), [project])
  // The ROM as it was opened, which the Reset buttons go back to. Where the
  // game has been hacked since, it is given the same hacks, so that players
  // are compared and reset on the scales the work now uses.
  const source = project?.source
  const [hackedBytes, hackedGame] = [project?.bytes, project?.game]
  // It keeps the very bytes the work was opened from, which is how the two are known for one ROM.
  const asOpened = useMemo(() => (source ? { ...openRom(source), source } : null), [source])
  // The SNES game's own players, drawn in a team's colours on its page.
  const ppPkFixed = useMemo(() => (hackedGame && hackedBytes ? hasPpPkFix({ game: hackedGame, bytes: hackedBytes }) : false), [hackedGame, hackedBytes])
  const snesPlayers = useMemo(() => (hackedGame?.platform === 'snes' && hackedBytes ? snesPreviewSprites(hackedBytes) : []), [hackedGame, hackedBytes])
  // Whether any skater may play any position: read from the hacks once for these bytes, not at every render.
  const anyAnywhere = useMemo(() => (hackedGame && hackedBytes ? anyPosition({ game: hackedGame, bytes: hackedBytes }) : false), [hackedGame, hackedBytes])
  const original = useMemo(
    () => (asOpened && hackedBytes && hackedGame ? withAnyHacksOf(asOpened, { ...asOpened, bytes: hackedBytes, game: hackedGame }) : null),
    [asOpened, hackedBytes, hackedGame],
  )

  // The same with its teams moved as the work's have been, so that each team
  // is compared with and reset to itself (see teamorder.ts). The move is made
  // once for each order, and the hacks put on it as they are on `original`.
  const teamOrder = project?.teamOrder
  const orderedOpened = useMemo(() => {
    if (!asOpened || !teamOrder) return asOpened
    try {
      return withTeamOrder(asOpened, teamOrder)
    } catch {
      return null
    }
  }, [asOpened, teamOrder])
  const inOrder = useMemo(() => {
    if (!orderedOpened || orderedOpened === asOpened || !hackedBytes || !hackedGame) return original
    return withAnyHacksOf(orderedOpened, { ...orderedOpened, bytes: hackedBytes, game: hackedGame })
  }, [orderedOpened, asOpened, original, hackedBytes, hackedGame])
  // The team page shown, and the last team, follow their team when teams are
  // moved, or a move is undone or done again.
  const [shownOrder, setShownOrder] = useState({ source, teamOrder })
  if (shownOrder.source !== source || shownOrder.teamOrder !== teamOrder) {
    setShownOrder({ source, teamOrder })
    const count = project?.teams.length ?? 0
    if (shownOrder.source === source && count > 0) {
      const identity = Array.from({ length: count }, (_, n) => n)
      const [was, now] = [shownOrder.teamOrder ?? identity, teamOrder ?? identity]
      const follow = (team: number) => (team >= 0 && team < count && was.length === count ? now.indexOf(was[team]) : team)
      if (selected >= 0) setSelected(follow(selected))
      setLastTeam(follow(lastTeam))
    }
  }

  function start(opened: RomProject, workName: string, hasUnsavedWork: boolean, fileName: string | null) {
    setOpens((n) => n + 1)
    reset(opened)
    setHackDraft(null)
    setHeldMusic(null)
    setPageWork(NO_PAGE_WORK)
    setSeasonKept(null)
    setSaved(hasUnsavedWork ? null : opened)
    setName(workName)
    setOpenedName(fileName)
    setDownloaded(null)
    setSelected(0)
    setError('')
  }

  async function handleFile(file: File | undefined) {
    if (!file) return
    if (unsaved && !window.confirm('You have changes that have not been downloaded. Open another ROM and lose them?')) return
    if (!unsaved && liveDraft && !window.confirm(`The Hacks page has ${changesText(liveDraft.count)} not applied yet. Open another ROM and lose ${itOrThem(liveDraft.count)}?`)) return
    if (!unsaved && !liveDraft && heldMusic && !window.confirm(`The music "${heldMusic.title}" is loaded on the Music page but not put in yet. Open another ROM and lose it?`)) return
    if (!unsaved && !liveDraft && !heldMusic && leftOnPages.length > 0 && !window.confirm(`Some work is set up but not done:\n${pageWorkText}\n\nOpen another ROM and lose it?`)) return
    try {
      const fileName = file.name.replace(/\.(bin|smd|md|gen|smc|sfc)$/i, '')
      start(openRom(new Uint8Array(await file.arrayBuffer())), fileName, false, fileName)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  function updateTeam(index: number, team: Team) {
    change((p) => ({ ...p, teams: p.teams.map((t, i) => (i === index ? team : t)) }))
  }

  // Asks first where a forward would have to play defence, the team having all the forwards it can.
  function defenceAgreed(before: RomProject, after: RomProject): boolean {
    const warning = forwardsNowDefence(before, after, teamLabels(before.teams, before.game), true)
    return warning === '' || window.confirm(`${warning}\n\nGo on?`)
  }

  // Returns a message if the move cannot be made.
  function movePlayers(from: number, indexes: number[], to: number): string {
    if (!project) return ''
    try {
      const next = { ...project, teams: transferPlayers(project.teams, from, indexes, to, project.game) }
      if (!defenceAgreed(project, next)) return 'Nobody was moved.'
      change(next)
      return ''
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }

  // An exchange with the free agents from a team's page. Returns a message if it cannot be made.
  function withFreeAgents(team: number, out: number[], agents: number[]): string {
    if (!project) return ''
    try {
      const next = trade(project, { team, picks: out }, { team: FREE_AGENTS, picks: agents })
      if (!defenceAgreed(project, next)) return 'Nobody was signed.'
      change(next)
      return ''
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }

  // With hack choices not applied yet: put them in first, then download, or stop.
  function handleDownload(asPatch: boolean) {
    if (!project) return
    if (
      heldMusic &&
      !window.confirm(
        `The music "${heldMusic.title}" is loaded on the Music page but not put in yet, so it would not be in the ${asPatch ? 'patch' : 'ROM'}.\n\n` +
          'OK: download without it.\nCancel: do not download yet (go to the Music page and press Put it in, or Cancel there).',
      )
    )
      return
    if (
      leftOnPages.length > 0 &&
      !window.confirm(
        `Some work is set up but not done, so it would not be in the ${asPatch ? 'patch' : 'ROM'}:\n${pageWorkText}\n\n` +
          'OK: download without it.\nCancel: do not download yet (go to those pages to finish it, or change it back).',
      )
    )
      return
    let out = project
    if (liveDraft) {
      const ask =
        `The Hacks page has ${changesText(liveDraft.count)} not applied yet, so ${liveDraft.count === 1 ? 'it' : 'they'} would not be in the ${asPatch ? 'patch' : 'ROM'}.\n\n` +
        `OK: apply ${itOrThem(liveDraft.count)} now, then download.\nCancel: do not download yet. The Hacks page shows what is waiting.`
      if (!window.confirm(ask)) return
      try {
        out = applyHackDraft(project, liveDraft)
      } catch (e) {
        setError(`The hack changes could not be applied, so nothing was downloaded: ${e instanceof Error ? e.message : String(e)}`)
        return
      }
      change(out)
      setHackDraft(null)
    }
    try {
      // A ROM still under the opened file's name gets one of its own. A patch does not: it is never taken for the ROM.
      const renamed = !asPatch && name !== '' && name === openedName && !name.endsWith('_edited')
      const fileName = renamed ? `${name}_edited` : name || 'rom'
      const file = `${fileName}.${asPatch ? 'ips' : out.game.platform === 'snes' ? 'smc' : 'bin'}`
      download(asPatch ? buildPatch(out) : buildRom(out), file, 'application/octet-stream')
      if (renamed) setName(fileName)
      setDownloaded({ file, patch: asPatch, renamed })
      setSaved(out)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const picker = (
    <label className="button">
      Open ROM…
      <input
        type="file"
        accept=".bin,.smd,.md,.gen,.smc,.sfc"
        hidden
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          e.target.value = '' // so the same file can be opened again
        }}
      />
    </label>
  )

  if (!project && welcomeHelp) {
    return (
      <div className="app">
        <header>
          <strong>NOSE4Web</strong>
          {picker}
          <button onClick={() => setWelcomeHelp(null)}>Back</button>
        </header>
        {error && <p className="error">{error}</p>}
        <div className="body">
          <PageErrorBoundary key={welcomeHelp}>
          <Suspense fallback={loading}>
            {welcomeHelp === 'features' ? <FeaturesPage /> : welcomeHelp === 'guides' ? <GuidesPage /> : welcomeHelp === 'faq' ? <FaqPage /> : welcomeHelp === 'boxScores' ? <BoxScorePage /> : <HelpPage />}
          </Suspense>
          </PageErrorBoundary>
        </div>
      </div>
    )
  }

  if (!project || !original || !inOrder) {
    return (
      <main className="welcome">
        <h1>NOSE4Web</h1>
        <p>An editor for NHL 94 and NHL '95 on the Sega Genesis, and NHL 94 on the SNES: rosters, lines, colours and game settings.</p>
        <p>
          {picker} <button onClick={() => setWelcomeHelp('guides')}>Walkthroughs</button>{' '}
          <button onClick={() => setWelcomeHelp('faq')}>FAQ</button>{' '}
          <button onClick={() => setWelcomeHelp('help')}>How to use it</button>{' '}
          <button onClick={() => setWelcomeHelp('features')}>Features list</button>{' '}
          <button onClick={() => setWelcomeHelp('boxScores')}>Read a box score</button>
        </p>
        {earlier && (
          <p>
            <button onClick={() => start(earlier.project, earlier.name, earlier.unsaved, earlier.openedName ?? null)}>
              Continue editing {earlier.name}
            </button>{' '}
            <button
              onClick={() => {
                const lost = earlier.unsaved ? 'It has changes not yet downloaded, and they will be gone for good.' : "You have the ROM you downloaded, but what a ROM does not hold (free agents, your league's rules) will be gone."
                if (!window.confirm(`Discard your work on ${earlier.name}? ${lost}\n\nTo keep it, press Cancel, choose Continue editing, and download the ROM or save a project file.`)) return
                void clearSession()
                setEarlier(null)
              }}
            >
              Discard it
            </button>
            <br />
            <span className="note">
              Kept in this browser from {new Date(earlier.savedAt).toLocaleString()}
              {earlier.unsaved && ', with changes not yet downloaded'}.
            </span>
          </p>
        )}
        <p className="note">
          Your ROM is read and edited in this browser tab. It is never uploaded, and no ROM comes with this site.
        </p>
        <p className="note">
          Supported ROMs: {SUPPORTED_GAMES.join(', ')}, with league ROMs built on them; on the SNES also McMarkis's SA-1
          and 32-team builds. Genesis ROMs as .bin or .smd files, SNES ROMs as .smc or .sfc files. On both systems the
          editor changes rosters, lines, ratings, team names, colours, logos and game settings, and adds bug fixes and
          options to the game itself; Help says what each system has.
        </p>
        <p className="note">
          Based on NOSE, the NHL Old Skool Editor for Windows by wboy, whose work mapping these games made this
          possible. The hacks and game findings come from many in the NHL 94 community, credited in Help.
        </p>
        <p className="note">
          Free software under the GNU General Public License, version 3 or later, with no warranty.{' '}
          <a href="https://github.com/nhl94dotcom/NOSE4Web" target="_blank" rel="noreferrer">
            Source code
          </a>
        </p>
        {error && <p className="error">{error}</p>}
      </main>
    )
  }

  const space = teamSpace(project.teams, project.layout)
  const left = space.available - space.used
  const expansion = nextExpansion(project)
  const grows = expansion !== null && expansion.romSize > project.bytes.length
  const teamNames = teamLabels(project.teams, project.game)
  // Where a ROM has several leagues, the team that starts each.
  const groupStarts = new Map<number, string>()
  project.game.teamGroups.reduce((at, group) => (groupStarts.set(at, group.name), at + group.teams), 0)
  // How much has been changed since the season began, or since the ROM was opened.
  const changes = changeCount(changesSince(project, project.baseline ?? original))
  // What wants attention: trouble for the game, and breaches of the league's rules.
  const problems = findings.filter((finding) => finding.level !== 'note').length

  // `opened` has the teams in the work's order; `asOpenedRaw` is the ROM as
  // opened, which project files are laid over and changes are counted from.
  function page(current: RomProject, opened: RomProject, asOpenedRaw: RomProject) {
    switch (selected) {
      case RINK:
        return current.game.platform === 'snes' ? (
          <SnesRinkEditor project={current} original={opened.rinkPalette} onChange={(rinkPalette) => change({ ...current, rinkPalette })} onProject={change} />
        ) : (
          <RinkEditor key={current.game.edition ?? 94} palette={current.rinkPalette} original={opened.rinkPalette} onChange={(rinkPalette) => change({ ...current, rinkPalette })} edition={current.game.edition} project={current} opened={opened} onProject={change} />
        )
      case SETTINGS:
        return (
          <SettingsEditor
            game={current.game}
            settings={current.settings}
            original={opened.settings}
            teamNames={teamNames}
            onChange={(settings) => change({ ...current, settings })}
            round2Offered={playoffsRound2Offered(current.bytes, current.game)}
            hacksOffered={showHacks}
            screenText={<ScoutingSection settings={current.settings} original={opened.settings} onChange={(settings) => change({ ...current, settings })} />}
          >
            {(isGenesis94(current.game) || current.game.platform === 'snes') && <AnnouncerSection project={current} onChange={change} />}
            {isGenesis94(current.game) && <SplashScreenSection project={current} opened={opened} onChange={change} />}
            {isGenesis94(current.game) && <MenuPictureSection project={current} opened={opened} onChange={change} />}
            {isGenesis94(current.game) && <CupScreenSection project={current} onChange={change} />}
            {current.game.platform === 'genesis' && <TitlePictureSection project={current} opened={opened} onChange={change} onUndo={undo} />}
            {current.game.platform === 'snes' && <SnesSetupPictureSection project={current} onChange={change} />}
          </SettingsEditor>
        )
      case MUSIC:
        // The game's music: the organ songs the teams choose from (each team's choices stay on its page), the game's
        // other music, and the pre-game songs.
        return (
          <main className="team">
            <h2>Music</h2>
            <PageHelp help={['music', 'midi']} guides={['music']} />
            <p className="note">
              The songs the organ can play, the game's other music, and on the Genesis the song each home team's matchup
              screen plays.
            </p>
            <p className="note">
              <b>On each team's page</b>, under <b>Organ songs</b>, are the songs the organ plays in that team's home
              games: one for each of six moments ({current.game.platform === 'snes' ? 'the first faceoff of a period, the faceoff on a home power play, other faceoffs, a home goal, the faceoff on a home penalty kill, and late in the third period' : 'the start of a period, a home power play, a faceoff (once a period, and in the shootout), a home goal, a home penalty kill, and late in the third period'}), each a song from the list here or{' '}
              <b>Random</b>, with <b>Play</b> to hear it and a button to put back the team's own. A song you put in here
              appears there by its name. Every team's six at once are a table on <b>Spreadsheet files</b>, and{' '}
              <b>Import a team</b> brings a team's songs with it from another ROM.
            </p>
            {current.game.platform === 'genesis' && <OrganSongsSection project={current} onChange={change} />}
            {current.game.platform === 'genesis' && <GameMusicSection project={current} onChange={change} kept={heldMusic} onKeep={setHeldMusic} />}
            {current.game.platform === 'genesis' && <PregameSongsSection project={current} onChange={change} />}
            {current.game.platform === 'genesis' && <GoalSoundsSection project={current} onChange={change} />}
            {current.game.platform === 'snes' && <SnesOrganSongsSection project={current} onChange={change} />}
            {current.game.platform === 'snes' && <SnesGameMusicSection project={current} onChange={change} kept={heldMusic} onKeep={setHeldMusic} />}
          </main>
        )
      case CSV:
        return <CsvPanel project={current} setName={name || 'rom'} onChange={change} onSetNameChange={setName} />
      case CHECK:
        return <CheckPage project={current} findings={findings} onGoToTeam={setSelected} onChange={change} />
      case COMPARE:
        return <ComparePage project={current} name={name || 'rom'} />
      case LEAGUE:
        return <LeaguePage project={current} onGoToTeam={setSelected} onMovePlayers={movePlayers} />
      case BULK:
        return <BulkPage project={current} onChange={change} kept={pageWork.bulk} onKeep={keepBulk} />
      case TRADE:
        return (
          <TradePage
            project={current}
            startTeam={lastTeam}
            attributeView={attributeView}
            onAttributeViewChange={setAttributeView}
            onChange={change}
            onGoToTeam={setSelected}
            kept={pageWork.trade}
            onKeep={keepTrade}
          />
        )
      case PROJECT:
        return (
          <ProjectPage
            project={current}
            opened={asOpenedRaw}
            name={name || 'rom'}
            onOpen={(next, projectName) => {
              change(next)
              if (projectName) setName(projectName)
            }}
          />
        )
      case CHANGES:
        return <ChangesPage project={current} opened={asOpenedRaw} name={name || 'rom'} onGoToNewSeason={() => setSelected(NEW_SEASON)} />
      case NEW_SEASON:
        return <NewSeasonPage project={current} opened={asOpenedRaw} name={name || 'rom'} onChange={change} onNameChange={setName} />
      case REAL_SEASON:
        return <RealSeasonPage project={current} onChange={change} kept={seasonKept} onKeep={setSeasonKept} />
      case PICTURES:
        return <PicturesPage project={current} setName={name || 'rom'} onChange={change} />
      case IMPORT_TEAM:
        return <ImportTeamPage project={current} onChange={change} kept={pageWork.importTeam} onKeep={keepImport} />
      case HACKS:
        if (nhl95HacksSupported(current.game)) return <Nhl95HacksPage project={current} name={name || 'rom'} onChange={change} kept={liveDraft} onKeep={setHackDraft} />
        return current.game.platform === 'snes' ? (
          <SnesHacksPage project={current} name={name || 'rom'} onChange={change} kept={liveDraft} onKeep={setHackDraft} />
        ) : (
          <HacksPage project={current} name={name || 'rom'} onChange={change} kept={liveDraft} onKeep={setHackDraft} />
        )
      case HELP:
        return <HelpPage />
      case FEATURES:
        return <FeaturesPage />
      case GUIDES:
        return <GuidesPage />
      case FAQ:
        return <FaqPage />
      case BOX_SCORES:
        return <BoxScorePage project={current} />
      default:
        return (
          <TeamEditor
            key={selected}
            game={current.game}
            anyPosition={anyAnywhere}
            players={snesPlayers}
            teamRatingList={teamRatingsFor(ppPkFixed)}
            team={current.teams[selected]}
            original={opened.teams[selected]}
            emptySlots={emptyLineSlots(current.teams)}
            changed={teamChanged(current, opened, selected)}
            onResetAll={() => change(resetTeam(current, opened, selected))}
            onChange={(team) => updateTeam(selected, team)}
            photoOf={playerPhotosSupported(current) ? (slot) => playerPhoto(current, selected, slot) : undefined}
            onPasteWithPhotos={(team, rows) => {
              const made = withPlayerPhotos({ ...current, teams: current.teams.map((t, i) => (i === selected ? team : t)) }, selected, rows)
              change(made.project)
              return made.notes
            }}
            attributeView={attributeView}
            onAttributeViewChange={setAttributeView}
            quickKeys={quickKeys}
            onQuickKeysChange={setQuickKeys}
            rosterSort={rosterSort}
            onRosterSortChange={setRosterSort}
            otherTeams={teamNames.map((teamName, index) => ({ teamName, index })).filter((t) => t.index !== selected)}
            findElsewhere={(text) =>
              findPlayers(current, text)
                .filter((found) => found.team !== selected)
                .map((found) => ({ team: found.team, teamName: teamNames[found.team], index: found.index, name: found.player.name }))
            }
            renamed={<RenamedNote project={current} opened={opened} team={selected} onChange={change} />}
            onMovePlayers={(indexes, to) => movePlayers(selected, indexes, to)}
            freeAgents={current.freeAgents.map((agent) => ({
              name: agent.player.name,
              role: agent.role,
              overall: overallRating(agent.player.attributes, agent.role === 'G', current.game),
            }))}
            onRelease={(indexes) => withFreeAgents(selected, indexes, [])}
            onSign={(agent, goalies) => withFreeAgents(selected, goalies, [agent])}
            onRosterCard={(layout) => {
              const team = current.teams[selected]
              void rosterCardPng(current.game, team, layout)
                .then((png) => download(png, `${teamNames[selected].replace(/[^A-Za-z0-9]+/g, '_')}_roster.png`, 'image/png'))
                .catch((e) => setError(e instanceof Error ? e.message : String(e)))
            }}
            header={teamPicker}
            footer={
              current.graphicsSupported ? (
                <>
                  <TeamSongsSection project={current} team={selected} original={opened.teams[selected]} onChange={change} />
                  <GraphicsEditor project={current} team={selected} onChange={change} onShowRink={() => setSelected(RINK)} />
                  <GenesisScoreLogoEditor project={current} team={selected} onChange={change} />
                  {photosSupported(current) && <PhotosEditor project={current} team={selected} onChange={change} />}
                </>
              ) : (
                current.game.platform === 'snes' && (
                  <>
                    <SnesTeamSongsSection project={current} team={selected} original={opened.teams[selected]} onChange={change} />
                    <SnesPicturesEditor project={current} team={selected} onChange={change} />
                    <SnesBannerColoursEditor project={current} original={opened} team={selected} onChange={change} />
                    {snesScoreLogosSupported(current) ? (
                      <SnesScoreLogoEditor project={current} team={selected} onChange={change} />
                    ) : (
                      <AddScoreLogos project={current} onChange={change} />
                    )}
                    {snesPhotosSupported(current) && <SnesPhotosEditor project={current} original={opened} team={selected} onChange={change} />}
                    <SnesCopyTeamSection project={current} team={selected} onChange={change} />
                  </>
                )
              )
            }
          />
        )
    }
  }

  // The team shown, or on another page the last one looked at, which Teams in the bar on the left opens.
  const shownTeam = selected >= 0 ? selected : Math.min(lastTeam, project.teams.length - 1)
  // The team page's list of teams, at its top (a new member found a button for each team in the bar on the left too
  // much): one to choose from, and the team before and after a click away, round from the last to the first.
  const teamPicker = (
    <div className="team-pick">
      <button className="step" aria-label="Previous team" title="The team before" onClick={() => go((shownTeam + project.teams.length - 1) % project.teams.length)}>
        ◀
      </button>
      <select aria-label="Team" value={shownTeam} onChange={(e) => go(Number(e.target.value))}>
        {teamGroups(project.teams.length, groupStarts).map((group) => {
          const options = group.teams.map((i) => (
            <option key={i} value={i}>
              {groupStarts.size > 0 ? teamDisplayName(project.teams[i]) : teamNames[i]}
            </option>
          ))
          return group.name === null ? <Fragment key="all">{options}</Fragment> : <optgroup key={group.name + group.teams[0]} label={group.name}>{options}</optgroup>
        })}
      </select>
      <button className="step" aria-label="Next team" title="The team after" onClick={() => go((shownTeam + 1) % project.teams.length)}>
        ▶
      </button>
    </div>
  )
  const go = (id: number) => {
    setSelected(id)
    setNavOpen(false)
  }
  const showSettings = hasSettings(project.game, project.settings)
  const showHacks = hacksSupported(project.game) || project.game.platform === 'snes' || nhl95HacksSupported(project.game)
  const showRink = project.rinkPalette.length > 0
  const showMusic = project.game.platform === 'genesis' || project.game.platform === 'snes'
  const entry = (id: number, label: string) => (
    <button className={selected === id ? 'active' : ''} onClick={() => go(id)}>
      {label}
    </button>
  )
  const PAGE_NAMES: Record<number, string> = {
    [RINK]: 'Rink colours',
    [SETTINGS]: 'Game settings',
    [MUSIC]: 'Music',
    [CSV]: 'Spreadsheet files',
    [HELP]: 'Help',
    [FEATURES]: 'Features list',
    [GUIDES]: 'Walkthroughs',
    [FAQ]: 'FAQ',
    [CHECK]: 'Check ROM',
    [COMPARE]: 'Compare ROMs',
    [LEAGUE]: 'League',
    [BULK]: 'Bulk changes',
    [IMPORT_TEAM]: 'Import a team',
    [PICTURES]: 'Picture files',
    [TRADE]: 'Trade',
    [PROJECT]: 'Project file',
    [CHANGES]: 'Changes',
    [HACKS]: 'Hacks',
    [NEW_SEASON]: 'New season',
    [REAL_SEASON]: 'Real NHL season',
    [BOX_SCORES]: 'Box scores',
  }
  const pageName = selected >= 0 ? teamNames[selected] : PAGE_NAMES[selected]
  const showPictures = project.graphicsSupported || snesPictureKinds(project).length > 0 || anyPhotos(project)
  // The pages this ROM has, by name, for the search box.
  const hidden = [...(showSettings ? [] : [SETTINGS]), ...(showMusic ? [] : [MUSIC]), ...(showHacks ? [] : [HACKS]), ...(showRink ? [] : [RINK]), ...(showPictures ? [] : [PICTURES])]
  const searchPages = Object.entries(PAGE_NAMES).filter(([id]) => !hidden.includes(Number(id))).map(([, pageTitle]) => pageTitle)
  // 'Team' is the page of the team last looked at.
  const goTo = (place: Place) => {
    const id = typeof place.page === 'number' ? place.page : place.page === 'Team' ? shownTeam : Number(Object.keys(PAGE_NAMES).find((key) => PAGE_NAMES[Number(key)] === place.page) ?? selected)
    go(id)
    if (place.find) showOnPage(place.find)
    else document.querySelector('.body > main')?.scrollTo(0, 0)
  }

  return (
    <GoToPlace value={goTo}>
    <div className="app">
      <header className={moreOpen ? 'more-open' : ''}>
        <button className="nav-toggle" aria-expanded={navOpen} title="Show the teams and pages" onClick={() => setNavOpen(!navOpen)}>
          ☰ {pageName}
        </button>
        <strong className="brand">NOSE4Web</strong>
        <span className="brand">{project.game.title}</span>
        <label title="The name of the ROM you download, without its ending. The names of spreadsheet, picture and project files start with it too.">
          File name{' '}
          <input
            className="rom-name"
            value={name}
            onChange={(e) => {
              setName(cleanFileName(e.target.value))
              setOpenedName(null)
            }}
          />
        </label>
        <button title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          Undo
        </button>
        <button title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
          Redo
        </button>
        {unsaved && <span className="note">Not downloaded yet</span>}
        <span
          className={left < 0 ? 'space over' : 'space'}
          title="The room left in the ROM for longer names and more players. The original games have none to spare, and that is fine: ratings, lines, colours and swaps take no more. A button here makes room where the editor can."
        >
          {space.team === undefined
            ? left < 0
              ? `Rosters: ${-left} bytes over the limit`
              : `Rosters: ${left} bytes free${left === 0 && (expansion?.step === 'introText' || expansion?.step === 'moveTeams') ? ', as in the original game' : ''}`
            : left < 0
              ? `${teamNames[space.team]} is ${-left} bytes too large`
              : `At least ${left} bytes free for each team`}
        </span>
        <button className="more-toggle" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
          More {moreOpen ? '▴' : '▾'}
        </button>
        {expansion && (
          <button
            className="extra"
            title={
              expansion.step === 'moveTeams'
                ? "Only needed for longer names or more players. Makes the room by moving the teams to unused space in the ROM, as the WN95HL's ROMs have them."
                : expansion.step === 'introText'
                ? 'Only needed for longer names or more players. Makes the room by moving some opening screen text elsewhere in the ROM.'
                : 'Only needed for longer names or more players. Makes more room by moving the playoff tables to the end of the ROM.'
            }
            onClick={() => change(expandTeamSpace(project))}
          >
            Add {expansion.gain} bytes of roster space
            {grows && ` (ROM grows to ${expansion.romSize / 0x100000} MB)`}
          </button>
        )}
        <span className="extra">{picker}</span>
        <button onClick={() => handleDownload(false)} disabled={left < 0 || notSaved !== null}>
          Download ROM
        </button>
        <button
          className="extra"
          title="An IPS patch holds only your changes. Anyone with the same ROM you opened can apply it to get your version, so you can share your work without sharing the ROM."
          onClick={() => handleDownload(true)}
          disabled={left < 0 || notSaved !== null}
        >
          Download patch
        </button>
      </header>
      {error && <p className="error">{error}</p>}
      {notSaved && <p className="notice pending-notice cannot-save">{notSaved}</p>}
      {downloaded && (
        <p className="notice pending-notice downloaded" role="status">
          <b>Saved as {downloaded.file}</b>, where your browser puts downloads.{' '}
          {downloaded.renamed && 'It still had the name of the file you opened, so _edited was added; change it under File name. '}
          {downloaded.patch
            ? 'A patch holds only your changes: others put it on the same ROM you opened.'
            : 'To play it, open that file in an emulator, and start a new game rather than load an old save.'}{' '}
          <button onClick={() => goTo({ page: 'Walkthroughs', find: ['#guide-give'] })}>Give it to your league</button>{' '}
          <button onClick={() => setDownloaded(null)}>Close</button>
        </p>
      )}
      <PendingNotice
        items={[
          ...(liveDraft ? [{ page: HACKS, text: `The Hacks page has ${changesText(liveDraft.count)} not applied yet.` }] : []),
          ...(heldMusic ? [{ page: MUSIC, text: `The music "${heldMusic.title}" is loaded on the Music page but not put in yet.` }] : []),
          ...leftOnPages.map((left) => ({ page: WORK_PAGES[left.page], text: left.text })),
        ]
          .filter(({ page }) => page !== selected)
          .map(({ page, text }) => ({ text, place: PAGE_NAMES[page], onGo: () => go(page) }))}
      />
      <div className="body">
        {navOpen && <div className="backdrop" onClick={() => setNavOpen(false)} />}
        <nav className={navOpen ? 'open' : ''}>
          <SearchBox project={project} pages={searchPages} />
          {/* At the top, where a newcomer sees them: at the end of the list they were off the bottom of a small screen. */}
          <div className="nav-help">
            {entry(HELP, 'Help')}
            {entry(GUIDES, 'Walkthroughs')}
            {entry(FAQ, 'FAQ')}
          </div>
          {/* The game first: its teams (chosen on their page, from one list), settings, hacks and rink; then the rest by
              what it is for. */}
          <div className="group">Game</div>
          <button className={selected >= 0 ? 'active' : ''} onClick={() => go(shownTeam)}>
            Teams
          </button>
          {showSettings && entry(SETTINGS, 'Game settings')}
          {showMusic && entry(MUSIC, 'Music')}
          {showHacks && entry(HACKS, 'Hacks')}
          {showRink && entry(RINK, 'Rink colours')}
          <div className="group">League administration</div>
          {entry(LEAGUE, 'League')}
          {entry(TRADE, project.freeAgents.length > 0 ? `Trade (${project.freeAgents.length} free)` : 'Trade')}
          {entry(BULK, 'Bulk changes')}
          {entry(IMPORT_TEAM, 'Import a team')}
          {entry(REAL_SEASON, 'Real NHL season')}
          {entry(NEW_SEASON, 'New season')}
          {entry(BOX_SCORES, 'Box scores')}
          <div className="group">Files</div>
          {entry(CSV, 'Spreadsheet files')}
          {showPictures && entry(PICTURES, 'Picture files')}
          {entry(PROJECT, 'Project file')}
          <div className="group">Review</div>
          {entry(CHECK, problems > 0 ? `Check ROM (${problems})` : 'Check ROM')}
          {entry(CHANGES, changes > 0 ? `Changes (${changes})` : 'Changes')}
          {entry(COMPARE, 'Compare ROMs')}
          {entry(FEATURES, 'Features list')}
        </nav>
        <PageErrorBoundary key={`${selected}:${opens}`}>
          <Suspense fallback={loading}>{page(project, inOrder, original)}</Suspense>
        </PageErrorBoundary>
      </div>
    </div>
    </GoToPlace>
  )
}
