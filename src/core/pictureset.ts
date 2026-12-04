// Team pictures as image files: one at a time, or every team's as a set.

import {
  banner,
  bannerPalette,
  bannerSharedWith,
  bannersEditable,
  bannerKindsSupported,
  LOGO_COLORS,
  LOGO_FIRST_COLOR,
  menuLogo,
  menuLogoFromImage,
  menuLogoPalette,
  menuLogoStart,
  NoRoomError,
  pictureFromImage,
  pictureToImage,
  rinkLogo,
  rinkLogoSharedWith,
  rinkLogosSupported,
  visitorBannersApart,
  withBanner,
  withMenuLogo,
  withRinkLogo,
  writeGraphics,
  type BannerKind,
  type GraphicsEdits,
  type Picture,
} from './graphics'
import { colorRgb, nearestColorWord } from './color'
import { fitBanner, fitLogo, fittedNote, withFewerColours } from './fitpicture'
import type { RomProject } from './rom'
import { teamDisplayName } from './team'

// The menu logo's two fixed colours, and a colour as the Genesis shows it.
const WHITE_AND_BLACK = [[255, 255, 255], [0, 0, 0]]
const genesisRgb = (rgb: number[]) => [...colorRgb(nearestColorWord('#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('')))]

export type PictureKind = 'rinkLogo' | 'menuLogo' | 'menuBanner' | 'visitorBanner' | 'gameBanner' | 'pauseBanner'

// `file` ends the name of a picture's file, as "_players" does a spreadsheet's.
const KINDS: { kind: PictureKind; file: string }[] = [
  { kind: 'rinkLogo', file: 'rink_logo' },
  { kind: 'menuLogo', file: 'menu_logo' },
  { kind: 'menuBanner', file: 'menu_banner' },
  { kind: 'visitorBanner', file: 'visitor_banner' },
  { kind: 'gameBanner', file: 'game_banner' },
  { kind: 'pauseBanner', file: 'pause_banner' },
]

const BANNER_KINDS: Partial<Record<PictureKind, BannerKind>> = { menuBanner: 'menu', visitorBanner: 'visitor', gameBanner: 'game', pauseBanner: 'pause' }
const ALL_COLORS = Array.from({ length: 15 }, (_, i) => i + 1)
// A menu banner leaves colours 3 and 4 to the other team's banner beside it.
const MENU_BANNER_COLORS = ALL_COLORS.filter((color) => color !== 3 && color !== 4)
// NHL '95's menu banners have only the team's stripes (1, 2), white (5) and black (6): Game Setup sets 1, 2 and 5
// in the line it draws each team's in, and the rest of that line is the screen's own.
const MENU_BANNER_COLORS_95 = [1, 2, 5, 6]
const menuBannerColors = (project?: Pick<RomProject, 'game'>) => (project?.game.edition === 95 ? MENU_BANNER_COLORS_95 : MENU_BANNER_COLORS)

// The kinds of picture this ROM has for each team.
export function pictureKinds(project: RomProject): PictureKind[] {
  const banners = bannerKindsSupported(project)
  const rink = rinkLogosSupported(project)
  return KINDS.map((k) => k.kind).filter((kind) => {
    const bannerKind = BANNER_KINDS[kind]
    return bannerKind ? banners.includes(bannerKind) : kind === 'rinkLogo' ? rink : true
  })
}

export function pictureTitle(project: RomProject, kind: PictureKind): string {
  const apart = visitorBannersApart(project)
  return {
    rinkLogo: 'Centre ice logo',
    menuLogo: 'Menu logo',
    menuBanner: apart ? 'Menu banner (home)' : 'Menu banner',
    visitorBanner: 'Menu banner (visitor)',
    gameBanner: 'In-game banner',
    pauseBanner: 'Pause screen banner',
  }[kind]
}

export function pictureEditable(project: RomProject, kind: PictureKind): boolean {
  const bannerKind = BANNER_KINDS[kind]
  return bannerKind ? bannersEditable(project, bannerKind) : true
}

// The teams a picture is replaced for along with this one.
export function pictureSharedWith(project: RomProject, team: number, kind: PictureKind): number[] {
  const bannerKind = BANNER_KINDS[kind]
  if (bannerKind) return bannerSharedWith(project, bannerKind, team)
  return kind === 'rinkLogo' ? rinkLogoSharedWith(project, team) : [team]
}

// A team's picture as it stands, and the 16 colours it is drawn with.
export function currentPicture(project: RomProject, team: number, kind: PictureKind): { picture: Picture; palette: number[] } {
  const bannerKind = BANNER_KINDS[kind]
  if (bannerKind) return { picture: banner(project, bannerKind, team), palette: bannerPalette(project, bannerKind, team) }
  if (kind === 'menuLogo') return { picture: menuLogo(project, team), palette: menuLogoPalette(project, team) }
  return { picture: rinkLogo(project, team), palette: project.teams[team].palette.slice(0, 16) }
}

// The colours a picture may be painted in, by number. A menu logo has white
// (5) and black (6), which every team shares, and nine of its own.
export function paintableColours(kind: PictureKind, project?: Pick<RomProject, 'game'>): number[] {
  if (kind === 'menuLogo') return [5, 6, ...Array.from({ length: LOGO_COLORS }, (_, i) => LOGO_FIRST_COLOR + i)]
  return kind === 'menuBanner' || kind === 'visitorBanner' ? menuBannerColors(project) : ALL_COLORS
}

// The colours of a picture that can be changed along with it: a menu
// logo's own. The others' are the team's home colours, the banner colours
// and the in-game banners' shared ones, changed where those are.
export function ownColours(kind: PictureKind): number[] {
  return kind === 'menuLogo' ? Array.from({ length: LOGO_COLORS }, (_, i) => LOGO_FIRST_COLOR + i) : []
}

// The edits with a team's picture replaced by one painted in the editor, and
// for a menu logo its colours as `palette` has them.
export function withPainted(project: RomProject, team: number, kind: PictureKind, picture: Picture, palette?: number[]): GraphicsEdits {
  const bannerKind = BANNER_KINDS[kind]
  if (bannerKind) return withBanner(project, bannerKind, team, picture)
  if (kind === 'rinkLogo') return withRinkLogo(project, team, picture)
  return withMenuLogo(project, team, picture, palette ?? menuLogoPalette(project, team))
}

export interface ImageData {
  rgba: Uint8Array | Uint8ClampedArray
  width: number
  height: number
}

// The edits with a team's picture replaced by an image, and anything worth
// telling the user about how the image was fitted to the game's limits.
export function withPictureFromImage(
  project: RomProject,
  team: number,
  kind: PictureKind,
  image: ImageData,
): { graphics: GraphicsEdits; note: string } {
  const { picture: old, palette } = currentPicture(project, team, kind)
  const sized = fittedNote(image, old.width, old.height)
  const bannerKind = BANNER_KINDS[kind]
  if (bannerKind) {
    const fitted = fitBanner(image, old.width, old.height)
    if (!fitted) {
      throw new Error(`The image is ${image.width} by ${image.height} pixels. This picture has to be ${old.width} by ${old.height}, or bigger in the same shape.`)
    }
    const colors = bannerKind === 'menu' || bannerKind === 'visitor' ? menuBannerColors(project) : ALL_COLORS
    const picture = pictureFromImage(fitted.rgba, old.width, old.height, palette, colors, old)
    return { graphics: withBanner(project, bannerKind, team, picture), note: sized }
  }
  // A logo of any size is made to fit (fitpicture.ts).
  const fitted = fitLogo(image, old.width, old.height)
  if (kind === 'rinkLogo') {
    const picture = pictureFromImage(fitted.rgba, old.width, old.height, palette, ALL_COLORS, old)
    return { graphics: withRinkLogo(project, team, picture), note: `${sized} Matched to the home colours.`.trim() }
  }
  const fewer = sized ? withFewerColours(fitted, LOGO_COLORS, WHITE_AND_BLACK, genesisRgb) : fitted
  const logo = menuLogoFromImage(fewer.rgba, old.width, old.height, menuLogoStart(project, team))
  return {
    graphics: {
      ...project.graphics,
      menuLogos: { ...project.graphics.menuLogos, [team]: logo.picture },
      menuPalettes: { ...project.graphics.menuPalettes, [team]: logo.palette },
    },
    note:
      logo.colorsFound > LOGO_COLORS
        ? `Besides white and black the image had ${logo.colorsFound} colours, and a logo can hold ${LOGO_COLORS}; the least used were merged into the nearest.`
        : sized,
  }
}

// ----------------------------------------------------------------- the set

const cleanName = (text: string) => text.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

// "03_Buffalo_Sabres_menu_logo.png". The number is what an import goes by,
// so a team can be renamed without its pictures going astray.
export function pictureFileName(project: RomProject, team: number, kind: PictureKind): string {
  const file = KINDS.find((k) => k.kind === kind)!.file
  return `${String(team + 1).padStart(2, '0')}_${cleanName(teamDisplayName(project.teams[team]))}_${file}.png`
}

// `name` is the team name in the middle of the file's name, as it was written there.
export function identifyPictureFile(fileName: string): { team: number; name: string; kind: PictureKind } | null {
  const base = fileName.replace(/^.*[\\/]/, '')
  const match = /^(\d+)_(?:(.*)_)?(rink_logo|menu_logo|menu_banner|visitor_banner|game_banner|pause_banner)\.png$/i.exec(base)
  if (!match) return null
  const kind = KINDS.find((k) => k.file === match[3].toLowerCase())!.kind
  return { team: Number(match[1]) - 1, name: match[2] ?? '', kind }
}

// Every team's pictures, named for a set. A picture several teams share is
// in the set once, under the first of them, so that it has one file to edit
// and no stale copies to undo the edit when the set is brought back in.
export function pictureSet(project: RomProject): { name: string; picture: Picture; palette: number[] }[] {
  const kinds = pictureKinds(project)
  return project.teams.flatMap((_, team) =>
    kinds
      .filter((kind) => pictureSharedWith(project, team, kind)[0] === team)
      .map((kind) => ({ name: pictureFileName(project, team, kind), ...currentPicture(project, team, kind) })),
  )
}

export interface PictureSetResult {
  project: RomProject
  // Titles of what was replaced, such as "Boston Bruins: Menu logo".
  replaced: string[]
  // Files whose picture is the same as the one in the editor already.
  unchanged: number
  // Files that could not be used, and why.
  problems: string[]
}

const sameLook = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.length === b.length && a.every((v, i) => v === b[i])

// Brings in a set of picture files. A file that shows what the editor has
// already is skipped, so an exported set comes back in without changing
// anything, and only the pictures that were edited are replaced.
export interface PictureSetOptions {
  // Go by the team name in each file's name, not by its number. For sets made
  // from a ROM that lists the same teams in another order.
  byName?: boolean
}

export function importPictureSet(project: RomProject, files: ({ name: string } & ImageData)[], options: PictureSetOptions = {}): PictureSetResult {
  const problems: string[] = []
  const kinds = pictureKinds(project)
  const named = project.teams.map((team) => cleanName(teamDisplayName(team)).toLowerCase())
  let unchanged = 0
  const changes: { team: number; kind: PictureKind; image: ImageData; title: string; name: string }[] = []
  const seen = new Set<string>()

  for (const file of files) {
    const found = identifyPictureFile(file.name)
    if (!found) {
      problems.push(`${file.name}: the name does not say which team and picture it is. It should look like 03_Team_menu_logo.png.`)
      continue
    }
    const { kind } = found
    let { team } = found
    if (options.byName) {
      const matches = named.flatMap((name, index) => (name === found.name.toLowerCase() ? [index] : []))
      // Where two teams share a name, the file's number says which, if it is one of them.
      if (matches.length === 0 || (matches.length > 1 && !matches.includes(team))) {
        const what = found.name.replace(/_/g, ' ')
        problems.push(
          matches.length === 0
            ? `${file.name}: this ROM has no team called ${what || '(no name)'}.`
            : `${file.name}: this ROM has more than one team called ${what}, and the file's number is not one of them.`,
        )
        continue
      }
      if (!matches.includes(team)) team = matches[0]
    }
    if (team < 0 || team >= project.teams.length) {
      problems.push(`${file.name}: this ROM has no team ${team + 1}.`)
      continue
    }
    if (!kinds.includes(kind)) {
      problems.push(`${file.name}: this ROM has no separate banner for the visiting team.`)
      continue
    }
    if (seen.has(`${team} ${kind}`)) {
      problems.push(`${file.name}: there is more than one file for this picture. The first was used.`)
      continue
    }
    seen.add(`${team} ${kind}`)
    const title = `${teamDisplayName(project.teams[team])}: ${pictureTitle(project, kind)}`
    try {
      // Judged against the pictures as they were before any of the set came
      // in, so one changed file among a team's shared pictures is not undone
      // by the unchanged files of the teams that share it.
      const made = withPictureFromImage(project, team, kind, file)
      const before = currentPicture(project, team, kind)
      const after = currentPicture({ ...project, graphics: made.graphics }, team, kind)
      if (sameLook(pictureToImage(before.picture, before.palette), pictureToImage(after.picture, after.palette))) unchanged++
      else if (!pictureEditable(project, kind)) problems.push(`${file.name}: this ROM keeps that picture in a way the editor cannot change.`)
      else changes.push({ team, kind, image: file, title, name: file.name })
    } catch (e) {
      problems.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const fits = (candidate: RomProject) => {
    writeGraphics(candidate.bytes.slice(), candidate.game, candidate.graphics)
    return candidate
  }
  const apply = (onto: RomProject, change: (typeof changes)[number]): RomProject => ({
    ...onto,
    graphics: withPictureFromImage(onto, change.team, change.kind, change.image).graphics,
  })

  let next = project
  const replaced: string[] = []
  try {
    // Usually everything fits, and one check of the lot is enough.
    next = fits(changes.reduce(apply, project))
    replaced.push(...changes.map((change) => change.title))
  } catch {
    // Otherwise each is tried in turn, to keep all that do fit.
    for (const change of changes) {
      try {
        next = fits(apply(next, change))
        replaced.push(change.title)
      } catch (e) {
        const hint = e instanceof NoRoomError ? ' Give the logos and banners more room on any team\'s page, then import again.' : ''
        problems.push(`${change.name}: ${e instanceof Error ? e.message : String(e)}${hint}`)
      }
    }
  }
  return { project: next, replaced, unchanged, problems }
}
