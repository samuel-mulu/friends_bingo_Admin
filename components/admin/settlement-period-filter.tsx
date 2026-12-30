"use client";

import {
  getCurrentMonthKey,
  getTodayDateKey,
  monthKeyToRange,
  shiftDayKey,
} from "@/lib/admin/financial-period";
import { ReportDateRangeFilter } from "@/components/admin/report-date-range-filter";
import { Button } from "@/components/ui/button";

export type SettlementPeriod = { from: string; to: string };

export function defaultSettlementPeriod(): SettlementPeriod {
  return monthKeyToRange(getCurrentMonthKey());
}

/**
 * Query string for links that keep the selected period. Both keys are always
 * written: empty values mean "all time" (no keys at all means this month).
 */
export function settlementPeriodQuery(period: SettlementPeriod) {
  return `?${new URLSearchParams({ from: period.from, to: period.to }).toString()}`;
}

/** Date range plus quick presets. Empty from/to means all time. */
export function SettlementPeriodFilter({
  period,
  onChange,
}: {
  period: SettlementPeriod;
  onChange: (period: SettlementPeriod) => void;
}) {
  const today = getTodayDateKey();
  const presets: Array<[string, SettlementPeriod]> = [
    ["Today", { from: today, to: today }],
    ["Last 7 days", { from: shiftDayKey(today, -6), to: today }],
    ["This month", defaultSettlementPeriod()],
    ["All time", { from: "", to: "" }],
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {presets.map(([label, preset]) => (
          <Button
            key={label}
            type="button"
            size="sm"
            variant={
              preset.from === period.from && preset.to === period.to
                ? "default"
                : "outline"
            }
            onClick={() => onChange(preset)}
          >
            {label}
          </Button>
        ))}
      </div>
      <ReportDateRangeFilter
        from={period.from}
        to={period.to}
        onFromChange={(from) => onChange({ ...period, from })}
        onToChange={(to) => onChange({ ...period, to })}
        onReset={() => onChange(defaultSettlementPeriod())}
      />
    </div>
  );
}
