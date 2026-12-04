import { useContext, useState } from 'react'
import { isGenesis94 } from './core/games'
import { measureLettering } from './core/lettering'
import { pictureKinds, type PictureKind } from './core/pictureset'
import { pictureChanged } from './core/reset'
import type { RomProject } from './core/rom'
import { letterSeasonBanners } from './core/seasonbanners'
import { snesPicturesSupported } from './core/snespictures'
import { GoToPlace } from './places'

const BANNERS: PictureKind[] = ['menuBanner', 'visitorBanner', 'gameBanner', 'pauseBanner']
const LOGOS: PictureKind[] = ['rinkLogo', 'menuLogo']

interface Props {
  project: RomProject
  // The ROM as opened, with its teams in the same order.
  opened: RomProject
  team: number
  onChange: (project: RomProject) => void
}

// After a team's name has been changed: its logos and, on the Genesis, its banners are pictures, which still show the
// old team until they are changed too. Nothing for those that have been.
export function RenamedNote({ project, opened, team, onChange }: Props) {
  const goTo = useContext(GoToPlace)
  const [notice, setNotice] = useState('')
  const same = (i: number) => project.teams[team].names[i].trim().toLowerCase() === opened.teams[team].names[i].trim().toLowerCase()
  const [samePlace, sameName] = [same(0), same(2)]
  if (samePlace && sameName) return null

  const snes = project.game.platform === 'snes'
  const kinds = project.graphicsSupported ? pictureKinds(project) : []
  const kept = (list: PictureKind[]) => kinds.some((kind) => list.includes(kind)) && !kinds.some((kind) => list.includes(kind) && pictureChanged(project, team, kind))
  const logos = snes
    ? snesPicturesSupported(project.bytes, project.teams.length) && !(team in (project.snesPictures?.logos ?? {})) && !(team in (project.snesPictures?.centreIce ?? {}))
    : kept(LOGOS)
  // The SNES banners are lettered by the game with the Banner name, which follows the location.
  const banners = !samePlace && kept(BANNERS)
  if (!logos && !banners) return notice ? <p className="note">{notice}</p> : null

  const place = project.teams[team].names[0].trim()
  const lettering = measureLettering(place)
  const canLetter = banners && isGenesis94(project.game) && lettering.text !== '' && lettering.tooWide === 0
  const letter = () => {
    const made = letterSeasonBanners(project, [{ slot: team, before: opened.teams[team].names[0], now: place }])
    if (made.lettered.length === 0) {
      setNotice('The banners could not be lettered here. See Logos and banners.')
      return
    }
    onChange(made.project)
    setNotice(`The banners now say ${lettering.text}.${made.roomGiven?.grew ? ` The ROM grew to ${made.roomGiven.grew / 0x100000} MB to make room.` : ''} Undo takes it back.`)
  }
  const what = banners && logos ? 'banners and logos are pictures, so they' : banners ? 'banners are pictures, so they' : 'logos are pictures, so they'
  return (
    <p className="notice">
      This team's {what} still show {samePlace ? 'the old team' : opened.teams[team].names[0].trim()}.{' '}
      {canLetter && (
        <>
          <button onClick={letter}>Put {place} on the banners</button>{' '}
        </>
      )}
      <button onClick={() => goTo({ page: team, find: [snes ? '=Logos' : '=Logos and banners'] })}>{banners ? 'Go to logos and banners' : 'Go to the logos'}</button>{' '}
      {notice && <span className="note">{notice}</span>}
    </p>
  )
}
