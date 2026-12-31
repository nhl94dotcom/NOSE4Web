import { useState } from 'react'
import { formatCsv } from './core/csv'
import type { RomProject } from './core/rom'
import {
  tablesFor,
  csvFileName,
  CsvImportError,
  importCsvSet,
  importWorkbookSheets,
  workbookSheets,
  tableRows,
  type CsvTable,
  type SetImportResult,
  type TeamOrder,
} from './core/tables'
import { readWorkbook, writeWorkbook } from './core/workbook'
import { download } from './download'
import { attributeOrder } from './useColumnOrder'
import { websiteRosterCsv, websiteRosterFileName, websiteRosterSupported } from './core/websiteroster'
import { PageHelp } from './PageHelp'

const MAX_PROBLEMS_SHOWN = 20
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

interface Outcome {
  title: string
  summary: string
  details: string[]
  failed: boolean
}

interface Props {
  project: RomProject
  // The name of the workbook, and the start of every CSV file's name.
  setName: string
  onChange: (project: RomProject) => void
  onSetNameChange: (setName: string) => void
}

export function CsvPanel({ project, setName, onChange, onSetNameChange }: Props) {
  // The tables this ROM has: some hacks keep their game settings out of reach.
  const tables = tablesFor(project.game)
  // Whether imported rows go to the team they name, or to the team at their number.
  const [byName, setByName] = useState(false)
  // Whether exported tables list the teams as the ROM has them, or by name.
  const [order, setOrder] = useState<TeamOrder>('rom')
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  function exportTables(tables: CsvTable[]) {
    // Browsers drop downloads that start at the same instant, so they are spaced out.
    tables.forEach((table, i) => {
      setTimeout(() => download(formatCsv(tableRows(project, table, order, attributeOrder(project.game, 'skaters'))), csvFileName(setName, table), 'text/csv'), i * 250)
    })
  }

  async function exportWorkbook() {
    download(await writeWorkbook(workbookSheets(project, order, attributeOrder(project.game, 'skaters'))), `${setName}.xlsx`, XLSX_TYPE)
  }

  // Runs an import and reports what happened, whichever kind of file it was.
  async function runImport(title: string, read: () => Promise<Omit<SetImportResult, 'setName'> & { setName: string }>) {
    try {
      const result = await read()
      onChange(result.project)
      if (result.setName) onSetNameChange(result.setName)
      setOutcome({
        title,
        summary: result.setName ? `The name at the top of the page is now "${result.setName}".` : '',
        details: result.files.flatMap((file) => [`${file.table.title}: ${file.summary}`, ...file.warnings]),
        failed: false,
      })
    } catch (e) {
      const problems = e instanceof CsvImportError ? e.problems : [e instanceof Error ? e.message : String(e)]
      const details = problems.slice(0, MAX_PROBLEMS_SHOWN)
      if (problems.length > details.length) details.push(`…and ${problems.length - details.length} more.`)
      setOutcome({
        title: 'Nothing was imported',
        summary: 'No changes were made. Fix these and import again:',
        details,
        failed: true,
      })
    }
  }

  function importCsvFiles(chosen: File[]) {
    const title = `Imported ${chosen.length === 1 ? chosen[0].name : `${chosen.length} files`}`
    return runImport(title, async () => {
      const files = await Promise.all(chosen.map(async (file) => ({ name: file.name, text: await file.text() })))
      return importCsvSet(project, files, { byName })
    })
  }

  function importWorkbook(file: File) {
    return runImport(`Imported ${file.name}`, async () => {
      const sheets = await readWorkbook(new Uint8Array(await file.arrayBuffer()))
      return { ...importWorkbookSheets(project, sheets, { byName }), setName: file.name.replace(/\.xlsx$/i, '') }
    })
  }

  function importButton(label: string, accept: string, multiple: boolean, onFiles: (files: File[]) => Promise<void>) {
    return (
      <label className="button">
        {label}
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            if (files.length > 0) void onFiles(files)
            e.target.value = '' // so the same file can be chosen again
          }}
        />
      </label>
    )
  }

  return (
    <main className="team">
      <section>
        <h2>Spreadsheet files</h2>
        <PageHelp help={['csv', 'byname']} guides={['sheets']} />
        <p className="note">
          Your teams, players, lines, free agents and settings, as tables you can edit in Excel or a similar program and import
          again. Pictures are not included: use Picture files or a project file for those. Use one Excel workbook or a set of CSV files; they hold the same tables. An import replaces what is
          in the editor now, and reaches the ROM when you download it.
        </p>
        {outcome && (
          <div className={outcome.failed ? 'outcome error' : 'outcome'}>
            <strong>{outcome.title}</strong>
            {outcome.summary && <p>{outcome.summary}</p>}
            <ul>
              {outcome.details.map((detail, i) => (
                <li key={i}>{detail}</li>
              ))}
            </ul>
          </div>
        )}

        <h2>Exporting</h2>
        <p>
          <label className="choice">
            <input type="checkbox" checked={order === 'name'} onChange={(e) => setOrder(e.target.checked ? 'name' : 'rom')} /> List
            teams in alphabetical order
          </label>
          <span className="note">
            {order === 'name'
              ? "The teams, players, lines and organ songs tables list the teams by name. Each row keeps its team number, so the file imports just the same. To put the teams in this order in the ROM itself, use Move teams on the Bulk changes page."
              : 'The teams, players, lines and organ songs tables list the teams in the order the ROM has them, as the Game Setup menu does.'}
          </span>
        </p>

        <h2>Importing</h2>
        <p>
          <label className="choice">
            <input type="checkbox" checked={byName} onChange={(e) => setByName(e.target.checked)} /> Match teams by name
          </label>
          <span className="note">
            {byName
              ? "Rows of the teams, players, lines and organ songs tables go to the team they name, wherever it is in this ROM (Boston's rows to Boston). If any row names a team that is not here, nothing is imported."
              : 'Only needed for a file from a ROM that lists the teams in a different order, such as one saved before you moved teams. Normally each row goes to the team at its team number; turned on, it goes to the team it names instead.'}
          </span>
        </p>

        <h2>Excel workbook</h2>
        <p>
          <button onClick={() => void exportWorkbook()}>Export {setName}.xlsx</button>{' '}
          {importButton('Import a workbook…', '.xlsx', false, (files) => importWorkbook(files[0]))}
        </p>
        <p className="note">
          One file with a sheet for each table below, named {tables.map((table) => table.id).join(', ')}. Keep
          those sheet names. Sheets with other names, such as your own notes, are ignored.
        </p>

        <h2>CSV files</h2>
        <p>
          <button onClick={() => exportTables(tables)}>Export all {tables.length} files</button>{' '}
          {importButton('Import files…', '.csv,text/csv', true, importCsvFiles)}
        </p>
        <p className="note">
          Each file starts with the name at the top of the page. Choose any number of a set's files to import them
          together, in the right order. Your browser may ask permission to download several files at once.
        </p>

        <h2>The tables</h2>
        <table className="left">
          <tbody>
            {tables.map((table) => (
              <tr key={table.id}>
                <td>
                  <strong>{table.title}</strong>
                  <div className="note">{csvFileName(setName, table)}</div>
                </td>
                <td>
                  <button onClick={() => exportTables([table])}>Export CSV</button>
                </td>
                <td className="wrap note">{table.description}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {websiteRosterSupported(project.game) && (
          <>
            <h2>League website players file</h2>
            <p>
              <button onClick={() => download(websiteRosterCsv(project), websiteRosterFileName(setName), 'text/csv')}>
                Export {websiteRosterFileName(setName)}
              </button>
            </p>
            <p className="note">
              Every player in the format the league website asks for when a new league is set up: first and last name
              (split at the first space), team initials, position, jersey number, overall and the 14 ratings, a
              goalie's under the same headings. Hnd is the shooting hand, 1 for a right shot, and for a goalie the
              glove hand as the ROM keeps it. The overall is the Genesis game's, at most 99, as the website has it.
              For the website only: it does not import back.
            </p>
          </>
        )}
      </section>
    </main>
  )
}
