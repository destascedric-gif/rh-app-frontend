import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import BrandMark from '../../components/BrandMark';
import { Icon } from './siteUtils';
import './site.css';

// Cadre commun du site vitrine (accueil, tarifs, contact) : en-tête,
// pied de page, titre de l'onglet. Maquette validée le 16 nov. 2026.

export const CONTACT_EMAIL = 'contact@myorgaly.fr';
export const INSTAGRAM_URL = 'https://www.instagram.com/myorgaly/';

export function Logo({ size = 34 }) {
  return (
    <span className="s-logo" style={{ width: size, height: size }}>
      <BrandMark size={Math.round(size * 0.62)} />
    </span>
  );
}

function homePathFor(user) {
  if (!user) return null;
  if (user.role === 'owner') return '/pilotage';
  if (user.role === 'admin') return '/dashboard';
  return '/mon-espace';
}

// Menu du téléphone (bouton à trois barres), demandé par Cédric le
// 1er déc. 2026 : les prospects ouvrent le site depuis la carte de visite.
const MOBILE_MENU = [
  { to: '/', label: 'Accueil', icon: 'home', isOn: (p) => p === '/' },
  { to: '/tarifs', label: 'Tarifs', icon: 'tag', isOn: (p, h) => p === '/tarifs' && h !== '#option-ia' },
  { to: '/tarifs#option-ia', label: 'Option IA', icon: 'sparkle', isOn: (p, h) => p === '/tarifs' && h === '#option-ia' },
  { to: '/contact', label: 'Contact', icon: 'mail', isOn: (p) => p === '/contact' },
];

export default function SiteLayout({ title, children }) {
  const { user } = useAuth();
  const { pathname, hash } = useLocation();
  const homePath = homePathFor(user);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => { if (title) document.title = title; }, [title]);

  // Menu ouvert : la page derrière ne défile plus, Échap le referme
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  // Un choix dans le menu le referme. Si c'est la page déjà affichée
  // (« Accueil » depuis le bas de l'accueil), on remonte quand même.
  const pick = (to) => () => {
    setMenuOpen(false);
    const [path, anchor] = to.split('#');
    if (path === pathname && (anchor ? `#${anchor}` : '') === hash) {
      const el = anchor && document.getElementById(anchor);
      if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
    }
  };

  // Lien vers une ancre (« /#fonctions ») depuis une autre page : on
  // descend jusqu'à elle une fois la page affichée ; sinon, haut de page.
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) { el.scrollIntoView(); return; }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <div className="s-site">
      <header className="s-header">
        <div className="s-wrap s-head">
          <Link className="s-brand" to="/"><Logo /> Orgaly</Link>
          <nav className="s-nav" aria-label="Navigation principale">
            <Link to="/#fonctions">Fonctionnalités</Link>
            <NavLink to="/tarifs" className={({ isActive }) => (isActive ? 'is-on' : '')}>Tarifs</NavLink>
            <Link to={pathname === '/tarifs' ? '/tarifs#questions' : '/#questions'}>Questions</Link>
            <NavLink to="/contact" className={({ isActive }) => (isActive ? 'is-on' : '')}>Contact</NavLink>
          </nav>
          <div className="s-head-r">
            {homePath
              ? <Link className="s-btn" to={homePath}>Mon espace</Link>
              : (
                <>
                  <Link className="s-login" to="/login">Se connecter</Link>
                  <Link className="s-btn" to="/setup/admin">Essayer gratuitement</Link>
                </>
              )}
            <button
              type="button"
              className={`s-burger${menuOpen ? ' is-open' : ''}`}
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={menuOpen}
              aria-controls="s-menu"
            >
              <span /><span /><span />
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <>
          <div className="s-menu-backdrop" onClick={() => setMenuOpen(false)} />
          <nav className="s-menu" id="s-menu" aria-label="Menu">
            {MOBILE_MENU.map(({ to, label, icon, isOn }) => {
              const I = Icon[icon];
              return (
                <Link key={to} to={to} onClick={pick(to)}
                  className={`s-menu-link${isOn(pathname, hash) ? ' is-on' : ''}`}
                  aria-current={isOn(pathname, hash) ? 'page' : undefined}>
                  <span className="s-menu-ico"><I size={20} /></span>{label}
                </Link>
              );
            })}
            <div className="s-menu-acts">
              {homePath
                ? <Link className="s-btn s-btn--full" to={homePath} onClick={pick(homePath)}>Mon espace</Link>
                : (
                  <>
                    <Link className="s-btn s-btn--full" to="/setup/admin" onClick={pick('/setup/admin')}>Essayer gratuitement</Link>
                    <Link className="s-btn-ghost" to="/login" onClick={pick('/login')}>Se connecter</Link>
                  </>
                )}
            </div>
          </nav>
        </>
      )}

      <main>{children}</main>

      <footer className="s-footer">
        <div className="s-wrap">
          <div className="s-foot">
            <div>
              <Link className="s-brand" to="/"><Logo /> Orgaly</Link>
              <p className="s-tagline">La gestion d'équipe simple, même sans service RH.</p>
            </div>
            <div>
              <h4>Produit</h4>
              <Link to="/#fonctions">Fonctionnalités</Link>
              <Link to="/tarifs">Tarifs</Link>
              <Link to="/#questions">Questions</Link>
              <Link to="/login">Se connecter</Link>
            </div>
            <div>
              <h4>Contact</h4>
              <Link to="/contact">Nous écrire</Link>
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
              <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram @myorgaly</a>
            </div>
            <div>
              <h4>Légal</h4>
              <Link to="/mentions-legales">Mentions légales</Link>
              <Link to="/cgu">CGU</Link>
              <Link to="/cgv">CGV</Link>
              <Link to="/confidentialite">Confidentialité</Link>
              <Link to="/dpa">Sous-traitance (DPA)</Link>
            </div>
          </div>
          <div className="s-copy">© {new Date().getFullYear()} Orgaly</div>
        </div>
      </footer>
    </div>
  );
}
