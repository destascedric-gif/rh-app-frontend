import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  getOwnerCompany, setOwnerCompanyAi, setOwnerCompanyPayroll, setOwnerCompanyMultiSite, setOwnerCompanyQrClock,
  deleteOwnerCompany,
} from '../../api/owner';
import { PageHead, CardHead, Chart, JournalCard, PlanPill, Icon } from './PilotageUi';
import { fmtDate, fmtEuro, fmtMonth, activityLabel, plural, isStale } from './pilotageUtils';

// Fiche d'une entreprise : uniquement des nombres (jamais les noms des
// salariés, leurs horaires ou leurs demandes).
// Version compacte (16 nov. 2026, proposition A choisie par Cédric) : une
// ligne de pastilles au lieu des grandes cases, l'interrupteur IA en haut,
// les 5 dernières actions avec « Tout voir ».
export default function PilEntreprise() {
  const { id } = useParams();
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [aiSaving, setAiSaving] = useState(false);
  const [aiError, setAiError] = useState('');
  const [payrollSaving, setPayrollSaving] = useState(false);
  const [payrollError, setPayrollError] = useState('');
  const [multiSiteSaving, setMultiSiteSaving] = useState(false);
  const [multiSiteError, setMultiSiteError] = useState('');
  const [qrSaving, setQrSaving] = useState(false);
  const [qrError, setQrError] = useState('');
  const [showTop, setShowTop] = useState(false);
  // Fermeture du compte à la demande du client (4 déc. 2026)
  const navigate = useNavigate();
  const [closing, setClosing] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getOwnerCompany(id, token)
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [id, token]);

  // Interrupteur « IA avancée » (16 nov. 2026) : Cédric active l’option
  // lui-même après une demande du gérant (bouton de sa page Abonnement)
  const toggleAi = async () => {
    if (data.company.ai_planning_enabled
      && !window.confirm(`Couper l’option IA avancée pour ${data.company.name} ? Le bouton « Générer avec l’IA » disparaîtra de son planning.`)) return;
    setAiSaving(true);
    setAiError('');
    try {
      const r = await setOwnerCompanyAi(id, !data.company.ai_planning_enabled, token);
      setData((d) => ({ ...d, company: { ...d.company, ...r } }));
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiSaving(false);
    }
  };

  // Interrupteur « Paie » (2 déc. 2026) : la paie est cachée par défaut ;
  // Cédric l’active après avoir prévenu le gérant que les bulletins sont
  // indicatifs. Couper n’efface aucun bulletin.
  const togglePayroll = async () => {
    const on = data.company.payroll_enabled;
    const question = on
      ? `Couper la paie pour ${data.company.name} ? Le menu « Paie » et les bulletins disparaîtront de son logiciel (rien n’est effacé).`
      : `Activer la paie pour ${data.company.name} ? As-tu bien prévenu le gérant que les bulletins sont indicatifs (pas de vraies fiches de paie) ?`;
    if (!window.confirm(question)) return;
    setPayrollSaving(true);
    setPayrollError('');
    try {
      const r = await setOwnerCompanyPayroll(id, !on, token);
      setData((d) => ({ ...d, company: { ...d.company, ...r } }));
    } catch (err) {
      setPayrollError(err.message);
    } finally {
      setPayrollSaving(false);
    }
  };

  // Interrupteur « Magasins » (5 déc. 2026) : fonction réservée au début ;
  // Cédric l’active pour une entreprise qui a plusieurs magasins. Couper
  // garde les magasins déjà créés (le gérant ne peut plus en ajouter).
  const toggleMultiSite = async () => {
    const on = data.company.multi_site_enabled;
    const question = on
      ? `Couper les magasins multiples pour ${data.company.name} ? Elle ne pourra plus ajouter de magasin (rien n’est effacé).`
      : `Activer les magasins multiples pour ${data.company.name} ? Le gérant verra « Magasins » dans ses Paramètres.`;
    if (!window.confirm(question)) return;
    setMultiSiteSaving(true);
    setMultiSiteError('');
    try {
      const r = await setOwnerCompanyMultiSite(id, !on, token);
      setData((d) => ({ ...d, company: { ...d.company, ...r } }));
    } catch (err) {
      setMultiSiteError(err.message);
    } finally {
      setMultiSiteSaving(false);
    }
  };

  // Interrupteur « Pointage QR » (6 déc. 2026) : fonction réservée au début.
  // Couper n'efface rien, mais les affiches imprimées ne marchent plus.
  const toggleQrClock = async () => {
    const on = data.company.qr_clock_enabled;
    const question = on
      ? `Couper le pointage par QR code pour ${data.company.name} ? Les affiches imprimées ne marcheront plus (rien n’est effacé).`
      : `Activer le pointage par QR code pour ${data.company.name} ? Le gérant verra « Pointage » dans ses Paramètres (affiche à imprimer).`;
    if (!window.confirm(question)) return;
    setQrSaving(true);
    setQrError('');
    try {
      const r = await setOwnerCompanyQrClock(id, !on, token);
      setData((d) => ({ ...d, company: { ...d.company, ...r } }));
    } catch (err) {
      setQrError(err.message);
    } finally {
      setQrSaving(false);
    }
  };

  // Suppression définitive (le nom retapé est revérifié par le serveur)
  const removeCompany = async (e) => {
    e.preventDefault();
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteOwnerCompany(id, confirmName, token);
      navigate('/pilotage/entreprises');
    } catch (err) {
      setDeleteError(err.message);
      setDeleting(false);
    }
  };

  const back = { to: '/pilotage/entreprises', label: 'Toutes les entreprises' };
  if (error) return <><PageHead title="Entreprise" back={back} /><div className="pil-card pil-error">{error}</div></>;
  if (!data) return <><PageHead title="Entreprise" back={back} /><div className="pil-loading">Chargement…</div></>;

  const c = data.company;
  const p = data.pricing;
  // Comptés dans l'abonnement : salariés actifs et invitations en attente
  const billed = c.employees + c.pending_invites;
  const usage = [
    { label: 'Créneaux de planning créés', value: c.shifts_30d },
    { label: 'Demandes de congés', value: c.leaves_30d },
    { label: 'Pointages', value: c.timesheets_30d },
    { label: 'Bulletins de paie générés', value: c.payslips_30d },
    { label: 'Réunions créées', value: c.meetings_30d },
  ];
  const weekTotal = data.weeks.reduce((s, w) => s + w.count, 0);
  const stale = isStale(c.last_activity);
  const aiLabel = c.ai_planning_enabled
    ? `IA activée · ${c.ai_generations_month} / ${p.aiMonthlyGenerations} ce mois-ci`
    : c.ai_option_requested_at ? `IA désactivée · demandée le ${fmtDate(c.ai_option_requested_at)}` : 'IA désactivée';
  const price = c.billing_state === 'offert' ? 'abonnement offert pour toujours'
    : c.price_month > 0 ? `${fmtEuro(c.price_month)} HT / mois${c.billing_state === 'essai' ? ' après l’essai' : ''} (${billed} comptés)`
    : `${billed} / ${p.freeEmployees} salariés offerts`;
  const s = (n) => (n > 1 ? 's' : '');
  const sameName = (a, b) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
  const paidSubscription = c.plan === 'pro' || c.ai_billed_via_stripe;

  return (
    <>
      <header className="pil-page-head">
        <div>
          <Link to={back.to} className="pil-back"><Icon name="back" size={14} />{back.label}</Link>
          <h1>{c.name} <PlanPill state={c.billing_state} /></h1>
        </div>
        <div className="pil-head-right">
          {/* Interrupteurs côte à côte, libellés courts (demande de Cédric,
              5 déc. 2026) ; le détail (générations du mois, magasins…) est
              dans l'infobulle. */}
          <div className="pil-switches" role="group" aria-label="Options de l’entreprise">
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(c.ai_planning_enabled)}
              aria-label="Option IA avancée"
              className={`pil-switch${c.ai_planning_enabled ? ' on' : ''}`}
              disabled={aiSaving}
              onClick={toggleAi}
              title={`${aiLabel}. ${c.ai_planning_enabled ? 'Cliquer pour couper l’option IA avancée.' : 'Cliquer pour activer l’option IA avancée : le bouton « Générer avec l’IA » apparaît dans son planning.'}`}
            >
              <span className="pil-switch-track"><span className="pil-switch-knob" /></span>
              IA
              {!c.ai_planning_enabled && c.ai_option_requested_at && <span className="pil-switch-dot" aria-hidden="true" />}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(c.multi_site_enabled)}
              aria-label="Multi-magasins"
              className={`pil-switch${c.multi_site_enabled ? ' on' : ''}`}
              disabled={multiSiteSaving}
              onClick={toggleMultiSite}
              title={c.multi_site_enabled
                ? `Multi-magasins activé · ${c.sites} magasin${c.sites > 1 ? 's' : ''}. Cliquer pour couper.`
                : 'Multi-magasins désactivé. Cliquer pour activer : « Magasins » apparaît dans ses Paramètres.'}
            >
              <span className="pil-switch-track"><span className="pil-switch-knob" /></span>
              MULTI-MAG
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(c.payroll_enabled)}
              aria-label="Paie"
              className={`pil-switch${c.payroll_enabled ? ' on' : ''}`}
              disabled={payrollSaving}
              onClick={togglePayroll}
              title={c.payroll_enabled
                ? 'Paie activée. Cliquer pour couper.'
                : 'Paie désactivée. Cliquer pour activer : le menu « Paie » apparaît dans son logiciel.'}
            >
              <span className="pil-switch-track"><span className="pil-switch-knob" /></span>
              PAIE
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(c.qr_clock_enabled)}
              aria-label="Pointage par QR code"
              className={`pil-switch${c.qr_clock_enabled ? ' on' : ''}`}
              disabled={qrSaving}
              onClick={toggleQrClock}
              title={c.qr_clock_enabled
                ? 'Pointage par QR code activé. Cliquer pour couper.'
                : 'Pointage par QR code désactivé. Cliquer pour activer : « Pointage » (affiche à imprimer) apparaît dans ses Paramètres.'}
            >
              <span className="pil-switch-track"><span className="pil-switch-knob" /></span>
              QR
            </button>
          </div>
          {aiError && <p className="pil-ai-error">{aiError}</p>}
          {multiSiteError && <p className="pil-ai-error">{multiSiteError}</p>}
          {payrollError && <p className="pil-ai-error">{payrollError}</p>}
          {qrError && <p className="pil-ai-error">{qrError}</p>}
        </div>
      </header>

      {c.deletion_planned_at && (
        <div className="pil-card pil-alert">
          <span>
            <Icon name="alert" size={15} />
            Suppression prévue le {fmtDate(c.deletion_planned_at)} : personne ne s’est servi d’Orgaly depuis près de 2 ans
            (gérant prévenu le {fmtDate(c.deletion_notice_at)}{c.deletion_reminder_at ? `, rappel le ${fmtDate(c.deletion_reminder_at)}` : ''}). Une connexion suffit pour l’annuler.
          </span>
        </div>
      )}

      <div className="pil-chips">
        <span><b>{c.employees}</b> salarié{s(c.employees)} actif{s(c.employees)}</span>
        <span><b>{c.pending_invites}</b> invitation{s(c.pending_invites)} en attente</span>
        {c.inactive_employees > 0 && <span><b>{c.inactive_employees}</b> ancien{s(c.inactive_employees)} salarié{s(c.inactive_employees)}</span>}
        <span>inscrite le <b>{fmtDate(c.created_at)}</b></span>
        <span><b>{c.planning_months}</b> mois de planning{c.planning_until ? ` (jusqu’à ${fmtMonth(c.planning_until)})` : ''}</span>
        <span className="pil-chip--gold">{price}</span>
        <span className={stale ? 'pil-chip--warn' : 'pil-chip--ok'}>
          {stale ? `à relancer${c.last_activity ? ` · dernière activité le ${fmtDate(c.last_activity)}` : ''}` : `actif ${activityLabel(c.last_activity)}`}
        </span>
      </div>

      <div className="pil-row">
        <section className="pil-card pil-card--fill">
          <CardHead title="Actions par semaine" sub={`12 semaines · ${weekTotal}`} />
          <Chart
            type="bar"
            series={data.weeks.map((w) => ({ bucket: w.bucket, value: w.count }))}
            xLabel={(b) => fmtDate(`${b}T12:00:00`)}
            tip={(pt) => `Semaine du ${fmtDate(`${pt.bucket}T12:00:00`)} · ${plural(pt.value, 'action')}`}
            ariaLabel="Actions par semaine"
            height={150}
            fill
          />
        </section>

        <section className="pil-card">
          <CardHead title={showTop ? 'Actions les plus fréquentes' : 'Sur 30 jours'}>
            {data.top_actions.length > 0 && (
              <button type="button" className="pil-more" onClick={() => setShowTop((v) => !v)}>
                {showTop ? '‹ Utilisation' : 'Actions fréquentes ›'}
              </button>
            )}
          </CardHead>
          <ul className="pil-usage">
            {showTop
              ? data.top_actions.map((a) => <li key={a.label}><span>{a.label}</span><b>{a.count}</b></li>)
              : usage.map((u) => <li key={u.label}><span>{u.label}</span><b className={u.value === 0 ? 'pil-zero' : ''}>{u.value}</b></li>)}
          </ul>
        </section>
      </div>

      <JournalCard token={token} companyId={c.id} title="Journal de l’entreprise" sub="dernières actions" initialLimit={5} pageSize={50} />

      <section className="pil-card">
        <CardHead title="Fermer le compte" sub="à la demande écrite du gérant" />
        <p className="pil-note-card">
          Supprime tout de suite et pour toujours l’entreprise et toutes ses données (salariés, plannings,
          congés, pointages, bulletins). Si le gérant veut ses données, envoie-lui l’export avant.
          On garde seulement, pendant 5 ans, son nom, l’e-mail du gérant et les dates d’acceptation des CGU et CGV.
        </p>
        {paidSubscription ? (
          <p className="pil-note pil-note--warn">
            Abonnement payant en cours : résilie-le d’abord dans Stripe (avec effet immédiat), puis recharge cette page.
          </p>
        ) : !closing ? (
          <div className="pil-btns" style={{ marginTop: 12 }}>
            <button type="button" className="pil-btn-danger" onClick={() => setClosing(true)}>Supprimer l’entreprise…</button>
          </div>
        ) : (
          <form className="pil-inline-form" onSubmit={removeCompany}>
            <label>
              <span>Pour confirmer, tape le nom de l’entreprise : <b className="pil-danger-name">{c.name}</b></span>
              <input
                className="pil-input"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                autoComplete="off"
                autoFocus
              />
            </label>
            {deleteError && <p className="pil-ai-error">{deleteError}</p>}
            <div className="pil-inline-actions">
              <button type="button" className="pil-more" onClick={() => { setClosing(false); setConfirmName(''); setDeleteError(''); }}>Annuler</button>
              <button type="submit" className="pil-btn-danger" disabled={deleting || !sameName(confirmName, c.name)}>
                {deleting ? 'Suppression…' : 'Supprimer définitivement'}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
