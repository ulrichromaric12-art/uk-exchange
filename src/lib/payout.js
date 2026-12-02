/**
 * Versement crypto
 * ----------------
 * Le client saisit une quantité (ex. 0,0005 BTC).
 * Cette quantité est convertie en dollars au cours du marché, puis en F CFA
 * avec le taux administrateur « F CFA pour 1 $ ».
 * payout = quantité × cours USD × taux F CFA par dollar.
 */

import { BINANCE_PRICE_URL, COINGECKO_PRICE_URL } from "../config.js";

export const CRYPTO_PRODUCTS = ["btc", "eth", "sol", "doge", "usdt"];

export const CRYPTO_META = {
  btc: { unit: "BTC", name: "Bitcoin", coingeckoId: "bitcoin", binanceSymbol: "BTCUSDT" },
  eth: { unit: "ETH", name: "Ethereum", coingeckoId: "ethereum", binanceSymbol: "ETHUSDT" },
  sol: { unit: "SOL", name: "Solana", coingeckoId: "solana", binanceSymbol: "SOLUSDT" },
  doge: { unit: "DOGE", name: "Dogecoin", coingeckoId: "dogecoin", binanceSymbol: "DOGEUSDT" },
  usdt: { unit: "USDT", name: "Tether", coingeckoId: "tether", binanceSymbol: null },
};

/** Au-delà, un taux ne peut pas être un nombre de F CFA pour 1 dollar. */
export const MAX_XOF_PER_USD = 10_000;

/** Utilisé seulement si aucun taux dollar n'est enregistré. */
export const DEFAULT_XOF_PER_USD = 560;

export function isCrypto(product) {
  return Object.prototype.hasOwnProperty.call(CRYPTO_META, product);
}

export function cryptoUnit(product) {
  return CRYPTO_META[product]?.unit ?? "";
}

