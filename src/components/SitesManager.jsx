import { useState } from 'react';
import { createSite, updateSite, deleteSite } from '../api/sites';
import { OPEN_DAY_LABELS } from '../utils/openDays';
import Select from './Select';
import { PRICING } from '../legal/legalInfo';

// Paramètres → Magasins (multi-magasins, 5 déc. 2026). À gauche la liste des
// magasins, à droite la fiche du magasin choisi. Le magasin principal ne se
// supprime pas ; ses jours d'ouverture sont ceux de l'entreprise.
// data = { enabled, colors, sites } (GET /api/sites) ; employees = salariés
// actifs avec site_id et backup_site_ids (GET /api/employees).

const fullName = (e) => `${e.first_name ?? ''} ${e.last_name ?? ''}`.trim();

const toForm = (site) => ({
  name:      site?.name ?? '',
  address:   site?.address ?? '',
  // SIRET affiché par groupes : 812 345 678 00023
  siret:     (site?.siret ?? '').replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, '$1 $2 $3 $4'),
  color:     site?.color ?? '',
  openDays:  site?.open_days ?? '',
  managerId: site?.manager_id ?? '',
});

// Sous-titre d'un magasin dans la liste de gauche
const siteSubtitle = (s) => {
  const people = `${s.employee_count} salarié${s.employee_count > 1 ? 's' : ''}`;
  if (s.manager_name) return `${people} · resp. ${s.manager_name}`;
  return s.is_main ? `${people} · principal` : people;
};

