import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getMyBalance, getMyRequests, markAllRead, getNotifications } from '../api/leaves';
import LeaveBalanceCard  from '../components/leaves/LeaveBalanceCard';
import LeaveRequestForm  from '../components/leaves/LeaveRequestForm';
import LeaveStatusBadge  from '../components/leaves/LeaveStatusBadge';
import PageHeader from '../components/PageHeader';

const formatDate = (d) => new Date(d).toLocaleDateString('fr-FR');

// Seuls les congés payés s'accumulent en un vrai solde (voir LeaveBalanceCard).
const BALANCE_TYPES = new Set(['Congés payés']);

export default function MyLeaves() {
  const { token } = useAuth();

  const [balances,      setBalances]      = useState({});
  const [paidLeave,     setPaidLeave]     = useState(true); // false : stagiaire, freelance
  const [requests,      setRequests]      = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [showForm,      setShowForm]      = useState(false);
  const [loading,       setLoading]       = useState(true);
  const [balanceWarning, setBalanceWarning] = useState(null); // { available, requested }

  const load = useCallback(async () => {
    try {
      const [bal, reqs, notifs] = await Promise.all([
        getMyBalance(token),
        getMyRequests(token),
        getNotifications(token),
      ]);
      setBalances(bal.balances);
      setPaidLeave(bal.paidLeave !== false);
      setRequests(reqs);
      setNotifications(notifs);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const handleSuccess = async (data) => {
    setShowForm(false);
    setBalanceWarning(data.balanceWarning || null);
    await load();
  };

  const handleMarkRead = async () => {
    await markAllRead(token);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  if (loading) return <div className="page-loading">Chargement…</div>;

  // Autres absences (RTT, maladie…) : seulement celles déjà prises cette année
  const otherTaken = Object.entries(balances)
    .filter(([type, b]) => !BALANCE_TYPES.has(type) && Number(b.used_days) > 0)
    .map(([type, b]) => [type, Number(b.used_days)]);

  return (
    <div className="page">
      <PageHeader
        title="Mes congés"
        actions={<button className="btn-primary" onClick={() => setShowForm(true)}>+ Nouvelle demande</button>}
      />

      {/* Formulaire de demande */}
      {showForm && (
        <div className="modal-overlay">
          <div className="modal">
            <LeaveRequestForm
              onSuccess={handleSuccess}
              onCancel={() => setShowForm(false)}
              paidLeave={paidLeave}
            />
          </div>
        </div>
      )}

      {balanceWarning && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 12,
          background: 'var(--warning-bg)', border: '1px solid #FDE68A',
          borderRadius: 10, padding: '14px 16px', marginBottom: 16,
        }}>
          <div style={{
            width: 26, height: 26, borderRadius: '50%', background: 'var(--warning)',
            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, fontWeight: 700, flexShrink: 0,
          }}>!</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--warning)', marginBottom: 2 }}>
              Solde insuffisant
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Demande envoyée malgré tout — <strong style={{ color: 'var(--text)' }}>{balanceWarning.available} j</strong> disponible(s)
              {' '}pour <strong style={{ color: 'var(--text)' }}>{balanceWarning.requested} j</strong> demandé(s).
              L'administrateur pourra tout de même l'approuver.
            </div>
          </div>
          <button
            onClick={() => setBalanceWarning(null)}
            style={{ background: 'none', border: 'none', color: 'var(--warning)', fontSize: 16, cursor: 'pointer', lineHeight: 1, padding: 0 }}
            aria-label="Fermer"
          >×</button>
        </div>
      )}

      {/* Notifications */}
      {notifications.length > 0 && (
        <div className="leave-notifications">
          <div className="leave-notifications-head">
            <span className="leave-notifications-title">
              Notifications
              {unreadCount > 0 && <span className="leave-notifications-count">{unreadCount}</span>}
            </span>
            {unreadCount > 0 && (
              <button className="btn-ghost btn-sm" onClick={handleMarkRead}>
                Tout marquer comme lu
              </button>
            )}
          </div>
          <div className="leave-notifications-list">
            {notifications.slice(0, 3).map((n) => {
              const isRefused  = n.message.startsWith('❌');
              const isApproved = n.message.startsWith('✅');
              const message = n.message.replace(/^(✅|❌)\s*/, '');
              return (
                <div key={n.id} className={`leave-notif-row${n.is_read ? '' : ' unread'}`}>
                  <span className={`leave-notif-dot${isApproved ? ' success' : isRefused ? ' danger' : ''}`} />
                  <span className="leave-notif-message">{message}</span>
                  <span className="leave-notif-date">{formatDate(n.created_at)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Soldes */}
      <section>
        <h2>Mes soldes {new Date().getFullYear()}</h2>
        {/* Refonte (lot 5, 7 déc. 2026) : la carte des congés payés, puis une
            seule carte « Autres absences cette année » qui ne liste que les
            absences déjà prises (plus de cartes « 0 j pris ») */}
        <div className="balance-grid balance-grid--two">
          {paidLeave && Object.entries(balances).filter(([type]) => BALANCE_TYPES.has(type)).map(([type, { balance_days, used_days }]) => (
            <LeaveBalanceCard
              key={type}
              leaveType={type}
              balanceDays={balance_days}
              usedDays={used_days}
            />
          ))}
          <div className="balance-others">
            <span className="balance-others-cap">Autres absences cette année</span>
            {otherTaken.length === 0 ? (
              <span className="balance-others-none">Aucune pour l'instant {paidLeave ? '(RTT, maladie, sans solde…)' : '(maladie, sans solde…)'}</span>
            ) : otherTaken.map(([type, days]) => (
              <span key={type} className="balance-others-row">
                <span>{type}</span><b>{String(days).replace('.', ',')} j</b>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Historique des demandes */}
      <section style={{ marginTop: '2rem' }}>
        <h2>Mes demandes</h2>
        {requests.length === 0 ? (
          <p className="empty-state">Aucune demande pour le moment.</p>
        ) : (
          <table className="rh-table my-compact my-leaves-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Du</th>
                <th>Au</th>
                <th>Jours</th>
                <th>Statut</th>
                <th>Note admin</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className="mc-a">{r.leave_type}</td>
                  <td className="mc-c">
                    <span className="mc-desk">{formatDate(r.start_date)}</span>
                    {/* Téléphone : « 16/11 → 20/11 · 5 j » sur une seule ligne */}
                    <span className="mc-phone">
                      {formatDate(r.start_date).slice(0, 5)} → {formatDate(r.end_date).slice(0, 5)} · {Number(r.working_days)} j
                    </span>
                  </td>
                  <td className="mc-hide">{formatDate(r.end_date)}</td>
                  <td className="mc-hide">{r.working_days} j</td>
                  <td className="mc-b"><LeaveStatusBadge status={r.status} /></td>
                  <td className={`text-muted mc-note${r.admin_note ? '' : ' mc-hide'}`}>{r.admin_note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
