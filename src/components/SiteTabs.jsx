import { useEffect, useRef, useState } from 'react';
import useMediaQuery from '../utils/useMediaQuery';

// Choix du magasin (entreprise à plusieurs magasins), en haut d'une page.
// active : id du magasin affiché, ou 'all'.
// Refonte du 7 déc. 2026 (choix de Cédric) : le nom seul, sans pastille de
// couleur. 2 ou 3 magasins aux noms courts : des onglets, puis « Tous ».
// À partir de 4 magasins (3 sur téléphone), ou avec un nom long : une liste
// déroulante « Magasin », « Tous les magasins » en premier (les onglets
// débordaient : « Tous » disparaissait).
const LONG_NAME = 18;

const ShopIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 9l1.5-5h15L21 9M3 9h18M4 9v11h16V9M9.5 20v-5.5h5V20" />
  </svg>
);
const Chevron = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const Check = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

function SitePicker({ sites, active, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const current = sites.find((s) => s.id === active);
  const pick = (id) => { setOpen(false); onChange(id); };
  return (
    <div className="site-pick" ref={ref}>
      <button type="button" className="site-pick-btn" aria-haspopup="listbox" aria-expanded={open} aria-label="Magasin" onClick={() => setOpen(!open)}>
        <ShopIcon />
        <span className="site-pick-label">{current ? current.name : 'Tous les magasins'}</span>
        <span className="site-pick-chev"><Chevron /></span>
      </button>
      {open && (
        <div className="site-pick-menu" role="listbox" aria-label="Magasin">
          <button type="button" role="option" aria-selected={active === 'all'} className={`site-pick-item${active === 'all' ? ' on' : ''}`} onClick={() => pick('all')}>
            <span>Tous les magasins</span>{active === 'all' && <Check />}
          </button>
          <div className="site-pick-sep" />
          {sites.map((s) => (
            <button key={s.id} type="button" role="option" aria-selected={active === s.id} className={`site-pick-item${active === s.id ? ' on' : ''}`} onClick={() => pick(s.id)}>
              <span>{s.name}</span>{active === s.id && <Check />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SiteTabs({ sites, active, onChange }) {
  const phone = useMediaQuery('(max-width: 700px)');
  const asList = sites.length >= (phone ? 3 : 4) || sites.some((s) => (s.name || '').length > LONG_NAME);
  if (asList) return <SitePicker sites={sites} active={active} onChange={onChange} />;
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

// Petite étiquette « Lieusaint » (onglet Tous : de quel magasin vient une ligne)
export function SiteBadge({ site }) {
  if (!site) return null;
  return <span className="site-badge">{site.name}</span>;
}
