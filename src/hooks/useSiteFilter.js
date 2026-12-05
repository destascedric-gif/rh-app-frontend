import { useState } from 'react';
import { useCompanySites } from './useCompanySites';

const KEY = 'orgaly_magasin_filtre';

// Tableau de bord, Équipe, Congés (5 déc. 2026) : magasin choisi en haut de
// la page, le même d'une page à l'autre (« Tous » au départ). Sans magasins
// (fonction non activée ou un seul magasin) : sites = null, rien ne change.
export function useSiteFilter(token) {
  const sites = useCompanySites(token);
  const [tab, setTabState] = useState(() => {
    try { return localStorage.getItem(KEY) || 'all'; } catch { return 'all'; }
  });
  const setTab = (id) => {
    setTabState(id);
    try { localStorage.setItem(KEY, id); } catch { /* stockage indisponible */ }
  };
  const site = sites?.find((s) => s.id === tab) ?? null;
  const active = !sites ? null : site ? site.id : 'all';
  const siteById = new Map((sites ?? []).map((s) => [s.id, s]));
  // Garde une ligne si elle est du magasin affiché (toutes dans « Tous »)
  const keep = (siteId) => !site || siteId === site.id;
  return { sites, active, site, setTab, siteById, keep };
}
