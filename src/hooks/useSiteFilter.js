import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCompanySites } from './useCompanySites';

const KEY = 'orgaly_magasin_filtre';

// Tableau de bord, Équipe, Congés (5 déc. 2026) : magasin choisi en haut de
// la page, le même d'une page à l'autre (« Tous » au départ). Sans magasins
// (fonction non activée ou un seul magasin) : sites = null, rien ne change.
// Responsable d'un magasin : toujours son magasin, sans onglets.
export function useSiteFilter(token) {
  const { managedSite } = useAuth();
  const sites = useCompanySites(token);
  const [tab, setTabState] = useState(() => {
    try { return localStorage.getItem(KEY) || 'all'; } catch { return 'all'; }
  });
  const setTab = (id) => {
    setTabState(id);
    try { localStorage.setItem(KEY, id); } catch { /* stockage indisponible */ }
  };
  const locked = Boolean(managedSite);
  const site = locked
    ? sites?.find((s) => s.id === managedSite.id) ?? managedSite
    : sites?.find((s) => s.id === tab) ?? null;
  const active = !sites ? null : site ? site.id : 'all';
  const siteById = new Map((sites ?? []).map((s) => [s.id, s]));
  // Garde une ligne si elle est du magasin affiché (toutes dans « Tous »)
  const keep = (siteId) => !site || siteId === site.id;
  // Onglets et étiquettes « ● Magasin » : gérant d'une entreprise à plusieurs magasins
  const showTabs = Boolean(sites) && !locked;
  return { sites, active, site, setTab, siteById, keep, showTabs, locked };
}
