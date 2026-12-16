import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { downloadSchedulePdf } from '../../api/schedule';
import { isClosedHoliday } from '../../utils/holidays';
import { DEFAULT_OPEN_DAYS, mondayIndex } from '../../utils/openDays';

// « PDF du mois » (2 déc. 2026, demande de Cédric, maquette validée :
// Maquette design/PDF du planning (2 déc 2026)/Version 2 - semaines complètes/).
// Le gérant choisit la mise en page (vue d'ensemble ou semaine par semaine)
// et la période (semaines complètes du lundi au dimanche, ou du 1er au
// dernier jour du mois). Le serveur fabrique le PDF (schedulePdf.service.js).
// Ordinateur seulement : le bouton n'existe pas sur téléphone.

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const LAYOUT_KEY = 'orgaly_pdf_layout';
const PERIOD_KEY = 'orgaly_pdf_period';

const readChoice = (key, allowed, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
};
const saveChoice = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* stockage indisponible */ }
};

const dayLabel = (d) => `${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;

const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plusDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// Premier lundi et dernier dimanche des semaines qui touchent le mois. Comme
// le serveur (schedulePdf.service.js, 4 déc. 2026) : une semaine à cheval
// n'est gardée que si elle a un jour du mois ouvert (hors férié fermé) (ex. :
// novembre 2026 commence un dimanche férié → on part du lundi 2). Le serveur
// la garde aussi si quelqu'un travaille ce jour-là (cas rare, pas vu ici).
const fullWeeks = (year, month, openDays, holidayRules) => {
  const open = /^[01]{7}$/.test(openDays ?? '') ? openDays : DEFAULT_OPEN_DAYS;
  const useful = (d) => d.getMonth() === month && open[mondayIndex(d)] === '1' && !isClosedHoliday(isoOf(d), holidayRules);
  const hasUseful = (from) => [0, 1, 2, 3, 4, 5, 6].some((i) => useful(plusDays(from, i)));
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  let start = plusDays(first, -mondayIndex(first));
  let end = plusDays(last, 6 - mondayIndex(last));
  if (start < first && !hasUseful(start)) start = plusDays(start, 7);
  if (end > last && !hasUseful(plusDays(end, -6))) end = plusDays(end, -7);
  return { start, end, same: start.getTime() === first.getTime() && end.getTime() === last.getTime(), last };
};

export const DownloadIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pdfx-icon">
    <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" />
  </svg>
);

// site : onglet d'un magasin (entreprise à plusieurs magasins) → PDF de ce
// magasin ; employees = alors ses salariés (les renforts sont ajoutés par le serveur)
export default function SchedulePdfModal({ initialMonth, employees, filteredIds, openDays, holidayRules, onClose, site = null }) {
  const { token } = useAuth();
  const [month, setMonth] = useState(new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1));
  const [layout, setLayout] = useState(() => readChoice(LAYOUT_KEY, ['ensemble', 'semaines'], 'semaines'));
  const [period, setPeriod] = useState(() => readChoice(PERIOD_KEY, ['semaines', 'mois'], 'semaines'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const y = month.getFullYear();
  const m = month.getMonth();
  const weeks = fullWeeks(y, m, openDays, holidayRules);
  const active = employees.filter((e) => e.is_active !== false);
  const chosen = filteredIds.length > 0;
  const who = chosen
    ? `${filteredIds.length} salarié${filteredIds.length > 1 ? 's' : ''} choisi${filteredIds.length > 1 ? 's' : ''} dans le menu`
    : site
      ? `${site.name} : ${active.length} salarié${active.length > 1 ? 's' : ''} et les renforts`
      : `tous les salariés (${active.length})`;

  const shiftMonth = (n) => { setError(''); setMonth(new Date(y, m + n, 1)); };

  const download = async () => {
    setBusy(true);
    setError('');
    saveChoice(LAYOUT_KEY, layout);
    saveChoice(PERIOD_KEY, period);
    try {
      const blob = await downloadSchedulePdf({
        month: `${y}-${String(m + 1).padStart(2, '0')}`,
        layout,
        period,
        userIds: chosen ? filteredIds : [],
        siteId: site?.id ?? null,
      }, token);
      const name = `Planning ${MONTHS[m]} ${y}${site ? ` - ${site.name}` : ''} - ${layout === 'ensemble' ? 'vue d\'ensemble' : 'semaine par semaine'}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Laisser au navigateur le temps de lancer le téléchargement (Firefox)
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal modal-b wt-modal pdfx-modal" role="dialog" aria-modal="true" aria-labelledby="pdfx-title">
        {/* Style B (lot 2) : le mois en haut à droite, « pour qui » sous le titre */}
        <div className="modal-head">
          <h3 id="pdfx-title">Planning en PDF</h3>
          <div className="pdfx-month month-pick">
            <button type="button" className="btn-ghost pdfx-arrow" onClick={() => shiftMonth(-1)} disabled={busy} aria-label="Mois précédent">←</button>
            <b>{MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1)} {y}</b>
            <button type="button" className="btn-ghost pdfx-arrow" onClick={() => shiftMonth(1)} disabled={busy} aria-label="Mois suivant">→</button>
          </div>
        </div>
        <p className="modal-sub">{who.charAt(0).toUpperCase() + who.slice(1)}</p>

        <p className="pdfx-label">Mise en page</p>
        <div className="pdfx-layouts" role="radiogroup" aria-label="Mise en page">
          <label className={`pdfx-layout${layout === 'ensemble' ? ' pdfx-layout--on' : ''}`}>
            <input type="radio" name="pdfx-layout" checked={layout === 'ensemble'} onChange={() => setLayout('ensemble')} />
            <span className="pdfx-thumb"><img src="/planning-pdf/vue-ensemble.webp" alt="" width="84" height="60" /></span>
            <span><b>Vue d'ensemble</b>Un jour par colonne : tout le mois d'un coup d'œil.</span>
          </label>
          <label className={`pdfx-layout${layout === 'semaines' ? ' pdfx-layout--on' : ''}`}>
            <input type="radio" name="pdfx-layout" checked={layout === 'semaines'} onChange={() => setLayout('semaines')} />
            <span className="pdfx-thumb"><img src="/planning-pdf/semaine-par-semaine.webp" alt="" width="60" height="84" /></span>
            <span><b>Semaine par semaine</b>Plus gros, avec les pauses et le total de chaque semaine.</span>
          </label>
        </div>

        <p className="pdfx-label">Période</p>
        <div className="wt-opts" role="radiogroup" aria-label="Période">
          <label className={`wt-opt${period === 'semaines' ? ' wt-opt--on' : ''}`}>
            <input type="radio" name="pdfx-period" checked={period === 'semaines'} onChange={() => setPeriod('semaines')} />
            <span>
              <b>Semaines complètes</b>
              {weeks.same
                ? `Recommandé : ce mois tombe pile sur des semaines entières.`
                : `Recommandé : du lundi ${dayLabel(weeks.start)} au dimanche ${dayLabel(weeks.end)}, chaque semaine a son vrai total.`}
            </span>
          </label>
          <label className={`wt-opt${period === 'mois' ? ' wt-opt--on' : ''}`}>
            <input type="radio" name="pdfx-period" checked={period === 'mois'} onChange={() => setPeriod('mois')} />
            <span>
              <b>Du 1er au {weeks.last.getDate()} {MONTHS[m]}</b>
              {weeks.same ? 'Pareil ici : le mois commence un lundi et finit un dimanche.' : 'Les jours des mois voisins restent vides.'}
            </span>
          </label>
        </div>

        <div className="wt-sum">
          <p>Heures prévues au planning, pauses déduites. Les repos, congés et jours fériés apparaissent aussi (jamais le motif d'une absence).</p>
        </div>

        {error && <p className="error-msg">{error}</p>}

        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="button" className="btn-primary" onClick={download} disabled={busy}>
            <DownloadIcon />{busy ? 'Préparation…' : 'Télécharger le PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
