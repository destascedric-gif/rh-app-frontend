import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { fetchRecapFile, saveBlob, sendRecap, updateRecapSettings } from '../../api/recap';
import RecapModal from './RecapModal';
import { monthLabel, ofMonth, sentAtLabel } from './recapFormat';

// « Envoyer au comptable » (6 déc. 2026, conseil validé par Cédric) : une
// seule fenêtre. À gauche l'aperçu exact de ce qui part (PDF + Excel), à
// droite les points à vérifier (seulement s'il y en a) et le mail. Pas de
// case « J'ai vérifié » : Orgaly garde une copie exacte de chaque envoi.

const DEMO_DOMAIN = '@demo.myorgaly.fr';

const ALERT_LINKS = {
  pending_leave: { to: '/admin/leaves', label: 'Le traiter' },
  no_shift: { to: '/admin/schedule', label: 'Voir le planning' },
  after_departure: { to: '/admin/schedule', label: 'Voir le planning' },
};
const alertLink = (a) => (a.kind === 'silae_matricule'
  ? { to: `/employees/${a.userId}/edit`, label: 'L\'ajouter' }
  : ALERT_LINKS[a.kind]);

const defaultMessage = ({ month, count, lastSent, signature }) => {
  const people = `${count} salarié${count > 1 ? 's' : ''}`;
  const body = lastSent
    ? `Voici une version corrigée des éléments de paie ${ofMonth(month)} ${month.slice(0, 4)} (${people}). Elle remplace celle envoyée le ${sentAtLabel(lastSent.sentAt)}.`
    : `Vous trouverez ci-joint les éléments de paie ${ofMonth(month)} ${month.slice(0, 4)} pour nos ${people}.`;
  return `Bonjour,\n\n${body}\n\nBien cordialement,\n${signature}`;
};

