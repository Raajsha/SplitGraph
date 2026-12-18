
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";

function RegisterPage() {
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleChange = (event) => {
    setFormData({
      ...formData,
      [event.target.name]: event.target.value,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (formData.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const { confirmPassword, ...registrationData } = formData;

      await register(registrationData);

      navigate("/", { replace: true });
    } catch (error) {
      setError(
        error.response?.data?.message ||
        "Unable to create your account. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">

        <div className="text-center mb-8">
          <h1 className="text-2xl font-semibold text-text-primary">
            SplitGraph
          </h1>

          <p className="text-sm text-text-secondary mt-2">
            Shared expenses, made simpler.
          </p>
        </div>

        <div className="bg-surface border border-border rounded-panel p-6 sm:p-8">
          <h2 className="text-xl font-semibold text-text-primary">
            Create your account
          </h2>

          <p className="text-sm text-text-secondary mt-2 mb-7">
            Get started with SplitGraph.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">

            <Input
              id="name"
              name="name"
              label="Full name"
              placeholder="Your name"
              value={formData.name}
              onChange={handleChange}
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
            />

            <Input
              id="email"
              name="email"
              label="Email address"
              type="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              required
              autoComplete="email"
            />

            <Input
              id="password"
              name="password"
              label="Password"
              type="password"
              placeholder="At least 8 characters"
              value={formData.password}
              onChange={handleChange}
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
            />

            <Input
              id="confirmPassword"
              name="confirmPassword"
              label="Confirm password"
              type="password"
              placeholder="Re-enter your password"
              value={formData.confirmPassword}
              onChange={handleChange}
              required
              autoComplete="new-password"
            />

            {error && (
              <p className="text-sm text-negative bg-negative-light rounded-control p-3">
                {error}
              </p>
            )}

            <Button
              type="submit"
              block
              disabled={submitting}
            >
              {submitting ? "Creating account..." : "Create account"}
            </Button>

          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-text-secondary">
              Already have an account?{" "}
              <Link
                to="/login"
                className="font-medium text-accent hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>

      </div>
    </main>
  );
}

export default RegisterPage;
