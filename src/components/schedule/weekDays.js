// Outils de dates du planning, partagés par plusieurs écrans (sortis de
// WeekView.jsx le 4 déc. 2026 : un fichier de composant ne doit exporter que
// des composants, sinon le rechargement à chaud de Vite ne marche plus).

// Les 7 jours (objets Date) de la semaine qui commence au lundi donné
export const getWeekDays = (monday) => {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return d;
  });
};

// Date → 'AAAA-MM-JJ' (jour local, pas UTC)
export const toISO = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};
