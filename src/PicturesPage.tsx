import { useState } from 'react'
import { importPictureSet, pictureKinds, pictureSet, pictureTitle, type PictureSetResult } from './core/pictureset'
import { anyPhotos, identifyPhotoFile, importPhotoSet, photoSet } from './core/photoset'
import type { RomProject } from './core/rom'
import { importSnesPictureSet, snesPictureKinds, snesPictureSet, snesPictureTitle } from './core/snespictureset'
import { SNES_COLORS } from './core/color'
import { importScreenSet, isScreenFile, screenImage, screenSet } from './core/screenset'
import { createZip, isZip, readZip } from './core/zip'
import { download } from './download'
import { pictureToPng, readImage, rgbaToPng } from './images'
import { PageHelp } from './PageHelp'

interface Props {
  project: RomProject
  // Starts the name of the zip file, as it does the spreadsheet files.
  setName: string
  onChange: (project: RomProject) => void
}

const SHOWN = 60
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

export function PicturesPage({ project, setName, onChange }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<PictureSetResult | null>(null)
  // The ROM's new size in MB, where new photos made it grow.
  const [grew, setGrew] = useState(0)
  // Whether files go to the team named in them, or to the team at their number.
  const [byName, setByName] = useState(false)
  // The SNES game's logos, centre ice logos and score logos; the Genesis game's logos and banners.
  const snes = project.game.platform === 'snes'
  const snesKinds = snesPictureKinds(project)
  const logos = snes ? snesKinds.length > 0 : project.graphicsSupported
  const titles = snes ? snesKinds.map((kind) => snesPictureTitle(kind)) : logos ? pictureKinds(project).map((kind) => pictureTitle(project, kind)) : []
  const set = snes ? snesPictureSet(project) : logos ? pictureSet(project) : []
  const what = snes ? 'logos' : 'logos and banners'
  const photos = photoSet(project)
  // The whole screens: title, main menu background, rinks.
  const screens = screenSet(project)

  async function exportAll() {
    setBusy(true)
    setError('')
    try {
      const files = []
      for (const entry of set) files.push({ name: entry.name, data: await pictureToPng(entry.picture, entry.palette, snes ? SNES_COLORS : undefined) })
      for (const entry of photos) files.push({ name: entry.name, data: await pictureToPng(entry.picture, entry.palette, entry.format) })
      for (const entry of screens) files.push({ name: entry.name, data: await rgbaToPng(screenImage(entry), entry.picture.width, entry.picture.height) })
      download(createZip(files), `${setName}_pictures.zip`, 'application/zip')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  async function importFiles(chosen: File[]) {
    if (chosen.length === 0) return
    setBusy(true)
    setError('')
    setResult(null)
    try {
      // Zip files are opened up; anything else is taken as a picture itself.
      const files: { name: string; data: Uint8Array }[] = []
      for (const file of chosen) {
        const data = new Uint8Array(await file.arrayBuffer())
        if (isZip(data)) files.push(...(await readZip(data)))
        else files.push({ name: file.name, data })
      }
      const images = []
      const unreadable: string[] = []
      for (const file of files) {
        // Zips made on a Mac carry hidden files beside the real ones.
        if (/(^|\/)(__MACOSX\/|\._|\.DS_Store$|Thumbs\.db$)/.test(file.name)) continue
        if (!/\.png$/i.test(file.name)) {
          unreadable.push(`${file.name}: not a PNG file, so it was left out.`)
          continue
        }
        try {
          images.push({ name: file.name, ...(await readImage(new Blob([file.data.slice().buffer], { type: 'image/png' }))) })
        } catch {
          unreadable.push(`${file.name}: could not be read as an image.`)
        }
      }
      // Photos and the whole screens are in folders of their own; the rest are logos and banners.
      const screenFiles = images.filter((image) => isScreenFile(image.name))
      const photoFiles = images.filter((image) => !isScreenFile(image.name) && identifyPhotoFile(image.name))
      const pictureFiles = images.filter((image) => !isScreenFile(image.name) && !identifyPhotoFile(image.name))
      const pictures = logos
        ? (snes ? importSnesPictureSet : importPictureSet)(project, pictureFiles, { byName })
        : {
            project,
            replaced: [],
            unchanged: 0,
            problems: pictureFiles.map((file) => `${file.name}: this ROM's ${what} are not in picture files.`),
          }
      const faces = importPhotoSet(pictures.project, photoFiles, byName)
      const whole = importScreenSet(faces.project, screenFiles)
      if (pictures.replaced.length + faces.replaced.length + whole.replaced.length > 0) onChange(whole.project)
      setGrew(whole.project.bytes.length > project.bytes.length ? whole.project.bytes.length / 0x100000 : 0)
      setResult({
        project: whole.project,
        replaced: [...pictures.replaced, ...faces.replaced.map((title) => `${title} (photo)`), ...whole.replaced],
        unchanged: pictures.unchanged + faces.unchanged + whole.unchanged,
        problems: [...unreadable, ...pictures.problems, ...faces.problems, ...whole.problems],
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  return (
    <main className="team help">
      <h2>Picture files</h2>
      <PageHelp help={['picturefiles', 'byname']} guides={['looks']} />
      <p className="note">
        Every team's {logos ? what : ''}
        {logos && anyPhotos(project) ? ', and ' : ''}
        {anyPhotos(project) ? "the players' own photos" : ''}
        {screens.length > 0 ? `, and the whole screens a league makes its own (${screens.map((s) => s.title.toLowerCase().replace('stanley cup', 'Stanley Cup')).join(', ')})` : ''} as PNG
        files in one zip, the way the spreadsheet files hold everything else: a league's whole look in one file. Use it
        to carry artwork to next season's ROM, to edit many pictures in one sitting, or to keep a copy.
      </p>
      <section>
        <h3>Export</h3>
        <p>
          <button disabled={busy} onClick={() => void exportAll()}>
            Export all pictures
          </button>{' '}
          <span className="note">
            {count(set.length + photos.length + screens.length, 'picture')} in {setName}_pictures.zip
            {titles.length > 0 && `: ${titles.map((title) => title.toLowerCase()).join(', ')} for each team. One that several teams share is in it once`}
            {photos.length > 0 && `. ${count(photos.length, 'player photo')} in its photos folder, a folder for each team and a file for each player with a photo of their own, named after them`}
            {screens.length > 0 && `. The screens in its screens folder: ${screens.map((s) => s.name.slice(8)).join(', ')}`}
            .
          </span>
        </p>
      </section>
      <section>
        <h3>Import</h3>
        <p>
          <label className="button">
            Import pictures…
            <input
              type="file"
              accept=".zip,.png,image/png,application/zip"
              multiple
              hidden
              disabled={busy}
              onChange={(e) => {
                // Copied first: clearing the box, so the same files can be chosen again, empties its list.
                void importFiles(Array.from(e.target.files ?? []))
                e.target.value = ''
              }}
            />
          </label>{' '}
          <span className="note">Choose a zip, or any number of PNG files.</span>
        </p>
        <p>
          <label className="choice">
            <input type="checkbox" checked={byName} onChange={(e) => setByName(e.target.checked)} /> Match teams by name
          </label>
          <span className="note">
            {byName
              ? 'Each file goes to the team named in it, wherever that team is in this ROM. A file whose team is not here is left out.'
              : 'Each file goes to the team at the number in its name. Turn this on for pictures from a ROM that lists the same teams in another order.'}
          </span>
        </p>
        <p className="note">
          A file is matched to its team and picture by its name, such as{' '}
          {snes ? '03_Buffalo_Sabres_centre_ice.png' : '03_Buffalo_Sabres_menu_logo.png'}: the number at
          the start is the team's place in the list, and the end says which picture. The team name in the middle is
          only for you. Files showing what the editor has already are skipped, so only pictures you changed are
          replaced. A bigger logo is shrunk to fit, and a smaller one is put in the middle. A banner must be its own size, or bigger in the same shape. A player photo, in the photos folder,
          goes to the player of its name on the team of its folder, wherever they are on the roster; it may be any
          size, as when imported on the team page. A Genesis player with no photo in the featured players is
          added to them. A screen, in the screens folder, goes in as on its own page (Game settings for the title screen,
          main menu background and Stanley Cup screen, Rink colours for the rinks), with the same rules.
        </p>
        {busy && <p>Working…</p>}
        {error && <p className="error">{error}</p>}
        {result && (
          <>
            <p>
              Replaced {count(result.replaced.length, 'picture')}. {count(result.unchanged, 'file')} matched what was
              there already.
              {result.problems.length > 0 && ` ${count(result.problems.length, 'file')} could not be used.`}
              {result.replaced.length > 0 && ' Undo takes the import back.'}
              {grew > 0 && ` The ROM grew to ${grew} MB to make room for the new photos.`}
            </p>
            {result.problems.length > 0 && (
              <ul className="error">
                {result.problems.slice(0, SHOWN).map((problem, i) => (
                  <li key={i}>{problem}</li>
                ))}
                {result.problems.length > SHOWN && <li>…and {result.problems.length - SHOWN} more.</li>}
              </ul>
            )}
            {result.replaced.length > 0 && (
              <details open={result.replaced.length <= SHOWN}>
                <summary>Replaced ({result.replaced.length})</summary>
                <ul>
                  {result.replaced.map((title, i) => (
                    <li key={i}>{title}</li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>
    </main>
  )
}
