// Scenes (backgrounds) and effects, second wave. Backgrounds are muted and
// low contrast so the critter stays the focus; effects keep clear of the face
// (x 8-17, y 9-12), of the status badge in the top-right corner (x 20-24, y 1-6)
// and mostly of the held prop (x 20-24, y 8-14), so their big sprites sit in
// the open sky on the left and top, with only specks by the prop.
import type { Item, Px, Tier } from './canvas'

/** `n` full-width rows of one palette character. */
const band = (ch: string, n: number): string[] => Array(n).fill(ch.repeat(26))

/** A small sprite at (x, row). */
const at = (x: number, row: number, palette: Px['palette'], lines: string[]): Px => ({ x, row, palette, lines })

// ── Effect sprites ───────────────────────────────────────────────────────
const SNOW = { w: '#DCE6F0', s: '#9FB4CC' }
const flake = (x: number, y: number): Px => at(x - 1, y - 1, SNOW, ['.s.', 'sws', '.s.'])
const speck = (x: number, y: number): Px => at(x, y, SNOW, ['w'])

const BUBBLE = { b: '#7FB8DC', w: '#E8F6FF' }
const bubbleBig = (x: number, y: number): Px => at(x, y, BUBBLE, ['.bb.', 'bw.b', 'b..b', '.bb.'])
const bubble = (x: number, y: number): Px => at(x, y, BUBBLE, ['.b.', 'b.b', '.b.'])
const bead = (x: number, y: number): Px => at(x, y, BUBBLE, ['b'])

const FLY = { y: '#F4EE7A', g: '#A8BC58' }
const firefly = (x: number, y: number): Px => at(x - 1, y - 1, FLY, ['.g.', 'gyg', '.g.'])
const glint = (x: number, y: number): Px => at(x, y, FLY, ['y'])

const GOLD = { W: '#FFF6CC', G: '#F2B53A', g: '#C98A22', d: '#F5CF5A' }
const star = (x: number, y: number): Px => at(x - 1, y - 1, GOLD, ['.G.', 'GWG', '.G.'])
const bigStar = (x: number, y: number): Px => at(x - 2, y - 2, GOLD, ['..g..', '..G..', 'gGWGg', '..G..', '..g..'])
const mote = (x: number, y: number): Px => at(x, y, GOLD, ['d'])

const CONFETTI = { p: '#E86A92', t: '#3FB8AF', y: '#F2C94C', v: '#9B6ADE', a: '$accentLight' }
const bit = (x: number, y: number, lines: string[]): Px => at(x, y, CONFETTI, lines)

const BOOKS = { B: '#4C3628', F: '#5A4232', k: '#33261F', r: '#7A4E48', g: '#56705E', u: '#56607E', t: '#8C7656', p: '#6E5470' }

