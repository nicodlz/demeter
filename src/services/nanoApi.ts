import { checkAddress } from "nanocurrency";
import type { CryptoWallet, TokenPosition } from "@/schemas";

// ============================================================
// Nano API using a Nano node RPC and CoinGecko
// ============================================================

const DEFAULT_NANO_RPC_URL = "https://node.somenano.com/proxy";
// 1 XNO = 10^30 raw; raw amounts are decimal strings on the wire.
const RAW_PER_XNO_BIG = 10n ** 30n;

interface NanoRpcResponse {
  balance?: string;
  receivable?: string;
  pending?: string;
  error?: string;
}

interface CoinGeckoPrice {
  nano: { usd: number };
}

/** Validate a Nano address (nano_ or legacy xrb_ prefix) with its checksum. */
export function isValidNanoAddress(address: string): boolean {
  const normalized = address.startsWith("xrb_")
    ? `nano_${address.slice(4)}`
    : address;
  return checkAddress(normalized);
}

/** Public node by default; the operator can override with VITE_NANO_RPC_URL. */
function getNanoRpcUrl(): string {
  return import.meta.env.VITE_NANO_RPC_URL || DEFAULT_NANO_RPC_URL;
}

async function nanoRpc<T>(
  action: string,
  params: Record<string, string>,
): Promise<T> {
  const response = await fetch(getNanoRpcUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...params }),
  });
  if (!response.ok) {
    throw new Error(
      `Nano RPC error: ${response.status} ${response.statusText}`,
    );
  }
  const data = await response.json();
  if (data.error) throw new Error(`Nano RPC error: ${data.error}`);
  return data as T;
}

/**
 * XNO held by an account: its balance plus funds sent to it that it has not
 * received yet (`receivable`, older nodes: `pending`), which already belong to
 * the holder. Summed as BigInt raw and parsed from the exact decimal text, so
 * the JS number TokenPosition.amount needs is rounded once.
 */
export function heldXno(data: NanoRpcResponse): number {
  if (!data.balance || !/^\d+$/.test(data.balance)) {
    throw new Error("Nano RPC returned no balance");
  }
  const waiting = data.receivable ?? data.pending ?? "0";
  if (!/^\d+$/.test(waiting)) throw new Error("Nano RPC returned a bad receivable amount");
  const raw = BigInt(data.balance) + BigInt(waiting);
  const whole = raw / RAW_PER_XNO_BIG;
  const fraction = (raw % RAW_PER_XNO_BIG).toString().padStart(30, "0");
  // Parsing the exact decimal text rounds once, to the nearest double.
  return Number(`${whole}.${fraction}`);
}

/** Fetch XNO held by one address from a Nano node RPC (no API key). */
async function fetchNanoBalance(address: string): Promise<number> {
  if (!isValidNanoAddress(address)) throw new Error("Invalid Nano address");
  const data = await nanoRpc<NanoRpcResponse>("account_balance", {
    account: address,
  });
  // TokenPosition.amount is a JS number, so raw is converted to XNO here.
  return heldXno(data);
}

/** Fetch current XNO price in USD using the free CoinGecko public endpoint. */
async function fetchNanoPrice(): Promise<number> {
  const url =
    "https://api.coingecko.com/api/v3/simple/price?ids=nano&vs_currencies=usd";
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(
      `CoinGecko API error: ${response.status} ${response.statusText}`,
    );
  }
  const data: CoinGeckoPrice = await response.json();
  return data.nano.usd;
}

/** Fetch XNO position for a single Nano wallet. */
export async function fetchNanoPosition(
  wallet: CryptoWallet,
  xnoPrice?: number,
): Promise<TokenPosition> {
  const [xnoAmount, price] = await Promise.all([
    fetchNanoBalance(wallet.address),
    xnoPrice !== undefined ? Promise.resolve(xnoPrice) : fetchNanoPrice(),
  ]);
  return {
    id: `${wallet.id}-xno`,
    symbol: "XNO",
    name: "Nano",
    amount: xnoAmount,
    usdValue: xnoAmount * price,
    chain: "nano",
    isStablecoin: false,
    isNative: true,
    positionType: "wallet",
    walletId: wallet.id,
  };
}

/** Fetch XNO positions for multiple Nano wallets. */
export async function fetchAllNanoPositions(
  wallets: CryptoWallet[],
): Promise<{
  positions: TokenPosition[];
  errors: Array<{ walletId: string; address: string; error: string }>;
}> {
  const positions: TokenPosition[] = [];
  const errors: Array<{ walletId: string; address: string; error: string }> =
    [];
  if (wallets.length === 0) return { positions, errors };

  // Fetch the XNO price once for all wallets (rate limits, consistent errors).
  let xnoPrice: number;
  try {
    xnoPrice = await fetchNanoPrice();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    for (const wallet of wallets) {
      errors.push({ walletId: wallet.id, address: wallet.address, error: message });
    }
    return { positions, errors };
  }

  for (const wallet of wallets) {
    try {
      positions.push(await fetchNanoPosition(wallet, xnoPrice));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push({ walletId: wallet.id, address: wallet.address, error: message });
    }
  }
  return { positions, errors };
}
