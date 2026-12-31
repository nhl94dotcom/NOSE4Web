import { useEffect, useRef, useState } from 'react'
import { BOX_CAPACITY } from './core/boxqr'
import { boxScoreFromText, readBoxScore, ROSTER_PLACES, type BoxPlayerLine, type BoxScore } from './core/boxscore'
import { formatCsv, type Cell } from './core/csv'
import { readQrPicture } from './core/qr'
import type { RomProject } from './core/rom'
import { teamDisplayName } from './core/team'
import { download } from './download'
import { PageHelp } from './PageHelp'

// Reading a game's box-score QR code (the box-score page in the game's Player Stats, a NOSE4Web hack): from a
// screenshot, the camera, or its text; shown, and saved as a spreadsheet or JSON for the league's site. With the
// league's ROM open, players and teams have their names.

// Penalties by the number the summary keeps (the Genesis games and the SNES number them differently).
const GENESIS_PENALTIES: Record<number, string> = {
  0x12: 'Roughing', 0x14: 'Penalty', 0x16: 'Charging', 0x18: 'Slashing', 0x1a: 'Roughing', 0x1c: 'Cross checking', 0x1e: 'Hooking',
  0x20: 'Tripping', 0x22: 'Interference', 0x24: 'Holding', 0x26: 'Fighting', 0x28: 'Fighting', 0x2a: 'Instigator', 0x2c: 'Delay of game',
  0x2e: 'Hooking (penalty shot)', 0x30: 'Tripping (penalty shot)', 0x34: 'Interference (penalty shot)', 0x36: 'Roughing (penalty shot)',
  0x38: 'Charging (penalty shot)', 0x3a: 'Cross checking (penalty shot)', 0x3c: 'Slashing (penalty shot)',
}
const SNES_PENALTIES: Record<number, string> = {
  0x10: 'Penalty', 0x14: 'Roughing', 0x16: 'Penalty', 0x18: 'Charging', 0x1a: 'Slashing', 0x1c: 'Roughing', 0x1e: 'Cross checking',
  0x20: 'Hooking', 0x22: 'Tripping', 0x24: 'Penalty shot', 0x26: 'Interference', 0x28: 'Holding', 0x2a: 'Fighting', 0x2c: 'Fighting',
  0x2e: 'Instigator', 0x30: 'Delay of game', 0x32: 'Penalty',
}
const GAME_NAMES = { nhl94: 'NHL 94', nhl95: "NHL '95", snes: "NHL '94 (SNES)" }
const STAT_NAMES: Record<string, string> = {
  shots: 'Shots', score: 'Goals', powerPlayGoals: 'Power-play goals', powerPlays: 'Power plays', penalties: 'Penalties',
  penaltyMinutes: 'Penalty minutes', attackZoneSeconds: 'Attack zone time', faceoffsWon: 'Faceoffs won', checks: 'Checks',
  passesCompleted: 'Passes completed', passes: 'Passes', breakaways: 'Breakaways', breakawayGoals: 'Breakaway goals',
  penaltyShots: 'Penalty shots', penaltyShotGoals: 'Penalty-shot goals', oneTimers: 'One-timers', oneTimerGoals: 'One-timer goals',
  posts: 'Posts',
}

