// Bringing one team in from another ROM: a team an owner edited in their own
// copy, or one carried over from last season.

import {
  banner,
  bannerColors,
  bannerSharedWith,
  bannerKindsSupported,
  bannersEditable,
  bannersSupported,
  menuLogo,
  menuLogoPalette,
  menuLogoStart,
  rinkLogo,
  rinkLogosSupported,
  visitorBannersApart,
  withBanner,
  withBannerColors,
  withRinkLogo,
  pictureToImage,
  writeGraphics,
  type BannerKind,
} from './graphics'
import { SNES_COLORS } from './color'
import { scoreLogoFromImage, snesScoreLogo, snesScoreLogosSupported, withoutSnesScoreLogo, withSnesScoreLogo, blankScoreLogo } from './snesscorelogos'
import {
  centreIceInOwnColours,
  NO_SNES_PICTURE_EDITS,
  snesCentreIce,
  snesCentreIceFromImage,
  snesCentreIceSharedWith,
  snesLogo,
  snesPicturesSupported,
  withSnesCentreIceColours,
  writeSnesPictures,
} from './snespictures'
import { convertAttributes, convertWeight, isHandedFighting, isRating, weightBase, type AttributeKind } from './attributes'
import { NHL94 } from './games'
import { importPhotos } from './photoimport'
import { snesBlockColours, withSnesBlockColours } from './snesblockcolours'
import { snesPlaceNameRoom } from './snesplacenames'
import { HACK_PARTS, hackState, narrowRating, widenRating } from './hacks'
import { detectSnesHacks } from './sneshacks'
import type { RomProject } from './rom'
import { sameSnesSong } from './snessongs'
import { MAX_ROSTER } from './roster'
import { goalieCount, teamDisplayName } from './team'

export interface ImportParts {
  names: boolean
  // Players, positions and lines, which only make sense together.
  roster: boolean
  colours: boolean
  pictures: boolean
  // Player photos, which come only with the roster: a photo is for a place on it.
  photos?: boolean
}

export const ALL_PARTS: ImportParts = { names: true, roster: true, colours: true, pictures: true, photos: true }

// Each strip colour of one game, by the other game's entry for the same part of the player (games.ts' labels; -1:
// none, kept as the team has it). NHL 94: 0 ice, 1 blade, 2 boots and gloves, 3 to 5 pants dark to light, 6 and 7
// face, 8 and 9 trim, 10 shoulders, 11 to 13 helmet and body medium, light, dark, 14 stick, 15 shadow. NHL '95 (Match
// Viewer): 0 ice, 1 blades, 2 and 3 helmet and body light and dark, 4 its main colour, 5 and 6 face, 7 and 8 goalie
// pads and mask, 9 gloves and boots, 10 shoulders, 11 and 12 pants light and dark, 13 stripe, 14 stick, 15 shadow.
const STRIP_TO_95 = [0, 1, 12, 13, 11, 6, 7, -1, -1, 2, 10, 5, 3, 8, 14, 15]
const STRIP_TO_94 = [0, 1, 9, 12, 12, 11, 5, 6, 13, 13, 10, 4, 2, 3, 14, 15]

// Colours 5 and up of a menu logo's 16 are its own; see graphics.ts.
const LOGO_OWN_COLORS_FROM = 5

export interface ImportResult {
  project: RomProject
  // What was brought in, and anything that could not be.
  notes: string[]
}

