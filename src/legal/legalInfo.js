// Identité de l'éditeur et paramètres repris dans toutes les pages légales.
// Un champ à null s'affiche en surbrillance "[à compléter]" : ne pas mettre
// en ligne tant qu'il en reste (mentions légales obligatoires, LCEN art. 1-1).

export const EDITOR = {
  // "EI" obligatoire à côté du nom d'un entrepreneur individuel (loi du 14/02/2022)
  name:        'Cédric Destas EI',
  status:      'Entrepreneur individuel (micro-entreprise)',
  siren:       '132 923 111',
  address:     '27 bis avenue de la Forêt, 77380 Combs-la-Ville',
  email:       'contact@myorgaly.fr', // boîte mail OVH (Zimbra Starter) dédiée à Orgaly
  // Obligatoire pour un éditeur personne physique (LCEN art. 1-1) et pour la
  // vente en ligne (art. 19) ; affiché seulement dans les mentions légales
  // (choix de Cédric le 28 nov. 2026 : le numéro de sa carte de visite)
  phone:       '07 68 08 68 91',
  publisher:   'Cédric Destas', // directeur de la publication
  // Mention obligatoire sur les factures tant que la franchise en base s'applique
  vatMention:  'TVA non applicable, art. 293 B du CGI',
};

export const SITE_URL = 'https://myorgaly.fr';

// Hébergeurs (adresses relevées sur leurs propres mentions légales : à revérifier
// au moment de la mise en ligne).
export const HOSTS = [
  {
    name:    'Vercel Inc.',
    role:    "Hébergement de l'interface web",
    address: '440 N Barranca Ave #4133, Covina, CA 91723, États-Unis',
    site:    'https://vercel.com',
  },
  {
    name:    'Railway Corporation',
    role:    "Hébergement de l'API et de la base de données",
    address: '548 Market St PMB 68956, San Francisco, CA 94104, États-Unis',
    site:    'https://railway.com',
  },
];

// Sous-traitants ultérieurs (art. 28 RGPD) ayant accès aux données RH des
// clients. Stripe n'y figure pas : il ne voit que les données de facturation
// de l'entreprise cliente, pour lesquelles Orgaly est responsable de traitement.
export const SUBPROCESSORS = [
  {
    name:     'Railway Corporation',
    purpose:  'Hébergement de l\'API et de la base de données',
    // Région europe-west4 (Pays-Bas) pour le serveur et la base, vérifiée dans
    // Railway le 28 nov. 2026
    location: 'Pays-Bas (Union européenne)',
  },
  {
    name:     'Vercel Inc.',
    purpose:  'Hébergement de l\'interface web (aucune donnée RH n\'y est stockée)',
    location: 'États-Unis / réseau mondial',
  },
  {
    name:     'Sendinblue SAS (Brevo)',
    purpose:  'Envoi des e-mails du service (invitations, mot de passe oublié, réponses aux demandes de congé, récap de paie envoyé à l\'expert-comptable)',
    location: 'France (Union européenne)',
  },
  {
    name:     'Functional Software Inc. (Sentry)',
    purpose:  'Suivi des erreurs techniques, sans envoi volontaire de données RH',
    location: 'Allemagne (Union européenne)',
  },
  // Ajouté le 11 nov. 2026 (planning généré par IA). Faits vérifiés sur les pages
  // officielles d'Anthropic ce jour-là : contrat avec Anthropic Ireland, Limited
  // pour les clients européens, accord de sous-traitance (DPA) inclus dans les
  // conditions commerciales avec clauses contractuelles types, pas d'entraînement
  // sur les données de l'API, suppression sous 30 jours, données stockées aux États-Unis.
  {
    name:     'Anthropic Ireland, Limited (Claude)',
    purpose:  'Génération du planning par IA, seulement pour les entreprises qui utilisent cette fonction : prénoms, postes, contrats et horaires (jamais nom de famille, salaire ni coordonnées). Données supprimées sous 30 jours, jamais utilisées pour entraîner les modèles.',
    location: 'États-Unis',
  },
];

// Pages légales publiques (routes déclarées dans App.jsx)
export const LEGAL_PAGES = [
  { path: '/mentions-legales', label: 'Mentions légales' },
  { path: '/cgu',              label: 'CGU' },
  { path: '/cgv',              label: 'CGV' },
  { path: '/confidentialite',  label: 'Confidentialité' },
  { path: '/dpa',              label: 'Sous-traitance (DPA)' },
];

// Offre commerciale, tarifs du 13 nov. 2026 (doit rester alignée sur le
// backend, billing.service.js)
export const PRICING = {
  freeEmployees:    3,        // toujours offerts
  pricePerEmployee: '3,90 €', // HT, par salarié en plus et par mois
  monthlyCap:       '79 €',   // HT, plafond par mois et par boutique
  capEmployees:     24,       // nombre de salariés où le plafond est atteint
  annualMonthsPaid: 10,       // paiement à l'année : 10 mois payés pour 12
  trialMonths:      3,        // essai gratuit à l'inscription
  aiOptionPrice:    '19,90 €',// HT par mois, option « IA avancée »
  aiMonthlyGenerations: 10,
  // Mêmes montants en centimes, pour la calculette du site (page Tarifs)
  pricePerEmployeeCents: 390,
  monthlyCapCents:       7900,
};

// Versions en vigueur (identiques au backend, src/config/legal.js)
export const CGU_VERSION = '2026-12-06'; // articles 1, 7 et 8 : récap de paie
export const CGV_VERSION = '2026-12-06'; // article 9 : récap de paie
export const LEGAL_UPDATED_AT = '6 décembre 2026'; // à corriger si la mise en ligne a lieu un autre jour
