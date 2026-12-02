import { useCallback, useEffect, useState } from "react";
import { ITUNES_COUNTRIES, STEAM_COUNTRIES } from "../data/catalog.js";
import { supabase } from "../lib/supabase.js";
import {
  CRYPTO_PRODUCTS,
  cryptoName,
  cryptoUnit,
  formatXof,
  isCrypto,
  isLegacyBtcRate,
  parseAmount,
} from "../lib/payout.js";

const STATUS_LABEL = {
  en_attente: "En attente",
  validee: "Validée",
  annulee: "Annulée",
};

const FILTERS = [
  ["all", "Toutes"],
  ["en_attente", "En attente"],
  ["validee", "Validées"],
  ["annulee", "Annulées"],
];

const RATE_TABS = [
  ["itunes", "iTunes"],
  ["steam", "Steam"],
  ["pcs", "PCS"],
  ["transcash", "Transcash"],
  ["crypto", "Cryptos"],
];

function loginErrorMessage(error) {
  const text = `${error?.code || ""} ${error?.message || ""}`.toLowerCase();
  if (text.includes("email_not_confirmed") || text.includes("not confirmed")) {
    return "Cet e-mail n'est pas confirmé. Confirmez le compte dans Supabase Auth, ou cochez « Auto Confirm » à la création.";
  }
  return "Identifiants incorrects. Vérifiez l'e-mail et le mot de passe.";
}

function ratesToDraft(rates) {
  return {
    itunes: { ...rates.itunes },
    steam: { ...rates.steam },
    pcs: { ...rates.pcs },
    transcash: { ...rates.transcash },
    btc: rates.btc ?? "",
    eth: rates.eth ?? "",
    sol: rates.sol ?? "",
    doge: rates.doge ?? "",
    usdt: rates.usdt ?? "",
  };
}

function MaskedCode({ code }) {
  const [open, setOpen] = useState(false);
  const compact = String(code).replace(/\s/g, "");
  const masked = compact.length <= 4 ? "••••" : `•••• ${compact.slice(-4)}`;
  return (
    <button type="button" className="code-toggle" aria-pressed={open} onClick={() => setOpen((value) => !value)}>
      <span className="code-value">{open ? code : masked}</span>
      <span>{open ? "Masquer" : "Afficher"}</span>
    </button>
  );
}

