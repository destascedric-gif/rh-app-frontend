import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllRequests, getNotifications, markAllRead } from '../api/leaves';
import { getPendingTimesheets } from '../api/employees';
import { getClockAlerts } from '../api/clock';
import { getMeetingNotifications, markMeetingNotificationsRead } from '../api/meetings';

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

// Événement émis par notifyRequestsChanged() (utils/notifications.js)
const NOTIFICATIONS_CHANGED = 'orgaly:notifications-changed';

// Petite icône devant chaque ligne de la cloche (refonte, lot 3)
const svg = (children) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const BELL_ICONS = {
  leave: svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  ts: svg(<><circle cx="12" cy="12" r="9" /><path d="m9 12 2 2 4-4" /></>),
  gap: svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  meeting: svg(<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 .5 3 2 3 5" /></>),
};

// Cloche de la barre du haut, reliée aux vraies données :
// - gérant : demandes de congé et pointages en attente de décision, écarts
//   entre le pointage par QR code et le planning ;
// - employé : réponses à ses demandes de congé et réunions (invitation,
//   modification, annulation), les plus récentes d'abord.
// Rechargée à chaque changement de page, pour refléter les actions faites.
export default function NotificationBell() {
  const { token, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const wrapRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);   // { key, label, to }
  const [count, setCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  // Une page qui traite une demande (ex. le tableau de bord) le signale
  // pour que le compteur se mette à jour sans changer de page.
  useEffect(() => {
    const onRefresh = () => setRefreshKey((k) => k + 1);
    window.addEventListener(NOTIFICATIONS_CHANGED, onRefresh);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, onRefresh);
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const load = isAdmin
      ? Promise.all([
        getAllRequests('en_attente', token),
        getPendingTimesheets(token),
        // Écarts du pointage par QR code (6 déc. 2026) ; liste vide si la fonction est coupée
        getClockAlerts(token).catch(() => []),
      ])
        .then(([leaves, timesheets, alerts]) => {
          const list = [];
          if (leaves.length) list.push({ key: 'leaves', label: `${plural(leaves.length, 'demande de congé', 'demandes de congé')} à traiter`, to: '/admin/leaves', icon: 'leave' });
          if (timesheets.length) list.push({ key: 'ts', label: `${plural(timesheets.length, 'pointage', 'pointages')} à valider`, to: '/pointages', icon: 'ts' });
          if (alerts.length) list.push({ key: 'clk', label: `${plural(alerts.length, 'écart', 'écarts')} entre pointage et planning`, to: '/pointages', icon: 'gap' });
          return { list, total: leaves.length + timesheets.length + alerts.length };
        })
      : Promise.all([
        getNotifications(token),
        // Une erreur sur les réunions ne doit pas vider la cloche
        getMeetingNotifications(token).catch(() => []),
      ]).then(([leaveNotifs, meetingNotifs]) => {
        const notifs = [
          ...leaveNotifs.map((n) => ({ ...n, to: '/mes-conges', icon: 'leave' })),
          ...meetingNotifs.map((n) => ({ ...n, to: '/mon-planning', icon: 'meeting' })),
        ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        return {
          list: notifs.slice(0, 6).map((n) => ({ key: n.id, label: n.message, to: n.to, icon: n.icon, unread: !n.is_read })),
          total: notifs.filter((n) => !n.is_read).length,
        };
      });

    load
      .then(({ list, total }) => { if (!cancelled) { setItems(list); setCount(total); } })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, isAdmin, location.pathname, refreshKey]);

  // Fermeture au clic à l'extérieur ou avec Échap
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    // Employé : ouvrir la liste vaut lecture des notifications
    if (next && !isAdmin && count > 0) {
      Promise.all([markAllRead(token), markMeetingNotificationsRead(token)])
        .then(() => setCount(0)).catch(() => {});
    }
  };

  const goTo = (to) => { setOpen(false); navigate(to); };

  return (
    <div className="bell" ref={wrapRef}>
      <button
        type="button"
        className="bell-btn"
        onClick={toggle}
        aria-expanded={open}
        aria-label={count ? `Notifications : ${count} en attente` : 'Notifications'}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" />
          <path d="M10 21a2 2 0 0 0 4 0" />
        </svg>
        {count > 0 && <span className="bell-count">{count > 9 ? '9+' : count}</span>}
      </button>

      {open && (
        <div className="bell-panel" role="menu">
          <p className="bell-title">{isAdmin ? 'À traiter' : 'Notifications'}</p>
          {items.length === 0 ? (
            <p className="bell-empty">Rien en attente pour le moment.</p>
          ) : items.map((item) => (
            <button key={item.key} type="button" role="menuitem" className={`bell-item${item.unread ? ' bell-item--unread' : ''}`} onClick={() => goTo(item.to)}>
              <span className="bell-ico" aria-hidden="true">{BELL_ICONS[item.icon] || BELL_ICONS.leave}</span>
              <span className="bell-label">{item.label}</span>
              <span className="bell-arrow" aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
