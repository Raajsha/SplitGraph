
function Badge({ children, variant = "neutral" }) {
  const variants = {
    neutral: "bg-surface-muted text-text-secondary",

    success: "bg-positive-light text-positive",

    danger: "bg-negative-light text-negative",

    accent: "bg-accent-light text-accent",
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium ${variants[variant]}`}
    >
      {children}
    </span>
  );
}

export default Badge;
