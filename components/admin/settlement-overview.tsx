"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  ChevronRight,
  HelpCircle,
  Scale,
} from "lucide-react";

import { getSettlementReport } from "@/lib/api/admin";
import { getApiErrorMessage } from "@/lib/api/errors";
import {
  UNASSIGNED_SETTLEMENT_KEY,
  type PaymentProvider,
  type SettlementAccountRow,
  type SettlementTotals,
} from "@/lib/api/types";
import { providerLabels } from "@/lib/admin/settlement-accounts";
import { formatCurrency } from "@/lib/formatters";
import { AdminEmptyState } from "@/components/admin/admin-table-state";
import { ReportMetricCard } from "@/components/admin/report-metric-card";
import { SettlementPeriodFilter } from "@/components/admin/settlement-period-filter";
import {
  settlementPeriodQuery,
  settlementPeriodRange,
  type SettlementPeriod,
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
import { cn } from "@/lib/utils";

const PROVIDER_ORDER: PaymentProvider[] = ["TELEBIRR", "CBE", "AWASH", "BOA"];

export const settlementReportQueryKey = (from: string, to: string) =>
  ["admin", "reports", "settlement", from, to] as const;

function hasActivity(totals: SettlementTotals) {
  return totals.depositCount > 0 || totals.withdrawalCount > 0;
}

function NetValue({ value }: { value: string }) {
  const numeric = Number(value);
  return (
    <span
      className={cn(
        "font-semibold",
        numeric < 0 ? "text-destructive" : numeric > 0 ? "text-emerald-600" : "",
      )}
    >
      {formatCurrency(value)}
    </span>
  );
}

function TotalsLines({ totals }: { totals: SettlementTotals }) {
  return (
    <dl className="grid grid-cols-3 gap-2 text-sm">
      <div>
        <dt className="text-xs text-muted-foreground">In</dt>
        <dd className="font-medium">{formatCurrency(totals.depositsTotal)}</dd>
        <dd className="text-xs text-muted-foreground">
          {totals.depositCount.toLocaleString()} deposits
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Out</dt>
        <dd className="font-medium">{formatCurrency(totals.withdrawalsTotal)}</dd>
        <dd className="text-xs text-muted-foreground">
          {totals.withdrawalCount.toLocaleString()} payouts
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Net</dt>
        <dd>
          <NetValue value={totals.net} />
        </dd>
      </div>
    </dl>
  );
}

function AccountCard({
  account,
  href,
}: {
  account: SettlementAccountRow;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group block rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{account.label}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">
            {account.account}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {account.isActive ? null : <Badge variant="secondary">Retired</Badge>}
          <ChevronRight className="size-4 text-muted-foreground group-hover:text-foreground" />
        </div>
      </div>
      <TotalsLines totals={account} />
    </Link>
  );
}

export function SettlementOverview({
  initialPeriod,
}: {
  initialPeriod: SettlementPeriod;
}) {
  const router = useRouter();
  const [period, setPeriod] = useState(initialPeriod);
  const [showRetired, setShowRetired] = useState(false);

  const range = settlementPeriodRange(period);
  const changePeriod = (
    update: (current: SettlementPeriod) => SettlementPeriod,
  ) => {
    const next = update(period);
    setPeriod(next);
    router.replace(`/reports/financial/settlement${settlementPeriodQuery(next)}`, {
      scroll: false,
    });
  };

  const reportQuery = useQuery({
    queryKey: settlementReportQueryKey(range.from, range.to),
    queryFn: () =>
      getSettlementReport({
        from: range.from || undefined,
        to: range.to || undefined,
      }),
    placeholderData: (previous) => previous,
  });

  const report = reportQuery.data;
  const query = settlementPeriodQuery(period);

  const groups = useMemo(() => {
    const accounts = report?.accounts ?? [];
    return PROVIDER_ORDER.map((provider) => {
      const providerAccounts = accounts.filter(
        (account) => account.provider === provider,
      );
      const visible = providerAccounts.filter(
        (account) => account.isActive || showRetired || hasActivity(account),
      );
      return {
        provider,
        visible,
        hiddenRetired: providerAccounts.length - visible.length,
      };
    }).filter((group) => group.visible.length > 0 || group.hiddenRetired > 0);
  }, [report?.accounts, showRetired]);

  const hiddenRetired = groups.reduce(
    (total, group) => total + group.hiddenRetired,
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/reports/financial">
            <ArrowLeft className="size-4" />
            Financial reports
          </Link>
        </Button>
        <p className="text-sm text-muted-foreground">
          Deposits count when approved, payouts when paid.
        </p>
      </div>

      <SettlementPeriodFilter period={period} onChange={changePeriod} />

      {reportQuery.isError ? (
        <AdminEmptyState
          title="Could not load the settlement report"
          description={getApiErrorMessage(reportQuery.error)}
        />
      ) : null}

      {!report && reportQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : null}

      {report ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <ReportMetricCard
              title="Money in (deposits)"
              value={formatCurrency(report.totals.depositsTotal)}
              description={`${report.totals.depositCount.toLocaleString()} approved deposits`}
              icon={<ArrowDownToLine className="size-5" />}
            />
            <ReportMetricCard
              title="Money out (payouts)"
              value={formatCurrency(report.totals.withdrawalsTotal)}
              description={`${report.totals.withdrawalCount.toLocaleString()} paid withdrawals`}
              icon={<ArrowUpFromLine className="size-5" />}
            />
            <ReportMetricCard
              title="Net"
              value={formatCurrency(report.totals.net)}
              description="Money in minus money out, all accounts"
              icon={<Scale className="size-5" />}
              emphasize
            />
          </div>

          {groups.length === 0 ? (
            <AdminEmptyState
              title="No receiving accounts"
              description="Add receiving accounts on the Deposit Config page to see money per account."
            />
          ) : null}

          {groups.map((group) => (
            <Card key={group.provider}>
              <CardHeader>
                <CardTitle>{providerLabels[group.provider]}</CardTitle>
                <CardDescription>
                  {group.visible.length === 1
                    ? "1 account"
                    : `${group.visible.length} accounts`}
                  {group.hiddenRetired > 0 && !showRetired
                    ? ` · ${group.hiddenRetired} retired without activity hidden`
                    : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {group.visible.map((account) => (
                  <AccountCard
                    key={account.key}
                    account={account}
                    href={`/reports/financial/settlement/${encodeURIComponent(account.key)}${query}`}
                  />
                ))}
              </CardContent>
            </Card>
          ))}

          {hiddenRetired > 0 || showRetired ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowRetired((value) => !value)}
            >
              {showRetired ? "Hide idle retired accounts" : "Show retired accounts"}
            </Button>
          ) : null}

          {hasActivity(report.unassigned) ? (
            <Card className="border-amber-500/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HelpCircle className="size-5 text-amber-600" />
                  Unassigned
                </CardTitle>
                <CardDescription>
                  Money that is not tied to an account: older payouts made
                  before the payout account was recorded, and deposits whose
                  receiving account could not be identified (for example a
                  manual Telebirr approval with no receipt details).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <TotalsLines totals={report.unassigned} />
                {report.unassigned.byProvider.length ? (
                  <div className="flex flex-wrap gap-2">
                    {report.unassigned.byProvider.map((row) => (
                      <Badge key={row.provider} variant="outline">
                        {providerLabels[row.provider]}: in{" "}
                        {formatCurrency(row.depositsTotal)} · out{" "}
                        {formatCurrency(row.withdrawalsTotal)}
                      </Badge>
                    ))}
                  </div>
                ) : null}
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={`/reports/financial/settlement/${UNASSIGNED_SETTLEMENT_KEY}${query}`}
                  >
                    View unassigned transactions
                    <ChevronRight className="size-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
