"use client";

import type { Dispatch, SetStateAction } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  formatDayLabel,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayDateKey,
  isDayAtOrAfterToday,
  isMonthAtOrAfterCurrent,
  shiftDayKey,
  shiftMonthKey,
  type FinancialPeriodMode,
} from "@/lib/admin/financial-period";
import { ReportDateRangeFilter } from "@/components/admin/report-date-range-filter";
import { Button } from "@/components/ui/button";

/**
 * Daily / Monthly / Range period control with previous and next buttons.
 * Shared by the financial report and the settlement pages.
 */
export function FinancialPeriodPicker({
  mode,
  setMode,
  dayKey,
  setDayKey,
  monthKey,
  setMonthKey,
  rangeFrom,
  setRangeFrom,
  rangeTo,
  setRangeTo,
}: {
  mode: FinancialPeriodMode;
  setMode: (mode: FinancialPeriodMode) => void;
  dayKey: string;
  setDayKey: Dispatch<SetStateAction<string>>;
  monthKey: string;
  setMonthKey: Dispatch<SetStateAction<string>>;
  rangeFrom: string;
  setRangeFrom: Dispatch<SetStateAction<string>>;
  rangeTo: string;
  setRangeTo: Dispatch<SetStateAction<string>>;
}) {
  const canGoNext =
    mode === "daily"
      ? !isDayAtOrAfterToday(dayKey)
      : mode === "monthly"
        ? !isMonthAtOrAfterCurrent(monthKey)
        : false;

  const periodLabel =
    mode === "daily" ? formatDayLabel(dayKey) : formatMonthLabel(monthKey);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["daily", "Daily"],
            ["monthly", "Monthly"],
            ["range", "Range"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={mode === value ? "default" : "outline"}
            onClick={() => setMode(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {mode === "range" ? (
        <ReportDateRangeFilter
          from={rangeFrom}
          to={rangeTo}
          onFromChange={setRangeFrom}
          onToChange={setRangeTo}
          onReset={() => {
            setRangeFrom(shiftDayKey(getTodayDateKey(), -6));
            setRangeTo(getTodayDateKey());
          }}
        />
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Previous period"
              onClick={() => {
                if (mode === "daily") {
                  setDayKey((current) => shiftDayKey(current, -1));
                } else {
                  setMonthKey((current) => shiftMonthKey(current, -1));
                }
              }}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <div className="min-w-[12rem] text-center">
              <p className="text-sm font-semibold text-foreground">
                {periodLabel}
              </p>
              <p className="text-xs text-muted-foreground">
                {mode === "daily" ? "Single day" : "Calendar month"}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Next period"
              disabled={!canGoNext}
              onClick={() => {
                if (mode === "daily") {
                  setDayKey((current) => {
                    const next = shiftDayKey(current, 1);
                    return next <= getTodayDateKey() ? next : current;
                  });
                } else {
                  setMonthKey((current) => {
                    const next = shiftMonthKey(current, 1);
                    return next <= getCurrentMonthKey() ? next : current;
                  });
                }
              }}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              if (mode === "daily") {
                setDayKey(getTodayDateKey());
              } else {
                setMonthKey(getCurrentMonthKey());
              }
            }}
          >
            {mode === "daily" ? "Today" : "This month"}
          </Button>
        </div>
      )}
    </>
  );
}
