"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  Copy,
  MessageSquare,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";

import {
  approveDeposit,
  getAdminDeposits,
  getAdminUsers,
  rejectDeposit,
} from "@/lib/api/admin";
import { getApiErrorMessage } from "@/lib/api/errors";
import type {
  AdminDeposit,
  AdminDepositProviderOption,
  DepositStatus,
  PaymentProvider,
  WithdrawalApprovalSource,
} from "@/lib/api/types";
import { formatCurrency, formatDateTime } from "@/lib/formatters";
import { ConfirmActionDialog } from "@/components/admin/confirm-action-dialog";
import {
  AUTO_SETTLEMENT_ACCOUNT,
  SettlementAccountPicker,
  useSettlementAccounts,
} from "@/components/admin/settlement-account-picker";
import {
  defaultSettlementAccountId,
  receivingAccountOptions,
} from "@/lib/admin/settlement-accounts";
import { PlayerSendFeedbackDialog } from "@/components/admin/player-send-feedback-dialog";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { AdminStatusBadge } from "@/components/admin/admin-status-badge";
import { SlashedZeroText } from "@/components/admin/slashed-zero-text";
import { AdminTableSkeleton } from "@/components/admin/admin-table-skeleton";
import {
  AdminEmptyState,
  AdminErrorState,
} from "@/components/admin/admin-table-state";
import { useAdminMutation } from "@/lib/admin/use-admin-mutation";
import { adminToast } from "@/lib/admin/admin-toast";
import { pendingDepositsCountQueryKey } from "@/lib/admin/use-pending-deposits-count";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

