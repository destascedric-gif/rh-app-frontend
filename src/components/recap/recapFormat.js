// Récap de paie : petits outils d'affichage (mêmes textes que le PDF)

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const pad = (n) => String(n).padStart(2, '0');

// 201.5 → « 201 h 30 »
export const fmtHours = (h) => {
  const total = Math.round((Number(h) || 0) * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return mm ? `${hh} h ${pad(mm)}` : `${hh} h`;
};

export const euros = (n) => `${(Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const dayLabel = (d) => (Number(d.slice(8, 10)) === 1 ? '1er' : String(Number(d.slice(8, 10))));
// 'AAAA-MM-JJ' → « 12 nov. »
export const shortDate = (d) => `${dayLabel(d)} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`;

const nextDay = (d) => {
  const x = new Date(`${d}T12:00:00`);
  x.setDate(x.getDate() + 1);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};

// { start, end } → « du 16 au 18 nov. », « le 27 nov. », « les 5 et 6 nov. »
export const rangeLabel = ({ start, end }) => {
  if (start === end) return `le ${shortDate(start)}`;
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  if (nextDay(start) === end) return sameMonth ? `les ${dayLabel(start)} et ${shortDate(end)}` : `les ${shortDate(start)} et ${shortDate(end)}`;
  return sameMonth ? `du ${dayLabel(start)} au ${shortDate(end)}` : `du ${shortDate(start)} au ${shortDate(end)}`;
};
export const rangesLabel = (ranges) => ranges.map(rangeLabel).join(', ');

// Mois 'AAAA-MM'
export const monthKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
export const addMonths = (key, delta) => {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
};
export const monthName = (key) => MONTHS[Number(key.slice(5, 7)) - 1];
export const monthLabel = (key) => `${monthName(key)} ${key.slice(0, 4)}`;
// « de novembre », « d'avril », « d'août », « d'octobre »
export const ofMonth = (key) => (/^[aeiouyéèê]/i.test(monthName(key)) ? `d'${monthName(key)}` : `de ${monthName(key)}`);

// Mois ouvert par défaut : le mois en cours à partir du 15 (le comptable
// attend souvent les éléments avant le jour de paie), sinon le mois écoulé
export const defaultMonth = (today = new Date()) => monthKey(today.getDate() >= 15
  ? today
  : new Date(today.getFullYear(), today.getMonth() - 1, 1));

// Date et heure d'envoi : « 2 déc. à 9 h 14 »
export const sentAtLabel = (iso) => {
  const d = new Date(iso);
  const date = `${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return `${date} à ${d.getHours()} h ${pad(d.getMinutes())}`;
};

// Gérant sans contrat de travail : payé au fixe, quel que soit son temps au planning
export const contractLabel = (e) => (e.fixedPay
  ? 'Dirigeant · rémunération fixe'
  : [e.contractType, `${String(e.weeklyHours).replace('.', ',')} h`].filter(Boolean).join(' · '));

// Couleur de la pastille d'une absence
export const absenceTone = (key) => {
  if (key === 'cp' || key === 'rtt') return 'cp';
  if (key === 'maladie' || key === 'parental') return 'mal';
  return 'ss';
};

export const KIND_LABELS = { prime: 'Prime', acompte: 'Acompte', tickets: 'Tickets', remarque: 'Remarque' };

// Types de prime des fichiers Silae (31 déc. 2026) : mêmes codes que le
// serveur (silaeExport.service.js)
export const SILAE_PRIMES = [
  ['excep', 'Prime exceptionnelle'],
  ['assiduite', 'Prime d\'assiduité'],
  ['anciennete', 'Prime d\'ancienneté'],
  ['carburant', 'Carburant'],
  ['transport', 'Transport'],
  ['vehicule', 'Véhicule'],
  ['precarite', 'Prime de précarité (fin de CDD)'],
  ['ppv', 'Prime de partage de la valeur'],
];
export const silaePrimeLabel = (code) => SILAE_PRIMES.find(([k]) => k === code)?.[1] ?? null;

// Dernier jour d'un mois 'AAAA-MM' → 'AAAA-MM-JJ'
export const lastDayOf = (key) => {
  const [y, m] = key.split('-').map(Number);
  return `${key}-${pad(new Date(y, m, 0).getDate())}`;
};

// Rappel mensuel d'envoi (Paramètres → Expert-comptable)
export const REMINDERS = [
  ['', 'Pas de rappel'],
  ['d20', 'Le 20 du mois'],
  ['d25', 'Le 25 du mois'],
  ['last', 'Le dernier jour du mois'],
  ['n1', 'Le 1er du mois suivant'],
  ['n5', 'Le 5 du mois suivant'],
];
export const reminderLabel = (code) => REMINDERS.find(([k]) => k === (code || ''))?.[1] ?? 'Pas de rappel';
