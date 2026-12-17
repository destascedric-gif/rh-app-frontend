import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { getAdminSchedule, createShift, deleteShift } from '../api/schedule';
import { getMeetings } from '../api/meetings';
import { getPlanningPeople, updateEmployeeOrder } from '../api/employees';
import { getSettings } from '../api/settings';
import { getShiftTemplates } from '../api/shiftTemplates';
import WeekView from '../components/schedule/WeekView';
import { getWeekDays, toISO } from '../components/schedule/weekDays';
import MonthView from '../components/schedule/MonthView';
import ShiftModal from '../components/schedule/ShiftModal';
import MeetingModal from '../components/schedule/MeetingModal';
import TemplatePalette from '../components/schedule/TemplatePalette';
import PhoneCalendar from '../components/schedule/PhoneCalendar';
import AssignTemplateModal from '../components/schedule/AssignTemplateModal';
import WeekTemplatesMenu from '../components/schedule/WeekTemplatesMenu';
import ApplyWeekTemplateModal from '../components/schedule/ApplyWeekTemplateModal';
import AiPlanningModal from '../components/schedule/AiPlanningModal';
import SchedulePdfModal, { DownloadIcon } from '../components/schedule/SchedulePdfModal';
import SaveWeekTemplateModal from '../components/schedule/SaveWeekTemplateModal';
import ClearWeekModal from '../components/schedule/ClearWeekModal';
import { getWeekTemplates, applyWeekTemplate } from '../api/weekTemplates';
import { countText } from '../components/schedule/weekTemplateUtils';
import { useNavigate } from 'react-router-dom';
import ScheduleTopbarButtons from '../components/schedule/ScheduleTopbarButtons';
import PhoneScheduleBar from '../components/schedule/PhoneScheduleBar';
import EmployeeMultiSelect from '../components/EmployeeMultiSelect';
import useMediaQuery, { PHONE_QUERY } from '../utils/useMediaQuery';
import PageHeader from '../components/PageHeader';
import { weekLabel } from '../utils/weekLabel';
import { useCompanySites } from '../hooks/useCompanySites';
import SiteTabs from '../components/SiteTabs';
import Select from '../components/Select';
import { isClosedDay } from '../utils/openDays';
import { holidayRulesFrom, holidayRulesForSite } from '../utils/holidays';

const getMondayOfWeek = (date = new Date()) => {
  const d   = new Date(date);
  const dow = d.getDay() === 0 ? 6 : d.getDay() - 1;
  d.setDate(d.getDate() - dow);
  d.setHours(0, 0, 0, 0);
  return d;
};

// Employés affichés : ceux choisis dans le menu, ou tout le monde
const displayedEmployeesFor = (employees, ids) => (ids.length > 0
  ? employees.filter(e => ids.includes(e.id))
  : employees);

// Multi-magasins (5 déc. 2026) : onglet du planning retenu d'une visite à l'autre
const SITE_TAB_KEY = 'orgaly_planning_magasin';
const isWork = (s) => (s.type || 'travail') === 'travail';

const MONTH_NAMES = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

