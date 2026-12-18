
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";

function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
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
    setSubmitting(true);

    try {
      await login(formData);
      navigate("/", { replace: true });
    } catch (error) {
      setError(
        error.response?.data?.message ||
        "Unable to log in. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="bg-surface border border-border rounded-panel p-6 sm:p-8">
            <div className="text-center mb-8">
            <h1 className="text-2xl font-semibold text-text-primary">
                SplitGraph
            </h1>
            </div>
          <h2 className="text-xl font-semibold text-text-primary">
            Welcome back
          </h2>

          <p className="text-sm text-text-secondary mt-2 mb-7">
            Sign in to continue to your account.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">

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
              placeholder="Enter your password"
              value={formData.password}
              onChange={handleChange}
              required
              autoComplete="current-password"
            />

            {error && (
              <p className="text-sm text-negative bg-negative-light rounded-control p-3">
                {error}
              </p>
            )}
            <div className="flex items-center justify-center">
                <Button
                className = ''
                type="submit"
                block
                disabled={submitting}
                >
                {submitting ? "Signing in..." : "Sign in"}
                </Button>
            </div>

          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-text-secondary">
              Don't have an account?{" "}
              <Link
                to="/register"
                className="font-medium text-accent hover:underline"
              >
                Create one
              </Link>
            </p>
          </div>
        </div>

      </div>
    </main>
  );
}

export default LoginPage;