function depositApproverLabel(deposit: AdminDeposit): string {
  if (deposit.approvalSource === "AUTOMATIC") {
    return "Automatic";
  }
  if (deposit.approvalSource === "LOCAL") {
    return "Local";
  }
  if (deposit.approvalSource === "MANUAL") {
    return deposit.approvedBy?.fullName?.trim() || "Manual";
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

type ProviderFilter = typeof ALL_PROVIDERS | PaymentProvider;
type StatusFilter = typeof ALL_STATUSES | DepositStatus;
type ApproverFilter =
  | typeof ALL_APPROVERS
  | typeof APPROVER_AUTOMATIC
  | typeof APPROVER_LOCAL
  | string;
type DateMode = typeof DATE_MODE_ALL | typeof DATE_MODE_RANGE;

function approvalQuery(approver: ApproverFilter): {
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

const depositsQueryKey = (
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
    "deposits",
    page,
    search,
    provider,
    status,
    approver,
    dateMode,
    from,
    to,
  ] as const;

const actionableStatuses = new Set(["PENDING"]);

function verificationSourceLabel(source?: string | null): string | null {
  if (!source) {
    return null;
  }

  switch (source) {
    case "verify.et":
      return "verify.et";
    case "telebirr.local":
      return "local";
    case "manual.pending":
      return "manual.pending";
    case "Manual admin approval":
      return "manual.admin";
    default:
      return source;
  }
}

function isAutoApprovedTelebirr(deposit: AdminDeposit): boolean {
  return (
    deposit.provider === "TELEBIRR" &&
    deposit.status === "APPROVED" &&
    deposit.verifiedData?.verificationSource !== "Manual admin approval"
  );
}

function showReviewActions(deposit: AdminDeposit): boolean {
  if (isAutoApprovedTelebirr(deposit)) {
    return false;
  }

  return actionableStatuses.has(deposit.status);
}

/** Transaction numbers are shown in CAPITAL letters for every provider. */
function depositRefLabel(deposit: AdminDeposit): string {
  return deposit.transactionRef.toUpperCase();
}

/** What the player typed, when it differs from the stored (uppercase) ref. */
function depositTypedRef(deposit: AdminDeposit): string | null {
  const typed = deposit.verifiedData?.originalTransactionRef?.trim();
  return typed && typed !== depositRefLabel(deposit) ? typed : null;
}

export function DepositsManagement() {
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
  const [approveTarget, setApproveTarget] = useState<AdminDeposit | null>(null);
  /** The admin's pick, tied to the deposit it was made for. */
  const [receivingChoice, setReceivingChoice] = useState<{
    depositId: string;
    accountId: string;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminDeposit | null>(null);
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [providerOptions, setProviderOptions] = useState<
    AdminDepositProviderOption[]
  >([]);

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
    queryKey: ["admin", "users", "deposit-approvers"],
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

  const depositsQuery = useQuery({
    queryKey: depositsQueryKey(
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
      getAdminDeposits(page, pageSize, {
        search: debouncedSearch || undefined,
        provider:
          providerFilter === ALL_PROVIDERS ? undefined : providerFilter,
        status: statusFilter === ALL_STATUSES ? undefined : statusFilter,
        ...approvalQuery(approverFilter),
        from: activeFrom || undefined,
        to: activeTo || undefined,
      }),
  });

  useEffect(() => {
    const providers = depositsQuery.data?.summary?.providers;
    if (providers?.length) {
      setProviderOptions(providers);
    }
  }, [depositsQuery.data?.summary?.providers]);

  const settlementAccountsQuery = useSettlementAccounts(Boolean(approveTarget));
  const receivingOptions = useMemo(
    () =>
      approveTarget
        ? receivingAccountOptions(
            settlementAccountsQuery.data?.accounts ?? [],
            approveTarget.provider,
          )
        : [],
    [approveTarget, settlementAccountsQuery.data?.accounts],
  );
  // Default: the only active account; with several (Telebirr) the server
  // detects it from the receipt unless the admin picks one.
  const receivingAccountId =
    approveTarget && receivingChoice?.depositId === approveTarget.id
      ? receivingChoice.accountId
      : (defaultSettlementAccountId(receivingOptions) ??
        AUTO_SETTLEMENT_ACCOUNT);

  const approveMutation = useAdminMutation({
    mutationFn: ({
      depositId,
      approvalPin,
      receivingAccountId,
    }: {
      depositId: string;
      approvalPin: string;
      receivingAccountId?: string;
    }) => approveDeposit(depositId, approvalPin, receivingAccountId),
    successMessage: "Deposit approved.",
    errorMessage: "The deposit could not be approved.",
    invalidateQueryKeys: [["admin", "deposits"], pendingDepositsCountQueryKey],
    onSuccess: () => {
      setApproveTarget(null);
      setReceivingChoice(null);
    },
  });

  const handleCopyRef = async (deposit: AdminDeposit) => {
    try {
      await navigator.clipboard.writeText(depositRefLabel(deposit));
      setCopiedRefId(deposit.id);
      window.setTimeout(() => {
        setCopiedRefId((current) => (current === deposit.id ? null : current));
      }, 1500);
      adminToast.success("Transaction number copied.");
    } catch {
      adminToast.error("Could not copy the transaction number.");
    }
  };

  const rejectMutation = useAdminMutation({
    mutationFn: ({
      depositId,
      rejectionReason,
    }: {
      depositId: string;
      rejectionReason: string;
    }) => rejectDeposit(depositId, rejectionReason),
    successMessage: "Deposit rejected.",
    errorMessage: "The deposit could not be rejected.",
    invalidateQueryKeys: [["admin", "deposits"], pendingDepositsCountQueryKey],
    onSuccess: () => {
      setRejectTarget(null);
    },
  });

  const summary = useMemo(() => {
    const items = depositsQuery.data?.items ?? [];
    const pendingReview = items.filter((deposit) =>
      showReviewActions(deposit),
    ).length;

    return { pendingReview };
  }, [depositsQuery.data?.items]);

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
              <CardTitle>Deposit history</CardTitle>
              <CardDescription>
                Search by reference, name, or phone. Filter by payment method,
                who approved, and date. Most deposits verify automatically.
              </CardDescription>
            </div>
            <div className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
              <div className="font-medium text-foreground">
                {summary.pendingReview.toLocaleString()} awaiting action
              </div>
              <div className="text-muted-foreground">Pending only</div>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative w-full sm:w-[280px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search reference, name, or phone"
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
                  {providerOptions.map((provider) => (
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
                  <SelectItem value="APPROVED">Approved</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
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
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="deposit-from"
                    className="text-xs text-muted-foreground"
                  >
                    From date
                  </Label>
                  <Input
                    id="deposit-from"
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
                    htmlFor="deposit-to"
                    className="text-xs text-muted-foreground"
                  >
                    To date
                  </Label>
                  <Input
                    id="deposit-to"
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
          {depositsQuery.isLoading ? (
            <AdminTableSkeleton columns={12} />
          ) : depositsQuery.isError ? (
            <AdminErrorState
              title="Could not load deposits"
              description={getApiErrorMessage(
                depositsQuery.error,
                "Please try refreshing the deposit queue.",
              )}
              onRetry={() => depositsQuery.refetch()}
            />
          ) : !depositsQuery.data || depositsQuery.data.items.length === 0 ? (
            <AdminEmptyState
              title={hasActiveFilters ? "No matching deposits" : "No deposits yet"}
              description={
                hasActiveFilters
                  ? "Try a different search, payment method, approver, or date range."
                  : "New deposit requests will appear here as players submit them."
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Player</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Receipt</TableHead>
                    <TableHead>Wallet Tx</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Verified</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Approved by</TableHead>
                    <TableHead>Approved</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {depositsQuery.data.items.map((deposit) => {
                    const canReview = showReviewActions(deposit);
                    const providerLabel =
                      providerOptions.find(
                        (provider) => provider.key === deposit.provider,
                      )?.name ?? deposit.provider;

                    return (
                      <TableRow key={deposit.id}>
                        <TableCell>
                          <div className="min-w-[180px]">
                            <div className="font-medium">{deposit.user.fullName}</div>
                            <div className="text-xs text-muted-foreground">
                              {deposit.user.phoneNumber}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{providerLabel}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <span className="font-sans text-sm tracking-wide text-foreground">
                              <SlashedZeroText value={depositRefLabel(deposit)} />
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Copy ${depositRefLabel(deposit)}`}
                              onClick={() => void handleCopyRef(deposit)}
                            >
                              {copiedRefId === deposit.id ? (
                                <Check className="size-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="size-3.5" />
                              )}
                            </Button>
                          </div>
                          {depositTypedRef(deposit) ? (
                            <div
                              className="text-xs text-muted-foreground"
                              title="Exactly as the player typed it"
                            >
                              Typed: {depositTypedRef(deposit)}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          {deposit.receiptUrl ? (
                            <a
                              href={deposit.receiptUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              View receipt
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {deposit.walletTransactionId ? (
                            <span className="font-mono text-xs text-muted-foreground">
                              {deposit.walletTransactionId}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <AdminStatusBadge status={deposit.status} />
                          {verificationSourceLabel(
                            deposit.verifiedData?.verificationSource,
                          ) ? (
                            <div className="mt-1">
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {verificationSourceLabel(
                                  deposit.verifiedData?.verificationSource,
                                )}
                              </Badge>
                            </div>
                          ) : null}
                          {deposit.rejectionReason ? (
                            <div className="mt-1 max-w-[220px] text-xs text-muted-foreground">
                              {deposit.rejectionReason}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {deposit.verifiedAmount ? (
                            <div>
                              <div className="font-medium">
                                {formatCurrency(deposit.verifiedAmount)}
                              </div>
                              {deposit.verifiedReceiverName ? (
                                <div className="text-xs text-muted-foreground">
                                  {deposit.verifiedReceiverName}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(deposit.amount)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {depositApproverLabel(deposit)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {deposit.status === "APPROVED" && deposit.verifiedAt ? (
                            formatDateTime(deposit.verifiedAt)
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>{formatDateTime(deposit.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setFeedbackTarget({
                                  id: deposit.userId,
                                  name: deposit.user.fullName,
                                })
                              }
                            >
                              <MessageSquare className="size-4" />
                              Send
                            </Button>
                            {canReview ? (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setApproveTarget(deposit)}
                                >
                                  <CheckCircle2 className="size-4" />
                                  Approve
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => setRejectTarget(deposit)}
                                >
                                  <XCircle className="size-4" />
                                  Reject
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <AdminPagination
                pagination={depositsQuery.data.pagination}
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
            setReceivingChoice(null);
          }
        }}
        title="Approve deposit"
        description={
          approveTarget
            ? `Credit ${formatCurrency(approveTarget.amount)} for ${approveTarget.user.fullName}. Enter the 6-digit approval PIN to approve ${depositRefLabel(approveTarget)} and credit the wallet immediately.`
            : "Approve this deposit."
        }
        confirmLabel="Approve deposit"
        field={{
          label: "Approval PIN",
          placeholder: "Enter 6-digit PIN",
          required: true,
          minLength: 6,
          maxLength: 6,
          inputType: "password",
        }}
        extraContent={
          approveTarget ? (
            <SettlementAccountPicker
              id="receiving-account"
              label="Received in account"
              provider={approveTarget.provider}
              options={receivingOptions}
              value={receivingAccountId}
              onChange={(accountId) =>
                setReceivingChoice({ depositId: approveTarget.id, accountId })
              }
              isLoading={settlementAccountsQuery.isLoading}
              isError={settlementAccountsQuery.isError}
              allowAuto
              hint="Counts as money into this account in the settlement report."
            />
          ) : null
        }
        onConfirm={(value) => {
          if (!approveTarget || !value?.trim()) {
            return;
          }

          approveMutation.mutate({
            depositId: approveTarget.id,
            approvalPin: value.trim(),
            receivingAccountId:
              receivingAccountId === AUTO_SETTLEMENT_ACCOUNT
                ? undefined
                : receivingAccountId,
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
        title="Reject deposit"
        description={
          rejectTarget
            ? `Reject ${depositRefLabel(rejectTarget)} for ${rejectTarget.user.fullName}. A clear rejection reason will be stored for finance follow-up.`
            : "Reject this deposit."
        }
        confirmLabel="Reject deposit"
        confirmVariant="destructive"
        field={{
          label: "Rejection reason",
          placeholder: "Explain why this deposit is being rejected",
          required: true,
        }}
        onConfirm={(value) => {
          if (!rejectTarget || !value?.trim()) {
            return;
          }

          rejectMutation.mutate({
            depositId: rejectTarget.id,
            rejectionReason: value.trim(),
          });
        }}
        isPending={rejectMutation.isPending}
      />

      <PlayerSendFeedbackDialog
        userId={feedbackTarget?.id ?? null}
        playerName={feedbackTarget?.name}
        open={Boolean(feedbackTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setFeedbackTarget(null);
          }
        }}
      />
    </div>
  );
}
