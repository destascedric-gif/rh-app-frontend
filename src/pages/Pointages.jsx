import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getPlanningPeople, getPendingTimesheets, getWeekTimesheets, reviewTimesheet } from '../api/employees';
import { getAdminSchedule } from '../api/schedule';
import { getClockAlerts, markClockAlertSeen } from '../api/clock';
import { getWeekDays, toISO } from '../components/schedule/weekDays';
import PageHeader from '../components/PageHeader';
import SiteTabs from '../components/SiteTabs';
import ClockAdjustModal from '../components/ClockAdjustModal';
import { useSiteFilter } from '../hooks/useSiteFilter';
import { notifyRequestsChanged } from '../utils/notifications';
import useMediaQuery from '../utils/useMediaQuery';
import { frDate, dayNum } from '../utils/frDate';
import {
  shortTime, shortDate, initials, alertDetail, caseShort, adjustLabel,
} from '../components/pointages/pointageUtils';

// ─────────────────────────────────────────────────────────────
// Page « Pointages » (refonte du 7 déc. 2026, idée de Cédric) : toute la
// gestion des pointages de l'équipe, sortie du tableau de bord.
//  - À traiter : les pointages tapés à la main à valider et les écarts du
//    pointage par QR code avec le planning (toutes les dates) ;
//  - La semaine : salariés × jours, ce qui a été pointé (orange = écart,
//    bleu = à valider) ; un jour à la fois sur téléphone.
// Gérant : toute l'entreprise (onglets des magasins) ; responsable d'un
// magasin : son magasin, sans ses propres pointages (comme le serveur).
// Les heures payées restent celles du PLANNING : le pointage est un contrôle.
// ─────────────────────────────────────────────────────────────

const OFF_LABELS = { repos: 'Repos', conge: 'Congé', absence: 'Absence', absent: 'Absent' };

const mondayOf = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
// « 30 nov. – 6 déc. », « 7 – 13 déc. »
const weekLabel = (days) => {
  const a = days[0];
  const b = days[6];
  if (a.getMonth() === b.getMonth()) return `${dayNum(a.getDate())} – ${frDate(b, { day: 'numeric', month: 'short' })}`;
  return `${frDate(a, { day: 'numeric', month: 'short' })} – ${frDate(b, { day: 'numeric', month: 'short' })}`;
};
const hm = (t) => (t ? shortTime(t) : '?');

// Une ligne de « À traiter » : avatar | nom (magasin) | date + détail | boutons
const TodoRow = ({ r }) => (
  <li className="ptg-row">
    <span className="dash-avatar dash-avatar--small">{initials(r.name)}</span>
    <span className="ptg-name">{r.name}{r.site && <span className="ptg-site">{r.site.name}</span>}</span>
    <span className="ptg-detail">
      <b>{r.date}</b> · {r.detail}
      {r.onAdjust && (
        <button type="button" className="dash-adjust" disabled={r.busy} onClick={r.onAdjust}>{r.adjustText}</button>
      )}
    </span>
    <span className="dash-actions">
      {r.alert ? (
        <>
          <button type="button" className="btn-primary btn-sm" disabled={r.busy} onClick={r.onSeen}>Vu</button>
          {r.onFix && <button type="button" className="btn-secondary btn-sm" disabled={r.busy} onClick={r.onFix}>Corriger</button>}
        </>
      ) : (
        <>
          <button type="button" className="btn-primary btn-sm" disabled={r.busy} onClick={r.onAccept}>Valider</button>
          <button type="button" className="btn-secondary btn-sm" disabled={r.busy} onClick={r.onRefuse}>Refuser</button>
        </>
      )}
    </span>
  </li>
);

// Une case de « La semaine »
const DayCell = ({ c }) => {
  if (!c) return null;
  if (c.kind === 'ts') {
    const times = <b>{hm(c.t.clock_in)} – {c.t.clock_out ? hm(c.t.clock_out) : (c.isToday ? '…' : '?')}</b>;
    if (c.t.status === 'en_attente') return <div className="ptg-cell ptg-cell--wait">{times}<small>À valider</small></div>;
    if (c.t.status === 'refusé') return <div className="ptg-cell ptg-cell--refused">{times}<small>Refusé</small></div>;
    const open = c.t.cases.filter((x) => !x.seen);
    if (open.length) return <div className="ptg-cell ptg-cell--gap">{times}<small>{open.map(caseShort).join(' · ')}</small></div>;
    const note = [c.t.cases.length ? `Vu · ${c.t.cases.map(caseShort).join(' · ')}` : null, c.elsewhere ? `À ${c.elsewhere}` : null]
      .filter(Boolean).join(' · ');
    return <div className="ptg-cell ptg-cell--ok">{times}{note && <small>{note}</small>}</div>;
  }
  if (c.kind === 'missed') return <div className="ptg-cell ptg-cell--none">Pas pointé<small>prévu {hm(c.s.start_time)} – {hm(c.s.end_time)}</small></div>;
  if (c.kind === 'away') return <div className="ptg-cell ptg-cell--plan">À {c.name}</div>;
  if (c.kind === 'plan') return <div className="ptg-cell ptg-cell--plan">prévu {hm(c.s.start_time)} – {hm(c.s.end_time)}</div>;
  return <div className="ptg-cell ptg-cell--off">{OFF_LABELS[c.type] ?? 'Repos'}</div>;
};

