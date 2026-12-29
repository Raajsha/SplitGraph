import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import {
  ArrowRight,
  ReceiptText,
  Search,
} from "lucide-react";

import { getGlobalExpenses } from "../../services/expensesApi.js";
import formatCurrency from "../../utils/formatCurrency.js";

import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";



function formatDate(value) {
  if (!value) return "Date unavailable";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ExpenseItem({ expense }) {
  return (
    <Link
      to={`/groups/${expense.group_id}/expenses/${expense.id}`}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 border-b border-border last:border-0 hover:bg-surface-muted/50 transition-colors rounded-control px-2"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-control bg-accent-light flex items-center justify-center shrink-0">
          <ReceiptText
            size={18}
            className="text-accent"
          />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-medium text-text-primary truncate">
            {expense.description}
          </p>

          <p className="text-xs text-text-secondary mt-1">
            {expense.group_name}
          </p>

          <p className="text-xs text-text-secondary mt-1">
            {expense.category || "Other"}
          </p>

          <p className="text-xs text-text-tertiary mt-1">
            Paid by {expense.payer_name}
            {" · "}
            {formatDate(expense.expense_date)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-4 pl-13 sm:pl-0 shrink-0">
        <div className="sm:text-right">
          <p className="text-sm font-semibold text-text-primary">
            {formatCurrency(
              expense.amount_minor,
              expense.currency
            )}
          </p>

          <p className="text-xs text-text-tertiary mt-1">
            {expense.split_count}{" "}
            {expense.split_count === 1
              ? "participant"
              : "participants"}
          </p>
        </div>

        <ArrowRight
          size={16}
          className="text-text-tertiary"
        />
      </div>
    </Link>
  );
}

function ExpensesPage() {
  const [search, setSearch] = useState("");

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["global-expenses"],
    queryFn: getGlobalExpenses,
  });

  const expenses = data || [];

  const filteredExpenses = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    if (!searchTerm) return expenses;

    return expenses.filter((expense) => {
      return (
        expense.description?.toLowerCase().includes(searchTerm) ||
        expense.group_name?.toLowerCase().includes(searchTerm) ||
        expense.payer_name?.toLowerCase().includes(searchTerm)
      );
    });
  }, [expenses, search]);

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-text-secondary">
        Loading expenses...
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <p className="text-sm text-negative">
          {error.response?.data?.message ||
            "Unable to load expenses."}
        </p>

        <Button
          variant="secondary"
          className="mt-4"
          onClick={() => refetch()}
        >
          Try again
        </Button>
      </Card>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text-primary">
          Expenses
        </h1>

        <p className="text-sm text-text-secondary mt-1">
          All your recent expenses across groups.
        </p>
      </div>

      <div className="relative">
        <Search
          size={18}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary"
        />

        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search expenses, groups or people..."
          className="w-full bg-surface border border-border rounded-control pl-10 pr-4 py-3 text-sm text-text-primary placeholder:text-text-tertiary outline-none focus:border-accent"
        />
      </div>

      <Card
        title="Recent expenses"
        action={
          <span className="text-xs text-text-secondary">
            {filteredExpenses.length}{" "}
            {filteredExpenses.length === 1
              ? "expense"
              : "expenses"}
          </span>
        }
      >
        {filteredExpenses.length === 0 ? (
          <div className="py-10 text-center">
            <ReceiptText
              size={24}
              className="mx-auto text-text-tertiary"
            />

            <p className="text-sm font-medium text-text-primary mt-3">
              {search
                ? "No matching expenses found."
                : "No expenses yet."}
            </p>

            {search && (
              <button
                onClick={() => setSearch("")}
                className="text-sm text-accent mt-2 hover:underline"
              >
                Clear search
              </button>
            )}

            {!search && (
              <Link
                to="/groups"
                className="inline-flex items-center gap-1 text-sm text-accent mt-3 hover:underline"
              >
                View groups
                <ArrowRight size={14} />
              </Link>
            )}
          </div>
        ) : (
          <div>
            {filteredExpenses.map((expense) => (
              <ExpenseItem
                key={expense.id}
                expense={expense}
              />
            ))}
          </div>
        )}
      </Card>

      {expenses.length === 100 && (
        <p className="text-xs text-text-tertiary text-center">
          Showing the latest 100 expenses.
        </p>
      )}
    </div>
  );
}

export default ExpensesPage;