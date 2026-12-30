"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Download,
  ExternalLink,
  Loader2,
  Scale,
} from "lucide-react";

import {
  getSettlementAccountReport,
  getSettlementTransactions,
  setWithdrawalPayoutAccount,
} from "@/lib/api/admin";
import { getApiErrorMessage } from "@/lib/api/errors";
import type {
  SettlementDepositItem,
  SettlementSourceTotal,
  SettlementTransactionType,
  SettlementWithdrawalItem,
} from "@/lib/api/types";
import { adminToast } from "@/lib/admin/admin-toast";
import {
  buildSettlementCsv,
  defaultSettlementAccountId,
  providerLabels,
  receivingAccountOptions,
  settlementAccountOptionLabel,
} from "@/lib/admin/settlement-accounts";
import { useAdminMutation } from "@/lib/admin/use-admin-mutation";
import { ConfirmActionDialog } from "@/components/admin/confirm-action-dialog";
import {
  SettlementAccountPicker,
  useSettlementAccounts,
} from "@/components/admin/settlement-account-picker";
import { formatCurrency, formatDateTime } from "@/lib/formatters";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { AdminEmptyState } from "@/components/admin/admin-table-state";
import { ReportMetricCard } from "@/components/admin/report-metric-card";
import { SettlementPeriodFilter } from "@/components/admin/settlement-period-filter";
import {
  settlementPeriodQuery,
  settlementPeriodRange,
  type SettlementPeriod,
  type SettlementRange,
} from "@/lib/admin/settlement-period";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;
/** Export reads every page; the backend allows up to 150 rows per page. */
const EXPORT_PAGE_SIZE = 150;
const EXPORT_MAX_PAGES = 200;

const sourceLabels: Record<SettlementSourceTotal["source"], string> = {
  AUTOMATIC: "Automatic (Verify.ET)",
  LOCAL: "Local Telebirr check",
  MANUAL: "Manual (admin)",
  UNKNOWN: "Not recorded",
};

function netClass(value: string) {
  const numeric = Number(value);
  return numeric < 0 ? "text-destructive" : numeric > 0 ? "text-emerald-600" : "";
}

async function fetchAllTransactions<
  T extends SettlementDepositItem | SettlementWithdrawalItem,
>(key: string, range: SettlementRange, type: SettlementTransactionType) {
  const items: T[] = [];
  for (let page = 1; page <= EXPORT_MAX_PAGES; page += 1) {
    const result = await getSettlementTransactions<T>(key, {
      from: range.from || undefined,
      to: range.to || undefined,
      type,
      page,
      pageSize: EXPORT_PAGE_SIZE,
    });
    items.push(...result.items);
    if (page >= result.pagination.totalPages) {
      break;
    }
  }
  return items;
}

