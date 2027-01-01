
import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  getCurrencyExponent,
  convertMinorAmount,
  convertSplitsPreservingTotal,
} from "../src/services/fxService.js";

describe("FX currency calculations", () => {
  test("identifies currency decimal places correctly", () => {
    assert.equal(getCurrencyExponent("INR"), 2);
    assert.equal(getCurrencyExponent("USD"), 2);
    assert.equal(getCurrencyExponent("JPY"), 0);
    assert.equal(getCurrencyExponent("KWD"), 3);
  });

  test("converts an amount between currencies accurately", () => {
    const converted = convertMinorAmount(
      "10000",
      "83.5",
      "USD",
      "INR"
    );

    assert.equal(converted, 835000n);
  });

  test("preserves precision when converting minor units", () => {
    const converted = convertMinorAmount(
      "1",
      "0.5",
      "USD",
      "INR"
    );

    assert.equal(converted, 1n);
  });

  test("preserves the total when dividing an expense into equal splits", () => {
    const result = convertSplitsPreservingTotal(
      "100",
      [
        { userId: "A", amountMinor: "34" },
        { userId: "B", amountMinor: "33" },
        { userId: "C", amountMinor: "33" },
      ],
      "1",
      "INR",
      "INR"
    );

    assert.equal(result.totalBaseAmountMinor, 100n);

    assert.deepEqual(
      result.splits.map((split) => split.baseAmountMinor),
      [34n, 33n, 33n]
    );
  });

  test("allocates rounding remainders without losing minor units", () => {
    const result = convertSplitsPreservingTotal(
      "100",
      [
        { userId: "A", amountMinor: "33" },
        { userId: "B", amountMinor: "33" },
        { userId: "C", amountMinor: "34" },
      ],
      "1",
      "INR",
      "INR"
    );

    const splitTotal = result.splits.reduce(
      (sum, split) => sum + split.baseAmountMinor,
      0n
    );

    assert.equal(splitTotal, result.totalBaseAmountMinor);
    assert.equal(splitTotal, 100n);
  });

  test("converts currencies with different decimal exponents", () => {
    const converted = convertMinorAmount(
      "1000000",
      "0.5",
      "KWD",
      "JPY"
    );

    assert.equal(converted, 500n);
  });

  test("rejects zero exchange rates", () => {
    assert.throws(
      () => convertMinorAmount("100", "0", "INR", "USD"),
      /Exchange rate must be greater than zero/
    );
  });

  test("rejects malformed exchange rates", () => {
    assert.throws(
      () => convertMinorAmount("100", "invalid", "INR", "USD"),
      /Invalid exchange rate/
    );
  });

  test("rejects unsupported currencies", () => {
    assert.throws(
      () => getCurrencyExponent("INVALID"),
      /Unsupported currency/
    );
  });
});
