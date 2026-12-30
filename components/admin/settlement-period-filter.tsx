"use client";

import type { SetStateAction } from "react";

import { FinancialPeriodPicker } from "@/components/admin/financial-period-picker";
import type { SettlementPeriod } from "@/lib/admin/settlement-period";

type StringField = "dayKey" | "monthKey" | "rangeFrom" | "rangeTo";

/** The financial page's period control, driven by one period object. */
export function SettlementPeriodFilter({
  period,
  onChange,
}: {
  period: SettlementPeriod;
  onChange: (update: (current: SettlementPeriod) => SettlementPeriod) => void;
}) {
  const setter = (field: StringField) => (action: SetStateAction<string>) =>
    onChange((current) => ({
      ...current,
      [field]: typeof action === "function" ? action(current[field]) : action,
    }));

  return (
    <FinancialPeriodPicker
      mode={period.mode}
      setMode={(mode) => onChange((current) => ({ ...current, mode }))}
      dayKey={period.dayKey}
      setDayKey={setter("dayKey")}
      monthKey={period.monthKey}
      setMonthKey={setter("monthKey")}
      rangeFrom={period.rangeFrom}
      setRangeFrom={setter("rangeFrom")}
      rangeTo={period.rangeTo}
      setRangeTo={setter("rangeTo")}
    />
  );
}
