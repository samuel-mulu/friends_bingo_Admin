"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Replace,
} from "lucide-react";

import {
  createAdminDepositAccount,
  getAdminDepositAccounts,
  reorderAdminDepositAccounts,
  setAdminDepositAccountStatus,
  updateAdminDepositAccount,
} from "@/lib/api/admin";
import { getApiErrorMessage } from "@/lib/api/errors";
import type { AdminDepositAccount, PaymentProvider } from "@/lib/api/types";
import { formatDateTime } from "@/lib/formatters";
import { useAdminMutation } from "@/lib/admin/use-admin-mutation";
import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminErrorState } from "@/components/admin/admin-table-state";
import { LoadingButton } from "@/components/admin/loading-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const depositAccountsQueryKey = ["admin", "deposit-accounts"] as const;

const PROVIDERS: PaymentProvider[] = ["TELEBIRR", "CBE", "AWASH", "BOA"];

const providerLabels: Record<PaymentProvider, string> = {
  TELEBIRR: "Telebirr",
  CBE: "CBE",
  AWASH: "Awash",
  BOA: "Bank of Abyssinia",
};

/** Banks keep one active account; Telebirr can show several, in order. */
const isBank = (provider: PaymentProvider) => provider !== "TELEBIRR";

const suffixLength: Partial<Record<PaymentProvider, number>> = {
  CBE: 8,
  BOA: 5,
};

const PIN_FIELD = {
  label: "Approval PIN",
  placeholder: "Enter 6-digit PIN",
  required: true,
  minLength: 6,
  maxLength: 6,
  inputType: "password" as const,
};

type FormState = {
  mode: "create" | "edit";
  provider: PaymentProvider;
  account: AdminDepositAccount | null;
  /** The active bank account a new one replaces, if any. */
  replacing: AdminDepositAccount | null;
};

type StatusTarget = {
  account: AdminDepositAccount;
  isActive: boolean;
};

function accountTitle(account: { label: string | null; receiverName: string }) {
  return account.label?.trim() || account.receiverName.trim() || "Unnamed";
}

function StatusBadge({ account }: { account: AdminDepositAccount }) {
  if (account.status === "ACTIVE") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-300"
      >
        Active
      </Badge>
    );
  }
  if (account.status === "ACCEPTING") {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300"
      >
        Accepting until {formatDateTime(account.acceptedUntil)}
      </Badge>
    );
  }
  return <Badge variant="secondary">Retired</Badge>;
}