export default function AdminSchedule() {
  const { token, managedSite } = useAuth();
  // Responsable d'un magasin (5 déc. 2026) : son magasin seulement, sans IA,
  // réunions, ordre des lignes ni réglages (réservés au gérant)
  const manager = Boolean(managedSite);

  const [view,        setView]        = useState('week');
  // Téléphone : Semaine (comme sur ordinateur, horaires types à glisser au
  // doigt) ou Mois (calendrier façon agenda) ; avant le 11 nov. 2026, le
  // gérant n'avait que le mois sur téléphone.
  const isPhone   = useMediaQuery(PHONE_QUERY);
  const shownView = view;
  const [monday,      setMonday]      = useState(getMondayOfWeek());
  const [monthDate,   setMonthDate]   = useState(new Date());
  const [employees,   setEmployees]   = useState([]);
  const [templates,   setTemplates]   = useState([]);
  const [shifts,      setShifts]      = useState([]);
  const [meetings,    setMeetings]    = useState([]);
  // Employés affichés (aucun choisi = tout le monde)
  const [filteredIds, setFilteredIds] = useState([]);
  // Téléphone : choix des employés caché derrière l'entonnoir de la barre du haut
  const [filterOpen, setFilterOpen] = useState(false);
  const [loading,     setLoading]     = useState(true);
  const [modal,       setModal]       = useState(null);
  const [meetingModal, setMeetingModal] = useState(null);
  // Réglage de l'entreprise : temps de réunion hors créneau compté comme travail
  const [countMeetings, setCountMeetings] = useState(false);
  // Jours d'ouverture de la boutique (jours fermés grisés)
  const [openDays, setOpenDays] = useState(null);
  // Jours fériés : lundi de Pentecôte travaillé (journée de solidarité),
  // fériés où la boutique est ouverte (les autres sont fermés)
  const [holidayRules, setHolidayRules] = useState(false);
  // Semaines types (11 nov. 2026) : liste, fenêtre ouverte
  // ({ kind: 'apply', source: 'previous' | id } ou { kind: 'save' }), message
  const navigate = useNavigate();
  const [weekTemplates, setWeekTemplates] = useState([]);
  const [weekModal, setWeekModal] = useState(null);
  const [weekNotice, setWeekNotice] = useState('');
  // Après « Vider cette semaine » : ce qui a été effacé, pour « Annuler »
  const [weekUndo, setWeekUndo] = useState(null);
  // Planning généré par IA (11 nov. 2026) : fenêtre ouverte, message après application
  const [aiOpen, setAiOpen] = useState(false);
  const [aiNotice, setAiNotice] = useState('');
  // Bouton seulement pour les entreprises qui ont accès à l'IA (démo, SAS LLDB au départ)
  const [aiEnabled, setAiEnabled] = useState(false);
  // PDF du planning d'un mois (2 déc. 2026) : toutes les entreprises, sur
  // ordinateur seulement
  const [pdfOpen, setPdfOpen] = useState(false);

  // ── Magasins (5 déc. 2026) ──
  // Un onglet par magasin, plus « Tous », dès que l'entreprise en a deux.
  // Dans l'onglet d'un magasin : ses salariés, plus ceux qui y ont un
  // créneau ou qu'on vient d'ajouter en renfort ; leurs créneaux dans un
  // autre magasin sont grisés ; les totaux restent tous magasins compris.
  const companySites = useCompanySites(token);
  const mainSiteId = companySites?.find((s) => s.is_main)?.id ?? null;
  const [siteTab, setSiteTab] = useState(() => {
    try { return localStorage.getItem(SITE_TAB_KEY) || ''; } catch { return ''; }
  });
  // Renforts ajoutés à la main (sans créneau ici pour l'instant)
  const [addedIds, setAddedIds] = useState([]);

  useEffect(() => {
    getWeekTemplates(token).then(setWeekTemplates).catch(console.error);
  }, [token]);
  // Le message concerne la semaine affichée : il disparaît quand on en change
  useEffect(() => { setWeekNotice(''); setWeekUndo(null); }, [monday]);

  const undoClear = async () => {
    const undo = weekUndo;
    setWeekUndo(null);
    try {
      const r = await applyWeekTemplate({ weekStart: undo.weekStart, mode: 'empty', slots: undo.slots, ...(undo.siteId ? { siteId: undo.siteId } : {}) }, token);
      setWeekNotice(`Semaine remise comme avant (${r.added} case${r.added > 1 ? 's' : ''}).`);
      loadShifts();
    } catch (err) {
      setWeekNotice(`Impossible d'annuler : ${err.message}`);
    }
  };

  useEffect(() => {
    getPlanningPeople(token).then(setEmployees).catch(console.error);
    getSettings(token).then((s) => {
      setCountMeetings(Boolean(s.meetings_count_as_work));
      setOpenDays(s.open_days);
      setHolidayRules(holidayRulesFrom(s));
      setAiEnabled(Boolean(s.ai_planning_enabled));
    }).catch(console.error);
    getShiftTemplates(token).then(setTemplates).catch(console.error);
  }, [token]);

  const getDateRange = useCallback(() => {
    if (shownView === 'week') {
      const days = getWeekDays(monday);
      return { start: toISO(days[0]), end: toISO(days[6]) };
    }
    const y = monthDate.getFullYear();
    const m = monthDate.getMonth();
    return {
      start: toISO(new Date(y, m, 1)),
      end:   toISO(new Date(y, m + 1, 0)),
    };
  }, [shownView, monday, monthDate]);

  // Tous les créneaux de la période : le filtre par employé se fait à
  // l'affichage, pour pouvoir en choisir plusieurs.
  const loadShifts = useCallback(async () => {
    setLoading(true);
    try {
      const { start, end } = getDateRange();
      const [data, meets] = await Promise.all([
        getAdminSchedule(start, end, null, token),
        getMeetings(start, end, token),
      ]);
      setShifts(data);
      setMeetings(meets);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [getDateRange, token]);

  useEffect(() => { loadShifts(); }, [loadShifts]);

  const prevWeek  = () => setMonday(d => { const n = new Date(d); n.setDate(n.getDate()-7); return n; });
  const nextWeek  = () => setMonday(d => { const n = new Date(d); n.setDate(n.getDate()+7); return n; });
  const prevMonth = () => setMonthDate(d => new Date(d.getFullYear(), d.getMonth()-1, 1));
  const nextMonth = () => setMonthDate(d => new Date(d.getFullYear(), d.getMonth()+1, 1));

  const handleDelete = async (shift) => {
    if (!confirm('Supprimer ce créneau ?')) return;
    try {
      await deleteShift(shift.id, token);
      setShifts(prev => prev.filter(s => s.id !== shift.id));
    } catch (err) {
      alert(err.message);
    }
  };

  // Un créneau enregistré remplace celui du même employé le même jour.
  // Le serveur ne renvoie pas le nom de l'employé : on le reprend de la
  // liste (sinon « undefined undefined » dans le détail du jour).
  const handleSaved = (raw) => {
    const emp = employees.find(e => e.id === raw.user_id);
    const saved = raw.first_name || !emp
      ? raw
      : { ...raw, first_name: emp.first_name, last_name: emp.last_name };
    setShifts(prev => [
      ...prev.filter(s => s.id !== saved.id
        && !(s.user_id === saved.user_id && s.date?.slice(0, 10) === saved.date?.slice(0, 10))),
      saved,
    ]);
  };

  const handleMeetingSaved = (saved) => {
    setMeetings(prev => [...prev.filter(m => m.id !== saved.id), saved]);
  };

  const handleMeetingDeleted = (id) => {
    setMeetings(prev => prev.filter(m => m.id !== id));
  };

  // Glisser-déposer une ligne employé pour la remonter/descendre dans le
  // planning : déplace l'id glissé juste à la position de l'id cible dans
  // la liste complète (indépendamment du filtre affiché), affiche aussitôt
  // le nouvel ordre, puis l'enregistre ; annule l'affichage si ça échoue.
  const handleReorder = async (draggedId, targetId) => {
    const from = employees.findIndex(e => e.id === draggedId);
    const to   = employees.findIndex(e => e.id === targetId);
    if (from === -1 || to === -1) return;

    const previous = employees;
    const next = [...employees];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setEmployees(next);

    try {
      await updateEmployeeOrder(next.map(e => e.id), token);
    } catch (err) {
      setEmployees(previous);
      alert(err.message);
    }
  };

  // Onglet affiché : un magasin (par défaut le principal) ou 'all'
  const activeTab = !companySites ? null
    : manager && companySites.some((s) => s.id === managedSite.id) ? managedSite.id
    : siteTab === 'all' ? 'all'
    : companySites.some((s) => s.id === siteTab) ? siteTab : mainSiteId;
  const currentSite = activeTab && activeTab !== 'all' ? companySites.find((s) => s.id === activeTab) : null;
  const chooseTab = (id) => {
    setSiteTab(id);
    setAddedIds([]);
    setFilteredIds([]);
    try { localStorage.setItem(SITE_TAB_KEY, id); } catch { /* stockage indisponible */ }
  };
  const siteById = new Map((companySites ?? []).map((s) => [s.id, s]));
  const siteOfShift = (s) => s.site_id ?? mainSiteId;
  const homeOf = (e) => e.site_id ?? mainSiteId;

  let viewEmployees = employees;
  let viewShifts = shifts;
  let renfortChoices = [];
  if (currentSite) {
    const here = currentSite.id;
    const workingHere = new Set(shifts.filter((s) => isWork(s) && siteOfShift(s) === here).map((s) => s.user_id));
    viewEmployees = employees
      .filter((e) => homeOf(e) === here || workingHere.has(e.id) || addedIds.includes(e.id))
      .map((e) => (homeOf(e) === here ? e : { ...e, fromSite: siteById.get(homeOf(e)) }));
    viewShifts = shifts.map((s) => (isWork(s) && siteOfShift(s) !== here
      ? { ...s, away: siteById.get(siteOfShift(s)) ?? { name: 'un autre magasin' } }
      : s));
    // Renfort : les salariés actifs des autres magasins, ceux prévus pour ici d'abord
    const shown = new Set(viewEmployees.map((e) => e.id));
    const planned = (e) => (e.backup_site_ids ?? []).includes(here);
    renfortChoices = employees
      .filter((e) => e.is_active !== false && e.role !== 'admin' && !shown.has(e.id))
      .sort((a, b) => Number(planned(b)) - Number(planned(a)));
  }
  // Salariés proposés dans « Nouveau créneau » : onglet d'un magasin = ses
  // salariés et les renforts prévus pour lui ; sinon tout le monde
  const shiftEmployees = currentSite
    ? [...viewEmployees, ...renfortChoices.filter((e) => (e.backup_site_ids ?? []).includes(currentSite.id))]
    : employees;
  // Onglet « Tous » : chaque créneau de travail porte la pastille de son magasin
  if (companySites && !currentSite) {
    viewShifts = shifts.map((s) => (isWork(s) ? { ...s, siteMark: siteById.get(siteOfShift(s)) } : s));
  }
  // Mois : les créneaux du magasin seulement (plus les congés et repos de ses salariés)
  const viewIds = new Set(viewEmployees.map((e) => e.id));
  const monthShifts = currentSite
    ? viewShifts.filter((s) => !s.away && (isWork(s) || viewIds.has(s.user_id)))
    : shifts;
  // Onglet « Tous » : un jour n'est fermé que si tous les magasins le sont ;
  // un créneau est signalé « Jour fermé » selon les jours de son magasin
  const allOpenDays = companySites && [0, 1, 2, 3, 4, 5, 6]
    .map((i) => (companySites.some((s) => (s.open_days ?? openDays ?? '')[i] === '1') ? '1' : '0')).join('');
  const viewOpenDays = currentSite?.open_days ?? allOpenDays ?? openDays;
  // Jours fériés ouverts ou fermés : ceux du magasin affiché (Tous : le principal)
  const viewHolidayRules = holidayRulesForSite(holidayRules, currentSite?.id ?? null);

  // Semaines types, copie et « Vider » par magasin (mêmes règles que le serveur) :
  // une case de travail appartient au magasin de son créneau, un repos à
  // celui du salarié.
  // (objet stable d'un affichage à l'autre : les fenêtres s'en servent dans leurs effets)
  const weekSite = useMemo(() => {
    if (!companySites) return null;
    const main = companySites.find((x) => x.is_main)?.id ?? null;
    const ids = new Set(companySites.map((x) => x.id));
    const homeById = new Map(employees.map((e) => [e.id, e.site_id ?? main]));
    const shiftSite = (s) => s.site_id ?? main;
    const siteOfCell = (s) => (isWork(s) ? shiftSite(s) : homeById.get(s.user_id) ?? main);
    return {
      id: currentSite?.id ?? null,
      siteOfShift: siteOfCell,
      keepShift: currentSite ? (s) => siteOfCell(s) === currentSite.id : null,
      slotSite: (slot) => (slot.siteId && ids.has(slot.siteId) ? slot.siteId : homeById.get(slot.userId) ?? main),
      shiftSite,
    };
  }, [companySites, currentSite, employees]);
  // Onglet d'un magasin : ses semaines types et celles de « Tous » ; on
  // n'enregistre (ou ne remplace) que celles de l'onglet affiché
  const tabWeekTemplates = currentSite
    ? weekTemplates.filter((t) => !t.site_id || t.site_id === currentSite.id)
    : weekTemplates;
  const ownWeekTemplates = companySites
    ? weekTemplates.filter((t) => (t.site_id ?? null) === (currentSite?.id ?? null))
    : weekTemplates;
  const shiftOnClosedDay = companySites && !currentSite
    ? (s, date) => isClosedDay(date, siteById.get(siteOfShift(s))?.open_days ?? openDays)
    : null;
  const siteId = currentSite?.id ?? null;

  // Dépose d'un horaire type sur une case du planning : crée le créneau
  // directement avec les horaires du modèle, sans passer par la fenêtre de
  // création (choix du client — la rapidité prime sur la confirmation).
  const applyTemplate = async (userId, date, template) => {
    // "Repos" glissé : jour entier non travaillé (mêmes bornes qu'un congé)
    if (template.kind === 'repos') {
      handleSaved(await createShift(
        { userId, date, startTime: '00:00', endTime: '23:59', breaks: [], type: 'repos', ...(siteId ? { siteId: siteId } : {}) },
        token
      ));
      return;
    }
    const breaks = template.break_start
      ? [{ start_time: template.break_start, end_time: template.break_end, label: 'Pause' }]
      : [];
    handleSaved(await createShift(
      { userId, date, startTime: template.start_time, endTime: template.end_time, breaks, type: 'travail', ...(siteId ? { siteId: siteId } : {}) },
      token
    ));
  };

  const handleTemplateDrop = async (userId, date, template) => {
    try {
      await applyTemplate(userId, date, template);
    } catch (err) {
      alert(err.message);
    }
  };

  // Mois : horaire type lâché sur un jour (11 nov. 2026). Un seul salarié
  // affiché (menu des employés) et libre ce jour-là : appliqué directement ;
  // sinon, fenêtre « À quels salariés ? ».
  const [assign, setAssign] = useState(null);
  const assignPeople = displayedEmployeesFor(viewEmployees, filteredIds).filter(e => e.is_active !== false);
  const handleDayDrop = (date, template) => {
    const busy = (id) => shifts.some(s => s.user_id === id && s.date?.slice(0, 10) === date);
    if (filteredIds.length === 1 && assignPeople.length === 1 && !busy(assignPeople[0].id)) {
      handleTemplateDrop(assignPeople[0].id, date, template);
      return;
    }
    setAssign({ date, template });
  };
  // Un employé visé (semaine) : créneau direct ; seulement un jour (mois) : on demande
  const handleAnyDrop = (userId, date, template) => (userId
    ? handleTemplateDrop(userId, date, template)
    : handleDayDrop(date, template));
  // Fenêtre : un créneau par salarié coché ; renvoie ceux qui ont échoué
  const applyToMany = async (ids) => {
    const failed = [];
    for (const id of ids) {
      try {
        await applyTemplate(id, assign.date, assign.template);
      } catch (err) {
        const emp = employees.find(e => e.id === id);
        failed.push({ id, message: `${emp ? `${emp.first_name} ${emp.last_name}` : 'Un salarié'} : ${err.message}` });
      }
    }
    return failed;
  };

  const weekDays = getWeekDays(monday);
  const range = getDateRange();

  const displayedEmployees = displayedEmployeesFor(viewEmployees, filteredIds);

  // Date proposée pour une nouvelle réunion : aujourd'hui s'il est affiché
  const defaultMeetingDate = () => {
    const today = toISO(new Date());
    return today >= range.start && today <= range.end ? today : range.start;
  };

  return (
    <div className="page page--wide">
      <PageHeader
        title={manager ? `Planning de ${managedSite.name}` : 'Planning'}
        titleAside={companySites && !manager && <SiteTabs sites={companySites} active={activeTab} onChange={chooseTab} />}
        actions={isPhone ? null : (
          <>
            {/* IA : toute l'entreprise avec un seul magasin ; à partir de deux,
                magasin par magasin (onglet du magasin ; le responsable pour le
                sien, décision de Cédric du 5 déc. 2026) */}
            {aiEnabled && (!companySites || currentSite) && (
              <button className="btn-secondary" onClick={() => { setAiNotice(''); setAiOpen(true); }}>
                <span className="ai-spark" aria-hidden="true">✦</span> Générer avec l'IA
              </button>
            )}
            {/* Libellé court « PDF » (choix de Cédric, 2 déc. 2026) */}
            <button className="btn-secondary" onClick={() => setPdfOpen(true)} title="Télécharger le planning d'un mois en PDF">
              <DownloadIcon />PDF
            </button>
            {/* « + Réunion » rangé dans « Nouveau créneau » (onglet Réunion,
                refonte du style, lot 2, choix de Cédric du 7 déc. 2026) */}
            <button className="btn-primary" onClick={() => setModal({})}>+ Nouveau créneau</button>
          </>
        )}
        topbarActions={isPhone ? (
          <ScheduleTopbarButtons
            filterOpen={filterOpen}
            filterActive={filteredIds.length > 0}
            onToggleFilter={() => setFilterOpen((o) => !o)}
            onNewShift={() => setModal({})}
            onNewMeeting={manager ? null : () => setMeetingModal({ date: defaultMeetingDate() })}
          />
        ) : null}
      />

      {isPhone ? (
        // Téléphone (proposition « B », 11 nov. 2026) : une seule ligne
        // ‹ période › + Semaine/Mois, « Aujourd'hui » en petit sous la date ;
        // le choix des employés n'apparaît qu'après l'entonnoir.
        <>
          {filterOpen && (
            <div className="schedule-filter schedule-filter--phone">
              <EmployeeMultiSelect
                employees={viewEmployees}
                value={filteredIds}
                onChange={setFilteredIds}
                allLabel="Tous les employés"
                emptyMeansAll
              />
            </div>
          )}
          <PhoneScheduleBar
            label={shownView === 'week'
              ? weekLabel(weekDays[0], weekDays[6])
              : `${MONTH_NAMES[monthDate.getMonth()]} ${monthDate.getFullYear()}`}
            onPrev={shownView === 'week' ? prevWeek : prevMonth}
            onNext={shownView === 'week' ? nextWeek : nextMonth}
            onToday={() => { setMonday(getMondayOfWeek()); setMonthDate(new Date()); }}
            view={view}
            onView={setView}
          />
        </>
      ) : (
      <div className="schedule-toolbar">
        <div className="schedule-filter">
          <EmployeeMultiSelect
            employees={viewEmployees}
            value={filteredIds}
            onChange={setFilteredIds}
            allLabel="Tous les employés"
            emptyMeansAll
          />
        </div>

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

        <div className="role-toggle">
          <button className={`role-btn ${view==='week'?'active':''}`} onClick={() => setView('week')}>Semaine</button>
          <button className={`role-btn ${view==='month'?'active':''}`} onClick={() => setView('month')}>Mois</button>
        </div>
      </div>
      )}

      {/* En semaine, les horaires types à glisser (déjà en couleur) servent
          de légende, sur téléphone comme sur ordinateur (11 nov. 2026) */}
      {/* Mois : horaires types en version fine, sous la barre d'outils comme
          en semaine (avant, dans la barre : Semaine/Mois passait à la ligne,
          demande de Cédric de les remettre comme en semaine) */}
      {shownView !== 'week' && <TemplatePalette templates={templates} onTouchDrop={handleAnyDrop} compact />}
      {shownView === 'week' && (
        <TemplatePalette templates={templates} onTouchDrop={handleAnyDrop}>
          <WeekTemplatesMenu
            weekTemplates={tabWeekTemplates}
            sites={companySites && !currentSite ? companySites : null}
            onApply={(t) => { setWeekNotice(''); setWeekModal({ kind: 'apply', source: t.id }); }}
            onCopyPrevious={() => { setWeekNotice(''); setWeekModal({ kind: 'apply', source: 'previous' }); }}
            onSave={() => { setWeekNotice(''); setWeekModal({ kind: 'save' }); }}
            onManage={manager ? null : () => navigate('/parametres?rubrique=weeks')}
            onClear={() => { setWeekNotice(''); setWeekUndo(null); setWeekModal({ kind: 'clear' }); }}
          />
        </TemplatePalette>
      )}
      {weekNotice && shownView === 'week' && (
        <p className="settings-notice wt-notice" role="status">
          {weekNotice}
          {weekUndo && <button type="button" className="wt-undo" onClick={undoClear}>Annuler</button>}
        </p>
      )}
      {aiNotice && <p className="settings-notice wt-notice" role="status">{aiNotice}</p>}

      {loading ? (
        <p className="tab-loading">Chargement…</p>
      ) : view === 'month' && isPhone ? (
        <PhoneCalendar openDays={viewOpenDays} holidayRules={viewHolidayRules}
          key={`${monthDate.getFullYear()}-${monthDate.getMonth()}`}
          year={monthDate.getFullYear()}
          month={monthDate.getMonth()}
          shifts={monthShifts}
          meetings={meetings}
          isAdmin
          selectedUserIds={filteredIds}
          onShiftClick={(shift) => setModal({ shift })}
          onShiftDelete={handleDelete}
          onAddShift={(date) => setModal({ date })}
          onMeetingClick={manager ? undefined : (meeting) => setMeetingModal({ meeting })}
          onTemplateDropDay={handleDayDrop}
        />
      ) : view === 'week' ? (
        <>
        <WeekView openDays={viewOpenDays} holidayRules={viewHolidayRules}
          days={weekDays}
          shifts={viewShifts}
          meetings={meetings}
          countMeetings={countMeetings}
          employees={displayedEmployees}
          isAdmin={true}
          onShiftClick={(shift) => setModal({ shift })}
          onShiftDelete={handleDelete}
          onTemplateDrop={handleTemplateDrop}
          onMeetingClick={manager ? undefined : (meeting) => setMeetingModal({ meeting })}
          onReorder={manager ? undefined : handleReorder}
          phone={isPhone}
          shiftOnClosedDay={shiftOnClosedDay}
        />
        {currentSite && renfortChoices.length > 0 && (
          <div className="site-add-person">
            <Select
              value=""
              onChange={(e) => e.target.value && setAddedIds((ids) => [...ids, e.target.value])}
            >
              <option value="">+ Ajouter quelqu'un d'un autre magasin cette semaine</option>
              {renfortChoices.map((e) => (
                <option key={e.id} value={e.id}>
                  {`${e.first_name} ${e.last_name} · ${siteById.get(homeOf(e))?.name ?? ''}`
                    + ((e.backup_site_ids ?? []).includes(currentSite.id) ? ' (renfort prévu)' : '')}
                </option>
              ))}
            </Select>
          </div>
        )}
        </>
      ) : (
        <MonthView openDays={viewOpenDays} holidayRules={viewHolidayRules}
          key={`${monthDate.getFullYear()}-${monthDate.getMonth()}`}
          year={monthDate.getFullYear()}
          month={monthDate.getMonth()}
          shifts={monthShifts}
          meetings={meetings}
          isAdmin={true}
          selectedUserIds={filteredIds}
          onShiftClick={(shift) => setModal({ shift })}
          onShiftDelete={handleDelete}
          onAddShift={(date) => setModal({ date })}
          onMeetingClick={manager ? undefined : (meeting) => setMeetingModal({ meeting })}
          onTemplateDropDay={handleDayDrop}
        />
      )}

      {aiOpen && (
        <AiPlanningModal
          // Mois affiché, ou celui du jeudi de la semaine affichée
          initialMonth={(() => {
            const d = view === 'month' ? monthDate : new Date(weekDays[3]);
            return { year: d.getFullYear(), month: d.getMonth() + 1 };
          })()}
          employees={employees}
          shiftTemplates={templates}
          site={currentSite}
          canEditFiles={!manager}
          onClose={() => setAiOpen(false)}
          onDone={(r, label, period) => {
            setAiOpen(false);
            const done = r.added + r.replaced;
            setAiNotice(`Planning de ${label} : ${done} case${done > 1 ? 's' : ''} enregistrée${done > 1 ? 's' : ''}`
              + (r.replaced ? ` (dont ${r.replaced} remplacée${r.replaced > 1 ? 's' : ''})` : '') + '.');
            setView('month');
            setMonthDate(new Date(period.year, period.month - 1, 1));
            loadShifts();
          }}
        />
      )}

      {pdfOpen && !isPhone && (
        <SchedulePdfModal
          // Mois affiché, ou celui du jeudi de la semaine affichée
          initialMonth={view === 'month' ? monthDate : new Date(weekDays[3])}
          employees={currentSite ? employees.filter((e) => homeOf(e) === currentSite.id) : employees}
          filteredIds={filteredIds}
          openDays={viewOpenDays}
          site={currentSite}
          holidayRules={viewHolidayRules}
          onClose={() => setPdfOpen(false)}
        />
      )}

      {weekModal?.kind === 'apply' && (
        <ApplyWeekTemplateModal
          weekStart={toISO(weekDays[0])}
          initialSource={weekModal.source}
          weekTemplates={tabWeekTemplates}
          shiftTemplates={templates}
          employees={employees}
          shifts={shifts}
          site={weekSite}
          onClose={() => setWeekModal(null)}
          onDone={(r, sourceName) => {
            setWeekModal(null);
            const done = r.added + r.replaced;
            setWeekNotice(`${sourceName} : ${done} case${done > 1 ? 's' : ''} remplie${done > 1 ? 's' : ''}`
              + (r.replaced ? ` (dont ${r.replaced} remplacée${r.replaced > 1 ? 's' : ''})` : '')
              + (r.kept ? `, ${r.kept} déjà remplie${r.kept > 1 ? 's' : ''} gardée${r.kept > 1 ? 's' : ''}` : '')
              + (r.protected ? `, ${r.protected} congé${r.protected > 1 ? 's' : ''} ou absence${r.protected > 1 ? 's' : ''} gardé${r.protected > 1 ? 's' : ''}` : '')
              + (r.elsewhere ? `, ${r.elsewhere} déjà au travail dans un autre magasin` : '')
              + '.');
            loadShifts();
          }}
        />
      )}

      {weekModal?.kind === 'clear' && (
        <ClearWeekModal
          weekStart={toISO(weekDays[0])}
          employees={displayedEmployees}
          allCount={viewEmployees.length}
          shifts={shifts}
          site={weekSite}
          onClose={() => setWeekModal(null)}
          onDone={(r) => {
            setWeekModal(null);
            setWeekNotice(`Semaine vidée : ${r.deleted} case${r.deleted > 1 ? 's' : ''} effacée${r.deleted > 1 ? 's' : ''}.`);
            setWeekUndo(r.slots.length ? { weekStart: toISO(weekDays[0]), slots: r.slots, siteId: currentSite?.id ?? null } : null);
            loadShifts();
          }}
        />
      )}

      {weekModal?.kind === 'save' && (
        <SaveWeekTemplateModal
          weekStart={toISO(weekDays[0])}
          weekTemplates={ownWeekTemplates}
          employees={employees}
          shifts={shifts}
          site={weekSite}
          onClose={() => setWeekModal(null)}
          onSaved={(saved, replaced) => {
            setWeekModal(null);
            setWeekTemplates((prev) => [...prev.filter((t) => t.id !== saved.id), saved]
              .sort((a, b) => a.name.localeCompare(b.name, 'fr')));
            const n = saved.slots.filter((s) => s.type === 'travail').length;
            const r = saved.slots.length - n;
            setWeekNotice(`Semaine type « ${saved.name} » ${replaced ? 'remplacée' : 'enregistrée'} (${countText(n, r)}).`);
          }}
        />
      )}

      {assign && (
        <AssignTemplateModal
          date={assign.date}
          template={assign.template}
          employees={assignPeople}
          shifts={shifts}
          onApply={applyToMany}
          onClose={() => setAssign(null)}
        />
      )}

      {modal !== null && (
        <ShiftModal
          shift={modal.shift}
          date={modal.date}
          userId={modal.userId}
          initialUserIds={modal.userIds}
          employees={shiftEmployees}
          siteId={siteId}
          // Choix du magasin dans la fenêtre (gérant, 2 magasins ou plus)
          sites={manager ? null : companySites}
          mainSiteId={mainSiteId}
          // Onglet « Réunion » : création seulement, pas pour le responsable
          onSwitchToMeeting={manager || modal.shift ? undefined : ({ date, userIds }) => {
            setModal(null);
            setMeetingModal({ date: date || defaultMeetingDate(), participantIds: userIds });
          }}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}

      {meetingModal !== null && (
        <MeetingModal
          meeting={meetingModal.meeting}
          date={meetingModal.date}
          initialParticipantIds={meetingModal.participantIds}
          onSwitchToShift={meetingModal.meeting ? undefined : ({ date, participantIds }) => {
            setMeetingModal(null);
            setModal({ date: date || undefined, userIds: participantIds.filter((id) => shiftEmployees.some((e) => e.id === id)) });
          }}
          employees={employees.filter(e => e.is_active)}
          shifts={shifts}
          range={range}
          countMeetings={countMeetings}
          onClose={() => setMeetingModal(null)}
          onSaved={handleMeetingSaved}
          onDeleted={handleMeetingDeleted}
        />
      )}
    </div>
  );
}
