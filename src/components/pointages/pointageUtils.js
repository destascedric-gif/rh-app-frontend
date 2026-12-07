import { frDate } from '../../utils/frDate';

// Textes communs au tableau de bord et à la page « Pointages » (refonte du
// 7 déc. 2026 : la gestion des pointages a quitté le tableau de bord).

// « 08:30:00 » → « 8h30 »
export const shortTime = (t) => {
  if (!t) return '?';
  const [h, m] = String(t).slice(0, 5).split(':');
  return `${Number(h)}h${m}`;
};

// « 2026-12-05 » → « 5 déc. »
export const shortDate = (d) => frDate(d, { day: 'numeric', month: 'short' });

export const initials = (name = '') => name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();

// Détail d'un écart (QR) : ce qui a été pointé face au planning
export const alertDetail = (a) => a.cases.map((c) => {
  if (c.key === 'late') return `Entrée ${shortTime(a.clock_in)}, prévue ${shortTime(a.planned_start)} (+${c.minutes} min)`;
  if (c.key === 'early_in') return `Entrée ${shortTime(a.clock_in)}, prévue ${shortTime(a.planned_start)} (−${c.minutes} min)`;
  if (c.key === 'early') return `Sortie ${shortTime(a.clock_out)}, prévue ${shortTime(a.planned_end)} (−${c.minutes} min)`;
  if (c.key === 'late_out') return `Sortie ${shortTime(a.clock_out)}, prévue ${shortTime(a.planned_end)} (+${c.minutes} min)`;
  if (c.key === 'missing_out') return `Sortie non pointée (entrée ${shortTime(a.clock_in)})`;
  return `Pointé ${shortTime(a.clock_in)}${a.clock_out ? ` – ${shortTime(a.clock_out)}` : ''} sans créneau au planning`;
}).join(' · ');

// Version courte, pour une case du tableau de la semaine
export const caseShort = (c) => {
  if (c.key === 'late') return `Entrée +${c.minutes} min`;
  if (c.key === 'early_in') return `Entrée −${c.minutes} min`;
  if (c.key === 'early') return `Sortie −${c.minutes} min`;
  if (c.key === 'late_out') return `Sortie +${c.minutes} min`;
  if (c.key === 'missing_out') return 'Sortie non pointée';
  return 'Sans créneau';
};

// « Mettre le planning à l'heure pointée » : écart d'entrée ou de sortie ;
// « Ajouter au planning » : jour pointé sans créneau (sortie pointée)
export const adjustLabel = (a) => {
  const keys = a.cases.map((c) => c.key);
  if (['late', 'early_in', 'early', 'late_out'].some((k) => keys.includes(k))) return 'Mettre le planning à l\'heure pointée';
  if (keys.includes('unplanned') && a.clock_out) return 'Ajouter au planning';
  return null;
};
