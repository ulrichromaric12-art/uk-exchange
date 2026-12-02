import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { COINGECKO_PRICE_URL, PRICE_REFRESH_MS } from "./config.js";
import { DEFAULT_RATES } from "./data/catalog.js";
import { useRoute } from "./lib/route.js";
import { isSupabaseConfigured, supabase } from "./lib/supabase.js";
import {
  describeQuote,
  emptyLivePrices,
  formatXof,
  liveFeedStatus,
  mergeRateRows,
  parseCoinGeckoPrices,
} from "./lib/payout.js";
import ClientFlow from "./components/ClientFlow.jsx";
import LegalPage from "./components/LegalPage.jsx";
import Ticker from "./components/Ticker.jsx";

const AdminView = lazy(() => import("./components/AdminView.jsx"));

const FEED_LABEL = {
  loading: "Cours…",
  live: "Marché en direct",
  partial: "Marché partiel",
  offline: "Marché hors ligne",
};

export default function App() {
  const { path, onLinkClick } = useRoute();
  const [rates, setRates] = useState(DEFAULT_RATES);
  const [legacyBtcIgnored, setLegacyBtcIgnored] = useState(false);
  const [ratesNote, setRatesNote] = useState(() => (
    isSupabaseConfigured ? "" : "Configuration Supabase manquante. Les taux par défaut sont affichés."
  ));
  const [livePrices, setLivePrices] = useState(emptyLivePrices);
  const [feedChecked, setFeedChecked] = useState(false);

  useEffect(() => {
    const titles = {
      "/": "UK Exchange — Vendez vos cartes et cryptos en XOF",
      "/confidentialite": "Politique de confidentialité — UK Exchange",
      "/conditions": "Conditions d'utilisation — UK Exchange",
      "/admin": "Administration — UK Exchange",
    };
    document.title = titles[path] || "Page introuvable — UK Exchange";
  }, [path]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;
    let active = true;
    supabase
      .from("rates")
      .select("product,country_code,rate")
      .order("product")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setRatesNote("Les taux enregistrés sont indisponibles. Les valeurs par défaut sont affichées.");
          return;
        }
        const merged = mergeRateRows(DEFAULT_RATES, data);
        setRates(merged.rates);
        setLegacyBtcIgnored(merged.legacyBtcIgnored);
        setRatesNote("");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(COINGECKO_PRICE_URL);
        if (!response.ok) throw new Error(String(response.status));
        const body = await response.json();
        if (!active) return;
        setLivePrices(parseCoinGeckoPrices(body));
      } catch {
        if (!active) return;
        setLivePrices(emptyLivePrices());
      } finally {
        if (active) setFeedChecked(true);
      }
    };
    load();
    const timer = window.setInterval(load, PRICE_REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const feed = liveFeedStatus(livePrices, feedChecked);
  const tickerItems = useMemo(() => {
    const cryptoItem = (product, label) => {
      const quote = describeQuote({ product, rates, livePrices });
      return {
        label,
        value: quote.rate > 0 ? `${formatXof(quote.rate)} XOF` : "Indisponible",
        live: quote.live,
      };
    };
    const cardItem = (label, product, countryCode, multiplier) => {
      const quote = describeQuote({ product, countryCode, rates, livePrices });
      return {
        label,
        value: quote.rate > 0 ? `${formatXof(quote.rate * multiplier)} XOF` : "Indisponible",
        live: false,
      };
    };
    return [
      cryptoItem("btc", "BTC/XOF"),
      cryptoItem("usdt", "USDT/XOF"),
      cryptoItem("eth", "ETH/XOF"),
      cryptoItem("sol", "SOL/XOF"),
      cryptoItem("doge", "DOGE/XOF"),
      cardItem("iTunes US 100 $", "itunes", "US", 100),
      cardItem("iTunes EU 50 €", "itunes", "EU", 50),
      cardItem("iTunes GB 50 £", "itunes", "GB", 50),
      cardItem("Steam US 50 $", "steam", "US", 50),
      cardItem("Steam EU 50 €", "steam", "EU", 50),
      cardItem("PCS 100 €", "pcs", undefined, 100),
      cardItem("Transcash 100 €", "transcash", undefined, 100),
    ];
  }, [rates, livePrices]);

  const known = ["/", "/confidentialite", "/conditions", "/admin"].includes(path);

  return (
    <div className="app">
      <a className="skip-link" href="#contenu">Aller au contenu</a>
      <header className="topbar">
        <a className="wordmark sg" href="/" onClick={onLinkClick}>
          <span className="gold">UK</span>Exchange
        </a>
        <p className={`feed feed-${feed}`} role="status">
          <span className="feed-dot" aria-hidden="true" />
          {FEED_LABEL[feed]}
        </p>
      </header>
      <Ticker items={tickerItems} />
      <main id="contenu">
        {path === "/" && ratesNote ? <p className="page banner" role="status">{ratesNote}</p> : null}
        {path === "/" ? <ClientFlow rates={rates} livePrices={livePrices} /> : null}
        {path === "/confidentialite" || path === "/conditions" ? <LegalPage kind={path === "/confidentialite" ? "privacy" : "terms"} /> : null}
        {path === "/admin" ? (
          <Suspense fallback={<p className="page status" role="status">Chargement de l'administration…</p>}>
            <AdminView
              rates={rates}
              setRates={setRates}
              livePrices={livePrices}
              legacyBtcIgnored={legacyBtcIgnored}
            />
          </Suspense>
        ) : null}
        {!known ? (
          <section className="page">
            <h1>Page introuvable</h1>
            <p className="muted">Cette adresse ne correspond à aucune page.</p>
            <a className="btn btn-gold" href="/" onClick={onLinkClick}>Retour à l'accueil</a>
          </section>
        ) : null}
      </main>
      <footer className="site-footer">
        <nav className="footer-nav" aria-label="Informations">
          <a href="/confidentialite" onClick={onLinkClick} aria-current={path === "/confidentialite" ? "page" : undefined}>Confidentialité</a>
          <a href="/conditions" onClick={onLinkClick} aria-current={path === "/conditions" ? "page" : undefined}>Conditions</a>
          <a href="/admin" onClick={onLinkClick} aria-current={path === "/admin" ? "page" : undefined}>Administration</a>
        </nav>
        <p>Les délais annoncés sur l'accueil sont indicatifs.</p>
      </footer>
    </div>
  );
}
