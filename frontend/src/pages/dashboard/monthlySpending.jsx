import { getDashboardSpending, getDashboardSpendingYears } from "../../services/dashboardApi";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Card from "../../components/ui/Card";
import formatCurrency from "../../utils/formatCurrency";
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function MonthlySpending() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const currentMonthKey =
    `${currentYear}-${String(currentMonth).padStart(2, "0")}`;

  const [selectedYear, setSelectedYear] = useState(currentYear);

  const [selectionMode, setSelectionMode] = useState("individual");

  const [draftMonths, setDraftMonths] = useState([currentMonth]);

  const [rangeStart, setRangeStart] = useState(currentMonth);
  const [rangeEnd, setRangeEnd] = useState(currentMonth);

  // Automatically fetch the current month when the dashboard opens.
  const [appliedMonths, setAppliedMonths] = useState([
    currentMonthKey,
  ]);

  const yearsQuery = useQuery({
    queryKey: ["dashboard-spending-years"],
    queryFn: getDashboardSpendingYears,
    staleTime: 5 * 60 * 1000,
  });

  const availableYears = yearsQuery.data?.years || [];

  // Always include the current year, even if it has no spending yet.
  const yearOptions = [
    ...new Set([currentYear, ...availableYears]),
  ].sort((a, b) => b - a);

  const spendingQuery = useQuery({
    queryKey: ["dashboard-spending", appliedMonths],
    queryFn: () => getDashboardSpending(appliedMonths),
    enabled: appliedMonths.length > 0,
    staleTime: 60 * 1000,
  });

  const toggleMonth = (month) => {
    setDraftMonths((previous) =>
      previous.includes(month)
        ? previous.filter((item) => item !== month)
        : [...previous, month].sort((a, b) => a - b)
    );
  };

  const selectAllMonths = () => {
    setDraftMonths(
      Array.from({ length: 12 }, (_, index) => index + 1)
    );
  };

  const applyFilters = () => {
    let selectedMonths;

    if (selectionMode === "individual") {
      selectedMonths = [...draftMonths].sort(
        (a, b) => a - b
      );
    } else {
      selectedMonths = Array.from(
        { length: rangeEnd - rangeStart + 1 },
        (_, index) => rangeStart + index
      );
    }

    if (selectedMonths.length === 0) return;

    const months = selectedMonths.map(
      (month) =>
        `${selectedYear}-${String(month).padStart(2, "0")}`
    );

    setAppliedMonths(months);
  };

  const spending = spendingQuery.data || [];

  const currencyGroups = spending.reduce((groups, item) => {
    const currency = item.currency.trim();

    if (!groups[currency]) {
      groups[currency] = [];
    }

    groups[currency].push(item);

    return groups;
  }, {});

  const currencies = Object.keys(currencyGroups);

  const selectedMonthLabels = appliedMonths.map((month) => {
    const monthNumber = Number(month.slice(5, 7));
    return MONTHS[monthNumber - 1].slice(0, 3);
  });

  const appliedYear = appliedMonths[0]?.slice(0, 4);

  return (
    <Card title="Monthly spending">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="flex-1">
            <label className="block text-xs font-medium text-text-secondary mb-2">
              Year
            </label>

            <select
              value={selectedYear}
              onChange={(event) =>
                setSelectedYear(Number(event.target.value))
              }
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent"
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <div className="flex rounded-lg border border-border p-1">
            <button
              type="button"
              onClick={() => setSelectionMode("individual")}
              className={`flex-1 rounded-md text-xs font-small transition-colors ${
                selectionMode === "individual"
                  ? "bg-accent text-white"
                  : "text-text-secondary hover:bg-surface-muted"
              }`}
            >
              Individual
            </button>

            <button
              type="button"
              onClick={() => setSelectionMode("range")}
              className={`flex-1 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                selectionMode === "range"
                  ? "bg-accent text-white"
                  : "text-text-secondary hover:bg-surface-muted"
              }`}
            >
              Month range
            </button>
          </div>
        </div>

        {selectionMode === "individual" ? (
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-text-primary">
                Select months
              </p>

              <button
                type="button"
                onClick={selectAllMonths}
                className="text-xs font-medium text-accent hover:underline"
              >
                Select all
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {MONTHS.map((month, index) => {
                const monthNumber = index + 1;
                const selected = draftMonths.includes(monthNumber);

                return (
                  <button
                    key={month}
                    type="button"
                    onClick={() => toggleMonth(monthNumber)}
                    className={`rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                      selected
                        ? "border-accent bg-accent/10 text-accent font-medium"
                        : "border-border text-text-secondary hover:bg-surface-muted"
                    }`}
                  >
                    {month.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm font-medium text-text-primary mb-3">
              Choose month range
            </p>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-text-secondary mb-2">
                  From
                </label>

                <select
                  value={rangeStart}
                  onChange={(event) =>
                    setRangeStart(Number(event.target.value))
                  }
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent"
                >
                  {MONTHS.map((month, index) => (
                    <option
                      key={month}
                      value={index + 1}
                      disabled={index + 1 > rangeEnd}
                    >
                      {month}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-text-secondary mb-2">
                  To
                </label>

                <select
                  value={rangeEnd}
                  onChange={(event) =>
                    setRangeEnd(Number(event.target.value))
                  }
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent"
                >
                  {MONTHS.map((month, index) => (
                    <option
                      key={month}
                      value={index + 1}
                      disabled={index + 1 < rangeStart}
                    >
                      {month}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-text-secondary">
            {selectionMode === "individual"
              ? `${draftMonths.length} month(s) selected`
              : `${MONTHS[rangeStart - 1]} – ${MONTHS[rangeEnd - 1]}`}
          </p>

          <button
            type="button"
            onClick={applyFilters}
            disabled={
              selectionMode === "individual" &&
              draftMonths.length === 0
            }
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Apply filters
          </button>
        </div>
      </div>

      <div className="mt-7">
        {spendingQuery.isFetching && (
          <p className="text-sm text-text-secondary py-6 text-center">
            Loading spending data...
          </p>
        )}

        {spendingQuery.isError && (
          <p className="text-sm text-negative py-6 text-center">
            Unable to load spending data. Please try again.
          </p>
        )}

        {spendingQuery.isSuccess && !spendingQuery.isFetching && (
          <div className="space-y-8">
            <p className="text-xs text-text-secondary">
              Showing {selectedMonthLabels.join(", ")} {appliedYear}
            </p>

            {currencies.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-text-secondary">
                  No spending found for the selected period.
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                {currencies.map((currency) => {
                  const currencyData = currencyGroups[currency];

                  const spendingByMonth = new Map(
                    currencyData.map((item) => [
                      item.month,
                      Number(item.amount_minor),
                    ])
                  );

                  const values = appliedMonths.map(
                    (month) => spendingByMonth.get(month) || 0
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

                      <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-12 gap-2 sm:gap-3">
                        {appliedMonths.map((month, index) => {
                          const amount = values[index];
                          const monthNumber = Number(
                            month.slice(5, 7)
                          );

                          const height =
                            maximum > 0
                              ? (amount / maximum) * 100
                              : 0;

                          return (
                            <div
                              key={month}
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
                                    minHeight:
                                      amount > 0 ? "4px" : "0px",
                                  }}
                                />
                              </div>

                              <p className="text-xs text-text-tertiary mt-2">
                                {MONTHS[monthNumber - 1].slice(0, 3)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

export default MonthlySpending;