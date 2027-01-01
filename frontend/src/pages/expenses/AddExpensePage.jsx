import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { getGroupDetails } from "../../services/groupsApi.js";
import { createExpense, getExpenseDetails, updateExpense} from "../../services/expensesApi.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { EXPENSE_CATEGORIES } from "../../utils/expenseCategories.js";
import formatCurrency , {getCurrencyExponent, toMinorUnits} from "../../utils/formatCurrency.js";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";

const CURRENCIES = [
  "INR", "USD", "EUR", "GBP", "CAD", "AUD",
  "JPY", "SGD", "AED", "CHF", "NZD", "KWD",
];

function formatAmountInput(minor, currency) {
  const exponent = getCurrencyExponent(currency);
  return (Number(minor) / (10 ** exponent)).toFixed(exponent);
}

function normalizeSplits(splits) {
  return splits
    .map((split) => ({
      userId: String(split.userId ?? split.user_id),
      amountMinor: Number(split.amountMinor ?? split.amount_minor),
    }))
    .sort((a, b) => a.userId.localeCompare(b.userId));
}

function calculateEqualSplits(amountMinor, participantIds) {
  const base = Math.floor(amountMinor / participantIds.length);
  const remainder = amountMinor % participantIds.length;

  return participantIds.map((userId, index) => ({
    userId,
    amountMinor: base + (index < remainder ? 1 : 0),
  }));
}

