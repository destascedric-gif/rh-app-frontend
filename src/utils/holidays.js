// Jours fériés français (métropole), calculés pour n'importe quelle année.
// Clés au format "AAAA-MM-JJ" en heure locale, comme toISO() du planning.

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Dimanche de Pâques (algorithme de Meeus/Jones/Butcher)
const easter = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
};

const cache = new Map();

const holidaysOf = (y) => {
  if (cache.has(y)) return cache.get(y);
  const e = easter(y);
  const after = (days) => iso(new Date(y, e.getMonth(), e.getDate() + days));
  const map = new Map([
    [`${y}-01-01`, 'jour_an'],
    [after(1), 'lundi_paques'],
    [`${y}-05-01`, 'fete_travail'],
    [`${y}-05-08`, 'victoire_1945'],
    [after(39), 'ascension'],
    [after(50), 'lundi_pentecote'],
    [`${y}-07-14`, 'fete_nationale'],
    [`${y}-08-15`, 'assomption'],
    [`${y}-11-01`, 'toussaint'],
    [`${y}-11-11`, 'armistice'],
    [`${y}-12-25`, 'noel'],
  ]);
  cache.set(y, map);
  return map;
};

// Les 11 jours fériés, dans l'ordre de l'année, avec la clé du réglage
// « ouvert / fermé » (Paramètres → Planning → Jours fériés, 16 déc. 2026).
// Mêmes clés que le serveur (leaves.service.js, HOLIDAY_KEYS).
export const HOLIDAYS = [
  { key: 'jour_an',         name: "Jour de l'an",        when: '1er janvier' },
  { key: 'lundi_paques',    name: 'Lundi de Pâques',     when: 'mars ou avril' },
  { key: 'fete_travail',    name: 'Fête du Travail',     when: '1er mai' },
  { key: 'victoire_1945',   name: 'Victoire 1945',       when: '8 mai' },
  { key: 'ascension',       name: 'Ascension',           when: 'mai ou juin' },
  { key: 'lundi_pentecote', name: 'Lundi de Pentecôte',  when: 'mai ou juin' },
  { key: 'fete_nationale',  name: 'Fête nationale',      when: '14 juillet' },
  { key: 'assomption',      name: 'Assomption',          when: '15 août' },
  { key: 'toussaint',       name: 'Toussaint',           when: '1er novembre' },
  { key: 'armistice',       name: 'Armistice',           when: '11 novembre' },
  { key: 'noel',            name: 'Noël',                when: '25 décembre' },
];
const NAME_OF = new Map(HOLIDAYS.map((h) => [h.key, h.name]));

// Date "AAAA-MM-JJ" de chaque férié d'une année : Map clé → date
export const holidayDatesOf = (year) => new Map([...holidaysOf(year)].map(([date, key]) => [key, date]));

// Réglage par magasin et par année (17 déc. 2026). rows : lignes de
// GET /api/settings (holiday_settings) { siteId (null = principal), year,
// openHolidays }. Même règle de lecture que le serveur (holidays.service.js) :
//   - une année sans ligne reprend la dernière année réglée avant elle ;
//   - avant la première année réglée : la première année réglée ;
//   - un autre magasin sans ligne pour cette année ni avant : le magasin
//     principal ; le magasin principal sans aucune ligne : tous fermés.
// Renvoie { keys, from } : from = la ligne d'où vient le réglage (null =
// défaut, tous fermés).
export const resolveOpenHolidays = (rows = [], siteId, year, mainSiteId = null) => {
  const site = siteId && siteId !== mainSiteId ? siteId : null;
  const own = rows.filter((r) => (r.siteId && r.siteId !== mainSiteId ? r.siteId : null) === site)
    .sort((a, b) => a.year - b.year);
  const before = own.filter((r) => r.year <= year);
  if (before.length) return { keys: before[before.length - 1].openHolidays, from: before[before.length - 1] };
  if (site !== null) return resolveOpenHolidays(rows, null, year, mainSiteId);
  return own.length ? { keys: own[0].openHolidays, from: own[0] } : { keys: [], from: null };
};

// Règles du planning : { pentecostWorked, rows, mainSiteId, siteId }.
// pentecostWorked : le lundi de Pentecôte est la journée de solidarité,
// jour travaillé normal (Paramètres → Politique légale). siteId : magasin
// affiché (null = principal). Un simple booléen (ancien appel) vaut
// pentecostWorked, sans aucun férié ouvert.
const normalize = (rules) => (typeof rules === 'object' && rules !== null
  ? { pentecostWorked: Boolean(rules.pentecostWorked), rows: rules.rows ?? [], mainSiteId: rules.mainSiteId ?? null, siteId: rules.siteId ?? null }
  : { pentecostWorked: Boolean(rules), rows: [], mainSiteId: null, siteId: null });

// Règles lues depuis GET /api/settings ; siteId : magasin affiché
export const holidayRulesFrom = (settings, siteId = null) => ({
  pentecostWorked: Boolean(settings?.pentecost_monday_worked),
  rows: settings?.holiday_settings ?? [],
  mainSiteId: settings?.main_site_id ?? null,
  siteId,
});

// Les mêmes règles pour un autre magasin
export const holidayRulesForSite = (rules, siteId) => (typeof rules === 'object' && rules !== null
  ? { ...rules, siteId: siteId ?? null }
  : rules);

// Jour férié d'une date "AAAA-MM-JJ" : { key, name, open } ou null
export const holidayInfo = (dateStr, rules = false) => {
  if (!dateStr) return null;
  const year = Number(dateStr.slice(0, 4));
  const key = holidaysOf(year).get(dateStr);
  if (!key) return null;
  const { pentecostWorked, rows, mainSiteId, siteId } = normalize(rules);
  if (pentecostWorked && key === 'lundi_pentecote') return null;
  const { keys } = resolveOpenHolidays(rows, siteId, year, mainSiteId);
  return { key, name: NAME_OF.get(key), open: keys.includes(key) };
};

// Nom du jour férié pour une date "AAAA-MM-JJ", sinon null
export const holidayName = (dateStr, rules = false) => holidayInfo(dateStr, rules)?.name ?? null;

// Jour férié où la boutique est fermée (ni travail, ni repos)
export const isClosedHoliday = (dateStr, rules = false) => {
  const h = holidayInfo(dateStr, rules);
  return Boolean(h && !h.open);
};