export default function Pointages() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const { sites, active, site, setTab, siteById, keep, showTabs, locked } = useSiteFilter(token);
  const phone = useMediaQuery('(max-width: 760px)');

  const [monday, setMonday] = useState(() => mondayOf(new Date()));
  const days = useMemo(() => getWeekDays(monday), [monday]);
  const [people, setPeople] = useState([]);
  const [pending, setPending] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [week, setWeek] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [adjusting, setAdjusting] = useState(null);
  const [dayIdx, setDayIdx] = useState(() => (new Date().getDay() + 6) % 7);

  // « À traiter » : toutes les dates
  const loadTodo = useCallback(async () => {
    const [ts, al] = await Promise.all([
      getPendingTimesheets(token),
      getClockAlerts(token).catch(() => []),
    ]);
    setPending(ts);
    setAlerts(al);
  }, [token]);
  // « La semaine » : pointages et planning de la semaine affichée
  const loadWeek = useCallback(async () => {
    const from = toISO(days[0]);
    const [w, sh] = await Promise.all([
      getWeekTimesheets(from, token),
      getAdminSchedule(from, toISO(days[6]), null, token),
    ]);
    setWeek(w);
    setShifts(sh);
  }, [token, days]);

  useEffect(() => {
    getPlanningPeople(token).then(setPeople).catch((err) => setError(err.message));
  }, [token]);
  useEffect(() => {
    loadTodo().catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, [loadTodo]);
  useEffect(() => {
    loadWeek().catch((err) => setError(err.message));
  }, [loadWeek]);

  const act = async (id, fn) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      notifyRequestsChanged();
      await Promise.all([loadTodo(), loadWeek()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <div className="page-loading">Chargement…</div>;

  const mainSiteId = sites?.find((x) => x.is_main)?.id ?? null;
  const homeOf = (e) => e.site_id ?? mainSiteId;
  const bySite = showTabs && !site; // « Tous » d'une entreprise à plusieurs magasins
  const siteName = (id) => siteById.get(id ?? mainSiteId) ?? null;

  // ── À traiter ──
  const shownPending = pending.filter((t) => keep(t.employee_site_id ?? mainSiteId));
  const shownAlerts = alerts.filter((a) => keep(a.site_id ?? mainSiteId));
  const manual = shownPending.map((t) => ({
    key: `t-${t.id}`, name: t.employee_name, site: bySite ? siteName(t.employee_site_id) : null,
    date: shortDate(t.date),
    detail: `${hm(t.clock_in)} – ${hm(t.clock_out)}${t.note ? ` · « ${t.note} »` : ''}`,
    busy: busyId === t.id,
    onAccept: () => act(t.id, () => reviewTimesheet(t.employee_id, t.id, 'validé', token)),
    onRefuse: () => act(t.id, () => reviewTimesheet(t.employee_id, t.id, 'refusé', token)),
  }));
  const gaps = shownAlerts.map((a) => ({
    key: `a-${a.id}`, name: a.employee_name, site: bySite ? siteName(a.site_id) : null, alert: true,
    date: shortDate(a.date),
    detail: alertDetail(a),
    busy: busyId === a.id,
    // « Vu » : l'écart n'est plus signalé (rien ne change dans la paie, calculée sur le planning)
    onSeen: () => act(a.id, () => markClockAlertSeen(a.id, a.cases.map((c) => c.key), token)),
    // Recopier l'heure pointée dans le planning (gérant et responsable)
    ...(adjustLabel(a) ? { adjustText: adjustLabel(a), onAdjust: () => setAdjusting(a) } : {}),
    // Le gérant corrige dans la fiche du salarié (onglet Pointage)
    onFix: locked ? null : () => navigate(`/employees/${a.employee_id}?onglet=timesheet&mois=${a.date.slice(0, 7)}`),
  }));
  const todoCount = manual.length + gaps.length;

  // ── La semaine ──
  const timesheets = week?.timesheets ?? [];
  const today = toISO(new Date());
  const isoDays = days.map(toISO);
  // Salariés affichés : ceux du magasin choisi, plus ceux qui y ont pointé
  // (renfort). Le responsable ne se voit pas (ses pointages vont au gérant).
  const pointedHere = new Set(timesheets.filter((t) => !site || (t.site_id ?? null) === site.id).map((t) => t.user_id));
  const rows = people
    .filter((e) => e.is_active && !(locked && e.id === user?.id))
    .filter((e) => keep(homeOf(e)) || pointedHere.has(e.id));
  // Magasin affiché (onglet ou magasin du responsable) ; null = tous
  const viewSite = site?.id ?? null;
  const cellOf = (emp, iso) => {
    const t = timesheets.find((x) => x.user_id === emp.id && x.date === iso);
    if (t) {
      const ref = viewSite ?? homeOf(emp);
      const elsewhere = sites && t.site_id && t.site_id !== ref ? siteById.get(t.site_id)?.name : null;
      return { kind: 'ts', t, elsewhere, isToday: iso === today };
    }
    const s = shifts.find((x) => x.user_id === emp.id && x.date?.slice(0, 10) === iso);
    if (!s) return null;
    const type = s.type || 'travail';
    if (type !== 'travail') return { kind: 'off', type };
    // Créneau dans un autre magasin que celui affiché : « À … » (comme le planning)
    const at = s.site_id ?? mainSiteId;
    if (viewSite && at && at !== viewSite) return { kind: 'away', name: siteById.get(at)?.name ?? 'un autre magasin' };
    // Jour passé sans pointage : « Pas pointé » seulement avec le pointage par QR
    return { kind: week?.qr && iso < today ? 'missed' : 'plan', s };
  };
  const groups = bySite
    ? sites.map((st) => ({ site: st, rows: rows.filter((e) => homeOf(e) === st.id) })).filter((g) => g.rows.length)
    : [{ site: null, rows }];
  const dayHead = (d) => `${frDate(d, { weekday: 'short' })} ${dayNum(d.getDate())}`;

  const weekNav = (
    <span className="ptg-week-nav">
      <button type="button" aria-label="Semaine précédente" onClick={() => setMonday((m) => { const x = new Date(m); x.setDate(x.getDate() - 7); return x; })}>‹</button>
      <span>{weekLabel(days)}</span>
      <button type="button" aria-label="Semaine suivante" onClick={() => setMonday((m) => { const x = new Date(m); x.setDate(x.getDate() + 7); return x; })}>›</button>
    </span>
  );
  const legend = (
    <span className="ptg-legend">
      <span><i style={{ background: '#FDF1DE' }} />Écart avec le planning</span>
      <span><i style={{ background: 'var(--primary-light)' }} />À valider</span>
    </span>
  );

  return (
    <div className="page">
      <PageHeader
        title="Pointages"
        titleAside={showTabs && <SiteTabs sites={sites} active={active} onChange={setTab} />}
      />
      {error && <div className="notif-bar notif-bar--danger">{error}</div>}

      <div className="ptg-page">
        <section className="dash-card">
          <div className="dash-card-head">
            <h2>À traiter</h2>
            {todoCount > 0 && <span className="dash-card-meta">{todoCount} à traiter</span>}
          </div>
          {todoCount === 0 && <p className="ptg-empty">Rien à traiter.</p>}
          {manual.length > 0 && (
            <>
              <h3 className="ptg-sub">À valider · tapés à la main</h3>
              <ul className="ptg-list">{manual.map((r) => <TodoRow key={r.key} r={r} />)}</ul>
            </>
          )}
          {gaps.length > 0 && (
            <>
              <h3 className="ptg-sub">Écarts avec le planning</h3>
              <ul className="ptg-list">{gaps.map((r) => <TodoRow key={r.key} r={r} />)}</ul>
            </>
          )}
        </section>

        <section className="dash-card">
          <div className="dash-card-head">
            <span className="ptg-head-tools"><h2>La semaine</h2>{weekNav}</span>
            {!phone && legend}
          </div>
          {rows.length === 0 ? (
            <p className="ptg-empty">Personne à afficher.</p>
          ) : phone ? (
            <>
              <div className="ptg-days" role="tablist" aria-label="Jour">
                {days.map((d, i) => (
                  <button key={i} type="button" role="tab" aria-selected={dayIdx === i}
                    className={`ptg-day-btn${dayIdx === i ? ' on' : ''}`} onClick={() => setDayIdx(i)}>
                    {frDate(d, { weekday: 'short' }).replace('.', '')}<b>{d.getDate()}</b>
                  </button>
                ))}
              </div>
              {groups.map((g) => (
                <div key={g.site?.id ?? 'all'}>
                  {g.site && <h3 className="ptg-sub">{g.site.name}</h3>}
                  <ul className="ptg-day-list">
                    {g.rows.map((e) => (
                      <li key={e.id} className="ptg-day-row">
                        <span className="ptg-week-name">{e.first_name} {e.last_name}</span>
                        <DayCell c={cellOf(e, isoDays[dayIdx])} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          ) : (
            <div className="ptg-week-wrap">
              <table className="ptg-week">
                <thead>
                  <tr>
                    <th>Salarié</th>
                    {days.map((d, i) => <th key={i} className={isoDays[i] === today ? 'is-today' : undefined}>{dayHead(d)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => [
                    g.site && <tr key={`s-${g.site.id}`} className="ptg-week-site"><td colSpan={8}>{g.site.name}</td></tr>,
                    ...g.rows.map((e) => (
                      <tr key={e.id}>
                        <td><span className="ptg-week-name">{e.first_name} {e.last_name}</span></td>
                        {isoDays.map((iso) => <td key={iso}><DayCell c={cellOf(e, iso)} /></td>)}
                      </tr>
                    )),
                  ])}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {adjusting && (
        <ClockAdjustModal
          alert={adjusting}
          token={token}
          onDone={() => { setAdjusting(null); act(adjusting.id, async () => {}); }}
          onClose={() => setAdjusting(null)}
        />
      )}
    </div>
  );
}