function AddExpensePage() {
  const { groupId, expenseId } = useParams();
  const isEditing = Boolean(expenseId);

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [paidBy, setPaidBy] = useState(user?.id || "");
  const [splitType, setSplitType] = useState("equal");
  const [participantIds, setParticipantIds] = useState([]);
  const [customSplits, setCustomSplits] = useState({});
  const [category, setCategory] = useState("Other");

  const [error, setError] = useState("");
  const [manualRateRequired, setManualRateRequired] = useState(false);
  const [manualFxRate, setManualFxRate] = useState("");

  const groupQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => getGroupDetails(groupId),
  });

  const expenseQuery = useQuery({
    queryKey: ["expense", groupId, expenseId],
    queryFn: () => getExpenseDetails(groupId, expenseId),
    enabled: isEditing,
  });

  const groupResponse = groupQuery.data;
  const group = groupResponse?.group || groupResponse || {};
  const members = groupResponse?.members || group.members || [];

  const expenseResponse = expenseQuery.data;
  const existingExpense = expenseResponse?.expense || expenseResponse;
  const existingSplits = existingExpense?.splits || expenseResponse?.splits || [];

  const baseCurrency = group.base_currency || "INR";
  const currencyExponent = getCurrencyExponent(currency);
  const amountStep = 1 / (10 ** currencyExponent);
  const amountMinor = toMinorUnits(amount, currency);

  useEffect(() => {
    if (!group.base_currency) return;

    if (!isEditing) {
      setCurrency(group.base_currency);
    }
  }, [group.base_currency, isEditing]);

  useEffect(() => {
    if (!isEditing || !existingExpense || !existingSplits.length) {
      return;
    }

    const storedCurrency = existingExpense.currency || baseCurrency;

    setDescription(existingExpense.description || "");
    setCurrency(storedCurrency);
    setAmount(formatAmountInput(existingExpense.amount_minor, storedCurrency));
    setPaidBy(existingExpense.paid_by);
    setCategory(existingExpense.category || "Other");

    const splits = normalizeSplits(existingSplits);

    setParticipantIds(splits.map((split) => split.userId));

    const splitValues = {};

    splits.forEach((split) => {
      splitValues[split.userId] = formatAmountInput(
        split.amountMinor,
        storedCurrency
      );
    });

    setCustomSplits(splitValues);
    setSplitType("unequal");
  }, [isEditing, existingExpense, existingSplits, baseCurrency]);

  const selectedMembers = members.filter((member) =>
    participantIds.includes(member.user_id || member.id)
  );

  const customTotal = selectedMembers.reduce((total, member) => {
    const memberId = member.user_id || member.id;
    const minor = toMinorUnits(customSplits[memberId] || "0", currency);

    return total + (minor || 0);
  }, 0);

  const invalidateExpenseQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["group-expenses", groupId] }),
      queryClient.invalidateQueries({ queryKey: ["group-balances", groupId] }),
      queryClient.invalidateQueries({ queryKey: ["settlement-plan", groupId] }),
      queryClient.invalidateQueries({ queryKey: ["group-settlement-plan", groupId] }),
      queryClient.invalidateQueries({ queryKey: ["group-settlements", groupId] }),
      queryClient.invalidateQueries({ queryKey: ["groups"] }),
      queryClient.invalidateQueries({ queryKey: ["expense", groupId, expenseId] }),
      queryClient.invalidateQueries({ queryKey: ["expense-details", groupId, expenseId] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["global-expenses"] }),
      queryClient.invalidateQueries({ queryKey: ["global-settlements"] }),
    ]);
  };

  const handleSaveSuccess = async () => {
    await invalidateExpenseQueries();

    navigate(
      isEditing
        ? `/groups/${groupId}/expenses/${expenseId}`
        : `/groups/${groupId}`,
      { replace: true }
    );
  };

  const handleSaveError = (mutationError) => {
    const response = mutationError.response?.data;

    if (response?.code === "FX_RATE_REQUIRED") {
      setManualRateRequired(true);
      setError(
        `An exchange rate could not be obtained automatically. Enter the rate to convert ${currency} into ${baseCurrency}.`
      );
      return;
    }

    setError(
      response?.message ||
      "Unable to save this expense. Please try again."
    );
  };

  const createMutation = useMutation({
    mutationFn: (expenseData) => createExpense(groupId, expenseData),
    onSuccess: handleSaveSuccess,
    onError: handleSaveError,
  });

  const updateMutation = useMutation({
    mutationFn: (changes) => updateExpense(groupId, expenseId, changes),
    onSuccess: handleSaveSuccess,
    onError: handleSaveError,
  });

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const toggleParticipant = (memberId) => {
    setParticipantIds((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId]
    );
  };

  const updateCustomSplit = (memberId, value) => {
    setCustomSplits((current) => ({
      ...current,
      [memberId]: value,
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");

    if (!description.trim()) {
      setError("Please enter an expense description.");
      return;
    }

    if (!amountMinor) {
      setError(
        `Enter a valid amount greater than zero with up to ${currencyExponent} decimal places.`
      );
      return;
    }

    if (!paidBy) {
      setError("Please select who paid for this expense.");
      return;
    }

    if (participantIds.length === 0) {
      setError("Select at least one participant.");
      return;
    }

    if (manualRateRequired) {
      const rate = Number(manualFxRate);

      if (!manualFxRate.trim() || !Number.isFinite(rate) || rate <= 0) {
        setError("Enter a valid positive exchange rate.");
        return;
      }
    }

    let expenseData;

    if (splitType === "equal") {
      expenseData = {
        description: description.trim(),
        amountMinor,
        currency,
        paidBy,
        category,
        splitType: "equal",
        participantIds,
      };
    } else {
      const splits = selectedMembers.map((member) => {
        const memberId = member.user_id || member.id;

        return {
          userId: memberId,
          amountMinor: toMinorUnits(
            customSplits[memberId] || "",
            currency
          ),
        };
      });

      if (splits.some((split) => !split.amountMinor)) {
        setError("Enter a valid positive amount for every selected participant.");
        return;
      }

      const splitTotal = splits.reduce(
        (total, split) => total + split.amountMinor,
        0
      );

      if (splitTotal !== amountMinor) {
        setError(
          `The split amounts must add up to ${formatCurrency(amountMinor, currency)}.`
        );
        return;
      }

      expenseData = {
        description: description.trim(),
        amountMinor,
        currency,
        paidBy,
        category,
        splitType: "unequal",
        splits,
      };
    }

    if (manualRateRequired) {
      expenseData.manualFxRate = manualFxRate.trim();
    }

    if (!isEditing) {
      createMutation.mutate(expenseData);
      return;
    }

    const changes = {};

    if (expenseData.description !== existingExpense.description) {
      changes.description = expenseData.description;
    }

    if (amountMinor !== Number(existingExpense.amount_minor)) {
      changes.amountMinor = amountMinor;
    }

    if (currency !== existingExpense.currency) {
      changes.currency = currency;
    }

    if (paidBy !== existingExpense.paid_by) {
      changes.paidBy = paidBy;
    }

    if (category !== (existingExpense.category || "Other")) {
      changes.category = category;
    }

    const oldSplits = normalizeSplits(existingSplits);

    const newSplits = splitType === "equal"
      ? calculateEqualSplits(amountMinor, participantIds)
      : normalizeSplits(expenseData.splits);

    if (JSON.stringify(oldSplits) !== JSON.stringify(newSplits)) {
      if (splitType === "equal") {
        changes.participantIds = participantIds;
      } else {
        changes.splits = newSplits;
      }
    }

    if (manualRateRequired) {
      changes.manualFxRate = manualFxRate.trim();
    }

    if (Object.keys(changes).length === 0) {
      setError("No changes have been made to this expense.");
      return;
    }

    updateMutation.mutate(changes);
  };

  if (
    groupQuery.isLoading ||
    (isEditing && expenseQuery.isLoading)
  ) {
    return (
      <p className="py-16 text-center text-sm text-text-secondary">
        Loading expense information...
      </p>
    );
  }

  if (
    groupQuery.isError ||
    (isEditing && expenseQuery.isError) ||
    (isEditing && !existingExpense)
  ) {
    return (
      <Card>
        <p className="text-sm text-negative">
          Unable to load the required expense information. Please try again.
        </p>
      </Card>
    );
  }

  const manualRate = Number(manualFxRate);
  const baseExponent = getCurrencyExponent(baseCurrency);

  const convertedPreview =
    manualRateRequired &&
    amountMinor &&
    Number.isFinite(manualRate) &&
    manualRate > 0
      ? Math.round(
          (amountMinor / (10 ** currencyExponent)) *
          manualRate *
          (10 ** baseExponent)
        )
      : null;

  const existingRatePreview =
    isEditing &&
    currency === existingExpense?.currency &&
    existingExpense?.fx_rate
      ? Number(existingExpense.fx_rate)
      : null;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button
        type="button"
        onClick={() =>
          navigate(
            isEditing
              ? `/groups/${groupId}/expenses/${expenseId}`
              : `/groups/${groupId}`
          )
        }
        className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft size={16} />
        {isEditing ? "Back to expense" : "Back to group"}
      </button>

      <div>
        <h1 className="text-2xl font-semibold text-text-primary">
          {isEditing ? "Edit expense" : "Add an expense"}
        </h1>

        <p className="text-sm text-text-secondary mt-1">
          {isEditing
            ? `Update the details of this expense in ${group.name}.`
            : `Record a shared expense in ${group.name}.`}
        </p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-6">
          <Input
            id="description"
            label="Expense description"
            placeholder="e.g. Dinner, groceries, hotel"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
            maxLength={255}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="amount"
              label={`Total amount (${currency})`}
              type="number"
              placeholder={currencyExponent === 0 ? "0" : "0.00"}
              min={amountStep}
              step={amountStep}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />

            <div>
              <label
                htmlFor="expense-currency"
                className="block text-sm font-medium text-text-primary mb-1.5"
              >
                Expense currency
              </label>

              <select
                id="expense-currency"
                value={currency}
                onChange={(event) => {
                  setCurrency(event.target.value);
                  setManualRateRequired(false);
                  setManualFxRate("");
                  setError("");
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border rounded-control outline-none focus:border-accent"
              >
                {!CURRENCIES.includes(currency) && (
                  <option value={currency}>{currency}</option>
                )}

                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}{code === baseCurrency ? " (Group base)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {currency !== baseCurrency && (
            <div className="rounded-control bg-surface-muted p-3 space-y-1">
              <p className="text-sm text-text-secondary">
                Group base currency: <strong>{baseCurrency}</strong>
              </p>

              {existingRatePreview && (
                <p className="text-xs text-text-secondary">
                  Existing snapshot: 1 {currency} = {existingRatePreview} {baseCurrency}
                </p>
              )}

              <p className="text-xs text-text-tertiary">
                The amount will be converted into {baseCurrency} when the expense is saved.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="paidBy"
              className="block text-sm font-medium text-text-primary mb-1.5"
            >
              Paid by
            </label>

            <select
              id="paidBy"
              value={paidBy}
              onChange={(event) => setPaidBy(event.target.value)}
              required
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border rounded-control outline-none focus:border-accent"
            >
              <option value="">Select a member</option>

              {members.map((member) => (
                <option
                  key={member.user_id || member.id}
                  value={member.user_id || member.id}
                >
                  {member.name}
                  {(member.user_id || member.id) === user?.id ? " (You)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="category"
              className="block text-sm font-medium text-text-primary mb-1.5"
            >
              Category
            </label>

            <select
              id="category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border rounded-control outline-none focus:border-accent"
            >
              {EXPENSE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="border-t border-border pt-6">
            <h2 className="text-sm font-semibold text-text-primary mb-3">
              Split method
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSplitType("equal")}
                className={`p-3 rounded-control border text-left transition-colors ${
                  splitType === "equal"
                    ? "border-accent bg-accent-light"
                    : "border-border hover:bg-surface-muted"
                }`}
              >
                <p className="text-sm font-medium text-text-primary">Equally</p>
                <p className="text-xs text-text-secondary mt-1">
                  Divide the amount evenly.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSplitType("unequal")}
                className={`p-3 rounded-control border text-left transition-colors ${
                  splitType === "unequal"
                    ? "border-accent bg-accent-light"
                    : "border-border hover:bg-surface-muted"
                }`}
              >
                <p className="text-sm font-medium text-text-primary">Exact amounts</p>
                <p className="text-xs text-text-secondary mt-1">
                  Enter each person's share.
                </p>
              </button>
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-text-primary">
                Split between
              </h2>

              <p className="text-xs text-text-secondary mt-1">
                Select the members who should share this expense.
              </p>
            </div>

            {members.length === 0 ? (
              <p className="text-sm text-text-secondary">
                No group members are available.
              </p>
            ) : (
              <div className="space-y-3">
                {members.map((member) => {
                  const memberId = member.user_id || member.id;
                  const selected = participantIds.includes(memberId);

                  return (
                    <div key={memberId} className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleParticipant(memberId)}
                        className="h-4 w-4 accent-accent"
                      />

                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-text-primary">
                          {member.name}
                          {memberId === user?.id ? " (You)" : ""}
                        </p>

                        <p className="text-xs text-text-secondary">
                          {member.email}
                        </p>
                      </div>

                      {splitType === "unequal" && selected && (
                        <div className="w-32">
                          <Input
                            id={`split-${memberId}`}
                            type="number"
                            placeholder={currencyExponent === 0 ? "0" : "0.00"}
                            min={amountStep}
                            step={amountStep}
                            value={customSplits[memberId] || ""}
                            onChange={(event) =>
                              updateCustomSplit(memberId, event.target.value)
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {splitType === "equal" && participantIds.length > 0 && (
              <div className="mt-5 p-3 bg-surface-muted rounded-control">
                <p className="text-sm text-text-secondary">
                  {amountMinor
                    ? `${formatCurrency(
                        Math.floor(amountMinor / participantIds.length),
                        currency
                      )} per person approximately`
                    : "Enter the total amount to see the split."}
                </p>
              </div>
            )}

            {splitType === "unequal" && (
              <div className="mt-5 p-3 bg-surface-muted rounded-control">
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">Allocated</span>
                  <span className="font-medium text-text-primary">
                    {formatCurrency(customTotal, currency)}
                  </span>
                </div>

                <div className="flex justify-between text-sm mt-2">
                  <span className="text-text-secondary">Remaining</span>
                  <span className={`font-medium ${
                    amountMinor !== null && customTotal === amountMinor
                      ? "text-positive"
                      : "text-text-primary"
                  }`}>
                    {amountMinor !== null
                      ? formatCurrency(amountMinor - customTotal, currency)
                      : "—"}
                  </span>
                </div>
              </div>
            )}
          </div>

          {manualRateRequired && (
            <div className="border border-border rounded-control p-4 space-y-3">
              <h2 className="text-sm font-semibold text-text-primary">
                Manual exchange rate
              </h2>

              <p className="text-sm text-text-secondary">
                Enter how many {baseCurrency} equal 1 {currency}.
              </p>

              <Input
                id="manual-fx-rate"
                label={`1 ${currency} = ? ${baseCurrency}`}
                type="number"
                min="0.000000000001"
                step="any"
                placeholder="Enter exchange rate"
                value={manualFxRate}
                onChange={(event) => setManualFxRate(event.target.value)}
                required
              />

              {convertedPreview !== null && (
                <div className="rounded-control bg-surface-muted p-3">
                  <p className="text-xs text-text-secondary">
                    Converted expense total
                  </p>
                  <p className="text-lg font-semibold text-text-primary mt-1">
                    {formatCurrency(convertedPreview, baseCurrency)}
                  </p>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="text-sm text-negative bg-negative-light rounded-control p-3">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              block
              onClick={() =>
                navigate(
                  isEditing
                    ? `/groups/${groupId}/expenses/${expenseId}`
                    : `/groups/${groupId}`
                )
              }
            >
              Cancel
            </Button>

            <Button type="submit" block disabled={isSaving}>
              {isSaving
                ? "Saving expense..."
                : manualRateRequired
                  ? "Save with exchange rate"
                  : isEditing
                    ? "Save changes"
                    : "Save expense"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default AddExpensePage;