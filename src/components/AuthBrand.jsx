import { Link } from 'react-router-dom';

// Haut des pages de connexion et de création de compte (refonte, lot 6,
// 7 déc. 2026) : le logo d'Orgaly au-dessus de la carte. Avec backToSite
// (connexion, mot de passe, inscription étape 1), le logo mène au site et un
// bouton « Retour au site » est posé en haut à gauche.
export default function AuthBrand({ backToSite = false }) {
  const logo = (
    <>
      <img src="/favicon.svg" alt="" width="36" height="36" />
      Orgaly
    </>
  );
  if (!backToSite) return <div className="auth-brand">{logo}</div>;
  return (
    <>
      <Link to="/" className="auth-back">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        Retour au site
      </Link>
      <Link to="/" className="auth-brand" aria-label="Orgaly, retour au site">{logo}</Link>
    </>
  );
}
