import { describe, expect, it } from "vitest";
import { validateStep } from "./validation.js";

describe("validateStep", () => {
  it("exige un produit, puis un pays et un montant", () => {
    expect(validateStep({ step: 0, product: null }).ok).toBe(false);
    expect(
      validateStep({
        step: 1,
        product: "itunes",
        country: null,
        denoms: [10, 25],
        rate: 400,
        payout: 0,
      }).message,
    ).toMatch(/pays/i);
  });

  it("refuse un e-mail PayPal invalide et un code trop court", () => {
    const result = validateStep({
      step: 2,
      product: "itunes",
      payMethod: { id: "paypal", name: "PayPal" },
      contact: "pas-un-email",
      cardCode: "AB",
    });
    expect(result.field).toBe("contact");
    const code = validateStep({
      step: 2,
      product: "steam",
      payMethod: { id: "wave", name: "Wave" },
      contact: "+225 07 00 00 00 00",
      cardCode: "12",
    });
    expect(code.field).toBe("card-code");
  });

  it("accepte un téléphone et ne demande pas de code pour une crypto", () => {
    const result = validateStep({
      step: 2,
      product: "btc",
      payMethod: { id: "orange", name: "Orange Money" },
      contact: "0701020304",
      cardCode: "",
      rate: 36_000_000,
      payout: 360_000,
    });
    expect(result.ok).toBe(true);
  });
});