export default function RecapSendModal({ month, data, onClose, onSent }) {
  const { token, user } = useAuth();
  const { recap, sent, changes, accountant } = data;
  const lastSent = sent[0] ?? null;
  const signature = [user?.firstName, user?.lastName].filter(Boolean).join(' ');

  const [message, setMessage] = useState(() => defaultMessage({ month, count: recap.employees.length, lastSent, signature }));
  const [copyToMe, setCopyToMe] = useState(true);
  const [firm, setFirm] = useState(accountant.accountantFirm ?? '');
  const [email, setEmail] = useState(accountant.accountantEmail ?? '');
  const [pdfUrl, setPdfUrl] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const needsAccountant = !accountant.accountantEmail;
  const isDemo = String(user?.email ?? '').toLowerCase().endsWith(DEMO_DOMAIN);
  const subject = `Éléments de paie de ${monthLabel(month)} · ${recap.company.name}${lastSent ? ' · version corrigée' : ''}`;

  // Aperçu : le PDF tel qu'il partira
  useEffect(() => {
    let url = null;
    let cancelled = false;
    fetchRecapFile({ month, type: 'pdf', inline: true }, token)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPdfUrl(url);
      })
      .catch((err) => { if (!cancelled) setPreviewError(err.message); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [month, token]);

  const silaeFiles = (data.silae ?? []).filter((f) => f.attached);

  const download = async (type, name) => {
    try {
      saveBlob(await fetchRecapFile({ month, type }, token), `${name}-${month}.xlsx`);
    } catch (err) {
      setError(err.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (needsAccountant) {
        if (!email.trim()) throw new Error('Indiquez l\'adresse e-mail de votre expert-comptable.');
        await updateRecapSettings({ accountantFirm: firm, accountantEmail: email }, token);
      }
      const result = await sendRecap({ month, message, copyToMe }, token);
      onSent(result);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const to = accountant.accountantFirm
    // Le cabinet, puis son adresse e-mail en dessous (refonte, lot 3)
    ? <>{accountant.accountantFirm}<span className="rc-muted eu-mail">{accountant.accountantEmail}</span></>
    : accountant.accountantEmail;

  return (
    <RecapModal
      title={lastSent
        ? `Renvoyer le récap ${ofMonth(month)} (version corrigée)`
        : `Envoyer le récap ${ofMonth(month)} au comptable`}
      className="rc-send-modal"
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="eu">
          <div>
            <div className="eu-prev">
              {pdfUrl
                ? <iframe title="Aperçu du récap en PDF" src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`} />
                : <p className="eu-prev-wait">{previewError || 'Préparation de l\'aperçu…'}</p>}
              {pdfUrl && (
                <a className="eu-zoom" href={pdfUrl} target="_blank" rel="noreferrer">Ouvrir en grand</a>
              )}
            </div>
            <div className="eu-files">
              <div className="eu-file">
                <span className="eu-ico eu-ico--pdf">PDF</span>Récap PDF
                {pdfUrl && <a href={pdfUrl} target="_blank" rel="noreferrer">Voir</a>}
              </div>
              <div className="eu-file">
                <span className="eu-ico eu-ico--xls">XLS</span>Récap Excel
                <button type="button" className="rc-link" onClick={() => download('xlsx', 'Elements-de-paie')}>Télécharger</button>
              </div>
            </div>
            {/* Fichiers d'import Silae (31 déc. 2026), joints au même mail */}
            {silaeFiles.length > 0 && (
              <p className="eu-silae">
                Pour Silae :{' '}
                {silaeFiles.map((f, i) => (
                  <span key={f.key}>
                    {i > 0 && ' · '}
                    <button type="button" className="rc-link" onClick={() => download(`silae/${f.key}`, `Silae-${f.key}`)}>{f.label}</button>
                  </span>
                ))}
              </p>
            )}
          </div>

          <div>
            {recap.alerts.length > 0 ? recap.alerts.map((a, i) => (
              <div key={i} className="eu-alert">
                <span className="eu-alert-mark">!</span>
                <span>{a.text}{' '}
                  {alertLink(a) && <Link to={alertLink(a).to}>{alertLink(a).label}</Link>}
                </span>
              </div>
            )) : (
              <div className="eu-ok"><span>✓</span>Rien à signaler.</div>
            )}

            {lastSent && (
              <p className="eu-version">
                {changes.length
                  ? `Le mail commencera par la liste des ${changes.length} changement${changes.length > 1 ? 's' : ''} depuis l'envoi du ${sentAtLabel(lastSent.sentAt)}.`
                  : `Rien n'a changé depuis l'envoi du ${sentAtLabel(lastSent.sentAt)}.`}
              </p>
            )}

            {needsAccountant ? (
              <div className="eu-setup">
                <p>Indiquez une fois pour toutes à qui envoyer le récap (modifiable ensuite dans Paramètres).</p>
                <div className="field">
                  <label htmlFor="eu-firm">Nom du cabinet <span className="rc-opt">(facultatif)</span></label>
                  <input id="eu-firm" value={firm} maxLength={150} onChange={(e) => setFirm(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="eu-email">E-mail pour la paie</label>
                  <input id="eu-email" type="email" value={email} maxLength={255} required onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>
            ) : (
              <div className="eu-row"><span>À</span><span>{to}</span></div>
            )}
            <div className="eu-row"><span>Objet</span><span>{subject}</span></div>
            <div className="field eu-message">
              <label htmlFor="eu-msg">Message</label>
              <textarea id="eu-msg" rows={6} value={message} maxLength={2000} onChange={(e) => setMessage(e.target.value)} />
            </div>
            <label className="eu-check">
              <input type="checkbox" checked={copyToMe} onChange={(e) => setCopyToMe(e.target.checked)} />
              M'envoyer une copie{user?.email ? ` (${user.email})` : ''}
            </label>
          </div>
        </div>

        {error && <p className="error-msg">{error}</p>}
        <div className="form-actions">
          <span className="eu-note">
            {isDemo
              ? 'Compte de démonstration : rien ne part vraiment.'
              : 'Orgaly garde une copie exacte de ce qui part.'}
          </span>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer'}</button>
        </div>
      </form>
    </RecapModal>
  );
}
