
function Button({
  children,
  variant = "primary",
  size = "medium",
  type = "button",
  disabled = false,
  block = false,
  className = "",
  ...props
}) {
  const baseStyles =
    "inline-flex items-center justify-center font-medium rounded-control transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:cursor-not-allowed";

  const variants = {
    primary: "bg-accent text-white hover:bg-accent-hover",
    secondary: "bg-surface text-text-primary border border-border hover:bg-surface-muted",
    ghost: "bg-transparent text-text-secondary hover:bg-surface-muted hover:text-text-primary",
    danger: "bg-negative text-white hover:bg-negative/90",
  };

  const sizes = {
    small: "px-3 py-1.5 text-sm",
    medium: "px-4 py-2.5 text-sm",
    large: "px-5 py-3 text-base",
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${
        block ? "w-full" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export default Button;