// The checksum the game puts in its code: the Genesis header's word at $18E, the SNES header's at $7FDE.
function romChecksum(project: RomProject): number {
  const b = project.game.platform === 'snes' ? project.bytes : project.source
  return project.game.platform === 'snes' ? b[0x7fde] | (b[0x7fdf] << 8) : (b[0x18e] << 8) | b[0x18f]
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const periodName = (p: number) => (p === 4 ? 'OT' : String(p))

interface Shown {
  box: BoxScore
  text: string
}

export function BoxScorePage({ project }: { project?: RomProject }) {
  const [shown, setShown] = useState<Shown | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pasted, setPasted] = useState('')
  const [scanning, setScanning] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const canScan = typeof window !== 'undefined' && 'BarcodeDetector' in window

  const take = (text: string) => {
    try {
      const box = readBoxScore(boxScoreFromText(text))
      setShown({ box, text: text.trim() })
      setError(null)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      return false
    }
  }

  const readPicture = async (file: Blob | null | undefined) => {
    if (!file) return
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height)
      const grey = new Uint8Array(bitmap.width * bitmap.height)
      for (let i = 0; i < grey.length; i++) grey[i] = (data[4 * i] * 3 + data[4 * i + 1] * 6 + data[4 * i + 2]) / 10
      take(new TextDecoder().decode(readQrPicture(grey, bitmap.width, bitmap.height)))
    } catch (e) {
      setError(`No box score could be read from that picture: ${e instanceof Error ? e.message : String(e)}. Use a screenshot of the code, not a photo${canScan ? ', or scan it with the camera' : ''}.`)
    }
  }

  // The camera: the browser's own QR reader, every few tenths of a second, until a box score is read.
  useEffect(() => {
    if (!scanning) return
    let stream: MediaStream | undefined
    let timer: number | undefined
    let stopped = false
    const Detector = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector
    const detector = new Detector({ formats: ['qr_code'] })
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped || !video.current) return
        video.current.srcObject = stream
        await video.current.play()
        const look = async () => {
          if (stopped || !video.current) return
          const found = await detector.detect(video.current).catch(() => [])
          const code = found.find((f) => f.rawValue.toUpperCase().includes('NOSE4WEB:'))
          if (code && take(code.rawValue)) setScanning(false)
          else timer = window.setTimeout(() => void look(), 300)
        }
        void look()
      } catch (e) {
        setError(`The camera could not be used: ${e instanceof Error ? e.message : String(e)}`)
        setScanning(false)
      }
    })()
    return () => {
      stopped = true
      if (timer !== undefined) window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [scanning])

  return (
    <main className="team help" data-no-tabs onPaste={(e) => {
      const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))
      if (file) void readPicture(file)
    }}>
      <h2>Box scores</h2>
      {/* Not on the welcome screen, which has no other pages to go to. */}
      {project && <PageHelp help={['boxscores']} />}
      <p className="note">
        Turns a game's box-score QR code back into its box score, to save for the league's site. The game shows the
        code after a game where the ROM has the Box-score QR code option (on the Hacks page): press C on Player Stats
        (X on the SNES), or choose QR Code in the end-of-game menu (on the STATS tab in NHL '95). Open the ROM the game
        was played on first, to see players' and teams' names.
      </p>
      <p>
        <label className="button">
          Read a screenshot
          <input type="file" accept="image/*" hidden onChange={(e) => {
            void readPicture(e.target.files?.[0])
            e.target.value = ''
          }} />
        </label>{' '}
        {canScan && <button onClick={() => setScanning(!scanning)}>{scanning ? 'Stop the camera' : 'Scan with the camera'}</button>}
      </p>
      <p className="note">
        A screenshot can also be pasted here (Ctrl+V). {canScan ? '' : "This browser has no QR reader of its own for the camera: use a phone's camera app, then copy the text it shows into the box below. "}
        Or paste the code's text (it starts with NOSE4WEB:).
      </p>
      {scanning && <video ref={video} muted playsInline style={{ maxWidth: '100%', maxHeight: '50vh' }} />}
      <p>
        <textarea rows={3} cols={60} value={pasted} placeholder="NOSE4WEB:…" onChange={(e) => setPasted(e.target.value)} />{' '}
        <button disabled={!pasted.trim()} onClick={() => take(pasted)}>Read the text</button>
      </p>
      {error && <p className="error">{error}</p>}
      {shown && <BoxScoreView box={shown.box} text={shown.text} project={project} />}
    </main>
  )
}

