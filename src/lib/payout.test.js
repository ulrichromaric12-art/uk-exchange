import { describe, expect, it } from "vitest";
import {
  calcPayout,
  describeQuote,
  isLegacyBtcRate,
  liveFeedStatus,
  mergeRateRows,
  parseAmount,
  parseCoinGeckoPrices,
  rateLabel,
  resolveRate,
} from "./payout.js";

const live = {
  btc: 36_041_712,
  eth: 1_005_124,
  sol: 43_897,
  doge: 35.55,
  usdt: 603.4,
};

describe("taux crypto", () => {
  it("verse une quantité de BTC multipliée par le cours XOF, pas un montant en USD", () => {
    const { rate, source } = resolveRate({
      product: "btc",
      rates: { btc: 300 },
      livePrices: live,
    });
    expect(source).toBe("live");
    expect(rate).toBe(36_041_712);
    expect(calcPayout({ product: "btc", rate, quantity: "0,01" })).toBe(360_417);
  });

  it("ignore l'ancien taux BTC de 300 XOF/USD quand CoinGecko est absent", () => {
    const quote = resolveRate({ product: "btc", rates: { btc: 300 }, livePrices: {} });
    expect(quote).toEqual({ rate: 0, source: "unavailable" });
    expect(calcPayout({ product: "btc", rate: quote.rate, quantity: 1 })).toBe(0);
    expect(isLegacyBtcRate(300)).toBe(true);
    expect(isLegacyBtcRate(30_000_000)).toBe(false);
  });

  it("préfère le taux d'achat enregistré au cours du marché", () => {
    const quote = resolveRate({
      product: "usdt",
      rates: { usdt: 550 },
      livePrices: live,
    });
    expect(quote).toEqual({ rate: 550, source: "configured" });
    expect(calcPayout({ product: "usdt", rate: quote.rate, quantity: 100 })).toBe(55_000);
  });

  it("utilise le cours en direct si aucun taux d'achat n'est enregistré", () => {
    const quote = resolveRate({ product: "eth", rates: { eth: null }, livePrices: live });
    expect(quote.source).toBe("live");
    expect(calcPayout({ product: "eth", rate: quote.rate, quantity: 0.5 })).toBe(502_562);
  });

  it("nomme chaque crypto avec sa propre unité", () => {
    expect(rateLabel("btc")).toBe("XOF / 1 BTC");
    expect(rateLabel("eth")).toBe("XOF / 1 ETH");
    expect(rateLabel("sol")).toBe("XOF / 1 SOL");
    expect(rateLabel("doge")).toBe("XOF / 1 DOGE");
    expect(rateLabel("usdt")).toBe("XOF / 1 USDT");
    expect(describeQuote({ product: "sol", rates: { sol: 28_000 }, livePrices: live }).text).toContain("SOL");
    expect(describeQuote({ product: "sol", rates: { sol: 28_000 }, livePrices: live }).live).toBe(false);
    expect(describeQuote({ product: "btc", rates: { btc: null }, livePrices: live }).live).toBe(true);
  });
});

describe("taux cartes", () => {
  it("multiplie la valeur faciale par le taux du pays", () => {
    const { rate } = resolveRate({
      product: "itunes",
      countryCode: "US",
      rates: { itunes: { US: 400 } },
    });
    expect(calcPayout({ product: "itunes", rate, denomination: 100 })).toBe(40_000);
  });

  it("utilise le taux euro de PCS et de Transcash", () => {
    expect(
      calcPayout({
        product: "pcs",
        rate: resolveRate({ product: "pcs", rates: { pcs: { EUR: 520 } } }).rate,
        denomination: 50,
      }),
    ).toBe(26_000);
    expect(rateLabel("transcash")).toBe("XOF / 1 €");
  });
});

describe("cours CoinGecko", () => {
  it("associe chaque identifiant à la bonne crypto", () => {
    const prices = parseCoinGeckoPrices({
      bitcoin: { xof: 10 },
      ethereum: { xof: 20 },
      tether: { xof: 600 },
    });
    expect(prices.btc).toBe(10);
    expect(prices.eth).toBe(20);
    expect(prices.usdt).toBe(600);
    expect(prices.sol).toBeNull();
    expect(prices.doge).toBeNull();
    expect(liveFeedStatus(prices, true)).toBe("partial");
    expect(liveFeedStatus(prices, false)).toBe("loading");
    expect(liveFeedStatus({ btc: null, eth: null, sol: null, doge: null, usdt: null }, true)).toBe("offline");
  });
});

describe("saisie et fusion", () => {
  it("accepte la virgule décimale et refuse le texte", () => {
    expect(parseAmount("0,05")).toBe(0.05);
    expect(parseAmount("1 000")).toBe(1000);
    expect(Number.isNaN(parseAmount("abc"))).toBe(true);
    expect(Number.isNaN(parseAmount(""))).toBe(true);
  });

  it("écarte le taux BTC hérité et conserve les autres lignes", () => {
    const { rates, legacyBtcIgnored } = mergeRateRows(
      { btc: null, eth: 1, itunes: { US: 400 } },
      [
        { product: "btc", country_code: "", rate: 300 },
        { product: "eth", country_code: "", rate: "750000" },
        { product: "itunes", country_code: "US", rate: 410 },
      ],
    );
    expect(legacyBtcIgnored).toBe(true);
    expect(rates.btc).toBeNull();
    expect(rates.eth).toBe(750000);
    expect(rates.itunes.US).toBe(410);
  });
});
