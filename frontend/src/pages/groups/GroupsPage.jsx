
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Users, ArrowRight } from "lucide-react";

import { Link } from "react-router-dom";

import { getGroups, createGroup } from "../../services/groupsApi.js";

import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Badge from "../../components/ui/Badge";
import { formatDate } from "../../utils/formatDate.js";

function GroupsPage() {
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    baseCurrency: "INR",
  });

  const [formError, setFormError] = useState("");

  // Fetch groups.
  const {
    data: groups = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["groups"],
    queryFn: getGroups,
  });

  // Create group.
  const createMutation = useMutation({
    mutationFn: createGroup,

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["groups"],
      });

      setFormData({
        name: "",
        description: "",
        baseCurrency: "INR",
      });

      setFormError("");
      setShowForm(false);
    },

    onError: (error) => {
      setFormError(
        error.response?.data?.message ||
        "Unable to create group. Please try again."
      );
    },
  });

  const handleChange = (event) => {
    setFormData({
      ...formData,
      [event.target.name]: event.target.value,
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setFormError("");

    if (formData.name.trim().length < 2) {
      setFormError("Group name must contain at least 2 characters.");
      return;
    }

    createMutation.mutate({
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      baseCurrency: formData.baseCurrency,
    });
  };
  console.log("Groups returned by API:", groups);
  return (
    <div className="max-w-6xl mx-auto space-y-7">

      {/* Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            Your groups
          </h1>

          <p className="text-sm text-text-secondary mt-1">
            Manage shared expenses with the people around you.
          </p>
        </div>

        <Button onClick={() => setShowForm(!showForm)}>
          <Plus size={17} />
          Create group
        </Button>
      </div>

      {/* Create group form */}
      {showForm && (
        <Card
          title="Create a new group"
          description="Set up a space to manage shared expenses."
        >
          <form onSubmit={handleSubmit} className="space-y-5">

            <Input
              id="groupName"
              name="name"
              label="Group name"
              placeholder="e.g. Goa Trip"
              value={formData.name}
              onChange={handleChange}
              required
              minLength={2}
              maxLength={100}
            />

            <div>
              <label
                htmlFor="groupDescription"
                className="block text-sm font-medium text-text-primary mb-1.5"
              >
                Description
              </label>

              <textarea
                id="groupDescription"
                name="description"
                rows={3}
                maxLength={1000}
                placeholder="What is this group for? (Optional)"
                value={formData.description}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 text-sm text-text-primary bg-surface border border-border rounded-control outline-none resize-y focus:border-accent focus:ring-2 focus:ring-accent/10 placeholder:text-text-tertiary"
              />
            </div>

            <div>
              <label
                htmlFor="baseCurrency"
                className="block text-sm font-medium text-text-primary mb-1.5"
              >
                Base currency
              </label>

              <select
                id="baseCurrency"
                name="baseCurrency"
                value={formData.baseCurrency}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 text-sm text-text-primary bg-surface border border-border rounded-control outline-none focus:border-accent focus:ring-2 focus:ring-accent/10"
              >
                <option value="INR">INR - Indian Rupee</option>
                <option value="USD">USD - US Dollar</option>
                <option value="EUR">EUR - Euro</option>
                <option value="GBP">GBP - British Pound</option>
                <option value="AED">AED - UAE Dirham</option>
              </select>
            </div>

            {formError && (
              <p className="text-sm text-negative bg-negative-light rounded-control p-3">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <Button
                type="submit"
                disabled={createMutation.isPending}
              >
                {createMutation.isPending
                  ? "Creating..."
                  : "Create group"}
              </Button>

              <Button
                variant="secondary"
                onClick={() => {
                  setShowForm(false);
                  setFormError("");
                }}
              >
                Cancel
              </Button>
            </div>

          </form>
        </Card>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="py-16 text-center">
          <p className="text-sm text-text-secondary">
            Loading your groups...
          </p>
        </div>
      )}

      {/* Error state */}
      {isError && (
        <Card>
          <p className="text-sm text-negative">
            {error.response?.data?.message ||
              "Unable to load your groups. Please try again."}
          </p>
        </Card>
      )}

      {/* Empty state */}
      {!isLoading && !isError && groups.length === 0 && (
        <Card>
          <div className="py-12 text-center">
            <div className="w-12 h-12 rounded-full bg-surface-muted flex items-center justify-center mx-auto mb-4">
              <Users size={22} className="text-text-secondary" />
            </div>

            <h2 className="text-base font-semibold text-text-primary">
              No groups yet
            </h2>

            <p className="text-sm text-text-secondary mt-2 max-w-sm mx-auto">
              Create your first group to start tracking shared expenses.
            </p>

            <Button
              className="mt-5"
              onClick={() => setShowForm(true)}
            >
              <Plus size={16} />
              Create your first group
            </Button>
          </div>
        </Card>
      )}

      {/* Group list */}
      {!isLoading && !isError && groups.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-text-primary">
              All groups
            </h2>

            <span className="text-xs text-text-secondary">
              {groups.length} {groups.length === 1 ? "group" : "groups"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {groups.map((group) => (
              <Card key={group.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-text-primary truncate">
                      {group.name}
                    </h3>

                    <p className="text-xs text-text-secondary mt-1">
                      {group.base_currency} · Created{" "}
                      {formatDate(group.created_at)}
                    </p>
                  </div>

                  <Badge
                    variant={group.role === "admin" ? "accent" : "neutral"}
                  >
                    {group.role}
                  </Badge>
                </div>

                <p className="text-sm text-text-secondary mt-4 flex-1 line-clamp-2">
                  {group.description || "No description provided."}
                </p>

                <div className="pt-4 mt-4 border-t border-border">
                  <Link
                    to={`/groups/${group.id}`}
                    className="flex items-center justify-between text-sm font-medium text-accent hover:text-accent-hover"
                  >
                    View group
                    <ArrowRight size={16} />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

    </div>
  );
}

export default GroupsPage;
