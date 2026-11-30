/** 球杆款式与台呢配色属于球台内容调色板，独立于界面主题色。 */

const CUE_STYLES = [
  {
    id: 'maple',
    name: '枫木经典',
    subtitle: '温润北美硬枫',
    shaft: '#e5b882',
    shaftMid: '#c8894b',
    butt: '#5e321a',
    wrap: '#2e221b',
    ferrule: '#f8f5ec',
    tip: '#2374b5',
    ring: '#e6c57a'
  },
  {
    id: 'ebony',
    name: '黑檀匠心',
    subtitle: '沉稳黑檀镶金',
    shaft: '#dcc099',
    shaftMid: '#5a4e42',
    butt: '#231f1c',
    wrap: '#181513',
    ferrule: '#f6f3eb',
    tip: '#2b7cc2',
    ring: '#dfc07c'
  },
  {
    id: 'rosewood',
    name: '赤梨红木',
    subtitle: '典雅酒红木纹',
    shaft: '#e3bb8a',
    shaftMid: '#a54a3a',
    butt: '#56221b',
    wrap: '#2d1714',
    ferrule: '#faf6ee',
    tip: '#2475b8',
    ring: '#ebd089'
  },
  {
    id: 'bamboo',
    name: '青竹素雅',
    subtitle: '清冽翠竹高弹',
    shaft: '#dfcaa0',
    shaftMid: '#468a63',
    butt: '#214d36',
    wrap: '#193326',
    ferrule: '#f7f5ef',
    tip: '#2173b5',
    ring: '#dbe8cf'
  }
];

const CLOTH_THEMES = [
  {
    id: 'emerald',
    name: '经典松绿',
    feltCenter: '#1ea368',
    feltEdge: '#117448',
    cushion: '#158553',
    railLight: '#a97044',
    railDark: '#6c4021',
    trim: '#e2c27d',
    pocket: '#141916',
    line: 'rgba(255, 255, 255, 0.34)'
  },
  {
    id: 'championship',
    name: '赛事晴蓝',
    feltCenter: '#2294d6',
    feltEdge: '#14679e',
    cushion: '#197cb8',
    railLight: '#ba8557',
    railDark: '#7d502c',
    trim: '#dde5ee',
    pocket: '#121820',
    line: 'rgba(255, 255, 255, 0.38)'
  },
  {
    id: 'celadon',
    name: '青瓷清绿',
    feltCenter: '#2aa693',
    feltEdge: '#1a7769',
    cushion: '#218d7c',
    railLight: '#c89668',
    railDark: '#8c5f38',
    trim: '#e8cfa0',
    pocket: '#141c1b',
    line: 'rgba(255, 255, 255, 0.36)'
  },
  {
    id: 'bordeaux',
    name: '赤霞绒红',
    feltCenter: '#b84052',
    feltEdge: '#852736',
    cushion: '#9c3242',
    railLight: '#8e5a3a',
    railDark: '#55311c',
    trim: '#e5c782',
    pocket: '#1b1214',
    line: 'rgba(255, 255, 255, 0.34)'
  }
];

const BALL_PALETTE = [
  '#fbfaf6', // 0 cue
  '#f5c518', // 1 / 9 yellow
  '#1e66db', // 2 / 10 blue
  '#e03131', // 3 / 11 red
  '#7c4dff', // 4 / 12 violet
  '#f76707', // 5 / 13 orange
  '#1f9d55', // 6 / 14 green
  '#9b2226', // 7 / 15 maroon
  '#1e2024'  // 8 black
];

function cueStyle(id) {
  return CUE_STYLES.find(item => item.id === id) || CUE_STYLES[0];
}

function clothTheme(id) {
  return CLOTH_THEMES.find(item => item.id === id) || CLOTH_THEMES[0];
}

function ballColor(id) {
  if (id === 0) return BALL_PALETTE[0];
  return BALL_PALETTE[((id - 1) % 8) + 1];
}

module.exports = {
  CUE_STYLES,
  CLOTH_THEMES,
  BALL_PALETTE,
  cueStyle,
  clothTheme,
  ballColor
};
