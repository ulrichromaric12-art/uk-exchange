import { useState } from "react";
import { ITUNES_COUNTRIES, OTHER_PRODUCTS, PAYMENT_METHODS, STEAM_COUNTRIES } from "../data/catalog.js";
import { CRYPTO_CARDS, GIFT_PRODUCTS } from "../data/products.js";
import { STATS, STEPS, WHATSAPP_LINK } from "../config.js";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import {
  calcPayout,
  cryptoName,
  cryptoUnit,
  describeQuote,
  formatUsd,
  formatXof,
  isCrypto,
  parseAmount,
  PRICE_SOURCE_LABEL,
  quoteCrypto,
  resolveXofPerUsd,
} from "../lib/payout.js";
import { genRef } from "../lib/refs.js";
import { validateStep } from "../lib/validation.js";
import Stepper from "./Stepper.jsx";

function stepTitle(product, other) {
  if (isCrypto(product)) return cryptoName(product);
  if (other?.name) return other.name;
  if (product === "itunes") return "iTunes";
  if (product === "steam") return "Steam";
  return "Montant";
}

function focusField(field) {
  const node = document.getElementById(field);
  if (!node) return;
  if (node.matches("input, button, select, textarea")) node.focus();
  else node.querySelector("input, button")?.focus();
}

