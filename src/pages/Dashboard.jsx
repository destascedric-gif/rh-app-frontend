import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getPlanningPeople, getPendingTimesheets, reviewTimesheet } from '../api/employees';
import { getAllRequests, reviewRequest } from '../api/leaves';
import { getAdminSchedule } from '../api/schedule';
import { getSettings } from '../api/settings';
import { getClockAlerts, markClockAlertSeen } from '../api/clock';
import { isClosedDay } from '../utils/openDays';
import { getWeekDays, toISO } from '../components/schedule/weekDays';
import { shiftColorVar } from '../components/schedule/shiftColor';
import PageHeader from '../components/PageHeader';
import { notifyRequestsChanged } from '../utils/notifications';
import { frDate } from '../utils/frDate';
import { useSiteFilter } from '../hooks/useSiteFilter';
import SiteTabs, { SiteBadge } from '../components/SiteTabs';
import ClockAdjustModal from '../components/ClockAdjustModal';

const TYPE_LABELS = { conge: 'Congé', repos: 'Repos', absence: 'Absence' };

const getMonday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

// "08:30:00" → "8h30"
const shortTime = (t) => {
  const [h, m] = t.slice(0, 5).split(':');
  return `${Number(h)}h${m}`;
};
const shortDate = (d) => frDate(d, { day: 'numeric', month: 'short' });
const initials = (name = '') => name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();

const Metric = ({ icon, tone, value, label, sub }) => (
  <div className="metric-card metric-card--icon">
    <div className={`metric-icon metric-icon--${tone}`} aria-hidden="true">{icon}</div>
    <div className="metric-value">{value}</div>
    <div className="metric-label-strong">{label}</div>
    {sub && <div className="metric-sub">{sub}</div>}
  </div>
);

// Heures avec une demi-heure près : « 133,5 h »
const halfHours = (h) => `${(Math.round(h * 2) / 2).toLocaleString('fr-FR')}\u00a0h`;

// Une ligne de « Planning du jour ». away : magasin où la personne travaille
// aujourd'hui, quand ce n'est pas celui affiché.
const TodayRow = ({ emp, shift, away, closed }) => {
  const type = shift ? (shift.type || 'travail') : null;
  return (
    <li className="dash-row">
      <span className="dash-avatar">
        {emp.first_name?.[0]}{emp.last_name?.[0]}
      </span>
      <span className="dash-row-main">
        <span className="dash-row-name">{emp.first_name} {emp.last_name}</span>
        {emp.job_title && <span className="dash-row-sub">{emp.job_title}</span>}
      </span>
      {away ? (
        <span className="dash-off dash-away">
          <span className="site-dot" style={{ background: away.color }} aria-hidden="true" />À {away.name}
        </span>
      ) : type === 'travail' ? (
        <span className="dash-chip shift-colored" style={shiftColorVar(shift)}>
          {shortTime(shift.start_time)} – {shortTime(shift.end_time)}
        </span>
      ) : (
        <span className="dash-off">{type ? TYPE_LABELS[type] : (closed ? 'Fermé' : 'Pas de créneau')}</span>
      )}
    </li>
  );
};

// Une demande à traiter (congé, pointage à la main) ou un écart de pointage
const RequestItem = ({ r }) => (
  <li className="dash-request">
    <span className="dash-avatar dash-avatar--small">{initials(r.name)}</span>
    <div className="dash-request-main">
      <div className="dash-row-name">{r.name} <SiteBadge site={r.site} /></div>
      <div className="dash-row-sub">{r.detail}</div>
      {r.onAdjust && (
        <button type="button" className="dash-adjust" disabled={r.busy} onClick={r.onAdjust}>{r.adjustLabel}</button>
      )}
      {r.alert ? (
        <div className="dash-request-actions">
          <button type="button" className="btn-primary btn-sm" disabled={r.busy} onClick={r.onSeen}>Vu</button>
          {r.onFix && <button type="button" className="btn-secondary btn-sm" disabled={r.busy} onClick={r.onFix}>Corriger</button>}
        </div>
      ) : (
        <div className="dash-request-actions">
          <button type="button" className="btn-primary btn-sm" disabled={r.busy} onClick={r.onAccept}>Valider</button>
          <button type="button" className="btn-secondary btn-sm" disabled={r.busy} onClick={r.onRefuse}>Refuser</button>
        </div>
      )}
    </div>
  </li>
);

const svg = (paths) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths}</svg>
);

