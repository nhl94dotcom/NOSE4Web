import { changesText } from './hackdraft'

// The bar along the bottom of a Hacks page while it has choices not applied yet.
export function PendingBar({ count, onApply, onSetBack }: { count: number; onApply: () => void; onSetBack: () => void }) {
  if (count === 0) return null
  return (
    <div className="pending-bar" role="status">
      <b>{changesText(count)} not applied yet.</b> Nothing in the ROM changes until you press Apply.{' '}
      <span className="pending-buttons">
        <button onClick={onApply}>Apply now</button>{' '}
        <button onClick={() => document.getElementById('hacks-apply')?.scrollIntoView({ behavior: 'smooth' })}>See the list</button>{' '}
        <button onClick={onSetBack}>Set back to the ROM</button>
      </span>
    </div>
  )
}

export interface PendingItem {
  // What is waiting, in a sentence, and the page it waits on.
  text: string
  place: string
  onGo: () => void
}

// On every other page while something set up on one is not done: the Hacks page's choices, a MIDI file read on the
// Music page, or work on Bulk changes, Trade or Import a team (pagedrafts.ts). All in one thin bar.
export function PendingNotice({ items }: { items: PendingItem[] }) {
  if (items.length === 0) return null
  return (
    <p className="notice pending-notice" role="status" title="Kept while you look at other pages. A download asks about it first.">
      {items.map((item) => (
        <span key={item.place}>
          {item.text} <button onClick={item.onGo}>Go to {item.place}</button>
        </span>
      ))}
    </p>
  )
}
