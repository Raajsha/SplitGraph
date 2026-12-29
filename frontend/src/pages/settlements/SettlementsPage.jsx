
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowDownLeft,
  Clock3,
} from "lucide-react";

import {
  getGlobalSettlements,
} from "../../services/settlementsApi.js";

import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";

function formatCurrency(amountMinor, currency) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency.trim(),
    maximumFractionDigits: 2,
  }).format(Number(amountMinor) / 100);
}

function formatDate(value) {
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function SettlementPlanItem({ item }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 border-b border-border last:border-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-primary">
          {item.from_name}
          <span className="mx-1 text-text-secondary">pays</span>
          {item.to_name}
        </p>

        <Link
          to={`/groups/${item.group_id}`}
          className="inline-flex items-center gap-1 text-xs text-accent mt-1 hover:underline"
        >
          {item.group_name}
          <ArrowRight size={12} />
        </Link>
      </div>

      <p className="text-sm font-semibold text-text-primary shrink-0">
        {formatCurrency(item.amount_minor, item.currency)}
      </p>
    </div>
  );
}

function SettlementHistoryItem({ item }) {
  return (
    <div className="flex items-start gap-3 py-4 border-b border-border last:border-0">
      <div className="w-10 h-10 rounded-full bg-positive-light flex items-center justify-center shrink-0">
        <ArrowDownLeft
          size={18}
          className="text-positive"
        />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary">
          {item.from_name}
          <span className="mx-1 text-text-secondary">paid</span>
          {item.to_name}
        </p>

        <Link
          to={`/groups/${item.group_id}`}
          className="inline-flex items-center gap-1 text-xs text-accent mt-1 hover:underline"
        >
          {item.group_name}
          <ArrowRight size={12} />
        </Link>

        <p className="text-xs text-text-tertiary mt-1">
          Recorded by {item.created_by_name} ·{" "}
          {formatDate(item.settled_at)}
        </p>
      </div>

      <p className="text-sm font-semibold text-text-primary shrink-0">
        {formatCurrency(item.amount_minor, item.currency)}
      </p>
    </div>
  );
}

function SettlementsPage() {
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["global-settlements"],
    queryFn: getGlobalSettlements,
  });

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-text-secondary">
        Loading settlements...
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <p className="text-sm text-negative">
          {error.response?.data?.message ||
            "Unable to load settlements."}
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

  const plans = data?.plans || [];
  const history = data?.history || [];
  const groups = data?.groups || [];

  const plansByGroup = plans.reduce((result, item) => {
    if (!result[item.group_id]) {
      result[item.group_id] = {
        groupName: item.group_name,
        items: [],
      };
    }

    result[item.group_id].items.push(item);
    return result;
  }, {});

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-text-primary">
          Settlements
        </h1>

        <p className="text-sm text-text-secondary mt-1">
          Outstanding payments and completed settlements across your groups.
        </p>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-text-primary">
            Outstanding payments
          </h2>

          <span className="text-xs text-text-secondary">
            {plans.length} suggested{" "}
            {plans.length === 1 ? "payment" : "payments"}
          </span>
        </div>

        {plans.length === 0 ? (
          <Card>
            <div className="py-5 text-center">
              <p className="text-sm font-medium text-text-primary">
                Everyone is settled up.
              </p>

              <p className="text-sm text-text-secondary mt-1">
                There are no outstanding payments across your active groups.
              </p>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {Object.entries(plansByGroup).map(([groupId, group]) => (
              <Card
                key={groupId}
                title={group.groupName}
                action={
                  <Link
                    to={`/groups/${groupId}`}
                    className="text-sm font-medium text-accent hover:underline"
                  >
                    Open group
                  </Link>
                }
              >
                {group.items.map((item) => (
                  <SettlementPlanItem
                    key={`${item.from_user_id}-${item.to_user_id}-${item.currency}`}
                    item={item}
                  />
                ))}
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <Card
          title="Payment history"
          action={
            <span className="text-xs text-text-secondary">
              Latest 100 payments
            </span>
          }
        >
          {history.length === 0 ? (
            <div className="py-8 text-center">
              <Clock3
                size={22}
                className="mx-auto text-text-tertiary"
              />

              <p className="text-sm font-medium text-text-primary mt-3">
                No payments recorded yet.
              </p>

              <p className="text-xs text-text-secondary mt-1">
                Completed group settlements will appear here.
              </p>
            </div>
          ) : (
            <div>
              {history.map((item) => (
                <SettlementHistoryItem
                  key={item.id}
                  item={item}
                />
              ))}
            </div>
          )}
        </Card>
      </section>

      {groups.length === 0 && (
        <Card>
          <p className="text-sm text-text-secondary">
            Join or create a group to start tracking shared payments.
          </p>

          <Link to="/groups" className="inline-block mt-3">
            <Button>
              View groups
            </Button>
          </Link>
        </Card>
      )}
    </div>
  );
}

export default SettlementsPage;
