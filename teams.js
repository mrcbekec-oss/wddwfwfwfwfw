// ===== TAKIMLAR =====
const TEAMS = [
  { id: 'galatasaray', name: 'Galatasaray', badge: '🟡🔴', color: '#e8a000', color2: '#cc0000', rating: 88, abbr: 'GS' },
  { id: 'fenerbahce',  name: 'Fenerbahçe',  badge: '🟡🔵', color: '#f5c518', color2: '#003399', rating: 87, abbr: 'FB' },
  { id: 'besiktas',    name: 'Beşiktaş',    badge: '⚫⚪', color: '#1a1a1a', color2: '#ffffff', rating: 84, abbr: 'BJK' },
  { id: 'trabzonspor', name: 'Trabzonspor', badge: '🔵🔴', color: '#003888', color2: '#cc0000', rating: 82, abbr: 'TS' },
  { id: 'barcelona',   name: 'Barcelona',   badge: '🔵🔴', color: '#a50044', color2: '#004d98', rating: 92, abbr: 'BAR' },
  { id: 'realmadrid',  name: 'Real Madrid', badge: '⚪👑', color: '#ffffff', color2: '#ffd700', rating: 93, abbr: 'RMA' },
  { id: 'manchcity',   name: 'Man. City',   badge: '🔵🌟', color: '#6caddf', color2: '#1c2c5b', rating: 91, abbr: 'MCI' },
  { id: 'liverpool',   name: 'Liverpool',   badge: '🔴🦅', color: '#c8102e', color2: '#f6eb61', rating: 90, abbr: 'LIV' },
];

function getTeamById(id) {
  return TEAMS.find(t => t.id === id);
}