function normalizeSearch(value) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export default function ClientFlow({ rates, livePrices, priceSources, feedChecked }) {
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState("gift");
  const [product, setProduct] = useState(null);
  const [country, setCountry] = useState(null);
  const [denom, setDenom] = useState(null);
  const [cryptoAmt, setCryptoAmt] = useState("");
  const [payMethod, setPayMethod] = useState(null);
  const [contact, setContact] = useState("");
  const [cardCode, setCardCode] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState("");
  const [receipt, setReceipt] = useState(null);

  const countries = product === "itunes" ? ITUNES_COUNTRIES : product === "steam" ? STEAM_COUNTRIES : [];
  const query = normalizeSearch(search.trim());
  const filtered = countries.filter((item) => {
    const haystack = normalizeSearch(`${item.name} ${item.currency} ${item.code}`);
    return haystack.includes(query);
  });
  const other = OTHER_PRODUCTS.find((item) => item.id === product);
  const symbol = country?.symbol || other?.symbol || "€";
  const denoms = country?.denominations || other?.denominations || [];
  const quote = product && !isCrypto(product)
    ? describeQuote({ product, countryCode: country?.code, rates, symbol })
    : null;
  const xofPerUsd = resolveXofPerUsd(rates);
  const usdPrice = isCrypto(product) ? livePrices?.[product] : null;
  const priceSource = isCrypto(product) ? priceSources?.[product] : null;
  const cryptoQuote = isCrypto(product)
    ? quoteCrypto({ quantity: cryptoAmt, usdPrice, xofPerUsd })
    : null;
  const payout = isCrypto(product)
    ? cryptoQuote.payout
    : product
      ? calcPayout({ product, rate: quote?.rate, denomination: denom })
      : 0;
  const cryptoBlocked = isCrypto(product) && !(usdPrice > 0);

  function fail(result) {
    setError(result.message);
    setErrorField(result.field || "");
    window.setTimeout(() => {
      focusField(result.field);
      document.getElementById("form-error")?.scrollIntoView({ block: "nearest" });
    }, 0);
  }

  function clearError() {
    setError("");
    setErrorField("");
  }

  function selectCategory(next) {
    setCategory(next);
    setProduct(null);
    setCountry(null);
    setDenom(null);
    setCryptoAmt("");
    clearError();
  }

  function selectProduct(id) {
    setProduct(id);
    setCountry(null);
    setDenom(null);
    setCryptoAmt("");
    setCardCode("");
    clearError();
  }

  function reset() {
    setStep(0);
    setCategory("gift");
    setProduct(null);
    setCountry(null);
    setDenom(null);
    setCryptoAmt("");
    setPayMethod(null);
    setContact("");
    setCardCode("");
    setSearch("");
    setReceipt(null);
    clearError();
  }

  async function submit() {
    const result = validateStep({
      step: 2,
      product,
      payMethod,
      contact,
      cardCode,
      rate: quote?.rate,
      payout,
      usdPrice,
      xofPerUsd,
    });
    if (!result.ok) {
      fail(result);
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      fail({
        ok: false,
        field: "contact",
        message: "Le service n'est pas configuré. Ajoutez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.",
      });
      return;
    }
    setLoading(true);
    clearError();
    const ref = genRef();
    const quantity = isCrypto(product) ? parseAmount(cryptoAmt) : null;
    const { error: insertError } = await supabase.from("transactions").insert({
      ref,
      product,
      country: country?.name ?? null,
      denomination: isCrypto(product) ? null : denom,
      crypto_amount: quantity,
      usd_price: isCrypto(product) ? usdPrice : null,
      usd_amount: isCrypto(product) ? cryptoQuote.usdAmount : null,
      payout,
      pay_method: payMethod.name,
      contact: contact.trim(),
      card_code: isCrypto(product) ? null : cardCode.trim(),
      status: "en_attente",
    });
    setLoading(false);
    if (insertError) {
      setError("L'envoi a échoué. Réessayez dans un instant.");
      return;
    }
    setReceipt({ ref, payout, method: payMethod.name });
    setStep(3);
  }

  function onSubmit(event) {
    event.preventDefault();
    if (loading) return;
    if (step === 2) {
      submit();
      return;
    }
    const result = validateStep({
      step,
      product,
      country,
      denom,
      denoms,
      cryptoAmt,
      rate: quote?.rate ?? 0,
      payout,
      usdPrice,
      xofPerUsd,
    });
    if (!result.ok) {
      fail(result);
      return;
    }
    clearError();
    setStep((current) => current + 1);
  }

  const cards = category === "gift" ? GIFT_PRODUCTS : CRYPTO_CARDS;

  return (
    <div className="page">
      {step === 0 ? (
        <header className="hero">
          <p className="kicker">Paiement immédiat · 24h/24</p>
          <h1>
            Vendez vos cartes &<br />
            <span className="gold">cryptos</span> en XOF
          </h1>
          <p className="lede">
            iTunes, Steam, PCS, Transcash, BTC, USDT — reçu via Mobile Money ou PayPal en moins de 10 min.
          </p>
        </header>
      ) : null}

      <Stepper steps={STEPS} current={step} />

      {step < 3 ? (
        <form onSubmit={onSubmit} noValidate aria-busy={loading || undefined}>
          {step === 0 ? (
            <div>
              <div className="tabs" role="tablist" aria-label="Type de produit">
                <button
                  type="button"
                  className="tab"
                  id="tab-gift"
                  role="tab"
                  aria-selected={category === "gift"}
                  aria-controls="panel-products"
                  tabIndex={category === "gift" ? 0 : -1}
                  onClick={() => selectCategory("gift")}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                    event.preventDefault();
                    const next = category === "gift" ? "crypto" : "gift";
                    selectCategory(next);
                    document.getElementById(next === "gift" ? "tab-gift" : "tab-crypto")?.focus();
                  }}
                >
                  Cartes cadeaux
                </button>
                <button
                  type="button"
                  className="tab"
                  id="tab-crypto"
                  role="tab"
                  aria-selected={category === "crypto"}
                  aria-controls="panel-products"
                  tabIndex={category === "crypto" ? 0 : -1}
                  onClick={() => selectCategory("crypto")}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                    event.preventDefault();
                    const next = category === "gift" ? "crypto" : "gift";
                    selectCategory(next);
                    document.getElementById(next === "gift" ? "tab-gift" : "tab-crypto")?.focus();
                  }}
                >
                  Cryptomonnaies
                </button>
              </div>
              <div id="panel-products" role="tabpanel" aria-labelledby={category === "gift" ? "tab-gift" : "tab-crypto"}>
              <fieldset id="products">
                <legend className="sr-only">{category === "gift" ? "Cartes cadeaux" : "Cryptomonnaies"}</legend>
                <div className="product-grid">
                  {cards.map((item) => {
                    const market = livePrices?.[item.id];
                    const meta = item.id === "itunes"
                      ? `${ITUNES_COUNTRIES.length} pays`
                      : item.id === "steam"
                        ? `${STEAM_COUNTRIES.length} pays`
                        : item.id === "pcs" || item.id === "transcash"
                          ? "Euros"
                          : market > 0
                            ? `${formatUsd(market)} $ / ${cryptoUnit(item.id)}`
                            : "Cours USD indisponible";
                    return (
                      <label className="product-card" key={item.id}>
                        <input
                          className="sr-input"
                          type="radio"
                          name="product"
                          value={item.id}
                          checked={product === item.id}
                          onChange={() => selectProduct(item.id)}
                        />
                        <span className={`product-art art-${item.art}`}>
                          <img
                            src={item.logo}
                            alt=""
                            width={item.width}
                            height={item.height}
                            decoding="async"
                          />
                        </span>
                        <span className="product-body">
                          <span className="product-name sg">{item.name}</span>
                          <span className="product-meta">{meta}</span>
                          {market > 0 ? <span className="live-pill">Direct</span> : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              </div>
              <div className="stats">
                {STATS.map((stat) => (
                  <div key={stat.label}>
                    <div className="stat-value sg">{stat.value}</div>
                    <div className="stat-label">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div>
              <h1>{stepTitle(product, other)} — montant</h1>
              {countries.length > 0 ? (
                <div>
                  <label htmlFor="country-search">De quel pays est votre carte ?</label>
                  <input
                    id="country-search"
                    className="input"
                    type="search"
                    value={search}
                    placeholder="Rechercher un pays ou une devise"
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
                  />
                  <fieldset id="countries">
                    <legend className="sr-only">Pays de la carte</legend>
                    <div className="country-grid" role="radiogroup" aria-label="Pays de la carte">
                      {filtered.map((item) => (
                        <label className="country" key={item.code}>
                          <input
                            className="sr-input"
                            type="radio"
                            name="country"
                            value={item.code}
                            checked={country?.code === item.code}
                            onChange={() => {
                              setCountry(item);
                              setDenom(null);
                              clearError();
                            }}
                          />
                          <span aria-hidden="true">{item.flag}</span>
                          <span>
                            <span className="country-name">{item.name}</span>
                            <span className="country-currency">{item.currency}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {filtered.length === 0 ? <p role="status">Aucun pays ne correspond à cette recherche.</p> : null}
                  </fieldset>
                </div>
              ) : null}

              {denoms.length > 0 ? (
                <fieldset id="denoms">
                  <legend>Valeur de la carte</legend>
                  <div className="chip-row">
                    {denoms.map((value) => (
                      <label className="chip" key={value}>
                        <input
                          className="sr-input"
                          type="radio"
                          name="denom"
                          value={value}
                          checked={denom === value}
                          onChange={() => {
                            setDenom(value);
                            clearError();
                          }}
                        />
                        <span>{symbol}{value.toLocaleString("fr-FR")}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}

              {isCrypto(product) ? (
                <div>
                  <label htmlFor="crypto-qty">Quantité de {cryptoName(product)} ({cryptoUnit(product)})</label>
                  <input
                    id="crypto-qty"
                    className="input"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={product === "btc" ? "Ex. : 0,0005" : "Ex. : 1"}
                    value={cryptoAmt}
                    aria-invalid={errorField === "crypto-qty"}
                    aria-describedby={errorField === "crypto-qty" ? "form-error" : "crypto-hint"}
                    onChange={(event) => setCryptoAmt(event.target.value)}
                  />
                  <p id="crypto-hint" className="hint">
                    Saisissez une quantité, par exemple 0,0005 BTC. Elle est convertie en dollars, puis en F CFA.
                  </p>
                  {!feedChecked ? <p role="status">Chargement du cours en dollars…</p> : null}
                  {feedChecked && cryptoBlocked ? (
                    <p className="form-error" role="alert">
                      Cours USD indisponible. L'envoi est désactivé tant que le prix du marché n'est pas connu.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {isCrypto(product) && cryptoQuote.available && cryptoQuote.quantity > 0 ? (
                <div className="quote" aria-live="polite">
                  <div className="quote-row">
                    <span className="muted">Cours utilisé</span>
                    <span>
                      {formatUsd(cryptoQuote.usdPrice)} $ / {cryptoUnit(product)}
                      {priceSource ? <span className="live-pill">Direct</span> : null}
                    </span>
                  </div>
                  <div className="quote-row">
                    <span className="muted">Source</span>
                    <span>{PRICE_SOURCE_LABEL[priceSource] || "Marché"}</span>
                  </div>
                  <div className="quote-row">
                    <span className="muted">Valeur en dollars</span>
                    <span>{formatUsd(cryptoQuote.usdAmount)} $</span>
                  </div>
                  <div className="quote-row">
                    <span className="muted">Taux</span>
                    <span>{formatXof(cryptoQuote.xofPerUsd)} F CFA pour 1 $</span>
                  </div>
                  <div className="quote-row">
                    <span className="muted">Vous recevez</span>
                    <span className="quote-total sg">{formatXof(cryptoQuote.payout)} F CFA</span>
                  </div>
                </div>
              ) : null}

              {!isCrypto(product) && payout > 0 ? (
                <div className="quote" aria-live="polite">
                  <div className="quote-row">
                    <span className="muted">Taux appliqué</span>
                    <span>{quote.text}</span>
                  </div>
                  <div className="quote-row">
                    <span className="muted">Source</span>
                    <span>{quote.live ? <span className="live-pill">Direct</span> : null} {quote.sourceLabel}</span>
                  </div>
                  <div className="quote-row">
                    <span className="muted">Vous recevez</span>
                    <span className="quote-total sg">{formatXof(payout)} XOF</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 2 ? (
            <div>
              <h1>Recevoir votre paiement</h1>
              <fieldset id="pay-methods">
                <legend>Moyen de réception</legend>
                <div className="pay-list">
                  {PAYMENT_METHODS.map((method) => (
                    <label className="pay-opt" key={method.id}>
                      <input
                        className="sr-input"
                        type="radio"
                        name="payment"
                        value={method.id}
                        checked={payMethod?.id === method.id}
                        onChange={() => {
                          setPayMethod(method);
                          setContact("");
                          clearError();
                        }}
                      />
                      <span aria-hidden="true">{method.icon}</span>
                      <span>{method.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {payMethod ? (
                <div className="stack">
                  <div>
                    <label htmlFor="contact">
                      {payMethod.id === "paypal" ? "Adresse e-mail PayPal" : "Numéro de téléphone"}
                    </label>
                    <input
                      id="contact"
                      className="input"
                      type={payMethod.id === "paypal" ? "email" : "tel"}
                      inputMode={payMethod.id === "paypal" ? "email" : "tel"}
                      autoComplete={payMethod.id === "paypal" ? "email" : "tel"}
                      placeholder={payMethod.id === "paypal" ? "email@exemple.com" : "+225 07 00 00 00 00"}
                      value={contact}
                      aria-invalid={errorField === "contact"}
                      aria-describedby={errorField === "contact" ? "form-error" : undefined}
                      onChange={(event) => setContact(event.target.value)}
                    />
                  </div>
                  {isCrypto(product) ? (
                    <p className="note-ok">Après validation, vous recevrez l'adresse du portefeuille pour envoyer vos cryptos.</p>
                  ) : (
                    <div>
                      <label htmlFor="card-code">Code de la carte</label>
                      <input
                        id="card-code"
                        className="input"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        placeholder="XXXX-XXXX-XXXX-XXXX"
                        value={cardCode}
                        aria-invalid={errorField === "card-code"}
                        aria-describedby={errorField === "card-code" ? "form-error" : "card-hint"}
                        onChange={(event) => setCardCode(event.target.value)}
                      />
                      <p id="card-hint" className="hint">Ne partagez ce code qu'ici. Seuls les administrateurs connectés peuvent le lire.</p>
                    </div>
                  )}
                  <div className="card">
                    <h2 className="kicker">Récapitulatif</h2>
                    <div className="summary-row"><span className="muted">Produit</span><span>{product?.toUpperCase()}</span></div>
                    <div className="summary-row"><span className="muted">Pays</span><span>{country?.name || "—"}</span></div>
                    <div className="summary-row">
                      <span className="muted">Montant</span>
                      <span>{isCrypto(product) ? `${cryptoAmt} ${cryptoUnit(product)}` : `${symbol}${denom}`}</span>
                    </div>
                    {isCrypto(product) ? (
                      <>
                        <div className="summary-row">
                          <span className="muted">Cours</span>
                          <span>{usdPrice > 0 ? `${formatUsd(usdPrice)} $ / ${cryptoUnit(product)}` : "Indisponible"}</span>
                        </div>
                        <div className="summary-row">
                          <span className="muted">Valeur</span>
                          <span>{cryptoQuote.usdAmount > 0 ? `${formatUsd(cryptoQuote.usdAmount)} $` : "—"}</span>
                        </div>
                      </>
                    ) : null}
                    <div className="summary-row"><span className="muted">Via</span><span>{payMethod.name}</span></div>
                    <div className="summary-row">
                      <span className="muted">Vous recevez</span>
                      <span className="gold">{formatXof(payout)} {isCrypto(product) ? "F CFA" : "XOF"}</span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? <p id="form-error" className="form-error" role="alert">{error}</p> : null}
          <div className="actions">
            {step > 0 ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  clearError();
                  setStep((current) => current - 1);
                }}
              >
                Retour
              </button>
            ) : <span />}
            <button
              type="submit"
              className="btn btn-gold"
              disabled={loading || (step >= 1 && cryptoBlocked)}
              aria-describedby={error ? "form-error" : undefined}
            >
              {loading ? "Envoi…" : step === 2 ? "Confirmer" : "Continuer"}
            </button>
          </div>
        </form>
      ) : (
        <section className="confirm" aria-live="polite">
          <div className="confirm-mark" aria-hidden="true">✓</div>
          <h1>Transaction envoyée !</h1>
          <p className="muted">Votre demande est enregistrée et en cours de traitement.</p>
          <p>
            Vous recevrez <strong className="gold">{formatXof(receipt.payout)} XOF</strong> via {receipt.method}.
          </p>
          <div className="receipt">
            <p className="kicker">Référence de transaction</p>
            <p className="ref sg">{receipt.ref}</p>
            <p className="hint">Gardez ce numéro pour le suivi de votre paiement.</p>
          </div>
          {WHATSAPP_LINK ? (
            <p>
              <a className="btn btn-ghost" href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer">
                Contacter le support sur WhatsApp
              </a>
            </p>
          ) : (
            <p className="hint">Le lien WhatsApp du support s'affichera ici dès que le numéro sera renseigné.</p>
          )}
          <button type="button" className="btn btn-gold" onClick={reset}>Nouvelle transaction</button>
        </section>
      )}
    </div>
  );
}
