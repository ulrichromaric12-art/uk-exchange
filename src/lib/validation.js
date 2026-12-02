import { isCrypto, parseAmount } from "./payout.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateStep({
  step,
  product,
  country,
  denom,
  denoms = [],
  cryptoAmt,
  payMethod,
  contact = "",
  cardCode = "",
  rate = 0,
  payout = 0,
  usdPrice = 0,
  xofPerUsd = 0,
}) {
  if (step === 0) {
    if (!product) {
      return { ok: false, field: "products", message: "Choisissez un produit pour continuer." };
    }
    return { ok: true, message: "" };
  }

  if (step === 1) {
    if (product === "itunes" || product === "steam") {
      if (!country) {
        return { ok: false, field: "country-search", message: "Sélectionnez le pays de la carte." };
      }
      if (!denoms.includes(denom)) {
        return { ok: false, field: "denoms", message: "Sélectionnez la valeur de la carte." };
      }
    } else if (product === "pcs" || product === "transcash") {
      if (!denoms.includes(denom)) {
        return { ok: false, field: "denoms", message: "Sélectionnez la valeur de la carte." };
      }
    } else if (isCrypto(product)) {
      const qty = parseAmount(cryptoAmt ?? "");
      if (!Number.isFinite(qty) || qty <= 0) {
        return {
          ok: false,
          field: "crypto-qty",
          message: "Indiquez une quantité supérieure à zéro. Utilisez un point ou une virgule pour les décimales.",
        };
      }
      if (qty > 1_000_000) {
        return { ok: false, field: "crypto-qty", message: "La quantité saisie est trop élevée." };
      }
      if (!(usdPrice > 0)) {
        return {
          ok: false,
          field: "crypto-qty",
          message: "Le cours en dollars est indisponible. L'envoi est bloqué tant que ce cours n'est pas chargé.",
        };
      }
      if (!(xofPerUsd > 0)) {
        return {
          ok: false,
          field: "crypto-qty",
          message: "Le taux F CFA pour 1 $ n'est pas configuré.",
        };
      }
    } else {
      return { ok: false, field: "products", message: "Produit inconnu. Revenez à l'étape précédente." };
    }

    if (!isCrypto(product) && !(rate > 0)) {
      return {
        ok: false,
        field: "denoms",
        message: "Le taux de ce produit est momentanément indisponible. Réessayez dans un instant.",
      };
    }
    if (!(payout > 0)) {
      return {
        ok: false,
        field: isCrypto(product) ? "crypto-qty" : "denoms",
        message: "Ce montant est trop faible pour calculer un versement.",
      };
    }
    return { ok: true, message: "" };
  }

  if (step === 2) {
    if (isCrypto(product) && !(usdPrice > 0)) {
      return {
        ok: false,
        field: "crypto-qty",
        message: "Le cours en dollars est indisponible. L'envoi est bloqué tant que ce cours n'est pas chargé.",
      };
    }
    if (!payMethod) {
      return { ok: false, field: "pay-methods", message: "Choisissez comment vous souhaitez être payé." };
    }
    const value = contact.trim();
    if (payMethod.id === "paypal") {
      if (value.length > 120 || !EMAIL.test(value)) {
        return { ok: false, field: "contact", message: "Indiquez une adresse e-mail PayPal valide." };
      }
    } else {
      const digits = (value.match(/\d/g) || []).length;
      if (digits < 8 || digits > 15 || !/^[0-9+\s().-]+$/.test(value)) {
        return {
          ok: false,
          field: "contact",
          message: "Indiquez un numéro de téléphone valide, avec au moins 8 chiffres.",
        };
      }
    }
    if (!isCrypto(product)) {
      const compact = cardCode.trim().replace(/[\s-]/g, "");
      if (compact.length < 6 || compact.length > 64 || !/^[a-zA-Z0-9]+$/.test(compact)) {
        return {
          ok: false,
          field: "card-code",
          message: "Indiquez le code de la carte (au moins 6 caractères, lettres et chiffres).",
        };
      }
    }
    return { ok: true, message: "" };
  }

  return { ok: true, message: "" };
}
