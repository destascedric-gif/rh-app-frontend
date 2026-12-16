import { useState, useRef, useLayoutEffect } from 'react';
import ShiftCard from './ShiftCard';
import MeetingTag from './MeetingTag';
import SiteVisit, { StoreIcon } from './SiteVisit';
import { meetingsOn, meetingExtraMinutes } from './meetingUtils';
import { holidayInfo } from '../../utils/holidays';
import { isClosedDay } from '../../utils/openDays';
import { frDecimal } from '../../utils/formatNumber';
import { toISO } from './weekDays';

// Hauteur d'une ligne d'employé sur ordinateur (px), pour savoir si la semaine tient
const ROW_H = 64;


const DAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const formatDayHeader = (date, openDays, holidayRules) => {
  const dow      = date.getDay();
  const idx      = dow === 0 ? 6 : dow - 1;
  const day      = DAY_LABELS[idx];
  const num      = date.getDate();
  const isToday  = toISO(date) === toISO(new Date());
  // Jour de fermeture de la boutique (par défaut samedi et dimanche)
  // Jour férié : fermé (grisé comme un jour de fermeture) ou ouvert (jour normal)
  const info      = holidayInfo(toISO(date), holidayRules);
  const holiday   = info?.name ?? null;
  const holidayClosed = Boolean(info && !info.open);
  const isWeekend = isClosedDay(date, openDays) || holidayClosed;
  return { day, num, isToday, isWeekend, holiday, holidayClosed };
};

// En-tête d'un jour : « Férié » sur la même ligne que le nom du jour, pour
// ne pas agrandir l'en-tête ; le nom de la fête s'affiche au survol. Même
// principe pour « Fermé » (jour de fermeture de la boutique).
const DayHeader = ({ date, openDays, holidayRules }) => {
  const { day, num, isToday, isWeekend, holiday, holidayClosed } = formatDayHeader(date, openDays, holidayRules);
  return (
    <th
      className={`week-th-day${isToday ? ' today' : ''}${isWeekend ? ' weekend' : ''}${holiday ? ' holiday' : ''}`}
      title={holiday ? `Jour férié : ${holiday}, ${holidayClosed ? 'boutique fermée (ni travail ni repos)' : 'boutique ouverte'}` : undefined}
    >
      <span className="week-day-name">{day}{holiday
        ? <span className="week-day-holiday"> · Férié{holidayClosed ? '' : ' ouvert'}</span>
        : isWeekend && <span className="week-day-closed"> · Fermé</span>}</span>
      <span className="week-day-num">{num}</span>
    </th>
  );
};

// Multi-magasins (5 déc. 2026) : dans l'onglet d'un magasin, le créneau
// qu'une personne fait dans un autre magasin ce jour-là (shift.away = ce
// magasin). Grisé et non modifiable ici : un seul créneau par jour.
const hhmm = (t) => String(t ?? '').slice(0, 5);
const AwayCard = ({ shift, tiny }) => (
  <div
    className={`away-card${tiny ? ' away-card--tiny' : ''}`}
    title={`Travaille à ${shift.away.name} ce jour-là (${hhmm(shift.start_time)} – ${hhmm(shift.end_time)}). Se modifie dans l'onglet ${shift.away.name}.`}
  >
    <span className="away-card-site">
      {/* Téléphone : une petite boutique (le nom ne tient pas) ; ordinateur :
          le nom seul (refonte du 7 déc. 2026, magasins sans couleur) */}
      {tiny
        ? <StoreIcon size={12} />
        : <span className="away-card-name">À {shift.away.name}</span>}
    </span>
    {!tiny && <span className="away-card-time">{hhmm(shift.start_time)} – {hhmm(shift.end_time)}</span>}
  </div>
);

// Poignée de réorganisation des employés (glisser-déposer une ligne) : six
// points façon « grip », reconnaissable comme prise en main sans texte.
const DragHandleIcon = () => (
  <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">
    <circle cx="2.5" cy="2.5" r="1.5" />
    <circle cx="7.5" cy="2.5" r="1.5" />
    <circle cx="2.5" cy="8"   r="1.5" />
    <circle cx="7.5" cy="8"   r="1.5" />
    <circle cx="2.5" cy="13.5" r="1.5" />
    <circle cx="7.5" cy="13.5" r="1.5" />
  </svg>
);

