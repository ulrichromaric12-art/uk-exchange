import { describe, expect, it, vi } from "vitest";
import { genRef } from "./refs.js";

describe("genRef", () => {
  it("produit une référence UKX imprévisible", () => {
    const spy = vi.spyOn(crypto, "getRandomValues");
    const ref = genRef();
    expect(ref).toMatch(/^UKX-[0-9A-F]{12}$/);
    expect(spy).toHaveBeenCalledOnce();
    const refs = new Set(Array.from({ length: 20 }, () => genRef()));
    expect(refs.size).toBe(20);
    spy.mockRestore();
  });
});
