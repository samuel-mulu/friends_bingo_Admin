import { getCurrentMonthKey, monthKeyToRange } from "@/lib/admin/financial-period";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Period from the URL (?from=YYYY-MM-DD&to=YYYY-MM-DD). No params: this month.
 * from= and to= both empty: all time. Anything malformed is ignored.
 */
export function parseSettlementPeriod(searchParams: {
  [key: string]: string | string[] | undefined;
}): { from: string; to: string } {
  const read = (name: string) => {
    const value = searchParams[name];
    return typeof value === "string" ? value : undefined;
  };
  const from = read("from");
  const to = read("to");
  if (from === undefined && to === undefined) {
    return monthKeyToRange(getCurrentMonthKey());
  }
  return {
    from: from && DATE_KEY.test(from) ? from : "",
    to: to && DATE_KEY.test(to) ? to : "",
  };
}