// showTotals = false et currentUserId : planning de l'équipe vu par un
// employé (pas de colonne Total, sa propre ligne mise en avant)
// onReorder(draggedEmpId, targetEmpId) : fourni uniquement côté gérant,
// permet de glisser une ligne employé pour la remonter ou la descendre.
// phone : semaine du gérant sur téléphone, façon Google Agenda (11 nov.
// 2026) — toute la semaine tient dans l'écran sans défilement de côté :
// prénom seul avec le total de la semaine dessous (pas de colonne Total),
// cases étroites (horaires sans pause, libellés courts).
// shiftOnClosedDay(shift, date) : créneau posé un jour où son magasin est
// fermé (onglet « Tous » avec plusieurs magasins) ; par défaut, jours
// d'ouverture de l'entreprise.
export default function WeekView({ days, shifts, meetings = [], countMeetings = false, employees, isAdmin, onShiftClick, onShiftDelete, onTemplateDrop, onMeetingClick, showTotals = true, currentUserId = null, onReorder, openDays, holidayRules = false, phone = false, shiftOnClosedDay = null }) {
  const [dragOverCell, setDragOverCell] = useState(null);

  // Semaine resserrée (11 nov. 2026, question de Cédric : « avec 7, 8, 9
  // employés, ça tiendra ? ») : si les lignes normales dépassent l'écran,
  // on cache la pause et le poste (visibles au survol / dans la fiche) pour
  // des lignes plus basses. Au-delà d'une dizaine de personnes sur un petit
  // écran, la page défile.
  const gridRef = useRef(null);
  const [dense, setDense] = useState(false);
  const nRows = employees?.length ?? 0;
  useLayoutEffect(() => {
    if (!employees || phone) return undefined;
    const compute = () => {
      const g = gridRef.current;
      if (!g) return;
      const top = g.getBoundingClientRect().top + window.scrollY;
      const headH = g.querySelector('thead')?.offsetHeight ?? 60;
      setDense(top + headH + nRows * ROW_H + 20 > window.innerHeight && nRows > 1);
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, [employees, phone, nRows]);
  const [draggedEmpId, setDraggedEmpId] = useState(null);
  const [dragOverEmpId, setDragOverEmpId] = useState(null);

  const getShiftForUserAndDay = (userId, dateStr) =>
    shifts.find(s => s.user_id === userId && s.date?.slice(0, 10) === dateStr);

  const getShiftForDay = (dateStr) =>
    shifts.find(s => s.date?.slice(0, 10) === dateStr);

  // Total des heures nettes travaillées sur la semaine affichée, pour
  // repérer en un coup d'œil une charge trop haute ou trop basse.
  const getWeeklyTotal = (userId) =>
    days.reduce((sum, d) => {
      const shift = getShiftForUserAndDay(userId, toISO(d));
      const isWorkShift = shift && (!shift.type || shift.type === 'travail');
      // Réunions hors créneau, si l'entreprise les compte comme travail
      const meetingHours = countMeetings ? meetingExtraMinutes(meetings, shift, userId, toISO(d)) / 60 : 0;
      return sum + (isWorkShift ? (shift.net_hours ?? 0) : 0) + meetingHours;
    }, 0);
  // Heures faites dans d'autres magasins (onglet d'un magasin) : le total
  // reste celui de tous les magasins, « dont … h ici » précise la part du magasin
  const getAwayTotal = (userId) =>
    days.reduce((sum, d) => {
      const shift = getShiftForUserAndDay(userId, toISO(d));
      return sum + (shift?.away ? (shift.net_hours ?? 0) : 0);
    }, 0);

  // Un congé/repos/absence qui se poursuit la veille/le lendemain (même
  // employé, même type) est affiché relié plutôt que comme des cases
  // séparées répétées (façon Google Agenda).
  const getRunEdges = (userId, dayIndex) => {
    const shift = getShiftForUserAndDay(userId, toISO(days[dayIndex]));
    const type  = shift?.type || 'travail';
    if (!shift || type === 'travail') return { continuesPrev: false, continuesNext: false };

    const sameType = (other) => other && (other.type || 'travail') === type;
    const prev = dayIndex > 0 ? getShiftForUserAndDay(userId, toISO(days[dayIndex - 1])) : null;
    const next = dayIndex < days.length - 1 ? getShiftForUserAndDay(userId, toISO(days[dayIndex + 1])) : null;
    return { continuesPrev: sameType(prev), continuesNext: sameType(next) };
  };

  // ── Vue admin ──
  if (employees) {
    // Sur téléphone, le total passe sous le prénom (pas de colonne)
    const totalCol = showTotals && !phone;
    return (
      <div ref={gridRef} className={`week-grid${phone ? ' week-grid--phone' : ''}${dense && !phone ? ' week-grid--dense' : ''}`}>
        <table className="week-table">
          <colgroup>
            <col className="col-emp" />
            {days.map((_, i) => <col key={i} className="col-day" />)}
            {totalCol && <col className="col-total" />}
          </colgroup>
          <thead>
            <tr>
              <th className="week-th-emp" />
              {days.map((d, i) => <DayHeader key={i} date={d} openDays={openDays} holidayRules={holidayRules} />)}
              {totalCol && <th className="week-th-total">Total</th>}
            </tr>
          </thead>
          <tbody>
            {employees.map((emp) => {
              const isDraggedRow = draggedEmpId === emp.id;
              const isDropTarget = dragOverEmpId === emp.id && draggedEmpId && draggedEmpId !== emp.id;
              return (
                <tr
                  key={emp.id}
                  className={[
                    emp.id === currentUserId ? 'week-row-me' : '',
                    isDraggedRow ? 'week-row-dragging' : '',
                    isDropTarget ? 'week-row-drag-over' : '',
                  ].filter(Boolean).join(' ') || undefined}
                  onDragOver={(e) => { if (onReorder && draggedEmpId) { e.preventDefault(); setDragOverEmpId(emp.id); } }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (onReorder && draggedEmpId && draggedEmpId !== emp.id) onReorder(draggedEmpId, emp.id);
                    setDraggedEmpId(null);
                    setDragOverEmpId(null);
                  }}
                >
                  <td className="week-td-emp">
                    <div className="week-td-emp-inner">
                      {onReorder && (
                        <span
                          className="week-drag-handle"
                          draggable
                          onDragStart={(e) => { setDraggedEmpId(emp.id); e.dataTransfer.effectAllowed = 'move'; }}
                          onDragEnd={() => { setDraggedEmpId(null); setDragOverEmpId(null); }}
                          role="button"
                          tabIndex={-1}
                          aria-label={`Réorganiser ${emp.first_name} ${emp.last_name}`}
                          title="Glisser pour réorganiser"
                        >
                          <DragHandleIcon />
                        </span>
                      )}
                      {phone ? (
                        <div className="week-emp-phone">
                          <div className="emp-name">{emp.first_name}</div>
                          {showTotals && <div className="emp-week-total">{frDecimal(getWeeklyTotal(emp.id))} h</div>}
                        </div>
                      ) : (
                        <div>
                          <div className="emp-name">{emp.first_name} {emp.last_name}</div>
                          {emp.fromSite ? (
                            <div className="emp-email emp-from-site">
                              {emp.fromSite.label ?? `Vient de ${emp.fromSite.name}`}
                            </div>
                          ) : (
                            <div className="emp-email">{emp.id === currentUserId ? 'Vous' : emp.job_title}</div>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                  {days.map((d, i) => {
                    const dateStr    = toISO(d);
                    const shift      = getShiftForUserAndDay(emp.id, dateStr);
                    const isPast     = d < new Date(new Date().setHours(0, 0, 0, 0));
                    const { isWeekend, holiday, holidayClosed } = formatDayHeader(d, openDays, holidayRules);
                    const { continuesPrev, continuesNext } = getRunEdges(emp.id, i);
                    const cellKey    = `${emp.id}-${dateStr}`;
                    const isDragOver = dragOverCell === cellKey;
                    const cellMeetings = meetingsOn(meetings, dateStr, emp.id);
                    // Case prise par un autre magasin : on n'y dépose rien
                    const canDrop = Boolean(onTemplateDrop) && !shift?.away;
                    return (
                      <td
                        key={i}
                        className={`week-td-cell${shift ? ' has-shift' : ''}${shift?.away ? ' away' : ''}${isPast ? ' past' : ''}${isWeekend ? ' weekend' : ''}${holiday ? ' holiday' : ''}${isDragOver ? ' drag-over' : ''}`}
                        // Repères pour le glisser au doigt (touchTemplateDrag)
                        data-drop-emp={canDrop ? emp.id : undefined}
                        data-drop-date={canDrop ? dateStr : undefined}
                        onDragOver={(e) => { if (canDrop) e.preventDefault(); }}
                        onDragEnter={(e) => { if (canDrop) { e.preventDefault(); setDragOverCell(cellKey); } }}
                        onDragLeave={() => setDragOverCell((k) => (k === cellKey ? null : k))}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverCell(null);
                          if (!canDrop) return;
                          const raw = e.dataTransfer.getData('application/json');
                          if (!raw) return;
                          onTemplateDrop(emp.id, dateStr, JSON.parse(raw));
                        }}
                      >
                        {shift?.away ? (
                          <AwayCard shift={shift} tiny={phone} />
                        ) : shift ? (
                          <ShiftCard
                            shift={shift}
                            isAdmin={isAdmin}
                            compact={true}
                            tiny={phone}
                            continuesPrev={continuesPrev}
                            continuesNext={continuesNext}
                            onClick={() => isAdmin && onShiftClick?.(shift)}
                            onDelete={onShiftDelete}
                          />
                        ) : cellMeetings.length === 0 && (
                          <div className="cell-empty">{holidayClosed ? 'Férié' : isWeekend ? 'Fermé' : '—'}</div>
                        )}
                        {isAdmin && shift && !shift.away && (shift.type || 'travail') === 'travail'
                          && (holidayClosed || (shiftOnClosedDay ? shiftOnClosedDay(shift, d) : isWeekend)) && (
                          <span className="week-closed-warn" title={holidayClosed ? 'Créneau placé un jour férié où la boutique est fermée' : 'Créneau placé un jour de fermeture'}>
                            {holidayClosed ? 'Férié fermé' : 'Jour fermé'}
                          </span>
                        )}
                        {isAdmin && shift?.type === 'repos' && holidayClosed && (
                          <span className="week-closed-warn" title="Un jour férié où la boutique est fermée n'est pas un jour de repos du salarié : laissez la case vide">
                            Férié, pas un repos
                          </span>
                        )}
                        {cellMeetings.map((m) => (
                          <MeetingTag key={m.id} meeting={m} onClick={isAdmin ? onMeetingClick : undefined} />
                        ))}
                      </td>
                    );
                  })}
                  {totalCol && (() => {
                    const total = getWeeklyTotal(emp.id);
                    const away = getAwayTotal(emp.id);
                    return (
                      <td className="week-td-total" title={away > 0 ? 'Total de la semaine, tous magasins compris' : undefined}>
                        {frDecimal(total)} h
                        {away > 0 && <span className="week-total-here">dont {frDecimal(total - away)} h ici</span>}
                      </td>
                    );
                  })()}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  // ── Vue employé ──
  return (
    <div className="week-grid">
      <table className="week-table">
        <colgroup>
          {days.map((_, i) => <col key={i} className="col-day" />)}
        </colgroup>
        <thead>
          <tr>
            {days.map((d, i) => <DayHeader key={i} date={d} openDays={openDays} holidayRules={holidayRules} />)}
          </tr>
        </thead>
        <tbody>
          <tr>
            {days.map((d, i) => {
              const dateStr = toISO(d);
              const shift   = getShiftForDay(dateStr);
              const { isWeekend, holiday, holidayClosed } = formatDayHeader(d, openDays, holidayRules);
              const dayMeetings = meetingsOn(meetings, dateStr);

              const type = shift?.type || 'travail';
              const sameType = (other) => other && (other.type || 'travail') === type;
              const prevShift = i > 0 ? getShiftForDay(toISO(days[i - 1])) : null;
              const nextShift = i < days.length - 1 ? getShiftForDay(toISO(days[i + 1])) : null;
              const continuesPrev = shift && type !== 'travail' && sameType(prevShift);
              const continuesNext = shift && type !== 'travail' && sameType(nextShift);

              return (
                <td key={i} className={`week-td-cell${shift ? ' has-shift' : ''}${isWeekend ? ' weekend' : ''}${holiday ? ' holiday' : ''}`}>
                  {shift
                    ? <ShiftCard shift={shift} isAdmin={false} compact={true} continuesPrev={continuesPrev} continuesNext={continuesNext} />
                    : dayMeetings.length === 0 && <div className="cell-empty">{holidayClosed ? 'Férié' : isWeekend ? 'Fermé' : '—'}</div>
                  }
                  {shift?.visit && <SiteVisit site={shift.visit} compact />}
                  {dayMeetings.map((m) => <MeetingTag key={m.id} meeting={m} />)}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}