export function cryptoName(product) {
  return CRYPTO_META[product]?.name ?? product;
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

export function formatUsd(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  const digits = number >= 100 ? 2 : number >= 1 ? 4 : 6;
  return number.toLocaleString("fr-FR", { maximumFractionDigits: digits });
}

function positiveNumber(value) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function emptyLivePrices() {
  return { btc: null, eth: null, sol: null, doge: null, usdt: null };
}

export function parseCoinGeckoPrices(payload) {
  const prices = emptyLivePrices();
  for (const [product, meta] of Object.entries(CRYPTO_META)) {
    prices[product] = positiveNumber(payload?.[meta.coingeckoId]?.usd);
  }
  return prices;
}

export function parseBinancePrices(payload) {
  const prices = emptyLivePrices();
  const rows = Array.isArray(payload) ? payload : payload ? [payload] : [];
  const bySymbol = {};
  for (const row of rows) {
    const value = positiveNumber(row?.price);
    if (row?.symbol && value) bySymbol[row.symbol] = value;
  }
  for (const [product, meta] of Object.entries(CRYPTO_META)) {
    prices[product] = meta.binanceSymbol ? (bySymbol[meta.binanceSymbol] ?? null) : 1;
  }
  return prices;
}

export async function loadMarketPrices(fetchImpl = globalThis.fetch) {
  let primary = emptyLivePrices();
  try {
    const response = await fetchImpl(COINGECKO_PRICE_URL);
    if (!response.ok) throw new Error(String(response.status));
    primary = parseCoinGeckoPrices(await response.json());
  } catch {
    primary = emptyLivePrices();
  }

  const missing = CRYPTO_PRODUCTS.some((product) => !positiveNumber(primary[product]));
  let fallback = emptyLivePrices();
  if (missing) {
    try {
      const response = await fetchImpl(BINANCE_PRICE_URL);
      if (response.ok) fallback = parseBinancePrices(await response.json());
    } catch {
      fallback = emptyLivePrices();
    }
  }

  const prices = emptyLivePrices();
  const sources = {};
  for (const product of CRYPTO_PRODUCTS) {
    if (positiveNumber(primary[product])) {
      prices[product] = primary[product];
      sources[product] = "coingecko";
    } else if (positiveNumber(fallback[product])) {
      prices[product] = fallback[product];
      sources[product] = "binance";
    } else {
      prices[product] = null;
      sources[product] = null;
    }
  }
  return { prices, sources };
}

export function liveFeedStatus(prices, checked) {
  if (!checked) return "loading";
  const loaded = CRYPTO_PRODUCTS.filter((product) => positiveNumber(prices?.[product])).length;
  if (loaded === 0) return "offline";
  if (loaded === CRYPTO_PRODUCTS.length) return "live";
  return "partial";
}

export function rateLabel(product, symbol = "") {
  if (product === "pcs" || product === "transcash") return "XOF / 1 €";
  return `XOF / 1 ${symbol || "unité"}`;
}

export function resolveXofPerUsd(rates) {
  const usd = positiveNumber(rates?.usd);
  if (usd && usd <= MAX_XOF_PER_USD) return usd;
  const btc = positiveNumber(rates?.btc);
  if (btc && btc <= MAX_XOF_PER_USD) return btc;
  return DEFAULT_XOF_PER_USD;
}

/**
 * @returns {{ rate: number, source: "configured" | "unavailable" }}
 */
export function resolveRate({ product, countryCode, rates }) {
  if (isCrypto(product)) return { rate: 0, source: "unavailable" };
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

export function quoteCrypto({ quantity, usdPrice, xofPerUsd }) {
  const qty = typeof quantity === "number" ? quantity : parseAmount(quantity ?? "");
  const usd = positiveNumber(usdPrice);
  const rate = positiveNumber(xofPerUsd);
  const validQty = Number.isFinite(qty) && qty > 0;
  const usdAmount = validQty && usd ? qty * usd : 0;
  const payout = validQty && usd && rate ? Math.round(qty * usd * rate) : 0;
  return {
    quantity: validQty ? qty : 0,
    usdPrice: usd ?? 0,
    usdAmount,
    xofPerUsd: rate ?? 0,
    payout,
    available: Boolean(usd && rate),
  };
}

export function calcPayout({ product, rate, quantity, denomination, usdPrice, xofPerUsd }) {
  if (isCrypto(product)) return quoteCrypto({ quantity, usdPrice, xofPerUsd }).payout;
  const unitRate = positiveNumber(rate);
  if (!unitRate) return 0;
  const denom = typeof denomination === "number" ? denomination : parseAmount(String(denomination ?? ""));
  if (!Number.isFinite(denom) || denom <= 0) return 0;
  return Math.round(denom * unitRate);
}

export function describeQuote({ product, countryCode, rates, symbol }) {
  const { rate, source } = resolveRate({ product, countryCode, rates });
  const unit = rateLabel(product, symbol);
  return {
    rate,
    source,
    live: false,
    text: rate > 0 ? `${formatXof(rate)} ${unit}` : "Taux indisponible",
    sourceLabel: source === "configured" ? "Taux UK Exchange" : "Indisponible",
  };
}

export function mergeRateRows(defaults, rows) {
  const next = structuredClone(defaults);
  for (const row of rows ?? []) {
    if (!row || typeof row.product !== "string") continue;
    const rate = positiveNumber(row.rate);
    if (!rate) continue;
    if (row.product === "usd" && rate <= MAX_XOF_PER_USD) {
      next.usd = rate;
      continue;
    }
    if (row.product === "btc" && rate <= MAX_XOF_PER_USD) {
      next.btc = rate;
      continue;
    }
    if (isCrypto(row.product)) continue;
    if (next[row.product] && typeof next[row.product] === "object" && row.country_code) {
      next[row.product][row.country_code] = rate;
    }
  }
  return { rates: next };
}

export const PRICE_SOURCE_LABEL = {
  coingecko: "CoinGecko",
  binance: "Binance",
};
