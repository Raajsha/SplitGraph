import { useState } from "react";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { getSettlementPlan, getGroupSettlements, createGroupSettlement } from "../../services/groupsApi.js";
import formatCurrency, {getCurrencyExponent, toMinorUnits} from "../../utils/formatCurrency.js";
import { formatDateTime } from "../../utils/formatDate.js";

import Card from "../../components/ui/Card";
import Button from "../../components//ui/Button";
import Input from "../../components/ui/Input";

function GroupSettlements({
  groupId,
  members,
  balances,
  baseCurrency = "INR"
}) {
  const queryClient = useQueryClient();

  const [fromUserId, setFromUserId] = useState("");
  const [toUserId, setToUserId] = useState("");
  const [amount, setAmount] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [formError, setFormError] = useState("");

  const planQuery = useQuery({
    queryKey: ["group-settlement-plan", groupId],
    queryFn: () => getSettlementPlan(groupId),
  });

  const historyQuery = useQuery({
    queryKey: ["group-settlements", groupId],
    queryFn: () => getGroupSettlements(groupId),
  });

  const memberOptions = members.map((member) => {
    const isActive =
      member.is_active ?? member.left_at == null;

    return {
      id: member.user_id || member.id,
      name: isActive
        ? member.name
        : `${member.name} (left group)`,
    };
  });
  const currency = baseCurrency;
  const currencyExponent = getCurrencyExponent(currency);
  const amountStep = 1 / (10 ** currencyExponent);
  const settlementMutation = useMutation({
    mutationFn: (data) =>
      createGroupSettlement(groupId, data),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["group-balances", groupId],
      });

      queryClient.invalidateQueries({
        queryKey: ["group-settlement-plan", groupId],
      });

      queryClient.invalidateQueries({
        queryKey: ["group-settlements", groupId],
      });
      queryClient.invalidateQueries({
        queryKey: ["global-settlements"],
      });

      setAmount("");
      setConfirmed(false);
      setFormError("");
    },

    onError: (error) => {
      setFormError(
        error.response?.data?.message ||
        "Unable to record this settlement."
      );
    },
  });

  const handleSubmit = (event) => {
    event.preventDefault();
    setFormError("");

    if (!fromUserId || !toUserId) {
      setFormError("Please select both the payer and receiver.");
      return;
    }

    if (fromUserId === toUserId) {
      setFormError("The payer and receiver must be different.");
      return;
    }

    const amountMinor = toMinorUnits(amount, currency);

    if (!amountMinor) {
      setFormError(
        `Enter a valid amount greater than zero with up to ${currencyExponent} decimal places.`
      );
      return;
    }

    if (!confirmed) {
      setFormError("Please confirm that the payment has already been made.");
      return;
    }

    settlementMutation.mutate({
      fromUserId,
      toUserId,
      amountMinor : String(amountMinor),
      currency
    });
  };

  return (
    <div className="space-y-6">

      {/* Suggested settlement plan */}
      <Card
        title="Settlement plan"
      >
        {planQuery.isLoading ? (
          <p className="text-sm text-text-secondary">
            Calculating settlement plan...
          </p>
        ) : planQuery.isError ? (
          <p className="text-sm text-negative">
            Unable to calculate the settlement plan.
          </p>
        ) : planQuery.data.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-sm font-medium text-text-primary">
              Everyone is settled up.
            </p>

            <p className="text-xs text-text-secondary mt-1">
              There are no outstanding payments in this group.
            </p>
          </div>
        ) : (
          <div>
            {planQuery.data.map((item, index) => (
              <div
                key={`${item.from_user_id}-${item.to_user_id}-${item.currency}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 border-b border-border last:border-0"
              >
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    {item.from_name}
                    <span className="text-text-primary mx-1">
                      pays
                    </span>
                     {item.to_name}
                  </p>
                </div>

                <p className="text-sm font-semibold text-text-primary">
                  {formatCurrency(
                    item.amount_minor,
                    item.currency
                  )}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Record a completed payment */}
      <Card
        title="Record a payment"
      >
        <form onSubmit={handleSubmit} className="space-y-4">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="settlement-payer"
                className="block text-sm font-medium text-text-primary mb-1.5"
              >
                Paid by
              </label>

              <select
                id="settlement-payer"
                value={fromUserId}
                onChange={(event) => setFromUserId(event.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm text-text-primary bg-surface border border-border rounded-control outline-none focus:border-accent"
              >
                <option value="">Select payer</option>

                {memberOptions.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settlement-receiver"
                className="block text-sm font-medium text-text-primary mb-1.5"
              >
                Received by
              </label>

              <select
                id="settlement-receiver"
                value={toUserId}
                onChange={(event) => setToUserId(event.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm text-text-primary bg-surface border border-border rounded-control outline-none focus:border-accent"
              >
                <option value="">Select receiver</option>

                {memberOptions.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="settlement-amount"
              label={`Amount (${currency})`}
              type="number"
              min={amountStep}
              step={amountStep}
              placeholder={currencyExponent === 0 ? "0" : "0.00"}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />

            <div>
              <label className="block text-sm font-medium text-text-primary mb-1.5">
                Settlement currency
              </label>

              <div className="w-full px-3.5 py-2.5 text-sm text-text-primary bg-surface-muted border border-border rounded-control">
                {currency}
              </div>
            </div>
          </div>

          <label className="flex items-start gap-2 text-sm text-text-secondary">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-1 accent-accent"
            />

            <span>
              I confirm that this payment has already been made.
            </span>
          </label>

          {formError && (
            <p className="text-sm text-negative">
              {formError}
            </p>
          )}

          {settlementMutation.isSuccess && (
            <p className="text-sm text-positive">
              Payment recorded successfully.
            </p>
          )}

          <Button
            type="submit"
            disabled={
              settlementMutation.isPending ||
              members.length < 2 ||
              !confirmed
            }
          >
            {settlementMutation.isPending
              ? "Recording payment..."
              : "Record payment"}
          </Button>
        </form>
      </Card>

      {/* Settlement history */}
      <Card
        title="Settlement history"
      >
        {historyQuery.isLoading ? (
          <p className="text-sm text-text-secondary">
            Loading settlement history...
          </p>
        ) : historyQuery.isError ? (
          <p className="text-sm text-negative">
            Unable to load settlement history.
          </p>
        ) : historyQuery.data.length === 0 ? (
          <p className="text-sm text-text-secondary py-5 text-center">
            No payments have been recorded yet.
          </p>
        ) : (
          <div>
            {historyQuery.data.map((settlement) => (
              <div
                key={settlement.id}
                className="py-3 border-b border-border last:border-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {settlement.from_name}
                      <span className="text-text-tertiary mx-1">
                        paid
                      </span>
                      {settlement.to_name}
                    </p>

                    <p className="text-xs text-text-secondary mt-1">
                      Recorded by {settlement.created_by_name}
                    </p>

                    <p className="text-xs text-text-tertiary mt-1">
                      {formatDateTime(settlement.settled_at)}
                    </p>
                  </div>

                  <p className="text-sm font-semibold text-text-primary whitespace-nowrap">
                    {formatCurrency(
                      settlement.amount_minor,
                      settlement.currency
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

    </div>
  );
}

export default GroupSettlements;