import { useState, useEffect, useRef, useCallback, Fragment } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSettings, updateSettings } from '../api/settings';
import { changePassword } from '../api/auth';
import { getShiftTemplates, createShiftTemplate, updateShiftTemplate, deleteShiftTemplate } from '../api/shiftTemplates';
import { getWeekTemplates } from '../api/weekTemplates';
import WeekTemplatesManager from '../components/schedule/WeekTemplatesManager';
import { getPresenceRules } from '../api/presenceRules';
import PresenceRulesManager from '../components/schedule/PresenceRulesManager';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Select from '../components/Select';
import {
  COMMON_AGREEMENTS, NO_AGREEMENT_IDCC, agreementChoice, agreementSummary,
} from '../utils/collectiveAgreements';
import PasswordInput from '../components/PasswordInput';
import { DEFAULT_OPEN_DAYS, OPEN_DAY_LABELS } from '../utils/openDays';
import { HOLIDAYS, holidayDatesOf, resolveOpenHolidays } from '../utils/holidays';
import { SHIFT_PALETTE, NEUTRAL_SHIFT_COLOR } from '../components/schedule/shiftColor';
import { DEFAULT_PRIMARY_COLOR, normalizePrimaryColor } from '../utils/brandColor';
import CalendarLinkModal, { CalendarIcon } from '../components/CalendarLinkModal';
import { getSites } from '../api/sites';
import { getEmployees } from '../api/employees';
import SitesManager from '../components/SitesManager';
import ClockSettings from '../components/ClockSettings';
import { clockSummary } from '../utils/clockSettings';
import { getClockSettings } from '../api/clock';
import { getRecapSettings } from '../api/recap';
import AccountantSettings from '../components/recap/AccountantSettings';
import { reminderLabel } from '../components/recap/recapFormat';

const EMPTY_PASSWORD_FORM = { currentPassword: '', newPassword: '', confirmPassword: '' };
// color vide = couleur libre attribuée automatiquement par le serveur
const EMPTY_TEMPLATE_FORM = { name: '', startTime: '', endTime: '', breakStart: '', breakEnd: '', color: '' };
const formatTime = (t) => t ? t.slice(0, 5) : '';
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
// Règles par défaut du Code du travail (le serveur refuse moins favorable
// que les minimums légaux) : s'en écarter n'est légitime qu'avec une
// convention collective ou un accord d'entreprise.
const LEGAL_DEFAULTS = {
  leaveAccrualPerMonth:        2.08,
  overtimeTier1Rate:           1.25,
  overtimeTier2Rate:           1.5,
  overtimeTier2ThresholdHours: 43,
};

// "1.25" → "+25 %", "2.5" → "2,5"
const ratePercent = (rate) => `+${Math.round((Number(rate) - 1) * 100)} %`;
const frNumber = (n) => String(Number(n)).replace('.', ',');

const toForm = (data) => ({
  defaultWeeklyHours:          data.default_weekly_hours,
  leaveAccrualPerMonth:        data.leave_accrual_per_month,
  overtimeTier1Rate:           data.overtime_tier1_rate,
  overtimeTier2Rate:           data.overtime_tier2_rate,
  overtimeTier2ThresholdHours: data.overtime_tier2_threshold_hours,
  primaryColor:                normalizePrimaryColor(data.primary_color),
  managerInSchedule:           Boolean(data.manager_in_schedule),
  // Poste du gérant connecté (vide = « Gérant ») : compte pour les règles de présence
  managerJobTitle:             data.manager_job_title ?? '',
  meetingsCountAsWork:         Boolean(data.meetings_count_as_work),
  teamScheduleVisible:         Boolean(data.team_schedule_visible),
  openDays:                    data.open_days || DEFAULT_OPEN_DAYS,
  pentecostMondayWorked:       Boolean(data.pentecost_monday_worked),
  // Jours fériés ouverts, par magasin (null = principal) et par année
  // (17 déc. 2026) : [{ siteId, year, openHolidays }] ; les autres sont fermés
  holidaySettings:             data.holiday_settings ?? [],
  mainSiteId:                  data.main_site_id ?? null,
  idcc:                        data.idcc ?? '',
  collectiveAgreement:         data.collective_agreement ?? '',
  // Choix du menu : '' (non renseignée), un IDCC de la liste, 9999 (aucune) ou 'other'
  agreementChoice:             agreementChoice(data.idcc),
  // Accès au planning généré par IA (lecture seule : réglé par Orgaly)
  aiPlanningEnabled:           Boolean(data.ai_planning_enabled),
  // Plusieurs magasins (lecture seule : activé par Orgaly, 5 déc. 2026)
  multiSiteEnabled:            Boolean(data.multi_site_enabled),
  // Pointage par QR code (lecture seule : activé par Orgaly, 6 déc. 2026)
  qrClockEnabled:              Boolean(data.qr_clock_enabled),
});

// "1111110" → "Lun → Sam" ; jours non consécutifs : "Lun, Mer, Sam"
const openDaysSummary = (openDays) => {
  const idx = [...openDays].map((c, i) => (c === '1' ? i : -1)).filter((i) => i >= 0);
  const consecutive = idx.every((v, k) => k === 0 || v === idx[k - 1] + 1);
  if (idx.length > 2 && consecutive) return `${OPEN_DAY_LABELS[idx[0]]} → ${OPEN_DAY_LABELS[idx[idx.length - 1]]}`;
  return idx.map((i) => OPEN_DAY_LABELS[i]).join(', ');
};

// Résumé des jours fériés de l'année (magasin principal) :
// « Jours fériés 2026 : tous fermés », « Jours fériés 2026 : 8 ouverts, 3 fermés »
const holidaysSummary = (rows = [], mainSiteId = null) => {
  const year = new Date().getFullYear();
  const { keys } = resolveOpenHolidays(rows, null, year, mainSiteId);
  const open = HOLIDAYS.filter((h) => keys.includes(h.key)).length;
  const bySite = rows.some((r) => r.siteId && r.siteId !== mainSiteId) ? ' (réglés par magasin)' : '';
  if (open === 0) return `Jours fériés ${year} : tous fermés${bySite}`;
  if (open === HOLIDAYS.length) return `Jours fériés ${year} : tous ouverts${bySite}`;
  return `Jours fériés ${year} : ${open} ouvert${open > 1 ? 's' : ''}, ${HOLIDAYS.length - open} fermé${HOLIDAYS.length - open > 1 ? 's' : ''}${bySite}`;
};

