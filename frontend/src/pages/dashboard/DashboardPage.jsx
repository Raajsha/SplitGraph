
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, Users, ReceiptText, ArrowRight, Plus } from "lucide-react";

import { getDashboardData } from "../../services/dashboardApi.js";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import formatCurrency from "../../utils/formatCurrency.js";
import { formatRelativeDate } from "../../utils/formatDate.js";

function SummaryCard({ title, amount, currency, positive }) {
  return (
    <Card>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-text-secondary">
          {title}
        </p>

        {positive ? (
          <ArrowDownLeft
            size={19}
            className="text-positive"
            strokeWidth={1.8}
          />
        ) : (
          <ArrowUpRight
            size={19}
            className="text-negative"
            strokeWidth={1.8}
          />
        )}
      </div>

      <p
        className={`text-2xl font-semibold mt-4 ${
          positive ? "text-positive" : "text-negative"
        }`}
      >
        {formatCurrency(amount, currency)}
      </p>
    </Card>
  );
}

function GroupBalance({ group }) {
  const balance = BigInt(group.net_balance_minor);
  const isOwed = balance > 0n;
  const isSettled = balance === 0n;

  return (
    <div className="flex items-center justify-between gap-4 py-4 border-b border-border last:border-0">
      <div className="min-w-0">
        <Link
          to={`/groups/${group.group_id}`}
          className="text-sm font-medium text-text-primary hover:text-accent truncate block"
        >
          {group.group_name}
        </Link>

        <p className="text-xs text-text-secondary mt-1">
          {group.member_count} active{" "}
          {group.member_count === 1 ? "member" : "members"}
        </p>
      </div>

      <div className="text-right shrink-0">
        <p
          className={`text-sm font-semibold ${
            isSettled
              ? "text-text-secondary"
              : isOwed
                ? "text-positive"
                : "text-negative"
          }`}
        >
          {formatCurrency(
            (balance < 0n ? -balance : balance).toString(),
            group.currency.trim()
          )}
        </p>

        <p className="text-xs text-text-tertiary mt-1">
          {isSettled
            ? "Settled"
            : isOwed
              ? "You are owed"
              : "You owe"}
        </p>
      </div>
    </div>
  );
}

