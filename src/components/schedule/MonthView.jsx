import { useState, useRef, useLayoutEffect } from 'react';
import { toISO } from './weekDays';
import DayDetail from './DayDetail';
import { ChipSiteDot } from './SiteVisit';
import { sortDayShifts, defaultSelectedDay, DETAIL_DAY_NAMES, DETAIL_MONTH_NAMES } from './dayDetailUtils';
import { shiftColorVar } from './shiftColor';
import MeetingTag, { MeetingIcon } from './MeetingTag';
import { meetingsOn } from './meetingUtils';
import { holidayInfo } from '../../utils/holidays';
import { isClosedDay, DEFAULT_OPEN_DAYS } from '../../utils/openDays';
import { dayNum } from '../../utils/frDate';
import { TrashIcon } from '../NavIcons';

const DAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const TYPE_LABELS = { travail: 'Travail', conge: 'Congé', repos: 'Repos', absence: 'Absence', absent: 'Absent' };

// "09:30:00" → "9h30", "19:00" → "19h" (créneau du mois sur une seule ligne)
const shortTime = (t) => {
  const [h, m] = (t ?? '').slice(0, 5).split(':');
  return `${Number(h)}h${m === '00' ? '' : m}`;
};

const getMonthCells = (year, month) => {
  const firstDay = new Date(year, month, 1);
  const lastDay  = new Date(year, month + 1, 0);
  const startDow = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
  const cells    = [];

  for (let i = startDow - 1; i >= 0; i--) {
    const d = new Date(firstDay);
    d.setDate(d.getDate() - (i + 1));
    cells.push({ date: d, currentMonth: false });
  }
  for (let d = 1; d <= lastDay.getDate(); d++) {
    cells.push({ date: new Date(year, month, d), currentMonth: true });
  }
  // Complète seulement la dernière semaine (pas de rangée entière du mois
  // suivant, vide) : une rangée de moins à faire tenir dans l'écran
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1].date;
    const next = new Date(last);
    next.setDate(next.getDate() + 1);
    cells.push({ date: next, currentMonth: false });
  }
  return cells;
};

const dayLabel = (d) => `${DETAIL_DAY_NAMES[d.getDay()].toLowerCase()} ${dayNum(d.getDate())} ${DETAIL_MONTH_NAMES[d.getMonth()]}`;

// ── Mois qui tient dans l'écran (11 nov. 2026) ──
// Demande de Cédric : sur son ordinateur, le mois débordait toujours en bas
// (un premier essai de cases plus petites débordait encore et a été
// annulé). Désormais, comme Google Agenda, la hauteur des rangées est
// calculée pour que le mois remplisse exactement l'écran, et chaque case
// montre ses créneaux en entier (initiales + horaires) s'il y a la place,
// sinon en petites pastilles d'initiales colorées, comme le mois du
// téléphone (le détail complet du jour s'affiche dessous, au clic).
// Tailles de texte inchangées. Hauteurs en pixels (voir global.css) :
const CELL_PAD   = 8;  // marge intérieure de la case (haut + bas)
const NUM_H      = 24; // numéro du jour
const BADGE_H    = 21; // une pastille de créneau complète
const MEETING_H  = 36; // une étiquette de réunion (deux lignes)
// Pastilles d'initiales : trois tailles, la plus grande qui laisse toute
// l'équipe du jour le plus chargé tenir dans sa case (15 nov. 2026, Cédric :
// sur grand écran, des petites pastilles dans de grandes cases « font
// bizarre »). w = largeur, h = hauteur, fs = taille du texte (px).
const MINI_SIZES = [
  { w: 46, h: 28, fs: 13 },
  { w: 36, h: 22, fs: 11 },
  { w: 27, h: 17, fs: 9.5 },
];
const MINI_GAP   = 3;  // écart horizontal ; vertical = 2
const MIN_ROW_H  = 70; // en dessous, le mois déborde (très petits écrans)
const BOTTOM_GAP = 14; // espace laissé sous le mois
const PHONE_QUERY_STR = '(max-width: 640px)';

