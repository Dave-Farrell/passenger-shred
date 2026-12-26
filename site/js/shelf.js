// Putting the songs in order: by title, artist or genre. No page code in here, so the self-test can check it directly.
export const SORTS = { title: 'A to Z', artist: 'Artist', genre: 'Genre' };
export const NONE = { artist: 'Unknown artist', genre: 'No genre yet' };

const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;   // 2 before 10, and capitals and accents don't matter
const fold = t => (t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** What a name is filed under. Like a record shop, "The" at the front doesn't count, and neither do quotes or brackets. */
export const filed = t => { const s = (t || '').trim(); return s.replace(/^[^\p{L}\p{N}]+/u, '').replace(/^the\s+(?=\S)/i, '') || s; };
/** Two spellings of one thing get the same key: "Hip-Hop" and "hip hop", "The Eagles" and "Eagles". */
const same = t => fold(filed(t)).replace(/[^\p{L}\p{N}]+/gu, '') || fold(t);
const letter = t => { const c = fold(filed(t)).charAt(0).toUpperCase(); return /\p{L}/u.test(c) ? c : '#'; };
/** Song files often have the genre in small letters. */
export const tidy = t => t && t === t.toLowerCase() ? t.replace(/(^|[\s/-])\p{L}/gu, c => c.toUpperCase()) : t;

/** The songs that match a search, in order, in groups: [{ head, songs }]. Songs with no artist or genre go last. */
export function arrange(songs, sort, find = '') {
  const words = fold(find).split(/\s+/).filter(Boolean), list = songs.filter(s => { const t = fold(`${s.name} ${s.artist || ''} ${s.genre || ''}`); return words.every(w => t.includes(w)); });
  list.sort((a, b) => order(filed(a.name), filed(b.name)) || order(a.artist || '', b.artist || ''));
  const groups = new Map();
  for (const s of list) {
    const name = sort === 'title' ? letter(s.name) : sort === 'genre' ? tidy(s.genre) : s.artist, key = sort === 'title' ? name : name ? same(name) : '';
    if (!groups.has(key)) groups.set(key, { songs: [], names: new Map() }); const g = groups.get(key); g.songs.push(s); g.names.set(name, (g.names.get(name) || 0) + 1);
  }
  const out = [...groups].map(([key, g]) => ({ key, head: key ? [...g.names].sort((a, b) => b[1] - a[1])[0][0] : NONE[sort], songs: g.songs }));   // the spelling most songs use
  if (sort !== 'title') out.sort((a, b) => !a.key - !b.key || order(filed(a.head), filed(b.head)));
  return out.map(({ head, songs }) => ({ head, songs }));
}
