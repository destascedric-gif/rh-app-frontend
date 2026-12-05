import Select from './Select';

// Multi-magasins (5 déc. 2026) : magasin principal du salarié et magasins où
// il peut venir en renfort. Affiché seulement quand l'entreprise a au moins
// deux magasins (voir hooks/useCompanySites) : sinon la fiche ne change pas.

// siteId vide = magasin principal de l'entreprise
export default function EmployeeSiteFields({ sites, siteId, backupSiteIds, firstName, onChange }) {
  const main = sites.find((s) => s.is_main);
  const home = siteId || main?.id;
  const others = sites.filter((s) => s.id !== home);
  const who = firstName?.trim() || 'Ce salarié';

  const toggle = (id) => {
    const next = backupSiteIds.includes(id) ? backupSiteIds.filter((x) => x !== id) : [...backupSiteIds, id];
    onChange({ siteId: home, backupSiteIds: next });
  };

  return (
    <div className="field-row employee-sites">
      <div className="field">
        <label htmlFor="employee-site">Magasin principal</label>
        <Select
          id="employee-site"
          value={home}
          onChange={(e) => onChange({
            siteId: e.target.value,
            backupSiteIds: backupSiteIds.filter((x) => x !== e.target.value),
          })}
        >
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <span className="hint">
          Là où {who === 'Ce salarié' ? 'ce salarié' : who} travaille d'habitude. En changer déplace aussi
          ses créneaux à venir de l'ancien magasin.
        </span>
      </div>
      <fieldset className="field">
        <legend>Peut aussi travailler à</legend>
        <div className="site-chips">
          {others.map((s) => {
            const on = backupSiteIds.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                className={`site-chip${on ? ' on' : ''}`}
                aria-pressed={on}
                onClick={() => toggle(s.id)}
              >
                <span className="site-dot" style={{ background: s.color }} aria-hidden="true" />
                {s.name}
                {on && <span aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>
        <span className="hint">
          Ces magasins pourront l'ajouter en renfort sur leur planning.
        </span>
      </fieldset>
    </div>
  );
}
