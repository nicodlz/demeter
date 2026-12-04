import { useState } from "react";
import type {
  NetWorthSnapshotV2,
  AssetEntry,
  Currency,
  AnyNetWorthSnapshot,
} from "@/schemas";
import { isV2Snapshot } from "@/types";
import { formatCurrency } from "@/utils/formatters";
import { usePrivacyMode } from "@/hooks/usePrivacyMode";
import { todayLocalISO } from "@/utils/date";
import { useExchangeRate } from "@/hooks/useExchangeRate";
import { useCrypto } from "@/hooks/useCrypto";
import { useIbkr } from "@/hooks/useIbkr";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { AssetCategoryInput } from "./AssetCategoryInput";
import { Sparkles } from "lucide-react";
import { initialSnapshotEntries, mergeSyncedEntry } from "./snapshotEntries";

interface SnapshotFormProps {
  snapshot?: AnyNetWorthSnapshot;
  previousSnapshot?: AnyNetWorthSnapshot;
  currency: Currency;
  onSubmit: (
    data: Omit<NetWorthSnapshotV2, "id" | "createdAt" | "updatedAt">,
  ) => void;
  onCancel: () => void;
}

const LegacySnapshotNotice = ({
  previousSnapshot,
  editing,
}: {
  previousSnapshot?: AnyNetWorthSnapshot;
  editing: boolean;
}) => {
  if (editing || !previousSnapshot || isV2Snapshot(previousSnapshot))
    return null;
  return (
    <p className="text-sm text-muted-foreground">
      The previous snapshot contains totals with unknown sources. Review the
      Legacy entries before auto-filling to avoid counting them twice.
    </p>
  );
};

export const SnapshotForm = ({
  snapshot,
  previousSnapshot,
  currency,
  onSubmit,
  onCancel,
}: SnapshotFormProps) => {
  const { mask } = usePrivacyMode();
  const { convert, loading: rateLoading } = useExchangeRate();
  const {
    getTotalCryptoValue,
    getTotalStablecoinValue,
    lastSyncAt,
    positions,
  } = useCrypto();
  const {
    positions: ibkrPositions,
    totalPositionValue: ibkrTotalValue,
    totalCashValue: ibkrCashValue,
    lastSyncAt: ibkrLastSyncAt,
  } = useIbkr();

  const hasCryptoData = positions.length > 0 && lastSyncAt !== null;
  const hasIbkrData = ibkrPositions.length > 0 && ibkrLastSyncAt !== null;
  const hasAnySource = hasCryptoData || hasIbkrData;

  const sourceSnapshot = snapshot ?? previousSnapshot;
  const copyManualOnly = !snapshot;

  const [date, setDate] = useState(snapshot?.date || todayLocalISO());
  const [stocks, setStocks] = useState<AssetEntry[]>(() =>
    initialSnapshotEntries(sourceSnapshot, "stocks", copyManualOnly),
  );
  const [cryptoEntries, setCryptoEntries] = useState<AssetEntry[]>(() =>
    initialSnapshotEntries(sourceSnapshot, "crypto", copyManualOnly),
  );
  const [cash, setCash] = useState<AssetEntry[]>(() =>
    initialSnapshotEntries(sourceSnapshot, "cash", copyManualOnly),
  );
  const [stablecoins, setStablecoins] = useState<AssetEntry[]>(() =>
    initialSnapshotEntries(sourceSnapshot, "stablecoins", copyManualOnly),
  );
  const [notes, setNotes] = useState(snapshot?.notes || "");

  const handleAutoFillAll = () => {
    // Fill crypto & stablecoins from Zerion wallets
    if (hasCryptoData) {
      const cryptoValue = getTotalCryptoValue;
      const stablecoinValue = getTotalStablecoinValue;

      setCryptoEntries((entries) =>
        mergeSyncedEntry(entries, "crypto", cryptoValue),
      );
      setStablecoins((entries) =>
        mergeSyncedEntry(entries, "stablecoins", stablecoinValue),
      );
    }

    // Fill stocks & cash from IBKR
    if (hasIbkrData) {
      setStocks((entries) =>
        mergeSyncedEntry(entries, "stocks", ibkrTotalValue),
      );
      setCash((entries) => mergeSyncedEntry(entries, "cash", ibkrCashValue));
    }
  };

  const calculateCategoryTotal = (entries: AssetEntry[]): number => {
    return entries.reduce((sum, entry) => {
      return sum + convert(entry.amount, entry.currency, currency);
    }, 0);
  };

  const total =
    calculateCategoryTotal(stocks) +
    calculateCategoryTotal(cryptoEntries) +
    calculateCategoryTotal(cash) +
    calculateCategoryTotal(stablecoins);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      date,
      version: 2,
      stocks,
      crypto: cryptoEntries,
      cash,
      stablecoins,
      notes: notes || undefined,
    });
  };

  const sourceLabels: string[] = [];
  if (hasCryptoData) sourceLabels.push("Zerion");
  if (hasIbkrData) sourceLabels.push("IBKR");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{snapshot ? "Edit Snapshot" : "New Snapshot"}</CardTitle>
        <CardDescription>
          Record your net worth at a specific date
          {rateLoading && (
            <span className="ml-2 text-xs text-muted-foreground">
              (Loading exchange rate...)
            </span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="date">Date</Label>
            <Input
              id="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <LegacySnapshotNotice
            previousSnapshot={previousSnapshot}
            editing={Boolean(snapshot)}
          />

          {hasAnySource && (
            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg border">
              <div className="text-sm">
                <span className="font-medium">Auto-fill from all sources</span>
                <span className="text-muted-foreground ml-2">
                  {sourceLabels.join(" + ")}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAutoFillAll}
              >
                <Sparkles className="h-4 w-4 mr-2" />
                Auto-fill all
              </Button>
            </div>
          )}

          <div className="space-y-3">
            <AssetCategoryInput
              label="Stocks"
              entries={stocks}
              onChange={setStocks}
              convert={convert}
            />

            <AssetCategoryInput
              label="Crypto"
              entries={cryptoEntries}
              onChange={setCryptoEntries}
              convert={convert}
            />

            <AssetCategoryInput
              label="Cash"
              entries={cash}
              onChange={setCash}
              convert={convert}
            />

            <AssetCategoryInput
              label="Stablecoins"
              entries={stablecoins}
              onChange={setStablecoins}
              convert={convert}
            />
          </div>

          <div className="p-4 bg-muted rounded-lg">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium text-muted-foreground">
                Total Net Worth
              </span>
              <span className="text-2xl font-bold">
                {mask(formatCurrency(total, currency))}
              </span>
            </div>
          </div>

          <div>
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any notes about this snapshot..."
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit">
              {snapshot ? "Update" : "Save"} Snapshot
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
