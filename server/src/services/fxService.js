const createError = (message, statusCode, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  if (code) {
    error.code = code;
  }

  return error;
};

// Return the number of minor-unit decimal places for an ISO currency.
export const getCurrencyExponent = (currency) => {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).resolvedOptions().maximumFractionDigits;
  } catch {
    throw createError(`Unsupported currency: ${currency}`, 400);
  }
};

// Convert a decimal string into an exact numerator/denominator pair.
// Scientific notation is supported as well.
const decimalToFraction = (value) => {
  const text = String(value).trim();

  if (!/^\d+(\.\d+)?([eE][+-]?\d+)?$/.test(text)) {
    throw createError("Invalid exchange rate", 400);
  }

  const [coefficient, exponentText] = text.toLowerCase().split("e");
  const exponent = Number(exponentText || 0);
  const [whole, fraction = ""] = coefficient.split(".");

  let numerator = BigInt(`${whole}${fraction}`);
  let denominator = 10n ** BigInt(fraction.length);

  if (exponent > 0) {
    numerator *= 10n ** BigInt(exponent);
  } else if (exponent < 0) {
    denominator *= 10n ** BigInt(-exponent);
  }

  if (numerator <= 0n) {
    throw createError("Exchange rate must be greater than zero", 400);
  }

  return { numerator, denominator };
};

// Round a positive rational number to the nearest integer.
const roundFraction = (numerator, denominator) => {
  return (numerator + denominator / 2n) / denominator;
};

const getRateFraction = (rate) => decimalToFraction(rate);

// Convert one amount from source minor units to target minor units.
export const convertMinorAmount = (
  amountMinor,
  rate,
  sourceCurrency,
  targetCurrency
) => {
  const sourceExponent = getCurrencyExponent(sourceCurrency);
  const targetExponent = getCurrencyExponent(targetCurrency);
  const { numerator, denominator } = getRateFraction(rate);

  const amount = BigInt(amountMinor);

  const convertedNumerator =
    amount *
    numerator *
    (10n ** BigInt(targetExponent));

  const convertedDenominator =
    denominator *
    (10n ** BigInt(sourceExponent));

  return roundFraction(
    convertedNumerator,
    convertedDenominator
  );
};

// Convert all splits while ensuring their sum equals the converted total.
// Any rounding remainder is assigned to the splits with the largest
// fractional remainders, with original order breaking ties.
export const convertSplitsPreservingTotal = (
  totalAmountMinor,
  splits,
  rate,
  sourceCurrency,
  targetCurrency
) => {
  const sourceExponent = getCurrencyExponent(sourceCurrency);
  const targetExponent = getCurrencyExponent(targetCurrency);
  const { numerator, denominator } = getRateFraction(rate);

  const commonNumerator =
    numerator * (10n ** BigInt(targetExponent));

  const commonDenominator =
    denominator * (10n ** BigInt(sourceExponent));

  const convertedTotal = roundFraction(
    BigInt(totalAmountMinor) * commonNumerator,
    commonDenominator
  );

  const convertedSplits = splits.map((split, index) => {
    const exactNumerator =
      BigInt(split.amountMinor) * commonNumerator;

    const floorAmount = exactNumerator / commonDenominator;
    const remainder = exactNumerator % commonDenominator;

    return {
      ...split,
      baseAmountMinor: floorAmount,
      remainder,
      index,
    };
  });

  const splitFloorTotal = convertedSplits.reduce(
    (total, split) => total + split.baseAmountMinor,
    0n
  );

  let remaining = convertedTotal - splitFloorTotal;

  const rankedSplits = [...convertedSplits].sort((a, b) => {
    if (a.remainder > b.remainder) return -1;
    if (a.remainder < b.remainder) return 1;
    return a.index - b.index;
  });

  for (let index = 0; remaining > 0n; index++, remaining--) {
    rankedSplits[index].baseAmountMinor += 1n;
  }

  return {
    totalBaseAmountMinor: convertedTotal,
    splits: convertedSplits.map((split) => ({
      userId: split.userId,
      amountMinor: split.amountMinor,
      baseAmountMinor: split.baseAmountMinor,
    })),
  };
};