export default function Dashboard() {
  const { token } = useAuth();
  const navigate  = useNavigate();
  // Plusieurs magasins : onglets en haut (sites = null sinon)
  const { sites, active, site, setTab, siteById, keep, showTabs, locked } = useSiteFilter(token);

  const [employees,  setEmployees]  = useState([]);
  const [leaves,     setLeaves]     = useState([]);
  const [timesheets, setTimesheets] = useState([]);
  // Écarts entre le pointage par QR code et le planning (6 déc. 2026)
  const [clockAlerts, setClockAlerts] = useState([]);
  // Écart ouvert dans « Mettre le planning à l'heure pointée »
  const [adjusting, setAdjusting] = useState(null);
  const [weekShifts, setWeekShifts] = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [busyId,     setBusyId]     = useState(null);
  const [error,      setError]      = useState('');

  const load = useCallback(async () => {
    try {
      const days = getWeekDays(getMonday());
      const [emps, lvs, ts, shifts, alerts] = await Promise.all([
        getPlanningPeople(token),
        getAllRequests('en_attente', token),
        getPendingTimesheets(token),
        getAdminSchedule(toISO(days[0]), toISO(days[6]), null, token),
        getClockAlerts(token).catch(() => []),
      ]);
      setEmployees(emps);
      setLeaves(lvs);
      setTimesheets(ts);
      setClockAlerts(alerts);
      setWeekShifts(shifts);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  // Jours d'ouverture : un jour fermé sans créneau s'affiche « Fermé »
  // plutôt que « Pas de créneau » (qui ressemblait à un oubli)
  const [openDays, setOpenDays] = useState(null);
  useEffect(() => {
    getSettings(token).then((s) => setOpenDays(s.open_days)).catch(() => {});
  }, [token]);
  const closedToday = isClosedDay(new Date(), openDays);

  // Valider / refuser directement depuis le tableau de bord
  const decideLeave = async (leave, status) => {
    if (status === 'refusé' && !confirm(`Refuser la demande de ${leave.employee_name} ?`)) return;
    setBusyId(leave.id);
    setError('');
    try {
      await reviewRequest(leave.id, { status }, token);
      setLeaves((prev) => prev.filter((l) => l.id !== leave.id));
      notifyRequestsChanged();
      if (status === 'approuvé') load(); // le congé apparaît dans le planning
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  // « Vu » : l'écart n'est plus signalé (rien ne change dans la paie,
  // calculée sur le planning)
  const seeAlert = async (a) => {
    setBusyId(a.id);
    setError('');
    try {
      await markClockAlertSeen(a.id, a.cases.map((c) => c.key), token);
      setClockAlerts((prev) => prev.filter((x) => x.id !== a.id));
      notifyRequestsChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const decideTimesheet = async (ts, status) => {
    setBusyId(ts.id);
    setError('');
    try {
      await reviewTimesheet(ts.employee_id, ts.id, status, token);
      setTimesheets((prev) => prev.filter((t) => t.id !== ts.id));
      notifyRequestsChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <div className="page-loading">Chargement…</div>;

  // Magasins (5 déc. 2026) : magasin d'un salarié et d'un créneau (vide =
  // magasin principal). Un onglet de magasin ne compte que ce magasin ;
  // « Tous » détaille par magasin.
  const mainSiteId = sites?.find((x) => x.is_main)?.id ?? null;
  const homeOf = (e) => e.site_id ?? mainSiteId;
  const shiftSite = (sh) => sh.site_id ?? mainSiteId;
  const isWork = (sh) => (sh.type || 'travail') === 'travail';
  const bySite = showTabs && !site; // onglet « Tous » d'une entreprise à plusieurs magasins

  // Planning du jour : le gérant y figure s'il l'a choisi ; les chiffres
  // de l'équipe, eux, ne comptent que les employés.
  const actifs   = employees.filter((e) => e.is_active);
  const team     = actifs.filter((e) => e.role !== 'admin' && keep(homeOf(e)));
  const invites  = team.filter((e) => !e.invite_accepted).length;
  const workShifts = weekShifts.filter(isWork);
  const hoursAt = (siteId) => workShifts
    .filter((sh) => !siteId || shiftSite(sh) === siteId)
    .reduce((sum, sh) => sum + (sh.net_hours ?? 0), 0);
  const weekHours = hoursAt(site?.id ?? null);

  const todayStr = toISO(new Date());
  const todayLabel = frDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
  const todayShift = (emp) => weekShifts.find((sh) => sh.user_id === emp.id && sh.date?.slice(0, 10) === todayStr);
  const workingAt = (emp, siteId) => { const sh = todayShift(emp); return Boolean(sh && isWork(sh) && shiftSite(sh) === siteId); };
  // Onglet d'un magasin : ses salariés (« À … » s'ils sont ailleurs) et
  // ceux qui y viennent aujourd'hui
  const todayRows = actifs
    .filter((emp) => !site || homeOf(emp) === site.id || workingAt(emp, site.id))
    .map((emp) => {
      const shift = todayShift(emp);
      const away = site && shift && isWork(shift) && shiftSite(shift) !== site.id ? siteById.get(shiftSite(shift)) : null;
      return { emp, shift, away };
    });
  const closedHere = site ? isClosedDay(new Date(), site.open_days) : closedToday;
  // « Tous » : une colonne par magasin ; chacun est rangé là où il travaille
  // aujourd'hui, sinon dans son magasin
  const todayGroups = bySite ? sites.map((st) => {
    const rows = actifs
      .filter((emp) => { const sh = todayShift(emp); return sh && isWork(sh) ? shiftSite(sh) === st.id : homeOf(emp) === st.id; })
      .map((emp) => ({ emp, shift: todayShift(emp), away: null }));
    return { site: st, rows, working: rows.filter((r) => r.shift && isWork(r.shift)).length, closed: isClosedDay(new Date(), st.open_days) };
  }) : null;

  const shownLeaves = leaves.filter((l) => keep(l.employee_site_id ?? mainSiteId));
  const shownTimesheets = timesheets.filter((t) => keep(t.employee_site_id ?? mainSiteId));
  const shownAlerts = clockAlerts.filter((a) => keep(a.site_id ?? mainSiteId));
  // « 09:24 » → « 9h24 » ; détail d'un écart : ce qui a été pointé face au planning
  const alertDetail = (a) => a.cases.map((c) => {
    if (c.key === 'late') return `Entrée ${shortTime(a.clock_in)}, prévue ${shortTime(a.planned_start)} (+${c.minutes} min)`;
    if (c.key === 'early_in') return `Entrée ${shortTime(a.clock_in)}, prévue ${shortTime(a.planned_start)} (−${c.minutes} min)`;
    if (c.key === 'early') return `Sortie ${shortTime(a.clock_out)}, prévue ${shortTime(a.planned_end)} (−${c.minutes} min)`;
    if (c.key === 'late_out') return `Sortie ${shortTime(a.clock_out)}, prévue ${shortTime(a.planned_end)} (+${c.minutes} min)`;
    if (c.key === 'missing_out') return `Sortie non pointée (entrée ${shortTime(a.clock_in)})`;
    return `Pointé ${shortTime(a.clock_in)}${a.clock_out ? ` – ${shortTime(a.clock_out)}` : ''} sans créneau au planning`;
  }).join(' · ');

  // Congés puis pointages, dans une seule liste
  const requests = [
    ...shownLeaves.map((l) => ({
      key: `l-${l.id}`, name: l.employee_name, site: bySite ? siteById.get(l.employee_site_id) : null,
      detail: `${l.leave_type} · ${shortDate(l.start_date)}${l.end_date !== l.start_date ? ` → ${shortDate(l.end_date)}` : ''} · ${Number(l.working_days)} j`,
      busy: busyId === l.id,
      onAccept: () => decideLeave(l, 'approuvé'),
      onRefuse: () => decideLeave(l, 'refusé'),
    })),
    ...shownTimesheets.map((t) => ({
      key: `t-${t.id}`, name: t.employee_name, site: bySite ? siteById.get(t.employee_site_id) : null,
      // Toujours une saisie à la main (un scan du QR code est validé d'emblée)
      detail: `Pointage à la main · ${shortDate(t.date)} · ${t.clock_in ? shortTime(t.clock_in) : '?'} – ${t.clock_out ? shortTime(t.clock_out) : '?'}${t.note ? ` · « ${t.note} »` : ''}`,
      busy: busyId === t.id,
      onAccept: () => decideTimesheet(t, 'validé'),
      onRefuse: () => decideTimesheet(t, 'refusé'),
    })),
  ];
  // « Mettre le planning à l'heure pointée » : écart d'arrivée ou de départ ;
  // « Ajouter au planning » : jour pointé sans créneau (départ pointé)
  const adjustAction = (a) => {
    const keys = a.cases.map((c) => c.key);
    if (['late', 'early_in', 'early', 'late_out'].some((k) => keys.includes(k))) {
      return { adjustLabel: 'Mettre le planning à l\'heure pointée', onAdjust: () => setAdjusting(a) };
    }
    if (keys.includes('unplanned') && a.clock_out) {
      return { adjustLabel: 'Ajouter au planning', onAdjust: () => setAdjusting(a) };
    }
    return {};
  };
  const adjusted = () => {
    setClockAlerts((prev) => prev.filter((x) => x.id !== adjusting.id));
    setAdjusting(null);
    notifyRequestsChanged();
    load(); // le planning de la semaine affiché peut changer
  };

  // Écarts entre le pointage par QR code et le planning : sous les demandes
  const alertItems = [
    ...shownAlerts.map((a) => ({
      key: `a-${a.id}`, name: a.employee_name, site: bySite ? siteById.get(a.site_id) : null,
      alert: true,
      detail: `${shortDate(a.date)} · ${alertDetail(a)}`,
      busy: busyId === a.id,
      onSeen: () => seeAlert(a),
      // Recopier l'heure pointée dans le planning (gérant et responsable)
      ...adjustAction(a),
      // Le gérant corrige dans la fiche du salarié (onglet Pointage)
      onFix: locked ? null : () => navigate(`/employees/${a.employee_id}?onglet=timesheet&mois=${a.date.slice(0, 7)}`),
    })),
  ];

  return (
    <div className="page">
      <PageHeader
        title={locked ? `Magasin de ${site.name}` : 'Tableau de bord'}
        titleAside={showTabs && <SiteTabs sites={sites} active={active} onChange={setTab} />}
      />

      <div className="metrics">
        <Metric tone="blue" value={team.length} label="Employés actifs"
          sub={bySite ? (
            <span className="metric-sites">
              {sites.map((st) => (
                <span key={st.id}>
                  <span className="site-dot" style={{ background: st.color }} aria-hidden="true" />
                  {team.filter((e) => homeOf(e) === st.id).length} à {st.name}
                </span>
              ))}
            </span>
          ) : invites > 0 ? `dont ${invites} invitation${invites > 1 ? 's' : ''} en attente` : null}
          icon={svg(<><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><circle cx="18" cy="9" r="2.6" /><path d="M15.3 14.1c2.7.4 4.7 2.8 4.7 5.9" /></>)} />
        <Metric tone="amber" value={shownLeaves.length} label="Congés en attente"
          icon={svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>)} />
        <Metric tone="amber" value={shownTimesheets.length + shownAlerts.length} label="Pointages à valider"
          sub={shownAlerts.length > 0 ? `dont ${shownAlerts.length} écart${shownAlerts.length > 1 ? 's' : ''} avec le planning` : null}
          icon={svg(<><circle cx="12" cy="12" r="9" /><path d="m9 12 2 2 4-4" /></>)} />
        <Metric tone="grey" value={`${Math.round(weekHours)} h`} label="Heures planifiées cette semaine"
          sub={bySite ? sites.map((st) => `${halfHours(hoursAt(st.id))} à ${st.name}`).join(' · ') : null}
          icon={svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>)} />
      </div>

      {error && <div className="notif-bar notif-bar--danger">{error}</div>}

      <div className="dash-grid">
        <section className="dash-card">
          <div className="dash-card-head">
            <h2>Planning du jour</h2>
            <span className="dash-card-meta">{todayLabel}</span>
          </div>
          {todayGroups ? (
            <div className="dash-sites">
              {todayGroups.map((g) => (
                <div key={g.site.id} className="dash-site">
                  <div className="dash-site-head">
                    <span className="dash-site-name">
                      <span className="site-dot" style={{ background: g.site.color }} aria-hidden="true" />
                      {g.site.name}
                    </span>
                    <span className="dash-card-meta">{g.closed && g.working === 0 ? 'Fermé' : `${g.working} au travail`}</span>
                  </div>
                  {g.rows.length === 0 ? (
                    <p className="dash-empty">Personne aujourd'hui.</p>
                  ) : (
                    <ul className="dash-list">
                      {g.rows.map((r) => <TodayRow key={r.emp.id} {...r} closed={g.closed} />)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          ) : todayRows.length === 0 ? (
            <p className="dash-empty">Aucun employé pour le moment.</p>
          ) : (
            <ul className="dash-list">
              {todayRows.map((r) => <TodayRow key={r.emp.id} {...r} closed={closedHere} />)}
            </ul>
          )}
          <button type="button" className="btn-ghost btn-sm dash-link" onClick={() => navigate('/admin/schedule')}>
            Ouvrir le planning
          </button>
        </section>

        <section className="dash-card">
          <div className="dash-card-head">
            <h2>Demandes à traiter</h2>
          </div>
          {requests.length === 0 ? (
            <p className="dash-empty">Aucune demande en attente.</p>
          ) : (
            <ul className="dash-requests">
              {requests.map((r) => <RequestItem key={r.key} r={r} />)}
            </ul>
          )}
          {alertItems.length > 0 && (
            <>
              <h3 className="dash-subhead">Écarts avec le planning</h3>
              <ul className="dash-requests">
                {alertItems.map((r) => <RequestItem key={r.key} r={r} />)}
              </ul>
            </>
          )}
        </section>
      </div>
      {adjusting && (
        <ClockAdjustModal alert={adjusting} token={token} onDone={adjusted} onClose={() => setAdjusting(null)} />
      )}
    </div>
  );
}
