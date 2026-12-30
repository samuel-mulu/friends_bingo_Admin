import {
  deriveFinancialRange,
  getCurrentMonthKey,
  getTodayDateKey,
  shiftDayKey,
  type FinancialPeriodMode,
} from "@/lib/admin/financial-period";

/** Same period model as the financial report (Daily / Monthly / Range). */
export type SettlementPeriod = {
  mode: FinancialPeriodMode;
  dayKey: string;
  monthKey: string;
  rangeFrom: string;
  rangeTo: string;
};

export type SettlementRange = { from: string; to: string };

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const MODES: FinancialPeriodMode[] = ["daily", "monthly", "range"];

export function defaultSettlementPeriod(): SettlementPeriod {
  const today = getTodayDateKey();
  return {
    mode: "daily",
    dayKey: today,
    monthKey: getCurrentMonthKey(),
    rangeFrom: shiftDayKey(today, -6),
    rangeTo: today,
  };
}

/**
 * Period from the URL (?mode=daily|monthly|range&from=YYYY-MM-DD&to=YYYY-MM-DD).
 * Missing or malformed values fall back to the financial page defaults.
 */
export function parseSettlementPeriod(searchParams: {
  [key: string]: string | string[] | undefined;
}): SettlementPeriod {
  const read = (name: string) => {
    const value = searchParams[name];
    return typeof value === "string" ? value : undefined;
  };
  const date = (name: string) => {
    const value = read(name);
    return value && DATE_KEY.test(value) ? value : undefined;
  };
  const defaults = defaultSettlementPeriod();
  const modeParam = read("mode") as FinancialPeriodMode | undefined;
  const mode = modeParam && MODES.includes(modeParam) ? modeParam : "daily";
  const from = date("from");
  const to = date("to");

  return {
    mode,
    dayKey: mode === "daily" && from ? from : defaults.dayKey,
    monthKey: mode === "monthly" && from ? from.slice(0, 7) : defaults.monthKey,
    rangeFrom: mode === "range" && from ? from : defaults.rangeFrom,
    rangeTo: mode === "range" && to ? to : defaults.rangeTo,
  };
}

export function settlementPeriodRange(period: SettlementPeriod): SettlementRange {
  return deriveFinancialRange(period);
}

/** Query string for links that keep the selected period. */
export function settlementPeriodQuery(period: SettlementPeriod) {
  const { from, to } = settlementPeriodRange(period);
  return `?${new URLSearchParams({ mode: period.mode, from, to }).toString()}`;
}