export const ITEMS: Item[] = [
  // ── Scenes ─────────────────────────────────────────────────────────────
  {
    id: 'scene-beach',
    slot: 'background',
    theme: 'basic',
    label: 'Beach',
    emoji: '🏖️',
    layers: [
      {
        row: 0,
        palette: { a: '#56708C', b: '#5F7B96', c: '#6986A0', d: '#7390A8', w: '#7E98AE', W: '#A4B0BC' },
        lines: [
          ...band('a', 2),
          'bbbbbbbbbbbbbbwwwbbbbbbbbb',
          'bbwwwbbbbbbbwwwwwwbbbbbbbb',
          'cwwwwwcccccccccccccccccccc',
          ...band('c', 2),
          'dddWdddddddddddddddddddddd',
          'ddWWdddddddddddddddddddddd',
        ],
      },
      {
        row: 9,
        palette: { s: '#41708A', S: '#5684A0', K: '#5A4A40', f: '#8CA6B2' },
        lines: [
          'sKKKssssssssssssssssssssss',
          'sssssssSSssssssssssSSSssss',
          'ssSSsssssssssssssssssssssS',
          'sssssssssssSSSssssssssssss',
          'sssssSSsssssssssssssSSssss',
          'ffsssssfffssssssffffsssfff',
        ],
      },
      {
        row: 15,
        palette: { y: '#A08A68', Y: '#968162', z: '#8A7656', Z: '#7E6C4E', c: '#C0A88A' },
        lines: [
          'yyyyyyyyyyyyyyyyyyyyyyyyyy',
          'yyyyyyyyyyyyyyyyyyyyyycyyy',
          'YYcYYYYYYYYYYYYYYYYYYYYYYY',
          'zzzzzzzzzzzzzzzzzzzzzzzzzz',
          'ZZZZZZZZZZZZZZZZZZZZZZZZZZ',
        ],
      },
    ],
  },
  {
    id: 'scene-library',
    slot: 'background',
    theme: 'cozy',
    label: 'Library',
    emoji: '📚',
    layers: [
      // wall, with a darker wainscot
      { row: 0, palette: { w: '#4A3A36', W: '#423330', L: '#54423C' }, lines: [...band('w', 13), ...band('L', 1), ...band('W', 4)] },
      // a small framed painting above the head
      { x: 10, row: 2, palette: { F: '#6E5440', h: '#5E6E62', m: '#7A7A60' }, lines: ['FFFFFF', 'FhhmhF', 'FmhhhF', 'FFFFFF'] },
      // bookshelves at both sides
      {
        x: 0,
        row: 0,
        palette: BOOKS,
        lines: [
          'BBBBBF',
          'rkuktF',
          'rguptF',
          'rguptF',
          'BBBBBF',
          'tkrgkF',
          'tprguF',
          'tprguF',
          'BBBBBF',
          'gukrtF',
          'guprtF',
          'guprtF',
          'BBBBBF',
          'urkpgF',
          'urtpgF',
          'urtpgF',
          'BBBBBF',
          'FFFFFF',
        ],
      },
      {
        x: 20,
        row: 0,
        palette: BOOKS,
        lines: [
          'FBBBBB',
          'Ftkpkg',
          'Fturgg',
          'Fturgg',
          'FBBBBB',
          'Fgkkru',
          'Fgpuru',
          'Fgpuru',
          'FBBBBB',
          'Frtkup',
          'Frtgup',
          'Frtgup',
          'FBBBBB',
          'Fpkrtr',
          'Fpgrtr',
          'Fpgrtr',
          'FBBBBB',
          'FFFFFF',
        ],
      },
      // floorboards and a rug
      {
        row: 18,
        palette: { o: '#5E4634', O: '#523C2C', R: '#6A4648', f: '#7E6050' },
        lines: ['oooooRRRRRRRRRRRRRRRRooooo', 'OOOOfRRRRRRRRRRRRRRRRfOOOO'],
      },
    ],
  },
  {
    id: 'scene-snowy-peak',
    slot: 'background',
    theme: 'adventure',
    label: 'Snowy peak',
    emoji: '🏔️',
    layers: [
      { row: 0, palette: { a: '#5C6E86', b: '#667A92', c: '#70849C' }, lines: [...band('a', 4), ...band('b', 4), ...band('c', 8)] },
      {
        row: 4,
        palette: { M: '#4E5C70', m: '#45536A', S: '#B0BCC8', s: '#96A4B2' },
        lines: [
          '....S.....................',
          '...SSs.............S......',
          '..SSSss...........SSs.....',
          '..SMSms..........SSSss....',
          '.MMMMmmm........SMSMsmm...',
          'MMMMMmmmm......MMMMMmmmm..',
          'MMMMMMmmmm....MMMMMMmmmmm.',
          'MMMMMMMmmmm..MMMMMMMmmmmmm',
          'MMMMMMMMmmmMMMMMMMMMmmmmmm',
          'MMMMMMMMMmMMMMMMMMMMMmmmmm',
          'MMMMMMMMMMMMMMMMMMMMMMmmmm',
          'MMMMMMMMMMMMMMMMMMMMMMMmmm',
        ],
      },
      // little pines at the sides
      { x: 0, row: 11, palette: { T: '#3C524E', t: '#344844' }, lines: ['.T.', '.T.', 'TTt', 'TTt', 'TTTt', '.t.'] },
      { x: 23, row: 12, palette: { T: '#3C524E', t: '#344844' }, lines: ['.T.', 'TTt', 'TTt', 'TTTt', '.t.'] },
      {
        row: 16,
        palette: { G: '#A8B4C0', g: '#9AA8B6', h: '#8C9AA8' },
        lines: ['GGGGGGGGGGGGGGGGGGGGGGGGGG', 'GGGGGGGGgGGGGGGGGGGGGGGGGG', 'gggggggggggggggggggggggggg', 'hhhhhhhhhhhhhhhhhhhhhhhhhh'],
      },
    ],
  },
  {
    id: 'scene-city-night',
    slot: 'background',
    theme: 'scifi',
    label: 'City rooftop',
    emoji: '🌃',
    layers: [
      { row: 0, palette: { n: '#1F2338', N: '#262A42', o: '#2C3049' }, lines: [...band('n', 5), ...band('N', 5), ...band('o', 8)] },
      // moon and a few stars
      { x: 1, row: 1, palette: { M: '#C8C4A8', m: '#A8A48C' }, lines: ['.MM', 'MMm', '.Mm'] },
      { x: 0, row: 0, palette: { '*': '#5A6088' }, lines: ['.......*', '', '...............*', '', '......*', '', '..................*'] },
      // far skyline
      {
        row: 3,
        palette: { b: '#343954', y: '#8C7C50', c: '#52709A', R: '#B04848' },
        lines: [
          '............R.............',
          '............b.............',
          '............b.............',
          '..........bbbbb...........',
          '..........bcbyb...........',
          '.bbbb.....bbbbb......bbbb.',
          '.bybb.....bybcb......bcbb.',
          '.bbbb..bbbbbbbbb.....bbbbb',
          'bbbcbb.bybbbbbybbbb..bbybb',
          'bbbbbb.bbbbbbbbbbcbbbbbbbb',
          'bybbbbbbbbcbbbbbbbbbbybbbb',
          'bbbbbbbbbbbbbbbbbbbbbbbbbb',
        ],
      },
      // nearer blocks
      {
        row: 13,
        palette: { B: '#3C425E', y: '#A08A56', c: '#5A7AA2' },
        lines: ['BBBB...............BBBBB..', 'ByBB...............BBcBB..', 'BBBBB.............BBBBBBB.', 'BBcBB.............BByBBBBB'],
      },
      // the rooftop: ledge and roof
      { row: 17, palette: { L: '#4A4A5C', r: '#383846', R: '#30303C' }, lines: ['LLLLLLLLLLLLLLLLLLLLLLLLLL', 'rrrrrrrrrrrrrrrrrrrrrrrrrr', 'RRRRRRRRRRRRRRRRRRRRRRRRRR'] },
    ],
  },
  {
    id: 'scene-sunrise',
    slot: 'background',
    theme: 'adventure',
    label: 'Golden sunrise',
    emoji: '🌅',
    unlock: 'early-bird',
    layers: [
      // dawn sky, violet to gold
      {
        row: 0,
        palette: { '1': '#3C3A60', '2': '#4E4268', '3': '#664A6E', '4': '#845470', '5': '#A46272', '6': '#C27C70', '7': '#DCA272', '8': '#E8BE7C' },
        lines: [...band('1', 2), ...band('2', 2), ...band('3', 2), ...band('4', 1), ...band('5', 2), ...band('6', 1), ...band('7', 1), ...band('8', 3)],
      },
      // rays fanning from the sun
      {
        row: 3,
        palette: { r: '#F2CC7A' },
        lines: ['....r.....', '.r..r...r.', '..r.r..r..', '..........', '..........', '.........rr'],
      },
      // the sun, half risen behind the hill
      { x: 1, row: 7, palette: { O: '#F6CF5A', o: '#FFEBA8', W: '#FFF7D8' }, lines: ['..OOO..', '.OoooO.', 'OooWooO', 'OoWWWoO', 'OooWooO'] },
      // a far hill on the right, sunlit
      { x: 14, row: 9, palette: { d: '#7A6278', e: '#E0B070' }, lines: ['.......eeeee', '....eeeddddd', '.eeedddddddd', 'eddddddddddd'] },
      // near hills, rim-lit in gold toward the sun
      {
        row: 11,
        palette: { H: '#4E6A48', K: '#425C3E', e: '#D8B058', E: '#A8A050' },
        lines: [
          'eeeeeeeee.................',
          'EHHHHHHHHee..........eeeee',
          'HHHHHHHHHHHee......eeEHHHH',
          'HHHHHHHHHHHHHeeeeeeEHHHHHH',
          'HHHHHKHHHHHHHHHHHHHHHHHKHH',
          'HHHKKKKHHHHHHHHHHHHHHKKKKH',
          'KKKKKKKKKKKKKKKKKKKKKKKKKK',
        ],
      },
      // a pair of birds
      { x: 15, row: 3, palette: { v: '#3A3050' }, lines: ['v.v....', '.v...v.v', '.......v'] },
      // ground
      { row: 18, palette: { g: '#3E5236', G: '#34462E', f: '#E0B868' }, lines: ['gggfgggggggggggggggggfgggg', 'GGGGGGGGGGGGGGGGGGGGGGGGGG'] },
    ],
  },

  // ── Effects ────────────────────────────────────────────────────────────
  {
    id: 'fx-snowfall',
    slot: 'effect',
    theme: 'cozy',
    label: 'Snowfall',
    emoji: '❄️',
    anim: 'float',
    layers: [
      flake(2, 2),
      flake(16, 4),
      flake(19, 6),
      flake(3, 14),
      flake(22, 16),
      speck(8, 1),
      speck(13, 0),
      speck(5, 7),
      speck(11, 5),
      speck(25, 9),
      speck(1, 10),
      speck(24, 13),
      speck(20, 19),
      speck(6, 18),
    ],
  },
  {
    id: 'fx-bubbles',
    slot: 'effect',
    theme: 'basic',
    label: 'Bubbles',
    emoji: '🫧',
    anim: 'float',
    layers: [bubbleBig(1, 3), bubbleBig(22, 16), bubble(15, 2), bubble(3, 10), bubble(18, 5), bead(7, 5), bead(25, 9), bead(1, 16), bead(24, 12), bead(11, 1)],
  },
  {
    id: 'fx-fireflies',
    slot: 'effect',
    theme: 'fantasy',
    label: 'Fireflies',
    emoji: '🪲',
    anim: 'twinkle',
    layers: [firefly(3, 5), firefly(17, 3), firefly(5, 1), firefly(2, 12), firefly(23, 18), glint(9, 0), glint(6, 10), glint(25, 11), glint(4, 17), glint(13, 0)],
  },
  {
    id: 'fx-confetti',
    slot: 'effect',
    theme: 'basic',
    label: 'Confetti',
    emoji: '🎊',
    anim: 'float',
    layers: [
      bit(2, 1, ['pp']),
      bit(7, 3, ['t', 't']),
      bit(12, 1, ['y']),
      bit(15, 0, ['vv']),
      bit(18, 4, ['a']),
      bit(4, 6, ['y', 'y']),
      bit(1, 9, ['v']),
      bit(24, 7, ['tt']),
      bit(25, 11, ['p']),
      bit(5, 11, ['a']),
      bit(24, 15, ['y', 'y']),
      bit(2, 15, ['t']),
      bit(24, 17, ['vv']),
      bit(0, 18, ['p']),
      bit(10, 6, ['p']),
    ],
  },
  {
    id: 'fx-golden-aura',
    slot: 'effect',
    theme: 'fantasy',
    label: 'Golden aura',
    emoji: '🌟',
    anim: 'twinkle',
    unlock: 'marathon',
    layers: [
      // a big star and small stars on an orbit around the critter
      bigStar(5, 4),
      star(14, 2),
      star(1, 11),
      star(19, 6),
      star(23, 18),
      star(4, 17),
      // the orbit's trail of motes
      mote(10, 2),
      mote(18, 3),
      mote(2, 7),
      mote(25, 9),
      mote(24, 13),
      mote(7, 19),
      mote(11, 19),
      mote(15, 19),
      mote(18, 19),
      mote(1, 15),
      mote(24, 15),
      mote(8, 0),
      mote(19, 0),
    ],
  },
]

/** This pack's rare and epic items (unlisted = common; items with `unlock` are legendary). */
export const TIERS: Readonly<Record<string, Tier>> = {
  'scene-snowy-peak': 'rare',
  'scene-city-night': 'rare',
  'fx-fireflies': 'rare',
  'fx-confetti': 'rare',
}
