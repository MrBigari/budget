// Icone e colori. Ogni categoria ha un colore solo, uguale in tutta l'app.

const PATHS = {
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', list: 'M4 6h16M4 12h16M4 18h10', plus: 'M12 5v14M5 12h14', bars: 'M5 20v-7M12 20V4M19 20v-11',
  wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 7l12-3v3M16 13.5h2',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M18.6 7a2.6 2.6 0 11-5.2 0 2.6 2.6 0 015.2 0zM10.6 17a2.6 2.6 0 11-5.2 0 2.6 2.6 0 015.2 0z',
  down: 'M6 9l6 6 6-6', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
  search: 'M17 11a6 6 0 11-12 0 6 6 0 0112 0zM15.5 15.5L20 20', erase: 'M9 5h11a1 1 0 011 1v12a1 1 0 01-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5',
  brief: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16', grow: 'M4 19l5-6 4 3 7-9M15 7h5v5', house: 'M4 21V10l8-7 8 7v11zM9 21v-6h6v6',
  move: 'M4 8h14l-4-4M20 16H6l4 4', two: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.5-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 010 6.300M18 14.500c2.300.700 3.500 2.700 3.500 5.500',
  fork: 'M5.5 3v5.5a3 3 0 006 0V3M8.5 3v18M18 21V3c-2.3 1-3.5 3.6-3.5 6.5 0 2.3 1.2 4 3.5 4', glass: 'M4 4h16l-8 9zM12 13v7M8 20h8',
  bag: 'M5 8h14l1 13H4zM9 8V7a3 3 0 016 0v1', gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C9 7 7 6 7.5 4.5S11 4 12 7c1-3 4-4 4.5-2.5S15 7 12 7',
  ball: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM12 8l3.8 2.8-1.5 4.4H9.7l-1.5-4.4zM12 8V3M15.8 10.8l4.7-1.6M14.3 15.2l2.9 4M9.7 15.2l-2.9 4M8.2 10.8L3.5 9.2',
  gym: 'M7 6v12M4 9v6M17 6v12M20 9v6M7 12h10', loop: 'M20 11a8 8 0 00-14-5L4 8M4 3v5h5M4 13a8 8 0 0014 5l2-2M20 21v-5h-5',
  flag: 'M5 21V4l14 5-14 5', ticket: 'M3 7h18v4a1.5 1.5 0 000 3v4H3v-4a1.5 1.5 0 000-3zM14 7v11',
  cut: 'M6 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM8.5 7.5L20 18M8.5 16.5L20 6', case: 'M4 8h16v12H4zM9 8V5h6v3M9 8v12M15 8v12',
  dots: 'M5 12h.01M12 12h.01M19 12h.01', cart: 'M3 4h2l2.5 11h10L20 7H6M9 20h.01M17 20h.01', ask: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.5 9.5a2.500 2.500 0 114 2c-1 .700-1.500 1.200-1.500 2.200M12 17h.01',
  fuel: 'M4 21V5a2 2 0 012-2h6a2 2 0 012 2v16M3 21h12M7 7h4v4H7zM14 11h2a2 2 0 012 2v4a1.5 1.5 0 003 0V9l-3-3', garage: 'M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10',
  heart: 'M12 21C7 17 3 13.5 3 9a4.5 4.5 0 019-1 4.5 4.5 0 019 1c0 4.500-4 8-9 12z', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  bus: 'M5 5h14v12H5zM5 11h14M8 17v3M16 17v3M8 14h.01M16 14h.01', car: 'M3 16v-4l2-5h14l2 5v4zM5 16v3M19 16v3M3 12h18M7 14h.01M17 14h.01',
  sofa: 'M3 11l9-8 9 8v10H3zM9 21v-6h6v6', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z', paw: 'M12 20c-3 0-5-1-5-3s2.500-5 5-5 5 3 5 5-2 3-5 3zM6 9v.01M10 6v.01M14 6v.01M18 9v.01',
  tree: 'M12 3l6 9h-3l4 5H5l4-5H6zM12 17v4', music: 'M9 18V5l11-2v13M9 18a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM20 16a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z',
  dice: 'M4 4h16v16H4zM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01', paper: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', building: 'M5 21V4h10v17M15 10h4v11M3 21h18M8.500 8h3M8.500 12h3M8.500 16h3',
  book: 'M4 5h7a2 2 0 011 2v13a2 2 0 00-1-1H4zM20 5h-7a2 2 0 00-1 2v13a2 2 0 011-1h7z', coins: 'M15 8a5.500 3 0 11-11 0 5.500 3 0 0111 0zM4 8v5c0 1.700 2.500 3 5.500 3M15 8v2M20 15a5 3 0 11-10 0 5 3 0 0110 0zM10 15v3c0 1.700 2.200 3 5 3s5-1.300 5-3v-3', tag: 'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01',
};
export const icon = (name, size = 24, width = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name] || PATHS.tag}"/></svg>`;

// codice della categoria nel database -> [icona, colore]
const LOOK = {
  mutuo: ['house', '#5B4636'], cond: ['building', '#6B5B95'], ute: ['bolt', '#9A6700'], spesa: ['cart', '#8A6100'], abbc: ['sofa', '#56642B'], salute: ['heart', '#C92A2A'],
  afin: ['car', '#374151'], aass: ['shield', '#475569'], aman: ['car', '#7C4A2D'], benz: ['fuel', '#495057'], garage: ['garage', '#7A5230'], mezzi: ['bus', '#6D597A'], animali: ['paw', '#A0522D'], tasse: ['paper', '#52525B'],
  rist: ['fork', '#E8710A'], escu: ['tree', '#3F7D20'], dopo: ['glass', '#2B8A3E'], disco: ['music', '#C026A3'], regali: ['gift', '#A3195B'], roma: ['flag', '#9B1C31'], calc: ['ball', '#4D7C0F'], viaggi: ['case', '#00857A'],
  abb: ['loop', '#5F3DC4'], pal: ['gym', '#7B3FA0'], cap: ['cut', '#B0413E'], shop: ['bag', '#D6336C'], gamb: ['dice', '#B45309'], cult: ['ticket', '#7A5C00'], varie: ['dots', '#6B7280'], nt: ['ask', '#8A948F'],
  stip: ['brief', '#12694A'], pr: ['two', '#7B3FA0'], rip: ['book', '#8A6100'], altre: ['coins', '#12694A'],
  ietf: ['grow', '#7B3FA0'], ipen: ['grow', '#6B5B95'], itr: ['house', '#12694A'], icar: ['car', '#374151'], ieme: ['shield', '#B45309'], iliq: ['wallet', '#12694A'],
};
const SPARE = ['#9D174D', '#A16207', '#4D7C0F', '#7E22CE', '#B91C1C', '#0F766E', '#854D0E', '#6D28D9'];
const spare = id => SPARE[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % SPARE.length];
export const catColor = id => LOOK[id]?.[1] || spare(id || '');
export const catIcon = (id, size = 25) => `<span class="ci" style="color:${catColor(id)}">${icon(LOOK[id]?.[0] || 'tag', size)}</span>`;
export const COLORS = { need: '#3F4A45', life: '#E8710A', trips: '#00857A', other: '#8A948F', green: '#12694A' };
