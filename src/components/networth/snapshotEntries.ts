import type { AnyNetWorthSnapshot, AssetEntry } from "@/schemas";
import { isV2Snapshot } from "@/types";
import { generateId } from "@/utils/id";

export type SnapshotCategory = "stocks" | "crypto" | "cash" | "stablecoins";

const syncedNames: Record<SnapshotCategory, string> = {
  stocks: "IBKR Positions (auto-synced)",
  cash: "IBKR Cash (auto-synced)",
  crypto: "Wallets (auto-synced)",
  stablecoins: "Wallets (auto-synced)",
};

const amountFormatter = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: 2,
});

export const roundAmount = (amount: number): number =>
  Number(amountFormatter.format(amount));

export const initialSnapshotEntries = (
  snapshot: AnyNetWorthSnapshot | undefined,
  category: SnapshotCategory,
  copyManualOnly: boolean,
): AssetEntry[] => {
  if (!snapshot) return [];

  if (isV2Snapshot(snapshot)) {
    return snapshot[category]
      .filter(
        (entry) => !copyManualOnly || entry.name !== syncedNames[category],
      )
      .map((entry) => ({
        ...entry,
        id: copyManualOnly ? generateId() : entry.id,
      }));
  }

  // V1 stored category totals in USD and did not record their origin.
  const amount = snapshot[category];
  return amount > 0
    ? [{ id: generateId(), name: "Legacy", amount, currency: "USD" }]
    : [];
};

export const mergeSyncedEntry = (
  entries: AssetEntry[],
  category: SnapshotCategory,
  amount: number,
): AssetEntry[] => {
  const name = syncedNames[category];
  const existing = entries.find((entry) => entry.name === name);
  return [
    ...entries.filter((entry) => entry.name !== name),
    {
      id: existing?.id ?? generateId(),
      name,
      amount: roundAmount(amount),
      currency: category === "stocks" || category === "cash" ? "EUR" : "USD",
    },
  ];
};
