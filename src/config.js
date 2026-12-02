/**
 * Numéro WhatsApp du support, au format international, chiffres seuls, sans + ni espaces.
 * Exemple : "2250701020304".
 * Laisser vide tant que le numéro réel n'est pas connu : le lien reste alors désactivé.
 */
export const WHATSAPP_NUMBER = "";

export const WHATSAPP_LINK = /^\d{8,15}$/.test(WHATSAPP_NUMBER)
  ? `https://wa.me/${WHATSAPP_NUMBER}`
  : null;

/** Identité à compléter par le propriétaire avant publication des pages légales. */
export const LEGAL_ENTITY = {
  name: "UK Exchange",
  address: "[Adresse complète à compléter par le propriétaire]",
  email: "[adresse@exemple.com — à compléter]",
};

/** Chiffres déjà présents dans l'application. Ne pas les présenter comme des mesures vérifiées. */
export const STATS = [
  { value: "66+", label: "Pays & devises" },
  { value: "< 10 min", label: "Délai moyen" },
  { value: "98.7%", label: "Satisfaction" },
];

export const STEPS = ["Produit", "Pays & Montant", "Paiement", "Confirmation"];

export const COINGECKO_PRICE_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,dogecoin,tether&vs_currencies=usd";

export const BINANCE_PRICE_URL =
  "https://api.binance.com/api/v3/ticker/price?symbols=%5B%22BTCUSDT%22%2C%22ETHUSDT%22%2C%22SOLUSDT%22%2C%22DOGEUSDT%22%5D";

export const PRICE_REFRESH_MS = 60_000;
