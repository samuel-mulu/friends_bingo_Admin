import { describe, expect, it } from "vitest";

import type { AdminDepositAccount } from "@/lib/api/types";
import {
  buildSettlementCsv,
  defaultSettlementAccountId,
  payoutAccountOptions,
  receivingAccountOptions,
  settlementAccountOptionLabel,
} from "./settlement-accounts";

function account(
  id: string,
  overrides: Partial<AdminDepositAccount> = {},
): AdminDepositAccount {
  return {
    id,
    provider: "TELEBIRR",
    label: null,
    accountNumber: `09${id}`,
    receiverName: "Receiver",
    receiverPhoneLast4: null,
    accountSuffix: null,
    resolvedReceiverPhoneLast4: "",
    resolvedAccountSuffix: null,
    sortOrder: 0,
    isActive: true,
    deactivatedAt: null,
    status: "ACTIVE",
    acceptedUntil: null,
    updatedAt: "2026-12-01T00:00:00Z",
    updatedById: null,
    ...overrides,
  };
}

const tb1 = account("1", { sortOrder: 1 });
const tb2 = account("2", { sortOrder: 0 });
const tbRetiring = account("3", { isActive: false, status: "ACCEPTING" });
const tbRetired = account("4", { isActive: false, status: "RETIRED" });
const cbe = account("5", { provider: "CBE", accountNumber: "1000123456789" });
const all = [tbRetired, tb1, cbe, tbRetiring, tb2];

describe("settlement account options", () => {
  it("payout: same provider, no retired accounts, active first in sort order", () => {
    expect(payoutAccountOptions(all, "TELEBIRR").map((a) => a.id)).toEqual([
      "2",
      "1",
      "3",
    ]);
    expect(payoutAccountOptions(all, "CBE").map((a) => a.id)).toEqual(["5"]);
    expect(payoutAccountOptions(all, "BOA")).toEqual([]);
  });

  it("receiving: same provider, retired accounts last", () => {
    expect(receivingAccountOptions(all, "TELEBIRR").map((a) => a.id)).toEqual([
      "2",
      "1",
      "3",
      "4",
    ]);
  });

  it("preselects only when exactly one account is active", () => {
    expect(defaultSettlementAccountId(payoutAccountOptions(all, "CBE"))).toBe(
      "5",
    );
    expect(
      defaultSettlementAccountId(payoutAccountOptions(all, "TELEBIRR")),
    ).toBeNull();
    expect(defaultSettlementAccountId([tbRetiring])).toBeNull();
    expect(defaultSettlementAccountId([])).toBeNull();
  });

  it("labels accounts with name, number and status", () => {
    expect(
      settlementAccountOptionLabel(account("9", { label: "Main" })),
    ).toBe("Main · 099");
    expect(settlementAccountOptionLabel(tbRetired)).toBe(
      "Receiver · 094 (retired)",
    );
    expect(settlementAccountOptionLabel(tbRetiring)).toBe(
      "Receiver · 093 (retiring)",
    );
  });
});

describe("buildSettlementCsv", () => {
  it("writes daily totals and movements, quoting unsafe cells", () => {
    const csv = buildSettlementCsv({
      title: "Telebirr 1",
      from: "2026-12-01",
      to: "2026-12-31",
      dailyTotals: [
        {
          date: "2026-12-01",
          depositsTotal: "100",
          depositCount: 1,
          withdrawalsTotal: "40",
          withdrawalCount: 1,
          net: "60",
        },
      ],
      deposits: [
        {
          id: "d1",
          provider: "TELEBIRR",
          amount: "100",
          transactionRef: "REF1",
          verifiedAt: "2026-12-01T10:00:00Z",
          createdAt: "2026-12-01T09:00:00Z",
          approvalSource: "LOCAL",
          receivingAccountId: "1",
          attribution: "stored",
          approvedBy: null,
          user: { id: "u1", fullName: 'Abebe "Abe", Jr', phoneNumber: "+251911" },
        },
      ],
      withdrawals: [],
    });

    expect(csv).toContain("2026-12-01,100,1,40,1,60");
    expect(csv).toContain('"Abebe ""Abe"", Jr"');
    expect(csv).toContain("REF1");
    expect(csv.split("\r\n\r\n")).toHaveLength(4);
  });
});

describe("settlement period", () => {
  it("reads the period from the URL like the financial page", async () => {
    const { parseSettlementPeriod, settlementPeriodQuery, settlementPeriodRange } =
      await import("./settlement-period");

    const monthly = parseSettlementPeriod({ mode: "monthly", from: "2026-11-01", to: "2026-11-30" });
    expect(monthly).toMatchObject({ mode: "monthly", monthKey: "2026-11" });
    expect(settlementPeriodRange(monthly)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(settlementPeriodQuery(monthly)).toBe("?mode=monthly&from=2026-11-01&to=2026-11-30");

    const range = parseSettlementPeriod({ mode: "range", from: "2026-12-01", to: "2026-12-10" });
    expect(settlementPeriodRange(range)).toEqual({ from: "2026-12-01", to: "2026-12-10" });

    const daily = parseSettlementPeriod({ mode: "daily", from: "2026-12-05" });
    expect(settlementPeriodRange(daily)).toEqual({ from: "2026-12-05", to: "2026-12-05" });

    // Junk falls back to today (daily), like the financial page default.
    const fallback = parseSettlementPeriod({ mode: "weekly", from: "nope" });
    expect(fallback.mode).toBe("daily");
    expect(fallback.dayKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
