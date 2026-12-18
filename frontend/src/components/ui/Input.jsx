
function Input({
  label,
  error,
  helperText,
  id,
  className = "",
  ...props
}) {
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id}
          className="block text-sm font-medium text-text-primary mb-1.5"
        >
          {label}
        </label>
      )}

      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error ? `${id}-error` : helperText ? `${id}-helper` : undefined
        }
        className={`w-full px-3.5 py-2.5 text-sm text-text-primary bg-surface border rounded-control outline-none transition-colors placeholder:text-text-tertiary focus:border-accent focus:ring-2 focus:ring-accent/10 ${
          error ? "border-negative" : "border-border"
        } ${className}`}
        {...props}
      />

      {error && (
        <p id={`${id}-error`} className="text-xs text-negative mt-1.5">
          {error}
        </p>
      )}

      {!error && helperText && (
        <p id={`${id}-helper`} className="text-xs text-text-secondary mt-1.5">
          {helperText}
        </p>
      )}
    </div>
  );
}

export default Input;
