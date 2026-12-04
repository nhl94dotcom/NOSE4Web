// Finding things in the editor by what is typed: every word typed has to start a word of the thing's title, its other
// names or its text. A word in the title counts most, then one in the other names, then one in the text.

export interface Searchable {
  title: string
  // Other words people use for it.
  words?: string
  text?: string
}

// Lower case, without accents, and with what joins words ("3-on-3", "player's") taken as between or out of them.
// American spellings are read as the editor's Canadian ones.
const wordsOf = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ'’]/g, '')
    .toLowerCase()
    .replace(/\bcolor/g, 'colour')
    .replace(/\bcenter/g, 'centre')
    .replace(/\b(def|off)ense/g, '$1ence')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

// "Trades" finds trade, "boxes" box: the ending goes from a word long enough to be told by the rest.
const stem = (word: string) => (word.length > 4 && word.endsWith('es') && /(s|x|ch|sh)es$/.test(word) ? word.slice(0, -2) : word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word)

// A thing with its words split once, as what is typed is compared with them over and over.
export interface Indexed<T> {
  item: T
  title: string[]
  words: string[]
  text: string[]
}

export const indexed = <T extends Searchable>(items: T[]): Indexed<T>[] =>
  items.map((item) => ({ item, title: wordsOf(item.title), words: wordsOf(item.words ?? ''), text: wordsOf(item.text ?? '') }))

// How well the thing fits, 0 for not at all.
function score<T>(entry: Indexed<T>, query: string[]): number {
  let total = 0
  for (const word of query) {
    const starts = (list: string[]) => list.some((w) => w.startsWith(word))
    const whole = (list: string[]) => list.some((w) => w === word || stem(w) === word)
    if (starts(entry.title)) total += whole(entry.title) ? 14 : 10
    else if (starts(entry.words)) total += whole(entry.words) ? 9 : 6
    else if (starts(entry.text)) total += whole(entry.text) ? 2 : 1
    else return 0
  }
  // The title itself, or its start, typed out. Of the rest, a short title before a long one.
  if (entry.title.slice(0, query.length).every((w, i) => w.startsWith(query[i]))) total += 6
  return total + 1 / (1 + entry.title.length)
}

export function search<T>(entries: Indexed<T>[], typed: string, most: number): T[] {
  const query = wordsOf(typed).map(stem)
  if (query.length === 0) return []
  return entries
    .map((entry, place) => ({ entry, place, score: score(entry, query) }))
    .filter((found) => found.score > 0)
    .sort((a, b) => b.score - a.score || a.place - b.place)
    .slice(0, most)
    .map((found) => found.entry.item)
}