// Replaces parts of team `to` in `project` with team `from` of `other`.
export function importTeam(project: RomProject, other: RomProject, from: number, to: number, parts: ImportParts): ImportResult {
  const source = other.teams[from]
  let team = project.teams[to]
  if (!source || !team) throw new Error('That team is not in the ROM.')
  const notes: string[] = []

  if (parts.names) {
    // On the SNES the banner name comes too, between ROMs that keep one.
    team = {
      ...team,
      names: source.names,
      placeName: team.placeName !== undefined && source.placeName !== undefined ? source.placeName : team.placeName,
      // A team's organ songs come with its names, where both ROMs have them (on the Genesis, both NHL 94 or both
      // NHL '95, which number their songs differently); on the SNES each as the same song in this ROM, where it has it.
      songs: team.songs && source.songs && project.game.edition === other.game.edition ? source.songs.slice() : team.songs,
      snesSongs:
        team.snesSongs && source.snesSongs
          ? source.snesSongs.map((pointer, slot) => sameSnesSong(other.bytes, pointer, project.bytes) ?? team.snesSongs![slot])
          : team.snesSongs,
    }
    notes.push('Names brought in.')
    // A longer banner name may not fit the room the banner names share.
    if (team.placeName !== undefined && project.teams.every((t) => t.placeName !== undefined)) {
      const room = snesPlaceNameRoom(project.bytes, project.teams.map((t, i) => (i === to ? team.placeName! : t.placeName!)), project.layout)
      if (room && room.used > room.room) {
        notes.push(`Its banner name, ${team.placeName}, needs ${room.used - room.room} bytes more than the banner names have room for, so the banners keep the old one until some are shortened (Banner name, on the team pages).`)
      }
    }
  }
  if (parts.roster) {
    if (source.players.length > MAX_ROSTER) throw new Error(`${teamDisplayName(source)} has more players than a team can hold.`)
    team = {
      ...team,
      players: source.players,
      forwards: source.forwards,
      defense: source.defense,
      goalieNibbles: source.goalieNibbles,
      teamBytes: source.teamBytes,
      // The SNES game's overall rating as it shows it, kept with the team, goes with the players it rates.
      shownOverall: team.shownOverall !== undefined && source.shownOverall !== undefined ? source.shownOverall : team.shownOverall,
      // A line keeps its last, unused byte; its seven positions come across.
      lines: team.lines.map((line, l) => (source.lines[l] ? [...source.lines[l].slice(0, 7), ...line.slice(7)] : line)),
    }
    notes.push(`Roster and lines brought in: ${source.players.length} players.`)
    // The power play and penalty kill fix changes which half of the team's
    // second rating byte the game reads for each. Where one ROM has it and
    // the other not, the halves are swapped, so the team plays as it did.
    const [theirFix, ourFix] = [ppPkFixed(other), ppPkFixed(project)]
    if (theirFix !== null && ourFix !== null && theirFix !== ourFix) {
      const [first, second, third] = team.teamBytes
      team = { ...team, teamBytes: [first, ((second & 0x0f) << 4) | (second >> 4), third] }
      notes.push(
        `The other ROM ${theirFix ? 'has' : 'does not have'} the power play and penalty kill fix and this one ${ourFix ? 'does' : 'does not'}, so the team's power play and penalty kill ratings were swapped to play as they did.`,
      )
    } else if ((theirFix === null || ourFix === null) && other.game.productCode !== project.game.productCode) {
      notes.push(
        "NOSE4Web cannot tell whether one of the two ROMs has the power play and penalty kill fix, which changes how those two ratings are read, so they came across as stored: check them.",
      )
    }
    // Where the two ROMs are set up for different eras' weights, each player
    // keeps as near as can be the pounds they weighed.
    const [theirs, ours] = [weightBase(other.game.playerAttributeKinds[0]), weightBase(project.game.playerAttributeKinds[0])]
    if (theirs !== null && ours !== null && theirs !== ours) {
      team = { ...team, players: team.players.map((p) => ({ ...p, attributes: p.attributes.map((v, a) => (a === 0 ? convertWeight(v, theirs, ours) : v)) })) }
      notes.push(`The other ROM's weights start at ${theirs} pounds and this one's at ${ours}. Each player's weight was moved to the nearest here.`)
    }
    // NHL 94 and NHL '95 keep the shooting hand the other way round, and stick handling in 7 steps and 16: each player
    // comes across as they played (the weights are done above).
    {
      const goalies = goalieCount(team)
      let hands = false
      let stickHandling = false
      const players = team.players.map((p, i) => {
        const [theirKinds, ourKinds] = i < goalies ? [other.game.goalieAttributeKinds, project.game.goalieAttributeKinds] : [other.game.playerAttributeKinds, project.game.playerAttributeKinds]
        const done = convertAttributes(p.attributes, theirKinds.map((kind, a) => (a === 0 ? ourKinds[0] : kind)), ourKinds)
        hands ||= done.hands
        stickHandling ||= done.stickHandling
        return { ...p, attributes: done.values }
      })
      if (hands || stickHandling) team = { ...team, players }
      if (hands) notes.push("The two games keep the shooting hand the other way round from each other: each player's was turned, so they shoot as they did.")
      if (stickHandling) notes.push("NHL '95 keeps stick handling in 16 steps and NHL 94 in 7: each player's was restated, so they play as they did.")
    }
    // The two games' 0 to 6 ratings are kept alike, though their screens show them a little differently; the shooting
    // hand and NHL '95's stick handling were converted above.
    const ratings = (kinds: AttributeKind[]) =>
      kinds.slice(1).map((kind) => (isRating(kind) || kind === 'stickHandling95' ? 'rating' : isHandedFighting(kind) ? 'handedFighting' : kind)).join()
    // Between the original 0 to 6 ratings and a ROM hacked for 0 to 15, each
    // rating is restated so that the player plays as they did.
    const [theirScale, ourScale] = [hackState(other), hackState(project)]
    if (theirScale && ourScale && theirScale.choices.wideRatings !== ourScale.choices.wideRatings && ![...theirScale.unknown, ...ourScale.unknown].includes('ratings')) {
      const restate = ourScale.choices.wideRatings ? widenRating : narrowRating
      const goalies = goalieCount(team)
      team = {
        ...team,
        players: team.players.map((p, i) => {
          const kinds = i < goalies ? NHL94.goalieAttributeKinds : NHL94.playerAttributeKinds
          return { ...p, attributes: p.attributes.map((v, a) => (kinds[a] === 'rating' ? restate(v) : v)) }
        }),
      }
      const scale = (wide: boolean) => (wide ? '0 to 15' : '0 to 6')
      notes.push(`The other ROM rates players from ${scale(theirScale.choices.wideRatings)} and this one from ${scale(ourScale.choices.wideRatings)}. Each rating was restated on this ROM's scale.`)
    } else if (ratings(project.game.playerAttributeKinds) !== ratings(other.game.playerAttributeKinds)) {
      notes.push('The two ROMs rate players on different scales. The attributes came across as the values stored, so they will need adjusting.')
    }
  }
  // The Genesis and SNES games give their 16 strip colours different jobs.
  if (parts.colours && (project.game.platform !== other.game.platform || source.palette.length !== team.palette.length)) {
    notes.push('Colours were not brought in: the two games keep them in different ways.')
  } else if (parts.colours && (project.game.edition === 95) !== (other.game.edition === 95)) {
    // NHL 94 and NHL '95 give them different jobs too: each goes to the job it has here.
    const map = project.game.edition === 95 ? STRIP_TO_95 : STRIP_TO_94
    const remap = (strip: number[], own: number[]) => map.map((from, i) => (from < 0 ? own[i] : strip[from]))
    team = { ...team, palette: [...remap(source.palette.slice(0, 16), team.palette.slice(0, 16)), ...remap(source.palette.slice(16), team.palette.slice(16))] }
    notes.push(
      project.game.edition === 95
        ? "Home and away colours brought in, each moved to the part of the player it colours in NHL '95, which gives them different jobs from NHL 94; the goalie pads and mask kept this team's. Check them."
        : "Home and away colours brought in, each moved to the part of the player it colours in NHL 94, which gives them different jobs from NHL '95. Check them.",
    )
  } else if (parts.colours) {
    team = { ...team, palette: source.palette }
    notes.push('Home and away colours brought in.')
  }
  let next: RomProject = { ...project, teams: project.teams.map((t, i) => (i === to ? team : t)) }
  // On the SNES the team's block, its name banner, has colours of its own, which come with its strips.
  if (parts.colours && project.game.platform === 'snes' && other.game.platform === 'snes') {
    const block = snesBlockColours(other, from)
    if (block && snesBlockColours(next, to)) {
      try {
        next = withSnesBlockColours(next, to, block)
        notes.push('Its name banner colours brought in.')
      } catch (e) {
        notes.push(`Its name banner colours were left alone: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
  }

  if (parts.pictures && project.game.platform === 'snes' && other.game.platform === 'snes') {
    next = importSnesPictures(next, other, from, to, notes)
  } else if (parts.pictures && project.game.platform !== other.game.platform) {
    notes.push('Logos and banners were left alone: the two games keep them in different ways.')
  } else if (parts.pictures) {
    if (!project.graphicsSupported || !other.graphicsSupported) {
      notes.push('Logos and banners were left alone: one of the two ROMs keeps them in a way the editor cannot read.')
    } else {
      next = importPictures(next, other, from, to, notes)
    }
  }
  if (parts.photos) {
    if (parts.roster) next = importPhotos(next, other, from, to, notes)
    else notes.push('Player photos were left alone: they come only with the roster, since each is for a place on it.')
  }
  return { project: next, notes }
}

function importPictures(project: RomProject, other: RomProject, from: number, to: number, notes: string[]): RomProject {
  let next = project
  // Each picture is tried on its own, so one that does not fit does not stop the rest.
  const attempt = (name: string, make: (current: RomProject) => RomProject) => {
    try {
      const made = make(next)
      writeGraphics(made.bytes.slice(), made.game, made.graphics)
      next = made
      notes.push(`${name} brought in.`)
    } catch (e) {
      notes.push(`${name} left alone: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  if (rinkLogosSupported(project) && rinkLogosSupported(other)) {
    attempt('Centre ice logo', (p) => ({ ...p, graphics: withRinkLogo(p, to, rinkLogo(other, from)) }))
  } else if (rinkLogosSupported(project) || rinkLogosSupported(other)) {
    notes.push("Centre ice logo left alone: the editor does not read one of the two ROMs' centre ice logos.")
  }
  attempt('Menu logo', (p) => {
    const palette = menuLogoStart(p, to)
    menuLogoPalette(other, from).forEach((word, i) => {
      if (i < LOGO_OWN_COLORS_FROM) return
      palette[i] = word
      if (palette.length > 16) palette[16 + i] = word
    })
    return {
      ...p,
      graphics: {
        ...p.graphics,
        menuLogos: { ...p.graphics.menuLogos, [to]: menuLogo(other, from) },
        menuPalettes: { ...p.graphics.menuPalettes, [to]: withBannerColors(palette, bannerColors(p, to)) },
      },
    }
  })
  attempt('Menu banner colours', (p) => ({
    ...p,
    graphics: {
      ...p.graphics,
      menuPalettes: {
        ...p.graphics.menuPalettes,
        [to]: withBannerColors(p.graphics.menuPalettes[to] ?? menuLogoStart(p, to), bannerColors(other, from)),
      },
    },
  }))

  if (!bannersSupported(project) || !bannersSupported(other)) {
    notes.push('Banners left alone: one of the two ROMs keeps them in a way the editor cannot follow.')
    return next
  }
  const banners: [BannerKind, BannerKind, string][] = [
    ['menu', 'menu', visitorBannersApart(project) ? 'Menu banner (home)' : 'Menu banner'],
    ['game', 'game', 'In-game banner'],
  ]
  const [ourKinds, theirKinds] = [bannerKindsSupported(project), bannerKindsSupported(other)]
  if (ourKinds.includes('pause') || theirKinds.includes('pause')) banners.push(['pause', 'pause', 'Pause screen banner'])
  // A ROM without visitor banners of its own shows its menu banner for both sides.
  if (visitorBannersApart(project)) banners.push([visitorBannersApart(other) ? 'visitor' : 'menu', 'visitor', 'Menu banner (visitor)'])
  // The other way round, the home one goes to both sides, whatever it says (CDL 12's say HOME and VISITORS).
  else if (visitorBannersApart(other)) notes.push('The other ROM has separate menu banners for the home and visiting team, and this one shows the same banner on both sides, so it gets the home one. If that says Home, change it on the team page.')
  for (const [theirs, ours, name] of banners) {
    if (!ourKinds.includes(ours) || !theirKinds.includes(theirs)) {
      notes.push(`${name} left alone: one of the two ROMs has none the editor can follow.`)
    } else if (project.game.edition !== other.game.edition) {
      // NHL 94's and NHL '95's banners are drawn in colours that mean different things.
      notes.push(`${name} left alone: NHL 94's and NHL '95's banners are not drawn the same way.`)
    } else if (banner(project, ours, to).width !== banner(other, theirs, from).width) {
      notes.push(`${name} left alone: the two ROMs' banners are not the same size.`)
    } else if (!bannersEditable(project, ours)) {
      notes.push(`${name} left alone: this ROM keeps it in a way the editor cannot change.`)
    } else if (bannerSharedWith(project, ours, to).length > 1) {
      notes.push(`${name} left alone: in this ROM every team shows the same one. Give the logos and banners more room first if each team should have its own.`)
    } else {
      attempt(name, (p) => ({ ...p, graphics: withBanner(p, ours, to, banner(other, theirs, from)) }))
    }
  }
  return next
}

// The SNES game's team logo, centre ice logo and score logo, each tried on
// its own. The centre ice logo is matched to the colours this team's is drawn
// in (or, where it has colours of its own, given the colours it shows), and
// goes to the teams that share it here too, as on the team page.
function importSnesPictures(project: RomProject, other: RomProject, from: number, to: number, notes: string[]): RomProject {
  let next = project
  const [ours, theirs] = [project.teams.length, other.teams.length]
  const attempt = (name: string, make: (current: RomProject) => RomProject) => {
    try {
      const made = make(next)
      writeSnesPictures(made.bytes.slice(), made.teams.length, made.snesPictures ?? NO_SNES_PICTURE_EDITS)
      next = made
      notes.push(`${name} brought in.`)
    } catch (e) {
      notes.push(`${name} left alone: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  if (!snesPicturesSupported(project.bytes, ours) || !snesPicturesSupported(other.bytes, theirs)) {
    notes.push('Logos were left alone: one of the two ROMs keeps them in a way the editor cannot read.')
  } else {
    const theirEdits = other.snesPictures ?? NO_SNES_PICTURE_EDITS
    attempt('Team logo', (p) => {
      const edits = p.snesPictures ?? NO_SNES_PICTURE_EDITS
      return { ...p, snesPictures: { ...edits, logos: { ...edits.logos, [to]: snesLogo(other.bytes, theirs, theirEdits, from) } } }
    })
    const shared = snesCentreIceSharedWith(project.bytes, ours, to)
    const sharedNote = shared.length > 0 ? ` (and for ${shared.map((t) => teamDisplayName(project.teams[t])).join(', ')}, which share it here)` : ''
    attempt(`Centre ice logo${sharedNote}`, (p) => {
      const edits = p.snesPictures ?? NO_SNES_PICTURE_EDITS
      const source = snesCentreIce(other.bytes, theirs, theirEdits, from, other.rinkPalette)
      const like = snesCentreIce(p.bytes, ours, edits, to, p.rinkPalette)
      let bytes = p.bytes
      let picture
      if (like.ownColours) {
        const own = centreIceInOwnColours(source.picture, source.palette, source.ownColours, source.titleRow)
        bytes = p.bytes.slice()
        withSnesCentreIceColours(bytes, ours, to, own.colours, own.titleRow)
        picture = own.picture
      } else {
        picture = snesCentreIceFromImage(pictureToImage(source.picture, source.palette, SNES_COLORS), source.picture.width, source.picture.height, like)
      }
      const centreIce = { ...edits.centreIce }
      for (const t of [to, ...shared]) centreIce[t] = picture
      return { ...p, bytes, snesPictures: { ...edits, centreIce } }
    })
  }
  if (snesScoreLogosSupported(project)) {
    const logo = snesScoreLogosSupported(other) ? snesScoreLogo(other, from) : null
    if (!snesScoreLogosSupported(other)) {
      notes.push('Score logo left alone: the other ROM has no score logos.')
    } else if (!logo) {
      attempt('Score logo (the team shows its letters)', (p) => (snesScoreLogo(p, to) ? withoutSnesScoreLogo(p, to) : p))
    } else {
      attempt('Score logo', (p) => {
        // Matched to this ROM's black and ring, which every score logo shares.
        const made = scoreLogoFromImage(pictureToImage(logo.picture, logo.palette, SNES_COLORS), logo.picture.width, logo.picture.height, (snesScoreLogo(p, to) ?? blankScoreLogo()).palette)
        return withSnesScoreLogo(p, to, made.picture, made.palette)
      })
    }
  }
  return next
}

// Whether a ROM has the power play and penalty kill fix, or null where it has other code there.
function ppPkFixed(project: RomProject): boolean | null {
  if (project.game.platform === 'snes') {
    const state = detectSnesHacks(project.bytes)
    return state.unknown.includes('ppPkFix') ? null : state.choices.ppPkFix
  }
  const state = hackState(project)
  if (!state) return null
  return state.unknown.includes(HACK_PARTS.ppPkFix) ? null : state.choices.ppPkFix
}

// The teams two ROMs share, by name: the same place and nickname, or failing that the same nickname where each ROM
// has only one team by it (the Mighty Ducks of Anaheim in one, the Anaheim Mighty Ducks in the other). Each team
// here is matched at most once.
export function teamsByName(project: RomProject, other: RomProject): { from: number; to: number }[] {
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '')
  const full = (p: RomProject) => p.teams.map((t) => plain(teamDisplayName(t)))
  const nick = (p: RomProject) => p.teams.map((t) => plain(t.names[2] ?? ''))
  const [ourFull, theirFull, ourNick, theirNick] = [full(project), full(other), nick(project), nick(other)]
  const pairs: { from: number; to: number }[] = []
  const usedFrom = new Set<number>()
  const usedTo = new Set<number>()
  const add = (from: number, to: number) => {
    pairs.push({ from, to })
    usedFrom.add(from)
    usedTo.add(to)
  }
  ourFull.forEach((name, to) => {
    const from = theirFull.findIndex((n, i) => n !== '' && n === name && !usedFrom.has(i))
    if (from >= 0) add(from, to)
  })
  const once = (list: string[], name: string) => list.filter((n) => n === name).length === 1
  ourNick.forEach((name, to) => {
    if (usedTo.has(to) || name === '' || !once(ourNick, name) || !once(theirNick, name)) return
    const from = theirNick.indexOf(name)
    if (!usedFrom.has(from)) add(from, to)
  })
  return pairs.sort((a, b) => a.to - b.to)
}

export interface TeamsResult {
  project: RomProject
  // For each team, what was brought in and what was not.
  notes: { team: number; notes: string[] }[]
}

// Brings colours and pictures (logos, banners, banner colours) in for many teams at once, each from its team in the
// other ROM. Names, rosters and photos stay as they are.
export function importTeams(project: RomProject, other: RomProject, pairs: { from: number; to: number }[], parts: Pick<ImportParts, 'colours' | 'pictures'>): TeamsResult {
  let next = project
  const notes: TeamsResult['notes'] = []
  for (const { from, to } of pairs) {
    const result = importTeam(next, other, from, to, { names: false, roster: false, photos: false, colours: parts.colours, pictures: parts.pictures })
    next = result.project
    notes.push({ team: to, notes: result.notes })
  }
  return { project: next, notes }
}