// Disposition d'une case : créneaux complets ou pastilles d'initiales,
// combien en montrer, et s'il faut un « +N ».
// fitsFull : la case peut-elle montrer ses créneaux en entier ?
const fitsFull = (rowH, nShifts, nMeetings) =>
  nShifts * BADGE_H + nMeetings * MEETING_H <= rowH - CELL_PAD - NUM_H;
// monthMini : si une seule case du mois manque de place, tout le mois passe
// en pastilles d'initiales (15 nov. 2026 : le mélange des deux faisait
// désordre sur grand écran)
// Combien de pastilles d'une taille donnée tiennent dans une case
const miniCapacity = (rowH, cellW, size) => {
  const room = rowH - CELL_PAD - NUM_H;
  const perLine = Math.max(1, Math.floor(((cellW || 120) - 8 + MINI_GAP) / (size.w + MINI_GAP)));
  const lines = Math.max(1, Math.floor((room + 2) / (size.h + 2)));
  return perLine * lines;
};
const cellLayout = (rowH, cellW, nShifts, nMeetings, monthMini = false, size = MINI_SIZES[2]) => {
  if (!rowH) return { mini: false, shown: Math.min(nShifts, 3) };
  if (!monthMini && fitsFull(rowH, nShifts, nMeetings)) return { mini: false, shown: nShifts };
  const capacity = miniCapacity(rowH, cellW, size);
  if (nShifts + nMeetings <= capacity) return { mini: true, shown: nShifts };
  return { mini: true, shown: Math.max(0, Math.min(nShifts, capacity - 1 - nMeetings)) };
};

// Découpe les cellules en semaines de 7
const chunkWeeks = (cells) => {
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
};

