
import { useQuery, useQueryClient, useMutation} from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { getExpenseDetails, deleteExpense} from "../../services/expensesApi.js";
import { formatLongDate } from "../../utils/formatDate.js";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";

function formatAmount(amountMinor, currency) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
  }).format(Number(amountMinor) / 100);
}

function ExpenseDetailsPage() {
  const { groupId, expenseId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    data: expense,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["expense-details", groupId, expenseId],
    queryFn: () => getExpenseDetails(groupId, expenseId),
    enabled: Boolean(groupId && expenseId),
  });

  const deleteMutation = useMutation({
  mutationFn: () => deleteExpense(groupId, expenseId),

  onSuccess: async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["group-expenses", groupId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["group-balances", groupId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["settlement-plan", groupId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["groups"],
      }),
      queryClient.invalidateQueries({
        queryKey: ["dashboard"],
      }),
    ]);

    navigate(`/groups/${groupId}`, { replace: true });
  },
});

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-text-secondary">
        Loading expense details...
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <p className="text-sm text-negative">
          {error.response?.data?.message ||
            "Unable to load expense details."}
        </p>
        <Button
          className="mt-4"
          variant="secondary"
          onClick={() => navigate(`/groups/${groupId}`)}
        >
          Back to group
        </Button>
      </Card>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-7">

      <div>
        <Button
          variant="secondary"
          onClick={() => navigate(`/groups/${groupId}`)}
        >
          <ArrowLeft size={16} />
          Back to group
        </Button>

        <div className="mt-6">
          <p className="text-sm text-text-secondary">
            Expense details
          </p>

          <h1 className="text-2xl font-semibold text-text-primary mt-1">
            {expense.description}
          </h1>
        </div>
      </div>

      <Card>
        <div className="space-y-5">

          <div>
            <p className="text-sm text-text-secondary">
              Total amount
            </p>

            <h2 className="text-3xl font-semibold text-text-primary mt-1">
              {formatAmount(
                expense.amount_minor,
                expense.currency
              )}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4 border-t border-border">

            <div>
              <p className="text-xs text-text-secondary">
                Paid by
              </p>

              <p className="text-sm font-medium text-text-primary mt-1">
                {expense.payer_name}
              </p>
            </div>

            <div>
              <p className="text-xs text-text-secondary">
                Expense date
              </p>

              <p className="text-sm font-medium text-text-primary mt-1">
                {formatLongDate(expense.expense_date)}
              </p>
            </div>

            <div>
              <p className="text-xs text-text-secondary">
                Category
              </p>

              <p className="text-sm font-medium text-text-primary mt-1">
                {expense.category || "Other"}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="Split breakdown"
      >
        <div className="divide-y divide-border">

          {expense.splits.map((split) => (
            <div
              key={split.user_id}
              className="flex items-center justify-between py-4"
            >
              <div>
                <p className="text-sm font-medium text-text-primary">
                  {split.name}
                </p>

                <p className="text-xs text-text-secondary mt-1">
                  Participant
                </p>
              </div>

              <p className="text-sm font-semibold text-text-primary">
                {formatAmount(
                  split.amount_minor,
                  expense.currency
                )}
              </p>
            </div>
          ))}

        </div>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button
          onClick={() =>
            navigate(`/groups/${groupId}/expenses/${expenseId}/edit`)
          }
        >
          Edit expense
        </Button>

        <Button
          variant="secondary"
          disabled={deleteMutation.isPending}
          onClick={() => {
            const confirmed = window.confirm(
              "Are you sure you want to delete this expense? This action cannot be undone."
            );

            if (confirmed) {
              deleteMutation.mutate();
            }
          }}
        >
          {deleteMutation.isPending ? "Deleting..." : "Delete"}
        </Button>
      </div>

    </div>
  );
}

export default ExpenseDetailsPage;
