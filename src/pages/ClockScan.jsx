import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { scanClock, undoClock } from '../api/clock';
import BrandMark from '../components/BrandMark';

// ─────────────────────────────────────────────────────────────
// Page ouverte par le QR code imprimé du magasin (6 déc. 2026) :
// /pointer/<code>. Le salarié a visé l'affiche avec l'appareil photo de son
// téléphone ; Orgaly note tout de suite son arrivée ou son départ.
// Pas connecté : passage par la connexion, puis retour ici.
// Une fois noté, l'adresse devient /pointer/ok (le résultat est gardé dans
// l'onglet) : recharger la page ou rouvrir le navigateur ne pointe pas une
// deuxième fois.
// ─────────────────────────────────────────────────────────────

const LAST_KEY = 'orgaly_clock_last';
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];

// « 08:58 » → « 8 h 58 »
const hText = (hm) => {
  if (!hm) return '';
  const [h, m] = hm.split(':');
  return `${Number(h)} h ${m}`;
};
const dayText = (ymd) => {
  const d = new Date(`${ymd}T12:00:00`);
  const n = d.getDate();
  return `${DAYS[d.getDay()]} ${n === 1 ? '1er' : n} ${MONTHS[d.getMonth()]}`;
};

const readLast = () => {
  try { return JSON.parse(sessionStorage.getItem(LAST_KEY) || 'null'); } catch { return null; }
};

export default function ClockScan() {
  const { code } = useParams();
  const { user, token, loading } = useAuth();
  const navigate = useNavigate();
  const done = code === 'ok';
  const [result, setResult] = useState(() => (done ? readLast() : null));
  const [error, setError] = useState('');
  const [undone, setUndone] = useState(false);
  const [busy, setBusy] = useState(false);
  const sent = useRef(false);

  useEffect(() => {
    if (done || loading || !user || !token || sent.current) return;
    sent.current = true;
    scanClock(code, token)
      .then((r) => {
        const saved = { ...r, at: Date.now() };
        try { sessionStorage.setItem(LAST_KEY, JSON.stringify(saved)); } catch { /* stockage indisponible */ }
        setResult(saved);
        navigate('/pointer/ok', { replace: true });
      })
      .catch((err) => setError(err.message));
  }, [done, loading, user, token, code, navigate]);

  if (loading) return null;
  if (!user) return <Navigate to="/login" state={{ from: `/pointer/${code}` }} replace />;

  const cancel = async () => {
    setBusy(true);
    try {
      await undoClock(result.event_id, token);
      try { sessionStorage.removeItem(LAST_KEY); } catch { /* stockage indisponible */ }
      setUndone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // Pause scannée (réglage du gérant) : un départ bien avant la fin prévue
  // est sans doute une pause
  const toMin = (hm) => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + m; };
  const pauseOut = result?.pause_scan && result.kind === 'départ' && !result.duplicate && result.planned
    && toMin(result.time) < toMin(result.planned.end) - 30;
  // Annuler : seulement dans les 5 minutes
  const canUndo = result?.can_undo && !result.duplicate && Date.now() - (result.at ?? 0) < 4.5 * 60 * 1000;
  const arrival = result?.kind === 'arrivée';
  const home = user.role === 'admin' ? '/dashboard' : '/mon-espace';

  let body;
  if (error) {
    body = (
      <>
        <div className="clk-icon clk-icon--error" aria-hidden="true">!</div>
        <h1 className="clk-title">Pointage non noté</h1>
        <p className="clk-text">{error}</p>
      </>
    );
  } else if (undone) {
    body = (
      <>
        <div className="clk-icon clk-icon--muted" aria-hidden="true">↺</div>
        <h1 className="clk-title">Scan annulé</h1>
        <p className="clk-text">Rien n'est noté. Scannez de nouveau le QR code au bon moment.</p>
      </>
    );
  } else if (!result) {
    body = done
      ? (
        <>
          <h1 className="clk-title">Pointage</h1>
          <p className="clk-text">Pour pointer, visez l'affiche du magasin avec l'appareil photo de votre téléphone.</p>
        </>
      )
      : <p className="clk-text">Enregistrement…</p>;
  } else {
    body = (
      <>
        <div className={`clk-icon ${arrival ? 'clk-icon--in' : 'clk-icon--out'}`} aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </div>
        <p className="clk-kicker">{result.duplicate ? 'Déjà noté' : arrival ? 'Arrivée notée' : 'Départ noté'}</p>
        <div className="clk-time">{hText(result.time)}</div>
        <p className="clk-day">{dayText(result.day)}</p>
        {result.site?.show && (
          <p className="clk-site"><span style={{ background: result.site.color }} />{result.site.name}</p>
        )}
        {result.planned && (
          <p className="clk-planned">Prévu au planning : {hText(result.planned.start)} – {hText(result.planned.end)}</p>
        )}
        <p className="clk-hello">
          {result.duplicate
            ? 'Ce scan avait déjà été pris en compte : rien de plus à faire.'
            : arrival ? `Bonne journée, ${result.first_name} !`
              : pauseOut ? 'En pause ? Scannez à nouveau en revenant.'
                : `Bonne fin de journée, ${result.first_name} !`}
        </p>
        {canUndo && (
          <button type="button" className="clk-undo" onClick={cancel} disabled={busy}>
            Scan par erreur ? Annuler
          </button>
        )}
        <p className="clk-privacy">Seule l'heure du scan est enregistrée, jamais votre position.</p>
      </>
    );
  }

  return (
    <div className="clk-page">
      <div className="clk-card">
        <div className="clk-brand"><span className="clk-logo"><BrandMark size={16} color="#fff" /></span>Orgaly</div>
        {body}
        <div className="clk-links">
          <Link to="/mon-pointage">Mon pointage</Link>
          <Link to={home}>Retour à Orgaly</Link>
        </div>
      </div>
    </div>
  );
}
