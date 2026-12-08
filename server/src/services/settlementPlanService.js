
import { calculateGroupBalances } from "./balanceService.js";
import { calculateMinimumCashFlow } from "../algorithms/minCashFlow.js";

export const generateSettlementPlan = async (groupId, userId) => {
  // Get the actual balances for this group.
  // This also verifies that the requesting user is a group member.
  const balances = await calculateGroupBalances(groupId, userId);

  // Generate suggested payments from those balances.
  const transfers = calculateMinimumCashFlow(balances);

  return {
    groupId,
    totalPayments: transfers.length,
    transfers,
  };
};
