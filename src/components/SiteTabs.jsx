// Onglets des magasins (entreprise à plusieurs magasins), en haut d'une page :
// un onglet par magasin, avec sa pastille de couleur, puis « Tous ».
// active : id du magasin affiché, ou 'all'.
export default function SiteTabs({ sites, active, onChange }) {
  return (
    <div className="site-tabs role-toggle" role="tablist" aria-label="Magasins">
      {sites.map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={active === s.id}
          className={`role-btn${active === s.id ? ' active' : ''}`}
          onClick={() => onChange(s.id)}
        >
          <span className="site-dot" style={{ background: s.color }} aria-hidden="true" />
          {s.name}
        </button>
      ))}
      <button
        type="button"
        role="tab"
        aria-selected={active === 'all'}
        className={`role-btn${active === 'all' ? ' active' : ''}`}
        onClick={() => onChange('all')}
      >
        Tous
      </button>
    </div>
  );
}

// Petite étiquette « ● Lieusaint » (onglet Tous : de quel magasin vient une ligne)
export function SiteBadge({ site }) {
  if (!site) return null;
  return (
    <span className="site-badge">
      <span className="site-dot" style={{ background: site.color }} aria-hidden="true" />
      {site.name}
    </span>
  );
}
