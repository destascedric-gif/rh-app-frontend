import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { updateRecapSettings } from '../../api/recap';
import Select from '../Select';
import { REMINDERS } from './recapFormat';

// Paramètres → Expert-comptable (6 déc. 2026) : à qui envoyer le récap de
// paie, et rappel mensuel par e-mail si le récap n'est pas encore parti.

export default function AccountantSettings({ initial, onSaved, onCancel }) {
  const { token } = useAuth();
  const [form, setForm] = useState({
    accountantFirm: initial?.accountantFirm ?? '',
    accountantEmail: initial?.accountantEmail ?? '',
    accountantContact: initial?.accountantContact ?? '',
    reminder: initial?.reminder ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await updateRecapSettings(form, token);
      onSaved(res.settings);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <p className="settings-intro">
        Le récap de paie lui est envoyé quand vous cliquez sur « Envoyer au comptable ». Rien n'est envoyé sans votre clic.
      </p>
      <div className="field">
        <label htmlFor="acc-firm">Nom du cabinet</label>
        <input id="acc-firm" value={form.accountantFirm} maxLength={150} onChange={(e) => set('accountantFirm', e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="acc-email">E-mail pour la paie</label>
        <input id="acc-email" type="email" value={form.accountantEmail} maxLength={255}
               onChange={(e) => set('accountantEmail', e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="acc-contact">Interlocuteur <span className="rc-opt">(facultatif)</span></label>
        <input id="acc-contact" value={form.accountantContact} maxLength={150}
               placeholder="Ex. : Mme Laurent, gestionnaire de paie"
               onChange={(e) => set('accountantContact', e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="acc-reminder">Me rappeler d'envoyer le récap</label>
        <Select id="acc-reminder" value={form.reminder} onChange={(e) => set('reminder', e.target.value)}>
          {REMINDERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        <span className="hint">Un e-mail ce jour-là, seulement si le récap du mois n'est pas encore parti.</span>
      </div>
      {error && <p className="error-msg">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={saving}>Annuler</button>
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
    </form>
  );
}