const validateManualRate = (manualFxRate) => {
  if (
    manualFxRate === undefined ||
    manualFxRate === null ||
    String(manualFxRate).trim() === ""
  ) {
    return null;
  }

  const value = String(manualFxRate).trim();

  if (!/^\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value)) {
    throw createError("Enter a valid manual exchange rate", 400);
  }

  const fraction = decimalToFraction(value);

  return {
    rate: value,
    ...fraction,
  };
};

// Fetch a reference rate from Frankfurter.
const fetchProviderRate = async (sourceCurrency, targetCurrency) => {
  const url =
    `https://api.frankfurter.dev/v2/rate/` +
    `${sourceCurrency}/${targetCurrency}`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();

    if (
      !data ||
      data.base !== sourceCurrency ||
      data.quote !== targetCurrency ||
      !Number.isFinite(Number(data.rate)) ||
      Number(data.rate) <= 0
    ) {
      return null;
    }

    return {
      rate: String(data.rate),
      rateDate: data.date,
      provider: "Frankfurter",
    };
  } catch {
    return null;
  }
};

// Read the most recently cached rate for this currency pair.
const getCachedRate = async (
  client,
  sourceCurrency,
  targetCurrency
) => {
  const result = await client.query(
    `SELECT
       rate::TEXT AS rate,
       rate_date,
       provider
     FROM fx_rate_cache
     WHERE source_currency = $1
       AND target_currency = $2
     ORDER BY rate_date DESC, fetched_at DESC
     LIMIT 1`,
    [sourceCurrency, targetCurrency]
  );

  return result.rows[0] || null;
};

// Resolve a rate in this order:
// 1. Frankfurter
// 2. Latest cached rate
// 3. User-entered manual rate
//
// If all three are unavailable, no financial record should be saved.
export const resolveFxRate = async (
  client,
  sourceCurrency,
  targetCurrency,
  manualFxRate
) => {
  const source = sourceCurrency.toUpperCase();
  const target = targetCurrency.toUpperCase();

  if (source === target) {
    return {
      rate: "1",
      source: "same_currency",
      provider: "identity",
      rateDate: new Date().toISOString().slice(0, 10),
    };
  }

  const manualRate = validateManualRate(manualFxRate);

  // Try the provider first.
  const providerRate = await fetchProviderRate(source, target);

  if (providerRate) {
    await client.query("SAVEPOINT fx_cache_write");

    try {
    await client.query(
        `INSERT INTO fx_rate_cache (
        source_currency,
        target_currency,
        rate,
        rate_date,
        fetched_at,
        provider
        )
        VALUES ($1, $2, $3, $4, NOW(), $5)
        ON CONFLICT (source_currency, target_currency)
        DO UPDATE SET
        rate = EXCLUDED.rate,
        rate_date = EXCLUDED.rate_date,
        fetched_at = NOW(),
        provider = EXCLUDED.provider`,
        [
        source,
        target,
        providerRate.rate,
        providerRate.rateDate,
        providerRate.provider,
        ]
    );

    await client.query("RELEASE SAVEPOINT fx_cache_write");
    } catch {
    await client.query("ROLLBACK TO SAVEPOINT fx_cache_write");
    await client.query("RELEASE SAVEPOINT fx_cache_write");
    }
  }

  // Provider unavailable: use the most recent cached rate.
  const cachedRate = await getCachedRate(
    client,
    source,
    target
  );

  if (cachedRate) {
    return {
      rate: cachedRate.rate,
      source: "cached",
      provider: cachedRate.provider,
      rateDate:
        cachedRate.rate_date instanceof Date
          ? cachedRate.rate_date.toISOString().slice(0, 10)
          : String(cachedRate.rate_date).slice(0, 10),
    };
  }

  // No provider or cached rate: use the user's manual rate.
  if (manualRate) {
    return {
      rate: manualRate.rate,
      source: "manual",
      provider: "manual",
      rateDate: new Date().toISOString().slice(0, 10),
    };
  }

  throw createError(
    `No exchange rate is available for ${source} to ${target}. Enter the rate manually to continue.`,
    409,
    "FX_RATE_REQUIRED"
  );
};