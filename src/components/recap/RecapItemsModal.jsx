import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { createRecapItem, updateRecapItem, deleteRecapItem } from '../../api/recap';
import RecapModal from './RecapModal';
import Select from '../Select';
import { euros, monthLabel, shortDate, lastDayOf, KIND_LABELS, SILAE_PRIMES, silaePrimeLabel } from './recapFormat';

// Primes, acomptes et remarques d'un salarié pour un mois (6 déc. 2026).
// Chaque ligne s'enregistre tout de suite ; le récap se met à jour derrière.
// Entreprises avec les fichiers Silae (31 déc. 2026) : la prime a un type (sa
// colonne dans Silae) et les tickets restaurant se comptent.

const EMPTY = { kind: 'prime', label: '', amount: '', note: '', silaeCode: '', date: '', quantity: '' };

const amountText = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

const PLACEHOLDERS = {
  prime: 'Ex. : Prime de fin d\'année',
  acompte: 'Ex. : versé le 15 en espèces',
  remarque: 'Ex. : changement d\'adresse, mutuelle à résilier, départ prévu le 31',
};

export default function RecapItemsModal({ employee, month, silae, onClose, onChanged }) {
  const { token } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));
  const items = employee.items;
  // Tickets restaurant : seulement avec Silae (une ligne déjà saisie reste modifiable)
  const kinds = Object.entries(KIND_LABELS)
    .filter(([k]) => k !== 'tickets' || silae || items.some((i) => i.kind === 'tickets'));

  // Tickets : le nombre de jours travaillés au planning est proposé
  const chooseKind = (kind) => setForm((f) => ({
    ...f, kind,
    quantity: kind === 'tickets' && !f.quantity && employee.workedDays ? String(employee.workedDays) : f.quantity,
  }));

  // Type de prime : remplit le nom s'il est vide ou s'il venait d'un autre type
  const chooseType = (code) => setForm((f) => ({
    ...f,
    silaeCode: code,
    label: !f.label.trim() || f.label === silaePrimeLabel(f.silaeCode) ? (silaePrimeLabel(code) ?? '') : f.label,
    date: code === 'ppv' ? f.date || lastDayOf(month) : '',
  }));

  const startEdit = (item) => {
    setEditingId(item.id);
    setError('');
    setForm({
      kind: item.kind, label: item.label ?? '', amount: amountText(item.amount), note: item.note ?? '',
      silaeCode: item.silaeCode ?? '', date: item.date ?? '', quantity: item.quantity ? String(item.quantity) : '',
    });
  };
  const cancelEdit = () => { setEditingId(null); setForm(EMPTY); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const payload = {
      kind: form.kind,
      label: form.kind === 'prime' ? form.label : null,
      amount: form.kind === 'prime' || form.kind === 'acompte' ? form.amount : null,
      note: form.kind === 'tickets' ? null : form.note,
      silaeCode: form.kind === 'prime' ? form.silaeCode : null,
      date: form.kind === 'prime' && form.silaeCode === 'ppv' ? form.date : null,
      quantity: form.kind === 'tickets' ? form.quantity : null,
    };
    try {
      if (editingId) await updateRecapItem(editingId, payload, token);
      else await createRecapItem({ ...payload, month, userId: employee.id }, token);
      await onChanged();
      setEditingId(null);
      setForm((f) => ({ ...EMPTY, kind: f.kind === 'tickets' ? 'prime' : f.kind }));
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
    if (i.kind === 'prime') {
      return (
        <>
          <strong>{i.label}</strong> · {euros(i.amount)} brut{i.note ? ` (${i.note})` : ''}{i.date ? ` · ${shortDate(i.date)}` : ''}
          {silae && silaePrimeLabel(i.silaeCode) !== i.label && (
            <span className="rc-sub rc-items-type">{i.silaeCode ? `Silae : ${silaePrimeLabel(i.silaeCode)}` : 'Pas dans les fichiers Silae'}</span>
          )}
        </>
      );
    }
    if (i.kind === 'tickets') return <><strong>{i.quantity}</strong> ticket{i.quantity > 1 ? 's' : ''} restaurant</>;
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
            {kinds.map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={form.kind === k}
                      className={form.kind === k ? 'on' : ''} onClick={() => chooseKind(k)}>{l}</button>
            ))}
          </div>
        </div>

        {form.kind === 'prime' && silae && (
          <div className={form.silaeCode === 'ppv' ? 'rc-items-grid' : undefined}>
            <div className="field">
              <label htmlFor="rc-type">Type de prime dans Silae</label>
              <Select id="rc-type" value={form.silaeCode} onChange={(e) => chooseType(e.target.value)}>
                <option value="">Aucun : seulement dans le récap</option>
                {SILAE_PRIMES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </div>
            {form.silaeCode === 'ppv' && (
              <div className="field">
                <label htmlFor="rc-date">Date</label>
                <input id="rc-date" type="date" value={form.date} required onChange={(e) => set('date', e.target.value)} />
              </div>
            )}
          </div>
        )}
        {form.kind === 'tickets' && (
          <div className="field">
            <label htmlFor="rc-quantity">Nombre de tickets restaurant</label>
            <input id="rc-quantity" className="rc-quantity" type="number" min="1" max="99" step="1" value={form.quantity}
                   onChange={(e) => set('quantity', e.target.value)} />
            {employee.workedDays > 0 && (
              <span className="hint">{employee.workedDays} jour{employee.workedDays > 1 ? 's' : ''} travaillé{employee.workedDays > 1 ? 's' : ''} au planning ce mois-ci.</span>
            )}
          </div>
        )}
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
