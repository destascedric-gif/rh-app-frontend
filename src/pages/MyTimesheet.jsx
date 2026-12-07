import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getMyTimesheets, addMyTimesheet, updateMyTimesheet, deleteMyTimesheet } from '../api/employees';
import { getSettings } from '../api/settings';
import PageHeader from '../components/PageHeader';
import Select from '../components/Select';
import { frDecimal } from '../utils/formatNumber';
import { TrashIcon } from '../components/NavIcons';

const MONTHS = [
  'Janvier','Février','Mars','Avril','Mai','Juin',
  'Juillet','Août','Septembre','Octobre','Novembre','Décembre',
];

const formatTime = (t) => t ? t.slice(0, 5) : '—';
const EMPTY_FORM = { date: '', clockIn: '', clockOut: '', breakMinutes: 0, note: '' };

const STATUS_BADGE = {
  'validé':     { label: 'Validé',      className: 'badge-active' },
  'en_attente': { label: 'En attente',  className: 'badge-pending' },
  'refusé':     { label: 'Refusé',      className: 'badge-inactive' },
};

export default function MyTimesheet() {
  const { token } = useAuth();

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year,  setYear]  = useState(now.getFullYear());
  const [rows,  setRows]  = useState([]);
  // « Chargement… » tant que le mois choisi n'est pas celui reçu
  const [loadedKey, setLoadedKey] = useState(null);
  const loading = loadedKey !== `${year}-${month}`;
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Pointage par QR code (6 déc. 2026) : activé pour l'entreprise ?
  const [qrClock, setQrClock] = useState(false);
  const [pauseScan, setPauseScan] = useState(false);
  useEffect(() => {
    getSettings(token).then((s) => {
      setQrClock(Boolean(s.qr_clock_enabled));
      setPauseScan(Boolean(s.clock_pause_scan));
    }).catch(() => {});
  }, [token]);

  const load = useCallback(() => getMyTimesheets({ month, year }, token)
    .then(setRows)
    .finally(() => setLoadedKey(`${year}-${month}`)), [month, year, token]);

  useEffect(() => { load(); }, [load]);

  // Seules les heures validées par l'admin comptent dans les totaux affichés.
  const validatedRows = rows.filter((r) => r.status === 'validé');
  const totalHours = validatedRows.reduce((sum, r) => sum + (parseFloat(r.total_hours) || 0), 0);
  const daysWorked = validatedRows.filter((r) => r.clock_in).length;
  const years = Array.from({ length: 3 }, (_, i) => now.getFullYear() - i);

  const openNew = () => {
    setForm({ ...EMPTY_FORM, date: new Date().toISOString().slice(0, 10) });
    setEditingId('new');
    setError('');
  };

  const openEdit = (r) => {
    setForm({
      date: r.date.slice(0, 10),
      clockIn: r.clock_in?.slice(0, 5) ?? '',
      clockOut: r.clock_out?.slice(0, 5) ?? '',
      breakMinutes: r.break_minutes ?? 0,
      note: r.note ?? '',
    });
    setEditingId(r.id);
    setError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId === 'new') await addMyTimesheet(form, token);
      else await updateMyTimesheet(editingId, form, token);
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setSaving(true);
    try {
      await deleteMyTimesheet(id, token);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <PageHeader title="Mon pointage" />

      <div className="timesheet-tab">
        <div className="timesheet-filters" style={{ justifyContent: 'space-between', display: 'flex' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <Select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {MONTHS.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
            </Select>
            <Select value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </div>
          <button className={qrClock ? 'btn-ghost' : 'btn-primary'} onClick={openNew}>
            {qrClock ? 'Oubli de scan ? Ajouter à la main' : '+ Ajouter un pointage'}
          </button>
        </div>

        {qrClock && (
          <p className="notif-bar">
            Pointez en visant l'affiche du magasin avec l'appareil photo de votre téléphone
            {pauseScan ? ", à l'entrée, en partant en pause, en revenant et à la sortie." : ", à l'entrée et à la sortie."}
            Un pointage ajouté à la main attend l'accord de votre responsable.
          </p>
        )}

        <div className="timesheet-summary">
          <div className="summary-card">
            <div className="summary-value">{daysWorked}</div>
            <div className="summary-label">Jours travaillés</div>
          </div>
          <div className="summary-card">
            <div className="summary-value">{frDecimal(totalHours)} h</div>
            <div className="summary-label">Heures totales</div>
          </div>
          <div className="summary-card">
            <div className="summary-value">{daysWorked > 0 ? frDecimal(totalHours / daysWorked) : '—'} h</div>
            <div className="summary-label">Moyenne / jour</div>
          </div>
        </div>

        {loading ? (
          <p className="tab-loading">Chargement…</p>
        ) : rows.length === 0 ? (
          <p className="empty-state">Aucun pointage saisi pour cette période.</p>
        ) : (
          <>
          <table className="rh-table my-compact my-ts-table">
            <thead>
              <tr>
                <th>Date</th><th>Entrée</th><th>Sortie</th><th>Pause</th><th>Total</th><th>Note</th><th>Statut</th><th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const badge = STATUS_BADGE[r.status] ?? STATUS_BADGE['validé'];
                return (
                  <tr key={r.id}>
                    <td className="mc-a">
                      {new Date(r.date).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                      {/* Téléphone : une ligne courte par jour (refonte, lot 5) */}
                      <span className="mc-phone"> · {formatTime(r.clock_in)} → {formatTime(r.clock_out)}</span>
                    </td>
                    <td className="mc-hide">{formatTime(r.clock_in)}</td>
                    <td className="mc-hide">{formatTime(r.clock_out)}</td>
                    <td className="mc-c">
                      <span className="mc-desk">{r.break_minutes ? `${r.break_minutes} min` : '—'}</span>
                      <span className="mc-phone">{r.break_minutes ? `Pause ${r.break_minutes} min` : 'Sans pause'}{r.note ? ` · ${r.note}` : ''}</span>
                    </td>
                    <td className="mc-b"><strong>{r.total_hours ? `${r.total_hours} h` : '—'}</strong></td>
                    <td className="text-muted mc-hide">{r.note || ''}</td>
                    <td className="mc-d"><span className={`badge ${badge.className}`}>{badge.label}</span></td>
                    <td className="mc-actions">
                      {/* Ligne faite par les scans du QR code : seul le responsable la corrige */}
                      {r.source && r.source !== 'saisie' ? (
                        <span className="ts-source">{r.source === 'qr' ? 'QR code' : 'QR, corrigé'}</span>
                      ) : r.status === 'en_attente' ? (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <button className="btn-ghost" style={{ padding: '3px 8px' }} onClick={() => openEdit(r)}>Modifier</button>
                          <button className="ts-trash" title="Supprimer" aria-label="Supprimer ce pointage" onClick={() => handleDelete(r.id)} disabled={saving}><TrashIcon /></button>
                        </div>
                      ) : null /* Validé ou refusé : seul le responsable peut encore le corriger (7 déc. 2026) */}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.some((r) => (!r.source || r.source === 'saisie') && r.status !== 'en_attente') && (
            <p className="hint ts-lock-hint">
              Un pointage validé ou refusé ne se modifie plus : demandez à votre responsable s'il faut le corriger.
            </p>
          )}
          </>
        )}
      </div>

      {editingId && (
        <div className="modal-overlay">
          <div className="modal modal-b" style={{ maxWidth: 520 }}>
            <h3>{editingId === 'new' ? 'Ajouter un pointage' : 'Modifier le pointage'}</h3>
            <form onSubmit={handleSave}>
              {/* Refonte : date, entrée et sortie sur une ligne ; pause et note dessous */}
              <div className="ts-grid">
                <div className="field ts-date">
                  <label htmlFor="ts-date">Date</label>
                  <input id="ts-date" type="date" value={form.date} onChange={(e) => setForm(f => ({ ...f, date: e.target.value }))} disabled={editingId !== 'new'} required />
                </div>
                <div className="field">
                  <label htmlFor="ts-in">Entrée</label>
                  <input id="ts-in" type="time" value={form.clockIn} onChange={(e) => setForm(f => ({ ...f, clockIn: e.target.value }))} />
                </div>
                <div className="field">
                  <label htmlFor="ts-out">Sortie</label>
                  <input id="ts-out" type="time" value={form.clockOut} onChange={(e) => setForm(f => ({ ...f, clockOut: e.target.value }))} />
                </div>
                <div className="field">
                  <label htmlFor="ts-break">Pause (min)</label>
                  <input id="ts-break" type="number" min="0" value={form.breakMinutes} onChange={(e) => setForm(f => ({ ...f, breakMinutes: e.target.value }))} />
                </div>
                <div className="field ts-note">
                  <label htmlFor="ts-note">Note <span className="field-opt">(optionnel)</span></label>
                  <input id="ts-note" type="text" value={form.note} onChange={(e) => setForm(f => ({ ...f, note: e.target.value }))} placeholder="Ex : télétravail…" />
                </div>
              </div>
              {error && <p className="error-msg">{error}</p>}
              <div className="form-actions">
                <button type="button" className="btn-ghost" onClick={() => setEditingId(null)} disabled={saving}>Annuler</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
