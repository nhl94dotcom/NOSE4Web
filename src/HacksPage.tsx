import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { HitsTable } from './HitsTable'
import { WEIGHT_BASES } from './core/attributes'
import { clockTime, penaltyLengths } from './core/penaltytime'
import { clockwiseOutdated } from './core/clockwise'
import { FIGHT_TEXTS, fightBlocked, fightToolBuild, type FightChoice } from './core/fight'
import type { SeasonTies } from './core/hacks'
import { ROM_BOT_CREDIT, ROM_BOT_TEXTS, romBotLineOffered, romBotOwnRom, type RomBot } from './core/rombot'
import { SPEED_UP_CREDIT, SPEED_UP_PIECES, speedUpPiecesIn } from './core/speedup'
import {
  applyHacks,
  romBotOutdated,
  lineNamesOf,
  blockedShotsOutdated,
  boxScoreQrOutdated,
  giveawaysOutdated,
  goalReplayOutdated,
  fightChargeOutdated,
  fightGrabOutdated,
  fightLimitOutdated,
  practiceOutdated,
  injuredFightFixOffered,
  intermissionReportOutdated,
  lateCheckFightsOutdated,
  titleLetteringOutdated,
  noFansOutdated,
  noFlipsOutdated,
  noSaveOutdated,
  teamRecordsOutdated,
  plusMinusOutdated,
  shotMapOutdated,
  shootoutOutdated,
  threeStarsOutdated,
  baseWeightForYear,
  BONUS_TEXTS,
  detectHacks,
  HACK_PARTS,
  HACK_RANGES,
  HACK_TITLES,
  hackChanges,
  hacksCopiedFrom,
  hacksForDiscord,
  withRecommendedFixes,
  RECOMMENDED_FIXES,
  menuLineChanges,
  BCHECK_TEXTS,
  INJURY_TEXTS,
  INSTIGATOR_TEXTS,
  PUCK_TEXTS,
  REFEREE_TEXTS,
  SEASON_TIES_TEXTS,
  hacksSupported,
  holdSeconds,
  NO_HACKS,
  sameHacks,
  STAR_TEXTS,
  type Bodychecks,
  type CheckFix,
  type Bonuses,
  type HackChoices,
  type BCheckPenaltiesOff,
  type PuckColours,
  type Injuries,
  type Instigator,
  type FightInjuries,
  FIGHT_INJURY_TEXTS,
  type Referees,
  THREE_ON_THREE_TEXTS,
  type ThreeOnThree,
  type ThreeStars,
  type WeightFix,
  fewerSkaterLinesFor,
  fewerSkaterLinesOutdated,
  fewerSkaterLinesText,
  FULL_ENERGY,
  HITS_ONLY,
  RECOMMENDED_HIT_ENERGY,
  RECOMMENDED_HOLD_ENERGY,
  RECOMMENDED_INJURY_BONUS,
  RECOMMENDED_INJURY_CAP,
} from './core/hacks'
import { colorRgb } from './core/color'
import { titlePicturePalette } from './core/titlepicture'
import { emptyLineSlots } from './core/lines'
import type { RomProject } from './core/rom'
import { CopyHacksButton } from './CopyHacksButton'
import { PageHelp } from './PageHelp'
import { NumberBox } from './NumberBox'
import { HackShortcuts } from './HackShortcuts'
import { HacksIntro, OvertimeLengthLink, RECOMMENDED_TITLE } from './HacksIntro'
import { layOnNhl94, nhl94Rules, playoffTotalsFit, type HackDraft } from './hackdraft'
import { PendingBar } from './PendingChanges'
import { genesisHackSheet, genesisHackSummary, hackSheetDiscord, hackSheetHtml, pictureItems, withPictures } from './core/hacksheet'

interface Props {
  project: RomProject
  // The ROM's name, for the Discord post.
  name: string
  onChange: (project: RomProject) => void
  // Choices made here earlier and not applied, kept by the app while other pages were shown (PendingChanges.tsx).
  kept?: HackDraft | null
  onKeep?: (draft: HackDraft | null) => void
}


// An energy amount as units and as a share of full energy.
const energyShare = (units: number) =>
  units === 0 ? 'Now set to take none' : `${units} units is ${Math.round((units / FULL_ENERGY) * 1000) / 10}% of full energy`

// The options "Turn on the recommended fixes" sets; the three stars follow the ROM's line changes.
const RECOMMENDED_KEYS = new Set<keyof HackChoices>([...(Object.keys(RECOMMENDED_FIXES) as (keyof HackChoices)[]), 'threeStars'])

// Whether the hacks whose texts were written before every text said so are tested in the game, by Match
// Viewer's notes of 21 November 2026 and later (true: tested; false: not yet). The text gets the line to match.
const TESTED_94: Partial<Record<keyof HackChoices, boolean>> = {
  romBotLine: true,
  secondAssist: true,
  passFix: true,
  runawayFix: true,
  faceoffFix: true,
  penaltyShotTableFix: true,
  penaltyShotFixes: true,
  goaliePullFix: true,
  blindRingFix: true,
  holdEnergy: true,
  injuryCap: true,
  bodychecks: true,
  checkFix: true,
  weightFix: false,
  aggressionFix: true,
  ppPkFix: true,
  comebackFix: true,
  threeStars: true,
  realTime: true,
  goalieHold: true,
  goalieWidth: true,
  goalieOut: true,
  goalieLine: true,
  speedBurst: true,
  turnRate: true,
  wideRatings: true,
  baseWeight: true,
  bonuses: true,
  stamina: true,
  energyDrain: true,
  energyRecovery: true,
  plusMinus: true,
}
const testedLine = (tested: boolean | undefined) =>
  tested === undefined ? '' : tested ? ' Tested in the game by the NHL94 Match Viewer project.' : ' Not yet tested in the game.'

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)
// What each choice of bonuses means where it shows: in play, and in the
// ratings on the Edit Lines screen.
const BONUS_EFFECTS: Record<Bonuses, { ice: string; lines: string; more: string }> = {
  original: {
    ice: 'each player is hot or cold in everything at once.',
    lines: 'ratings with a different set of bonuses, one for each attribute, so they do not tell you who is hot.',
    more: 'You have to feel who is hot.',
  },
  disabled: {
    ice: 'no bonuses. Every player plays to their ratings every game.',
    lines: 'the plain ratings.',
    more: 'This suits a league that wants an even contest.',
  },
  hidden: {
    ice: 'each player is hot or cold in everything at once, as in the original game.',
    lines: 'the plain ratings.',
    more: 'Nothing misleads you, but nothing tells you who is hot either.',
  },
  playersMatchLines: {
    ice: 'each player gets the bonuses Edit Lines shows, one for each attribute, so they can be hot in one and cold in another.',
    lines: 'the bonuses the players really have.',
    more: 'What you see is what you get.',
  },
  linesMatchPlayers: {
    ice: 'each player is hot or cold in everything at once, as in the original game.',
    lines: 'the bonus each player really has, the same on every attribute.',
    more: 'What you see is what you get.',
  },
}

type NumberKey = keyof typeof HACK_RANGES

