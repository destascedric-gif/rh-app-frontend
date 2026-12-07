import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getTimesheets, addTimesheet, updateTimesheet, deleteTimesheet, reviewTimesheet } from '../../api/employees';
import { notifyRequestsChanged } from '../../utils/notifications';
import Select from '../Select';
import { frDecimal } from '../../utils/formatNumber';

const STATUS_BADGE = {
  'validé':     { label: 'Validé',      className: 'badge-active' },
  'en_attente': { label: 'En attente',  className: 'badge-pending' },
  'refusé':     { label: 'Refusé',      className: 'badge-inactive' },
};

const MONTHS = [
  'Janvier','Février','Mars','Avril','Mai','Juin',
  'Juillet','Août','Septembre','Octobre','Novembre','Décembre',
];

const formatTime = (t) => t ? t.slice(0, 5) : '—';

const EMPTY_FORM = { date: '', clockIn: '', clockOut: '', breakMinutes: 0, note: '' };

// Comment la ligne a été faite (pointage par QR code, 6 déc. 2026)
const SOURCE_LABELS = { qr: 'QR code', 'corrigé': 'QR, corrigé', saisie: 'À la main' };

// initialMonth : « 2026-12 » (lien « Corriger » d'un écart du tableau de bord)
export default function TimesheetTab({ employeeId, initialMonth = null }) {
  const { token } = useAuth();

  const now = new Date();
  const [month, setMonth] = useState(initialMonth ? Number(initialMonth.slice(5, 7)) : now.getMonth() + 1);
  const [year,  setYear]  = useState(initialMonth ? Number(initialMonth.slice(0, 4)) : now.getFullYear());
  const [rows,  setRows]  = useState([]);
  // « Chargement… » tant que le mois choisi n'est pas celui reçu
  const [loadedKey, setLoadedKey] = useState(null);
  const loading = loadedKey !== `${employeeId}|${year}-${month}`;
  const [editingId, setEditingId] = useState(null); // null = pas de form, 'new' = ajout
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => getTimesheets(employeeId, { month, year }, token)
    .then(setRows)
    .finally(() => setLoadedKey(`${employeeId}|${year}-${month}`)), [employeeId, month, year, token]);

  useEffect(() => { load(); }, [load]);

  // Seules les heures validées comptent dans les totaux — une saisie de
  // l'employé encore en attente ne doit pas gonfler ses statistiques.
  const validatedRows = rows.filter((r) => r.status === 'validé');
  const totalHours = validatedRows.reduce((sum, r) => sum + (parseFloat(r.total_hours) || 0), 0);
  const daysWorked = validatedRows.filter((r) => r.clock_in).length;
  const pendingCount = rows.filter((r) => r.status === 'en_attente').length;
  // Colonne « Pointé » seulement quand des lignes viennent du QR code
  const showSource = rows.some((r) => r.source && r.source !== 'saisie');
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
      if (editingId === 'new') {
        await addTimesheet(employeeId, form, token);
      } else {
        await updateTimesheet(employeeId, editingId, form, token);
      }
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
      await deleteTimesheet(employeeId, id, token);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (id, status) => {
    setSaving(true);
    try {
      await reviewTimesheet(employeeId, id, status, token);
      notifyRequestsChanged();
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="timesheet-tab">
      {/* Filtres mois / année */}
      <div className="timesheet-filters" style={{ justifyContent: 'space-between', display: 'flex' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => (
              <option key={i + 1} value={i + 1}>{m}</option>
            ))}
          </Select>
          <Select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </div>
        <button className="btn-primary" onClick={openNew}>+ Ajouter un pointage</button>
      </div>

      {pendingCount > 0 && (
        <p className="notif-bar">
          🕐 {pendingCount} pointage{pendingCount > 1 ? 's' : ''} saisi{pendingCount > 1 ? 's' : ''} par l'employé en attente de validation.
        </p>
      )}

      {/* Résumé du mois */}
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
          <div className="summary-value">
            {daysWorked > 0 ? frDecimal(totalHours / daysWorked) : '—'} h
          </div>
          <div className="summary-label">Moyenne / jour</div>
        </div>
      </div>

      {/* Tableau de pointage */}
      {loading ? (
        <p className="tab-loading">Chargement…</p>
      ) : rows.length === 0 ? (
        <p className="empty-state">Aucun pointage pour cette période.</p>
      ) : (
        <table className="rh-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Entrée</th>
              <th>Sortie</th>
              <th>Pause</th>
              <th>Total</th>
              <th>Note</th>
              {showSource && <th>Pointé</th>}
              <th>Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const badge = STATUS_BADGE[r.status] ?? STATUS_BADGE['validé'];
              return (
                <tr key={r.id}>
                  <td>{new Date(r.date).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</td>
                  <td>{formatTime(r.clock_in)}</td>
                  <td>{formatTime(r.clock_out)}</td>
                  <td>{r.break_minutes ? `${r.break_minutes} min` : '—'}</td>
                  <td><strong>{r.total_hours ? `${r.total_hours} h` : '—'}</strong></td>
                  <td className="text-muted">{r.note || ''}</td>
                  {showSource && (
                    <td className="ts-source">
                      {SOURCE_LABELS[r.source] ?? ''}
                      {r.site_name && r.source !== 'saisie' && (
                        <span className="ts-source-site"><span className="site-dot" style={{ background: r.site_color }} aria-hidden="true" />{r.site_name}</span>
                      )}
                    </td>
                  )}
                  <td><span className={`badge ${badge.className}`}>{badge.label}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {r.status === 'en_attente' && (
                        <>
                          <button className="btn-ghost" style={{ padding: '3px 8px', color: 'var(--success)' }} onClick={() => handleReview(r.id, 'validé')} disabled={saving}>Valider</button>
                          <button className="btn-ghost" style={{ padding: '3px 8px', color: 'var(--danger)' }} onClick={() => handleReview(r.id, 'refusé')} disabled={saving}>Refuser</button>
                        </>
                      )}
                      <button className="btn-ghost" style={{ padding: '3px 8px' }} onClick={() => openEdit(r)}>Modifier</button>
                      <button className="btn-ghost" style={{ padding: '3px 8px', color: 'var(--danger)' }} onClick={() => handleDelete(r.id)} disabled={saving}>×</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {editingId && (
        <div className="modal-overlay">
          <div className="modal modal-b" style={{ maxWidth: 520 }}>
            <h3>{editingId === 'new' ? 'Ajouter un pointage' : 'Modifier le pointage'}</h3>
            <form onSubmit={handleSave}>
              {/* Refonte (lot 3) : date, entrée et sortie sur une ligne ; pause et note dessous */}
              <div className="ts-grid">
                <div className="field ts-date">
                  <label htmlFor="ts-date">Date</label>
                  <input
                    id="ts-date"
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm(f => ({ ...f, date: e.target.value }))}
                    disabled={editingId !== 'new'}
                    required
                  />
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
                  <input
                    id="ts-break"
                    type="number"
                    min="0"
                    value={form.breakMinutes}
                    onChange={(e) => setForm(f => ({ ...f, breakMinutes: e.target.value }))}
                  />
                </div>
                <div className="field ts-note">
                  <label htmlFor="ts-note">Note <span className="field-opt">(optionnel)</span></label>
                  <input
                    id="ts-note"
                    type="text"
                    value={form.note}
                    onChange={(e) => setForm(f => ({ ...f, note: e.target.value }))}
                    placeholder="Ex : rattrapage, oubli de badge…"
                  />
                </div>
              </div>

              {error && <p className="error-msg">{error}</p>}

              <div className="form-actions">
                <button type="button" className="btn-ghost" onClick={() => setEditingId(null)} disabled={saving}>
                  Annuler
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
