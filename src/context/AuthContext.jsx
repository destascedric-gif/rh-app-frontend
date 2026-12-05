import { createContext, useContext, useState, useEffect } from 'react';
import { getSettings } from '../api/settings';

const AuthContext = createContext(null);

// Date de fin de validité du jeton de connexion (ms), lue dans le jeton
// lui-même ; null si illisible.
const tokenExpiry = (jwtToken) => {
  try {
    const part = jwtToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(part));
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
};

const isExpired = (jwtToken) => {
  const exp = tokenExpiry(jwtToken);
  return exp !== null && exp <= Date.now();
};

export const AuthProvider = ({ children }) => {
  const [user,  setUser]  = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Recharge l'état depuis le localStorage au démarrage. Un jeton expiré
  // (au bout de 7 jours) est oublié : la personne retrouve la page de
  // connexion au lieu de pages pleines d'erreurs « Token expiré » (audit du
  // 28 nov. 2026).
  useEffect(() => {
    const savedToken = localStorage.getItem('rh_token');
    const savedUser  = localStorage.getItem('rh_user');
    if (savedToken && savedUser) {
      try { localStorage.setItem('orgaly_no_track', '1'); } catch { /* stockage indisponible */ }
      if (isExpired(savedToken)) {
        localStorage.removeItem('rh_token');
        localStorage.removeItem('rh_user');
      } else {
        // Lu ici et pas dans useState : les pages publiques sont aussi rendues
        // à la construction du site (entry-server.jsx), sans localStorage ; le
        // premier affichage doit être le même que celui construit.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
      }
    }
    setLoading(false);
  }, []);

  const login = (userData, jwtToken) => {
    setUser(userData);
    setToken(jwtToken);
    localStorage.setItem('rh_token', jwtToken);
    localStorage.setItem('rh_user', JSON.stringify(userData));
    // Navigateur d'une personne qui a un compte (gérant, salarié,
    // propriétaire) : ses visites des pages publiques ne sont plus comptées
    try { localStorage.setItem('orgaly_no_track', '1'); } catch { /* stockage indisponible */ }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('rh_token');
    localStorage.removeItem('rh_user');
  };

  // Page restée ouverte jusqu'à la fin de validité du jeton : déconnexion à
  // ce moment-là (les pages protégées renvoient alors vers la connexion).
  useEffect(() => {
    if (!token) return undefined;
    const exp = tokenExpiry(token);
    if (exp === null) return undefined;
    const delay = exp - Date.now();
    if (delay > 2 ** 31 - 1) return undefined; // au-delà de ~24 jours : setTimeout ne sait pas faire
    const timer = setTimeout(logout, Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [token]);

  const isAdmin = user?.role === 'admin';

  // Responsable d'un magasin (multi-magasins, 5 déc. 2026) : salarié à qui
  // le gérant a confié le planning, les congés et les pointages d'un magasin.
  // undefined = pas encore su ; null = non. Relu à chaque connexion (le
  // gérant peut le nommer ou le retirer à tout moment).
  const [managed, setManaged] = useState({ token: null, site: null });
  const isEmployee = user?.role === 'employee';
  useEffect(() => {
    if (!token || !isEmployee) return undefined;
    let alive = true;
    getSettings(token)
      .then((s) => { if (alive) setManaged({ token, site: s.managed_site ?? null }); })
      .catch(() => { if (alive) setManaged({ token, site: null }); });
    return () => { alive = false; };
  }, [token, isEmployee]);
  const managedSite = !isEmployee ? null : managed.token === token ? managed.site : undefined;

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isAdmin, loading, managedSite }}>
      {children}
    </AuthContext.Provider>
  );
};

// Le crochet reste à côté de son contexte (importé par une cinquantaine de fichiers)
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