export default function MonthView({
  year, month, shifts, meetings = [], isAdmin, selectedUserIds = [],
  onShiftClick, onShiftDelete, onMeetingClick, onAddShift,
  team = false, currentUserId = null, openDays, holidayRules = false,
  onTemplateDropDay,
}) {
  // Jour survolé pendant qu'on glisse un horaire type (gérant)
  const [dragOverDate, setDragOverDate] = useState(null);
  const cells  = getMonthCells(year, month);
  const weeks  = chunkWeeks(cells);
  const today  = toISO(new Date());
  // Jour choisi : son détail s'affiche sous le calendrier (comme sur téléphone)
  const [selected, setSelected] = useState(() => defaultSelectedDay(year, month, toISO));
  // Planning de l'équipe vu par un employé : sa propre ligne en premier (« Vous »)
  const isMe = (s) => team && s.user_id === currentUserId;

  const filteredShifts = selectedUserIds.length > 0
    ? shifts.filter(s => selectedUserIds.includes(s.user_id))
    : shifts;
  // Réunions d'un jour, limitées aux employés affichés
  const getMeetingsForDay = (dateStr) => meetingsOn(meetings, dateStr)
    .filter((m) => selectedUserIds.length === 0 || m.participants?.some((p) => selectedUserIds.includes(p.id)));

  const getShiftsForDay = (dateStr) =>
    filteredShifts.filter(s => s.date?.slice(0, 10) === dateStr);
  // Dans les cases du mois, gérant ou planning de l'équipe : seulement ceux
  // qui travaillent (15 nov. 2026, demande de Cédric) ; repos, congés et
  // absences restent dans le détail du jour, au clic. Son propre planning :
  // tout (un créneau par jour).
  // Ordre d'arrivée (15 nov. 2026, demande de Cédric) : d'abord les
  // horaires types par heure d'arrivée (ouverture, puis fermeture…), puis
  // les horaires spéciaux (sans horaire type), eux aussi par heure.
  const byArrival = (a, b) => (a.color ? 0 : 1) - (b.color ? 0 : 1)
    || (a.start_time ?? '').localeCompare(b.start_time ?? '')
    || (a.end_time ?? '').localeCompare(b.end_time ?? '');
  const cellShifts = (dateStr) => ((isAdmin || team)
    ? getShiftsForDay(dateStr).filter((s) => (s.type || 'travail') === 'travail').sort(byArrival)
    : getShiftsForDay(dateStr));

  // Hauteur des rangées pour que le mois tienne dans l'écran (ordinateur)
  const gridRef = useRef(null);
  const [rowH, setRowH] = useState(null);
  const [cellW, setCellW] = useState(null);
  const nWeeks = weeks.length;
  useLayoutEffect(() => {
    const compute = () => {
      const g = gridRef.current;
      if (!g || window.matchMedia(PHONE_QUERY_STR).matches) { setRowH(null); return; }
      setCellW(g.querySelector('tbody td')?.clientWidth ?? null);
      const top = g.getBoundingClientRect().top + window.scrollY;
      const headH = g.querySelector('thead')?.offsetHeight ?? 30;
      // Espaces de 4 px entre les tuiles + bordure du cadre
      const avail = window.innerHeight - top - BOTTOM_GAP - headH - 4 * (nWeeks + 2) - 2;
      setRowH(Math.max(MIN_ROW_H, Math.floor(avail / nWeeks)));
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, [nWeeks]);

  // Un seul affichage pour tout le mois (voir cellLayout)
  const monthMini = !!rowH && cells.some((c) => {
    if (!c.currentMonth) return false;
    const d = toISO(c.date);
    return !fitsFull(rowH, cellShifts(d).length, getMeetingsForDay(d).length);
  });
  // Taille des pastilles : la plus grande où le jour le plus chargé tient
  const busiest = Math.max(0, ...cells.filter((c) => c.currentMonth).map((c) => {
    const d = toISO(c.date);
    return cellShifts(d).length + getMeetingsForDay(d).length;
  }));
  const miniSize = (rowH && MINI_SIZES.find((s) => miniCapacity(rowH, cellW, s) >= busiest)) || MINI_SIZES[2];
  const gridStyle = { '--mini-w': `${miniSize.w}px`, '--mini-h': `${miniSize.h}px`, '--mini-fs': `${miniSize.fs}px` };

  return (
    <>
    <div className="month-grid" ref={gridRef} style={gridStyle}>
      <table className="month-table">
        <colgroup>
          {DAY_LABELS.map((_, i) => <col key={i} />)}
        </colgroup>

        {/* En-tête jours */}
        <thead>
          <tr>
            {DAY_LABELS.map((d, i) => (
              <th key={d} className={`month-th${(openDays || DEFAULT_OPEN_DAYS)[i] === '0' ? ' weekend' : ''}`}>{d}</th>
            ))}
          </tr>
        </thead>

        {/* Semaines */}
        <tbody>
          {weeks.map((week, wi) => {
            // Pré-calculé une fois par semaine pour vérifier, pour chaque
            // créneau, si le même employé a le même type de créneau la
            // veille/le lendemain dans la ligne — sert à relier visuellement
            // un congé/repos/absence de plusieurs jours (façon Google
            // Agenda) plutôt que de répéter des cases séparées.
            const rowDayShifts = week.map((cell) => getShiftsForDay(toISO(cell.date)));

            return (
              <tr key={wi}>
                {week.map((cell, di) => {
                  const dateStr   = toISO(cell.date);
                  const dayShifts = cellShifts(dateStr);
                  const isToday   = dateStr === today;
                  const isPast    = cell.date < new Date(new Date().setHours(0, 0, 0, 0));

                  const isSelected = dateStr === selected;
                  const dayMeetings = getMeetingsForDay(dateStr);
                  const { mini, shown } = cellLayout(rowH, cellW, dayShifts.length, dayMeetings.length, monthMini, miniSize);
                  const hidden = dayShifts.length - shown;
                  const hInfo      = holidayInfo(dateStr, holidayRules);
                  const holiday    = hInfo?.name ?? null;
                  const holidayClosed = Boolean(hInfo && !hInfo.open);

                  return (
                    <td
                      key={di}
                      className={[
                        'month-td',
                        'month-td--selectable',
                        !cell.currentMonth ? 'other-month' : '',
                        isToday ? 'today' : '',
                        isPast  ? 'past'  : '',
                        isClosedDay(cell.date, openDays) || holidayClosed ? 'weekend' : '',
                        holiday ? 'holiday' : '',
                        isSelected ? 'selected' : '',
                        dragOverDate === dateStr ? 'drag-over' : '',
                      ].filter(Boolean).join(' ')}
                      // Horaire type lâché sur le jour (souris) ; repère
                      // data-drop-date pour le glisser au doigt. Seulement
                      // les jours du mois (les autres ne sont pas chargés).
                      {...(onTemplateDropDay && cell.currentMonth ? {
                        'data-drop-date': dateStr,
                        onDragOver: (e) => e.preventDefault(),
                        onDragEnter: (e) => { e.preventDefault(); setDragOverDate(dateStr); },
                        onDragLeave: (e) => {
                          if (!e.currentTarget.contains(e.relatedTarget)) setDragOverDate((d) => (d === dateStr ? null : d));
                        },
                        onDrop: (e) => {
                          e.preventDefault();
                          setDragOverDate(null);
                          const raw = e.dataTransfer.getData('application/json');
                          if (raw) onTemplateDropDay(dateStr, JSON.parse(raw));
                        },
                      } : {})}
                      onClick={() => setSelected(dateStr)}
                      style={rowH ? { height: rowH } : undefined}
                      title={holiday ? `Jour férié : ${holiday}, ${holidayClosed ? 'boutique fermée (ni travail ni repos)' : 'boutique ouverte'}` : undefined}
                    >
                      <button
                        type="button"
                        className="month-cell-num"
                        onClick={(e) => { e.stopPropagation(); setSelected(dateStr); }}
                        aria-pressed={isSelected}
                        aria-label={`Voir le détail du ${dayLabel(cell.date)}${holiday ? `, férié (${holiday})` : ''}`}
                      >
                        {cell.date.getDate()}
                      </button>
                      {holiday && <span className="month-holiday">{holidayClosed ? 'Férié' : 'Férié ouvert'}</span>}

                      {mini && (
                        // Place insuffisante : pastilles d'initiales colorées
                        <div className="month-minis">
                          {dayShifts.slice(0, shown).map((shift, j) => {
                            const type = shift.type || 'travail';
                            const work = type === 'travail';
                            const name = shift.last_name ? `${shift.first_name} ${shift.last_name}` : null;
                            const label = name
                              ? `${shift.first_name?.[0] ?? ''}${shift.last_name?.[0] ?? ''}`.toUpperCase()
                              : (work ? shortTime(shift.start_time) : TYPE_LABELS[type]?.[0]);
                            const hours = work ? `${shortTime(shift.start_time)} – ${shortTime(shift.end_time)}` : TYPE_LABELS[type];
                            return (
                              <span
                                key={j}
                                className={`month-mini month-mini--${work ? 'work' : 'off'}`}
                                style={work ? shiftColorVar(shift) : undefined}
                                data-tooltip={`${name ? `${name} · ` : ''}${hours}${(shift.visit ?? shift.siteMark) ? ` · À ${(shift.visit ?? shift.siteMark).name}` : ''}`}
                                onClick={(e) => { if (isAdmin && onShiftClick) { e.stopPropagation(); onShiftClick(shift); } }}
                              >{label}<ChipSiteDot shift={shift} /></span>
                            );
                          })}
                          {hidden > 0 && <span className="month-mini month-mini--more" data-tooltip="Voir le détail du jour">+{hidden}</span>}
                          {dayMeetings.map((m) => (
                            <span
                              key={m.id}
                              className="month-mini month-mini--meeting"
                              data-tooltip={m.title}
                              onClick={(e) => { if (isAdmin && onMeetingClick) { e.stopPropagation(); onMeetingClick(m); } }}
                            ><MeetingIcon size={12} /></span>
                          ))}
                        </div>
                      )}

                      {!mini && dayShifts.slice(0, shown).map((shift, j) => {
                        const type = shift.type || 'travail';
                        const fullName = shift.last_name
                          ? `${shift.first_name} ${shift.last_name}`
                          : null;
                        const initials = fullName
                          ? `${shift.first_name?.[0] ?? ''}${shift.last_name?.[0] ?? ''}`.toUpperCase()
                          : null;
                        const hours = type === 'travail'
                          ? `${shortTime(shift.start_time)} – ${shortTime(shift.end_time)}`
                          : TYPE_LABELS[type];

                        const sameRun = (other) =>
                          other && other.user_id === shift.user_id && (other.type || 'travail') === type;
                        const isRest = type === 'repos';
                        const continuesPrev = type !== 'travail' && !isRest && di > 0
                          && rowDayShifts[di - 1].some(sameRun);
                        const continuesNext = type !== 'travail' && !isRest && di < 6
                          && rowDayShifts[di + 1].some(sameRun);
                        const showLabel = !continuesPrev;

                        const isWorkShift = type === 'travail';
                        // Un créneau de travail prend la couleur de son horaire type ;
                        // un congé/absence est gris rayé (.shift-non-work).
                        const style = isWorkShift ? shiftColorVar(shift) : undefined;
                        const runClass = `${continuesPrev ? ' continues-prev' : ''}${continuesNext ? ' continues-next' : ''}`;
                        const timeTypeClass = isWorkShift ? ' shift-colored' : '';

                        return (
                          <div
                            key={j}
                            className={`month-shift-badge${isRest ? ' shift-rest' : (!isWorkShift ? ' shift-non-work' : '')}${timeTypeClass}${runClass}`}
                            style={style}
                            onClick={(e) => {
                              // Gérant : le créneau s'ouvre ; sinon le clic choisit le jour
                              if (isAdmin && onShiftClick) { e.stopPropagation(); onShiftClick(shift); }
                            }}
                            data-tooltip={`${fullName ? `${fullName} · ` : ''}${hours}${(shift.visit ?? shift.siteMark) ? ` · À ${(shift.visit ?? shift.siteMark).name}` : ''}`}
                          >
                            {initials && showLabel && (
                              <span className="badge-avatar">
                                {initials}
                              </span>
                            )}
                            {showLabel && <span className="badge-hours">{hours}</span>}
                            {/* Gérant : le magasin est dans la bulle (nom seul, sans pastille, 7 déc. 2026) */}
                            {!isAdmin && <ChipSiteDot shift={shift} />}
                            {isAdmin && (
                              <button
                                className="shift-delete-btn-inline shift-trash"
                                onClick={(e) => { e.stopPropagation(); onShiftDelete?.(shift); }}
                                data-tooltip="Supprimer"
                                aria-label="Supprimer"
                              ><TrashIcon /></button>
                            )}
                          </div>
                        );
                      })}

                      {!mini && hidden > 0 && (
                        <div className="month-overflow">+{hidden} autre{hidden > 1 ? 's' : ''}</div>
                      )}
                      {!mini && dayMeetings.map((m) => (
                        <MeetingTag key={m.id} meeting={m} onClick={isAdmin ? onMeetingClick : undefined} />
                      ))}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>

      {/* Détail du jour choisi */}
      <DayDetail
        openDays={openDays}
        className="day-detail--desktop"
        tinted
        dateStr={selected}
        shifts={sortDayShifts(getShiftsForDay(selected), isMe)}
        meetings={getMeetingsForDay(selected)}
        showNames={isAdmin || team}
        isMe={isMe}
        isAdmin={isAdmin}
        onShiftClick={onShiftClick}
        onShiftDelete={onShiftDelete}
        onAddShift={onAddShift}
        onMeetingClick={onMeetingClick}
        holidayRules={holidayRules}
      />
    </>
  );
}