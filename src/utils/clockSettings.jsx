// Pointage par QR code (6 déc. 2026) : réglages des alertes, partagés par
// la fenêtre Paramètres → Pointage et le résumé de sa tuile

export const CLOCK_CASES = [
  { key: 'late', label: 'Entrée en retard' },
  { key: 'early_in', label: 'Entrée en avance' },
  { key: 'early', label: 'Sortie en avance' },
  { key: 'late_out', label: 'Sortie après l\'heure prévue' },
  { key: 'missing_out', label: 'Sortie non pointée (vue le lendemain)' },
  { key: 'unplanned', label: 'Pointage un jour sans créneau au planning' },
];
export const CLOCK_MINUTES = [5, 10, 15, 30, 60];
export const minutesText = (m) => (m === 60 ? '1 h' : `${m} min`);

// Résumé de la tuile Paramètres
export const clockSummary = (data) => {
  if (!data) return 'QR code à imprimer';
  const n = data.sites.length;
  const qr = n > 1 ? `${n} QR codes, un par magasin` : 'QR code à imprimer';
  if (!data.alert_cases.length) return <>{qr}<br />Alertes coupées</>;
  return <>{qr}<br />Alerte au-delà de {minutesText(data.alert_minutes)} d'écart avec le planning</>;
};

