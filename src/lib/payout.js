/**
 * Modèle de versement crypto
 * ---------------------------
 * Le client saisit une quantité de crypto (BTC, ETH, SOL, DOGE, USDT), jamais un montant en USD.
 * Le taux est en francs CFA pour 1 unité.
 * Un taux enregistré valide est appliqué en priorité (marge d'achat).
 * Le cours CoinGecko (paire contre XOF) sert de repli, et c'est le seul cas badgé « en direct ».
 * L'ancienne valeur BTC « 300 » était un taux XOF/USD : elle est ignorée.
 */

export const CRYPTO_PRODUCTS = ["btc", "eth", "sol", "doge", "usdt"];

export const CRYPTO_META = {
  btc: { unit: "BTC", name: "Bitcoin", coingeckoId: "bitcoin" },
  eth: { unit: "ETH", name: "Ethereum", coingeckoId: "ethereum" },
  sol: { unit: "SOL", name: "Solana", coingeckoId: "solana" },
  doge: { unit: "DOGE", name: "Dogecoin", coingeckoId: "dogecoin" },
  usdt: { unit: "USDT", name: "Tether", coingeckoId: "tether" },
};

/** En dessous de ce seuil, un taux BTC est l'ancien « XOF pour 1 USD », pas « XOF pour 1 BTC ». */
export const LEGACY_BTC_RATE_CEILING = 100_000;

export function isCrypto(product) {
  return Object.prototype.hasOwnProperty.call(CRYPTO_META, product);
}

export function cryptoUnit(product) {
  return CRYPTO_META[product]?.unit ?? "";
}

export function cryptoName(product) {
  return CRYPTO_META[product]?.name ?? product;
}

export function isLegacyBtcRate(rate) {
  const value = typeof rate === "number" ? rate : Number(rate);
  return Number.isFinite(value) && value > 0 && value < LEGACY_BTC_RATE_CEILING;
}

export function parseAmount(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (typeof value !== "string") return Number.NaN;
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return Number.NaN;
  return Number(normalized);
}

export function formatXof(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return Math.round(number).toLocaleString("fr-FR");
}

export function emptyLivePrices() {
  return { btc: null, eth: null, sol: null, doge: null, usdt: null };
}

export function parseCoinGeckoPrices(payload) {
  const prices = emptyLivePrices();
  for (const [product, meta] of Object.entries(CRYPTO_META)) {
    const value = payload?.[meta.coingeckoId]?.xof;
    prices[product] = typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  }
  return prices;
}

export function liveFeedStatus(prices, checked) {
  if (!checked) return "loading";
  const loaded = CRYPTO_PRODUCTS.filter((product) => typeof prices?.[product] === "number" && prices[product] > 0).length;
  if (loaded === 0) return "offline";
  if (loaded === CRYPTO_PRODUCTS.length) return "live";
  return "partial";
}

export function rateLabel(product, symbol = "") {
  if (isCrypto(product)) return `XOF / 1 ${cryptoUnit(product)}`;
  if (product === "pcs" || product === "transcash") return "XOF / 1 €";
  return `XOF / 1 ${symbol || "unité"}`;
}

function positiveNumber(value) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

/**
 * @returns {{ rate: number, source: "configured" | "live" | "unavailable" }}
 */
export function resolveRate({ product, countryCode, rates, livePrices }) {
  if (isCrypto(product)) {
    const configured = positiveNumber(rates?.[product]);
    if (configured && !(product === "btc" && isLegacyBtcRate(configured))) {
      return { rate: configured, source: "configured" };
    }
    const live = positiveNumber(livePrices?.[product]);
    if (live) return { rate: live, source: "live" };
    return { rate: 0, source: "unavailable" };
  }

  if (product === "pcs" || product === "transcash") {
    const rate = positiveNumber(rates?.[product]?.EUR);
    return rate ? { rate, source: "configured" } : { rate: 0, source: "unavailable" };
  }

  if (countryCode) {
    const rate = positiveNumber(rates?.[product]?.[countryCode]);
    return rate ? { rate, source: "configured" } : { rate: 0, source: "unavailable" };
  }

  return { rate: 0, source: "unavailable" };
}

export function calcPayout({ product, rate, quantity, denomination }) {
  const unitRate = positiveNumber(rate);
  if (!unitRate) return 0;
  if (isCrypto(product)) {
    const qty = typeof quantity === "number" ? quantity : parseAmount(quantity ?? "");
    if (!Number.isFinite(qty) || qty <= 0) return 0;
    return Math.round(qty * unitRate);
  }
  const denom = typeof denomination === "number" ? denomination : parseAmount(String(denomination ?? ""));
  if (!Number.isFinite(denom) || denom <= 0) return 0;
  return Math.round(denom * unitRate);
}

export function describeQuote({ product, countryCode, rates, livePrices, symbol }) {
  const { rate, source } = resolveRate({ product, countryCode, rates, livePrices });
  const unit = rateLabel(product, symbol);
  return {
    rate,
    source,
    live: source === "live",
    text: rate > 0 ? `${formatXof(rate)} ${unit}` : "Taux indisponible",
    sourceLabel:
      source === "live" ? "Cours CoinGecko" : source === "configured" ? "Taux UK Exchange" : "Indisponible",
  };
}

export function mergeRateRows(defaults, rows) {
  const next = structuredClone(defaults);
  let legacyBtcIgnored = false;
  for (const row of rows ?? []) {
    if (!row || typeof row.product !== "string") continue;
    const rate = positiveNumber(row.rate);
    if (!rate) continue;
    if (isCrypto(row.product)) {
      if (row.product === "btc" && isLegacyBtcRate(rate)) {
        legacyBtcIgnored = true;
        continue;
      }
      next[row.product] = rate;
      continue;
    }
    if (next[row.product] && typeof next[row.product] === "object" && row.country_code) {
      next[row.product][row.country_code] = rate;
    }
  }
  return { rates: next, legacyBtcIgnored };
}
