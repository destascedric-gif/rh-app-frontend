// Multi-magasins, étape 6 (5 déc. 2026) : jour de travail du salarié dans
// un autre magasin que le sien (shift.visit, fourni par le serveur seulement
// à partir de deux magasins). Encadré à la couleur du magasin, avec son
// adresse et un lien « Itinéraire » (Google Maps : sur téléphone, il ouvre
// l'appli de cartes).

const directionsUrl = (address) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

// Petite boutique : signale un jour dans un autre magasin quand son nom ne
// tient pas (étiquettes du mois, case de la semaine sur téléphone). Les
// magasins n'ont plus de couleur visible (refonte, « nom seul », 7 déc. 2026).
export function StoreIcon({ size = 10 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10v10h16V10M3 10l2-6h14l2 6M9 20v-6h6v6" />
    </svg>
  );
}

// Étiquette du calendrier d'un jour fait dans un autre magasin que le sien
// (son planning : shift.visit ; planning de l'équipe : shift.siteMark) :
// petite boutique dans le coin (le nom au survol)
export function ChipSiteDot({ shift }) {
  const site = shift.visit ?? shift.siteMark;
  return site ? <span className="chip-site-dot" title={`À ${site.name}`}><StoreIcon size={9} /></span> : null;
}

// compact : case de la semaine sur ordinateur (nom du magasin et lien, sans
// l'adresse, visible au survol du lien)
export default function SiteVisit({ site, compact = false }) {
  if (!site) return null;
  return (
    <div className={`site-visit${compact ? ' site-visit--compact' : ''}`}>
      <span className="site-visit-name">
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
