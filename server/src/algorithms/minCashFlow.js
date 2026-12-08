
/**
 * Greedy Minimum Cash Flow Algorithm
 *
 * Positive balance = user should receive money.
 * Negative balance = user owes money.
 *
 * All monetary calculations use BigInt to avoid
 * JavaScript floating-point precision errors.
 */

const compareAmountsDescending = (a, b) => {
  if (a.amount > b.amount) return -1;
  if (a.amount < b.amount) return 1;
  return a.name.localeCompare(b.name);
};

export const calculateMinimumCashFlow = (balances) => {
  // Process each currency independently.
  const currencyGroups = new Map();

  for (const balance of balances) {
    const currency = balance.currency;
    const netBalance = BigInt(balance.net_balance_minor);

    if (!currencyGroups.has(currency)) {
      currencyGroups.set(currency, []);
    }

    currencyGroups.get(currency).push({
      userId: balance.user_id,
      name: balance.name,
      amount: netBalance,
    });
  }

  const allTransfers = [];

  for (const [currency, members] of currencyGroups) {
    const creditors = members
      .filter((member) => member.amount > 0n)
      .map((member) => ({ ...member }));

    const debtors = members
      .filter((member) => member.amount < 0n)
      .map((member) => ({
        ...member,
        amount: -member.amount,
      }));

    // Both lists are sorted from largest outstanding
    // amount to smallest outstanding amount.
    creditors.sort(compareAmountsDescending);
    debtors.sort(compareAmountsDescending);

    // Every currency must balance to zero.
    const totalCredit = creditors.reduce(
      (total, member) => total + member.amount,
      0n
    );

    const totalDebt = debtors.reduce(
      (total, member) => total + member.amount,
      0n
    );

    if (totalCredit !== totalDebt) {
      throw new Error(
        `Balance invariant failed for currency ${currency}`
      );
    }

    let creditorIndex = 0;
    let debtorIndex = 0;

    while (
      creditorIndex < creditors.length &&
      debtorIndex < debtors.length
    ) {
      const creditor = creditors[creditorIndex];
      const debtor = debtors[debtorIndex];

      // Transfer whichever amount is smaller.
      const transferAmount =
        creditor.amount < debtor.amount
          ? creditor.amount
          : debtor.amount;

      allTransfers.push({
        currency,
        from_user_id: debtor.userId,
        from_name: debtor.name,
        to_user_id: creditor.userId,
        to_name: creditor.name,
        amount_minor: transferAmount.toString(),
      });

      // Update outstanding balances.
      creditor.amount -= transferAmount;
      debtor.amount -= transferAmount;

      // Move to the next creditor or debtor
      // when their outstanding amount reaches zero.
      if (creditor.amount === 0n) {
        creditorIndex++;
      }

      if (debtor.amount === 0n) {
        debtorIndex++;
      }
    }
  }

  return allTransfers;
};
