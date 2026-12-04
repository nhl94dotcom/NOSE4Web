import { useContext, type ReactNode } from 'react'
import { GoToPlace } from './places'

export const RECOMMENDED_TITLE = 'One that most leagues use. "Turn on the recommended fixes", at the top of the page, sets all of these.'

// The top of a Hacks page: how it works in a line or two, and the rest folded away.
export function HacksIntro({ recommended, children }: { recommended: boolean; children: ReactNode }) {
  return (
    <>
      <p className="notice">
        Choose what you want, then press <b>Apply</b> at the bottom of the page. Nothing in the ROM changes until you do,
        and Undo takes it back.
      </p>
      {recommended && (
        <p>
          New here? Press <b>Turn on the recommended fixes</b>, then <b>Apply</b>. They are the ones most leagues use, nearly
          all of them fixes for the game's own mistakes, and each is marked <span className="tag">Recommended</span>. The rest
          is up to your league.
        </p>
      )}
      <details className="more-tools">
        <summary>About these hacks</summary>
        {children}
        <p className="note">
          You can look at other pages before you apply: your choices are kept, a bar along the bottom of this page and a
          reminder on the others show they are waiting, and a download offers to apply them first.
        </p>
      </details>
    </>
  )
}

// With the hacks for tied games: where overtime's length is.
export function OvertimeLengthLink() {
  const goTo = useContext(GoToPlace)
  return (
    <p className="note">
      How long overtime lasts is on Game settings.{' '}
      <button type="button" onClick={() => goTo({ page: 'Game settings', find: ['=Clock'] })}>
        Set overtime's length
      </button>
    </p>
  )
}

// With overtime's length on Game settings: where what happens in a tie is.
export function TiedGamesLink() {
  const goTo = useContext(GoToPlace)
  return (
    <p className="note">
      What happens when a game is still tied (a shootout, or overtime until a goal) and 3 on 3 or 4 on 4 overtime are on
      the Hacks page, under Rules.{' '}
      <button type="button" onClick={() => goTo({ page: 'Hacks', find: ['#hack-seasonTies', '#hack-seasonOvertime', '#hacks-rules'] })}>
        Choose what happens in a tie
      </button>
    </p>
  )
}
