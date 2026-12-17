import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getMySchedule, getTeamSchedule } from '../api/schedule';
import { getMeetings } from '../api/meetings';
import { getSettings } from '../api/settings';
import { meetingExtraMinutes } from '../components/schedule/meetingUtils';
import WeekView from '../components/schedule/WeekView';
import { getWeekDays, toISO } from '../components/schedule/weekDays';
import MonthView from '../components/schedule/MonthView';
import ScheduleLegend from '../components/schedule/ScheduleLegend';
import { getShiftTemplates } from '../api/shiftTemplates';
import PhoneCalendar from '../components/schedule/PhoneCalendar';
import PhoneWeekList from '../components/schedule/PhoneWeekList';
import PhoneScheduleBar from '../components/schedule/PhoneScheduleBar';
import useMediaQuery, { PHONE_QUERY } from '../utils/useMediaQuery';
import PageHeader from '../components/PageHeader';
import { weekLabel } from '../utils/weekLabel';
import { frDecimal } from '../utils/formatNumber';
import { holidayRulesFrom } from '../utils/holidays';

const getMondayOfWeek = (date = new Date()) => {
  const d   = new Date(date);
  const dow = d.getDay() === 0 ? 6 : d.getDay() - 1;
  d.setDate(d.getDate() - dow);
  d.setHours(0, 0, 0, 0);
  return d;
};

const MONTH_NAMES = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