export function DepositAccountsManagement() {
  const accountsQuery = useQuery({
    queryKey: depositAccountsQueryKey,
    queryFn: getAdminDepositAccounts,
  });

  const [form, setForm] = useState<FormState | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);
  const [orderDraft, setOrderDraft] = useState<string[] | null>(null);
  const [reorderPinOpen, setReorderPinOpen] = useState(false);

  const statusMutation = useAdminMutation({
    mutationFn: (variables: {
      id: string;
      isActive: boolean;
      approvalPin: string;
    }) =>
      setAdminDepositAccountStatus(variables.id, {
        isActive: variables.isActive,
        approvalPin: variables.approvalPin,
      }),
    successMessage: "Receiving account updated.",
    errorMessage: "Receiving account could not be updated.",
    invalidateQueryKeys: [depositAccountsQueryKey],
    onSuccess: () => setStatusTarget(null),
  });

  const reorderMutation = useAdminMutation({
    mutationFn: (variables: { orderedIds: string[]; approvalPin: string }) =>
      reorderAdminDepositAccounts({
        provider: "TELEBIRR",
        orderedIds: variables.orderedIds,
        approvalPin: variables.approvalPin,
      }),
    successMessage: "Telebirr account order saved.",
    errorMessage: "Account order could not be saved.",
    invalidateQueryKeys: [depositAccountsQueryKey],
    onSuccess: () => {
      setReorderPinOpen(false);
      setOrderDraft(null);
    },
  });

  const byProvider = useMemo(() => {
    const grouped = new Map<PaymentProvider, AdminDepositAccount[]>();
    for (const provider of PROVIDERS) {
      grouped.set(
        provider,
        (accountsQuery.data?.accounts ?? []).filter(
          (account) => account.provider === provider,
        ),
      );
    }
    return grouped;
  }, [accountsQuery.data?.accounts]);

  if (accountsQuery.isLoading) {
    return (
      <div className="flex min-h-[160px] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin" />
        Loading receiving accounts...
      </div>
    );
  }

  if (accountsQuery.isError || !accountsQuery.data) {
    return (
      <AdminErrorState
        title="Could not load receiving accounts"
        description={getApiErrorMessage(
          accountsQuery.error,
          "Please try refreshing the page.",
        )}
        onRetry={() => accountsQuery.refetch()}
      />
    );
  }

  const data = accountsQuery.data;
  const telebirrAccounts = byProvider.get("TELEBIRR") ?? [];
  const telebirrOrder =
    orderDraft ?? telebirrAccounts.map((account) => account.id);
  const orderChanged =
    orderDraft !== null &&
    orderDraft.join(",") !==
      telebirrAccounts.map((account) => account.id).join(",");

  const moveTelebirr = (id: string, direction: -1 | 1) => {
    const next = [...telebirrOrder];
    const index = next.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.length) {
      return;
    }
    [next[index], next[target]] = [next[target], next[index]];
    setOrderDraft(next);
  };

  const statusWarning = (target: StatusTarget) => {
    const { account, isActive } = target;
    const siblings = byProvider.get(account.provider) ?? [];
    if (isActive) {
      const current = siblings.find(
        (entry) => entry.isActive && entry.id !== account.id,
      );
      return isBank(account.provider) && current
        ? `${providerLabels[account.provider]} keeps one active account: ${current.accountNumber} stops showing to players now and keeps verifying for ${data.retireGraceHours} hours.`
        : null;
    }
    const otherActive = siblings.some(
      (entry) => entry.isActive && entry.id !== account.id,
    );
    return otherActive
      ? null
      : `This is the only active ${providerLabels[account.provider]} account. Players will see no ${providerLabels[account.provider]} account until you add or enable one.`;
  };

  return (
    <Card>
      <CardHeader className="gap-1 border-b border-border/60">
        <CardTitle className="flex items-center gap-2">
          <Landmark className="size-5" />
          Receiving accounts
        </CardTitle>
        <CardDescription>
          The phone numbers and bank accounts players pay deposits into. Players
          see active accounts in this order. A disabled or replaced account
          keeps verifying receipts for {data.retireGraceHours} hours. Every
          change needs the approval PIN and is audit-logged.
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-6 pt-6 lg:grid-cols-2">
        {PROVIDERS.map((provider) => {
          const accounts =
            provider === "TELEBIRR"
              ? telebirrOrder
                  .map((id) => telebirrAccounts.find((a) => a.id === id))
                  .filter((a): a is AdminDepositAccount => Boolean(a))
              : (byProvider.get(provider) ?? []);
          const envFallback = data.envFallback.find(
            (entry) => entry.provider === provider,
          );
          const activeBankAccount = isBank(provider)
            ? (accounts.find((account) => account.isActive) ?? null)
            : null;

          return (
            <Card key={provider} className="border-border/70 shadow-none">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {providerLabels[provider]}
                  </CardTitle>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() =>
                      setForm({
                        mode: "create",
                        provider,
                        account: null,
                        replacing: activeBankAccount,
                      })
                    }
                  >
                    {activeBankAccount ? (
                      <>
                        <Replace className="size-3.5" /> Replace account
                      </>
                    ) : (
                      <>
                        <Plus className="size-3.5" /> Add account
                      </>
                    )}
                  </Button>
                </div>
                <CardDescription>
                  {isBank(provider)
                    ? "One active account at a time."
                    : "Several numbers can be active; players see them in this order."}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                {envFallback ? (
                  <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">
                      Using server settings (.env)
                    </p>
                    {envFallback.accounts.length ? (
                      <ul className="mt-1 space-y-0.5 font-mono">
                        {envFallback.accounts.map((account) => (
                          <li key={account.accountNumber}>
                            {account.accountNumber}
                            {account.receiverName
                              ? ` · ${account.receiverName}`
                              : ""}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1">No account configured.</p>
                    )}
                    <p className="mt-1">
                      Adding the first account here replaces these for{" "}
                      {providerLabels[provider]}.
                    </p>
                  </div>
                ) : null}

                {!envFallback && accounts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No accounts.
                  </p>
                ) : null}

                {accounts.map((account, index) => (
                  <div
                    key={account.id}
                    className={`rounded-lg border p-3 ${
                      account.status === "RETIRED"
                        ? "border-border/50 opacity-60"
                        : "border-border/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-sm font-medium">
                          {accountTitle(account)}
                        </p>
                        <p className="font-mono text-sm">
                          {account.accountNumber}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Receiver: {account.receiverName || "—"}
                          {provider === "TELEBIRR"
                            ? ` · Last 4: ${account.resolvedReceiverPhoneLast4 || "—"}${account.receiverPhoneLast4 ? "" : " (from number)"}`
                            : ""}
                          {suffixLength[provider]
                            ? ` · Suffix: ${account.resolvedAccountSuffix ?? "—"}${account.accountSuffix ? "" : " (from number)"}`
                            : ""}
                        </p>
                      </div>
                      <StatusBadge account={account} />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {provider === "TELEBIRR" ? (
                        <>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Move up"
                            disabled={index === 0 || reorderMutation.isPending}
                            onClick={() => moveTelebirr(account.id, -1)}
                          >
                            <ArrowUp className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Move down"
                            disabled={
                              index === accounts.length - 1 ||
                              reorderMutation.isPending
                            }
                            onClick={() => moveTelebirr(account.id, 1)}
                          >
                            <ArrowDown className="size-3.5" />
                          </Button>
                        </>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="gap-1.5"
                        onClick={() =>
                          setForm({
                            mode: "edit",
                            provider,
                            account,
                            replacing: null,
                          })
                        }
                      >
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      {account.isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="gap-1.5 text-destructive"
                          onClick={() =>
                            setStatusTarget({ account, isActive: false })
                          }
                        >
                          <PowerOff className="size-3.5" /> Disable
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="gap-1.5"
                          onClick={() =>
                            setStatusTarget({ account, isActive: true })
                          }
                        >
                          <Power className="size-3.5" /> Enable
                        </Button>
                      )}
                    </div>
                  </div>
                ))}

                {provider === "TELEBIRR" && orderChanged ? (
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setOrderDraft(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setReorderPinOpen(true)}
                    >
                      Save order
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </CardContent>

      {form ? (
        <DepositAccountFormDialog
          key={`${form.mode}:${form.provider}:${form.account?.id ?? "new"}`}
          form={form}
          retireGraceHours={data.retireGraceHours}
          onClose={() => setForm(null)}
        />
      ) : null}

      <ActionDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setStatusTarget(null);
          }
        }}
        title={
          statusTarget?.isActive
            ? "Enable receiving account"
            : "Disable receiving account"
        }
        description={
          statusTarget
            ? statusTarget.isActive
              ? `Players will see ${statusTarget.account.accountNumber} again.`
              : `Players stop seeing ${statusTarget.account.accountNumber} now. Receipts paid to it keep verifying for ${data.retireGraceHours} hours.`
            : ""
        }
        confirmLabel={statusTarget?.isActive ? "Enable" : "Disable"}
        confirmVariant={statusTarget?.isActive ? "default" : "destructive"}
        field={PIN_FIELD}
        extraContent={
          statusTarget && statusWarning(statusTarget) ? (
            <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{statusWarning(statusTarget)}</span>
            </div>
          ) : undefined
        }
        isPending={statusMutation.isPending}
        onConfirm={(value) => {
          if (!statusTarget || !value?.trim()) {
            return;
          }
          statusMutation.mutate({
            id: statusTarget.account.id,
            isActive: statusTarget.isActive,
            approvalPin: value.trim(),
          });
        }}
      />

      <ActionDialog
        open={reorderPinOpen}
        onOpenChange={setReorderPinOpen}
        title="Save Telebirr order"
        description="Players will see the active Telebirr numbers in this order."
        confirmLabel="Save order"
        field={PIN_FIELD}
        isPending={reorderMutation.isPending}
        onConfirm={(value) => {
          if (!value?.trim()) {
            return;
          }
          reorderMutation.mutate({
            orderedIds: telebirrOrder,
            approvalPin: value.trim(),
          });
        }}
      />
    </Card>
  );
}

function DepositAccountFormDialog({
  form,
  retireGraceHours,
  onClose,
}: {
  form: FormState;
  retireGraceHours: number;
  onClose: () => void;
}) {
  const { mode, provider, account, replacing } = form;
  const [label, setLabel] = useState(account?.label ?? "");
  const [accountNumber, setAccountNumber] = useState(
    account?.accountNumber ?? "",
  );
  const [receiverName, setReceiverName] = useState(account?.receiverName ?? "");
  const [last4, setLast4] = useState(account?.receiverPhoneLast4 ?? "");
  const [suffix, setSuffix] = useState(account?.accountSuffix ?? "");
  const [pin, setPin] = useState("");
  const requiredSuffix = suffixLength[provider];

  const mutation = useAdminMutation({
    mutationFn: () =>
      mode === "create"
        ? createAdminDepositAccount({
            provider,
            label: label.trim() || undefined,
            accountNumber: accountNumber.trim(),
            receiverName: receiverName.trim(),
            receiverPhoneLast4:
              provider === "TELEBIRR" && last4.trim()
                ? last4.trim()
                : undefined,
            accountSuffix:
              requiredSuffix && suffix.trim() ? suffix.trim() : undefined,
            approvalPin: pin.trim(),
          })
        : updateAdminDepositAccount(account!.id, {
            label: label.trim(),
            receiverName: receiverName.trim(),
            ...(provider === "TELEBIRR"
              ? { receiverPhoneLast4: last4.trim() }
              : {}),
            ...(requiredSuffix ? { accountSuffix: suffix.trim() } : {}),
            approvalPin: pin.trim(),
          }),
    successMessage:
      mode === "create" ? "Receiving account added." : "Receiving account saved.",
    errorMessage:
      mode === "create"
        ? "Receiving account could not be added."
        : "Receiving account could not be saved.",
    invalidateQueryKeys: [depositAccountsQueryKey],
    onSuccess: () => onClose(),
  });

  const last4Valid = !last4.trim() || /^\d{4}$/.test(last4.trim());
  const suffixValid =
    !requiredSuffix ||
    !suffix.trim() ||
    new RegExp(`^\\d{${requiredSuffix}}$`).test(suffix.trim());
  const canSave =
    receiverName.trim().length > 0 &&
    (mode === "edit" || accountNumber.trim().length > 0) &&
    last4Valid &&
    suffixValid &&
    /^\d{6}$/.test(pin.trim());

  const title =
    mode === "edit"
      ? `Edit ${providerLabels[provider]} account`
      : replacing
        ? `Replace ${providerLabels[provider]} account`
        : `Add ${providerLabels[provider]} account`;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) {
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "The number cannot change. To use a different number, add a new account and disable this one."
              : provider === "TELEBIRR"
                ? "The new number is shown to players after the existing ones; reorder it afterwards if needed."
                : "Players see the new account immediately."}
          </DialogDescription>
        </DialogHeader>

        {replacing && mode === "create" ? (
          <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              {replacing.accountNumber} stops showing to players now and keeps
              verifying receipts for {retireGraceHours} hours.
            </span>
          </div>
        ) : null}

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave && !mutation.isPending) {
              mutation.mutate(undefined);
            }
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="deposit-account-number">
              {provider === "TELEBIRR" ? "Phone number" : "Account number"}
            </Label>
            <Input
              id="deposit-account-number"
              value={accountNumber}
              disabled={mode === "edit"}
              inputMode="numeric"
              placeholder={
                provider === "TELEBIRR" ? "0912345678" : "1000123456789"
              }
              onChange={(event) => setAccountNumber(event.target.value)}
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deposit-account-receiver">Receiver name</Label>
            <Input
              id="deposit-account-receiver"
              value={receiverName}
              maxLength={120}
              placeholder="Name shown on the receipt"
              onChange={(event) => setReceiverName(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deposit-account-label">Label (optional)</Label>
            <Input
              id="deposit-account-label"
              value={label}
              maxLength={60}
              placeholder={
                provider === "TELEBIRR" ? "e.g. Telebirr 2" : "e.g. Main CBE"
              }
              onChange={(event) => setLabel(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Shown in financial reports. Defaults to the receiver name.
            </p>
          </div>

          {provider === "TELEBIRR" ? (
            <div className="space-y-1.5">
              <Label htmlFor="deposit-account-last4">
                Receipt last 4 digits (optional)
              </Label>
              <Input
                id="deposit-account-last4"
                value={last4}
                inputMode="numeric"
                maxLength={4}
                placeholder="From the phone number"
                onChange={(event) => setLast4(event.target.value)}
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground">
                Local Telebirr mode approves a receipt only when its receiver
                ends in these digits. Leave empty to use the last 4 digits of
                the phone number.
              </p>
              {!last4Valid ? (
                <p className="text-xs text-destructive">Enter 4 digits.</p>
              ) : null}
            </div>
          ) : null}

          {requiredSuffix ? (
            <div className="space-y-1.5">
              <Label htmlFor="deposit-account-suffix">
                Verify.ET suffix, {requiredSuffix} digits (optional)
              </Label>
              <Input
                id="deposit-account-suffix"
                value={suffix}
                inputMode="numeric"
                maxLength={requiredSuffix}
                placeholder={`Last ${requiredSuffix} digits of the account`}
                onChange={(event) => setSuffix(event.target.value)}
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground">
                Leave empty to use the last {requiredSuffix} digits of the
                account number.
              </p>
              {!suffixValid ? (
                <p className="text-xs text-destructive">
                  Enter {requiredSuffix} digits.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="deposit-account-pin">Approval PIN</Label>
            <Input
              id="deposit-account-pin"
              type="password"
              value={pin}
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 6-digit PIN"
              onChange={(event) => setPin(event.target.value)}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <LoadingButton
              type="submit"
              isLoading={mutation.isPending}
              loadingLabel="Saving..."
              disabled={!canSave}
            >
              {mode === "edit" ? "Save" : replacing ? "Replace" : "Add account"}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
