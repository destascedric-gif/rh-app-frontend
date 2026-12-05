import { useEffect, useState } from 'react';
import { getSettings } from '../api/settings';
import { getSites } from '../api/sites';

// Multi-magasins (5 déc. 2026) : magasins de l'entreprise, ou null si Orgaly
// n'a pas activé la fonction pour elle ou s'il n'y a qu'un magasin (dans ce
// cas les écrans ne changent pas).
export function useCompanySites(token) {
  const [sites, setSites] = useState(null);
  useEffect(() => {
    let alive = true;
    getSettings(token)
      .then((s) => (s.multi_site_enabled ? getSites(token) : null))
      .then((data) => { if (alive) setSites(data && data.sites.length > 1 ? data.sites : null); })
      .catch(console.error);
    return () => { alive = false; };
  }, [token]);
  return sites;
}
