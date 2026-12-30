import type {
  AdminDepositAccount,
  PaymentProvider,
  SettlementDailyTotals,
  SettlementDepositItem,
  SettlementWithdrawalItem,
} from "@/lib/api/types";

export const providerLabels: Record<PaymentProvider, string> = {
  TELEBIRR: "Telebirr",
  CBE: "CBE",
  AWASH: "Awash",
  BOA: "Bank of Abyssinia",
};

const statusRank: Record<AdminDepositAccount["status"], number> = {
  ACTIVE: 0,
  ACCEPTING: 1,
  RETIRED: 2,
};

function byStatusThenOrder(left: AdminDepositAccount, right: AdminDepositAccount) {
  return (
    statusRank[left.status] - statusRank[right.status] ||
    left.sortOrder - right.sortOrder
  );
}

/**
 * Accounts a payout can be sent from: the withdrawal's provider only, not
 * retired. Active accounts first, in admin sort order.
 */
export function payoutAccountOptions(
  accounts: readonly AdminDepositAccount[],
  provider: PaymentProvider,
): AdminDepositAccount[] {
  return accounts
    .filter(
      (account) => account.provider === provider && account.status !== "RETIRED",
    )
    .sort(byStatusThenOrder);
}

/**
 * Accounts a deposit may have arrived in: the deposit's provider, retired
 * ones included (an old pending deposit can be paid to a retired number).
 */
export function receivingAccountOptions(
  accounts: readonly AdminDepositAccount[],
  provider: PaymentProvider,
): AdminDepositAccount[] {
  return accounts
    .filter((account) => account.provider === provider)
    .sort(byStatusThenOrder);
}

/**
 * Preselect only when there is no choice to make: exactly one active account.
 * With two or more (e.g. several Telebirr numbers) the admin must pick, so a
 * default never records the wrong account.
 */
export function defaultSettlementAccountId(
  options: readonly AdminDepositAccount[],
): string | null {
  const active = options.filter((account) => account.status === "ACTIVE");
  return active.length === 1 ? active[0].id : null;
}

export function settlementAccountOptionLabel(account: AdminDepositAccount) {
  const name = account.label?.trim() || account.receiverName.trim();
  const status =
    account.status === "ACTIVE"
      ? ""
      : account.status === "ACCEPTING"
        ? " (retiring)"
        : " (retired)";
  return `${name ? `${name} · ` : ""}${account.accountNumber}${status}`;
}

function csvCell(value: string | number | null | undefined) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRows(rows: Array<Array<string | number | null | undefined>>) {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** CSV export of one settlement account: daily totals, then every movement. */
export function buildSettlementCsv(params: {
  title: string;
  from: string;
  to: string;
  dailyTotals: readonly SettlementDailyTotals[];
  deposits: readonly SettlementDepositItem[];
  withdrawals: readonly SettlementWithdrawalItem[];
}): string {
  const sections = [
    csvRows([[params.title], ["From", params.from || "all"], ["To", params.to || "all"]]),
    csvRows([
      ["Date", "Deposits in", "Deposit count", "Withdrawals out", "Withdrawal count", "Net"],
      ...params.dailyTotals.map((day) => [
        day.date,
        day.depositsTotal,
        day.depositCount,
        day.withdrawalsTotal,
        day.withdrawalCount,
        day.net,
      ]),
    ]),
    csvRows([
      ["Deposits"],
      ["Approved at", "Amount", "Method", "Reference", "Player", "Phone", "Approval", "Approved by", "Account link"],
      ...params.deposits.map((deposit) => [
        deposit.verifiedAt,
        deposit.amount,
        deposit.provider,
        deposit.transactionRef,
        deposit.user.fullName,
        deposit.user.phoneNumber,
        deposit.approvalSource,
        deposit.approvedBy?.fullName,
        deposit.attribution,
      ]),
    ]),
    csvRows([
      ["Withdrawals"],
      ["Paid at", "Amount", "Method", "Receiver", "Player", "Phone", "Approval", "Approved by", "Proof"],
      ...params.withdrawals.map((withdrawal) => [
        withdrawal.paidAt,
        withdrawal.amount,
        withdrawal.provider,
        withdrawal.receiverAccount || withdrawal.receiverPhone,
        withdrawal.user.fullName,
        withdrawal.user.phoneNumber,
        withdrawal.approvalSource,
        withdrawal.approvedBy?.fullName,
        withdrawal.payoutTransactionUrl || withdrawal.payoutRef,
      ]),
    ]),
  ];
  return sections.join("\r\n\r\n");
}
