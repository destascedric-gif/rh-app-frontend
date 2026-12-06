import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { createRecapItem, updateRecapItem, deleteRecapItem } from '../../api/recap';
import RecapModal from './RecapModal';
import { euros, monthLabel, KIND_LABELS } from './recapFormat';

// Primes, acomptes et remarques d'un salarié pour un mois (6 déc. 2026).
// Chaque ligne s'enregistre tout de suite ; le récap se met à jour derrière.

const EMPTY = { kind: 'prime', label: '', amount: '', note: '' };

const amountText = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

const PLACEHOLDERS = {
  prime: 'Ex. : Prime de fin d\'année',
  acompte: 'Ex. : versé le 15 en espèces',
  remarque: 'Ex. : changement d\'adresse, mutuelle à résilier, départ prévu le 31',
};

export default function RecapItemsModal({ employee, month, onClose, onChanged }) {
  const { token } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));
  const items = employee.items;

  const startEdit = (item) => {
    setEditingId(item.id);
    setError('');
    setForm({ kind: item.kind, label: item.label ?? '', amount: amountText(item.amount), note: item.note ?? '' });
  };
  const cancelEdit = () => { setEditingId(null); setForm(EMPTY); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const payload = {
      kind: form.kind,
      label: form.kind === 'prime' ? form.label : null,
      amount: form.kind === 'remarque' ? null : form.amount,
      note: form.note,
    };
    try {
      if (editingId) await updateRecapItem(editingId, payload, token);
      else await createRecapItem({ ...payload, month, userId: employee.id }, token);
      await onChanged();
      setEditingId(null);
      setForm((f) => ({ ...EMPTY, kind: f.kind }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item) => {
    setBusy(true);
    setError('');
    try {
      await deleteRecapItem(item.id, token);
      if (editingId === item.id) cancelEdit();
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const itemLine = (i) => {
    if (i.kind === 'prime') return <><strong>{i.label}</strong> · {euros(i.amount)} brut{i.note ? ` (${i.note})` : ''}</>;
    if (i.kind === 'acompte') return <><strong>{euros(i.amount)}</strong> net versé{i.note ? ` (${i.note})` : ''}</>;
    return i.note;
  };

  return (
    <RecapModal
      title="Primes et remarques"
      subtitle={[`${employee.firstName} ${employee.lastName}`, employee.jobTitle, monthLabel(month)].filter(Boolean).join(' · ')}
      className="rc-items-modal"
      onClose={onClose}
    >
      {items.length > 0 && (
        <ul className="rc-items">
          {items.map((i) => (
            <li key={i.id} className={editingId === i.id ? 'is-editing' : ''}>
              <span className={`rc-kind rc-kind--${i.kind}`}>{KIND_LABELS[i.kind]}</span>
              <span className="rc-items-text">{itemLine(i)}</span>
              <button type="button" className="rc-link" onClick={() => startEdit(i)} disabled={busy}>Modifier</button>
              <button type="button" className="rc-items-del" onClick={() => remove(i)} disabled={busy}
                      aria-label={`Supprimer : ${KIND_LABELS[i.kind]}`} title="Supprimer">×</button>
            </li>
          ))}
        </ul>
      )}

      <form className="rc-items-form" onSubmit={submit}>
        <div className="rc-items-form-head">
          <span>{editingId ? 'Modifier la ligne' : items.length ? 'Ajouter une ligne' : 'Ajouter'}</span>
          <div className="rc-seg" role="radiogroup" aria-label="Type">
            {Object.entries(KIND_LABELS).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={form.kind === k}
                      className={form.kind === k ? 'on' : ''} onClick={() => set('kind', k)}>{l}</button>
            ))}
          </div>
        </div>

        {form.kind === 'prime' && (
          <div className="rc-items-grid">
            <div className="field">
              <label htmlFor="rc-label">Nom de la prime</label>
              <input id="rc-label" data-autofocus value={form.label} maxLength={120}
                     placeholder={PLACEHOLDERS.prime} onChange={(e) => set('label', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rc-amount">Montant brut</label>
              <div className="rc-euro"><input id="rc-amount" inputMode="decimal" value={form.amount}
                     placeholder="0,00" onChange={(e) => set('amount', e.target.value)} /><span>€</span></div>
            </div>
          </div>
        )}
        {form.kind === 'acompte' && (
          <div className="rc-items-grid">
            <div className="field">
              <label htmlFor="rc-note">Précision <span className="rc-opt">(facultatif)</span></label>
              <input id="rc-note" value={form.note} maxLength={300}
                     placeholder={PLACEHOLDERS.acompte} onChange={(e) => set('note', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rc-amount">Montant versé (net)</label>
              <div className="rc-euro"><input id="rc-amount" inputMode="decimal" value={form.amount}
                     placeholder="0,00" onChange={(e) => set('amount', e.target.value)} /><span>€</span></div>
            </div>
          </div>
        )}
        {form.kind === 'remarque' && (
          <div className="field">
            <label htmlFor="rc-note">Remarque pour le comptable</label>
            <textarea id="rc-note" rows={3} value={form.note} maxLength={300}
                      placeholder={PLACEHOLDERS.remarque} onChange={(e) => set('note', e.target.value)} />
          </div>
        )}

        {error && <p className="error-msg">{error}</p>}
        <div className="form-actions">
          {editingId
            ? <button type="button" className="btn-ghost" onClick={cancelEdit} disabled={busy}>Annuler</button>
            : <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Fermer</button>}
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Enregistrement…' : editingId ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
      </form>
    </RecapModal>
  );
}
