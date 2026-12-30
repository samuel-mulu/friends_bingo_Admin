"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  ExternalLink,
  RotateCcw,
  Search,
  Send,
  XCircle,
} from "lucide-react";

import {
  approveWithdrawal,
  getAdminUsers,
  getAdminWithdrawals,
  markWithdrawalPaid,
  rejectWithdrawal,
} from "@/lib/api/admin";
import { getApiErrorMessage } from "@/lib/api/errors";
import type {
  AdminWithdrawal,
  PaymentProvider,
  WithdrawalApprovalSource,
  WithdrawalStatus,
} from "@/lib/api/types";
import { formatCurrency, formatDateTime } from "@/lib/formatters";
import { ConfirmActionDialog } from "@/components/admin/confirm-action-dialog";
import {
  SettlementAccountPicker,
  useSettlementAccounts,
} from "@/components/admin/settlement-account-picker";
import {
  defaultSettlementAccountId,
  payoutAccountOptions,
} from "@/lib/admin/settlement-accounts";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { AdminStatusBadge } from "@/components/admin/admin-status-badge";
import { AdminTableSkeleton } from "@/components/admin/admin-table-skeleton";
import {
  AdminEmptyState,
  AdminErrorState,
} from "@/components/admin/admin-table-state";
import {
  WithdrawalHistoryButton,
  WithdrawalPlayerHistorySheet,
} from "@/components/admin/withdrawal-player-history-sheet";
import { useAdminMutation } from "@/lib/admin/use-admin-mutation";
import { pendingWithdrawalsCountQueryKey } from "@/lib/admin/use-pending-withdrawals-count";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("251") && digits.length >= 12) {
    return digits.slice(-9);
  }
  if (digits.startsWith("0") && digits.length >= 10) {
    return digits.slice(-9);
  }
  if (digits.length === 9) {
    return digits;
  }
  return digits;
}

function phonesMatch(a: string | null | undefined, b: string | null | undefined) {
  if (!a?.trim() || !b?.trim()) {
    return false;
  }
  const left = normalizePhoneDigits(a);
  const right = normalizePhoneDigits(b);
  if (!left || !right) {
    return false;
  }
  return left === right || left.endsWith(right) || right.endsWith(left);
}

function WithdrawalReceiverCell({ withdrawal }: { withdrawal: AdminWithdrawal }) {
  const ownPhone = withdrawal.user.phoneNumber;
  const isTelebirr = withdrawal.provider === "TELEBIRR";
  const payoutTarget =
    (isTelebirr
      ? withdrawal.receiverPhone?.trim() || withdrawal.receiverAccount?.trim()
      : withdrawal.receiverAccount?.trim() || withdrawal.receiverPhone?.trim()) ||
    null;

  // Telebirr with no separate receiver → payout is their account phone.
  if (isTelebirr && (!payoutTarget || phonesMatch(payoutTarget, ownPhone))) {
    return (
      <div className="min-w-[180px] space-y-1">
        <div className="font-medium">{ownPhone}</div>
        <Badge
          variant="outline"
          className="border-emerald-300 bg-emerald-50 text-emerald-800"
        >
          Own number (recommended)
        </Badge>
      </div>
    );
  }

  if (isTelebirr && payoutTarget) {
    return (
      <div className="min-w-[180px] space-y-1">
        <div className="font-semibold text-red-600">{payoutTarget}</div>
        <div className="text-xs text-muted-foreground">Other Telebirr number</div>
        <div className="text-xs text-foreground">
          Own: <span className="font-medium">{ownPhone}</span>
        </div>
        <Badge
          variant="outline"
          className="border-emerald-300 bg-emerald-50 text-emerald-800"
        >
          Own number recommended
        </Badge>
      </div>
    );
  }

  // Banks / other providers
  return (
    <div className="min-w-[170px] space-y-0.5">
      <div className="font-medium">{payoutTarget ?? ownPhone}</div>
      {withdrawal.receiverPhone &&
      payoutTarget &&
      withdrawal.receiverPhone !== payoutTarget ? (
        <div className="text-xs text-muted-foreground">
          Phone: {withdrawal.receiverPhone}
        </div>
      ) : null}
      {!payoutTarget ? (
        <div className="text-xs text-muted-foreground">Using account phone</div>
      ) : null}
    </div>
  );
}

