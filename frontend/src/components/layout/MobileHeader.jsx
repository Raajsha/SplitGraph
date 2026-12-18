
import { useAuth } from "../../context/AuthContext";

function MobileHeader() {
  const { user, logout } = useAuth();

  const initials = (user?.name || "User")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="md:hidden h-16 px-5 bg-surface border-b border-border flex items-center justify-between">
      <span className="text-lg font-semibold tracking-tight text-text-primary">
        SplitGraph
      </span>

      <div
        title={user?.name || "User"}
        className="w-9 h-9 rounded-full bg-accent-light flex items-center justify-center"
      >
        <span className="text-sm font-semibold text-accent">
          {initials}
        </span>
      </div>
    </header>
  );
}

export default MobileHeader;
