import type { GamesReportWinningBall } from "@/lib/api/types";

/** "O-66" */
export function formatWinningBall(
  ball: GamesReportWinningBall | null | undefined,
): string | null {
  if (!ball) {
    return null;
  }
  return `${ball.letter}-${ball.number}`;
}

/** 1 → "1st call", 2 → "2nd call", 11 → "11th call", 23 → "23rd call". */
export function formatCallOrdinal(order: number | null | undefined): string | null {
  if (order == null || !Number.isInteger(order) || order < 1) {
    return null;
  }

  const lastTwo = order % 100;
  const last = order % 10;
  const suffix =
    lastTwo >= 11 && lastTwo <= 13
      ? "th"
      : last === 1
        ? "st"
        : last === 2
          ? "nd"
          : last === 3
            ? "rd"
            : "th";

  return `${order}${suffix} call`;
}
