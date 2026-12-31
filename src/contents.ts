// The sections of Help and the walkthroughs, by the id of their heading ("help-" or "guide-" before it): the contents
// at the top of each, and the links to them from the other pages (PageHelp.tsx). On their own here, as Help and the
// walkthroughs load only when opened. tests/pagehelp.test.tsx checks that each has its heading.

// In the groups of the list of pages on the left.
export const HELP_CONTENTS = [
  ['Getting started', { start: 'Getting started', narrow: 'On a phone or tablet', space: 'Space in the ROM', reset: 'Resetting changes', download: 'Downloading your work', trouble: 'If something goes wrong' }],
  ['Teams', { teams: 'Teams', players: 'Players and goalies', ratinguse: 'What the ratings do in play', arrows: 'Moving with the keyboard', copy: 'Copy and paste', make: 'Making up attributes', keys: 'Quick edit keys', lines: 'Lines', colours: 'Team colours', pictures: 'Logos and banners', 'genesis-score-logos': 'Score logos (Genesis)', 'genesis-blood': 'Head bleeding (Genesis)', photos: 'Player photos' }],
  ['Game', { settings: 'Game settings', music: 'Music', midi: 'Preparing a MIDI file for an organ song', hacks: 'Hacks', rink: 'Rink colours' }],
  ['League administration', { league: 'League', trade: 'Trade and free agents', bulk: 'Bulk changes', importteam: 'Import a team', realseason: 'Real NHL season', newseason: 'New season', boxscores: 'Box scores', byname: 'Matching teams by name' }],
  ['Files', { csv: 'Spreadsheet files', picturefiles: 'Picture files', project: 'Project file' }],
  ['Review', { check: 'Check ROM', rules: "Your league's rules", changes: 'Changes and seasons', compare: 'Compare ROMs' }],
  ['The games and ROMs', { roms: 'Supported ROMs and limits', snes: 'The SNES game', nhl95: "NHL '95" }],
  ['Credit', { credit: 'Credit' }],
] as const

type KeysOf<T> = T extends unknown ? keyof T : never
export type HelpSection = KeysOf<(typeof HELP_CONTENTS)[number][1]>

export const HELP_TITLES = Object.assign({}, ...HELP_CONTENTS.map(([, sections]) => sections)) as Record<HelpSection, string>

export const GUIDE_TITLES = {
  first: 'Your first edit, start to finish',
  copy: "Copy one player's ratings onto another",
  moves: 'Move, trade and release players',
  rookie: 'Add a new player from scratch',
  lines: 'Lines',
  hacks: 'Bug fixes and game options (Hacks)',
  looks: 'Team names, colours and logos',
  boards: 'Ads on the boards',
  music: 'Change a song or the game music',
  size: 'A league with fewer teams than the ROM',
  before: 'Before a season starts: check and compare',
  give: 'Give the ROM to your league',
  newseason: 'From one league season to the next',
  save: 'Saving work, and picking it up later',
  sheets: 'Rosters in a spreadsheet',
  season: 'A bigger job: a ROM of a real NHL season (1987-88)',
  ratings: 'How Real NHL season rates players',
  value: 'What the league value counts',
} as const

export type GuideSection = keyof typeof GUIDE_TITLES
