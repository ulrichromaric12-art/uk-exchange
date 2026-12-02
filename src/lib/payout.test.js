import { describe, expect, it, vi } from "vitest";
import { BINANCE_PRICE_URL, COINGECKO_PRICE_URL } from "../config.js";
import {
  calcPayout,
  loadMarketPrices,
  mergeRateRows,
  parseAmount,
  parseBinancePrices,
  parseCoinGeckoPrices,
  quoteCrypto,
  rateLabel,
  resolveRate,
  resolveXofPerUsd,
} from "./payout.js";

describe("versement crypto", () => {
  it("convertit la quantité en dollars puis en F CFA", () => {
    expect(calcPayout({
      product: "btc",
      quantity: 0.0005,
      usdPrice: 100_000,
      xofPerUsd: 560,
    })).toBe(28_000);

    const quote = quoteCrypto({ quantity: "0,0005", usdPrice: 100_000, xofPerUsd: 560 });
    expect(quote.usdAmount).toBeCloseTo(50, 8);
    expect(quote.payout).toBe(28_000);
    expect(quote.available).toBe(true);
  });

  it("applique la même formule aux autres cryptos", () => {
    expect(calcPayout({
      product: "eth",
      quantity: 0.2,
      usdPrice: 3_000,
      xofPerUsd: 560,
    })).toBe(336_000);
    expect(calcPayout({
      product: "usdt",
      quantity: 10,
      usdPrice: 1,
      xofPerUsd: 560,
    })).toBe(5_600);
  });

  it("ne verse rien si le cours USD ou le taux dollar manque", () => {
    expect(calcPayout({ product: "btc", quantity: 0.0005, usdPrice: null, xofPerUsd: 560 })).toBe(0);
    expect(quoteCrypto({ quantity: 0.0005, usdPrice: 100_000, xofPerUsd: 0 }).available).toBe(false);
  });

  it("lit le taux F CFA pour 1 dollar, y compris l'ancien champ btc", () => {
    expect(resolveXofPerUsd({ usd: 560, btc: 300 })).toBe(560);
    expect(resolveXofPerUsd({ btc: 560 })).toBe(560);
    expect(resolveXofPerUsd({ btc: 36_000_000, eth: 750_000 })).toBe(560);
    expect(resolveXofPerUsd({})).toBe(560);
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
    expect(calcPayout({
      product: "pcs",
      rate: resolveRate({ product: "pcs", rates: { pcs: { EUR: 520 } } }).rate,
      denomination: 50,
    })).toBe(26_000);
    expect(rateLabel("transcash")).toBe("XOF / 1 €");
  });
});

describe("cours USD", () => {
  it("lit le dollar CoinGecko et le ticker Binance", () => {
    expect(parseCoinGeckoPrices({
      bitcoin: { usd: 100_000 },
      ethereum: { usd: 3_000 },
      tether: { usd: 1 },
    })).toMatchObject({ btc: 100_000, eth: 3_000, usdt: 1, sol: null });

    expect(parseBinancePrices([
      { symbol: "BTCUSDT", price: "100000.5" },
      { symbol: "ETHUSDT", price: "3000" },
    ])).toMatchObject({ btc: 100_000.5, eth: 3_000, usdt: 1, sol: null });
  });

  it("bascule sur Binance si CoinGecko échoue", async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (url === COINGECKO_PRICE_URL) throw new Error("down");
      if (url === BINANCE_PRICE_URL) {
        return {
          ok: true,
          json: async () => [{ symbol: "BTCUSDT", price: "100000" }],
        };
      }
      throw new Error(url);
    });
    const { prices, sources } = await loadMarketPrices(fetchImpl);
    expect(prices.btc).toBe(100_000);
    expect(sources.btc).toBe("binance");
    expect(prices.usdt).toBe(1);
    expect(sources.usdt).toBe("binance");
  });

  it("garde CoinGecko quand il répond", async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (url === COINGECKO_PRICE_URL) {
        return {
          ok: true,
          json: async () => ({
            bitcoin: { usd: 100_000 },
            ethereum: { usd: 3_000 },
            solana: { usd: 150 },
            dogecoin: { usd: 0.15 },
            tether: { usd: 1 },
          }),
        };
      }
      throw new Error("binance should not be called");
    });
    const { prices, sources } = await loadMarketPrices(fetchImpl);
    expect(prices.btc).toBe(100_000);
    expect(sources.btc).toBe("coingecko");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("saisie et fusion", () => {
  it("accepte la virgule décimale et refuse le texte", () => {
    expect(parseAmount("0,0005")).toBe(0.0005);
    expect(parseAmount("1 000")).toBe(1000);
    expect(Number.isNaN(parseAmount("abc"))).toBe(true);
  });

  it("retient le taux dollar et ignore les anciens taux par pièce", () => {
    const { rates } = mergeRateRows(
      { usd: null, btc: null, itunes: { US: 400 } },
      [
        { product: "btc", country_code: "", rate: 560 },
        { product: "eth", country_code: "", rate: "750000" },
        { product: "usd", country_code: "USD", rate: 570 },
        { product: "itunes", country_code: "US", rate: 410 },
      ],
    );
    expect(rates.usd).toBe(570);
    expect(rates.btc).toBe(560);
    expect(rates.eth).toBeUndefined();
    expect(rates.itunes.US).toBe(410);
    expect(resolveXofPerUsd(rates)).toBe(570);
  });
});
