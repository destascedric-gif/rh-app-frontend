import { useState } from 'react';
import Select from './Select';
import { CLOCK_CASES, CLOCK_MINUTES as MINUTES, minutesText } from '../utils/clockSettings';
import { downloadClockPoster, renewClockCode, getClockSettings, updateClockSettings } from '../api/clock';

// ─────────────────────────────────────────────────────────────
// Paramètres → Pointage (6 déc. 2026) : l'affiche à imprimer de chaque
// magasin (QR code), la pause (scannée ou non) et le réglage des alertes
// (quand le gérant est averti d'un écart entre le pointage et le planning).
// ─────────────────────────────────────────────────────────────

export default function ClockSettings({ token, data, onChange, onClose }) {
  const [minutes, setMinutes] = useState(data.alert_minutes);
  const [cases, setCases] = useState(data.alert_cases);
  const [pauseScan, setPauseScan] = useState(Boolean(data.pause_scan));
  const [saving, setSaving] = useState(false);
  const [busySite, setBusySite] = useState(null);
  const [confirmSite, setConfirmSite] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const multi = data.sites.length > 1;

  const toggle = (key) => setCases((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));

  const download = async (site) => {
    setBusySite(site.id);
    setError('');
    try {
      const blob = await downloadClockPoster(site.id, token);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Affiche de pointage${multi ? ` - ${site.name}` : ''}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusySite(null);
    }
  };

  const renew = async (site) => {
    setBusySite(site.id);
    setError('');
    try {
      await renewClockCode(site.id, token);
      onChange(await getClockSettings(token));
      setConfirmSite(null);
      setNotice(`Nouveau QR code${multi ? ` pour ${site.name}` : ''} : imprimez la nouvelle affiche, l'ancienne ne marche plus.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusySite(null);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const saved = await updateClockSettings({ alertMinutes: minutes, alertCases: cases, pauseScan }, token);
      onChange({ ...data, ...saved });
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="clkset">
      <p className="clkset-intro">
        Imprimez l'affiche et collez-la près de la caisse. En arrivant et en partant, chaque salarié
        la vise avec l'appareil photo de son téléphone : Orgaly note l'heure. Les heures de paie
        restent celles du planning.
      </p>

      <div className="clkset-sites">
        {data.sites.map((s) => (
          <div key={s.id} className="clkset-site">
            {/* Dessin du QR fait par le serveur Orgaly (bibliothèque qrcode) */}
            <div className="clkset-qr" aria-label="QR code de pointage" dangerouslySetInnerHTML={{ __html: s.qr_svg }} />
            <div className="clkset-site-body">
              {multi && (
                <div className="clkset-site-name">
                  <span className="site-dot" style={{ background: s.color }} aria-hidden="true" />{s.name}
                </div>
              )}
              <div className="clkset-site-date">QR du {s.code_on}</div>
              {confirmSite === s.id ? (
                <div className="clkset-confirm">
                  <p>L'affiche actuelle ne marchera plus. Il faudra imprimer la nouvelle.</p>
                  <div className="clkset-actions">
                    <button type="button" className="btn-ghost" onClick={() => setConfirmSite(null)} disabled={busySite === s.id}>Annuler</button>
                    <button type="button" className="btn-danger" onClick={() => renew(s)} disabled={busySite === s.id}>Changer le QR</button>
                  </div>
                </div>
              ) : (
                <div className="clkset-actions">
                  <button type="button" className="btn-primary" onClick={() => download(s)} disabled={busySite === s.id}>
                    {busySite === s.id ? 'Préparation…' : 'Télécharger l\'affiche (PDF)'}
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => { setNotice(''); setConfirmSite(s.id); }}>
                    Changer le QR
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="clkset-hint">
        Une photo de l'affiche circule ? « Changer le QR » rend l'ancienne inutilisable.
        Prévenez votre équipe avant de commencer : la loi demande d'informer les salariés
        de tout outil de pointage.
      </p>
      {notice && <p className="settings-notice" role="status">{notice}</p>}

      <h4 className="clkset-title">La pause se scanne-t-elle ?</h4>
      <div className="wt-opts" role="radiogroup" aria-label="Pause">
        <label className={`wt-opt${!pauseScan ? ' wt-opt--on' : ''}`}>
          <input type="radio" name="clk-pause" checked={!pauseScan} onChange={() => setPauseScan(false)} />
          <span><b>Non, 2 scans par jour</b>Arrivée et départ. La pause prévue au planning est déduite du temps pointé.</span>
        </label>
        <label className={`wt-opt${pauseScan ? ' wt-opt--on' : ''}`}>
          <input type="radio" name="clk-pause" checked={pauseScan} onChange={() => setPauseScan(true)} />
          <span><b>Oui, 4 scans par jour</b>Le salarié scanne aussi en partant en pause et en revenant. S'il oublie, la pause prévue au planning est déduite.</span>
        </label>
      </div>
      {pauseScan !== Boolean(data.pause_scan) && (
        <p className="clkset-hint">L'affiche l'indique : retéléchargez-la et remplacez l'ancienne après avoir enregistré.</p>
      )}

      <h4 className="clkset-title">Quand êtes-vous averti ?</h4>
      <div className="clkset-minutes">
        <span>Écart avec le planning de plus de</span>
        <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-label="Écart en minutes">
          {MINUTES.map((m) => <option key={m} value={m}>{minutesText(m)}</option>)}
        </Select>
      </div>
      <div className="clkset-cases">
        {CLOCK_CASES.map((c) => (
          <label key={c.key} className="clkset-case">
            <input type="checkbox" checked={cases.includes(c.key)} onChange={() => toggle(c.key)} />
            {c.label}
          </label>
        ))}
      </div>
      <p className="clkset-hint">
        Les écarts s'affichent dans votre tableau de bord{multi ? ' et chez le responsable du magasin' : ''}.
        Rien n'est envoyé par e-mail. Tout décocher coupe les alertes.
      </p>

      {error && <p className="error-msg">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>Annuler</button>
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
    </form>
  );
}