export default function AdminView({ rates, setRates, livePrices, legacyBtcIgnored }) {
  const [ready, setReady] = useState(() => !supabase);
  const [authed, setAuthed] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState(() => (supabase ? "" : "Configuration Supabase manquante."));
  const [submitting, setSubmitting] = useState(false);
  const [tab, setTab] = useState("txns");
  const [txns, setTxns] = useState([]);
  const [loadingTxns, setLoadingTxns] = useState(false);
  const [txnError, setTxnError] = useState("");
  const [filter, setFilter] = useState("all");
  const [searchTxn, setSearchTxn] = useState("");
  const [draftRates, setDraftRates] = useState(rates);
  const [draft, setDraft] = useState(() => ratesToDraft(rates));
  if (draftRates !== rates) {
    setDraftRates(rates);
    setDraft(ratesToDraft(rates));
  }
  const [rateProduct, setRateProduct] = useState("itunes");
  const [rateSearch, setRateSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const assertAdmin = useCallback(async () => {
    if (!supabase) return false;
    const { data, error } = await supabase.rpc("am_i_admin");
    if (error || data !== true) {
      await supabase.auth.signOut();
      setAuthError(error
        ? "Impossible de vérifier les droits. Exécutez la migration SQL, puis réessayez."
        : "Ce compte n'est pas administrateur. Ajoutez son identifiant dans la table admins.");
      setAuthed(false);
      return false;
    }
    setAuthError("");
    return true;
  }, []);

  useEffect(() => {
    let active = true;
    async function restore() {
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (!data.session) {
        setReady(true);
        return;
      }
      const allowed = await assertAdmin();
      if (!active) return;
      if (allowed) {
        setLoadingTxns(true);
        setAuthed(true);
      }
      setReady(true);
    }
    restore();
    return () => {
      active = false;
    };
  }, [assertAdmin]);

  useEffect(() => {
    if (!authed || !supabase) return undefined;
    let active = true;
    supabase
      .from("transactions")
      .select("ref,product,country,denomination,crypto_amount,payout,pay_method,contact,card_code,status,created_at")
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setTxnError("Impossible de lire les transactions. Vérifiez la migration RLS et que ce compte est administrateur.");
          setTxns([]);
        } else {
          setTxnError("");
          setTxns(data || []);
        }
        setLoadingTxns(false);
      });
    return () => {
      active = false;
    };
  }, [authed]);

  function showToast(message) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  }

  async function onLogin(event) {
    event.preventDefault();
    if (!supabase) {
      setAuthError("Configuration Supabase manquante.");
      return;
    }
    setSubmitting(true);
    setAuthError("");
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setAuthError(loginErrorMessage(error));
      setSubmitting(false);
      return;
    }
    const allowed = await assertAdmin();
    if (allowed) {
      setLoadingTxns(true);
      setAuthed(true);
    }
    setPassword("");
    setSubmitting(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
    setAuthed(false);
    setTxns([]);
  }

  async function updateStatus(ref, status) {
    const { error } = await supabase.from("transactions").update({ status }).eq("ref", ref);
    if (error) {
      showToast("La mise à jour a échoué.");
      return;
    }
    setTxns((rows) => rows.map((row) => (row.ref === ref ? { ...row, status } : row)));
    showToast("Statut mis à jour.");
  }

  async function saveRates() {
    const rows = [];
    let invalid = false;
    let legacy = false;
    const take = (product, countryCode, raw) => {
      if (raw === "" || raw == null) return;
      const value = typeof raw === "number" ? raw : parseAmount(String(raw));
      if (!Number.isFinite(value) || value <= 0) {
        invalid = true;
        return;
      }
      if (product === "btc" && isLegacyBtcRate(value)) {
        legacy = true;
        return;
      }
      rows.push({ product, country_code: countryCode, rate: value });
    };
    for (const country of ITUNES_COUNTRIES) take("itunes", country.code, draft.itunes?.[country.code]);
    for (const country of STEAM_COUNTRIES) take("steam", country.code, draft.steam?.[country.code]);
    take("pcs", "EUR", draft.pcs?.EUR);
    take("transcash", "EUR", draft.transcash?.EUR);
    for (const product of CRYPTO_PRODUCTS) take(product, "", draft[product]);

    if (legacy) {
      showToast("Le taux Bitcoin doit être le nombre de XOF pour 1 BTC.");
      return;
    }
    if (invalid) {
      showToast("Certains taux ne sont pas des nombres valides.");
      return;
    }
    if (rows.length === 0) {
      showToast("Aucun taux à enregistrer.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("rates").upsert(rows, { onConflict: "product,country_code" });
    setSaving(false);
    if (error) {
      const missingConstraint = String(error.message || "").toLowerCase().includes("no unique") || error.code === "42P10";
      showToast(missingConstraint
        ? "Exécutez d'abord la migration SQL : il manque la contrainte unique des taux."
        : "Erreur de sauvegarde. Vérifiez les droits administrateur.");
      return;
    }
    const next = structuredClone(rates);
    for (const row of rows) {
      if (isCrypto(row.product)) next[row.product] = row.rate;
      else next[row.product] = { ...next[row.product], [row.country_code]: row.rate };
    }
    setRates(next);
    showToast("Taux enregistrés.");
  }

  if (!ready) {
    return <p className="page status" role="status">Vérification de la session…</p>;
  }

  if (!authed) {
    return (
      <div className="page">
        <form className="auth-card stack" onSubmit={onLogin}>
          <h1>Administration</h1>
          <p className="muted">Connexion avec le compte Supabase Auth autorisé.</p>
          <div>
            <label htmlFor="admin-email">Adresse e-mail</label>
            <input
              id="admin-email"
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              required
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="admin-password">Mot de passe</label>
            <input
              id="admin-password"
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              required
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {authError ? <p className="form-error" role="alert">{authError}</p> : null}
          <button className="btn btn-gold" type="submit" disabled={submitting}>
            {submitting ? "Connexion…" : "Connexion"}
          </button>
        </form>
      </div>
    );
  }

  const filteredTxns = txns.filter((row) => {
    if (filter !== "all" && row.status !== filter) return false;
    if (!searchTxn.trim()) return true;
    const needle = searchTxn.trim().toLowerCase();
    return row.ref?.toLowerCase().includes(needle) || row.contact?.toLowerCase().includes(needle);
  });
  const pending = txns.filter((row) => row.status === "en_attente").length;
  const done = txns.filter((row) => row.status === "validee").length;
  const volume = txns.reduce((sum, row) => sum + (Number(row.payout) || 0), 0);
  const rateCountries = rateProduct === "itunes" ? ITUNES_COUNTRIES : rateProduct === "steam" ? STEAM_COUNTRIES : [];
  const rateQuery = rateSearch.trim().toLowerCase();
  const visibleCountries = rateCountries.filter((country) =>
    `${country.name} ${country.currency} ${country.code}`.toLowerCase().includes(rateQuery));

  return (
    <div className="page page-admin">
      <div className="toast" role="status" aria-live="polite">{toast}</div>
      <div className="actions">
        <h1>Administration</h1>
        <button type="button" className="btn btn-ghost" onClick={signOut}>Déconnexion</button>
      </div>
      <div className="stats-grid">
        <div className="card stat-card"><span className="muted">Total</span><strong className="tone-gold">{txns.length}</strong></div>
        <div className="card stat-card"><span className="muted">En attente</span><strong className="tone-amber">{pending}</strong></div>
        <div className="card stat-card"><span className="muted">Validées</span><strong className="tone-green">{done}</strong></div>
        <div className="card stat-card"><span className="muted">Volume</span><strong className="tone-violet">{formatXof(volume)} XOF</strong></div>
      </div>
      <div className="tabs" role="tablist" aria-label="Sections d'administration">
        <button type="button" className="tab" role="tab" aria-selected={tab === "txns"} onClick={() => setTab("txns")}>Transactions</button>
        <button type="button" className="tab" role="tab" aria-selected={tab === "rates"} onClick={() => setTab("rates")}>Taux</button>
      </div>

      {tab === "txns" ? (
        <section aria-labelledby="txn-heading">
          <h2 id="txn-heading" className="sr-only">Transactions</h2>
          <div className="filters">
            <div>
              <label htmlFor="txn-search">Rechercher</label>
              <input
                id="txn-search"
                className="input"
                type="search"
                placeholder="Référence ou contact"
                value={searchTxn}
                onChange={(event) => setSearchTxn(event.target.value)}
              />
            </div>
            <div className="chip-row" role="group" aria-label="Filtrer par statut">
              {FILTERS.map(([id, label]) => (
                <button key={id} type="button" className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {loadingTxns ? <p role="status">Chargement des transactions…</p> : null}
          {txnError ? <p className="form-error" role="alert">{txnError}</p> : null}
          {!loadingTxns && !txnError && filteredTxns.length === 0 ? <p role="status">Aucune transaction.</p> : null}
          {txns.length === 500 ? <p className="hint">Seules les 500 demandes les plus récentes sont affichées.</p> : null}
          <div className="stack">
            {filteredTxns.map((row) => (
              <article className="card txn" key={row.ref}>
                <div>
                  <p>
                    <strong className="sg">{row.ref}</strong>{" "}
                    <span className="badge" data-status={row.status}>{STATUS_LABEL[row.status] || row.status}</span>
                  </p>
                  <p className="muted">
                    {row.product?.toUpperCase()}
                    {row.country ? ` · ${row.country}` : ""}
                    {row.denomination ? ` · ${row.denomination}` : ""}
                    {row.crypto_amount ? ` · ${row.crypto_amount} ${row.product?.toUpperCase()}` : ""}
                  </p>
                  <p className="muted">{row.pay_method} · {row.contact}</p>
                  {row.card_code ? <MaskedCode code={row.card_code} /> : null}
                </div>
                <div>
                  <p className="quote-total sg">{formatXof(row.payout)} XOF</p>
                  <div className="txn-actions">
                    {row.status === "en_attente" ? (
                      <>
                        <button type="button" className="btn btn-ok btn-small" onClick={() => updateStatus(row.ref, "validee")}>Valider</button>
                        <button type="button" className="btn btn-danger btn-small" onClick={() => updateStatus(row.ref, "annulee")}>Annuler</button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-ghost btn-small" onClick={() => updateStatus(row.ref, "en_attente")}>Rouvrir</button>
                    )}
                  </div>
                  <p className="hint">{row.created_at ? new Date(row.created_at).toLocaleString("fr-FR") : ""}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <section aria-labelledby="rates-heading">
          <h2 id="rates-heading">Taux en XOF pour 1 unité</h2>
          <p className="hint">
            Un taux enregistré est versé en priorité. Le cours CoinGecko ne sert que s'il n'y a pas de taux valide.
            Laissez un champ vide pour conserver la valeur déjà enregistrée.
          </p>
          {legacyBtcIgnored ? (
            <p className="form-error" role="alert">
              L'ancien taux Bitcoin (XOF pour 1 USD) a été ignoré. Saisissez le nombre de XOF versés pour 1 BTC.
            </p>
          ) : null}
          <div className="actions">
            <div className="chip-row" role="group" aria-label="Famille de taux">
              {RATE_TABS.map(([id, label]) => (
                <button key={id} type="button" className="chip" aria-pressed={rateProduct === id} onClick={() => setRateProduct(id)}>
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-gold" onClick={saveRates} disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer les taux"}
            </button>
          </div>
          {rateCountries.length > 0 ? (
            <div className="card">
              <label htmlFor="rate-search">Rechercher un pays</label>
              <input id="rate-search" className="input" type="search" value={rateSearch} onChange={(event) => setRateSearch(event.target.value)} />
              <div className="rate-grid">
                {visibleCountries.map((country) => {
                  const fieldId = `rate-${rateProduct}-${country.code}`;
                  return (
                    <div key={country.code}>
                      <label htmlFor={fieldId}>{country.flag} {country.name} ({country.currency})</label>
                      <input
                        id={fieldId}
                        className="input"
                        inputMode="decimal"
                        value={draft[rateProduct]?.[country.code] ?? ""}
                        onChange={(event) => setDraft((current) => ({
                          ...current,
                          [rateProduct]: { ...current[rateProduct], [country.code]: event.target.value },
                        }))}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          {rateProduct === "pcs" || rateProduct === "transcash" ? (
            <div className="card">
              <label htmlFor={`rate-${rateProduct}`}>XOF pour 1 €</label>
              <input
                id={`rate-${rateProduct}`}
                className="input"
                inputMode="decimal"
                value={draft[rateProduct]?.EUR ?? ""}
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  [rateProduct]: { ...current[rateProduct], EUR: event.target.value },
                }))}
              />
            </div>
          ) : null}
          {rateProduct === "crypto" ? (
            <div className="card crypto-fields">
              {CRYPTO_PRODUCTS.map((product) => (
                <div key={product}>
                  <label htmlFor={`rate-${product}`}>
                    {cryptoName(product)} — XOF pour 1 {cryptoUnit(product)}
                  </label>
                  <input
                    id={`rate-${product}`}
                    className="input"
                    inputMode="decimal"
                    value={draft[product] ?? ""}
                    onChange={(event) => setDraft((current) => ({ ...current, [product]: event.target.value }))}
                  />
                  {livePrices?.[product] ? (
                    <p className="hint">Cours CoinGecko : {formatXof(livePrices[product])} XOF pour 1 {cryptoUnit(product)}.</p>
                  ) : (
                    <p className="hint">Cours CoinGecko indisponible pour le moment.</p>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
