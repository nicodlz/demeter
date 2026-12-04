import { describe, expect, it } from "vitest";
import type { NetWorthSnapshot, NetWorthSnapshotV2 } from "@/schemas";
import {
  initialSnapshotEntries,
  mergeSyncedEntry,
  roundAmount,
} from "./snapshotEntries";

const previous: NetWorthSnapshotV2 = {
  id: "snapshot-1",
  date: "2026-01-01",
  version: 2,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  stocks: [
    {
      id: "stocks-auto",
      name: "IBKR Positions (auto-synced)",
      amount: 100,
      currency: "USD",
    },
    {
      id: "stocks-manual",
      name: "Private shares",
      amount: 25.75,
      currency: "EUR",
    },
  ],
  crypto: [
    {
      id: "crypto-auto",
      name: "Wallets (auto-synced)",
      amount: 30,
      currency: "USD",
    },
    {
      id: "crypto-manual",
      name: "Hardware wallet",
      amount: 12,
      currency: "EUR",
    },
  ],
  cash: [
    {
      id: "cash-auto",
      name: "IBKR Cash (auto-synced)",
      amount: 20,
      currency: "USD",
    },
    {
      id: "cash-manual",
      name: "Bank account",
      amount: 400.25,
      currency: "EUR",
    },
  ],
  stablecoins: [
    {
      id: "stable-auto",
      name: "Wallets (auto-synced)",
      amount: 5,
      currency: "USD",
    },
    { id: "stable-manual", name: "Other account", amount: 17, currency: "USD" },
  ],
};

describe("net worth snapshot entries", () => {
  it("copies manual entries in every category without carrying stale synced values", () => {
    for (const category of [
      "stocks",
      "crypto",
      "cash",
      "stablecoins",
    ] as const) {
      const entries = initialSnapshotEntries(previous, category, true);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        name: previous[category][1].name,
        amount: previous[category][1].amount,
        currency: previous[category][1].currency,
      });
      expect(entries[0].id).not.toBe(previous[category][1].id);
    }
    expect(initialSnapshotEntries(undefined, "cash", true)).toEqual([]);
  });

  it("keeps all entries when editing and does not mutate the previous snapshot", () => {
    const entries = initialSnapshotEntries(previous, "cash", false);
    expect(entries).toEqual(previous.cash);
    entries[1].amount = 999;
    expect(previous.cash[1].amount).toBe(400.25);
  });

  it("updates only the synced entry and rounds provider amounts to cents", () => {
    const manual = initialSnapshotEntries(previous, "cash", true);
    const first = mergeSyncedEntry(manual, "cash", 123.4567);
    const second = mergeSyncedEntry(first, "cash", 125.678);
    expect(second).toHaveLength(2);
    expect(second[0]).toEqual(manual[0]);
    expect(second[1]).toMatchObject({
      name: "IBKR Cash (auto-synced)",
      amount: 125.68,
      currency: "EUR",
    });
    expect(second[1].id).toBe(first[1].id);
    expect(roundAmount(42.56789)).toBe(42.57);
    expect(roundAmount(1.005)).toBe(1.01);
  });

  it("uses euros for IBKR totals and dollars for Zerion totals", () => {
    expect(mergeSyncedEntry([], "stocks", 100)[0].currency).toBe("EUR");
    expect(mergeSyncedEntry([], "cash", 100)[0].currency).toBe("EUR");
    expect(mergeSyncedEntry([], "crypto", 100)[0].currency).toBe("USD");
    expect(mergeSyncedEntry([], "stablecoins", 100)[0].currency).toBe("USD");
  });

  it("preserves legacy USD totals when their source is unknown", () => {
    const legacy: NetWorthSnapshot = {
      id: "old",
      date: "2025-01-01",
      createdAt: "",
      updatedAt: "",
      stocks: 0,
      crypto: 0,
      cash: 123.45,
      stablecoins: 0,
    };
    expect(initialSnapshotEntries(legacy, "cash", true)).toMatchObject([
      { name: "Legacy", amount: 123.45, currency: "USD" },
    ]);
    expect(initialSnapshotEntries(legacy, "stocks", true)).toEqual([]);
  });
});