export function HacksPage({ project, name, onChange, kept, onKeep }: Props) {
  const state = useMemo(() => detectHacks(project.bytes), [project.bytes])
  const speedParts = useMemo(() => speedUpPiecesIn(project.bytes), [project.bytes])
  // Worked out once a ROM: it reads Clockwise's records, the fight frames and the faceoff close-up.
  const clockwiseIsOutdated = useMemo(() => clockwiseOutdated(project.bytes), [project.bytes])
  // Fighting from chaos's own fight tool: left as it is, the fight options offered with it.
  const toolFights = useMemo(() => fightToolBuild(project.bytes), [project.bytes])
  // The choices being made, which start again from the ROM whenever it changes.
  // They start from those the app kept, and when the ROM changes they are laid on it as it is now.
  // (After this page's Apply, or once the app has applied them or found nothing left, they start again from the ROM.)
  const [draft, setDraft] = useState(() => ({ rom: project.bytes, choices: layOnNhl94(state.choices, kept) }))
  if (draft.rom !== project.bytes) setDraft({ rom: project.bytes, choices: kept ? layOnNhl94(state.choices, { base: detectHacks(draft.rom).choices, wanted: draft.choices }) : state.choices })
  const wanted = draft.rom === project.bytes ? draft.choices : state.choices
  const [year, setYear] = useState('')
  // Counts the times the choices were set back, so that the number boxes show them afresh.
  const [setBack, setSetBack] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  // What could not be copied from another ROM's hacks, if they were.
  const [notCopied, setNotCopied] = useState<string[]>([])

  // smozROM's code for "Edit Lines matches players" with 0 to 15 ratings looks
  // mistaken, so that pairing can be kept where a ROM has it but not made.
  const suspect = (choices: HackChoices) =>
    choices.wideRatings && choices.bonuses === 'linesMatchPlayers' && !(state.choices.wideRatings && state.choices.bonuses === 'linesMatchPlayers')
  const set = (change: Partial<HackChoices>) => {
    // Ron Barr picks one way or the other, not both; no fight momentum or one fight a game without fighting (nhl94Rules).
    const next = { ...wanted, ...change }
    setDraft({ rom: project.bytes, choices: nhl94Rules(state.choices, next, change) })
    setNotice(suspect(next) ? `The bonuses were set back to the original game's, since "Edit Lines matches players" is not offered with 0 to 15 ratings.` : '')
    setError('')
  }
  const unknown = (key: keyof HackChoices) => state.unknown.includes(HACK_PARTS[key])
  // One of Match Viewer's own ROM Bot ROMs: the bot stays, and fighting cannot go in beside its Difficulty line.
  const ownBot = romBotOwnRom(project.bytes)
  const changes = hackChanges(state.choices, wanted, state.unknown)
  useEffect(() => onKeep?.(changes.length > 0 ? { base: state.choices, wanted, count: changes.length } : null), [onKeep, changes.length, state.choices, wanted])
  const rescaled = !unknown('wideRatings') && wanted.wideRatings !== state.choices.wideRatings
  const reweighed = !unknown('baseWeight') && wanted.baseWeight !== state.choices.baseWeight
  const suggested = /^\d{4}$/.test(year.trim()) ? baseWeightForYear(Number(year)) : null

  // One hack: its name, the control that sets it, and what it does.
  // An earlier version of a hack (giveaways and takeaways, the season shootout): put in again as the current one.
  const putInCurrent = (
    <>
      {' '}
      <b>This ROM has an earlier version of it.</b>{' '}
      <button
        disabled={changes.length > 0}
        title={changes.length > 0 ? 'Apply or set back your other changes first.' : undefined}
        onClick={() => {
          try {
            const done = applyHacks(project, state.choices)
            onChange(done)
            // The ROM bot's earlier version stays where the current one has no room (hackRom).
            setNotice(
              romBotOutdated(done.bytes)
                ? 'This ROM does not have the 38 KB of room the current ROM bot needs, so it keeps the bot it has. Anything else it had an earlier version of is now current. Turning off a large option, such as the box-score QR code, can make room.'
                : "Done: every hack this ROM had an earlier version of is now NOSE4Web's current version. Undo puts it back.",
            )
            setError('')
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e))
          }
        }}
      >
        Put in the current version
      </button>
    </>
  )
  const hack = (key: keyof HackChoices, control: ReactNode, about: ReactNode, beside?: ReactNode) => (
    <div className="hack" id={`hack-${key}`}>
      <label>
        <b>{HACK_TITLES[key]}</b>
        {RECOMMENDED_KEYS.has(key) && <span className="tag" title={RECOMMENDED_TITLE}>Recommended</span>} {control}
      </label>
      {beside}
      <p className="summary">
        {genesisHackSummary(key)}
        {unknown(key) &&
          (key === 'fighting' && toolFights ? (
            <b> This ROM's fighting was put in with chaos's own fight tool, so the editor leaves it exactly as it is. The fight options below work with it.</b>
          ) : (key === 'romBot' || key === 'romBotLine') && ownBot ? (
            <b> This is one of the NHL94 Match Viewer project's own ROM Bot ROMs, so the bot is already in it and stays exactly as it is. Players choose its level on the Difficulty line of Game Setup.</b>
          ) : (
            <b> This ROM has its own changes here, which the editor does not recognise, so this is left exactly as it is.</b>
          ))}
      </p>
      <details className="more">
        <summary>More about it</summary>
        <p className="note">
          {about}
          {testedLine(TESTED_94[key])}
        </p>
      </details>
    </div>
  )
  const number = (key: NumberKey, perUnit = 1) => (
    <NumberBox label={HACK_TITLES[key]} value={wanted[key]} range={HACK_RANGES[key]} perUnit={perUnit} key={setBack} fresh={project.bytes} disabled={unknown(key)} onChange={(value) => set({ [key]: value })} />
  )
  // "The original game has 150", with what this ROM has if that is different.
  const stock = (key: NumberKey) =>
    `The original game has ${NO_HACKS[key]}${!unknown(key) && state.choices[key] !== NO_HACKS[key] ? `, and this ROM has ${state.choices[key]}` : ''}.`
  const onOff = (key: 'shotsOnAim' | 'noBobbles' | 'goalieLetThroughRatings' | 'noFlips' |'evenUpCalls' | 'cardStats' | 'noSaveMemory' | 'injuryBoxFix' | 'teamRecords' | 'holdALines' |'shootoutSc1' | 'playoffsRound2' | 'clockwiseSprites' |'clutchTime' | 'choppyIce' | 'nhlShootout' | 'timeOnIce' | 'secondAssist' | 'oneTimerAssist' | 'regainAssist' | 'plusMinus' | 'aggressionFix' | 'ppPkFix' | 'comebackFix' | 'passFix' | 'openNetFix' | 'repeatCheckFix' | 'faceoffFix' | 'paintedDots' | 'longNames' | 'runawayFix' | 'penaltyShotTableFix' | 'penaltyShotFixes' | 'goaliePullFix' | 'blindRingFix' | 'snipingFix' | 'awarenessFix' | 'centreDefenceFix' | 'goalieTurnFix' | 'goalieBladeFix' | 'shotScatterFix' | 'crowdFix' | 'skatersFix' | 'benchHopFix' | 'starsCrashFix' | 'faceoffFreezeFix' | 'matchupColourFix' | 'faceoffFadeFix' | 'stickShots' | 'stamina' | 'realTime' | 'injuryNames' | 'noIcing' | 'hybridIcing' | 'shootoutInjuries' | 'delayedCalls' | 'greenFan' | 'noFans' | 'noTitleLettering' | 'noTitleShield' | 'noTitleNhlpa' | 'intermissionReport' | 'barrPick' | 'barrCoin' | 'anyPosition' | 'nlcDefault' | 'nlcRoster' | 'offPlaysSc1' | 'restedLines' |'noSkatingDrain' | 'headBleeding' | 'giveaways' | 'blockedShots' | 'posts' | 'shotMap' | 'boxScoreQr' | 'organResume' | 'goalReplay' | 'practiceMode' | 'speedUp') => (
    <select aria-label={HACK_TITLES[key]} disabled={unknown(key)} value={wanted[key] ? 'on' : 'off'} onChange={(e) => set({ [key]: e.target.value === 'on' })}>
      <option value="off">Off</option>
      <option value="on">On</option>
    </select>
  )
  // The title credits' colours: row 1 of the title screen's palette as it shows (the original's if it cannot be read).
  const titlePalette = titlePicturePalette(project)
  const titleColour = (i: number) => {
    const [r, g, b] = colorRgb(titlePalette?.[16 + i] ?? 0)
    return `rgb(${r}, ${g}, ${b})`
  }
  const creditSelect = (key: 'creditColour' | 'creditEdge') => (
    <select aria-label={HACK_TITLES[key]} disabled={unknown(key)} value={wanted[key]} onChange={(e) => set({ [key]: Number(e.target.value) })}>
      {key === 'creditEdge' && <option value={0}>No edge</option>}
      {Array.from({ length: 15 }, (_, n) => n + 1).map((i) => (
        <option key={i} value={i} style={{ background: titleColour(i), color: colorRgb(titlePalette?.[16 + i] ?? 0).reduce((s, v) => s + v, 0) > 382 ? 'black' : 'white' }}>
          {`Colour ${i}${i === NO_HACKS[key] ? " (the original game's)" : ''}`}
        </option>
      ))}
    </select>
  )
  const creditPreview = (
    <p
      aria-label="How the credits look"
      style={{
        background: 'black',
        color: titleColour(wanted.creditColour),
        fontFamily: 'monospace',
        fontWeight: 'bold',
        padding: '4px 8px',
        display: 'inline-block',
        textShadow: wanted.creditEdge === 0 ? 'none' : [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => `${x}px ${y}px 0 ${titleColour(wanted.creditEdge)}`).join(', '),
      }}
    >
      © 2026 Electronic Arts
    </p>
  )

  function setBackAll() {
    set(state.choices)
    setSetBack(setBack + 1)
    setNotCopied([])
  }

  function apply() {
    try {
      const next = applyHacks(project, wanted)
      onChange(next)
      setDraft({ rom: next.bytes, choices: detectHacks(next.bytes).choices })
      setNotice(`Done: ${changes.length === 1 ? '1 change' : `${changes.length} changes`} to the game. Undo puts it back.`)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <main className="team help">
      <h2>Hacks</h2>
      <PageHelp help={['hacks']} guides={['hacks']} />
      <HacksIntro recommended>
      <p className="note">
        Changes to the game itself: bug fixes, extra statistics, finer ratings, rules, and how it plays. They come
        from smozoma's program{' '}
        <a href="https://github.com/nhl94dotcom/smozROM" target="_blank" rel="noreferrer">
          smozROM
        </a>{' '}
        (built in here with their permission), from members of the NHL94 forums, from the NHL94 Match Viewer project,
        which found many of the game's bugs, and from chaos's fighting patch. Many of the notes say whose a hack is, and
        Help names everyone. The page shows what this ROM has now. Many of the settings under Energy and injury risk,
        Goalies, and Skating and the puck are the game's own numbers, in its own units, so change them a little at a time
        and try the result in a game. Play a hacked ROM yourself before a league plays on it.
      </p>
      </HacksIntro>
      <HackShortcuts
        onRecommended={
          !sameHacks(withRecommendedFixes(wanted, state.unknown, menuLineChanges(project.settings.menu)), wanted) &&
          (() => {
            set(withRecommendedFixes(wanted, state.unknown, menuLineChanges(project.settings.menu)))
            setSetBack(setBack + 1)
          })
        }
        discordText={() => hacksForDiscord(state, name, pictureItems(project).map((item) => `- **${item.title}**`))}
        discordMessages={() => hackSheetDiscord(withPictures(genesisHackSheet(state, name), project))}
        sheet={() => hackSheetHtml(withPictures(genesisHackSheet(state, name), project))}
        name={name}
      />

      <section id="hacks-fixes">
        <h3>Fixes</h3>
        {hack(
          'checkFix',
          <select aria-label={HACK_TITLES.checkFix} disabled={unknown('checkFix')} value={wanted.checkFix} onChange={(e) => set({ checkFix: e.target.value as CheckFix })}>
            <option value="off">Off</option>
            <option value="all120">Everyone checks as the computer</option>
            {state.choices.checkFix === 'all240' && <option value="all240">Keep this ROM's earlier fix: everyone checks as a person</option>}
          </select>,
          <>
            <b>The fix for the weight bug.</b> In the original game a light skater you control knocks down anyone two
            or more weight steps heavier, and a heavy one struggles: the game works out a check one way when a person
            controls the checker and another when the computer does, and gets the person's way wrong. Pressing C to
            charge and then B to switch away just before the hit hands the check to the computer: the C-then-B check.
            This fix, found by the NHL94 Match Viewer project, judges every check the computer's way: the heavier
            checker does better, as they should, and switching away gains nothing. Your checks against players your own
            weight or lighter get easier than they were. An option, not a recommended fix. Leave smozoma's legacy
            weight bug fix, under Legacy hacks below, off with it.
            {state.choices.checkFix === 'all240' &&
              " This ROM has the editor's earlier C-then-B fix, which judges every check the person's way, so the computer's checkers get the weight bug too."}
          </>,
        )}
        {hack(
          'secondAssist',
          onOff('secondAssist'),
          'When two players pass back and forth and then one scores, the original game gives no assist to the player who passed to them. This gives it.',
        )}
        {hack(
          'oneTimerAssist',
          onOff('oneTimerAssist'),
          "Among the recommended fixes. When a shooter's stick touches a pass without catching it and they then one-time the puck in, the original game gives the goal no assist (about 1 one-timer goal in 24). With this fix the passer and the player before them get their assists. Ordinary one-timers are unchanged. It works with or without the second-assist fix. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'regainAssist',
          onOff('regainAssist'),
          "Among the recommended fixes. When a player loses the puck to an opponent, wins it back themselves and passes to a teammate who scores, the original game gives them no assist (about 1 goal in 34). With this fix they get it. It works with or without the second-assist and one-timer assist fixes. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'aggressionFix',
          onOff('aggressionFix'),
          <>
            In the original game a player's Aggression rating does not work in order: a 4 plays like a 1, and a 6 or a
            3 takes the most penalties. With this fix it rises with the rating, so a 6 takes the most penalties and a 0
            the fewest. Players rated 4 to 6 will take more penalties than they do now. For goalies the same rating is
            GvL, the glove rating: with the fix a goalie needs about 5 for the reaching glove save, where now it jumps
            about with the rating (a 3 can make it and a 4 cannot).
          </>,
        )}
        {hack(
          'ppPkFix',
          onOff('ppPkFix'),
          <>
            A team's power play rating is meant to lift some of its players' ratings on the power play, and its
            penalty kill rating to come off them on the penalty kill, but the original game mixes the two up. The
            original rosters were made for the intended way, so in play Anaheim, meant to be weak at both, has the best
            power play and penalty kill. With this fix the game uses them as intended, so rosters play as their makers
            meant, and the team page shows the two that way round too. A league that set these ratings by what the
            editor showed before the fix should check them after turning it on.
          </>,
        )}
        {hack(
          'comebackFix',
          onOff('comebackFix'),
          <>
            A team tied or behind in the third period gets a small boost to Offensive Awareness, Checking and how
            readily its computer players shoot. The original game checks the clock the wrong way round, so the boost
            comes in the first half of the period and is gone in the second. This gives it in the second half, as
            meant. Overtime is unchanged: both teams have it throughout.
          </>,
        )}
        {hack(
          'openNetFix',
          onOff('openNetFix'),
          <>
            The game aims a one-timer itself, whatever the d-pad says. When the goalie is out of position, after a
            dive or skating out, it aims high under the crossbar, and from close in about 4 in 10 of those one-timers
            at an open net go over or off the bar. With this fix they are aimed at the middle of the net at mid-height,
            as the game already does with the goalie pulled, and many more of them go in. Computer players' shots,
            aimed the same way, get the same aim. One-timers with the goalie in position are unchanged. Genesis only:
            the SNES game lets one-timers follow the stick. Found by the NHL94 Match Viewer project. Tested in the game
            by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'repeatCheckFix',
          onOff('repeatCheckFix'),
          <>
            After a player knocks someone down or makes them wobble, the original game ignores every later hit by the
            same player on the same skater until some other hit lands anywhere on the ice, however long that takes: you
            can line them up again a minute later and nothing happens. With this fix the same checker is kept off them
            only while they recover, about 2 seconds after a knockdown and 1 after a wobble, so they cannot be flattened
            again as they get up; after that a check works as any other. Genesis only: the SNES game has no such block.
            Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'passFix',
          onOff('passFix'),
          <>
            Now and then in the original game a pass goes nearly twice as fast as the passer's rating allows: the
            rocket pass, mostly to a teammate skating towards the passer from a short way off. And a pass to a
            teammate skating away close by is sometimes fired at them almost at once. With this fix every pass goes at
            the speed its Passing rating sets; how high a pass lifts is unchanged. Passing will feel different to
            players used to the rocket pass, and a receiver catches more of the passes that used to bounce off their
            stick. Found by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'faceoffFix',
          onOff('faceoffFix'),
          <>
            Faceoffs as today's NHL holds them, always on one of the nine dots, as it has since 2007. The original game
            follows the older way: unless play stops past the hash marks, it holds the faceoff where the puck was,
            often in the open ice between the dots (about 1 faceoff in 8, mostly after penalties). With this on, every
            faceoff is on a dot. After a goal it is at centre. After a penalty it is in the offending team's own end, at
            the dot on the puck's side. Otherwise, past a blue line, it is at that end's dot on the puck's side, and in the
            neutral zone at the nearest neutral-zone dot. When a puck is shot out of play, what counts is where the player
            who last touched it stood. When both teams take penalties the faceoff still moves out to the neutral zone. Leave it off to
            keep the game's own 1990s-style faceoffs. Worked out with the NHL94 Match Viewer project, from today's NHL
            rulebook.
          </>,
        )}
        {hack(
          'paintedDots',
          onOff('paintedDots'),
          <>
            Faceoffs on the dots painted on the rink. The game drops the puck 2 pixels inside the end-zone dots and 7
            pixels short of the neutral-zone dots. With this on, every faceoff it puts on a dot is on the paint. It also
            works with Faceoffs on the dots and Hybrid icing on. Found by Abdul Ahmad's NHL94Genesis project. Tested in the game
            by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'longNames',
          onOff('longNames'),
          <>
            Long player names fit. On the scoreboard's penalty line, a name over 22 characters ran past the frame and
            left letters behind; it now shows as "12 J. Smith", then "12 Smith", then cut to fit. In the goal box, a
            long last name now ends with a full stop where the box ends. Names that already fit show as before. Found
            by Abdul Ahmad's NHL94Genesis project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'runawayFix',
          onOff('runawayFix'),
          <>
            Now and then a skater you control shoots off far past top speed and slides out of control for a second or
            two, usually racing back on defence. The game lets a skater glide, barely slowing, when a computer player
            skates onto a pass or a player is knocked into the boards, and three things leave that gliding on: taking
            over a skater while a pass is coming to them, getting up after a fall into the boards, and a one-timer that
            misses the puck. Each speed burst then adds to the last, and the skater runs away. With this fix they skate normally
            once they are yours, back on their feet, or done with the one-timer. Computer skaters still glide onto passes,
            and a one-timer still glides while it is being taken. Taking over a skater with a pass coming, you now
            steer them onto it yourself. Found by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'penaltyShotTableFix',
          onOff('penaltyShotTableFix'),
          <>
            A foul on a skater on a breakaway can give a penalty shot, but the original game calls every penalty shot
            for the wrong foul, the next one along its list: charging is announced and recorded as slashing, slashing
            as roughing, and so on, hooking and tripping included. With this fix each penalty shot is called for its
            own foul. Which fouls give penalty shots does not change: holding gives none, as the game has no penalty
            shot for it, and interference is never called on the puck carrier.
          </>,
        )}
        {hack(
          'penaltyShotFixes',
          onOff('penaltyShotFixes'),
          <>
            Two penalty shot bugs. A penalty shot stopped by an unusual whistle, such as the puck going over the glass
            or the net being knocked off, is taken all over again; with the fix the game goes on to a faceoff instead.
            And a puck shot over the glass just after the penalty shot was awarded can come into the shot unable to
            touch anything, floating through the net and the boards (the "ghost puck"); with the fix it plays
            normally. Found by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'snipingFix',
          onOff('snipingFix'),
          <>
            An option, a matter of taste: some leagues like it as it is. Whenever a team's own goalie is off the ice
            (on a delayed penalty, or pulled late in a game by a person or the computer), the original game makes every
            one of that team's shots from within range go exactly where it is aimed, whatever the shooter's Shot
            Accuracy. With the fix those shots are as accurate as any other (with the highest Shot Accuracy, exactly
            on target about half the time). Shots at an empty net are not affected. Found by the NHL94 Match Viewer project.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'goaliePullFix',
          onOff('goaliePullFix'),
          <>
            In the last minute of the third period the computer pulls its goalie for an extra attacker, but only when it
            is exactly two goals behind, never when one goal down, which looks like a slip by the game's makers. With
            this on it pulls the goalie when one or two goals behind, as a real coach would. This changes how the computer
            plays late in close games. While its goalie is out, the computer's shots within range go exactly where
            they are aimed, as anyone's do with the goalie pulled, unless the pulled-goalie sniping fix is on too.
            Found by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'blindRingFix',
          onOff('blindRingFix'),
          <>
            An option, a matter of taste. When a goalie drops into the butterfly or makes some kick saves, their stick
            moves aside, leaving a small blind spot just past their blade where a flat puck touches neither their stick nor
            their body and slides through their legs. With this on, their body stops such a puck as it would anywhere else.
            A small change: only a few five-hole goals go in this way. From the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'awarenessFix',
          onOff('awarenessFix'),
          <>
            Among the recommended fixes. How often a computer skater rethinks what to do is set by their awareness.
            Computer skaters use Offensive Awareness when their team has the puck and Defensive when it does not, but
            in the original game computer wingers and centres use Defensive on offence too. Whether that was meant is
            not known. With this on they use Offensive, like the others. A small change: for most players the
            difference is a tiny fraction of a second. Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'centreDefenceFix',
          onOff('centreDefenceFix'),
          <>
            A computer centre defending outside their own zone is meant to stand between the puck and their net. In the
            original game, at one end of the rink they go the wrong way: they drop back as the puck goes up the ice and
            come out to meet it as it nears their blue line. Teams change ends each period, so each team has it every
            other period. With this on they cover the right spot at both ends. Found by chaos. Tested in the game by the
            NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'goalieTurnFix',
          onOff('goalieTurnFix'),
          <>
            A computer goalie turning to follow the puck is meant never to turn round through their own net. At the
            bottom net the original game misses one case, so when the puck goes right to left behind their goal line they
            turn the long way, facing into their net for a moment. With this on they turn the short way, as the top
            goalie does. Found by NOSE4Web and the NHL94 Match Viewer project. Tested in the game by the NHL94 Match
            Viewer project.
          </>,
        )}
        {hack(
          'goalieBladeFix',
          onOff('goalieBladeFix'),
          <>
            The bottom goalie's stick sits in a slightly different place from the top goalie's, so low shots get past
            them a little more often: about 3% more goals against a computer goalie. With this on, in their ready stance
            and glove saves their stick sits where the top goalie's does. Found by NOSE4Web and the NHL94 Match Viewer
            project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'shotScatterFix',
          onOff('shotScatterFix'),
          <>
            A shot that isn't perfect goes a random amount off target. For shots at the bottom net the original game
            halves part of that, so they miss a little less often, under 1% more goals. With this on both nets are
            the same. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'crowdFix',
          onOff('crowdFix'),
          <>
            An option. The game is meant to give skaters a crowd bonus (+2 Agility and +2 Speed, a boost chasing the
            puck, more reach for the goalie's body) only while the crowd meter is past its record, but in the original
            game it is on all the time. With this on it comes and goes with the meter, which is past its record about
            three quarters of the time, so skaters are a little slower in the quiet spells (about 5% off top speed).
            Found by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'skatersFix',
          onOff('skatersFix'),
          <>
            The game means every team to have at least three skaters, but with several players in the box it can lose a
            substitute, leaving a team with two skaters, or even one. With this on a team always has the skaters it
            should. It matters most with fighting on. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'benchHopFix',
          onOff('benchHopFix'),
          <>
            Among the recommended fixes. With line changes on, the original game can freeze for good if a penalty is called just as a player of that
            team hops over the boards. It is very rare. With this on play goes on as it should. Found by the NHL94 Match
            Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'starsCrashFix',
          onOff('starsCrashFix'),
          <>
            With the improved three stars (below, or a league ROM that has them), a tied game in which fewer than three
            players had a shot, a check or a point can crash the game at the Stars of the Game box. It is very rare. With
            this on the box shows three players instead; other games pick their stars as before. Found and tested in the
            game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'faceoffFreezeFix',
          onOff('faceoffFreezeFix'),
          <>
            Among the recommended fixes. Very rarely, a skater is left with part of a one-timer&apos;s animation. If that skater then takes a
            faceoff, the original game can freeze with the penalty or faceoff picture on screen. With this on the
            faceoff goes ahead as usual. Found and tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'matchupColourFix',
          onOff('matchupColourFix'),
          <>
            On the scouting report&apos;s matchup screen, a new picture can show for a moment in the last
            picture&apos;s colours, or half loaded. With this on, each picture appears whole, in its own colours. Found by
            Abdul Ahmad&apos;s NHL94Genesis project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'faceoffFadeFix',
          onOff('faceoffFadeFix'),
          <>
            After a whistle, the faceoff starts fading in before it is drawn, so for a moment the screen can show the last
            play or a rink with no players, and the camera slides while it fades in. With this on, the screen stays black a
            moment longer and fades in on the finished faceoff. Found by Abdul Ahmad&apos;s NHL94Genesis project. Tested
            in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'noSaveMemory',
          <>
            {onOff('noSaveMemory')}
            {noSaveOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            For cartridges without working save memory, as some cheap flash carts are. There the original game forgets a
            playoff after every game, Record Holders can crash, and User Records can fill the screen with garbage. With
            this on, a playoff goes on from game to game until the console is turned off or reset, choosing Record Holders
            does nothing (as choosing Player Cards already does on such a cartridge), and User Records stays Off. Records are still not kept. With working
            save memory, playoffs and records work as before. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'injuryBoxFix',
          onOff('injuryBoxFix'),
          <>
            In the original game, if the team at the top of the screen has its line change box open when the injury box
            comes up, closing it cuts off the end of the injury box. With this on, the line change box closes first, and
            that team picks its line at the faceoff. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'teamRecords',
          <>
            {onOff('teamRecords')}
            {teamRecordsOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            For ROMs with 30, 32 or 34 teams. The original game has room to save User Records for 28 teams, so in those ROMs
            games by the later teams can overwrite other teams&apos; and users&apos; records. With this on, the later teams
            get their own room in the save memory. The records of the first 28 teams and the user names stay where they
            are, so they are kept when you switch to the new ROM with the same save. Records that were already overwritten
            are not repaired. With 28 teams it changes nothing. slapshot67&apos;s 34-team ROMs and Adam Catalyst&apos;s
            2025 Edition also hide the player records: Game Setup&apos;s cards leave them out, and Player Cards shows
            another team&apos;s. With this on, both show them as the original game does. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'speedUp',
          onOff('speedUp'),
          <>
            The game slows down for a moment when it has too much to do in one step, and more often with the ROM bot. With
            this on, its busiest parts are replaced by faster ones that do the same things, so that happens much less often.
            Nothing else about play changes. It has 8 parts, and a part stays out where this ROM&apos;s code is not the
            original game&apos;s, such as with the crowd turned off. It needs 5 KB of room in the ROM. With the ROM bot
            playing, it cut the slow moments by about half or more. Tested in the game by the NHL94 Match Viewer project.
          </>,
          <>
            {state.choices.speedUp && (
              <p className="note">
                {speedParts.length === SPEED_UP_PIECES.length
                  ? 'All 8 parts are in this ROM.'
                  : `${speedParts.length} of 8 parts are in this ROM. Left out: ${SPEED_UP_PIECES.filter((_, i) => !speedParts.includes(i)).map((piece) => piece.title).join(', ')}.`}
              </p>
            )}
            {wanted.speedUp && (
              <p className="note">
                {SPEED_UP_CREDIT} <b>Please include this credit wherever you post the ROM.</b>
              </p>
            )}
          </>,
        )}
      </section>

      <section id="hacks-statistics">
        <h3>Statistics</h3>
        {hack(
          'stickShots',
          onOff('stickShots'),
          <>
            A hard low shot that the goalie knocks away with their stick is a save, but the original game does not count
            it as a shot on goal: only a catch or a save with their body counts. So shots along the ice go missing from
            the totals, more so for the team attacking down the screen. With this on, each such shot counts once as a
            shot on goal for the shooter and their team and against the goalie: about 2 more shots on goal a game. Only the statistics change; play, the crowd and everything else are as before. Found and
            built by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'bodychecks',
          <select aria-label={HACK_TITLES.bodychecks} disabled={unknown('bodychecks')} value={wanted.bodychecks} onChange={(e) => set({ bodychecks: e.target.value as Bodychecks })}>
            <option value="off">Off</option>
            {state.choices.bodychecks === 'earlier' && <option value="earlier">Keep this ROM's earlier version</option>}
            <option value="on">On</option>
          </select>,
          <>
            Counts each player's successful checks, and shows them in Player Stats as Chk, where penalty minutes
            were.
            {state.choices.bodychecks === 'earlier' && ' This ROM has an earlier version of the hack. On replaces it with the current one.'}
          </>,
        )}
        {hack(
          'plusMinus',
          <>
            {onOff('plusMinus')}
            {plusMinusOutdated(project.bytes) && putInCurrent}
          </>,
          "Keeps a plus-minus for every player. The game does not show it; it is there to be read out of a save state by a league that tracks statistics. smozROM's version, which ROMs made before 25 November 2026 have, lost the game's goals so far when an intermission showed a highlight of another game; this one keeps them.",
        )}
        {hack(
          'timeOnIce',
          onOff('timeOnIce'),
          "The game counts each player's time on ice but never shows it. This adds a Time On Ice page to Player Stats: press right past Penalty Minutes, and the players are sorted by their time on ice, each row showing goals, assists, points and the time, up to 99:59. Goalies' time shows too. The other pages are as before. The game keeps no time on ice for the playoffs; Extra stats in Playoff Stats adds it. With the giveaways, takeaways, blocked shots or fights pages on, Time On Ice comes after them. As McMarkis's SNES builds show it. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'giveaways',
          <>
            {onOff('giveaways')}
            {giveawaysOutdated(project.bytes) && putInCurrent}
          </>,
          "Counts each player's giveaways and takeaways, the way the NHL94 Match Viewer project counts them: the puck going from one team to the other with no whistle between. A takeaway goes to the skater who won the puck with a stick steal or a check that knocked the carrier down; any other loss, such as a pass picked off or a puck run into the other team's goalie, is a giveaway for the player who lost it. Goalies get no takeaways. A line change or a penalty before the loose puck is picked up does not move the count to the wrong player. Shots, faceoff wins, passes between teammates and dump-ins the other goalie collects are not counted, nor a puck picked up after the whistle, nor anything in highlights or a shootout. A pass at the net counts as a shot, not a giveaway, if the other team picks it up after it reaches the goalie or the goal line. Game Stats gets a new row at the end, Give/Takeaways, with each team's totals. Player Stats gets a page for each, after Penalty Minutes (or Checks For) and before Time On Ice, with the players sorted by giveaways (GV) or takeaways (TK). They are for the game being played; Extra stats in Playoff Stats adds them up over a playoff. The counts start again each game. On a 1 MB ROM it makes the ROM 2 MB. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'blockedShots',
          <>
            {onOff('blockedShots')}
            {blockedShotsOutdated(project.bytes) && putInCurrent}
          </>,
          "Counts each skater's blocked shots: a shot by the other team that hits their body. Not a goalie's save, a stick stopping the puck, or a shot off a teammate; nothing in highlights or a shootout. Player Stats gets a Blocked Shots page (BLK), after Giveaways and Takeaways and before Time On Ice (when those are on). Game Stats gets a Blocked Shots row with each team's total, but only with giveaways and takeaways off, as the table has room for one more row (with posts on, it shows either way). The counts start again each game. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'posts',
          onOff('posts'),
          "Counts each team's posts: shots that ring off the post or the crossbar. A post counts for the team of the last player to shoot, pass or lose the puck, so a shot that touches someone on the way still counts for the shooter's team. Nothing counts after the whistle, in highlights or in a shootout. The game already counts these as shots on goal, and still does. Game Stats gets a Posts row after Shots. With posts on, Game Stats also shows the Give/Takeaways and Blocked Shots rows together when both are on. The box-score QR code holds the posts too. League sites can read them from a save state. The counts start again each game. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'shotMap',
          <>
            {onOff('shotMap')}
            {shotMapOutdated(project.bytes) && putInCurrent}
          </>,
          'Adds Shot Map to the pause menu, and to the menu between periods and after the game. It shows where each shot was taken, on a rink where the visitors shoot to the left and the home team to the right: goals, saves, missed shots, and shots blocked by the body of a skater of the other team, as Blocked Shots counts them. Under the rink are each team\'s counts of its own shots (so its BLOCK is the other team\'s Blocked Shots). Left and Right step through the periods; in a pause, the period being played has its own view once it has a shot. A, B, C or Start goes back. A shot a teammate tips on the way, or a skater of the other team stops with their stick, stays a missed shot. A shot off the post shows as a save, as the game counts it as a shot on goal, so the shots match Game Stats, also with stick deflections counted as shots. Nothing counts after the whistle, in highlights or in a shootout. Each new game starts with an empty map. Tested in the game by the NHL94 Match Viewer project.',
        )}
        {hack(
          'boxScoreQr',
          <>
            {onOff('boxScoreQr')}
            {boxScoreQrOutdated(project.bytes) && putInCurrent}
          </>,
          "After the game, choose QR Code in the menu (the last item), or press C on Player Stats, to show the box score as a QR code. Scan it with a phone or take a screenshot, then open it on NOSE4Web's Box scores page. It holds the score, shots and goals by period, team stats, the scoring and penalty summaries and every player's stats, with giveaways, takeaways and blocked shots when those are on. Any button goes back. With bodycheck statistics on, it holds each player's checks and the checks they took instead of penalty minutes, which that option stops counting (the penalty summary still has every penalty). A game with very long summaries may not all fit: the Box scores page says what was left out. On a 1 MB ROM it makes the ROM 2 MB. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'boxScoreQrAfter',
          <select
            aria-label={HACK_TITLES.boxScoreQrAfter}
            disabled={unknown('boxScoreQrAfter') || !wanted.boxScoreQr}
            value={wanted.boxScoreQr && wanted.boxScoreQrAfter ? 'on' : 'off'}
            onChange={(e) => set({ boxScoreQrAfter: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          'With the box-score QR code on: the QR code comes up by itself after the three stars, before the end-of-game menu. A, B, C or Start on the controller that last used a menu goes on to the menu. Not after a Shootout mode game. Tested in the game by the NHL94 Match Viewer project.',
        )}
        {hack(
          'fightsPage',
          <select
            aria-label={HACK_TITLES.fightsPage}
            disabled={unknown('fightsPage') || (wanted.fighting === 'none' && !wanted.fightsPage)}
            value={wanted.fightsPage ? 'on' : 'off'}
            onChange={(e) => set({ fightsPage: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          'With fighting on: Player Stats gets a Fights page (FGT), with the players sorted by their fights this game. The count comes from the fighting majors in the Penalty Summary, so it is the same as what a league site reads there. It comes after Blocked Shots and before Time On Ice (when those are on). It is for the game being played; Extra stats in Playoff Stats adds the fights up over a playoff. If the Penalty Summary fills up (59 penalties), later fights are not counted. Tested in the game by the NHL94 Match Viewer project.',
        )}
        {hack(
          'playoffTotals',
          <select
            aria-label={HACK_TITLES.playoffTotals}
            disabled={unknown('playoffTotals') || (!playoffTotalsFit(wanted) && !wanted.playoffTotals)}
            value={wanted.playoffTotals ? 'on' : 'off'}
            onChange={(e) => set({ playoffTotals: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          'With giveaways, blocked shots, fights or time on ice on: Playoff Stats gets the same extra pages as Player Stats, added up over the whole playoff for your team. The totals are saved with the playoff, so Continue Playoffs carries on with them, and a new playoff starts at zero. If you play part of a playoff on a ROM without this option, the totals start again from the next game. Tested in the game by the NHL94 Match Viewer project.',
        )}
        {hack(
          'threeStars',
          <>
            <select aria-label={HACK_TITLES.threeStars} disabled={unknown('threeStars')} value={wanted.threeStars} onChange={(e) => set({ threeStars: e.target.value as ThreeStars })}>
              {(Object.keys(STAR_TEXTS) as ThreeStars[]).map((choice) => (
                <option key={choice} value={choice}>
                  {capital(STAR_TEXTS[choice])}
                </option>
              ))}
            </select>
            {threeStarsOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            The original game picks its three stars very simply. The improved way weighs goals, assists, shots and
            checks for skaters, and goals against, shots faced and shutouts for goalies. Choose it for how the ROM
            will mostly be played: skaters are given a little more with line changes on, when each plays less. Checks
            count only with Bodycheck statistics on. smozROM's version, which ROMs made before 25 November 2026 have,
            made a goalie first star nearly every game, and counted penalty minutes as checks with bodycheck
            statistics off; this one gives a shot faced the same weight as the SNES option. When a goal in the first overtime
            wins the game, its scorer is first star, as in the original game.
          </>,
        )}
        {hack(
          'intermissionReport',
          <>
            {onOff('intermissionReport')}
            {intermissionReportOutdated(project.bytes) && putInCurrent}
          </>,
          "Between periods and at the end of the game, before the ticker and highlights, the ticker box shows up to three pages of facts about the game, the six that stand out most. They can be about scorers, a goalie who has stopped every shot, shots, the power play, faceoffs, hits, breakaways, one-timer and short-handed goals, passing and the score. The pages turn by themselves, about 3 seconds each. START skips the report, the ticker and the highlights, as in the ticker; the other buttons work the pause menu as usual. Not shown in a shootout. Match Viewer's earlier versions (28 November 2026) could get the period wrong, at the end of the game and between playoff overtimes, and showed four facts; the Put in the current version button brings the six. Since 14 December 2026 some facts are worded shorter so no line is cut off (\"outshoots\" in place of \"outshooting\"). Match Viewer's routine. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'cardStats',
          onOff('cardStats'),
          <>
            A skater's card in the pause menu's Player Cards also shows their penalty minutes (PIM) and checks this game,
            under their goals and assists. With <b>{HACK_TITLES.bodychecks}</b> it shows the checks only, as the game then
            keeps no penalty minutes. Goalies' cards are as before. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
      </section>

      <section id="hacks-ratings">
        <h3>Ratings</h3>
        {hack(
          'wideRatings',
          <select aria-label={HACK_TITLES.wideRatings} disabled={unknown('wideRatings')} value={wanted.wideRatings ? 'wide' : 'narrow'} onChange={(e) => set({ wideRatings: e.target.value === 'wide' })}>
            <option value="narrow">0 to 6, as the original game</option>
            <option value="wide">0 to 15</option>
          </select>,
          <>
            The original game rates each attribute from 0 to 6. This lets them run from 0 to 15, for finer
            differences between players, and brings overall rating formulas made for the new scale, which give more
            to the attributes that make or stop goals.
          </>,
        )}
        {hack(
          'baseWeight',
          <select aria-label={HACK_TITLES.baseWeight} disabled={unknown('baseWeight')} value={wanted.baseWeight} onChange={(e) => set({ baseWeight: Number(e.target.value) })}>
              {WEIGHT_BASES.map((base) => (
                <option key={base} value={base}>
                  {base} pounds{base === NO_HACKS.baseWeight ? ' (original)' : ''}
                </option>
              ))}
          </select>,
          <>
            A player's weight is one of sixteen steps of 8 pounds, counted up from this. Players have grown heavier
            over the years, so a ROM for another era starts the count elsewhere, to spread its players across the
            steps: from {wanted.baseWeight} to {wanted.baseWeight + 120} pounds as chosen. Give a season's year for
            the weight smozROM suggests for it.
          </>,
          <span className="by-year">
            or for the season of{' '}
            <input className="num" inputMode="numeric" aria-label="Season year" placeholder="year" value={year} onChange={(e) => setYear(e.target.value)} />{' '}
            <button disabled={suggested === null || unknown('baseWeight')} onClick={() => suggested !== null && set({ baseWeight: suggested })}>
              {suggested === null ? 'Use that season' : `Use ${suggested} pounds`}
            </button>
          </span>,
        )}
        {hack(
          'bonuses',
          <select aria-label={HACK_TITLES.bonuses} className="wide" disabled={unknown('bonuses')} value={wanted.bonuses} onChange={(e) => set({ bonuses: e.target.value as Bonuses })}>
            {(Object.keys(BONUS_TEXTS) as Bonuses[]).map((choice) => (
              <option
                key={choice}
                value={choice}
                disabled={suspect({ ...wanted, bonuses: choice })}
              >
                {capital(BONUS_TEXTS[choice])}
              </option>
            ))}
          </select>,
          <>
            Before each game, the game makes every player a little hot or cold: a small bonus or penalty on top of
            the ratings you set, which are not changed. It keeps two sets of these. One is used on the ice, where a
            player has a single bonus for all their attributes. The other is shown in Edit Lines, with a separate
            bonus for each attribute. The two do not agree, so in the original game Edit Lines misleads.
            <br />
            <b>With this choice, on the ice:</b> {BONUS_EFFECTS[wanted.bonuses].ice}
            <br />
            <b>In Edit Lines:</b> {BONUS_EFFECTS[wanted.bonuses].lines}
            <br />
            {BONUS_EFFECTS[wanted.bonuses].more} Whatever you choose, the announcer's pre-game ratings are not put right.
            {wanted.wideRatings && ' "Edit Lines matches players" is not offered with 0 to 15 ratings, where it looks not to work properly.'}
          </>,
        )}
        {hack(
          'hotColdRange',
          number('hotColdRange'),
          <>
            How hot or cold a player can be made before each game: anything from minus this number to one less than
            it, so the original 9 gives -9 to 8. A smaller number makes the swings smaller: 4 changes about half as
            many ratings in play as 9. At 2 or less hot and cold no longer changes how anyone plays, though Edit Lines
            and the player cards still show the small values; 0 makes them all 0. It goes with any of the hot and cold
            bonus choices above. From chaos's forum post. {stock('hotColdRange')} Tested in the game by the NHL94 Match
            Viewer project.
          </>,
        )}
        {hack(
          'clutchTime',
          onOff('clutchTime'),
          "An option, from a community idea: in the last 2:00 of the third period, with the score tied or within one goal, everyone on the ice, both teams and the goalies, plays half a rating point better at everything but Aggression, so the end of a close game is sharper. Not in overtime. A goal that opens a two-goal lead ends it at the next faceoff, and one that brings a game back within a goal starts it again there. Players already at the top of a rating gain nothing there. The 2:00 is the same at any period length, so with periods of 2:00 or shorter the whole third period is clutch time. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
        )}
      </section>

      <section id="hacks-rules">
        <h3>Rules</h3>
        {hack(
          'seasonTies',
          <>
            <select aria-label={HACK_TITLES.seasonTies} className="wide" disabled={unknown('seasonTies')} value={wanted.seasonTies} onChange={(e) => set({ seasonTies: e.target.value as SeasonTies })}>
              {(Object.keys(SEASON_TIES_TEXTS) as SeasonTies[]).map((value) => (
                <option key={value} value={value}>
                  {SEASON_TIES_TEXTS[value]}
                </option>
              ))}
            </select>
            {shootoutOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            In the original game a regular-season game still tied after its overtime ends in a tie, where a playoff
            game plays another overtime, and another, until someone scores. <b>Overtime until a goal</b> plays the
            regular season the same way: each overtime is as long as the regular season's (10:00 in the original
            game, or the time set by Extra period length with its own overtime), and ties are no more, though a game can
            run long. <b>A shootout after one
            overtime</b> settles it after the overtime instead, and <b>a shootout after period 3</b> straight after
            regulation, with no overtime. Either is played as the game's own Shootout mode plays one, five shooters a
            side and then a shooter each until one team is ahead; the winners get one goal more on the scoreboard, and
            the game ends as any other, saved in the records as an ordinary win. Playoffs always play overtime until a
            goal, as they did, and Shootout mode is as it was. Worked out by the NHL94 Match Viewer project. Tested in
            the game by the NHL94 Match Viewer project.
          </>,
          <OvertimeLengthLink />,
        )}
        {hack(
          'nhlShootout',
          onOff('nhlShootout'),
          "Today's NHL shootout: three rounds a side, then sudden death, where the game plays five. And, as in the NHL, it ends as soon as one team cannot catch up, such as 2-0 after two rounds, where the game itself always plays every round. For the season shootout and the main menu's Shootout mode alike. The shooters are chosen as before. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'shootoutInjuries',
          onOff('shootoutInjuries'),
          <>
            Only with a shootout for tied regular-season games on (above): a skater injured for the game, by a hit or
            in a fight (chaos's patch), takes no shot in it, and the next healthy player on the team's shootout list
            shoots in their place, even if they were picked on the shootout screen. An injury for the period is over by then. If
            all five are out, the listed players shoot as before. Shootout mode from the main menu is as it was.
            Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'threeOnThree',
          <select aria-label={HACK_TITLES.threeOnThree} className="wide" disabled={unknown('threeOnThree')} value={wanted.threeOnThree} onChange={(e) => set({ threeOnThree: e.target.value as ThreeOnThree })}>
            {(Object.keys(THREE_ON_THREE_TEXTS) as ThreeOnThree[]).map((choice) => (
              <option key={choice} value={choice}>
                {THREE_ON_THREE_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            <b>3 on 3</b>, as today's NHL plays overtime: each team has its goalie and its current line's LW, C and RD.
            A penalty gives the other team a skater more: 4 on 3, and 5 on 3 with a second penalty. When it ends the teams
            play 4 on 4 until the next whistle, then 3 on 3 again. <b>4 on 4</b>, as the NHL played it from 1999 to 2015:
            the LD plays too. A penalty makes it 4 on 3, and a second one 5 on 3; one on each team makes it 3 on 3. With
            either, the players come from whichever line is on, with line changes On or Off. Choose <b>in the regular
            season</b> to keep the playoffs 5 on 5, as the NHL does. The overtime's length is set as before. A team with
            three in the box plays two skaters, its C and LW, until one comes out, and the other team then has at most
            four; with the Short-handed lineup fix on it always has three. Worked out with the NHL94 Match Viewer
            project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fourthPeriodOvertime',
          number('fourthPeriodOvertime'),
          <>
            Lets one ROM play two kinds of regular-season game: the usual ones, and ones with a long overtime of their
            own, such as 99 minutes, as good as playing until someone scores, so a league that needs both no longer
            needs a separate ROM. The main menu's Period Length offers three of the game's four lengths, and this adds
            the fourth. Set that length and its menu text on the Game settings page (the original game's is 30
            seconds), for example 5:00 and "5 Min, 99 Min OT". A regular-season game played at it then gets this many
            seconds of overtime (5940 is 99 minutes), and ends at 0:00 if still tied; 0 turns the option off. Games at
            the other lengths keep the overtime set on the Game settings page, and playoff overtime is unchanged, as
            long as a period. With 99 minutes, the faceoff song cannot play in the first half of the overtime.
            McMarkis's "5 Minutes, 99 Min OT" patch, made for any length. Tested in the game by the NHL94 Match Viewer
            project.
          </>,
        )}
        {hack(
          'penaltySeconds',
          <>
            {number('penaltySeconds')} seconds in the box for each penalty minute
          </>,
          <>
            How long a penalty keeps a player in the box. Each penalty has its minutes (2 for a minor, 5 for a major,
            and so on, which you can change one by one under Rule messages on the Game settings page), and the game
            keeps the player off for that many minutes of the game clock. This sets how long each of those minutes
            is: at 60, as in the original game, a minute is a minute; at 30 every penalty lasts half as long. Now{' '}
            {penaltyLengths(wanted.penaltySeconds)}. It suits a league that plays short periods and wants penalties to
            match: with 10-minute periods, 30 makes a minor 1:00, the same share of a period as 2 minutes of 20. Only
            the time in the box changes: the penalty minutes in the statistics, which penalties are called, and a
            power-play goal letting a player out early are all as before. The time is counted on the game clock, as
            the period is. {stock('penaltySeconds')} Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'realTime',
          onOff('realTime'),
          <>
            The original game's clock runs two and a half times as fast as a real one, so that a 5-minute period takes
            2 minutes to play. This makes the game clock, the penalty clock and the penalty shot clock count true
            seconds. Periods then last as long as they say, so choose shorter ones on the Game settings page. A penalty
            shot's shooter then has 25 seconds, not about 10.
          </>,
        )}
        {hack(
          'delayedCalls',
          onOff('delayedCalls'),
          "Among the recommended fixes. In the original game, while one team has a penalty pending (the referee's arm up, play going on until it touches the puck), the other team cannot be called for anything: its checks, holds, hooks and pokes are never penalties until the whistle. With this on they can be. A foul by the team with the puck stops play at once, and both players go to the box, 4 on 4. Goalie interference was already called. The SNES game has no such rule. One of the NHL94 Match Viewer project's known bugs. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'bCheckPenaltiesOff',
          <select
            aria-label={HACK_TITLES.bCheckPenaltiesOff}
            className="wide"
            disabled={unknown('bCheckPenaltiesOff')}
            value={wanted.bCheckPenaltiesOff}
            onChange={(e) => set({ bCheckPenaltiesOff: e.target.value as BCheckPenaltiesOff })}
          >
            {(Object.keys(BCHECK_TEXTS) as BCheckPenaltiesOff[])
              .filter((choice) => choice !== 'forum' || state.choices.bCheckPenaltiesOff === 'forum')
              .map((choice) => (
                <option key={choice} value={choice}>
                  {BCHECK_TEXTS[choice]}
                </option>
              ))}
          </select>,
          <>
            With penalties off, the original game lets your B-check trip a player only after an extra roll of your
            Checking against their Agility, so many miss; with penalties on there is no such roll. <b>As with penalties on</b>{' '}
            drops the roll, so B-checks trip the same either way. It changes nothing with penalties on, as leagues play.
            A forum post (CoachMac) does this in a way that also gives the computer's B-checks that roll with penalties
            on, so about 3 in 4 of them miss; NOSE4Web's version does not (worked out by the NHL94 Match Viewer
            project). A ROM with the forum's version shows it as such, and can be set back. Tested in the game by the
            NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'referees',
          <select aria-label={HACK_TITLES.referees} className="wide" disabled={unknown('referees')} value={wanted.referees} onChange={(e) => set({ referees: e.target.value as Referees })}>
            {(Object.keys(REFEREE_TEXTS) as Referees[]).map((choice) => (
              <option key={choice} value={choice}>
                {REFEREE_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            How often the referee calls the penalties that are their judgement: holding, hooking, tripping, charging,
            roughing and goalie interference. A player's Aggression still counts as before, for people's players and
            the computer's alike. Offsides, icing and the other calls are unchanged, and so is goalie interference on
            EVO v0.4, which has its own goalie interference rule. Tested in the game by the NHL94 Match Viewer
            project.
          </>,
        )}
        {hack(
          'evenUpCalls',
          onOff('evenUpCalls'),
          'An option, a matter of taste: the referee evens things up. After two or more penalties in a row against one team, that team is called about a third less often and the other team about half again as often, until the other team gets a penalty. A minor and its misconduct count as one call, and a fight or matching penalties end the run. It changes holding, hooking, tripping, charging and roughing, not goalie interference. Works with the referee strictness setting. Tested in the game by the NHL94 Match Viewer project.',
        )}
        {hack(
          'noIcing',
          onOff('noIcing'),
          "Icing is never called: a puck shot from a team's own half and over the goal line plays on, and the goalie plays it as any loose puck. Some leagues play 2 on 2 this way. From TheTome's forum post, made a little more cleanly here; a ROM with the post's version is recognised. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'hybridIcing',
          onOff('hybridIcing'),
          <>
            An option, the icing rule the NHL has played since 2013. The original game plays the older touch icing: after
            the puck crosses the goal line, icing is called if a defender touches it first and waved off if an attacker
            does, which can mean a race into the end boards. With this on it is decided as the puck crosses: if the
            defending team's nearest skater is as near as or nearer to the end-zone faceoff dots than the icing team's
            nearest, icing is called there and then; if an attacker is nearer, it is waved off and play goes on. Goalies
            do not count, and it goes by distance alone, not by how fast each player is going. Everything else is as
            before: a team short-handed never ices, and a puck that crosses within the width of the crease is not
            icing. Has no effect with No icing on. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'shootoutSc1',
          onOff('shootoutSc1'),
          <>
            The shootout's starting list of shooters comes from each team's NLC line in the original game (the line that
            plays with line changes Off). With this on it comes from Sc1, in every shootout: the main menu's Shootout and the ones that settle tied games. It is the
            ROM's Sc1, as set on a team's page, not lines changed in the game's own Edit Lines. The Shootout's shooter
            screen can still change the list. Worked out with the NHL94 Match Viewer project. Tested in the game by the
            NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'playoffsRound2',
          onOff('playoffsRound2'),
          <>
            New playoffs start in round 2, with 8 teams, for a league too small for 16. Each playoff draw then needs its 8
            teams twice, side by side: on the Game settings page, under Playoff draws, <b>Fill the draws for round 2</b>{' '}
            does that from the league's teams, at random, so every team is in at least one draw. The game calls the first
            round the Quarterfinals. The playoff tree's earlier page shows each team twice in round 1, with no scores.
            Finish any playoffs under way first: once the draws are changed, they carry on with other teams. Worked out with the NHL94 Match Viewer project. Tested in the game by
            the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'practiceMode',
          <>
            {onOff('practiceMode')}
            {practiceOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            Adds Practice to the Play Mode list on the Game Setup screen. It works like the shootout, but the home team
            shoots every time, each shooter in turn, and it never ends. Choose One - Home to shoot against the computer's
            goalie, One - Visitor to play goal (you control the goalie whatever the Goalies setting), or Two - Head to
            Head for a shooter and a goalie. Before the first shot, Shootout SetUp picks the shooters and goalies. To stop,
            pause and choose End Practice. Nothing is saved to the records. Tested in the game by the NHL94 Match Viewer
            project.
          </>,
        )}
        {hack(
          'romBot',
          <select aria-label={HACK_TITLES.romBot} disabled={unknown('romBot')} value={wanted.romBot} onChange={(e) => set({ romBot: e.target.value as RomBot })}>
            {(Object.keys(ROM_BOT_TEXTS) as RomBot[]).filter((choice) => choice !== 'original' || wanted.romBotLine).map((choice) => (
              <option key={choice} value={choice}>
                {ROM_BOT_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            In a one-player game, a much better opponent takes the computer's team. With the puck, it follows goals scored
            by people in recorded games. Every level is the same bot with the same players and ratings; the easier ones
            react later and take control of their goalie less often. Against the game's own computer, the bot wins by about
            5 goals a game on <b>Expert</b>, a little over 3 on <b>Hard</b> and <b>Medium</b>, and just under 1 on <b>Easy</b>. Set Goalies to Manual Control: the bot can
            only play its own goalie that way, and it is much weaker without. The Game settings page can make Game Setup
            start on Manual Control. The bot also plays in the shootout and in Practice, and with fighting on it fights
            back. The game slows down for a moment somewhat more often with it; the Speed-up, under Fixes, makes that
            rarer. It needs 38 KB of room in the ROM. A 2 MB league ROM may not have that much with fighting, the box-score
            QR code or many other options on. Tested in the game by the NHL94 Match Viewer project.
            {romBotOutdated(project.bytes) && ' If the current bot does not fit in this ROM, the earlier one stays.'}
            {romBotOutdated(project.bytes) && putInCurrent}
          </>,
          wanted.romBot !== 'off' && (
            <p className="note">
              {ROM_BOT_CREDIT} <b>Please include this credit wherever you post the ROM.</b>
            </p>
          ),
        )}
        {hack(
          'romBotLine',
          <select
            aria-label={HACK_TITLES.romBotLine}
            disabled={unknown('romBotLine') || (!wanted.romBotLine && (wanted.romBot === 'off' || !romBotLineOffered(project.bytes)))}
            value={wanted.romBotLine ? 'on' : 'off'}
            onChange={(e) => set({ romBotLine: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With the ROM bot on: Game Setup's last line is Difficulty, with Expert, Original, Easy, Medium and Hard. Original
            is the game's own computer opponent. Players choose before each game, so one ROM has every level. The level you
            choose above is the one the line starts on when the game is turned on, and with this on you can choose Original
            there too. Without it, the bot always plays at the level above. It works with the Fighting line and with
            Practice.
            {!unknown('romBotLine') && !romBotLineOffered(project.bytes) && " This ROM's Game Setup menu has been changed, so the line can't go into it."}
          </>,
        )}
        {ownBot && (
          <p className="note">
            {ROM_BOT_CREDIT} <b>Please include this credit wherever you post the ROM.</b>
          </p>
        )}
      </section>

      <section id="hacks-fighting">
        <h3>Fighting</h3>
        {ownBot && <p className="note">{fightBlocked(project.bytes)}</p>}
        {hack(
          'fighting',
          <select aria-label={HACK_TITLES.fighting} className="wide" disabled={unknown('fighting') || (ownBot && wanted.fighting === 'none')} value={wanted.fighting} onChange={(e) => set({ fighting: e.target.value as FightChoice })}>
            {(Object.keys(FIGHT_TEXTS) as FightChoice[]).map((choice) => (
              <option key={choice} value={choice}>
                {FIGHT_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            chaos's fighting patch (version 1.01), which brings NHLPA '93's fights into the game: after enough hard
            checks, two players with high enough fighting ratings may drop the gloves, and both are given fighting
            majors. The main menu gets a <b>Fighting</b> line, Off, On or On - Arcade Mode (more fights), whose
            starting choice is set here; the roster screens show each player's fighting rating from 0 to 100. How fights
            start and are won is in chaos's forum post, "How fighting works in the NHL94 fighting patch". Fighting
            uses the fighting half of the H/F column, which a league sets on the team pages: in the original game only
            a few players rate high enough to start a fight. The ROM grows to 3 MB; Genesis Plus GX, which the leagues
            use, plays it, and saved records still work. It goes into league ROMs too: the main menu keeps the
            league's own captions, choices, teams offered and period lengths, with the Fighting line added. It works
            with head bleeding on or off. Made by chaos with McMarkis and AbdulBCRT, from github.com/Chaos81/nhl94-patches
            under the MIT licence; its title screen, credits and fighting ratings are left out. Tested in the game by
            the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightBannerFix',
          <select
            aria-label={HACK_TITLES.fightBannerFix}
            disabled={unknown('fightBannerFix') || (wanted.fighting === 'none' && !wanted.fightBannerFix)}
            value={wanted.fightBannerFix ? 'on' : 'off'}
            onChange={(e) => set({ fightBannerFix: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With fighting on: when a fight starts during the referee's call (an offside, a goal), the referee's window
            later closes over the banner with the fighters' names and cuts its left end off. With this on, the
            referee's window closes as the fight starts. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightSeconds',
          <>
            {number('fightSeconds')} seconds in the box for each fighter ({wanted.fightSeconds === 0 ? 'off' : clockTime(wanted.fightSeconds)})
          </>,
          <>
            An option for leagues that play with fighting (chaos's patch, above): how long a fight keeps each fighter in
            the box, in seconds of the game clock, in place of what its five minutes and Penalty time (under Rules)
            would give. 0 is off, as the original game: a fight is a 5-minute major like any other. Only the time in the box
            changes: the fight still counts as 5 penalty minutes in the statistics, and there is still no power play, as
            both fighters get the same time. An instigator's extra minor is as before. Tested
            in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightsFour',
          <select
            aria-label={HACK_TITLES.fightsFour}
            disabled={unknown('fightsFour') || (wanted.fighting === 'none' && !wanted.fightsFour)}
            value={wanted.fightsFour ? 'on' : 'off'}
            onChange={(e) => set({ fightsFour: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With fighting on: what a fight leaves on the ice, however long its penalty is. Off: each fighter's team puts
            in a substitute and play stays 5 on 5. On: neither team does, so play is 4 on 4 until the two come out of the
            box. Either way a player hurt in the fight is out for the game (with this on, a substitute comes out of the
            box for them), and an instigator penalty leaves that team one more skater short. With this on, a power-play
            goal lets out the player with the least time left, so it ends a minor before a fighter's longer penalty.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightMomentum',
          <select
            aria-label={HACK_TITLES.fightMomentum}
            disabled={unknown('fightMomentum') || (wanted.fighting === 'none' && !wanted.fightMomentum)}
            value={wanted.fightMomentum ? 'on' : 'off'}
            onChange={(e) => set({ fightMomentum: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With fighting on: the team whose player wins a fight gets a lift, +2 Agility and +2 Speed for its skaters
            (not the goalie) for 90 seconds of play, on top of any crowd boost. The 90 seconds run only while the clock
            does, and carry over an intermission; another fight gives the lift to its winner's team and starts them
            again. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightOnce',
          <select
            aria-label={HACK_TITLES.fightOnce}
            disabled={unknown('fightOnce') || (wanted.fighting === 'none' && !wanted.fightOnce)}
            value={wanted.fightOnce ? 'on' : 'off'}
            onChange={(e) => set({ fightOnce: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With fighting on: a player who has fought cannot fight again that game. A hard hit with that player stays a hit.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightLimit',
          <>
            Out for the game after {number('fightLimit')} fights ({wanted.fightLimit === 0 ? 'off' : 'won, lost or drawn'})
            {fightLimitOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            With fighting on: a player who has had this many fights in a game, won, lost or drawn, is out for the rest of it, as
            for a game misconduct. They stay in the box for the rest of the game, as a player hurt in a fight does. A
            penalty they get then does not leave their team short. They also get 10 penalty minutes, a game
            misconduct's. If a team has no one else left to play, the game sends one of
            them out, as it does with players in the box. 0 is no limit. With one fight a game on, no one
            fights twice, so a limit of 2 or more never comes. Since 7 December 2026 the Penalty Summary also lists it,
            as a 10-minute Game Misconduct, and it counts as one of the team's penalties. NOSE4Web's versions before
            9 December 2026 did not count a fight with no winner. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightMisconduct',
          <select
            aria-label={HACK_TITLES.fightMisconduct}
            disabled={unknown('fightMisconduct') || ((wanted.fighting === 'none' || wanted.fightsFour) && wanted.fightMisconduct === 0)}
            value={wanted.fightMisconduct}
            onChange={(e) => set({ fightMisconduct: Number(e.target.value) })}
          >
            <option value={0}>Off</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                From a player's {['1st', '2nd', '3rd', '4th', '5th'][n - 1]} fight
              </option>
            ))}
          </select>,
          <>
            With fighting on: from this fight of a game on, each fight, won, lost or drawn, also gives the player a
            10-minute misconduct.
            They sit in the box for their fighting major and 10 minutes more, and their team is not short for any of
            it. They come back at the first line change after that. They get 10 more penalty minutes, and the Penalty
            Summary lists a 10-minute Misconduct. A fight that puts a player out for the game (Fight limit) gives a
            Game Misconduct as well. A player gets one misconduct a fight at most, also with Instigator
            misconducts. Penalty time, under Rules, sets how long these 10 minutes last too. Not with Fights 4 on 4, where the fighters'
            majors do not offset. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'lateCheckFights',
          <>
            <select
              aria-label={HACK_TITLES.lateCheckFights}
              disabled={unknown('lateCheckFights') || (wanted.fighting === 'none' && !wanted.lateCheckFights)}
              value={wanted.lateCheckFights ? 'on' : 'off'}
              onChange={(e) => set({ lateCheckFights: e.target.value === 'on' })}
            >
              <option value="off">Off</option>
              <option value="on">On</option>
            </select>
            {lateCheckFightsOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            With fighting on: a player who checks the same opponent twice after a whistle starts a fight with them. The
            game allows about 3 seconds after the whistle, so the second check has to come quickly. Both get fighting
            majors, and an instigator minor may be given as in any fight. Not after the final whistle, in overtime,
            shootouts or penalty shots, and never with a goalie or a player already given a penalty (the next option
            changes that last one). Since 7 December 2026, also never with an injured player or one skating to the bench or
            the box. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'latePenalty',
          <select
            aria-label={HACK_TITLES.latePenalty}
            disabled={unknown('latePenalty') || (!wanted.lateCheckFights && !wanted.latePenalty)}
            value={wanted.latePenalty ? 'on' : 'off'}
            onChange={(e) => set({ latePenalty: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            Needs Late checks start fights. The two late checks can also start a fight with a player who has a penalty
            coming, for injuring someone for example. That player skates to the box once, then both penalties are called
            and both count in their minutes. Someone from the bench serves the penalty they had coming, so the team plays
            short. With Instigator minutes to the fighter on, someone from the bench serves the instigator penalty too, in
            every fight.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'instigator',
          <select
            aria-label={HACK_TITLES.instigator}
            className="wide"
            disabled={unknown('instigator') || (wanted.fighting === 'none' && wanted.instigator === 'every')}
            value={wanted.instigator}
            onChange={(e) => set({ instigator: e.target.value as Instigator })}
          >
            {(Object.keys(INSTIGATOR_TEXTS) as Instigator[]).map((choice) => (
              <option key={choice} value={choice}>
                {INSTIGATOR_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            With fighting on: which fights may give an instigator minor, to a teammate of the player who started it.
            Sometimes: about 1 fight in 4, as in the fighting patch, so most fights give only the two majors. Always after the whistle: every fight from a late check gives one, as
            long as a teammate on the ice can take it. With many such fights, a team runs short of skaters sooner. The
            fighting majors are as before. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'instigatorPims',
          <select
            aria-label={HACK_TITLES.instigatorPims}
            disabled={unknown('instigatorPims') || (wanted.fighting === 'none' && !wanted.instigatorPims)}
            value={wanted.instigatorPims ? 'on' : 'off'}
            onChange={(e) => set({ instigatorPims: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With fighting on: the instigator penalty is called on a teammate of the player who started the fight, who
            serves it, so the teammate gets its penalty minutes. With this on, the minutes, and the penalty summary
            line, go to the player who started the fight. The teammate still serves it (someone from the bench does with
            Late checks can fight a penalized player on), and their team still plays short.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'instigatorMisconduct',
          <select
            aria-label={HACK_TITLES.instigatorMisconduct}
            disabled={
              unknown('instigatorMisconduct') ||
              ((wanted.fighting === 'none' || wanted.fightsFour || !wanted.instigatorPims) && !wanted.instigatorMisconduct)
            }
            value={wanted.instigatorMisconduct ? 'on' : 'off'}
            onChange={(e) => set({ instigatorMisconduct: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With fighting and Instigator minutes to the fighter on: the player who started the fight also gets a
            10-minute misconduct: 2 + 5 + 10 penalty minutes in all. They sit in the box for their fighting major and 10 minutes
            more, and their team is not short for the 10. A player who starts a second fight in a game also gets a game
            misconduct and is out for the rest of it, as with Fight limit. Not with Fights 4 on 4. Tested in the game
            by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightInjuries',
          <select
            aria-label={HACK_TITLES.fightInjuries}
            className="wide"
            disabled={unknown('fightInjuries') || (wanted.fighting === 'none' && wanted.fightInjuries === 'patch')}
            value={wanted.fightInjuries}
            onChange={(e) => set({ fightInjuries: e.target.value as FightInjuries })}
          >
            {(Object.keys(FIGHT_INJURY_TEXTS) as FightInjuries[]).map((choice) => (
              <option key={choice} value={choice}>
                {FIGHT_INJURY_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            With fighting on: how often the loser of a fight is hurt and out for the game. In the fighting patch it
            depends on the winner's Checking: about 27% of fights at a rating of 3, and 52% at 6 (more in Arcade Mode).
            Half as often is close to NHLPA '93, where the fights come from. Injuries from hits are set by Injuries, under
            Energy and injury risk. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'injuredFightFix',
          <select
            aria-label={HACK_TITLES.injuredFightFix}
            disabled={unknown('injuredFightFix') || (!injuredFightFixOffered(project.bytes) && !wanted.injuredFightFix)}
            value={wanted.injuredFightFix ? 'on' : 'off'}
            onChange={(e) => set({ injuredFightFix: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            Only for ROMs whose fighting was put in with chaos's own fighting tool, set so fights can start after the
            whistle (as the GLHL's). Such a fight could start with a player lying injured, when another fight held up
            their replacement. With this on, a fight after the whistle never starts with an injured player, or one skating
            to the bench or the box. Fights during play are as before. Tested in the game by the NHL94 Match Viewer
            project.
          </>,
        )}
        {hack(
          'fightNoKnockback',
          <select
            aria-label={HACK_TITLES.fightNoKnockback}
            disabled={unknown('fightNoKnockback') || (wanted.fighting === 'none' && !wanted.fightNoKnockback)}
            value={wanted.fightNoKnockback ? 'on' : 'off'}
            onChange={(e) => set({ fightNoKnockback: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            With fighting on: every punch that lands pushes the fighter hit back, so fights go hit, back off, close in,
            hit. With this on, the fighter hit flinches in place and the two stay close. The crowd still reacts. Tested in
            the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightCharge',
          <>
            <select
              aria-label={HACK_TITLES.fightCharge}
              disabled={unknown('fightCharge') || (wanted.fighting === 'none' && !wanted.fightCharge)}
              value={wanted.fightCharge ? 'on' : 'off'}
              onChange={(e) => set({ fightCharge: e.target.value === 'on' })}
            >
              <option value="off">Off</option>
              <option value="on">On</option>
            </select>
            {fightChargeOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            With fighting on: hold C to wind up the high punch. The fighter holds their fist back until C is let go or
            the fight ends. Let go after half a second or more and the punch, if it lands, counts double: it takes 2 off
            the other fighter's strength, not 1. Let go sooner and it is the usual punch, and a tap of C is the usual
            punch too. Getting hit while winding up cancels the charge. Press C while the fighter is still finishing a
            move or taking a hit and keep holding, and the wind-up starts as soon as they are free. The computer winds up about 1 high punch in 4. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'fightGrabPunch',
          <>
            <select
              aria-label={HACK_TITLES.fightGrabPunch}
              disabled={unknown('fightGrabPunch') || (wanted.fighting === 'none' && !wanted.fightGrabPunch)}
              value={wanted.fightGrabPunch ? 'on' : 'off'}
              onChange={(e) => set({ fightGrabPunch: e.target.value === 'on' })}
            >
              <option value="off">Off</option>
              <option value="on">On</option>
            </select>
            {fightGrabOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            With fighting on: a grab (A) holds the other fighter for about half a second, but neither can punch, so a
            grab only stalls. With this on, the fighter grabbing can press C for a high punch or B for a low one while
            they hold. It comes at once, with no wind-up, and the fighter held cannot answer it. It counts as a usual
            punch, never a charged one. The computer punches out of about one grab in three. It also stops the fighter held
            from grabbing back, which in the original fighting turned most grabs into both fighters holding each other.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
      </section>

      <section id="hacks-energy">
        <h3>Energy and injury risk</h3>
        {hack('stamina', onOff('stamina'), 'With line changes on, players on the ice do not tire, so lines need changing only when you want to. The computer then never changes its lines.')}
        {hack(
          'energyDrain',
          number('energyDrain'),
          <>
            How fast a player tires on the ice with line changes on. A larger number tires them sooner and makes for more
            line changes. {stock('energyDrain')} Keep it at 16 or more: below that a player with high endurance gains
            energy instead of losing it, and after a minute or two a fast skater drops to the slowest speed there is.
            For no tiring from skating at all, use Skating costs no
            energy, below.
          </>,
        )}
        {hack(
          'energyRecovery',
          number('energyRecovery'),
          <>How fast a player gets their energy back on the bench. A larger number rests them sooner. {stock('energyRecovery')}</>,
        )}
        {hack(
          'noSkatingDrain',
          onOff('noSkatingDrain'),
          <>
            With line changes on, skating costs no energy. Players then tire only from what else costs it: hits and holds
            (Energy lost when knocked down, below) and speed bursts (the next setting), and they rest on the bench as usual.
            With speed bursts set to cost nothing too, only hits tire a player. Unlike Unlimited stamina, which stops
            every loss, hits still count. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'burstEnergy',
          number('burstEnergy'),
          <>
            The energy a C-button speed burst costs with line changes on, out of 4096 for a fresh player; 0 for none.
            {' '}{stock('burstEnergy')} Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'hitEnergy',
          number('hitEnergy'),
          <>
            An option, from a community idea: a skater knocked down by a check or a poke check loses this much energy, so
            they are slower, shoot softer and lose puck battles more until they rest on the bench. 0 is the original game,
            where a hit costs the skater nothing. Only with line changes On, where energy counts at all. Full energy is{' '}
            {FULL_ENERGY} units. {energyShare(wanted.hitEnergy)}. Recommended: {RECOMMENDED_HIT_ENERGY} (5%), what a burst
            of speed costs, or about 25 seconds of skating: the most-hit players tire noticeably and the computer changes
            lines a little more often, while the average skater is hardly touched. Half as much is too little to
            notice. Up to 4096, all of a skater's energy, for a league that wants hits to wear players down. For energy
            lost only to hits, the button below turns on Skating costs no energy, makes a speed burst cost nothing, and
            sets a knockdown to {HITS_ONLY.hitEnergy} (a third) and a hold to {HITS_ONLY.holdEnergy}: three knockdowns
            then empty a skater, each one taking about an eighth off an average skater's top speed, and they get it back
            on the bench as usual, in about 7 minutes of game time from empty. At no energy every skater is as slow as
            the slowest, and their shots and checks are weaker too. A knockdown by a puck, a bump that does not knock them
            down, or a hit after the whistle costs nothing. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
          <button type="button" disabled={unknown('hitEnergy') || wanted.hitEnergy === RECOMMENDED_HIT_ENERGY} onClick={() => set({ hitEnergy: RECOMMENDED_HIT_ENERGY })}>
            Use the recommended {RECOMMENDED_HIT_ENERGY}
          </button>,
        )}
        <p>
          <button
            type="button"
            disabled={(Object.keys(HITS_ONLY) as (keyof typeof HITS_ONLY)[]).some((key) => unknown(key)) || (Object.keys(HITS_ONLY) as (keyof typeof HITS_ONLY)[]).every((key) => wanted[key] === HITS_ONLY[key])}
            onClick={() => set(HITS_ONLY)}
          >
            Energy from hits only
          </button>{' '}
          <span className="note">
            Skating and speed bursts cost nothing; a knockdown costs {HITS_ONLY.hitEnergy} and a hold {HITS_ONLY.holdEnergy}. Compared with the original game: as many line changes and the average skater as fresh, but about a third more knockdowns, and more than one skater a game worn right out, whom the computer often leaves on the ice for up to about four minutes of game time. Tested in the game by the NHL94 Match Viewer project.
          </span>
        </p>
        <HitsTable
          knockdown={wanted.hitEnergy}
          hold={wanted.holdEnergy}
          disabled={unknown('hitEnergy') || unknown('holdEnergy')}
          onUse={(knockdown, hold) => set({ hitEnergy: knockdown, holdEnergy: hold })}
        />
        {hack(
          'holdEnergy',
          number('holdEnergy'),
          <>
            A skater caught by a hold or hook (A without the puck) loses this much energy, once each time it catches them in play.{' '}
            {energyShare(wanted.holdEnergy)}. Recommended: {RECOMMENDED_HOLD_ENERGY} (2.5%), half a knockdown's. Only with line
            changes On.
          </>,
          <button type="button" disabled={unknown('holdEnergy') || wanted.holdEnergy === RECOMMENDED_HOLD_ENERGY} onClick={() => set({ holdEnergy: RECOMMENDED_HOLD_ENERGY })}>
            Use the recommended {RECOMMENDED_HOLD_ENERGY}
          </button>,
        )}
        {hack(
          'injuries',
          <select aria-label={HACK_TITLES.injuries} className="wide" disabled={unknown('injuries')} value={wanted.injuries} onChange={(e) => set({ injuries: e.target.value as Injuries })}>
            {(Object.keys(INJURY_TEXTS) as Injuries[]).map((choice) => (
              <option key={choice} value={choice}>
                {INJURY_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            In the original game a hard hit can injure the player knocked down, for the rest of the period or, when the
            checker has a high Fighting rating, the rest of the game. With <b>never</b> a hit is only a fall, and
            Head bleeding (under Looks and sound) then never shows. With <b>the penalty, but no injury</b> the hit is still called,
            but there is no injury box: the player lies down for about ten seconds and then skates on. <b>Every injury
            for the period</b> and <b>for the game</b> make every injury last that long, whoever made the hit. With <b>a long fall instead</b> a
            hit that would injure has the player go down and stay down about 5 seconds, where an ordinary fall lasts
            under 2, then get up and play on: no injury, no injury box and no penalty, and they cannot be knocked down
            again while they lie there. It does not go with head bleeding, which would never show. From chaos's forum
            post, with the period, penalty and long-fall choices worked out by the NHL94 Match Viewer project. Tested
            in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'injuryNames',
          onOff('injuryNames'),
          <>
            A hit that injures is always called Roughing. With this on it is called by one of four names, picked at random:
            Roughing, Elbowing, Kneeing or Boarding. The Penalty Summary shows the same name. The minutes are those of the
            first Roughing under Rule messages on the Game settings page, and if you rename that Roughing, your name is
            used in its place. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'injuryBonus',
          number('injuryBonus'),
          <>
            An option, from the same community idea as Energy lost when knocked down: each knockdown a skater takes makes a later injury a little
            more likely, and half of it wears off at each intermission. 0 is the original game. Only the few hits that can
            injure in the original game are affected (a puck carrier knocked onto their back while facing straight up or down
            the ice, with the clock running), so injuries stay rare. On such a hit, each knockdown the skater has taken
            this game, this one included, adds this many chances in 160 of an injury, up to the most below.
            Recommended: {RECOMMENDED_INJURY_BONUS} a knockdown, at most {RECOMMENDED_INJURY_CAP}: about 27% more
            injuries a game, with the skaters knocked down most about 1.3 times as likely to be hurt; 10 and 50 come
            to about 54% more and 1.7 times, and 2 and 10 are too little to notice.
            Knockdowns in play are counted, with line changes on or off; those after the whistle are not. Worked out by
            the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
          <button
            type="button"
            disabled={unknown('injuryBonus') || (wanted.injuryBonus === RECOMMENDED_INJURY_BONUS && wanted.injuryCap === RECOMMENDED_INJURY_CAP)}
            onClick={() => set({ injuryBonus: RECOMMENDED_INJURY_BONUS, injuryCap: RECOMMENDED_INJURY_CAP })}
          >
            Use the recommended {RECOMMENDED_INJURY_BONUS} and {RECOMMENDED_INJURY_CAP}
          </button>,
        )}
        {hack(
          'injuryCap',
          number('injuryCap'),
          <>
            The most the knockdowns can add to a hit's chance of injury, however many the skater has taken: at {wanted.injuryCap}, about{' '}
            {Math.round((wanted.injuryCap / 160) * 100)} in 100 more on a hit that can injure. Used only when the risk above
            is more than 0.
          </>,
        )}
      </section>

      <section id="hacks-goalies">
        <h3>Goalies</h3>
        {hack(
          'goalieHold',
          <>{number('goalieHold', 60)} seconds</>,
          <>
            How long a goalie may hold the puck before the whistle. The original game allows {holdSeconds(NO_HACKS.goalieHold)}{' '}
            seconds. Put 0 for no whistle at all; a goalie the game controls still gives the puck up by themselves.
          </>,
        )}
        {hack(
          'diveHold',
          <>{number('diveHold', 60)} seconds</>,
          <>
            How long a goalie who catches the puck in a dive may hold it after they get up, before the whistle. The original
            game allows only {holdSeconds(NO_HACKS.diveHold)} seconds, so you must pass or drop the puck at exactly the right
            moment to keep play going; a longer time gives you a chance. Every goalie, the computer's too. With no whistle
            in the goalie hold time above, a goalie you control is not whistled for it at all. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'goalieWidth',
          number('goalieWidth'),
          <>How far a goalie you control may go, without the puck, to either side of the middle of the ice. A larger number lets them go wider. {stock('goalieWidth')}</>,
        )}
        {hack(
          'goalieOut',
          number('goalieOut'),
          <>
            How near centre ice a goalie you control may come without the puck, as their distance from it, so a smaller number lets
            them come farther out. For scale, the goal line is 268 from centre ice and the blue line about 88. {stock('goalieOut')}
          </>,
        )}
        {hack(
          'goalieLine',
          number('goalieLine'),
          <>
            The line a goalie you control may not skate past without a whistle, again as a distance from centre ice, so
            a smaller number lets them go farther; 170 is about the top of the faceoff circles. Without the puck they are
            kept within the range above anyway, so in practice this is the line they may carry the puck to.{' '}
            {stock('goalieLine')}
          </>,
        )}
        {hack(
          'goalieDelay',
          number('goalieDelay'),
          <>
            How long a player holds B before they take control of their goalie, in sixtieths of a second: 17, about a
            quarter of a second, in the original game, so 12 is a fifth of a second. It is the same for all four
            controllers in 2 on 2, with a 4-Way Play adapter too. From smozoma's forum post. {stock('goalieDelay')} Tested in the game by the NHL94 Match Viewer
            project.
          </>,
        )}
        {hack(
          'goalieLetThrough',
          number('goalieLetThrough'),
          <>
            In the original game a goalie stops every shot that reaches their body. This lets the set share of those
            shots, in per cent, go through them, as a real goalie sometimes lets in a shot they should stop. 0 is off.
            Shots their stick stops are not affected. The same for every goalie, unless the next setting is on. Tested
            in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'goalieLetThroughRatings',
          onOff('goalieLetThroughRatings'),
          <>
            With the setting above, makes its share an average: a goalie with high glove and stick ratings for where
            the puck hits, or in a good stance (a glove save to that side), lets fewer through, and a weak one, or one
            caught stacking the pads, more. These are save odds the original game works out and never uses. Does
            nothing while the setting above is 0. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
      </section>

      <section id="hacks-skating">
        <h3>Skating and the puck</h3>
        {hack(
          'shotsOnAim',
          onOff('shotsOnAim'),
          'Every shot goes exactly where it is aimed, from any distance. In the original game a shot is sometimes exact and otherwise strays, more often and farther for a shooter with low Shot Accuracy, for a hard shot and for a long one; with this on, Shot Accuracy no longer matters. Slapshots score far more, but wrist shots score less: one sent exactly to its spot often goes where the goalie already is. Tested in the game by the NHL94 Match Viewer project.',
        )}
        {hack(
          'noBobbles',
          onOff('noBobbles'),
          "Skaters catch every pass or loose puck that reaches their stick. In the original game a puck faster than a skater can handle, by their Stick Handling, bounces off their stick. Shots that hit a skater's stick and goalies are as in the original game. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'speedBurst',
          number('speedBurst'),
          <>
            The push the C button gives a player without the puck. Put 0 for the original game's, which is 32 for a
            fresh player and less for a tired one. Any other number is the push for everybody, tired or not: 1 as
            good as takes it away, 16 is half the original's, and much over 64 sends players the wrong way.
          </>,
        )}
        {hack(
          'turnRate',
          number('turnRate'),
          <>
            How quickly a skater stops and turns when they reverse. A larger number stops them sooner; a small one gives
            a long, sliding stop. {stock('turnRate')}
          </>,
        )}
        {hack(
          'puckFriction',
          number('puckFriction'),
          <>
            How fast the puck slows down on the ice. A smaller number slows it faster: 8 slows it twice as fast as the
            original 9, and 10 half as fast. At 8 a loose puck keeps about 80% of its speed each second, where at 9 it
            keeps about 89%. Every gliding skater slows the same way, as the game uses this setting for them too: a
            player receiving a pass, one sliding after a fall, and a skater caught by the runaway-speed bug. Choppy
            ice, below, changes the puck alone. It does not apply to a puck in the air. From chaos's forum post.{' '}
            {stock('puckFriction')} Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'choppyIce',
          onOff('choppyIce'),
          "An option, from a community idea: the ice wears as each period goes on, so the puck slows a little more, up to a quarter more by the period's end, and the ice is fresh again after each intermission. Only the puck: skaters glide as before. It goes with the Puck friction setting above, wearing the ice from wherever that sets it. The ice is fresh for overtime too. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'noFlips',
          <>
            {onOff('noFlips')}
            {noFlipsOutdated(project.bytes) && putInCurrent}
          </>,
          'No flip passes for players. Tapping A with the puck, which lifts it to a teammate, does nothing. Held, A still opens the line change box, and the carrier keeps the puck. Without the puck, A still hooks and holds. The computer still flips the puck out of its end, as in the original game. Tested in the game by the NHL94 Match Viewer project.',
        )}
      </section>

      <section id="hacks-lines">
        <h3>Edit Lines and controls</h3>
        {(() => {
          // Offered for a ROM that leaves positions of its first line empty on every team.
          const fitted = fewerSkaterLinesFor(emptyLineSlots(project.teams)[0])
          if (fitted === 0 && wanted.fewerSkaterLines === 0) return null
          return hack(
            'fewerSkaterLines',
            <>
            <select
              aria-label={HACK_TITLES.fewerSkaterLines}
              className="wide"
              disabled={unknown('fewerSkaterLines') || (fitted === null && wanted.fewerSkaterLines === 0)}
              value={wanted.fewerSkaterLines}
              onChange={(e) => set({ fewerSkaterLines: Number(e.target.value) })}
            >
              <option value={0}>All five positions, as the original game</option>
              {[...new Set([fitted, wanted.fewerSkaterLines].filter((value): value is number => !!value))].map((value) => (
                <option key={value} value={value}>
                  Only {fewerSkaterLinesText(value)}
                </option>
              ))}
            </select>
            {fewerSkaterLinesOutdated(project.bytes) && putInCurrent}
            </>,
            <>
              For a ROM that puts fewer skaters on the ice. The game's Edit Lines and the Team Rosters line view still
              show all five skaters' positions, and crash as they open when the ROM leaves a position empty. This makes
              them show only the positions this ROM plays{fitted ? ` (${fewerSkaterLinesText(fitted)})` : ''}, with line
              changes off or on. The editor works these out from the positions the first line leaves empty on every team. It
              works only where the positions played follow each other in the order LD, RD, LW, C,
              RW{fitted === null ? ', which they do not in this ROM' : ''}. It also stops a team getting an extra skater
              after a penalty: a player whose penalty ends now comes back on only if their team is short of the ROM's number
              of skaters, otherwise at the next whistle. And it stops the shootout crashing as it starts: the shooters are
              the skaters the first line has, taking turns (in 1 on 1, the centre every time), against the other team's
              goalie. A ROM with smozoma's version is updated to this when its hacks are next applied. From smozoma's forum
              post for 2 on 2, made to work for any number of skaters by the NHL94 Match Viewer project. Tested in the game
              by the NHL94 Match Viewer project.
            </>,
          )
        })()}
        {hack(
          'anyPosition',
          onOff('anyPosition'),
          <>
            The game's own Edit Lines lists only forwards for the forward positions and only defencemen for the defence.
            With this on it lists every skater for every position, and picking someone already on the line swaps the two,
            as the game already does. A player plays the position the line gives them, faceoffs included, with their own
            ratings. Saved lines keep a defenceman at forward as themselves, and lines saved before it was on still load.
            The same save loaded on a ROM without this keeps its lines too, except that anyone saved out of position is
            replaced by a forward or defenceman as the position needs, never by a skater already on the line.
            Once the ROM has this option, NOSE4Web's line editor also lets any skater go in any position. As McMarkis's SNES hack
            in NHL94SNESVault, brought to the Genesis by the NHL94 Match Viewer project. Tested in the game by the NHL94
            Match Viewer project.
          </>,
        )}
        {hack(
          'holdALines',
          onOff('holdALines'),
          <>
            With line changes On, holding A with the puck dumps it as the line change box opens. With this on you keep
            the puck: hold A for a quarter of a second, then pick a line with A, B or C, as in NHLPA &apos;93. You
            can&apos;t pass or shoot until you pick. The player with the puck stays on until they give it up. A quick tap
            of A still dumps the puck. With line changes Off or Auto, holding A still dumps it. The SNES game already
            keeps the puck, with Select. From a league&apos;s request. Tested in the game by the NHL94 Match Viewer
            project.
          </>,
        )}
        {hack(
          'nlcDefault',
          onOff('nlcDefault'),
          <>
            With line changes On, a user who lets the line change box run out before a faceoff gets the team's NLC line,
            and the faceoff screen shows “NLC” for it. Edit the NLC line on a team's page, under Lines. Only at even strength: on a
            power play or penalty kill the line stays as the game picks it. From NLC, the line change box offers what it
            offers from Sc1, and picking a line leaves NLC. NLC stays on through an intermission. The game's own Edit
            Lines can change NLC only with <b>NLC in Edit Lines</b> on. Worked out with the NHL94 Match Viewer project.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'nlcEdit',
          <select
            aria-label={HACK_TITLES.nlcEdit}
            disabled={unknown('nlcEdit') || !wanted.nlcDefault}
            value={wanted.nlcDefault && wanted.nlcEdit ? 'on' : 'off'}
            onChange={(e) => set({ nlcEdit: e.target.value === 'on' })}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>,
          <>
            Needs <b>The NLC line when no line is chosen</b>. With line changes On, the game's Edit Lines also shows NLC,
            to the left of PP1 and PP2, and you can change it like any other line. The changes last for that game only,
            even with Save Team Line. Set Original lines puts back the NLC line from the team's page. With line
            changes on Auto the game never plays NLC, so changing it there does nothing. From a league player's request.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'nlcRoster',
          onOff('nlcRoster'),
          <>
            In the game, Team Roster shows the goalies and then each line, up to Penalty Kill 2. This adds a page for the
            NLC line before Power Play 1, as in <b>NLC in Edit Lines</b>. A ROM made on 29 December 2026 may have it last:
            it moves the next time you change something here and choose Apply. From a league player's request. Tested in
            the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'nlcRosterTitle',
          <input
            aria-label={HACK_TITLES.nlcRosterTitle}
            size={14}
            maxLength={14}
            disabled={unknown('nlcRosterTitle') || !wanted.nlcRoster}
            value={wanted.nlcRosterTitle}
            onChange={(e) => set({ nlcRosterTitle: e.target.value })}
          />,
          <>
            Needs <b>NLC in Team Roster</b>. The title at the top of that page. Up to 14 letters, digits, spaces or
            ! " ' ( ) , - . / : ? _; a shorter title is centred. From a league player's request. Tested in the
            game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'offPlaysSc1',
          onOff('offPlaysSc1'),
          <>
            With line changes Off, the game plays each team's NLC line all game. With this on it plays Sc1 instead, so
            NLC is free for <b>The NLC line when no line is chosen</b>. The game's own Edit Lines then edits and saves
            Sc1 with line changes Off, as it does with them On. Line changes On and Auto are as before. Worked out with
            the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'restedLines',
          onOff('restedLines'),
          <>
            With line changes On, the computer picks its line at each faceoff, and in play when its line tires. As the
            visitors it takes Sc1 if rested, else Sc2, so Chk seldom plays; as the home team it mostly sends out the same
            line as yours. With this on, home or away, it sends out whichever of Sc1, Sc2 and Chk is most rested, so Chk
            plays far more often, though still less than the other two. Power plays and penalty kills are as before. With
            Unlimited stamina on, no line tires, so it sends out Sc1. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'lineBoxSeconds',
          <>
            {number('lineBoxSeconds')} seconds for the line change box (
            {wanted.lineBoxSeconds === 0 ? 'off: 10 home, 6 visitors' : 'both teams'})
          </>,
          <>
            How long the line change box before a faceoff stays open, in real seconds, for both teams. When it runs out
            the team gets the box's first line, or NLC at even strength with <b>The NLC line when no line is chosen</b>. 0 is off, as the original game:
            10 seconds for the home team and 6 for the visitors. Picking a line still closes the box at once. Worked out
            with the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'lineNames',
          <span className="line-names">
            {lineNamesOf(wanted.lineNames).map((name, k) => (
              <input
                key={k}
                aria-label={`Line name ${k + 1} (${lineNamesOf(NO_HACKS.lineNames)[k]})`}
                size={3}
                maxLength={3}
                disabled={unknown('lineNames') || (k === 7 && !wanted.nlcDefault)}
                value={name}
                onChange={(e) => {
                  const next = lineNamesOf(wanted.lineNames)
                  next[k] = e.target.value
                  set({ lineNames: next.join('|') })
                }}
              />
            ))}
          </span>,
          <>
            The names the game prints for the lines, in the line change box, the faceoff window and its own Edit Lines: Sc1,
            Sc2, Chk, PP1, PP2, PK1, PK2, and NLC with <b>The NLC line when no line is chosen</b>. Up to 3 letters, digits,
            spaces or ! " ' ( ) , - . / : ? _ each; shorter names are padded with spaces. The Team Roster's own page titles
            stay as they are. Worked out with the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'cardLineTitle',
          <input
            aria-label={HACK_TITLES.cardLineTitle}
            size={13}
            maxLength={13}
            disabled={unknown('cardLineTitle')}
            value={wanted.cardLineTitle}
            onChange={(e) => set({ cardLineTitle: e.target.value })}
          />,
          <>
            The title over the line on each team's card in the pause menu's Player Cards: Starting Line in the original
            game. The line shown is always NLC, so a league that uses NLC as its checking line can call it that. Up to 13
            letters, digits, spaces or ! " ' ( ) , - . / : ? _. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
      </section>

      <section id="hacks-looks">
        <h3>Looks and sound</h3>
        {hack(
          'puckColours',
          <select aria-label={HACK_TITLES.puckColours} className="wide" disabled={unknown('puckColours')} value={wanted.puckColours} onChange={(e) => set({ puckColours: e.target.value as PuckColours })}>
            {(Object.keys(PUCK_TEXTS) as PuckColours[]).map((choice) => (
              <option key={choice} value={choice}>
                {PUCK_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            Which of the game's colour sets the puck is drawn in: the rink's, as in the original game, the crowd's, or
            the home team's or visitors' uniform colours, so a team's puck can be its own. Its shadow is left as it is.
            From AdamCatalyst's forum post, completed by the NHL94 Match Viewer project. Tested in the game by the NHL94
            Match Viewer project.
          </>,
        )}
        {hack(
          'netColours',
          <select aria-label={HACK_TITLES.netColours} className="wide" disabled={unknown('netColours')} value={wanted.netColours} onChange={(e) => set({ netColours: e.target.value as PuckColours })}>
            {(Object.keys(PUCK_TEXTS) as PuckColours[]).map((choice) => (
              <option key={choice} value={choice}>
                {PUCK_TEXTS[choice]}
              </option>
            ))}
          </select>,
          <>
            Which of the game's colour sets both nets are drawn in, as for the puck. The net keeps its own pattern, so
            in another set it takes that set's colours in the same places: the crowd's gives red posts, as in
            clockwise's forum post, and an olive-grey net. A team's colours may look odd, since they were never made
            for the net; a home team's can look heavy against the ice. Both nets change, in play and in replays, and
            the puck stays as it was. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94
            Match Viewer project.
          </>,
        )}
        {hack(
          'greenFan',
          onOff('greenFan'),
          "A fan in a green shirt in the stands is missing their arm and leg in the original game, cut off by the stairs. This puts them back from tiles still in the ROM. From kingraph's forum post; several league ROMs have it. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'noFans',
          <>
            {onOff('noFans')}
            {noFansOutdated(project.bytes) && putInCurrent}
          </>,
          "No fans are drawn in the stands: for a rink theme (Rink colours page) with snow, trees or empty seats in place of the crowd. The fans who move, and jump at a goal, are drawn by the game over the stands; with this they are not, on the side-on scoreboard either, and nor are the stands' animations: the hats thrown on a hat trick, the man who bangs on the glass, the fans cheering and walking to their seats at faceoffs. The crowd is still heard, players in the penalty box are still drawn, and so are the bench players standing up. A game with it plays out differently from one without, so recordings of the two will not line up. The first version (27 November 2026) left the stands' animations in. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'noTitleLettering',
          <>
            {onOff('noTitleLettering')}
            {titleLetteringOutdated(project.bytes) && putInCurrent}
          </>,
          'The title screen shows no “NHL Hockey 94” lettering, so a title picture can carry the league\'s own name (Game settings, Title screen picture). The NHL shield, the NHLPA logo and the credits still show. The first version (29 November 2026) turned some squares of a title picture bright green; this one keeps their colours. Worked out by the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.',
        )}
        {hack(
          'noTitleShield',
          onOff('noTitleShield'),
          'The title screen shows no NHL shield. The NHLPA logo, the lettering and the credits still show, as their own options leave them. Tested in the game by the NHL94 Match Viewer project.',
)}
        {hack(
          'noTitleNhlpa',
          onOff('noTitleNhlpa'),
          'The title screen shows no NHLPA logo. The NHL shield, the lettering and the credits still show, as their own options leave them. Tested in the game by the NHL94 Match Viewer project.',
)}
        {hack(
          'creditColour',
          creditSelect('creditColour'),
          "The colour of the credits' letters on the title screen, from the title screen's own colours (the original game's letters are 13, black). Only the title screen changes: the same small letters elsewhere in the game keep their colours. A title picture put in later keeps the colours chosen here. Tested in the game by the NHL94 Match Viewer project.",
          creditPreview,
        )}
        {hack(
          'creditEdge',
          creditSelect('creditEdge'),
          "The colour of the thin edge round each letter of the credits, from the title screen's own colours, or no edge (the original game's is 1, white). Letters with no edge can be faint over a pale picture. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'clockwiseSprites',
          <>
            {onOff('clockwiseSprites')}
            {clockwiseIsOutdated && putInCurrent}
          </>,
          "Clockwise's touch-ups to the player graphics: stick tape, eye colour and other small details, from Clockwise's patch on the NHL94 forum. Several league ROMs have some or all of it already. It also redraws the two nets, so the nets must stay in their original colours with it on. Art a league has redrawn itself is kept. NOSE4Web adds touch-ups of its own in Clockwise's style, worked out by the NHL94 Match Viewer project: tape on the sticks in 33 goalie and skater frames Clockwise left untaped, with three more eyes; tape on the centres' sticks in the faceoff close-up, stopping short of the toe; and, with chaos's fighting patch in (put in by NOSE4Web or another way), tape on the sticks in the fight frames, with an eye on the overhand punch. Tested in the game by the NHL94 Match Viewer project.",
        )}
        {hack(
          'barrPick',
          onOff('barrPick'),
          <>
            An option, from a league member's idea. Before each game every player is rolled a little hot or cold, which
            changes how they play that night, and on the matchup screen Ron Barr says "Lately ... has been playing
            well" of the team whose six starters came out hotter in all, but only when the gap is wide, so not every
            game has the line. With this on Ron Barr names a team every game: the one whose starters came out hotter, so the
            team picked has its starters in better form that night. With a wide gap the line still says "extremely"; on an
            exact tie the pick is the visitors. The line adds about 2 seconds to the matchup screen. What Ron Barr says is the
            hotter-team line of Ron Barr's text on the Game settings page, which names the team's city, so a league can
            make it a pick, such as "Ron Barr likes {'{hotter team}'} tonight." With the hot and cold range at 0 the pick
            is always the visitors; at 2 or less hot and cold does not change play, so the pick is only luck. On a
            league ROM whose Ron Barr text has a line taken out by hand (the Check page says so), put the line back
            first, or a line in the wrong place shows every game. The Genesis game calls both New York teams "New
            York", so when they meet the line does not say which. Not yet tried on EVO, which has a matchup screen of
            its own. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'barrCoin',
          onOff('barrCoin'),
          <>
            An option, instead of the one above: Ron Barr names a team every game by a coin flip, home or visitors
            alike, whatever the teams' hot and cold rolls. The pick then has nothing to do with their form that night:
            about half the time it is the team whose starters came out colder. The line always says "well", never
            "extremely". Turning one of the two on turns the other off. The same line of Ron Barr's text is used, and
            the same cautions apply: a league ROM with a line of that text taken out by hand needs it put back, and when
            the two New York teams meet the Genesis game calls both "New York". Tested in the game by the NHL94 Match
            Viewer project.
          </>,
        )}
        {hack(
          'introWait',
          number('introWait'),
          <>
            How long each of the two intro screens, EA Sports and High Score Productions, waits before moving on: with
            its fades, each screen lasts about 4.9 seconds at the original 80 and about 1.6 at 20. A button skips
            either screen anyway. From AdamCatalyst's forum post. {stock('introWait')} Tested in the game by the NHL94
            Match Viewer project.
          </>,
        )}
        {!unknown('headBleeding') &&
          hack(
            'headBleeding',
            onOff('headBleeding'),
            <>
              In NHLPA '93 a player hurt by a check lies on the ice with blood spreading from their head; NHL 94 took
              the blood out. With this on, a player hurt for the game bleeds as they lie there: a little as they land,
              more half a second later. A player out for the period lies as before. Only the look changes, not how the
              game plays. The blood uses two of the arena's colours, which are dark reds in the original game. It needs more room, which grows a 1 MB ROM to 2 MB. It works with or without the fighting
              patch. Tested in the game by the NHL94 Match Viewer project.
            </>,
          )}
        {hack(
          'organResume',
          onOff('organResume'),
          <>
            Pausing the game stops the organ, and it stays quiet after the pause until the next song starts. With this on
            the organ carries on with its song from where it was. A note that was sounding when the game was paused is
            heard again at the song's next note. Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
        {hack(
          'goalReplay',
          <>
            {onOff('goalReplay')}
            {goalReplayOutdated(project.bytes) && putInCurrent}
          </>,
          <>
            After a goal the instant replay shows the last few seconds before it, once, then the game goes on to the
            faceoff. Any button on any controller skips it. There is no replay after a penalty shot or shootout goal.
            Tested in the game by the NHL94 Match Viewer project.
          </>,
        )}
      </section>

      <section id="hacks-legacy">
        <h3>Legacy hacks</h3>
        <p className="note">Kept for league ROMs that already have them. A better fix has replaced each one, so leave them off in a new ROM.</p>
        {hack(
          'weightFix',
          <select aria-label={HACK_TITLES.weightFix} disabled={unknown('weightFix')} value={wanted.weightFix} onChange={(e) => set({ weightFix: e.target.value as WeightFix })}>
            <option value="off">Off</option>
            {state.choices.weightFix === 'simple' && <option value="simple">Keep this ROM's earlier, simpler fix</option>}
            <option value="on">On</option>
          </select>,
          <>
            smozoma's fix for the weight bug, from smozROM. The NHL94 Match Viewer project has since found that it
            rests on a misreading of the game: the original game rightly lets the heavier checker do better, and the
            only bug is in how it works out the checks of a player a person controls. This fix swaps the weights
            round, so the computer's checkers then do better the lighter they are, and counts both players' checking
            ratings. It is kept for league ROMs that have it; for the weight bug, use the weight bug and
            C-then-B fix at the top of Fixes instead, and leave this off.
            {state.choices.weightFix === 'simple' && ' This ROM has an earlier fix, which swaps the weights and leaves checking ratings out of it.'}
          </>,
        )}
      </section>

      <section id="hacks-apply" data-tab-always>
        <h3>Apply</h3>
        {changes.length === 0 ? (
          <p>Nothing is set to change.</p>
        ) : (
          <div className="outcome">
            <p>Applying will make these changes to the game:</p>
            <ul>
              {changes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {rescaled && (
              <p>
                Every player's ratings will be restated on the new scale, so that each plays as they did:{' '}
                {wanted.wideRatings ? '0, 1, 2, 3, 4, 5, 6 become 0, 3, 5, 8, 10, 13, 15' : 'each becomes the nearest of 0 to 6'}. Overall
                ratings will read differently, since the two scales work them out differently.
              </p>
            )}
            {wanted.headBleeding && !state.choices.headBleeding && project.bytes.length < 0x200000 && (
              <p>Head bleeding needs more room in the ROM, which grows it to 2 MB.</p>
            )}
            {reweighed && <p>Every player's weight will be moved to the step nearest the pounds they weigh now, which can be up to 4 pounds out.</p>}
            {wanted.checkFix === 'all120' && wanted.weightFix !== 'off' && (
              <p>
                The weight bug and C-then-B fix and smozoma's legacy weight bug fix should not go together: with the
                first the bug is already fixed, and the legacy fix would then have every checker do better the lighter
                they are.
              </p>
            )}
            {wanted.weightFix === 'on' && state.choices.weightFix !== 'on' && (
              <p>
                smozoma's legacy weight bug fix is balanced for the original game's players. Keep checking ratings about where the
                original's are, or checking becomes too easy or too hard: most forwards 2 or 3 out of 6 (4 to 8 out of
                15), most defencemen 2 to 4 (4 to 11), and very few players 5 or 6 (12 to 15).
              </p>
            )}
            {wanted.threeStars !== 'original' && wanted.bodychecks === 'off' && !unknown('bodychecks') && (
              <p>The improved three stars count checks only with bodycheck statistics on.</p>
            )}
          </div>
        )}
        <p>
          <button disabled={changes.length === 0} onClick={apply}>
            Apply
          </button>{' '}
          <button disabled={sameHacks(wanted, state.choices)} onClick={setBackAll}>
            Set back to what the ROM has
          </button>{' '}
          <CopyHacksButton
            onRom={(other, fileName) => {
              if (!hacksSupported(other.game)) {
                setError(`${fileName} is ${other.game.title}, whose hacks this page cannot read.`)
                return
              }
              const copied = hacksCopiedFrom(state, detectHacks(other.bytes))
              set(copied.choices)
              setSetBack(setBack + 1)
              setNotCopied(copied.notCopied)
              setNotice(`Set to ${fileName}'s hacks. Check the list above and press Apply.`)
            }}
            onError={(message) => setError(message)}
          />{' '}
          <span className="note">{notice}</span>
        </p>
        {notCopied.length > 0 && (
          <div className="note">
            <p>Left as this ROM has them:</p>
            <ul>
              {notCopied.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </section>
      <PendingBar count={changes.length} onApply={apply} onSetBack={setBackAll} />
    </main>
  )
}
