
function Card({
  children,
  title,
  description,
  action,
  className = "",
}) {
  return (
    <section
      className={`bg-surface border border-border rounded-card p-5 ${className}`}
    >
      {(title || description || action) && (
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            {title && (
              <h2 className="text-base font-semibold text-text-primary">
                {title}
              </h2>
            )}

            {description && (
              <p className="text-sm text-text-secondary mt-1">
                {description}
              </p>
            )}
          </div>

          {action && <div>{action}</div>}
        </div>
      )}

      {children}
    </section>
  );
}

export default Card;
