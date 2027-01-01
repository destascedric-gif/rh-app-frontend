import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRecap, fetchRecapFile, saveBlob } from '../api/recap';
import PageHeader from '../components/PageHeader';
import RecapItemsModal from '../components/recap/RecapItemsModal';
import RecapSendModal from '../components/recap/RecapSendModal';
import RecapChangesModal from '../components/recap/RecapChangesModal';
import {
  fmtHours, euros, shortDate, rangeLabel, rangesLabel, monthKey, addMonths, ofMonth,
  defaultMonth, sentAtLabel, contractLabel, absenceTone,
} from '../components/recap/recapFormat';

// ─────────────────────────────────────────────
// RÉCAP DE PAIE POUR L'EXPERT-COMPTABLE (6 déc. 2026, remplace la page Paie)
// Maquettes validées par Cédric : Maquette design/Récap de paie (6 déc 2026)/.
// Heures et absences viennent du planning et des congés validés ; le gérant
// ajoute primes, acomptes et remarques, vérifie l'aperçu et envoie.
// ─────────────────────────────────────────────

const INFO_KEY = 'orgaly_recap_info';
const readInfoOpen = () => {
  try { return localStorage.getItem(INFO_KEY) !== 'closed'; } catch { return true; }
};

const dash = <span className="rc-dash">—</span>;
const days = (n) => `${String(n).replace('.', ',')} j`;

