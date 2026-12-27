
import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { ArrowLeft, Plus, Users, ReceiptText, Trash2 } from "lucide-react";

import { getGroupDetails, getGroupBalances, getGroupExpenses, addGroupMember, removeGroupMember, leaveGroup, deleteGroup} from "../../services/groupsApi.js";

import { useAuth } from "../../context/AuthContext.jsx";
import GroupSettlements from "./GroupSettlements.jsx";
import { useGroupSocket } from "../../hooks/useGroupSocket.js";

import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import Input from "../../components/ui/Input";

function formatCurrency(amountMinor, currency) {
  const amount = Number(amountMinor) / 100;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function GroupDetailsPage() {
  const { groupId } = useParams();
  useGroupSocket(groupId);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [showAddMember, setShowAddMember] = useState(false);
  const [email, setEmail] = useState("");
  const [memberError, setMemberError] = useState("");

  // Group information and members.
  const groupQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => getGroupDetails(groupId),
  });

  // Member balances.
  const balancesQuery = useQuery({
    queryKey: ["group-balances", groupId],
    queryFn: () => getGroupBalances(groupId),
  });

  // Expense history.
  const expensesQuery = useQuery({
    queryKey: ["group-expenses", groupId],
    queryFn: () => getGroupExpenses(groupId),
  });

  // Support either a direct group object or a wrapped group object.
  const groupResponse = groupQuery.data;
  const group = groupResponse?.group || groupResponse || {};

  const members =
    groupResponse?.members ||
    group.members ||
    [];

  const activeMembers = members.filter(
    (member) =>
      member.is_active ?? member.left_at == null
  );

  const balances = balancesQuery.data || [];
  const expenses = expensesQuery.data || [];

  const currentMember = activeMembers.find(
    (member) =>
      (member.user_id || member.id) === user?.id
  );

  const isAdmin = group.current_user_role === "admin";

  // Add member.
  const addMemberMutation = useMutation({
    mutationFn: () => addGroupMember(groupId, email.trim()),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["group", groupId],
      });

      setEmail("");
      setMemberError("");
      setShowAddMember(false);
    },

    onError: (error) => {
      setMemberError(
        error.response?.data?.message ||
        "Unable to add this member."
      );
    },
  });

  // Remove member.
  const removeMemberMutation = useMutation({
    mutationFn: (userId) =>
      removeGroupMember(groupId, userId),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["group", groupId],
      });

      queryClient.invalidateQueries({
        queryKey: ["group-balances", groupId],
      });
    },
  });

  const [groupActionError, setGroupActionError] = useState("");

  const leaveMutation = useMutation({
    mutationFn: () => leaveGroup(groupId),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["groups"],
      });

      navigate("/groups", { replace: true });
    },

    onError: (error) => {
      setGroupActionError(
        error.response?.data?.message ||
        "Unable to leave this group."
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteGroup(groupId),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["groups"],
      });

      navigate("/groups", { replace: true });
    },

    onError: (error) => {
      setGroupActionError(
        error.response?.data?.message ||
        "Unable to delete this group."
      );
    },
  });

  const handleLeaveGroup = () => {
    const confirmed = window.confirm(
      "Are you sure you want to leave this group? Your previous expenses and balances will remain in the group's financial history."
    );

    if (confirmed) {
      setGroupActionError("");
      leaveMutation.mutate();
    }
  };

  const handleDeleteGroup = () => {
    const confirmed = window.confirm(
      "Permanently delete this group and all its expenses, splits, and settlements? This action cannot be undone."
    );

    if (confirmed) {
      setGroupActionError("");
      deleteMutation.mutate();
    }
  };
  const handleAddMember = (event) => {
    event.preventDefault();
    setMemberError("");

    if (!email.trim()) {
      setMemberError("Please enter an email address.");
      return;
    }

    addMemberMutation.mutate();
  };

  const handleRemoveMember = (member) => {
    const memberId = member.user_id || member.id;

    if (!memberId) return;

    const confirmed = window.confirm(
      `Remove ${member.name} from this group?`
    );

    if (confirmed) {
      removeMemberMutation.mutate(memberId);
    }
  };

  if (groupQuery.isLoading) {
    return (
      <div className="py-16 text-center text-sm text-text-secondary">
        Loading group information...
      </div>
    );
  }

  if (groupQuery.isError) {
    return (
      <Card>
        <p className="text-sm text-negative">
          {groupQuery.error.response?.data?.message ||
            "Unable to load this group."}
        </p>

        <Link
          to="/groups"
          className="inline-block mt-4 text-sm text-accent"
        >
          Return to groups
        </Link>
      </Card>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-7">

      {/* Back navigation */}
      <Link
        to="/groups"
        className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft size={16} />
        Back to groups
      </Link>

      {/* Group heading */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            {group.name}
          </h1>

          <p className="text-sm text-text-secondary mt-2">
            {group.description || "No group description."}
          </p>

          <div className="flex items-center gap-3 mt-3">
            <Badge variant="accent">
              {group.base_currency || "INR"}
            </Badge>

            <span className="text-xs text-text-secondary">
              {activeMembers.length} active members
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
              onClick={() =>
                navigate(`/groups/${groupId}/expenses/new`)
              }
            >
              <Plus size={17} />
              Add expense
            </Button>

            <button
              type="button"
              onClick={handleLeaveGroup}
              disabled={leaveMutation.isPending || deleteMutation.isPending}
              className="px-3 py-2 text-sm border border-border rounded-control text-text-secondary hover:text-negative hover:border-negative transition-colors disabled:opacity-50"
            >
              {leaveMutation.isPending ? "Leaving..." : "Leave group"}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={handleDeleteGroup}
                disabled={leaveMutation.isPending || deleteMutation.isPending}
                className="px-3 py-2 text-sm border border-border rounded-control text-negative hover:border-negative transition-colors disabled:opacity-50"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete group"}
              </button>
            )}
          </div>
      </div>
      {groupActionError && (
        <p className="text-sm text-negative">
          {groupActionError}
        </p>
      )}

      {/* Members */}
      <Card
        title="Group members"
        action={
          isAdmin ? (
            <Button
              size="small"
              variant="secondary"
              onClick={() => setShowAddMember(!showAddMember)}
            >
              <Plus size={15} />
              Add member
            </Button>
          ) : null
        }
      >
        {showAddMember && isAdmin && (
          <form
            onSubmit={handleAddMember}
            className="mb-5 p-4 bg-surface-muted rounded-control space-y-3"
          >
            <Input
              id="memberEmail"
              label="Member email address"
              type="email"
              placeholder="person@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            {memberError && (
              <p className="text-sm text-negative">
                {memberError}
              </p>
            )}

            <div className="flex gap-2">
              <Button
                type="submit"
                size="small"
                disabled={addMemberMutation.isPending}
              >
                {addMemberMutation.isPending
                  ? "Adding..."
                  : "Add member"}
              </Button>

              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => {
                  setShowAddMember(false);
                  setMemberError("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {groupQuery.isLoading ? (
          <p className="text-sm text-text-secondary">
            Loading members...
          </p>
        ) : activeMembers.length === 0 ? (
          <p className="text-sm text-text-secondary py-5">
            No members found.
          </p>
        ) : (
          <div>
            {activeMembers.map((member) => {
              const memberId = member.user_id || member.id;
              const initials = (member.name || "User")
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={memberId}
                  className="flex items-center gap-3 py-3 border-b border-border last:border-0"
                >
                  <div className="w-10 h-10 rounded-full bg-accent-light flex items-center justify-center shrink-0">
                    <span className="text-sm font-semibold text-accent">
                      {initials}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-text-primary">
                      {member.name}
                      {memberId === user?.id ? " (You)" : ""}
                    </p>

                    <p className="text-xs text-text-secondary truncate">
                      {member.email}
                    </p>
                  </div>

                  <Badge
                    variant={member.role === "admin" ? "accent" : "neutral"}
                  >
                    {member.role || "member"}
                  </Badge>

                  {isAdmin &&
                    memberId !== user?.id &&
                    member.role !== "admin" && (
                      <button
                        type="button"
                        title="Remove member"
                        aria-label={`Remove ${member.name}`}
                        disabled={removeMemberMutation.isPending}
                        onClick={() => handleRemoveMember(member)}
                        className="p-2 text-text-tertiary hover:text-negative transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Balances */}
      <Card
        title="Member balances"
      >
        {balancesQuery.isLoading ? (
          <p className="text-sm text-text-secondary">
            Loading balances...
          </p>
        ) : balancesQuery.isError ? (
          <p className="text-sm text-negative">
            Unable to load balances.
          </p>
        ) : balances.length === 0 ? (
          <div className="py-8 text-center">
            <Users
              size={22}
              className="text-text-tertiary mx-auto mb-3"
            />

            <p className="text-sm text-text-secondary">
              Balances will appear after expenses are added.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {balances.map((balance) => {
              const net = BigInt(balance.net_balance_minor);

              return (
                <div
                  key={`${balance.user_id}-${balance.currency}`}
                  className="flex items-center justify-between gap-4 py-3 border-b border-border last:border-0"
                >
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {balance.name}
                      {balance.user_id === user?.id ? " (You)" : ""}
                    </p>

                    <p className="text-xs text-text-secondary mt-1">
                      {balance.currency}
                    </p>
                  </div>

                  <div className="text-right">
                    <p
                      className={`text-sm font-semibold ${
                        net > 0n
                          ? "text-positive"
                          : net < 0n
                            ? "text-negative"
                            : "text-text-secondary"
                      }`}
                    >
                      {formatCurrency(
                        balance.net_balance_minor,
                        balance.currency
                      )}
                    </p>

                    <p className="text-xs text-text-tertiary mt-1">
                      {net > 0n
                        ? "You are owed"
                        : net < 0n
                          ? "You owe"
                          : "Settled"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Settlements */}
      <GroupSettlements
        groupId={groupId}
        members={members}
        balances={balances}
      />
      
      {/* Expense history */}
      <Card
        title="Expense history"
      >
        {expensesQuery.isLoading ? (
          <p className="text-sm text-text-secondary">
            Loading expenses...
          </p>
        ) : expensesQuery.isError ? (
          <p className="text-sm text-negative">
            Unable to load expenses.
          </p>
        ) : expenses.length === 0 ? (
          <div className="py-8 text-center">
            <ReceiptText
              size={22}
              className="text-text-tertiary mx-auto mb-3"
            />

            <p className="text-sm text-text-secondary">
              No expenses have been recorded yet.
            </p>
          </div>
        ) : (
          <div>
            {expenses.map((expense) => (
              <button
                key={expense.id}
                type="button"
                onClick={() =>
                  navigate(
                    `/groups/${groupId}/expenses/${expense.id}`
                  )
                }
                className="w-full flex items-center justify-between gap-4 py-4 border-b border-border last:border-0 text-left hover:bg-surface-muted transition-colors rounded-control px-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate">
                    {expense.description}
                  </p>

                  <p className="text-xs text-text-secondary mt-1">
                    Paid by {expense.payer_name} · {expense.split_count} participants
                  </p>

                  <p className="text-xs text-text-tertiary mt-1">
                    {new Date(
                      expense.expense_date
                    ).toLocaleDateString("en-IN")}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-text-primary">
                    {formatCurrency(
                      expense.amount_minor,
                      expense.currency
                    )}
                  </p>

                  <span className="text-xs text-accent mt-1 block">
                    View details →
                  </span>
                </div>
              </button>
            ))}
          </div>
          )}
          </Card>

    </div>
  );
}

export default GroupDetailsPage;
