
import {
  ArrowUpRight,
  ArrowDownLeft,
  Users,
  Plus,
  ArrowRight,
  ReceiptText,
} from "lucide-react";

import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";

// Temporary sample data.
// We will replace this with actual backend data later.

const summary = {
  youOwe: 2450,
  youAreOwed: 5200,
  activeGroups: 3,
};

const groups = [
  {
    id: 1,
    name: "Goa Trip",
    members: 5,
    balance: 1200,
    status: "owed",
  },
  {
    id: 2,
    name: "Flat Expenses",
    members: 3,
    balance: -850,
    status: "owe",
  },
  {
    id: 3,
    name: "Weekend Plans",
    members: 4,
    balance: 650,
    status: "owed",
  },
];

const activities = [
  {
    id: 1,
    title: "Hotel booking",
    group: "Goa Trip",
    person: "Rahul",
    amount: 4500,
    date: "Today",
    type: "expense",
  },
  {
    id: 2,
    title: "Dinner",
    group: "Weekend Plans",
    person: "You",
    amount: 1800,
    date: "Yesterday",
    type: "expense",
  },
  {
    id: 3,
    title: "Settlement received",
    group: "Flat Expenses",
    person: "Aarav",
    amount: 1200,
    date: "12 Dec",
    type: "settlement",
  },
];

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function SummaryCard({ title, amount, description, variant }) {
  const isPositive = variant === "positive";

  return (
    <Card>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-text-secondary">
          {title}
        </p>

        {isPositive ? (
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
          isPositive ? "text-positive" : "text-negative"
        }`}
      >
        {formatCurrency(amount)}
      </p>

      <p className="text-xs text-text-tertiary mt-2">
        {description}
      </p>
    </Card>
  );
}

function GroupItem({ group }) {
  const isOwed = group.status === "owed";

  return (
    <div className="flex items-center justify-between gap-4 py-4 border-b border-border last:border-0">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-text-primary truncate">
          {group.name}
        </h3>

        <p className="text-xs text-text-secondary mt-1 flex items-center gap-1.5">
          <Users size={13} />
          {group.members} members
        </p>
      </div>

      <div className="text-right shrink-0">
        <p
          className={`text-sm font-semibold ${
            isOwed ? "text-positive" : "text-negative"
          }`}
        >
          {formatCurrency(Math.abs(group.balance))}
        </p>

        <p className="text-xs text-text-tertiary mt-1">
          {isOwed ? "You are owed" : "You owe"}
        </p>
      </div>
    </div>
  );
}

function ActivityItem({ activity }) {
  const isSettlement = activity.type === "settlement";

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
        <p className="text-sm font-medium text-text-primary">
          {activity.title}
        </p>

        <p className="text-xs text-text-secondary mt-1">
          {activity.group} · {activity.person} · {activity.date}
        </p>
      </div>

      <p className="text-sm font-semibold text-text-primary shrink-0">
        {formatCurrency(activity.amount)}
      </p>
    </div>
  );
}

function DashboardPage() {
  return (
    <div className="max-w-6xl mx-auto space-y-8">

      {/* Page heading */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            Overview
          </h1>

          <p className="text-sm text-text-secondary mt-1">
            Here's a summary of your shared expenses.
          </p>
        </div>

        <Button>
          <Plus size={17} />
          Add expense
        </Button>
      </div>

      {/* Financial summary */}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-semibold text-text-primary">
            Your balances
          </h2>

          <p className="text-sm text-text-secondary mt-1">
            Across all your groups
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <SummaryCard
            title="You owe"
            amount={summary.youOwe}
            variant="negative"
          />

          <SummaryCard
            title="You are owed"
            amount={summary.youAreOwed}
            variant="positive"
          />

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
              {summary.activeGroups}
            </p>
          </Card>
        </div>
      </section>

      {/* Groups and activity */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Groups */}
        <section className="lg:col-span-2">
          <Card
            title="Your groups"
            action={
              <Button variant="ghost" size="small">
                View all
                <ArrowRight size={15} />
              </Button>
            }
          >
            <div>
              {groups.map((group) => (
                <GroupItem key={group.id} group={group} />
              ))}
            </div>
          </Card>
        </section>

        {/* Recent activity */}
        <section className="lg:col-span-3">
          <Card
            title="Recent activity"
            action={
              <Button variant="ghost" size="small">
                View all
                <ArrowRight size={15} />
              </Button>
            }
          >
            <div>
              {activities.map((activity) => (
                <ActivityItem
                  key={activity.id}
                  activity={activity}
                />
              ))}
            </div>
          </Card>
        </section>
      </div>

      {/* Settlement reminder */}
      <Card className="bg-surface-muted border-transparent">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="accent">Settlement</Badge>
            </div>

            <h2 className="text-base font-semibold text-text-primary mt-3">
              Keep your group balances up to date.
            </h2>

            <p className="text-sm text-text-secondary mt-1">
              Review outstanding balances and simplify payments between members.
            </p>
          </div>

          <Button variant="secondary">
            View settlements
            <ArrowRight size={16} />
          </Button>
        </div>
      </Card>

    </div>
  );
}

export default DashboardPage;
