import { afterEach, describe, expect, it, vi } from "vitest";

import {
  clearSavedCheckoutOrder,
  createGuestOrderIdempotencyKey,
  getCheckoutIdempotencyKey,
  getSavedCheckoutOrderId,
  saveCheckoutOrderId,
} from "@/lib/checkout-storage";

describe("checkout browser storage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("creates guest order keys without depending on crypto.randomUUID", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
        return bytes;
      },
    });

    expect(createGuestOrderIdempotencyKey()).toBe("guest:000102030405060708090a0b");
  });

  it("reuses and persists an idempotency key for the same checkout", () => {
    const fingerprint = `checkout-${crypto.randomUUID()}`;
    const key = getCheckoutIdempotencyKey(fingerprint);

    expect(getCheckoutIdempotencyKey(fingerprint)).toBe(key);
    expect(sessionStorage.getItem("healthyways.checkout.idempotencyKeys")).toContain(key);
  });

  it("keeps checkout retries idempotent when browser storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    const fingerprint = `blocked-${crypto.randomUUID()}`;
    const key = getCheckoutIdempotencyKey(fingerprint);

    expect(getCheckoutIdempotencyKey(fingerprint)).toBe(key);
  });

  it("reports failed recovery persistence without throwing and clears safely", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    expect(saveCheckoutOrderId("order-1")).toBe(false);
    expect(getSavedCheckoutOrderId()).toBeUndefined();
    expect(() => clearSavedCheckoutOrder()).not.toThrow();
  });
});
