// Multi-magasins, étape 6 (5 déc. 2026) : jour de travail du salarié dans
// un autre magasin que le sien (shift.visit, fourni par le serveur seulement
// à partir de deux magasins). Encadré à la couleur du magasin, avec son
// adresse et un lien « Itinéraire » (Google Maps : sur téléphone, il ouvre
// l'appli de cartes).

const directionsUrl = (address) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

// Étiquette du calendrier d'un jour fait dans un autre magasin que le sien
// (son planning : shift.visit ; planning de l'équipe : shift.siteMark) :
// pastille à la couleur du magasin dans le coin
export function ChipSiteDot({ shift }) {
  const site = shift.visit ?? shift.siteMark;
  return site ? <span className="chip-site-dot" style={{ background: site.color }} title={`À ${site.name}`} /> : null;
}

// compact : case de la semaine sur ordinateur (nom du magasin et lien, sans
// l'adresse, visible au survol du lien)
export default function SiteVisit({ site, compact = false }) {
  if (!site) return null;
  return (
    <div
      className={`site-visit${compact ? ' site-visit--compact' : ''}`}
      style={{ '--site-color': site.color || 'var(--text-muted)' }}
    >
      <span className="site-visit-name">
        <span className="site-dot" style={{ background: site.color }} aria-hidden="true" />
        À {site.name}{compact ? '' : ' ce jour-là'}
      </span>
      {!compact && site.address && <span className="site-visit-address">{site.address}</span>}
      {site.address && (
        <a
          className="site-visit-link"
          href={directionsUrl(site.address)}
          target="_blank"
          rel="noopener noreferrer"
          title={compact ? `Itinéraire vers ${site.address}` : undefined}
          onClick={(e) => e.stopPropagation()}
        >
          Itinéraire →
        </a>
      )}
    </div>
  );
}
