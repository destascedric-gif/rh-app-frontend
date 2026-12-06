import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { deactivateEmployee, reactivateEmployee, getDepartureInfo } from '../api/employees';

// Désactiver ou réactiver un salarié (fiche et liste de l'équipe).
// Demande de Cédric (6 déc. 2026) : à la désactivation, on demande la date de
// départ, sauf si le salarié n'a jamais eu de créneau de travail. Elle sert
// de « sortie » dans le récap de paie envoyé au comptable.

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const pad = (n) => String(n).padStart(2, '0');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dayText = (iso) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d === 1 ? '1er' : d} ${MONTHS_SHORT[m - 1]}`;
};

export default function EmployeeStatusModal({ employee, action, onClose, onDone }) {
  const { token } = useAuth();
  const deactivate = action === 'deactivate';
  const fullName = `${employee.first_name} ${employee.last_name}`;

  // null = en cours de lecture ; { hasWorked, lastWorkDay, hireDate }
  const [info, setInfo] = useState(deactivate ? null : {});
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!deactivate) return;
    getDepartureInfo(employee.id, token)
      .then((d) => {
        setInfo(d);
        setDate(d.lastWorkDay || todayIso());
      })
      .catch((err) => { setInfo({}); setError(err.message); });
  }, [deactivate, employee.id, token]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const askDate = deactivate && info?.hasWorked;

  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (deactivate) await deactivateEmployee(employee.id, token, askDate ? date : null);
      else await reactivateEmployee(employee.id, token);
      await onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay">
      <form className="modal" onSubmit={confirm} role="dialog" aria-modal="true"
            aria-label={deactivate ? 'Désactiver cet employé' : 'Réactiver cet employé'}>
        <h3>{deactivate ? 'Désactiver cet employé ?' : 'Réactiver cet employé ?'}</h3>
        <p>
          <strong>{fullName}</strong>
          {deactivate
            ? ' ne pourra plus se connecter à l\'application. Ses données (planning, pointage, documents) sont conservées et il pourra être réactivé à tout moment.'
            : ' pourra de nouveau se connecter à l\'application.'}
        </p>

        {deactivate && info === null && <p className="tab-loading">Chargement…</p>}
        {askDate && (
          <div className="field departure-field">
            <label htmlFor="departure-date">Date de départ</label>
            <input
              id="departure-date"
              type="date"
              value={date}
              min={info.hireDate || undefined}
              required
              autoFocus
              onChange={(e) => setDate(e.target.value)}
            />
            <span className="hint">
              Dernier jour du contrat, indiqué au comptable dans le récap de paie.
              {info.lastWorkDay && ` Dernier jour au planning : ${dayText(info.lastWorkDay)}.`}
            </span>
          </div>
        )}

        {error && <p className="error-msg">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="submit" className="btn-primary" disabled={busy || (deactivate && info === null)}>
            {busy ? 'Enregistrement…' : deactivate ? 'Désactiver' : 'Réactiver'}
          </button>
        </div>
      </form>
    </div>
  );
}
