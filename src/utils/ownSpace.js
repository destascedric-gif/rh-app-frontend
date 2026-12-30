// Page d'arrivée de chaque personne connectée (30 déc. 2026) : utilisée par la
// page de connexion, le bouton « Mon espace » du site et l'ouverture d'Orgaly
// depuis un raccourci.

// Gérant dont l'inscription s'est arrêtée avant l'étape « Mon entreprise ».
// (Seulement le gérant : le profil gardé après une invitation acceptée n'a pas
// toujours companyId.)
export const isSetupUnfinished = (user) => user?.role === 'admin' && !user.companyId;

export function homePathFor(user) {
  if (!user) return null;
  if (user.role === 'owner') return '/pilotage';
  if (isSetupUnfinished(user)) return '/setup/company';
  if (user.role === 'admin') return '/dashboard';
  return '/mon-espace';
}

// Orgaly ouvert à l'adresse du site (raccourci, favori, adresse tapée) sur un
// appareil où quelqu'un est connecté : on passe par /login, qui envoie aussitôt
// vers le tableau de bord, ou demande le mot de passe si la connexion a expiré.
// Appelé une seule fois, avant le premier affichage (main.jsx) : le logo et
// « Accueil » mènent toujours au site. Une adresse avec ?src=… (carte de
// visite, Instagram) ou #… reste sur le site.
// Même condition que le script de scripts/prerender.mjs, qui efface l'accueil
// pré-rendu pour qu'il ne clignote pas.
export function skipSiteWhenSignedIn() {
  const { pathname, search, hash } = window.location;
  if (pathname !== '/' || search || hash) return;
  try {
    const user = JSON.parse(localStorage.getItem('rh_user') || 'null');
    if (!localStorage.getItem('rh_token') || !user || isSetupUnfinished(user)) return;
  } catch { return; /* stockage indisponible ou illisible */ }
  window.history.replaceState(null, '', '/login');
}
