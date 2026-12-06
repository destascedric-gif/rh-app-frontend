import { useEffect, useState } from 'react';
import { applyClockAdjust, previewClockAdjust } from '../api/clock';
import { frDate } from '../utils/frDate';

// ─────────────────────────────────────────────────────────────
// « Mettre le planning à l'heure pointée » (6 déc. 2026, demande de Cédric)
// Fenêtre de confirmation ouverte depuis un écart du tableau de bord : ce qui
// change dans le planning et les heures de la journée. Rien n'est écrit
// avant le clic. Les heures payées suivent le planning.
// ─────────────────────────────────────────────────────────────

// « 13:24 » → « 13 h 24 »
const hText = (t) => {
  const [h, m] = String(t).split(':');
  return `${Number(h)} h ${m}`;
};
// 336 → « 5 h 36 » ; 360 → « 6 h »
const durText = (min) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

export default function ClockAdjustModal({ alert, token, onDone, onClose }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    previewClockAdjust(alert.id, token)
      .then((p) => { if (alive) setPreview(p); })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [alert.id, token]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onClose]);

  const confirm = async () => {
    setSaving(true);
    setError('');
    try {
      await applyClockAdjust(alert.id, token);
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const create = preview?.kind === 'create';
  const day = frDate(`${alert.date}T12:00:00`, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
      <div className="modal wt-modal wt-modal--narrow" role="dialog" aria-modal="true" aria-labelledby="clkadj-title">
        <h3 id="clkadj-title">{create ? 'Ajouter ce créneau au planning ?' : 'Mettre le planning à l\'heure pointée ?'}</h3>
        <p className="wt-sub">{alert.employee_name} · {day}</p>

        {!preview && !error && <p className="hint">Préparation…</p>}

        {preview && !create && (
          <div className="wt-sum clkadj-sum">
            {preview.changed.start && (
              <p>Arrivée : <s>{hText(preview.before.start)}</s> → <b>{hText(preview.after.start)}</b></p>
            )}
            {preview.changed.end && (
              <p>Départ : <s>{hText(preview.before.end)}</s> → <b>{hText(preview.after.end)}</b></p>
            )}
            <p>Heures de la journée : {durText(preview.before.minutes)} → <b>{durText(preview.after.minutes)}</b></p>
            {preview.removed_breaks > 0 && (
              <p className="hint">La pause prévue en dehors de ces horaires est retirée.</p>
            )}
          </div>
        )}

        {preview && create && (
          <div className="wt-sum clkadj-sum">
            <p>Créneau de travail : <b>{hText(preview.after.start)} – {hText(preview.after.end)}</b> ({durText(preview.after.minutes)})</p>
            {preview.breaks.map((b) => (
              <p key={b.start}>Pause : {hText(b.start)} – {hText(b.end)}</p>
            ))}
            {preview.replaces_rest && <p className="hint">Il remplace le repos prévu ce jour-là.</p>}
          </div>
        )}

        {preview && <p className="hint">Les heures payées suivent le planning.</p>}
        {error && <p className="error-msg">{error}</p>}

        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>{preview ? 'Annuler' : 'Fermer'}</button>
          {preview && (
            <button type="button" className="btn-primary" onClick={confirm} disabled={saving}>
              {saving ? 'Enregistrement…' : create ? 'Ajouter au planning' : 'Mettre à jour le planning'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
