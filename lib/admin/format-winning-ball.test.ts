import { describe, expect, it } from "vitest";

import { formatCallOrdinal, formatWinningBall } from "./format-winning-ball";

describe("formatWinningBall", () => {
  it("formats letter and number", () => {
    expect(formatWinningBall({ letter: "O", number: 66, callOrder: 23 })).toBe(
      "O-66",
    );
  });

  it("returns null for games without a saved ball", () => {
    expect(formatWinningBall(null)).toBeNull();
    expect(formatWinningBall(undefined)).toBeNull();
  });
});

describe("formatCallOrdinal", () => {
  it.each([
    [1, "1st call"],
    [2, "2nd call"],
    [3, "3rd call"],
    [4, "4th call"],
    [11, "11th call"],
    [12, "12th call"],
    [13, "13th call"],
    [21, "21st call"],
    [22, "22nd call"],
    [23, "23rd call"],
    [75, "75th call"],
  ])("%i → %s", (order, expected) => {
    expect(formatCallOrdinal(order)).toBe(expected);
  });

  it("returns null when the order is unknown", () => {
    expect(formatCallOrdinal(null)).toBeNull();
    expect(formatCallOrdinal(0)).toBeNull();
  });
});
