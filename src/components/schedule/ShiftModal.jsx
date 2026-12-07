import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { createShift, updateShift } from '../../api/schedule';
import EmployeeMultiSelect from '../EmployeeMultiSelect';
import Segmented from '../Segmented';
import { TrashIcon } from '../NavIcons';
import KindToggle from './KindToggle';
import SiteChoiceField from './SiteChoiceField';

const DEFAULT_BREAK = { start_time: '12:00', end_time: '13:00', label: 'Pause déjeuner' };

const SHIFT_TYPES = [
  { value: 'travail', label: 'Travail' },
  { value: 'conge',   label: 'Congé' },
  { value: 'repos',   label: 'Repos' },
  { value: 'absence', label: 'Absence' },
];

// Fenêtre « Nouveau créneau / Modifier le créneau » (style B, lot 2 de la
// refonte, 7 déc. 2026) : type en 4 boutons, date / début / fin sur une
// ligne, sans astérisques, nom du salarié sous le titre en modification.
// siteId : magasin de l'onglet du planning (multi-magasins), donné aux créneaux créés.
// sites : magasins de l'entreprise (gérant, 2 magasins ou plus) → champ « Magasin ».
// initialUserIds : salariés déjà choisis (retour depuis l'onglet « Réunion »).
// onSwitchToMeeting : affiche l'onglet « Réunion » (création, gérant seulement).
export default function ShiftModal({
  shift, date, userId, initialUserIds, employees, siteId = null, sites = null, mainSiteId = null,
  onSwitchToMeeting, onClose, onSaved,
}) {
  const { token } = useAuth();
  const isEdit    = !!shift;

  const [form, setForm] = useState({
    // Création : un ou plusieurs employés d'un coup ; modification : celui du créneau
    userIds:   userId ? [userId] : shift?.user_id ? [shift.user_id] : initialUserIds ?? [],
    date:      date   ?? shift?.date?.slice(0, 10) ?? '',
    type:      shift?.type ?? 'travail',
    startTime: shift?.start_time?.slice(0,5) ?? '09:00',
    endTime:   shift?.end_time?.slice(0,5)   ?? '17:00',
    note:      shift?.note ?? '',
    breaks:    shift?.breaks?.map(b => ({
      start_time: b.start_time.slice(0,5),
      end_time:   b.end_time.slice(0,5),
      label:      b.label,
    })) ?? [{ ...DEFAULT_BREAK }],
  });

  const isWorkShift = form.type === 'travail';

  // ── Magasin (7 déc. 2026) ──
  // Choisi à la main, ou donné par l'onglet du magasin / le créneau modifié.
  // Sinon (vue « Tous ») : le magasin habituel des salariés choisis.
  const showSites = Boolean(sites && sites.length >= 2);
  const effective = (id) => id ?? mainSiteId;
  const shiftSite = isEdit ? effective(shift.site_id ?? null) : null;
  const [siteChoice, setSiteChoice] = useState(isEdit ? shiftSite : siteId);
  const homeOf = (id) => effective(employees?.find((e) => e.id === id)?.site_id ?? null);
  const autoSite = (() => {
    if (form.userIds.length === 0) return mainSiteId;
    const homes = new Set(form.userIds.map(homeOf));
    return homes.size === 1 ? [...homes][0] : null;
  })();
  const shownSite = siteChoice ?? autoSite;

  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  // Calcul aperçu durée nette (défensif)
  const toMin = (t) => {
    if (!t) return 0;
    const clean = t.slice(0, 5);
    const [h, m] = clean.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return 0;
    return h * 60 + m;
  };

  const netMinutes = (() => {
    const total = toMin(form.endTime) - toMin(form.startTime);
    const pauseTotal = form.breaks.reduce((s, b) => {
      const dur = toMin(b.end_time) - toMin(b.start_time);
      return s + (dur > 0 ? dur : 0);
    }, 0);
    return Math.max(0, total - pauseTotal);
  })();

  const h = Math.floor(netMinutes / 60);
  const m = netMinutes % 60;
  const durationLabel = `${h} h${m > 0 ? ` ${m} min` : ''}`;

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const addBreak = () =>
    setForm(f => ({ ...f, breaks: [...f.breaks, { start_time: '', end_time: '', label: 'Pause' }] }));

  const removeBreak = (i) =>
    setForm(f => ({ ...f, breaks: f.breaks.filter((_, idx) => idx !== i) }));

  const updateBreak = (i, field, value) =>
    setForm(f => ({
      ...f,
      breaks: f.breaks.map((b, idx) => idx === i ? { ...b, [field]: value } : b),
    }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (form.userIds.length === 0) {
      setError('Choisissez au moins un employé.');
      setLoading(false);
      return;
    }

    const payload = {
      date:      form.date,
      type:      form.type,
      startTime: form.startTime,
      endTime:   form.endTime,
      note:      form.note,
      breaks:    isWorkShift ? form.breaks.map(b => ({
        start_time: b.start_time,
        end_time:   b.end_time,
        label:      b.label || 'Pause',
      })) : [],
    };

    if (isEdit) {
      // Magasin changé à la main : le créneau y est déplacé
      const move = showSites && isWorkShift && siteChoice && siteChoice !== shiftSite;
      try {
        onSaved?.(await updateShift(shift.id, { ...payload, ...(move ? { siteId: siteChoice } : {}) }, token));
        onClose();
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    // Un créneau par employé choisi ; ceux qui ont échoué restent
    // sélectionnés avec le message d'erreur, les autres sont enregistrés.
    const chosenSite = siteChoice ?? siteId;
    const failed = [];
    for (const id of form.userIds) {
      try {
        onSaved?.(await createShift({ ...payload, userId: id, ...(chosenSite ? { siteId: chosenSite } : {}) }, token));
      } catch (err) {
        failed.push({ id, message: err.message });
      }
    }
    setLoading(false);
    if (failed.length === 0) {
      onClose();
      return;
    }
    const nameOf = (id) => {
      const emp = employees?.find((e) => e.id === id);
      return emp ? `${emp.first_name} ${emp.last_name}` : 'un employé';
    };
    setForm((f) => ({ ...f, userIds: failed.map((x) => x.id) }));
    setError(failed.map((x) => `${nameOf(x.id)} : ${x.message}`).join(' '));
  };

  return (
    <div className="modal-overlay">
      <div className="modal modal-b" style={{ maxWidth: 480 }}>
        <h3>{isEdit ? 'Modifier le créneau' : 'Nouveau créneau'}</h3>
        {/* Modification : le salarié en sous-titre (une ligne au lieu d'un champ) */}
        {isEdit && <p className="modal-sub">{shift.first_name} {shift.last_name}</p>}

        {onSwitchToMeeting && (
          <KindToggle value="shift" onChange={() => onSwitchToMeeting({ date: form.date, userIds: form.userIds })} />
        )}

        <form onSubmit={handleSubmit}>
          {!isEdit && !userId && employees && (
            <div className="field">
              <label>Employés</label>
              <EmployeeMultiSelect
                employees={employees}
                value={form.userIds}
                onChange={(ids) => setForm(f => ({ ...f, userIds: ids }))}
                placeholder="Choisir un ou plusieurs employés…"
              />
              {form.userIds.length > 1 && (
                <span className="hint">Le même créneau sera créé pour les {form.userIds.length} employés.</span>
              )}
            </div>
          )}

          {showSites && isWorkShift && (
            <SiteChoiceField sites={sites} value={shownSite} onChange={setSiteChoice} />
          )}

          <div className="field">
            <label>Type</label>
            <Segmented
              options={SHIFT_TYPES}
              value={form.type}
              onChange={(type) => setForm((f) => ({ ...f, type }))}
              label="Type de créneau"
            />
          </div>

          <div className="when-row">
            <div className="field">
              <label>Date</label>
              <input type="date" value={form.date} onChange={set('date')} required />
            </div>
            <div className="field">
              <label>Début</label>
              <input type="time" value={form.startTime} onChange={set('startTime')} required />
            </div>
            <div className="field">
              <label>Fin</label>
              <input type="time" value={form.endTime} onChange={set('endTime')} required />
            </div>
          </div>

          {/* Durée nette et pauses : uniquement pour un créneau de travail */}
          {isWorkShift && (
            <p className="shift-net">
              Durée nette : <strong>{durationLabel}</strong> (pauses déduites)
            </p>
          )}

          {isWorkShift && (
            <div className="shift-pauses">
              <div className="pauses-head">
                <label>Pauses</label>
                <button type="button" className="link-btn" onClick={addBreak}>+ Ajouter une pause</button>
              </div>

              {form.breaks.map((b, i) => (
                <div key={i} className="break-row">
                  <input
                    type="text"
                    value={b.label}
                    onChange={e => updateBreak(i, 'label', e.target.value)}
                    placeholder="Nom de la pause"
                    aria-label="Nom de la pause"
                  />
                  <input
                    type="time"
                    value={b.start_time}
                    onChange={e => updateBreak(i, 'start_time', e.target.value)}
                    aria-label="Début de la pause"
                  />
                  <span className="break-arrow" aria-hidden="true">→</span>
                  <input
                    type="time"
                    value={b.end_time}
                    onChange={e => updateBreak(i, 'end_time', e.target.value)}
                    aria-label="Fin de la pause"
                  />
                  <button
                    type="button"
                    className="break-del"
                    onClick={() => removeBreak(i)}
                    title="Supprimer la pause"
                    aria-label="Supprimer la pause"
                  >
                    <TrashIcon />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="field">
            <label>Note <span className="hint">(optionnel)</span></label>
            <input
              type="text"
              value={form.note}
              onChange={set('note')}
              placeholder="Ex : réunion d'équipe le matin"
            />
          </div>

          {error && <p className="error-msg">{error}</p>}

          <div className="form-actions">
            <button type="button" className="btn-ghost" onClick={onClose} disabled={loading}>
              Annuler
            </button>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Enregistrement…' : isEdit ? 'Mettre à jour' : 'Créer le créneau'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
