export const getCurrencyExponent = (currency = "INR") => {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: currency.trim(),
  }).resolvedOptions().maximumFractionDigits;
};

export const toMinorUnits = (value, currency = "INR") => {
  const cleaned = String(value).trim();
  const exponent = getCurrencyExponent(currency);

  const pattern = exponent === 0
    ? /^\d+$/
    : new RegExp(`^\\d+(\\.\\d{1,${exponent}})?$`);

  if (!pattern.test(cleaned)) {
    return null;
  }

  const [whole, fraction = ""] = cleaned.split(".");
  const multiplier = 10n ** BigInt(exponent);
  const minor = BigInt(whole) * multiplier +
    BigInt(fraction.padEnd(exponent, "0") || "0");

  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }

  return Number(minor);
};

export const formatMinorAmount = (amountMinor, currency = "INR") => {
  const exponent = getCurrencyExponent(currency);
  const amount = Number(amountMinor) / (10 ** exponent);

  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(amount);
};

const formatCurrency = (amountMinor, currency = "INR") => {
  const exponent = getCurrencyExponent(currency);
  const amount = Number(amountMinor) / (10 ** exponent);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency.trim(),
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(amount);
};

export default formatCurrency;