export default function MySchedule() {
  const { token, user } = useAuth();

  // Sur téléphone, le calendrier du mois (façon agenda) s'ouvre par défaut ;
  // la semaine reste disponible, en cartes détaillées.
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [view,      setView]      = useState(() => (window.matchMedia(PHONE_QUERY).matches ? 'month' : 'week'));
  const [monday,    setMonday]    = useState(getMondayOfWeek());
  const [monthDate, setMonthDate] = useState(new Date());
  const [shifts,    setShifts]    = useState([]);
  const [meetings,  setMeetings]  = useState([]);
  const [countMeetings, setCountMeetings] = useState(false);
  const [openDays, setOpenDays] = useState(null);
  const [holidayRules, setHolidayRules] = useState(false);
  // « Chargement… » tant que la période affichée n'est pas celle reçue
  const [loadedKey, setLoadedKey] = useState(null);
  const [templates, setTemplates] = useState([]);
  // Onglet « Toute l'équipe » : seulement si le gérant partage le planning
  const [teamVisible, setTeamVisible] = useState(false);
  const [tab,       setTab]       = useState('me');
  const [team,      setTeam]      = useState({ people: [], shifts: [] });
  const [teamNotice, setTeamNotice] = useState('');

  // Horaires types (légende des couleurs) et réglages de l'entreprise
  useEffect(() => {
    getShiftTemplates(token).then(setTemplates).catch(() => {});
    getSettings(token).then((s) => {
      setCountMeetings(Boolean(s.meetings_count_as_work));
      setOpenDays(s.open_days);
      // Jours fériés : ceux du magasin principal du salarié
      setHolidayRules(holidayRulesFrom(s, s.my_site_id ?? null));
      setTeamVisible(Boolean(s.team_schedule_visible));
    }).catch(() => {});
  }, [token]);

  const showTeam = teamVisible && tab === 'team';
  // L'équipe sur téléphone : toujours le calendrier du mois (avec initiales)
  const shownView = showTeam && isPhone ? 'month' : view;

  // Résumé semaine
  const weekDays   = getWeekDays(monday);
  const weekShifts = shifts.filter(s => {
    const d = s.date?.slice(0, 10);
    return d >= toISO(weekDays[0]) && d <= toISO(weekDays[6]);
  });
  // Seuls les créneaux de travail comptent comme des heures effectives —
  // un jour de congé/repos/absence n'est pas du temps travaillé, même si
  // le créneau s'étend sur toute la journée pour l'affichage au planning.
  const workShifts = weekShifts.filter(s => !s.type || s.type === 'travail');
  // Réunions hors créneau, si l'entreprise les compte comme travail
  const meetingHours = countMeetings
    ? weekDays.reduce((sum, d) => {
      const dateStr = toISO(d);
      const shift = shifts.find((s) => s.date?.slice(0, 10) === dateStr);
      return sum + meetingExtraMinutes(meetings, shift, null, dateStr) / 60;
    }, 0)
    : 0;
  const weekHours  = workShifts.reduce((sum, s) => sum + (s.net_hours ?? 0), 0) + meetingHours;

  const getDateRange = useCallback(() => {
    if (shownView === 'week') {
      const days = getWeekDays(monday);
      return { start: toISO(days[0]), end: toISO(days[6]) };
    }
    const y = monthDate.getFullYear(), m = monthDate.getMonth();
    return { start: toISO(new Date(y, m, 1)), end: toISO(new Date(y, m + 1, 0)) };
  }, [shownView, monday, monthDate]);

  const range = getDateRange();
  const loading = loadedKey !== `${showTeam ? 'team' : 'me'}|${range.start}|${range.end}`;

  useEffect(() => {
    let cancelled = false;
    const { start, end } = getDateRange();
    const schedule = showTeam ? getTeamSchedule(start, end, token) : getMySchedule(start, end, token);
    Promise.all([schedule, getMeetings(start, end, token)])
      .then(([sched, meets]) => {
        if (cancelled) return;
        if (showTeam) setTeam(sched);
        else setShifts(sched);
        setMeetings(meets);
      })
      .catch((err) => {
        if (cancelled) return;
        // Le gérant a cessé de partager le planning entre-temps : retour à « Moi »
        if (showTeam) {
          setTeamNotice(err.message);
          setTeamVisible(false);
          setTab('me');
        } else {
          console.error(err);
        }
      })
      .finally(() => { if (!cancelled) setLoadedKey(`${showTeam ? 'team' : 'me'}|${start}|${end}`); });
    return () => { cancelled = true; };
  }, [getDateRange, showTeam, token]);

  const prevWeek  = () => setMonday(d => { const n = new Date(d); n.setDate(n.getDate()-7); return n; });
  const nextWeek  = () => setMonday(d => { const n = new Date(d); n.setDate(n.getDate()+7); return n; });
  const prevMonth = () => setMonthDate(d => new Date(d.getFullYear(), d.getMonth()-1, 1));
  const nextMonth = () => setMonthDate(d => new Date(d.getFullYear(), d.getMonth()+1, 1));

  // L'employé en premier dans le planning de l'équipe. Plusieurs magasins :
  // une personne d'un autre magasin porte le nom de son magasin (pastille)
  // à la place de son poste.
  const teamPeople = [
    ...team.people.filter((p) => p.id === user?.id),
    ...team.people.filter((p) => p.id !== user?.id),
  ].map((p) => (p.fromSite ? { ...p, fromSite: { ...p.fromSite, label: p.fromSite.name } } : p));

  const renderMine = () => (
    isPhone && view === 'week' ? (
      <PhoneWeekList openDays={openDays} days={weekDays} shifts={shifts} meetings={meetings} />
    ) : isPhone ? (
      <PhoneCalendar openDays={openDays} holidayRules={holidayRules}
        key={`${monthDate.getFullYear()}-${monthDate.getMonth()}`}
        year={monthDate.getFullYear()}
        month={monthDate.getMonth()}
        shifts={shifts}
        meetings={meetings}
      />
    ) : view === 'week' ? (
      <WeekView openDays={openDays} holidayRules={holidayRules} days={weekDays} shifts={shifts} meetings={meetings} isAdmin={false} />
    ) : (
      <MonthView openDays={openDays} holidayRules={holidayRules}
        key={`${monthDate.getFullYear()}-${monthDate.getMonth()}`}
        year={monthDate.getFullYear()}
        month={monthDate.getMonth()}
        shifts={shifts}
        meetings={meetings}
        isAdmin={false}
      />
    )
  );

  // Planning de l'équipe en lecture seule : données déjà nettoyées par le
  // serveur (aucun motif d'absence, note, pause ni heure)
  const renderTeam = () => (
    isPhone ? (
      <PhoneCalendar openDays={openDays} holidayRules={holidayRules}
        key={`team-${monthDate.getFullYear()}-${monthDate.getMonth()}`}
        year={monthDate.getFullYear()}
        month={monthDate.getMonth()}
        shifts={team.shifts}
        meetings={meetings}
        team
        currentUserId={user?.id}
      />
    ) : view === 'week' ? (
      <WeekView openDays={openDays} holidayRules={holidayRules}
        days={weekDays}
        shifts={team.shifts}
        meetings={meetings}
        employees={teamPeople}
        isAdmin={false}
        showTotals={false}
        currentUserId={user?.id}
      />
    ) : (
      <MonthView openDays={openDays} holidayRules={holidayRules}
        key={`team-${monthDate.getFullYear()}-${monthDate.getMonth()}`}
        year={monthDate.getFullYear()}
        month={monthDate.getMonth()}
        shifts={team.shifts}
        meetings={meetings}
        isAdmin={false}
        team
        currentUserId={user?.id}
      />
    )
  );

  return (
    <div className="page page--wide">
      <PageHeader title="Mon planning" />

      {teamVisible && (
        <div className="role-toggle schedule-tabs" role="tablist" aria-label="Planning affiché">
          <button type="button" role="tab" aria-selected={tab === 'me'} className={`role-btn ${tab === 'me' ? 'active' : ''}`} onClick={() => setTab('me')}>Moi</button>
          <button type="button" role="tab" aria-selected={tab === 'team'} className={`role-btn ${tab === 'team' ? 'active' : ''}`} onClick={() => setTab('team')}>Toute l'équipe</button>
        </div>
      )}

      {teamNotice && <div className="notif-bar">{teamNotice}</div>}

      {/* Résumé semaine (uniquement pour soi) */}
      {/* Téléphone : résumé de la semaine en une ligne */}
      {!showTeam && view === 'week' && isPhone && (
        <p className="week-summary">
          <strong>{workShifts.length}</strong> jour{workShifts.length > 1 ? 's' : ''} travaillé{workShifts.length > 1 ? 's' : ''}
          {' · '}<strong>{frDecimal(weekHours)} h</strong> nettes
        </p>
      )}

      {!showTeam && view === 'week' && !isPhone && (
        <div className="metrics" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))', marginBottom: '1rem' }}>
          <div className="metric-card">
            <div className="metric-label">Jours travaillés cette semaine</div>
            <div className="metric-value">{workShifts.length}</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Heures nettes cette semaine</div>
            <div className="metric-value">{frDecimal(weekHours)} h</div>
          </div>
        </div>
      )}

      {/* Barre de navigation (téléphone : une seule ligne, 11 nov. 2026) */}
      {isPhone ? (
        <PhoneScheduleBar
          label={shownView === 'week'
            ? weekLabel(weekDays[0], weekDays[6])
            : `${MONTH_NAMES[monthDate.getMonth()]} ${monthDate.getFullYear()}`}
          onPrev={shownView === 'week' ? prevWeek : prevMonth}
          onNext={shownView === 'week' ? nextWeek : nextMonth}
          onToday={() => { setMonday(getMondayOfWeek()); setMonthDate(new Date()); }}
          view={view}
          onView={setView}
          showToggle={!showTeam}
        />
      ) : (
      <div className="schedule-toolbar">
        <div className="schedule-nav">
          <button className="btn-ghost" onClick={shownView === 'week' ? prevWeek : prevMonth}>←</button>
          <span className="schedule-period">
            {shownView === 'week'
              ? weekLabel(weekDays[0], weekDays[6])
              : `${MONTH_NAMES[monthDate.getMonth()]} ${monthDate.getFullYear()}`
            }
          </span>
          <button className="btn-ghost" onClick={shownView === 'week' ? nextWeek : nextMonth}>→</button>
          <button className="btn-ghost" onClick={() => { setMonday(getMondayOfWeek()); setMonthDate(new Date()); }}>
            Aujourd'hui
          </button>
        </div>

        {/* Ordinateur : légende dans la barre d'outils (une rangée de moins) */}
        <ScheduleLegend templates={templates} />

        {!(showTeam && isPhone) && (
          <div className="role-toggle">
            <button className={`role-btn ${view==='week'?'active':''}`} onClick={() => setView('week')}>Semaine</button>
            <button className={`role-btn ${view==='month'?'active':''}`} onClick={() => setView('month')}>Mois</button>
          </div>
        )}
      </div>
      )}

      {isPhone && <ScheduleLegend templates={templates} />}

      {loading ? (
        <p className="tab-loading">Chargement…</p>
      ) : showTeam ? renderTeam() : renderMine()}
    </div>
  );
}