function SourceTable({
  title,
  rows,
}: {
  title: string;
  rows: SettlementSourceTotal[];
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">None in this period.</p>
      ) : (
        <Table>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.source}>
                <TableCell>{sourceLabels[row.source] ?? row.source}</TableCell>
                <TableCell className="text-right">
                  {row.count.toLocaleString()}
                </TableCell>
                <TableCell className="text-right font-medium">
                  {formatCurrency(row.total)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function TransactionsTable({
  accountKey,
  range,
  type,
}: {
  accountKey: string;
  range: SettlementRange;
  type: SettlementTransactionType;
}) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: [
      "admin",
      "reports",
      "settlement",
      accountKey,
      "transactions",
      type,
      range.from,
      range.to,
      page,
    ],
    queryFn: () =>
      getSettlementTransactions<SettlementDepositItem | SettlementWithdrawalItem>(
        accountKey,
        {
          from: range.from || undefined,
          to: range.to || undefined,
          type,
          page,
          pageSize: PAGE_SIZE,
        },
      ),
    placeholderData: (previous) => previous,
  });

  // Payouts: show and set the account each one was sent from.
  const accountsQuery = useSettlementAccounts(type === "withdrawal");
  const accounts = accountsQuery.data?.accounts ?? [];
  const accountName = (accountId: string | null) => {
    const account = accounts.find((entry) => entry.id === accountId);
    return account ? settlementAccountOptionLabel(account) : null;
  };
  const [assignTarget, setAssignTarget] =
    useState<SettlementWithdrawalItem | null>(null);
  const [assignChoice, setAssignChoice] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);
  // History: retired accounts are allowed (an old payout may have used one).
  const assignOptions = assignTarget
    ? receivingAccountOptions(accounts, assignTarget.provider)
    : [];
  const assignValue =
    assignChoice ??
    assignTarget?.payoutAccountId ??
    defaultSettlementAccountId(assignOptions) ??
    "";
  const closeAssign = () => {
    setAssignTarget(null);
    setAssignChoice(null);
    setAssignError(null);
  };
  const assignMutation = useAdminMutation({
    mutationFn: (variables: { withdrawalId: string; payoutAccountId: string }) =>
      setWithdrawalPayoutAccount(
        variables.withdrawalId,
        variables.payoutAccountId,
      ),
    successMessage: "Payout account saved.",
    errorMessage: "Could not save the payout account.",
    invalidateQueryKeys: [
      ["admin", "reports", "settlement"],
      ["admin", "withdrawals"],
    ],
    onSuccess: closeAssign,
  });

  if (query.isError) {
    return (
      <AdminEmptyState
        title="Could not load transactions"
        description={getApiErrorMessage(query.error)}
      />
    );
  }
  if (!query.data) {
    return <Skeleton className="h-40 rounded-xl" />;
  }
  if (query.data.items.length === 0) {
    return (
      <AdminEmptyState
        title={type === "deposit" ? "No deposits" : "No payouts"}
        description="Nothing in this period."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      {type === "deposit" ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Approved</TableHead>
              <TableHead>Player</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Approval</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(query.data.items as SettlementDepositItem[]).map((deposit) => (
              <TableRow key={deposit.id}>
                <TableCell className="whitespace-nowrap">
                  {formatDateTime(deposit.verifiedAt)}
                </TableCell>
                <TableCell>
                  <p className="font-medium">{deposit.user.fullName}</p>
                  <p className="text-xs text-muted-foreground">
                    {deposit.user.phoneNumber}
                  </p>
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {deposit.transactionRef}
                  {deposit.attribution === "inferred" ? (
                    <Badge variant="outline" className="ml-2">
                      matched from receipt
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell>
                  {deposit.approvalSource
                    ? sourceLabels[deposit.approvalSource]
                    : sourceLabels.UNKNOWN}
                  {deposit.approvedBy ? (
                    <p className="text-xs text-muted-foreground">
                      {deposit.approvedBy.fullName}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell className="text-right font-medium">
                  {formatCurrency(deposit.amount)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Paid</TableHead>
              <TableHead>Player</TableHead>
              <TableHead>Sent to</TableHead>
              <TableHead>Approved by</TableHead>
              <TableHead>Paid from</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(query.data.items as SettlementWithdrawalItem[]).map(
              (withdrawal) => (
                <TableRow key={withdrawal.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(withdrawal.paidAt)}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{withdrawal.user.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {withdrawal.user.phoneNumber}
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {withdrawal.receiverAccount || withdrawal.receiverPhone || "-"}
                    {withdrawal.payoutTransactionUrl ? (
                      <a
                        href={withdrawal.payoutTransactionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        proof <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </TableCell>
                  <TableCell>{withdrawal.approvedBy?.fullName ?? "-"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      {withdrawal.payoutAccountId ? (
                        <span className="text-xs">
                          {accountName(withdrawal.payoutAccountId) ?? "Saved account"}
                        </span>
                      ) : (
                        <Badge variant="outline">Unassigned</Badge>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant={withdrawal.payoutAccountId ? "ghost" : "outline"}
                        onClick={() => {
                          setAssignChoice(null);
                          setAssignError(null);
                          setAssignTarget(withdrawal);
                        }}
                      >
                        {withdrawal.payoutAccountId ? "Change" : "Choose account"}
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {formatCurrency(withdrawal.amount)}
                  </TableCell>
                </TableRow>
              ),
            )}
          </TableBody>
        </Table>
      )}
      <AdminPagination
        pagination={query.data.pagination}
        onPageChange={setPage}
      />
      <ConfirmActionDialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open) {
            closeAssign();
          }
        }}
        title="Paid from account"
        description={
          assignTarget
            ? `Which ${providerLabels[assignTarget.provider]} account sent ${formatCurrency(assignTarget.amount)} to ${assignTarget.user.fullName}? This only changes the settlement report, not money or balances.`
            : "Choose the payout account."
        }
        confirmLabel="Save"
        errorMessage={assignError}
        extraContent={
          assignTarget ? (
            <SettlementAccountPicker
              id="assign-payout-account"
              label="Paid from account"
              provider={assignTarget.provider}
              options={assignOptions}
              value={assignValue}
              onChange={setAssignChoice}
              isLoading={accountsQuery.isLoading}
              isError={accountsQuery.isError}
            />
          ) : null
        }
        onConfirm={() => {
          if (!assignTarget) {
            return;
          }
          if (!assignValue) {
            setAssignError("Choose the account this payout was sent from.");
            return;
          }
          assignMutation.mutate({
            withdrawalId: assignTarget.id,
            payoutAccountId: assignValue,
          });
        }}
        isPending={assignMutation.isPending}
      />
    </div>
  );
}

export function SettlementAccountDetail({
  accountKey,
  initialPeriod,
}: {
  accountKey: string;
  initialPeriod: SettlementPeriod;
}) {
  const router = useRouter();
  const [period, setPeriod] = useState(initialPeriod);
  const [isExporting, setIsExporting] = useState(false);
  const basePath = `/reports/financial/settlement/${encodeURIComponent(accountKey)}`;

  const range = settlementPeriodRange(period);
  const changePeriod = (
    update: (current: SettlementPeriod) => SettlementPeriod,
  ) => {
    const next = update(period);
    setPeriod(next);
    router.replace(`${basePath}${settlementPeriodQuery(next)}`, {
      scroll: false,
    });
  };

  const detailQuery = useQuery({
    queryKey: [
      "admin",
      "reports",
      "settlement",
      accountKey,
      range.from,
      range.to,
    ],
    queryFn: () =>
      getSettlementAccountReport(accountKey, {
        from: range.from || undefined,
        to: range.to || undefined,
      }),
    placeholderData: (previous) => previous,
  });

  const detail = detailQuery.data;
  const title = detail
    ? (detail.account?.label ?? "Unassigned")
    : accountKey === "unassigned"
      ? "Unassigned"
      : "Settlement account";

  const exportCsv = async () => {
    if (!detail) {
      return;
    }
    setIsExporting(true);
    try {
      const [deposits, withdrawals] = await Promise.all([
        fetchAllTransactions<SettlementDepositItem>(accountKey, range, "deposit"),
        fetchAllTransactions<SettlementWithdrawalItem>(
          accountKey,
          range,
          "withdrawal",
        ),
      ]);
      const csv = buildSettlementCsv({
        title: detail.account
          ? `${title} (${providerLabels[detail.account.provider]} ${detail.account.account})`
          : title,
        from: range.from,
        to: range.to,
        dailyTotals: detail.dailyTotals,
        deposits,
        withdrawals,
      });
      const url = URL.createObjectURL(
        new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `settlement-${title.replace(/[^\w-]+/g, "_")}-${range.from || "all"}-${range.to || "all"}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      adminToast.error(getApiErrorMessage(error, "Could not export the CSV."));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link
            href={`/reports/financial/settlement${settlementPeriodQuery(period)}`}
          >
            <ArrowLeft className="size-4" />
            All accounts
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!detail || isExporting}
          onClick={() => void exportCsv()}
        >
          {isExporting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          {isExporting ? "Preparing CSV…" : "Export CSV"}
        </Button>
      </div>

      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        {detail?.account ? (
          <p className="text-sm text-muted-foreground">
            {providerLabels[detail.account.provider]} ·{" "}
            <span className="font-mono">{detail.account.account}</span>
            {detail.account.isActive ? "" : " · retired"}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Money not tied to a receiving account.
          </p>
        )}
      </div>

      <SettlementPeriodFilter period={period} onChange={changePeriod} />

      {detailQuery.isError ? (
        <AdminEmptyState
          title="Could not load this account"
          description={getApiErrorMessage(detailQuery.error)}
        />
      ) : null}

      {!detail && detailQuery.isLoading ? (
        <Skeleton className="h-28 rounded-xl" />
      ) : null}

      {detail ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <ReportMetricCard
              title="Money in (deposits)"
              value={formatCurrency(detail.summary.depositsTotal)}
              description={`${detail.summary.depositCount.toLocaleString()} approved deposits`}
              icon={<ArrowDownToLine className="size-5" />}
            />
            <ReportMetricCard
              title="Money out (payouts)"
              value={formatCurrency(detail.summary.withdrawalsTotal)}
              description={`${detail.summary.withdrawalCount.toLocaleString()} paid withdrawals`}
              icon={<ArrowUpFromLine className="size-5" />}
            />
            <ReportMetricCard
              title="Net"
              value={formatCurrency(detail.summary.net)}
              description="Money in minus money out"
              icon={<Scale className="size-5" />}
              emphasize
            />
          </div>

          {detail.byProvider?.length ? (
            <Card>
              <CardHeader>
                <CardTitle>By payment method</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Method</TableHead>
                      <TableHead className="text-right">In</TableHead>
                      <TableHead className="text-right">Out</TableHead>
                      <TableHead className="text-right">Net</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.byProvider.map((row) => (
                      <TableRow key={row.provider}>
                        <TableCell>{providerLabels[row.provider]}</TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(row.depositsTotal)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(row.withdrawalsTotal)}
                        </TableCell>
                        <TableCell className={cn("text-right", netClass(row.net))}>
                          {formatCurrency(row.net)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Daily</CardTitle>
                <CardDescription>Money in, out and net per day.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {detail.dailyTotals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No movement in this period.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">In</TableHead>
                        <TableHead className="text-right">Out</TableHead>
                        <TableHead className="text-right">Net</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.dailyTotals.map((day) => (
                        <TableRow key={day.date}>
                          <TableCell className="whitespace-nowrap">
                            {day.date}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatCurrency(day.depositsTotal)}
                            <span className="ml-1 text-xs text-muted-foreground">
                              ({day.depositCount})
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            {formatCurrency(day.withdrawalsTotal)}
                            <span className="ml-1 text-xs text-muted-foreground">
                              ({day.withdrawalCount})
                            </span>
                          </TableCell>
                          <TableCell
                            className={cn("text-right font-medium", netClass(day.net))}
                          >
                            {formatCurrency(day.net)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>How it was approved</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <SourceTable
                  title="Deposits"
                  rows={detail.approvalSources.deposits}
                />
                <SourceTable
                  title="Payouts"
                  rows={detail.approvalSources.withdrawals}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="pt-6">
              <Tabs defaultValue="deposit">
                <TabsList>
                  <TabsTrigger value="deposit">
                    Deposits ({detail.summary.depositCount.toLocaleString()})
                  </TabsTrigger>
                  <TabsTrigger value="withdrawal">
                    Payouts ({detail.summary.withdrawalCount.toLocaleString()})
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="deposit">
                  <TransactionsTable
                    key={`deposit-${range.from}-${range.to}`}
                    accountKey={accountKey}
                    range={range}
                    type="deposit"
                  />
                </TabsContent>
                <TabsContent value="withdrawal">
                  <TransactionsTable
                    key={`withdrawal-${range.from}-${range.to}`}
                    accountKey={accountKey}
                    range={range}
                    type="withdrawal"
                  />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