function withdrawalApproverLabel(withdrawal: AdminWithdrawal): string {
  if (withdrawal.approvalSource === "AUTOMATIC") {
    return "Automatic";
  }
  if (withdrawal.approvalSource === "LOCAL") {
    return "Local";
  }
  if (withdrawal.approvalSource === "MANUAL") {
    return withdrawal.approvedBy?.fullName?.trim() || "Manual";
  }
  return "-";
}

const pageSize = 20;
const ALL_PROVIDERS = "all" as const;
const ALL_STATUSES = "all" as const;
const ALL_APPROVERS = "all" as const;
const APPROVER_AUTOMATIC = "AUTOMATIC" as const;
const APPROVER_LOCAL = "LOCAL" as const;
const DATE_MODE_ALL = "all" as const;
const DATE_MODE_RANGE = "range" as const;

const withdrawalProviderOptions: Array<{ key: PaymentProvider; name: string }> =
  [
    { key: "TELEBIRR", name: "Telebirr" },
    { key: "CBE", name: "CBE" },
    { key: "AWASH", name: "Awash" },
    { key: "BOA", name: "Bank of Abyssinia" },
  ];

type ProviderFilter = typeof ALL_PROVIDERS | PaymentProvider;
type StatusFilter = typeof ALL_STATUSES | WithdrawalStatus;
type ApproverFilter =
  | typeof ALL_APPROVERS
  | typeof APPROVER_AUTOMATIC
  | typeof APPROVER_LOCAL
  | string;
type DateMode = typeof DATE_MODE_ALL | typeof DATE_MODE_RANGE;

function approvalQuery(
  approver: ApproverFilter,
): {
  approvalSource?: WithdrawalApprovalSource;
  approvedById?: string;
} {
  if (approver === APPROVER_AUTOMATIC || approver === APPROVER_LOCAL) {
    return { approvalSource: approver };
  }
  if (approver !== ALL_APPROVERS) {
    return { approvedById: approver };
  }
  return {};
}

const withdrawalsQueryKey = (
  page: number,
  search: string,
  provider: ProviderFilter,
  status: StatusFilter,
  approver: ApproverFilter,
  dateMode: DateMode,
  from: string,
  to: string,
) =>
  [
    "admin",
    "withdrawals",
    page,
    search,
    provider,
    status,
    approver,
    dateMode,
    from,
    to,
  ] as const;

const reversibleStatuses = new Set(["PENDING"]);

function isValidPayoutUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function WithdrawalsManagement() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [providerFilter, setProviderFilter] =
    useState<ProviderFilter>(ALL_PROVIDERS);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(ALL_STATUSES);
  const [approverFilter, setApproverFilter] =
    useState<ApproverFilter>(ALL_APPROVERS);
  const [dateMode, setDateMode] = useState<DateMode>(DATE_MODE_ALL);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [approveTarget, setApproveTarget] = useState<AdminWithdrawal | null>(
    null,
  );
  const [approveUrlError, setApproveUrlError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminWithdrawal | null>(null);
  const [paidTarget, setPaidTarget] = useState<AdminWithdrawal | null>(null);
  const [paidError, setPaidError] = useState<string | null>(null);
  /** The admin's pick, tied to the withdrawal it was made for. */
  const [payoutChoice, setPayoutChoice] = useState<{
    withdrawalId: string;
    accountId: string;
  } | null>(null);
  const [historyTarget, setHistoryTarget] = useState<AdminWithdrawal | null>(
    null,
  );

  const activeFrom = dateMode === DATE_MODE_RANGE ? fromDate : "";
  const activeTo = dateMode === DATE_MODE_RANGE ? toDate : "";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const approversQuery = useQuery({
    queryKey: ["admin", "users", "withdrawal-approvers"],
    queryFn: () =>
      getAdminUsers(1, 100, {
        role: "ADMIN",
        sortBy: "createdAt",
        sortOrder: "asc",
      }),
    staleTime: 60_000,
  });

  const approverOptions = useMemo(() => {
    const items = approversQuery.data?.items ?? [];
    return [...items].sort((left, right) =>
      left.fullName.localeCompare(right.fullName),
    );
  }, [approversQuery.data?.items]);

  const withdrawalsQuery = useQuery({
    queryKey: withdrawalsQueryKey(
      page,
      debouncedSearch,
      providerFilter,
      statusFilter,
      approverFilter,
      dateMode,
      activeFrom,
      activeTo,
    ),
    queryFn: () =>
      getAdminWithdrawals(page, pageSize, {
        search: debouncedSearch || undefined,
        provider:
          providerFilter === ALL_PROVIDERS ? undefined : providerFilter,
        status: statusFilter === ALL_STATUSES ? undefined : statusFilter,
        ...approvalQuery(approverFilter),
        from: activeFrom || undefined,
        to: activeTo || undefined,
      }),
  });

  const payoutTarget = approveTarget ?? paidTarget;
  const settlementAccountsQuery = useSettlementAccounts(Boolean(payoutTarget));
  const payoutOptions = useMemo(
    () =>
      payoutTarget
        ? payoutAccountOptions(
            settlementAccountsQuery.data?.accounts ?? [],
            payoutTarget.provider,
          )
        : [],
    [payoutTarget, settlementAccountsQuery.data?.accounts],
  );
  const payoutAccountId =
    payoutTarget && payoutChoice?.withdrawalId === payoutTarget.id
      ? payoutChoice.accountId
      : (defaultSettlementAccountId(payoutOptions) ?? "");
  // Required whenever there is an account to choose; never blocks a payout
  // when the list failed to load or the method has no saved accounts.
  const payoutAccountRequired =
    !settlementAccountsQuery.isError && payoutOptions.length > 0;
  const payoutAccountMissing = payoutAccountRequired && !payoutAccountId;
  const payoutAccountPicker = payoutTarget ? (
    <SettlementAccountPicker
      id="payout-account"
      label="Paid from account"
      provider={payoutTarget.provider}
      options={payoutOptions}
      value={payoutAccountId}
      onChange={(accountId) =>
        setPayoutChoice({ withdrawalId: payoutTarget.id, accountId })
      }
      isLoading={settlementAccountsQuery.isLoading}
      isError={settlementAccountsQuery.isError}
      hint="Counts as money out of this account in the settlement report."
    />
  ) : null;

  const approveMutation = useAdminMutation({
    mutationFn: ({
      withdrawalId,
      payoutTransactionUrl,
      payoutAccountId,
    }: {
      withdrawalId: string;
      payoutTransactionUrl: string;
      payoutAccountId?: string;
    }) => approveWithdrawal(withdrawalId, payoutTransactionUrl, payoutAccountId),
    successMessage: "Withdrawal approved and paid out.",
    errorMessage: "The withdrawal could not be approved.",
    invalidateQueryKeys: [["admin", "withdrawals"], pendingWithdrawalsCountQueryKey],
    onSuccess: () => {
      setApproveTarget(null);
      setApproveUrlError(null);
      setPayoutChoice(null);
    },
  });

  const rejectMutation = useAdminMutation({
    mutationFn: ({
      withdrawalId,
      adminNote,
    }: {
      withdrawalId: string;
      adminNote: string;
    }) => rejectWithdrawal(withdrawalId, adminNote),
    successMessage: "Withdrawal rejected.",
    errorMessage: "The withdrawal could not be rejected.",
    invalidateQueryKeys: [["admin", "withdrawals"], pendingWithdrawalsCountQueryKey],
    onSuccess: () => {
      setRejectTarget(null);
    },
  });

  const markPaidMutation = useAdminMutation({
    mutationFn: ({
      withdrawalId,
      payoutRef,
      payoutAccountId,
    }: {
      withdrawalId: string;
      payoutRef?: string;
      payoutAccountId?: string;
    }) => markWithdrawalPaid(withdrawalId, payoutRef, payoutAccountId),
    successMessage: "Withdrawal marked as paid.",
    errorMessage: "The payout could not be marked as paid.",
    invalidateQueryKeys: [["admin", "withdrawals"], pendingWithdrawalsCountQueryKey],
    onSuccess: () => {
      setPaidTarget(null);
      setPaidError(null);
      setPayoutChoice(null);
    },
  });

  const summary = useMemo(() => {
    const items = withdrawalsQuery.data?.items ?? [];

    return {
      pending: items.filter((withdrawal) => withdrawal.status === "PENDING")
        .length,
      legacyApproved: items.filter(
        (withdrawal) => withdrawal.status === "APPROVED",
      ).length,
    };
  }, [withdrawalsQuery.data?.items]);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    providerFilter !== ALL_PROVIDERS ||
    statusFilter !== ALL_STATUSES ||
    approverFilter !== ALL_APPROVERS ||
    dateMode !== DATE_MODE_ALL;

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setProviderFilter(ALL_PROVIDERS);
    setStatusFilter(ALL_STATUSES);
    setApproverFilter(ALL_APPROVERS);
    setDateMode(DATE_MODE_ALL);
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="gap-3 border-b border-border/60">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <CardTitle>Withdrawal operations</CardTitle>
              <CardDescription>
                Search by player, receiver, or payout reference. Filter by
                payment method, status, who approved, and date. Approve and pay
                with a payout reference.
              </CardDescription>
            </div>
            <div className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
              <div className="font-medium text-foreground">
                {summary.pending.toLocaleString()} pending approvals
              </div>
              {summary.legacyApproved > 0 ? (
                <div className="text-muted-foreground">
                  {summary.legacyApproved.toLocaleString()} approved, awaiting
                  mark paid
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative w-full sm:w-[280px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search name, phone, receiver, or payout ref"
                  className="pl-9"
                />
              </div>
              <Select
                value={providerFilter}
                onValueChange={(value) => {
                  setProviderFilter(value as ProviderFilter);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-[200px]">
                  <SelectValue placeholder="Payment method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_PROVIDERS}>All methods</SelectItem>
                  {withdrawalProviderOptions.map((provider) => (
                    <SelectItem key={provider.key} value={provider.key}>
                      {provider.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value as StatusFilter);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-[180px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_STATUSES}>All statuses</SelectItem>
                  <SelectItem value="PENDING">Pending review</SelectItem>
                  <SelectItem value="APPROVED">Approved (awaiting paid)</SelectItem>
                  <SelectItem value="PAID">Paid</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                  <SelectItem value="FAILED">Failed</SelectItem>
                  <SelectItem value="REFUNDED">Refunded</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant={statusFilter === "PENDING" ? "default" : "outline"}
                onClick={() => {
                  setStatusFilter(
                    statusFilter === "PENDING" ? ALL_STATUSES : "PENDING",
                  );
                  setPage(1);
                }}
              >
                Pending review
              </Button>
              <Select
                value={approverFilter}
                onValueChange={(value) => {
                  setApproverFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-[220px]">
                  <SelectValue placeholder="Approved by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_APPROVERS}>All approvers</SelectItem>
                  <SelectItem value={APPROVER_AUTOMATIC}>Automatic</SelectItem>
                  <SelectItem value={APPROVER_LOCAL}>Local</SelectItem>
                  {approverOptions.map((admin) => (
                    <SelectItem key={admin.id} value={admin.id}>
                      {admin.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={dateMode}
                onValueChange={(value) => {
                  const nextMode = value as DateMode;
                  setDateMode(nextMode);
                  if (nextMode === DATE_MODE_ALL) {
                    setFromDate("");
                    setToDate("");
                  }
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Date" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={DATE_MODE_ALL}>All dates</SelectItem>
                  <SelectItem value={DATE_MODE_RANGE}>Date range</SelectItem>
                </SelectContent>
              </Select>
              {hasActiveFilters ? (
                <Button variant="outline" onClick={resetFilters}>
                  <RotateCcw className="size-4" />
                  Reset filters
                </Button>
              ) : null}
            </div>

            {dateMode === DATE_MODE_RANGE ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="withdrawal-from"
                    className="text-xs text-muted-foreground"
                  >
                    From date
                  </Label>
                  <Input
                    id="withdrawal-from"
                    type="date"
                    value={fromDate}
                    onChange={(event) => {
                      setFromDate(event.target.value);
                      setPage(1);
                    }}
                    className="w-full sm:w-[180px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="withdrawal-to"
                    className="text-xs text-muted-foreground"
                  >
                    To date
                  </Label>
                  <Input
                    id="withdrawal-to"
                    type="date"
                    value={toDate}
                    onChange={(event) => {
                      setToDate(event.target.value);
                      setPage(1);
                    }}
                    className="w-full sm:w-[180px]"
                  />
                </div>
              </div>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="px-0 pt-0">
          {withdrawalsQuery.isLoading ? (
            <AdminTableSkeleton columns={10} />
          ) : withdrawalsQuery.isError ? (
            <AdminErrorState
              title="Could not load withdrawals"
              description={getApiErrorMessage(
                withdrawalsQuery.error,
                "Please try refreshing the withdrawal queue.",
              )}
              onRetry={() => withdrawalsQuery.refetch()}
            />
          ) : !withdrawalsQuery.data || withdrawalsQuery.data.items.length === 0 ? (
            <AdminEmptyState
              title={
                hasActiveFilters ? "No matching withdrawals" : "No withdrawals yet"
              }
              description={
                hasActiveFilters
                  ? "Try a different search, payment method, status, approver, or date range."
                  : "Player cash-out requests will appear here once the first withdrawals are created."
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Player</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Receiver</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Payout URL</TableHead>
                    <TableHead>Approved by</TableHead>
                    <TableHead>Approved</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {withdrawalsQuery.data.items.map((withdrawal) => {
                    const canApprove = withdrawal.status === "PENDING";
                    const canReject = reversibleStatuses.has(withdrawal.status);
                    const canMarkPaid = withdrawal.status === "APPROVED";

                    return (
                      <TableRow key={withdrawal.id}>
                        <TableCell>
                          <div className="min-w-[180px]">
                            <div className="font-medium">{withdrawal.user.fullName}</div>
                            <div className="text-xs text-muted-foreground">
                              {withdrawal.user.phoneNumber}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{withdrawal.provider}</TableCell>
                        <TableCell>
                          <WithdrawalReceiverCell withdrawal={withdrawal} />
                        </TableCell>
                        <TableCell>
                          <AdminStatusBadge status={withdrawal.status} />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(withdrawal.amount)}
                        </TableCell>
                        <TableCell>
                          {withdrawal.payoutTransactionUrl ? (
                            <a
                              href={withdrawal.payoutTransactionUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                            >
                              View
                              <ExternalLink className="size-3.5" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {withdrawalApproverLabel(withdrawal)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {withdrawal.approvedAt ? (
                            formatDateTime(withdrawal.approvedAt)
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>{formatDateTime(withdrawal.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <WithdrawalHistoryButton
                              onClick={() => setHistoryTarget(withdrawal)}
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!canApprove}
                              onClick={() => {
                                setApproveUrlError(null);
                                setApproveTarget(withdrawal);
                              }}
                            >
                              <BadgeCheck className="size-4" />
                              Approve & pay
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={!canReject}
                              onClick={() => setRejectTarget(withdrawal)}
                            >
                              <XCircle className="size-4" />
                              Reject
                            </Button>
                            {canMarkPaid ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setPaidTarget(withdrawal)}
                              >
                                <Send className="size-4" />
                                Mark paid
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <AdminPagination
                pagination={withdrawalsQuery.data.pagination}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmActionDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setApproveTarget(null);
            setApproveUrlError(null);
            setPayoutChoice(null);
          }
        }}
        title="Approve and pay withdrawal"
        description={
          approveTarget
            ? `Confirm payout of ${formatCurrency(approveTarget.amount)} to ${approveTarget.user.fullName}. Paste the bank or wallet transaction URL as proof.`
            : "Approve and pay this withdrawal."
        }
        confirmLabel="Approve & pay"
        field={{
          label: "Payout transaction URL",
          placeholder: "https://...",
          required: true,
        }}
        errorMessage={approveUrlError}
        extraContent={payoutAccountPicker}
        onConfirm={(value) => {
          if (!approveTarget) {
            return;
          }

          const payoutTransactionUrl = value?.trim() ?? "";
          if (!isValidPayoutUrl(payoutTransactionUrl)) {
            setApproveUrlError(
              "Enter a valid payout URL starting with http:// or https://",
            );
            return;
          }
          if (payoutAccountMissing) {
            setApproveUrlError("Choose the account this payout was sent from.");
            return;
          }

          setApproveUrlError(null);
          approveMutation.mutate({
            withdrawalId: approveTarget.id,
            payoutTransactionUrl,
            payoutAccountId: payoutAccountId || undefined,
          });
        }}
        isPending={approveMutation.isPending}
      />

      <ConfirmActionDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
          }
        }}
        title="Reject withdrawal"
        description={
          rejectTarget
            ? `Reject ${formatCurrency(rejectTarget.amount)} for ${rejectTarget.user.fullName}. The locked funds will be returned to the player's available balance.`
            : "Reject this withdrawal."
        }
        confirmLabel="Reject withdrawal"
        confirmVariant="destructive"
        field={{
          label: "Admin note",
          placeholder: "Add an internal note for this rejection",
          required: true,
        }}
        onConfirm={(value) => {
          if (!rejectTarget || !value?.trim()) {
            return;
          }

          rejectMutation.mutate({
            withdrawalId: rejectTarget.id,
            adminNote: value.trim(),
          });
        }}
        isPending={rejectMutation.isPending}
      />

      <ConfirmActionDialog
        open={Boolean(paidTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPaidTarget(null);
            setPaidError(null);
            setPayoutChoice(null);
          }
        }}
        title="Mark withdrawal paid"
        description={
          paidTarget
            ? `Confirm payout for ${formatCurrency(paidTarget.amount)} to ${paidTarget.user.fullName}.`
            : "Mark this withdrawal as paid."
        }
        confirmLabel="Mark paid"
        field={{
          label: "Payout reference",
          placeholder: "Optional bank or transfer reference",
        }}
        errorMessage={paidError}
        extraContent={payoutAccountPicker}
        onConfirm={(value) => {
          if (!paidTarget) {
            return;
          }
          if (payoutAccountMissing) {
            setPaidError("Choose the account this payout was sent from.");
            return;
          }

          setPaidError(null);
          markPaidMutation.mutate({
            withdrawalId: paidTarget.id,
            payoutRef: value?.trim() || undefined,
            payoutAccountId: payoutAccountId || undefined,
          });
        }}
        isPending={markPaidMutation.isPending}
      />

      <WithdrawalPlayerHistorySheet
        withdrawal={historyTarget}
        open={Boolean(historyTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setHistoryTarget(null);
          }
        }}
      />
    </div>
  );
}
