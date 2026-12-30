"use client";

import { useQuery } from "@tanstack/react-query";

import { getAdminDepositAccounts } from "@/lib/api/admin";
import type { AdminDepositAccount, PaymentProvider } from "@/lib/api/types";
import {
  providerLabels,
  settlementAccountOptionLabel,
} from "@/lib/admin/settlement-accounts";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** Same cache as the Deposit Config page's receiving-accounts card. */
export const depositAccountsQueryKey = ["admin", "deposit-accounts"] as const;

/** Select value meaning "let the server work it out from the receipt". */
export const AUTO_SETTLEMENT_ACCOUNT = "auto";

export function useSettlementAccounts(enabled = true) {
  return useQuery({
    queryKey: depositAccountsQueryKey,
    queryFn: getAdminDepositAccounts,
    staleTime: 60_000,
    enabled,
  });
}

/**
 * Picks one of our receiving accounts for a payout or a manually approved
 * deposit. Controlled: the parent owns the value and the options.
 */
export function SettlementAccountPicker({
  id,
  label,
  provider,
  options,
  value,
  onChange,
  isLoading,
  isError,
  allowAuto = false,
  hint,
}: {
  id: string;
  label: string;
  provider: PaymentProvider;
  options: AdminDepositAccount[];
  value: string;
  onChange: (value: string) => void;
  isLoading: boolean;
  isError: boolean;
  /** Offer "Detect from receipt" (deposits). */
  allowAuto?: boolean;
  hint?: string;
}) {
  const providerName = providerLabels[provider] ?? provider;

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">Loading {providerName} accounts…</p>
    );
  }

  if (isError) {
    return (
      <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
        Could not load the {providerName} accounts. You can continue; this will
        show as unassigned in the settlement report.
      </p>
    );
  }

  if (options.length === 0) {
    return (
      <p className="rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
        No saved {providerName} accounts (Deposit Config). This will show as
        unassigned in the settlement report.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={`Choose the ${providerName} account`} />
        </SelectTrigger>
        <SelectContent>
          {allowAuto ? (
            <SelectItem value={AUTO_SETTLEMENT_ACCOUNT}>
              Detect from receipt (unassigned if unclear)
            </SelectItem>
          ) : null}
          {options.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {settlementAccountOptionLabel(account)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
