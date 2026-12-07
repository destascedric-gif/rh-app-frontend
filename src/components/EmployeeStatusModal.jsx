import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { deactivateEmployee, reactivateEmployee, getDepartureInfo, deleteEmployeePermanently } from '../api/employees';

// Retirer de l'équipe, réactiver ou supprimer un salarié (fiche et liste de
// l'équipe).
// Demande de Cédric (6 déc. 2026) : au retrait, on demande la date de
// départ, sauf si le salarié n'a jamais eu de créneau de travail. Elle sert
// de « sortie » dans le récap de paie envoyé au comptable.
// Refonte (7 déc. 2026) : « Désactiver » devient « Retirer de l'équipe »
// (l'historique est gardé, comme la loi le demande) ; « Supprimer
// définitivement » seulement pour une fiche sans aucune trace (créée par
// erreur : jamais planifiée, ni pointage, ni congé).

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
  const remove = action === 'delete';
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
      if (remove) await deleteEmployeePermanently(employee.id, token);
      else if (deactivate) await deactivateEmployee(employee.id, token, askDate ? date : null);
      else await reactivateEmployee(employee.id, token);
      await onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const title = remove ? `Supprimer la fiche de ${fullName} ?`
    : deactivate ? `Retirer ${fullName} de l'équipe ?`
    : `Réactiver ${fullName} ?`;
  const label = remove ? 'Supprimer définitivement' : deactivate ? "Retirer de l'équipe" : 'Réactiver';

  return (
    <div className="modal-overlay">
      <form className="modal modal-b status-modal" onSubmit={confirm} role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {remove && (
          <p>
            Cette fiche n'a encore aucun planning, pointage ni congé. Elle sera <strong>effacée pour de bon</strong>,
            avec son invitation. Cette action est définitive.
          </p>
        )}
        {deactivate && (
          <p>
            <strong>{fullName}</strong> ne pourra plus se connecter et ne comptera plus dans l'abonnement.
            Ses anciens plannings, pointages et récaps de paie restent consultables, comme la loi le demande.
            <span className="status-modal-note">
              Vous pourrez annuler à tout moment depuis Équipe → Voir les anciens salariés.
            </span>
          </p>
        )}
        {!remove && !deactivate && (
          <p><strong>{fullName}</strong> pourra de nouveau se connecter à l'application et revient dans l'équipe.</p>
        )}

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
              onChange={(e) => setDate(e.target.value)}
            />
            <span className="hint">
              Dernier jour du contrat, indiqué au comptable dans le récap de paie.
              {info.lastWorkDay && ` Dernier jour au planning : ${dayText(info.lastWorkDay).replace(/\.$/, '')}.`}
            </span>
          </div>
        )}

        {error && <p className="error-msg">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="submit" className={`btn-primary${remove || deactivate ? ' btn-danger-fill' : ''}`}
                  disabled={busy || (deactivate && info === null)}>
            {busy ? 'Enregistrement…' : label}
          </button>
        </div>
      </form>
    </div>
  );
}