export default function SitesManager({ token, data, employees, onChange, onClose }) {
  const { enabled, colors, sites } = data;
  const main = sites.find((s) => s.is_main);

  const [selectedId, setSelectedId] = useState(main?.id ?? null); // 'new' = magasin à ajouter
  const [form, setForm] = useState(() => toForm(main));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selected = sites.find((s) => s.id === selectedId) ?? null;
  const isNew = selectedId === 'new';

  const select = (site) => {
    setSelectedId(site.id);
    setForm(toForm(site));
    setError('');
    setNotice('');
  };

  const startNew = () => {
    const used = new Set(sites.map((s) => s.color));
    setSelectedId('new');
    setForm({
      ...toForm(null),
      color: colors.find((c) => !used.has(c)) ?? colors[0],
      openDays: main?.open_days ?? '1111100',
    });
    setError('');
    setNotice('');
  };

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const toggleDay = (i) => {
    const isOpen = form.openDays[i] === '1';
    const next = form.openDays.slice(0, i) + (isOpen ? '0' : '1') + form.openDays.slice(i + 1);
    if (next.includes('1')) set('openDays', next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    // Champ vidé : envoyé vide, effacé côté serveur
    const payload = {
      name: form.name.trim(),
      address: form.address,
      siret: form.siret,
      color: form.color,
      openDays: form.openDays,
      managerId: form.managerId,
    };
    try {
      const next = isNew
        ? await createSite(payload, token)
        : await updateSite(selectedId, payload, token);
      onChange(next);
      const saved = isNew
        ? next.sites.find((s) => s.name.toLowerCase() === payload.name.toLowerCase())
        : next.sites.find((s) => s.id === selectedId);
      if (saved) { setSelectedId(saved.id); setForm(toForm(saved)); }
      setNotice(isNew ? 'Magasin ajouté.' : 'Magasin enregistré.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || selected.is_main) return;
    if (!confirm(`Fermer le magasin « ${selected.name} » ? Il disparaîtra d'Orgaly.`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const next = await deleteSite(selected.id, token);
      onChange(next);
      const first = next.sites.find((s) => s.is_main);
      setSelectedId(first?.id ?? null);
      setForm(toForm(first));
      setNotice('Magasin fermé.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Salariés rattachés au magasin (magasin principal du salarié) et renforts
  const homeOf = (e) => e.site_id ?? main?.id;
  const attached = selected ? employees.filter((e) => homeOf(e) === selected.id) : [];
  const backups = selected ? employees.filter((e) => (e.backup_site_ids ?? []).includes(selected.id)) : [];
  const siteName = (id) => sites.find((s) => s.id === id)?.name ?? '';

  // Responsable : salariés actifs, ceux du magasin d'abord
  const managerChoices = [...employees].sort((a, b) => {
    const ah = selected && homeOf(a) === selected.id ? 0 : 1;
    const bh = selected && homeOf(b) === selected.id ? 0 : 1;
    return ah - bh || fullName(a).localeCompare(fullName(b), 'fr');
  });

  return (
    <div className="settings-tabs-layout sites-layout">
      <div className="settings-tabs sites-list" role="tablist" aria-label="Magasins">
        {sites.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={selectedId === s.id}
            className={`settings-tab site-tab${selectedId === s.id ? ' active' : ''}`}
            onClick={() => select(s)}
          >
            <span className="site-tab-name">
              <span className="site-dot" style={{ background: s.color || colors[0] }} aria-hidden="true" />
              {s.name}
            </span>
            <small>{siteSubtitle(s)}</small>
          </button>
        ))}
        {isNew && (
          <button type="button" role="tab" aria-selected className="settings-tab site-tab active">
            <span className="site-tab-name">
              <span className="site-dot" style={{ background: form.color }} aria-hidden="true" />
              {form.name.trim() || 'Nouveau magasin'}
            </span>
          </button>
        )}
        {enabled && !isNew && (
          <>
            <span className="settings-tabs-sep" aria-hidden="true" />
            <button type="button" className="settings-tab site-add" onClick={startNew}>
              + Ajouter un magasin
            </button>
          </>
        )}
      </div>

      <form className="settings-tab-panel sites-panel" onSubmit={handleSubmit}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="site-name">Nom du magasin</label>
            <input
              id="site-name" required maxLength={60}
              placeholder="ex. Lieusaint"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </div>
          <fieldset className="field color-field">
            <legend>Couleur</legend>
            <div className="color-swatches">
              {colors.map((c) => (
                <label key={c} className="color-swatch site-swatch">
                  <input
                    type="radio" name="site-color" value={c}
                    checked={form.color === c}
                    onChange={() => set('color', c)}
                  />
                  <span style={{ background: c }} />
                  <span className="sr-only">Couleur {c}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="site-address">Adresse</label>
            <input
              id="site-address" maxLength={255}
              placeholder="ex. 4 rue de la Gare, 77127 Lieusaint"
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="site-siret">SIRET du magasin <span className="hint">(facultatif)</span></label>
            <input
              id="site-siret" inputMode="numeric" maxLength={17}
              placeholder="14 chiffres"
              value={form.siret}
              onChange={(e) => set('siret', e.target.value.replace(/[^\d ]/g, ''))}
            />
            <span className="hint">Indiqué sur le récap de paie, si ce magasin a son propre SIRET.</span>
          </div>
        </div>

        <div className="settings-open-days">
          <strong>Jours d'ouverture</strong>
          <div className="open-days-row" role="group" aria-label="Jours d'ouverture du magasin">
            {OPEN_DAY_LABELS.map((label, i) => {
              const isOpen = form.openDays[i] === '1';
              return (
                <button
                  key={label}
                  type="button"
                  className={`open-day-chip${isOpen ? ' on' : ''}`}
                  aria-pressed={isOpen}
                  onClick={() => toggleDay(i)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {selected?.is_main && (
            <span className="hint">
              Ce sont aussi les jours d'ouverture réglés dans Planning → Jours d'ouverture.
            </span>
          )}
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="site-manager">Responsable du magasin <span className="hint">(facultatif)</span></label>
            <Select id="site-manager" value={form.managerId} onChange={(e) => set('managerId', e.target.value)}>
              <option value="">Aucun : le gérant s'en occupe</option>
              {managerChoices.map((e) => (
                <option key={e.id} value={e.id}>
                  {`${fullName(e)}${e.job_title ? ` · ${e.job_title}` : ''}`}
                </option>
              ))}
            </Select>
            <span className="hint">
              Gère le planning, les congés et les pointages de ce magasin, sans voir les salaires,
              la paie ni l'abonnement.
            </span>
          </div>
          <div className="field sites-people">
            <span className="sites-people-title">Salariés</span>
            {isNew ? (
              <span className="hint">
                Une fois le magasin ajouté, choisissez-le dans la fiche de chaque salarié concerné.
                {' '}Abonnement : chaque salarié compte une fois, et le plafond de {PRICING.monthlyCap} HT
                par mois s'applique à chaque magasin.
              </span>
            ) : (
              <>
                <p>
                  <b>{attached.length} rattaché{attached.length > 1 ? 's' : ''}{attached.length ? ' :' : ''}</b>{' '}
                  {attached.map(fullName).join(', ')}
                </p>
                {backups.length > 0 && (
                  <p>
                    <b>Renfort possible :</b>{' '}
                    {backups.map((e) => `${fullName(e)} (${siteName(homeOf(e))})`).join(', ')}
                  </p>
                )}
                <span className="hint">Se règle dans la fiche de chaque salarié.</span>
              </>
            )}
          </div>
        </div>

        {error && <p className="error-msg">{error}</p>}

        <div className="form-actions sites-actions">
          {selected && !selected.is_main && (
            <button type="button" className="btn-ghost sites-close-btn" onClick={handleDelete} disabled={saving}>
              Fermer ce magasin
            </button>
          )}
          <span className="sites-status" role="status">{notice}</span>
          <button
            type="button" className="btn-ghost" disabled={saving}
            onClick={() => (isNew ? select(main) : onClose())}
          >
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Enregistrement…' : isNew ? 'Ajouter le magasin' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </div>
  );
}