export default function RecapPaie() {
  const { token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const asked = searchParams.get('mois');
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked ?? '') ? asked : defaultMonth();
  const maxMonth = addMonths(monthKey(new Date()), 1);

  const [data, setData] = useState(null);
  const [loadedMonth, setLoadedMonth] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [infoOpen, setInfoOpen] = useState(readInfoOpen);
  const [itemsFor, setItemsFor] = useState(null);   // id du salarié
  const [sendOpen, setSendOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Lecture du récap du mois affiché (aussi après un ajout de prime ou un envoi)
  const load = useCallback(() => getRecap(month, token).then(
    (d) => { setData(d); setError(''); },
    (err) => setError(err.message),
  ).finally(() => setLoadedMonth(month)), [month, token]);

  useEffect(() => {
    let cancelled = false;
    getRecap(month, token).then(
      (d) => { if (!cancelled) { setData(d); setError(''); } },
      (err) => { if (!cancelled) setError(err.message); },
    ).finally(() => { if (!cancelled) setLoadedMonth(month); });
    return () => { cancelled = true; };
  }, [month, token]);

  // Menu « Télécharger » : se ferme avec un clic à côté ou Échap
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  const goMonth = (delta) => {
    setNotice('');
    setSearchParams({ mois: addMonths(month, delta) }, { replace: true });
  };

  const toggleInfo = () => {
    const next = !infoOpen;
    setInfoOpen(next);
    try { localStorage.setItem(INFO_KEY, next ? 'open' : 'closed'); } catch { /* stockage indisponible */ }
  };

  const download = async (type, version = null) => {
    setMenuOpen(false);
    try {
      const blob = await fetchRecapFile({ month, type, version }, token);
      const silae = type.startsWith('silae/');
      const base = silae ? type.replace('silae/', 'Silae-') : 'Elements-de-paie';
      saveBlob(blob, `${base}-${month}${version ? `-version-${version}` : ''}.${silae ? 'xlsx' : type}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const onSent = async (result) => {
    setSendOpen(false);
    setNotice(result.message);
    await load();
  };

  const loading = loadedMonth !== month;
  if (!data) {
    return (
      <div className="page">
        <PageHeader title="Récap de paie" />
        {error ? <div className="notif-bar notif-bar--danger">{error}</div> : <p className="tab-loading">Chargement…</p>}
      </div>
    );
  }

  const { recap, sent, changes, accountant, silae } = data;
  const lastSent = sent[0] ?? null;
  const changed = Boolean(lastSent) && changes.length > 0;
  const { rates, totals } = recap;
  const itemsEmployee = itemsFor && recap.employees.find((e) => e.id === itemsFor);

  const sentTo = (s) => (s.sentTo === accountant.accountantEmail && accountant.accountantFirm) || s.sentTo;
  const changeOf = (userId, field) => changes.find((c) => c.userId === userId && c.field === field);

  // Plusieurs magasins : salariés regroupés par magasin
  const groups = recap.sites.length >= 2
    ? [
      ...recap.sites.map((site) => ({ site, employees: recap.employees.filter((e) => e.siteId === site.id) })),
      { site: null, employees: recap.employees.filter((e) => !recap.sites.some((s) => s.id === e.siteId)) },
    ].filter((g) => g.employees.length)
    : [{ site: null, employees: recap.employees }];

  const extraLines = (lines) => {
    const shown = lines.filter(([h]) => h > 0);
    if (!shown.length) return dash;
    return shown.map(([h, rate], i) => (
      <div key={rate} className={i ? 'rc-num rc-num--next' : 'rc-num'}>{fmtHours(h)} à +{rate} %</div>
    ));
  };

  const row = (e) => {
    const hoursChange = changeOf(e.id, 'Heures travaillées');
    const primes = e.items.filter((i) => i.kind !== 'remarque');
    const notes = e.items.filter((i) => i.kind === 'remarque');
    return (
      <tr key={e.id}>
        <td>
          <div className="emp-name">{e.firstName} {e.lastName}</div>
          {e.jobTitle && <div className="emp-email">{e.jobTitle}</div>}
          {silae && (e.matricule
            ? <div className="rc-sub">Matricule {e.matricule}</div>
            : <Link className="rc-add rc-no-number" to={`/employees/${e.id}/edit`}>+ Matricule</Link>)}
          {(e.entry || e.exit) && (
            <div className="rc-moves">
              {e.entry && <span className="rc-move rc-move--in">Entrée le {shortDate(e.entry)}</span>}
              {e.exit && <span className="rc-move rc-move--out">Sortie le {shortDate(e.exit)}</span>}
            </div>
          )}
        </td>
        <td className="rc-nowrap">
          {contractLabel(e)}
          {e.fixedPay && e.monthlySalary > 0 && <div className="rc-sub">{euros(e.monthlySalary)} brut par mois</div>}
        </td>
        <td>
          {e.fixedPay ? dash : <span className="rc-num">{fmtHours(e.hours)}</span>}
          {hoursChange && <div className="rc-sub rc-sub--before">avant : {hoursChange.before}</div>}
          {(e.holidaysWorked ?? []).map((h) => (
            <div key={h.date} className="rc-sub rc-holiday-worked" title={h.mayDay ? '1er mai travaillé : payé double (article L3133-6 du Code du travail)' : `Jour férié travaillé (${h.name})`}>
              dont {fmtHours(h.hours)} le {shortDate(h.date)} (férié{h.mayDay ? ', payé double' : ''})
            </div>
          ))}
        </td>
        <td>{extraLines([[e.overtime.tier1, rates.tier1], [e.overtime.tier2, rates.tier2]])}</td>
        <td>{extraLines([[e.complementary.low, rates.complementaryLow], [e.complementary.high, rates.complementaryHigh]])}</td>
        <td>
          {e.absences.length === 0 ? dash : e.absences.map((a) => (
            <div key={a.key} className="rc-abs-block">
              <span className={`rc-abs ${absenceTone(a.key)}`} title={a.unit === 'ouvres' ? 'En jours ouvrés' : 'En jours calendaires'}>
                {a.label} · {days(a.days)}
              </span>
              <div className="rc-sub">{rangesLabel(a.ranges)}</div>
            </div>
          ))}
        </td>
        <td>
          <div className="rc-items-cell">
            {primes.map((i) => (
              <span key={i.id} className={`rc-prime${i.kind === 'prime' ? '' : ' rc-prime--acompte'}`}>
                {i.kind === 'tickets' ? `Tickets resto · ${i.quantity}` : `${i.kind === 'acompte' ? 'Acompte' : i.label} · ${euros(i.amount)}`}
              </span>
            ))}
            {notes.map((i) => <div key={i.id} className="rc-sub rc-note">{i.note}</div>)}
            <button type="button" className="rc-add" onClick={() => setItemsFor(e.id)}>
              {e.items.length ? 'Modifier' : '+ Ajouter'}
            </button>
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="page rc-page">
      <PageHeader title="Récap de paie" />

      {/* Explication repliable : le « i » sert de bouton (choix de Cédric, 6 déc.) */}
      <div className="rc-info">
        <button
          type="button"
          className={`rc-i${infoOpen ? ' on' : ''}`}
          onClick={toggleInfo}
          aria-expanded={infoOpen}
          title={infoOpen ? 'Masquer l\'explication' : 'Comment ça marche ?'}
          aria-label={infoOpen ? 'Masquer l\'explication' : 'Comment ça marche ?'}
        >i</button>
        {infoOpen && (
          <span>
            Heures et absences viennent du planning et des congés validés. Ajoutez les primes,
            puis envoyez le récap : votre comptable fait les bulletins.
          </span>
        )}
      </div>

      <section className={`payroll-banner rc-banner${loading ? ' is-loading' : ''}`}>
        <div className="payroll-banner-period">
          <button type="button" className="payroll-nav" onClick={() => goMonth(-1)} aria-label="Mois précédent">←</button>
          <div>
            <h2>Récap {ofMonth(month)} {month.slice(0, 4)}</h2>
            <p>Semaines {rangeLabel({ start: recap.period.weeksStart, end: recap.period.weeksEnd })}</p>
            {lastSent && (
              <div className="rc-sent" title={`Envoyé à ${sentTo(lastSent)}${lastSent.copyTo ? `, copie à ${lastSent.copyTo}` : ''}`}>
                ✓ {lastSent.version > 1 ? 'Version corrigée envoyée' : 'Envoyé'} le {sentAtLabel(lastSent.sentAt)}
                {lastSent.simulated && ' (démo)'}
              </div>
            )}
          </div>
          <button type="button" className="payroll-nav" onClick={() => goMonth(1)} aria-label="Mois suivant"
                  disabled={month >= maxMonth}>→</button>
        </div>
        <div className="payroll-banner-stat">
          <strong>{fmtHours(totals.hours)}</strong>
          <span>Heures travaillées</span>
        </div>
        <div className="payroll-banner-stat">
          <strong>{fmtHours(totals.extra)}</strong>
          <span>Heures sup. et compl.</span>
        </div>
        <div className="rc-banner-actions">
          <div className="rc-menu-wrap" ref={menuRef}>
            <button type="button" className="rc-btn-light" onClick={() => setMenuOpen((o) => !o)}
                    aria-expanded={menuOpen} aria-haspopup="menu">
              Télécharger <span className="rc-caret">▾</span>
            </button>
            {menuOpen && (
              <div className="rc-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => download('pdf')}>Récap en PDF</button>
                <button type="button" role="menuitem" onClick={() => download('xlsx')}>Récap en Excel</button>
                {silae && (
                  <>
                    <div className="rc-menu-title">Fichiers à importer dans Silae</div>
                    {silae.map((f) => (
                      <button key={f.key} type="button" role="menuitem" onClick={() => download(`silae/${f.key}`)}>
                        {f.label}{!f.attached && <span className="rc-menu-empty"> · rien ce mois-ci</span>}
                      </button>
                    ))}
                  </>
                )}
                {sent.length > 0 && (
                  <>
                    <div className="rc-menu-title">Ce qui a été envoyé</div>
                    {sent.map((s) => (
                      <div key={s.version} className="rc-menu-version">
                        <span>{s.version > 1 ? `Version ${s.version}` : 'Envoi'} du {sentAtLabel(s.sentAt)}</span>
                        <button type="button" role="menuitem" onClick={() => download('pdf', s.version)}>PDF</button>
                        <button type="button" role="menuitem" onClick={() => download('xlsx', s.version)}>Excel</button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
          {!lastSent && (
            <button type="button" className="btn-primary payroll-banner-cta" onClick={() => setSendOpen(true)}
                    disabled={recap.employees.length === 0}>
              Envoyer au comptable
            </button>
          )}
          {changed && (
            <button type="button" className="btn-primary payroll-banner-cta" onClick={() => setSendOpen(true)}>
              Renvoyer une version corrigée
            </button>
          )}
          {lastSent && !changed && (
            <button type="button" className="rc-btn-light" onClick={() => setSendOpen(true)}>Renvoyer</button>
          )}
        </div>
      </section>

      {changed && (
        <div className="rc-changed" role="status">
          <span className="rc-changed-mark">!</span>
          <span>
            <b>Le récap a changé depuis l'envoi.</b>{' '}
            <button type="button" className="rc-link" onClick={() => setChangesOpen(true)}>Voir ce qui a changé</button>
          </span>
        </div>
      )}

      {error && <div className="notif-bar notif-bar--danger">{error}</div>}
      {notice && <div className="notif-bar notif-bar--success" role="status">{notice}</div>}

      {/* Jours fériés du mois (16 déc. 2026) : fermé = payé, ni repos ni absence */}
      {(recap.holidays ?? []).length > 0 && (
        <p className="rc-holidays">
          {recap.holidays.map((h, i) => (
            <span key={h.date}>
              {i > 0 && ' · '}
              <b>{h.name} ({shortDate(h.date)})</b> : {h.open === null && h.sites
                ? `fermé à ${h.sites.filter((x) => !x.open).map((x) => x.name).join(', ')}, ouvert à ${h.sites.filter((x) => x.open).map((x) => x.name).join(', ')}`
                : h.open
                  ? 'boutique ouverte, heures faites signalées au comptable'
                  : 'boutique fermée, jour payé (ni repos ni absence)'}
            </span>
          ))}
          {' · '}<Link to="/parametres?rubrique=holidays">Modifier</Link>
        </p>
      )}

      {recap.employees.length === 0 ? (
        <p className="empty-state">Aucun salarié dans ce récap.</p>
      ) : (
        <div className={`table-wrap rc-table-wrap${loading ? ' is-loading' : ''}`}>
          <table className="rh-table rc-table">
            <thead>
              <tr>
                <th>Salarié</th>
                <th>Contrat</th>
                <th>Heures travaillées</th>
                <th>Heures sup.</th>
                <th>Heures compl.</th>
                <th>Absences</th>
                <th>Primes et remarques</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g.site?.id ?? 'autres'}>
                  {g.site && (
                    <tr className="rc-group">
                      <td colSpan={7}>
                        {g.site.name}
                        <span className="rc-group-count">{g.employees.length} personne{g.employees.length > 1 ? 's' : ''}</span>
                      </td>
                    </tr>
                  )}
                  {g.employees.map(row)}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="rc-foot">
        {accountant.accountantEmail ? (
          <>
            Expert-comptable : {[accountant.accountantFirm, accountant.accountantEmail].filter(Boolean).join(' · ')} ·{' '}
            <Link to="/parametres?rubrique=accountant">Modifier dans Paramètres</Link>
          </>
        ) : (
          <>
            Aucun expert-comptable indiqué.{' '}
            <Link to="/parametres?rubrique=accountant">L'ajouter dans Paramètres</Link>
          </>
        )}
      </p>

      {itemsEmployee && (
        <RecapItemsModal employee={itemsEmployee} month={month} silae={Boolean(silae)} onClose={() => setItemsFor(null)} onChanged={load} />
      )}
      {sendOpen && (
        <RecapSendModal month={month} data={data} onClose={() => setSendOpen(false)} onSent={onSent} />
      )}
      {changesOpen && lastSent && (
        <RecapChangesModal
          changes={changes}
          lastSent={lastSent}
          onClose={() => setChangesOpen(false)}
          onResend={() => { setChangesOpen(false); setSendOpen(true); }}
        />
      )}
    </div>
  );
}