function CategorySpending({ spending }) {
  const currencyGroups = spending.reduce((groups, item) => {
    const currency = item.currency.trim();

    if (!groups[currency]) {
      groups[currency] = [];
    }

    groups[currency].push(item);

    return groups;
  }, {});

  const currencies = Object.keys(currencyGroups);

  if (currencies.length === 0) {
    return (
      <Card title="Spending by category">
        <div className="py-8 text-center">
          <ReceiptText
            size={24}
            className="mx-auto text-text-tertiary"
          />

          <p className="text-sm text-text-secondary mt-3">
            Your category spending will appear here once you add expenses.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Spending by category">
      <div className="space-y-6">
        {currencies.map((currency) => {
          const items = currencyGroups[currency];

          const total = items.reduce(
            (sum, item) => sum + Number(item.amount_minor),
            0
          );

          return (
            <div key={currency}>
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-tertiary">
                  {currency}
                </p>

                <p className="text-sm font-semibold text-text-primary">
                  {formatCurrency(total, currency)}
                </p>
              </div>

              <div className="space-y-5">
                {items.map((item) => {
                  const amount = Number(item.amount_minor);

                  const percentage =
                    total > 0 ? (amount / total) * 100 : 0;

                  return (
                    <div key={`${currency}-${item.category}`}>
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <p className="text-sm font-medium text-text-primary">
                          {item.category}
                        </p>

                        <div className="text-right shrink-0">
                          <p className="text-sm font-medium text-text-primary">
                            {formatCurrency(amount, currency)}
                          </p>

                          <p className="text-xs text-text-tertiary mt-1">
                            {percentage.toFixed(1)}%
                          </p>
                        </div>
                      </div>

                      <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent transition-all duration-300"
                          style={{
                            width: `${percentage}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function MonthlySpending({ spending }) {
  const currencyGroups = spending.reduce((groups, item) => {
    const currency = item.currency.trim();

    if (!groups[currency]) {
      groups[currency] = [];
    }

    groups[currency].push(item);

    return groups;
  }, {});

  const currencies = Object.keys(currencyGroups);

  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));

    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
    ].join("-");

    return {
      key,
      label: date.toLocaleDateString("en-IN", {
        month: "short",
      }),
    };
  });

  if (currencies.length === 0) {
    return (
      <Card title="Monthly spending">
        <div className="py-8 text-center">
          <p className="text-sm text-text-secondary">
            Your monthly spending will appear here once you add expenses.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Monthly spending">
      <div className="space-y-8">
        {currencies.map((currency) => {
          const monthlyData = currencyGroups[currency];

          const spendingByMonth = new Map(
            monthlyData.map((item) => [
              item.month,
              Number(item.amount_minor),
            ])
          );

          const values = months.map(
            (month) => spendingByMonth.get(month.key) || 0
          );

          const maximum = Math.max(...values, 0);

          const total = values.reduce(
            (sum, amount) => sum + amount,
            0
          );

          return (
            <div key={currency}>
              <div className="flex items-center justify-between mb-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-tertiary">
                  {currency}
                </p>

                <p className="text-sm font-semibold text-text-primary">
                  {formatCurrency(total, currency)}
                </p>
              </div>

              <div className="grid grid-cols-6 gap-2 sm:gap-4">
                {months.map((month, index) => {
                  const amount = values[index];

                  const height =
                    maximum > 0 ? (amount / maximum) * 100 : 0;

                  return (
                    <div
                      key={month.key}
                      className="min-w-0 flex flex-col items-center"
                    >
                      <p className="text-xs text-text-secondary mb-2 text-center">
                        {formatCurrency(amount, currency)}
                      </p>

                      <div className="w-full h-28 flex items-end justify-center">
                        <div
                          className="w-full max-w-10 rounded-t-md bg-accent transition-all duration-300"
                          style={{
                            height: `${height}%`,
                            minHeight: amount > 0 ? "4px" : "0px",
                          }}
                        />
                      </div>

                      <p className="text-xs text-text-tertiary mt-2">
                        {month.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function ActivityItem({ activity }) {
  const isSettlement = activity.type === "settlement";

  const description = isSettlement
    ? `${activity.from_name} paid ${activity.to_name}`
    : `Paid by ${activity.actor_name}`;

  return (
    <div className="flex items-center gap-3 py-4 border-b border-border last:border-0">
      <div
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
          isSettlement ? "bg-positive-light" : "bg-surface-muted"
        }`}
      >
        {isSettlement ? (
          <ArrowDownLeft size={18} className="text-positive" />
        ) : (
          <ReceiptText size={18} className="text-text-secondary" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary truncate">
          {activity.title}
        </p>

        <p className="text-xs text-text-secondary mt-1 truncate">
          {activity.group_name} · {description} ·{" "}
          {formatRelativeDate(activity.occurred_at)}
        </p>

        {!isSettlement && (
          <p className="text-xs text-accent mt-1">
            {activity.category || "Other"}
          </p>
        )}
      </div>

      <p className="text-sm font-semibold text-text-primary shrink-0">
        {formatCurrency(
          activity.amount_minor,
          activity.currency.trim()
        )}
      </p>
    </div>
  );
}

function DashboardPage() {
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["dashboard"],
    queryFn: getDashboardData,
  });

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-text-secondary">
        Loading your overview...
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <p className="text-sm text-negative">
          {error.response?.data?.message ||
            "Unable to load your dashboard."}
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

  const summary = data?.summary || [];
  const groups = data?.groups || [];
  const activities = data?.activities || [];
  const categorySpending = data?.category_spending || [];
  const monthlySpending = data?.monthly_spending || [];

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            Overview
          </h1>

          <p className="text-sm text-text-secondary mt-1">
            Your shared expenses at a glance.
          </p>
        </div>

        <Link to="/groups">
          <Button>
            <Plus size={17} />
            Create or view groups
          </Button>
        </Link>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-text-primary">
            Your balances
          </h2>

          <span className="text-xs text-text-secondary">
            Across all active groups
          </span>
        </div>

        {summary.length === 0 ? (
          <Card>
            <p className="text-sm text-text-secondary">
              Your balances will appear here once you start adding expenses.
            </p>
          </Card>
        ) : (
          <div className="space-y-5">
            {summary.map((item) => (
              <div key={item.currency} className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-tertiary">
                  {item.currency}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SummaryCard
                    title="You owe"
                    amount={item.you_owe_minor}
                    currency={item.currency}
                    positive={false}
                  />

                  <SummaryCard
                    title="You are owed"
                    amount={item.you_are_owed_minor}
                    currency={item.currency}
                    positive
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-text-secondary">
              Active groups
            </p>

            <Users
              size={19}
              className="text-text-secondary"
              strokeWidth={1.8}
            />
          </div>

          <p className="text-2xl font-semibold text-text-primary mt-4">
            {data?.active_group_count || 0}
          </p>
        </Card>
      </section>

      <CategorySpending spending={categorySpending} />

      <MonthlySpending spending={monthlySpending} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section>
          <Card
            title="Group balances"
            action={
              <Link
                to="/groups"
                className="text-sm text-accent font-medium flex items-center gap-1"
              >
                View all
                <ArrowRight size={15} />
              </Link>
            }
          >
            {groups.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-text-secondary">
                  You are not part of any groups yet.
                </p>

                <Link
                  to="/groups"
                  className="inline-block mt-3 text-sm font-medium text-accent"
                >
                  Create your first group
                </Link>
              </div>
            ) : (
              <div>
                {groups.map((group) => (
                  <GroupBalance
                    key={`${group.group_id}-${group.currency}`}
                    group={group}
                  />
                ))}
              </div>
            )}
          </Card>
        </section>

        <section>
          <Card title="Recent activity">
            {activities.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-text-secondary">
                  Expenses and settlements will appear here.
                </p>
              </div>
            ) : (
              <div>
                {activities.map((activity) => (
                  <ActivityItem
                    key={`${activity.type}-${activity.id}`}
                    activity={activity}
                  />
                ))}
              </div>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}

export default DashboardPage;