export function BoxScoreView({ box, text, project }: { box: BoxScore; text: string; project?: RomProject }) {
  const sameGame = project && (project.game.platform === 'snes') === (box.game === 'snes')
  const matches = project && sameGame && romChecksum(project) === box.checksum
  const team = (t: 0 | 1) => {
    const id = box.teams[t]
    return sameGame && project.teams[id] ? teamDisplayName(project.teams[id]) : `Team ${id + 1}`
  }
  const player = (t: 0 | 1, place: number) => {
    const p = sameGame ? project.teams[box.teams[t]]?.players[place] : undefined
    return p ? `${p.jersey.toString(16)} ${p.name}` : `Roster place ${place + 1}`
  }
  const penaltyName = (code: number) => (box.game === 'snes' ? SNES_PENALTIES : GENESIS_PENALTIES)[code] ?? `Penalty ${code}`
  const periods = box.goalsByPeriod?.some((g) => g[3]) || box.shotsByPeriod?.some((s) => s[3]) ? 4 : 3
  const has = (key: keyof BoxPlayerLine) => box.players.some((p) => p[key] !== undefined)
  // The game leaves out a section it might not have room for, by its largest size packed (3 + twice its bytes) plus a
  // margin of 4: one of a word a player (time on ice, giveaways on some builds; 104 bytes for the two teams) may be
  // missing once the code is within 218 bytes of full (Match Viewer, 2026-12-12; review 2026-12-13).
  const full = box.bytes > BOX_CAPACITY - (4 + 2 * (3 + 4 * ROSTER_PLACES))
  const columns: [keyof BoxPlayerLine, string][] = [
    ['goals', 'G'], ['assists', 'A'], ['shots', 'S'], ['pim', 'PIM'], ['checks', 'Chk'], ['checksTaken', 'Chk taken'], ['toi', 'TOI'], ['giveaways', 'GV'], ['takeaways', 'TK'], ['blocks', 'BLK'],
  ]
  const shownColumns = columns.filter(([key]) => has(key))
  const cell = (p: BoxPlayerLine, key: keyof BoxPlayerLine) => (key === 'toi' ? clock(p.toi ?? 0) : (p[key] ?? ''))
  // Players who did something, or had ice time.
  const lines = (t: 0 | 1) => box.players.filter((p) => p.team === t && shownColumns.some(([key]) => key !== 'toi' ? Boolean(p[key]) : Boolean(p.toi)))
  const score = box.teamStats.score ?? (box.goalsByPeriod ? [0, 1].map((t) => box.goalsByPeriod![t].reduce((a, b) => a + b, 0)) : [0, 0])

  const spreadsheet = () => {
    const rows: Cell[][] = [['Team', 'Home or visitors', 'Roster place', 'Player', ...shownColumns.map(([, name]) => name)]]
    for (const t of [0, 1] as const) {
      for (const p of box.players.filter((line) => line.team === t)) rows.push([team(t), t === 0 ? 'Home' : 'Visitors', p.place + 1, player(t, p.place), ...shownColumns.map(([key]) => cell(p, key))])
    }
    download(formatCsv(rows), 'box score.csv', 'text/csv')
  }
  const json = () => {
    const named = {
      ...box,
      teamNames: [team(0), team(1)],
      players: box.players.map((p) => ({ ...p, name: player(p.team, p.place) })),
      penalties: box.penalties?.map((p) => ({ ...p, name: penaltyName(p.code) })),
      code: text,
    }
    download(JSON.stringify(named, null, 2), 'box score.json', 'application/json')
  }

  return (
    <section>
      <h3>
        {team(1)} {score[1]} at {team(0)} {score[0]}
      </h3>
      <p className="note">
        {GAME_NAMES[box.game]}.{' '}
        {!project
          ? 'Open the ROM the game was played on to see the names.'
          : !sameGame
            ? 'The ROM open here is for another game: names are not shown.'
            : matches
              ? 'Names from the ROM open here.'
              : 'Names from the ROM open here, which may not be the ROM the game was played on (its checksum differs): check them.'}
        {box.unknownTags.length > 0 && ' Some of the code is newer than this page: reload the page to read all of it.'}
      </p>
      {(box.cut.length > 0 || full) && (
        <p className="note">
          <b>{box.cut.length > 0 ? 'Not all of this game fit in the code.' : 'The code was nearly full.'}</b> {box.cut.join(' ')}
          {full && ' A whole section may have been left out: a column missing here was not sent, which is not the same as zero.'}
        </p>
      )}
      <p>
        <button onClick={spreadsheet}>Save as a spreadsheet (CSV)</button> <button onClick={json}>Save as JSON</button>{' '}
        <button onClick={() => void navigator.clipboard.writeText(text)}>Copy the code's text</button>
      </p>
      {box.goalsByPeriod && box.shotsByPeriod && (
        <table>
          <thead>
            <tr>
              <th />
              {Array.from({ length: periods }, (_, p) => <th key={p}>{periodName(p + 1)}</th>)}
              <th>Total</th>
              <th>Shots</th>
            </tr>
          </thead>
          <tbody>
            {([1, 0] as const).map((t) => (
              <tr key={t}>
                <td>{team(t)}</td>
                {box.goalsByPeriod![t].slice(0, periods).map((g, p) => <td key={p}>{g}</td>)}
                <td>{score[t]}</td>
                <td>{box.shotsByPeriod![t].slice(0, periods).reduce((a, b) => a + b, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {Object.keys(box.teamStats).length > 0 && (
        <>
          <h4>Team stats</h4>
          <table>
            <thead>
              <tr>
                <th />
                <th>{team(1)}</th>
                <th>{team(0)}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(box.teamStats).filter(([key]) => !key.startsWith('extra')).map(([key, [home, away]]) => (
                <tr key={key}>
                  <td>{STAT_NAMES[key] ?? key}</td>
                  <td>{key === 'attackZoneSeconds' ? clock(away) : away}</td>
                  <td>{key === 'attackZoneSeconds' ? clock(home) : home}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {box.scoring && (
        <>
          <h4>Scoring</h4>
          {box.scoring.length === 0 ? <p>No goals.</p> : (
            <table>
              <tbody>
                {box.scoring.map((g, i) => (
                  <tr key={i}>
                    <td>{periodName(g.period)}</td>
                    <td>{clock(g.seconds)}</td>
                    <td>{team(g.team)}</td>
                    <td>
                      {player(g.team, g.scorer)}
                      {g.assists.length > 0 && ` (${g.assists.map((a) => player(g.team, a)).join(', ')})`}
                      {g.strength > 2 ? ', power play' : g.strength < 2 ? ', short-handed' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {box.penalties && (
        <>
          <h4>Penalties</h4>
          {box.penalties.length === 0 ? <p>No penalties.</p> : (
            <table>
              <tbody>
                {box.penalties.map((p, i) => (
                  <tr key={i}>
                    <td>{periodName(p.period)}</td>
                    <td>{clock(p.seconds)}</td>
                    <td>{team(p.team)}</td>
                    <td>{player(p.team, p.player)}</td>
                    <td>{penaltyName(p.code)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {([1, 0] as const).map((t) => (
        <div key={t}>
          <h4>{team(t)}</h4>
          <table>
            <thead>
              <tr>
                <th>Player</th>
                {shownColumns.map(([key, name]) => <th key={key}>{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {lines(t).map((p) => (
                <tr key={p.place}>
                  <td>{player(t, p.place)}</td>
                  {shownColumns.map(([key]) => <td key={key}>{cell(p, key)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  )
}
