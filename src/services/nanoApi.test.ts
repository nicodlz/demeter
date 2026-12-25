import { describe, expect, it } from "vitest";
import { heldXno, isValidNanoAddress } from "./nanoApi";

describe("Nano address validation", () => {
  const genesis =
    "nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3";

  it("accepts the genesis account and its legacy xrb_ prefix", () => {
    expect(isValidNanoAddress(genesis)).toBe(true);
    expect(isValidNanoAddress(genesis.replace("nano_", "xrb_"))).toBe(true);
  });

  it("rejects an address with a changed checksum character", () => {
    expect(isValidNanoAddress(`${genesis.slice(0, -1)}4`)).toBe(false);
  });

  it("rejects malformed addresses", () => {
    expect(isValidNanoAddress("nano_")).toBe(false);
    expect(isValidNanoAddress("0x0000000000000000000000000000000000000000")).toBe(false);
  });
});

describe("Nano holdings", () => {
  it("adds receivable funds to the balance", () => {
    expect(
      heldXno({ balance: "1000000000000000000000000000000", receivable: "500000000000000000000000000000" }),
    ).toBe(1.5);
    expect(heldXno({ balance: "0", pending: "2000000000000000000000000000000" })).toBe(2);
    expect(heldXno({ balance: "2000000000000000000000000000000" })).toBe(2);
  });

  it("converts raw amounts above 2^53 from exact integer parts", () => {
    // 1234567890123456789012345678901 raw = 1.234567890123456789012345678901 XNO
    expect(heldXno({ balance: "1234567890123456789012345678901", receivable: "0" })).toBe(
      Number("1.234567890123456789012345678901"),
    );
    expect(heldXno({ balance: "123456789000000000000000000000000000000" })).toBe(123456789);
  });

  it("rejects a missing or malformed balance", () => {
    expect(() => heldXno({})).toThrow();
    expect(() => heldXno({ balance: "1e30" })).toThrow();
  });
});
