const formatCurrency = (amountMinor, currency = "INR") => {
  const amount = Number(amountMinor) / 100;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency.trim(),
    maximumFractionDigits: 2,
  }).format(amount);
};

export default formatCurrency;