// « lundi 6 avril », « vendredi 1er mai »
const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const holidayDateLabel = (dateStr) => {
  const d = new Date(`${dateStr}T12:00:00`);
  return `${DAY_NAMES[d.getDay()]} ${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
};

const icon = {
  width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};

const SECTIONS = {
  legal: {
    title: 'Politique légale',
    icon: (
      <svg {...icon}>
        <path d="M12 3v18M7 21h10" />
        <path d="M5 7h14M5 7l-2.5 6a3 3 0 0 0 5 0L5 7zM19 7l-2.5 6a3 3 0 0 0 5 0L19 7z" />
      </svg>
    ),
  },
  brand: {
    title: 'Personnalisation',
    icon: (
      <svg {...icon}>
        <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" />
        <circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7.5" r="1" /><circle cx="15" cy="7.5" r="1" />
      </svg>
    ),
  },
  planning: {
    title: 'Planning',
    icon: (
      <svg {...icon}>
        <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
        <path d="M8 3v3M16 3v3M3.5 9.5h17" />
        <circle cx="12" cy="15" r="2.2" />
      </svg>
    ),
  },
  // Multi-magasins (5 déc. 2026) : tuile visible seulement quand Orgaly a
  // activé la fonction pour l'entreprise
  sites: {
    title: 'Magasins',
    icon: (
      <svg {...icon}>
        <path d="M4 9.5V20h16V9.5" />
        <path d="M3 9.5 5 4h14l2 5.5a2.5 2.5 0 0 1-4.5 1.5 2.5 2.5 0 0 1-4.5 0 2.5 2.5 0 0 1-4.5 0A2.5 2.5 0 0 1 3 9.5z" />
        <path d="M10 20v-5h4v5" />
      </svg>
    ),
  },
  // Pointage par QR code (6 déc. 2026) : tuile visible seulement quand
  // Orgaly a activé la fonction pour l'entreprise
  clock: {
    title: 'Pointage',
    icon: (
      <svg {...icon}>
        <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" />
        <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" />
        <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" />
        <path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 18.5v2M20.5 14v2" />
      </svg>
    ),
  },
  // Récap de paie (6 déc. 2026) : à qui l'envoyer, et rappel mensuel
  accountant: {
    title: 'Expert-comptable',
    icon: (
      <svg {...icon}>
        <rect x="4.5" y="3.5" width="15" height="17" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    ),
  },
  security: {
    title: 'Sécurité',
    icon: (
      <svg {...icon}>
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      </svg>
    ),
  },
};

// Onglets de la fenêtre Planning (11 nov. 2026, demande de Cédric : tout ce
// qui touche au planning réuni au même endroit). Les quatre premiers sont des
// réglages enregistrés avec « Enregistrer » ; les trois derniers s'enregistrent
// au fur et à mesure.
const PLANNING_TABS = [
  {
    id: 'open',
    label: 'Jours d\'ouverture',
    icon: <svg {...icon}><rect x="3.5" y="4.5" width="17" height="16" rx="2" /><path d="M8 3v3M16 3v3M3.5 9.5h17M8 14h2M14 14h2" /></svg>,
  },
  {
    id: 'holidays',
    label: 'Jours fériés',
    icon: <svg {...icon}><rect x="3.5" y="4.5" width="17" height="16" rx="2" /><path d="M8 3v3M16 3v3M3.5 9.5h17" /><path d="M12 12.2l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" /></svg>,
  },
  {
    id: 'manager',
    label: 'Gérant dans le planning',
    icon: <svg {...icon}><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>,
  },
  {
    id: 'meetings',
    label: 'Réunions',
    icon: <svg {...icon}><circle cx="8" cy="9" r="2.8" /><circle cx="16" cy="9" r="2.8" /><path d="M3 19a5 5 0 0 1 10 0M11 19a5 5 0 0 1 10 0" /></svg>,
  },
  {
    id: 'team',
    label: 'Planning de l\'équipe',
    icon: <svg {...icon}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>,
  },
  {
    id: 'templates',
    label: 'Horaires types',
    icon: <svg {...icon}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
  },
  {
    id: 'weeks',
    label: 'Semaines types',
    icon: (
      <svg {...icon}>
        <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
        <path d="M3 9.5h18M8 3v3M16 3v3M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2" />
      </svg>
    ),
  },
  {
    id: 'presence',
    label: 'Règles de présence',
    icon: <svg {...icon}><circle cx="9" cy="8" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><path d="M15.5 12.5l2 2 3.5-4" /></svg>,
  },
];
const PLANNING_FORM_TABS = ['open', 'holidays', 'manager', 'meetings', 'team'];
// Anciens liens (?rubrique=weeks…) : ouvrent l'onglet correspondant du Planning
const PLANNING_TAB_IDS = PLANNING_TABS.map((t) => t.id);

// Fenêtre d'une rubrique : se ferme avec Échap, la croix ou un clic à côté.
// Sur téléphone elle occupe tout l'écran (voir .settings-window dans le CSS).
function SettingsWindow({ id, wide = false, tabs = false, onClose, children }) {
  const ref = useRef(null);
  // onClose change à chaque rendu : on garde la dernière version sans
  // relancer l'effet (qui redonnerait le focus au premier champ).
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.querySelector('input, select, textarea, button:not(.settings-window-close)')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="modal-overlay settings-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={ref}
        className={`modal modal-b settings-window${wide ? ' settings-window--wide' : ''}${tabs ? ' settings-window--tabs' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`settings-${id}-title`}
      >
        <div className="settings-window-head">
          <span className="settings-window-icon">{SECTIONS[id].icon}</span>
          <h3 id={`settings-${id}-title`}>{SECTIONS[id].title}</h3>
          <button type="button" className="settings-window-close" onClick={onClose} aria-label="Fermer">
            <svg {...icon} width="18" height="18"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Settings() {
  const { token, user, login } = useAuth();

  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // Fenêtre « Mon planning dans mon agenda » (gérant dans le planning)
  const [calendarOpen, setCalendarOpen] = useState(false);
  // Rubrique dont la fenêtre est ouverte : 'legal', 'brand', 'planning', 'security' ou null.
  // ?rubrique=planning (ou un onglet du Planning : ?rubrique=weeks, lien « Gérer les
  // semaines types » du planning) l'ouvre d'emblée.
  const [searchParams] = useSearchParams();
  const rubrique = searchParams.get('rubrique');
  const [openSection, setOpenSection] = useState(() => {
    if (PLANNING_TAB_IDS.includes(rubrique)) return 'planning';
    return rubrique && SECTIONS[rubrique] ? rubrique : null;
  });
  // Onglet ouvert dans la fenêtre Planning
  const [planningTab, setPlanningTab] = useState(() => (PLANNING_TAB_IDS.includes(rubrique) ? rubrique : 'open'));
  // Jours fériés : magasin (null = principal) et année affichés
  const [holidaySite, setHolidaySite] = useState(null);
  const [holidayYear, setHolidayYear] = useState(() => new Date().getFullYear());
  // Semaines types (11 nov. 2026)
  const [weekTemplates, setWeekTemplates] = useState([]);
  // Règles de présence par poste (11 nov. 2026) et postes remplis dans les fiches
  const [presence, setPresence] = useState({ rules: [], jobTitles: [], loaded: false });
  // Derniers paramètres enregistrés : rétablis si on ferme une fenêtre sans enregistrer
  const savedRef = useRef(null);
  // Magasins ({ enabled, colors, sites }) et salariés actifs, pour la fenêtre Magasins
  const [sitesData, setSitesData] = useState(null);
  // Pointage par QR code : affiches des magasins et alertes
  const [clockData, setClockData] = useState(null);
  const [siteEmployees, setSiteEmployees] = useState([]);
  // Expert-comptable (récap de paie)
  const [accountant, setAccountant] = useState(null);

  const [pwForm, setPwForm] = useState(EMPTY_PASSWORD_FORM);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');

  const [templates,     setTemplates]     = useState([]);
  const [templateForm,  setTemplateForm]  = useState(EMPTY_TEMPLATE_FORM);
  const [editingTplId,  setEditingTplId]  = useState(null);
  const [tplSaving,     setTplSaving]     = useState(false);
  const [tplError,      setTplError]      = useState('');

  useEffect(() => {
    getSettings(token).then((data) => {
      savedRef.current = toForm(data);
      setForm(toForm(data));
    }).catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  const loadTemplates = useCallback(
    () => getShiftTemplates(token).then(setTemplates).catch((err) => setTplError(err.message)),
    [token]
  );

  useEffect(() => { loadTemplates(); }, [loadTemplates]);
  useEffect(() => { getWeekTemplates(token).then(setWeekTemplates).catch(console.error); }, [token]);
  useEffect(() => { getRecapSettings(token).then(setAccountant).catch(console.error); }, [token]);
  useEffect(() => {
    getPresenceRules(token).then((data) => setPresence({ ...data, loaded: true })).catch(console.error);
  }, [token]);
  // Magasins : chargés seulement si la fonction est activée pour l'entreprise
  const multiSite = Boolean(form?.multiSiteEnabled);
  useEffect(() => {
    if (!multiSite) return;
    getSites(token).then(setSitesData).catch(console.error);
    getEmployees(token).then((list) => setSiteEmployees(list.filter((e) => e.is_active))).catch(console.error);
  }, [token, multiSite]);

  // Pointage par QR code : chargé seulement si la fonction est activée
  const qrClock = Boolean(form?.qrClockEnabled);
  useEffect(() => {
    if (!qrClock) return;
    getClockSettings(token).then(setClockData).catch(console.error);
  }, [token, qrClock]);

  // Magasins modifiés : les jours d'ouverture du magasin principal sont ceux
  // de l'entreprise (onglet Planning → Jours d'ouverture)
  const handleSitesChange = (next) => {
    setSitesData(next);
    const mainDays = next.sites.find((s) => s.is_main)?.open_days;
    if (mainDays && savedRef.current) {
      savedRef.current = { ...savedRef.current, openDays: mainDays };
      setForm((f) => ({ ...f, openDays: mainDays }));
    }
  };

  // Aperçu en direct de la couleur principale : appliquée au site pendant le
  // choix, mais annulée en quittant la page si elle n'a pas été enregistrée.
  const previewColor = form?.primaryColor;
  useEffect(() => {
    if (!HEX_COLOR.test(previewColor ?? '')) return;
    document.documentElement.style.setProperty('--primary', previewColor);
  }, [previewColor]);

  useEffect(() => () => {
    document.documentElement.style.setProperty('--primary', savedRef.current?.primaryColor ?? DEFAULT_PRIMARY_COLOR);
  }, []);

  // Téléphone : la barre d'onglets défile de côté ; on y amène l'onglet ouvert
  useEffect(() => {
    if (openSection !== 'planning' || loading) return;
    document.querySelector('.settings-tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [openSection, planningTab, loading]);

  const openWindow = (id) => {
    setNotice('');
    setError('');
    if (id === 'planning') setPlanningTab('open');
    setOpenSection(id);
  };

  // Fermer sans enregistrer : on revient aux valeurs enregistrées
  const closeWindow = () => {
    if (savedRef.current) setForm(savedRef.current);
    setOpenSection(null);
    setError('');
    setPwError('');
    setPwForm(EMPTY_PASSWORD_FORM);
    setEditingTplId(null);
    setTplError('');
  };

  const openNewTemplate = () => { setTemplateForm(EMPTY_TEMPLATE_FORM); setEditingTplId('new'); setTplError(''); };

  const openEditTemplate = (t) => {
    setTemplateForm({
      name: t.name,
      startTime: formatTime(t.start_time),
      endTime: formatTime(t.end_time),
      breakStart: formatTime(t.break_start),
      breakEnd: formatTime(t.break_end),
      color: t.color ?? '',
    });
    setEditingTplId(t.id);
    setTplError('');
  };

  const handleTemplateSubmit = async (e) => {
    e.preventDefault();
    setTplSaving(true);
    setTplError('');
    try {
      const payload = {
        name: templateForm.name,
        startTime: templateForm.startTime,
        endTime: templateForm.endTime,
        breakStart: templateForm.breakStart || null,
        breakEnd: templateForm.breakEnd || null,
        color: templateForm.color || null,
      };
      if (editingTplId === 'new') await createShiftTemplate(payload, token);
      else await updateShiftTemplate(editingTplId, payload, token);
      setEditingTplId(null);
      await loadTemplates();
    } catch (err) {
      setTplError(err.message);
    } finally {
      setTplSaving(false);
    }
  };

  const handleTemplateDelete = async (id) => {
    if (!confirm('Supprimer ce modèle ?')) return;
    try {
      await deleteShiftTemplate(id, token);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setTplError(err.message);
    }
  };

  const handleChange = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  // Menu de la convention collective : remplit l'IDCC et l'intitulé
  const handleAgreementChoice = (choice) => setForm((f) => {
    if (choice === 'other') {
      const keep = f.agreementChoice === 'other';
      return { ...f, agreementChoice: 'other', idcc: keep ? f.idcc : '', collectiveAgreement: keep ? f.collectiveAgreement : '' };
    }
    if (choice === NO_AGREEMENT_IDCC) {
      return { ...f, agreementChoice: choice, idcc: NO_AGREEMENT_IDCC, collectiveAgreement: '' };
    }
    const known = COMMON_AGREEMENTS.find((a) => a.idcc === choice);
    return { ...f, agreementChoice: choice, idcc: known?.idcc ?? '', collectiveAgreement: known?.name ?? '' };
  });

  const handleColorPreview = (value) => handleChange('primaryColor', value);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateSettings(form, token);
      savedRef.current = form;
      // Jours d'ouverture de l'entreprise = ceux du magasin principal
      setSitesData((d) => d && {
        ...d, sites: d.sites.map((s) => (s.is_main ? { ...s, open_days: form.openDays } : s)),
      });
      setOpenSection(null);
      setNotice('Paramètres enregistrés.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwError('');

    if (pwForm.newPassword.length < 8) {
      setPwError('Le nouveau mot de passe doit faire au moins 8 caractères.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('La confirmation ne correspond pas au nouveau mot de passe.');
      return;
    }

    setPwSaving(true);
    try {
      // Nouveau jeton : cet appareil reste connecté, les autres sont déconnectés
      const res = await changePassword({ currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword }, token);
      if (res?.token) login(user, res.token);
      setPwForm(EMPTY_PASSWORD_FORM);
      setOpenSection(null);
      setNotice('Mot de passe modifié. Vos autres appareils devront se reconnecter.');
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  if (loading) return <div className="page-loading">Chargement…</div>;
  if (!form) return <div className="page"><PageHeader title="Paramètres" /><p className="error-msg">{error}</p></div>;

  const saved = savedRef.current;

  // Aperçu affiché sur chaque tuile
  const summaries = {
    legal: (
      <>
        {frNumber(saved.defaultWeeklyHours)} h par semaine · {frNumber(saved.leaveAccrualPerMonth)} j de congés par mois
        <br />
        Heures sup : {ratePercent(saved.overtimeTier1Rate)}, puis {ratePercent(saved.overtimeTier2Rate)} au-delà de {frNumber(saved.overtimeTier2ThresholdHours)} h
        <br />
        {saved.pentecostMondayWorked ? 'Lundi de Pentecôte travaillé (journée de solidarité)' : 'Lundi de Pentecôte férié'}
        <br />
        {agreementSummary(saved.idcc, saved.collectiveAgreement)}
      </>
    ),
    brand: (
      <span className="settings-tile-inline">
        <span className="tpl-swatch" style={{ background: saved.primaryColor }} aria-hidden="true" />
        Couleur principale {saved.primaryColor.toUpperCase()}
      </span>
    ),
    // Planning : jours d'ouverture, horaires types, semaines types et règles de présence
    planning: (
      <>
        Ouvert : {openDaysSummary(saved.openDays)}
        <br />
        {holidaysSummary(saved.holidaySettings, saved.mainSiteId)}
        <br />
        <span className="settings-tile-chips">
          <span>Horaires types :</span>
          {templates.length === 0 ? 'aucun' : templates.map((t) => (
            <span key={t.id} className="settings-tile-inline">
              <span className="tpl-swatch" style={{ background: t.color || NEUTRAL_SHIFT_COLOR }} aria-hidden="true" />
              {t.name}
            </span>
          ))}
        </span>
        Semaines types : {weekTemplates.length === 0 ? 'aucune' : weekTemplates.map((t) => t.name).join(' · ')}
        {saved.aiPlanningEnabled && (
          <>
            <br />
            Règles de présence : {presence.rules.length === 0
              ? 'aucune'
              : `${presence.rules.length} règle${presence.rules.length > 1 ? 's' : ''}`}
          </>
        )}
      </>
    ),
    sites: sitesData && (
      <span className="settings-tile-chips">
        <span>{sitesData.sites.length} magasin{sitesData.sites.length > 1 ? 's' : ''} :</span>
        {sitesData.sites.map((s) => (
          <span key={s.id} className="settings-tile-inline">
            {s.name}
          </span>
        ))}
      </span>
    ),
    clock: clockSummary(clockData),
    accountant: accountant?.accountantEmail ? (
      <>
        {accountant.accountantFirm || accountant.accountantEmail}
        <br />
        {accountant.accountantFirm && <>{accountant.accountantEmail} · </>}reçoit le récap de paie
        <br />
        Rappel : {reminderLabel(accountant.reminder).toLowerCase()}
      </>
    ) : 'Pas encore indiqué · reçoit le récap de paie',
    security: 'Mot de passe de connexion',
  };

  const legalWarning = (field) => {
    const value = form[field];
    if (value === '' || Number(value) === LEGAL_DEFAULTS[field]) return null;
    return (
      <span className="settings-warning">
        Différent de la règle par défaut : ne modifiez que si votre convention collective
        ou un accord d'entreprise le prévoit.
      </span>
    );
  };

  const formFeedback = (
    <>
      {error && <p className="error-msg">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={closeWindow} disabled={saving}>Annuler</button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </>
  );

  return (
    <div className="page">
      <PageHeader title="Paramètres" />

      {notice && <p className="settings-notice" role="status">{notice}</p>}

      <div className="settings-grid">
        {Object.entries(SECTIONS)
          .filter(([id]) => id !== 'sites' || (saved.multiSiteEnabled && sitesData))
          .filter(([id]) => id !== 'clock' || (saved.qrClockEnabled && clockData))
          .map(([id, s]) => (
          <button key={id} type="button" className="settings-tile" onClick={() => openWindow(id)}>
            <span className="settings-tile-icon">{s.icon}</span>
            <span className="settings-tile-body">
              <span className="settings-tile-title">{s.title}</span>
              <span className="settings-tile-summary">{summaries[id]}</span>
            </span>
            <svg {...icon} className="settings-tile-chevron" width="18" height="18"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        ))}
      </div>

      {openSection === 'legal' && (
        <SettingsWindow id="legal" onClose={closeWindow}>
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label id="agreement-label">Convention collective</label>
              <Select
                aria-labelledby="agreement-label"
                value={form.agreementChoice}
                onChange={(e) => handleAgreementChoice(e.target.value)}
              >
                <option value="">Non renseignée</option>
                {COMMON_AGREEMENTS.map((a) => (
                  <option key={a.idcc} value={a.idcc}>{a.name} — IDCC {a.idcc}</option>
                ))}
                <option value={NO_AGREEMENT_IDCC}>Aucune convention collective (Code du travail seul)</option>
                <option value="other">Autre convention…</option>
              </Select>
              <span className="hint">
                Indiquée sur le récap de paie envoyé au comptable. Vous la trouverez sur un
                bulletin de paie ou un contrat de travail existant, ou sur code.travail.gouv.fr
                (« Trouver sa convention collective »).
              </span>
            </div>
            {form.agreementChoice === 'other' && (
              <div className="field-row">
                <div className="field">
                  <label>IDCC (4 chiffres)</label>
                  <input
                    inputMode="numeric" pattern="\d{4}" required
                    title="Numéro à 4 chiffres, par exemple 1517"
                    placeholder="ex. 1517"
                    value={form.idcc}
                    onChange={(e) => handleChange('idcc', e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                </div>
                <div className="field">
                  <label>Intitulé de la convention</label>
                  <input
                    maxLength={150} required
                    value={form.collectiveAgreement}
                    onChange={(e) => handleChange('collectiveAgreement', e.target.value)}
                  />
                </div>
              </div>
            )}
            <div className="field-row">
              <div className="field">
                <label>Durée hebdomadaire par défaut (h)</label>
                <input
                  type="number" step="0.5" min="1" max="48"
                  value={form.defaultWeeklyHours}
                  onChange={(e) => handleChange('defaultWeeklyHours', e.target.value)}
                />
                <span className="hint">Appliquée aux nouveaux employés (35h ou 39h en général).</span>
              </div>
              <div className="field">
                <label>Acquisition congés payés (jours / mois)</label>
                <input
                  type="number" step="0.01" min={LEGAL_DEFAULTS.leaveAccrualPerMonth} max="5"
                  value={form.leaveAccrualPerMonth}
                  onChange={(e) => handleChange('leaveAccrualPerMonth', e.target.value)}
                />
                <span className="hint">
                  2,08 j/mois = 25 jours ouvrés par an (5 semaines), minimum légal. Orgaly
                  compte les congés en jours ouvrés, du lundi au vendredi.
                </span>
                {legalWarning('leaveAccrualPerMonth')}
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Majoration heures sup — palier 1</label>
                <input
                  type="number" step="0.05" min="1.1" max="3"
                  value={form.overtimeTier1Rate}
                  onChange={(e) => handleChange('overtimeTier1Rate', e.target.value)}
                />
                <span className="hint">1,25 = +25 % (règle par défaut). Minimum légal : 1,10.</span>
                {legalWarning('overtimeTier1Rate')}
              </div>
              <div className="field">
                <label>Majoration heures sup — palier 2</label>
                <input
                  type="number" step="0.05" min="1.1" max="3"
                  value={form.overtimeTier2Rate}
                  onChange={(e) => handleChange('overtimeTier2Rate', e.target.value)}
                />
                <span className="hint">1,50 = +50 % (règle par défaut). Minimum légal : 1,10.</span>
                {legalWarning('overtimeTier2Rate')}
              </div>
            </div>
            <div className="field">
              <label>Seuil hebdo du palier 2 (h)</label>
              <input
                type="number" step="0.5" min="35" max="48"
                value={form.overtimeTier2ThresholdHours}
                onChange={(e) => handleChange('overtimeTier2ThresholdHours', e.target.value)}
              />
              <span className="hint">Au-delà de ce seuil hebdo, la majoration passe au palier 2 (43 h par défaut).</span>
              {legalWarning('overtimeTier2ThresholdHours')}
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={form.pentecostMondayWorked}
                onChange={(e) => handleChange('pentecostMondayWorked', e.target.checked)}
              />
              <span className="settings-switch-text">
                <strong>Le lundi de Pentecôte est travaillé (journée de solidarité)</strong>
                <span className="hint">
                  Cochez si votre entreprise fait du lundi de Pentecôte sa journée de solidarité :
                  c'est alors un jour travaillé normal, et un congé posé ce jour-là compte comme un
                  jour de congé. Décoché (par défaut), le jour est férié : « Férié » dans le planning,
                  et un congé ce jour-là ne coûte rien.
                </span>
              </span>
            </label>
            {formFeedback}
          </form>
        </SettingsWindow>
      )}

      {openSection === 'brand' && (
        <SettingsWindow id="brand" onClose={closeWindow}>
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label>Couleur principale</label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="color"
                  value={form.primaryColor}
                  onChange={(e) => handleColorPreview(e.target.value)}
                  style={{ width: 44, height: 34, padding: 2, border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer' }}
                />
                <input
                  type="text"
                  value={form.primaryColor}
                  onChange={(e) => handleColorPreview(e.target.value)}
                  style={{ width: 100 }}
                />
                {form.primaryColor?.toUpperCase() !== DEFAULT_PRIMARY_COLOR && (
                  <button type="button" className="btn-ghost btn-sm" onClick={() => handleColorPreview(DEFAULT_PRIMARY_COLOR)}>
                    Couleur d'origine
                  </button>
                )}
              </div>
              <span className="hint">
                Utilisée pour les boutons, le menu et les accents du site. Le site l'affiche
                tout de suite ; « Annuler » revient à la couleur enregistrée.
              </span>
            </div>
            {formFeedback}
          </form>
        </SettingsWindow>
      )}

      {openSection === 'planning' && (
        <SettingsWindow id="planning" tabs onClose={closeWindow}>
          <div className="settings-tabs-layout">
            <div className="settings-tabs" role="tablist" aria-label="Réglages du planning">
              {/* Règles de présence : seulement avec le planning par IA, qui s'en sert */}
              {PLANNING_TABS.filter((t) => t.id !== 'presence' || saved.aiPlanningEnabled).map((t) => (
                <Fragment key={t.id}>
                  {t.id === 'templates' && <span className="settings-tabs-sep" aria-hidden="true" />}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={planningTab === t.id}
                    className={`settings-tab${planningTab === t.id ? ' active' : ''}`}
                    onClick={() => setPlanningTab(t.id)}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                </Fragment>
              ))}
            </div>

            <div className="settings-tab-panel" role="tabpanel">
              {PLANNING_FORM_TABS.includes(planningTab) && (
                <form onSubmit={handleSubmit}>
                  {planningTab === 'open' && (
                    <div className="settings-open-days">
                      <strong>Jours d'ouverture</strong>
                      <div className="open-days-row" role="group" aria-label="Jours d'ouverture">
                        {OPEN_DAY_LABELS.map((label, i) => {
                          const isOpen = form.openDays[i] === '1';
                          return (
                            <button
                              key={label}
                              type="button"
                              className={`open-day-chip${isOpen ? ' on' : ''}`}
                              aria-pressed={isOpen}
                              onClick={() => {
                                const next = form.openDays.slice(0, i) + (isOpen ? '0' : '1') + form.openDays.slice(i + 1);
                                if (next.includes('1')) handleChange('openDays', next);
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <span className="hint">
                        Cliquez sur un jour pour l'ouvrir ou le fermer. Les jours fermés sont grisés dans le
                        planning. Ce réglage ne change pas le décompte des congés.
                      </span>
                      {sitesData?.sites.length > 1 && (
                        <span className="hint">
                          Ce sont les jours du magasin principal ({sitesData.sites.find((s) => s.is_main)?.name}).
                          Ceux des autres magasins se règlent dans Paramètres → Magasins.
                        </span>
                      )}
                    </div>
                  )}
                  {planningTab === 'holidays' && (() => {
                    // Réglage affiché : magasin et année choisis (17 déc. 2026)
                    const rows = form.holidaySettings;
                    const mainId = form.mainSiteId;
                    const sites = sitesData?.sites.length > 1 ? sitesData.sites : null;
                    const siteKey = sites && holidaySite && holidaySite !== mainId ? holidaySite : null;
                    const siteOf = (r) => (r.siteId && r.siteId !== mainId ? r.siteId : null);
                    const mainName = sites?.find((x) => x.is_main)?.name ?? 'le magasin principal';
                    const siteName = siteKey ? sites.find((x) => x.id === siteKey)?.name : mainName;
                    const year = holidayYear;
                    const resolved = resolveOpenHolidays(rows, siteKey, year, mainId);
                    const own = rows.find((r) => siteOf(r) === siteKey && r.year === year);
                    const others = rows.filter((r) => r !== own);
                    const nextOwn = rows.filter((r) => siteOf(r) === siteKey && r.year > year)
                      .reduce((m, r) => Math.min(m, r.year), Infinity);
                    // Jusqu'où vaut un réglage de cette année
                    const reach = nextOwn === Infinity ? `pour ${year} et les années suivantes`
                      : nextOwn === year + 1 ? `pour ${year} seulement (${nextOwn} a son propre réglage)`
                      : `de ${year} à ${nextOwn - 1}`;
                    const inSite = sites ? ` à ${siteName}` : '';
                    let source;
                    if (own) {
                      source = `Réglage de ${year}${inSite} : il vaut ${reach}.`;
                    } else if (!resolved.from) {
                      source = `Aucun réglage : tous les fériés sont fermés. Un changement ici vaudra ${reach}.`;
                    } else if (siteKey && siteOf(resolved.from) === null) {
                      source = `${siteName} suit ${mainName}. Un changement ici ne vaudra que pour ${siteName}, ${reach}.`;
                    } else {
                      source = `Repris automatiquement de ${resolved.from.year}. Un changement ici vaudra ${reach}.`;
                    }
                    // « Revenir à … » : ce que donnerait l'année sans son propre réglage
                    const fallback = own ? resolveOpenHolidays(others, siteKey, year, mainId) : null;
                    const fallbackLabel = !fallback ? null
                      : !fallback.from ? 'Tout remettre à « Fermé »'
                      : siteKey && siteOf(fallback.from) === null ? `Suivre ${mainName}`
                      : `Reprendre le réglage de ${fallback.from.year}`;
                    const setKeys = (keys) => handleChange('holidaySettings', [
                      ...others, { siteId: siteKey, year, openHolidays: keys },
                    ]);
                    const dates = holidayDatesOf(year);
                    const list = [...HOLIDAYS].sort((a, b) => (dates.get(a.key) < dates.get(b.key) ? -1 : 1));
                    const thisYear = new Date().getFullYear();
                    const years = [];
                    const first = Math.min(thisYear - 1, ...rows.map((r) => r.year));
                    for (let y = first; y <= thisYear + 2; y += 1) years.push(y);
                    return (
                      <div className="settings-open-days settings-holidays">
                        <strong>Jours fériés</strong>
                        <span className="hint">Pour chaque jour férié, la boutique est-elle ouverte ou fermée ?</span>
                        <div className="holiday-pickers">
                          {sites && (
                            <div className="field">
                              <label id="holiday-site-label">Magasin</label>
                              <Select
                                aria-labelledby="holiday-site-label"
                                value={siteKey ?? (mainId || '')}
                                onChange={(e) => setHolidaySite(e.target.value || null)}
                              >
                                {sites.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                              </Select>
                            </div>
                          )}
                          <div className="field">
                            <label id="holiday-year-label">Année</label>
                            <Select
                              aria-labelledby="holiday-year-label"
                              value={String(year)}
                              onChange={(e) => setHolidayYear(Number(e.target.value))}
                            >
                              {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
                            </Select>
                          </div>
                        </div>
                        <p className="holiday-source">
                          {source}
                          {fallbackLabel && (
                            <>
                              {' '}
                              <button type="button" className="holiday-reset" onClick={() => handleChange('holidaySettings', others)}>
                                {fallbackLabel}
                              </button>
                            </>
                          )}
                        </p>
                        <ul className="holiday-rows">
                          {list.map((h) => {
                            const solidarity = h.key === 'lundi_pentecote' && form.pentecostMondayWorked;
                            const isOpen = resolved.keys.includes(h.key);
                            const set = (open) => setKeys(open
                              ? [...resolved.keys.filter((k) => k !== h.key), h.key]
                              : resolved.keys.filter((k) => k !== h.key));
                            return (
                              <li key={h.key} className="holiday-row">
                                <span className="holiday-row-name">
                                  {h.name}
                                  <span className="holiday-row-when">{holidayDateLabel(dates.get(h.key))}</span>
                                </span>
                                {solidarity ? (
                                  <span className="holiday-row-note">Journée de solidarité : jour travaillé normal</span>
                                ) : (
                                  <span className="holiday-choice" role="group" aria-label={h.name}>
                                    <button type="button" className={!isOpen ? 'on' : ''} aria-pressed={!isOpen} onClick={() => set(false)}>Fermé</button>
                                    <button type="button" className={isOpen ? 'on' : ''} aria-pressed={isOpen} onClick={() => set(true)}>Ouvert</button>
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        <div className="holiday-rules">
                          <p>
                            <b>Fermé</b> : personne ne travaille. Ce jour n'est ni un repos ni une absence : il est
                            payé et ses heures ne se rattrapent pas. Un congé posé ce jour-là ne compte pas.
                          </p>
                          <p>
                            <b>Ouvert</b> : c'est un jour normal. Un salarié en repos ce jour-là est en repos ; un
                            congé posé ce jour-là compte. Les heures travaillées sont signalées au comptable
                            (le 1er mai travaillé est payé double).
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                  {planningTab === 'manager' && (
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={form.managerInSchedule}
                        onChange={(e) => handleChange('managerInSchedule', e.target.checked)}
                      />
                      <span className="settings-switch-text">
                        <strong>Le gérant apparaît dans le planning</strong>
                        <span className="hint">
                          Pour les toutes petites équipes où le gérant travaille aussi en boutique : vous
                          avez votre propre ligne dans le planning, avec vos créneaux et vos réunions.
                          Décochez quand l'équipe est assez grande : vos créneaux passés restent enregistrés.
                          Vous figurez aussi dans le récap de paie envoyé au comptable ; vous n'êtes jamais
                          compté dans l'équipe ni dans l'abonnement.
                        </span>
                      </span>
                    </label>
                  )}
                  {planningTab === 'manager' && form.managerInSchedule && (
                    <div className="field settings-manager-job">
                      <label htmlFor="manager-job-title">Votre poste</label>
                      <input
                        id="manager-job-title"
                        type="text"
                        value={form.managerJobTitle}
                        maxLength={100}
                        placeholder="Gérant"
                        onChange={(e) => handleChange('managerJobTitle', e.target.value)}
                      />
                      <span className="hint">
                        Affiché sous votre nom dans le planning. Si vous avez un diplôme qui compte pour une
                        règle de présence (par exemple « Opticien diplômé » ou « Pharmacien »), écrivez-le ici
                        comme dans la règle : vous serez compté dans les vérifications et dans le planning
                        généré par l'IA. Vide : « Gérant ».
                      </span>
                    </div>
                  )}
                  {/* Planning dans l'agenda du téléphone (24 nov. 2026) : seulement
                      quand le gérant apparaît dans le planning (réglage enregistré) */}
                  {planningTab === 'manager' && form.managerInSchedule && (
                    <div className="cal-settings">
                      <div className="cal-card-row">
                        <span className="cal-card-ico"><CalendarIcon /></span>
                        <div className="cal-card-body">
                          <h4>Votre planning dans votre agenda</h4>
                          <p className="cal-card-text">
                            Vos créneaux, réunions et congés dans l'agenda de votre téléphone, comme pour vos salariés.
                          </p>
                          {saved.managerInSchedule ? (
                            <button type="button" className="btn-secondary" onClick={() => setCalendarOpen(true)}>Ajouter à mon agenda</button>
                          ) : (
                            <span className="hint">Enregistrez d'abord ce réglage pour ajouter votre planning à votre agenda.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                  {planningTab === 'meetings' && (
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={form.meetingsCountAsWork}
                        onChange={(e) => handleChange('meetingsCountAsWork', e.target.checked)}
                      />
                      <span className="settings-switch-text">
                        <strong>Compter les réunions dans les heures de travail</strong>
                        <span className="hint">
                          Le temps de réunion en dehors du créneau (un jour de repos, avant ou après les
                          horaires, pendant une pause) s'ajoute aux heures de la semaine et au récap de
                          paie. Une réunion pendant le créneau est déjà comptée : elle ne s'ajoute pas
                          une deuxième fois.
                        </span>
                      </span>
                    </label>
                  )}
                  {planningTab === 'team' && (
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={form.teamScheduleVisible}
                        onChange={(e) => handleChange('teamScheduleVisible', e.target.checked)}
                      />
                      <span className="settings-switch-text">
                        <strong>Les employés voient le planning de toute l'équipe</strong>
                        <span className="hint">
                          Ajoute un onglet « Toute l'équipe » dans leur planning, en lecture seule : ils voient
                          qui travaille et à quelle heure. Restent privés : le motif des absences (affiché
                          « Absent »), les notes, les pauses et le total d'heures de chacun.
                        </span>
                      </span>
                    </label>
                  )}
                  {formFeedback}
                </form>
              )}

              {planningTab === 'templates' && (
                <>
                <div className="tab-toolbar">
                  <p className="hint" style={{ margin: 0 }}>
                    Modèles réutilisables (ex : "Matin", 9h–17h) à glisser directement sur le planning
                    pour créer un créneau sans ressaisir les horaires.
                  </p>
                  {!editingTplId && (
                    <button type="button" className="btn-ghost btn-sm" onClick={openNewTemplate}>+ Ajouter</button>
                  )}
                </div>

                {templates.length === 0 ? (
                  <p className="empty-state">Aucun horaire type pour l'instant.</p>
                ) : (
                  <div className="table-wrap" style={{ marginBottom: editingTplId ? 14 : 0 }}>
                    <table className="rh-table">
                      <thead>
                        <tr>
                          <th>Nom</th>
                          <th>Horaires</th>
                          <th>Pause</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {templates.map((t) => (
                          <tr key={t.id}>
                            <td>
                              <span className="tpl-name">
                                <span className="tpl-swatch" style={{ background: t.color || NEUTRAL_SHIFT_COLOR }} aria-hidden="true" />
                                <strong>{t.name}</strong>
                              </span>
                            </td>
                            <td>{formatTime(t.start_time)} → {formatTime(t.end_time)}</td>
                            <td className="text-muted">
                              {t.break_start ? `${formatTime(t.break_start)}–${formatTime(t.break_end)}` : '—'}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button type="button" className="btn-ghost btn-sm" onClick={() => openEditTemplate(t)}>Modifier</button>
                                <button
                                  type="button"
                                  className="btn-ghost btn-sm btn-danger-text"
                                  onClick={() => handleTemplateDelete(t.id)}
                                >Supprimer</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {editingTplId && (
                  <form onSubmit={handleTemplateSubmit} className="inline-form">
                    <div className="field-row">
                      <div className="field">
                        <label>Nom *</label>
                        <input
                          type="text" required placeholder="Ex : Matin"
                          value={templateForm.name}
                          onChange={(e) => setTemplateForm((f) => ({ ...f, name: e.target.value }))}
                        />
                      </div>
                      <div className="field">
                        <label>Début *</label>
                        <input
                          type="time" required
                          value={templateForm.startTime}
                          onChange={(e) => setTemplateForm((f) => ({ ...f, startTime: e.target.value }))}
                        />
                      </div>
                      <div className="field">
                        <label>Fin *</label>
                        <input
                          type="time" required
                          value={templateForm.endTime}
                          onChange={(e) => setTemplateForm((f) => ({ ...f, endTime: e.target.value }))}
                        />
                      </div>
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label>Pause — début <span className="hint">(optionnel)</span></label>
                        <input
                          type="time"
                          value={templateForm.breakStart}
                          onChange={(e) => setTemplateForm((f) => ({ ...f, breakStart: e.target.value }))}
                        />
                      </div>
                      <div className="field">
                        <label>Pause — fin <span className="hint">(optionnel)</span></label>
                        <input
                          type="time"
                          value={templateForm.breakEnd}
                          onChange={(e) => setTemplateForm((f) => ({ ...f, breakEnd: e.target.value }))}
                        />
                      </div>
                    </div>
                    <fieldset className="field color-field">
                      <legend>Couleur dans le planning</legend>
                      <div className="color-swatches">
                        {SHIFT_PALETTE.map((c) => (
                          <label key={c.value} className="color-swatch" title={c.label}>
                            <input
                              type="radio" name="tpl-color" value={c.value}
                              checked={templateForm.color === c.value}
                              onChange={() => setTemplateForm((f) => ({ ...f, color: c.value }))}
                            />
                            <span style={{ background: c.value }} />
                            <span className="sr-only">{c.label}</span>
                          </label>
                        ))}
                      </div>
                      {editingTplId === 'new' && !templateForm.color && (
                        <span className="hint">Sans choix, une couleur pas encore utilisée est attribuée.</span>
                      )}
                    </fieldset>
                    {tplError && <p className="error-msg">{tplError}</p>}
                    <div className="form-actions">
                      <button type="button" className="btn-ghost" onClick={() => setEditingTplId(null)} disabled={tplSaving}>Annuler</button>
                      <button type="submit" className="btn-primary" disabled={tplSaving}>
                        {tplSaving ? 'Enregistrement…' : 'Enregistrer'}
                      </button>
                    </div>
                  </form>
                )}
                {!editingTplId && tplError && <p className="error-msg">{tplError}</p>}
                </>
              )}

              {planningTab === 'weeks' && (
                <WeekTemplatesManager
                  weekTemplates={weekTemplates}
                  shiftTemplates={templates}
                  onChange={setWeekTemplates}
                  sites={sitesData?.sites.length > 1 ? sitesData.sites : null}
                />
              )}

              {planningTab === 'presence' && saved.aiPlanningEnabled && (
                <PresenceRulesManager
                  rules={presence.rules}
                  jobTitles={presence.jobTitles}
                  loading={!presence.loaded}
                  onChange={(rules) => setPresence((p) => ({ ...p, rules }))}
                />
              )}
            </div>
          </div>
        </SettingsWindow>
      )}

      {openSection === 'sites' && sitesData && (
        <SettingsWindow id="sites" tabs onClose={closeWindow}>
          <SitesManager
            token={token}
            data={sitesData}
            employees={siteEmployees}
            onChange={handleSitesChange}
            onClose={closeWindow}
          />
        </SettingsWindow>
      )}

      {openSection === 'clock' && clockData && (
        <SettingsWindow id="clock" wide onClose={closeWindow}>
          <ClockSettings token={token} data={clockData} onChange={setClockData} onClose={closeWindow} />
        </SettingsWindow>
      )}

      {openSection === 'accountant' && (
        <SettingsWindow id="accountant" onClose={closeWindow}>
          {accountant ? (
            <AccountantSettings
              initial={accountant}
              onCancel={closeWindow}
              onSaved={(next) => {
                setAccountant(next);
                setOpenSection(null);
                setNotice('Expert-comptable enregistré.');
              }}
            />
          ) : <p className="tab-loading">Chargement…</p>}
        </SettingsWindow>
      )}

      {openSection === 'security' && (
        <SettingsWindow id="security" onClose={closeWindow}>
          <form onSubmit={handlePasswordSubmit}>
            <div className="field">
              <label>Mot de passe actuel</label>
              <PasswordInput
                autoComplete="current-password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm(f => ({ ...f, currentPassword: e.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label>Nouveau mot de passe</label>
              <PasswordInput
                autoComplete="new-password"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm(f => ({ ...f, newPassword: e.target.value }))}
                required
              />
              <span className="hint">8 caractères minimum.</span>
            </div>
            <div className="field">
              <label>Confirmer le nouveau mot de passe</label>
              <PasswordInput
                autoComplete="new-password"
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm(f => ({ ...f, confirmPassword: e.target.value }))}
                required
              />
            </div>

            {pwError && <p className="error-msg">{pwError}</p>}

            <div className="form-actions">
              <button type="button" className="btn-ghost" onClick={closeWindow} disabled={pwSaving}>Annuler</button>
              <button type="submit" className="btn-primary" disabled={pwSaving}>
                {pwSaving ? 'Enregistrement…' : 'Changer le mot de passe'}
              </button>
            </div>
          </form>
        </SettingsWindow>
      )}

      {calendarOpen && <CalendarLinkModal onClose={() => setCalendarOpen(false)} />}
    </div>
  );
}
