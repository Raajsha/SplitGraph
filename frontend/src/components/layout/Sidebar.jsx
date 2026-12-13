
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  ReceiptText,
  ArrowLeftRight,
  Settings,
  LogOut,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import Button from "../ui/Button";

const navigationItems = [
  { label: "Overview", path: "/", icon: LayoutDashboard },
  { label: "Groups", path: "/groups", icon: Users },
  { label: "Expenses", path: "/expenses", icon: ReceiptText },
  { label: "Settlements", path: "/settlements", icon: ArrowLeftRight },
];

function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const initials = (user?.name || "User")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <aside className="hidden md:flex flex-col w-64 min-h-screen bg-surface border-r border-border fixed left-0 top-0">
      <div className="h-20 px-7 flex items-center border-b border-border">
        <span className="text-xl font-semibold tracking-tight text-text-primary">
          SplitGraph
        </span>
      </div>

      <div className="flex-1 px-4 py-7">
        <p className="px-3 mb-3 text-xs font-medium uppercase tracking-wider text-text-tertiary">
          Workspace
        </p>

        <nav className="space-y-1">
          {navigationItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-control text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-accent-light text-accent"
                      : "text-text-secondary hover:bg-surface-muted hover:text-text-primary"
                  }`
                }
              >
                <Icon size={18} strokeWidth={1.8} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-border space-y-3">
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2.5 rounded-control text-sm font-medium transition-colors ${
              isActive
                ? "bg-accent-light text-accent"
                : "text-text-secondary hover:bg-surface-muted hover:text-text-primary"
            }`
          }
        >
          <Settings size={18} strokeWidth={1.8} />
          Settings
        </NavLink>

        <div className="flex items-center gap-3 px-2 pt-3 border-t border-border">
          <div className="w-9 h-9 rounded-full bg-accent-light flex items-center justify-center shrink-0">
            <span className="text-sm font-semibold text-accent">
              {initials}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-text-primary truncate">
              {user?.name || "User"}
            </p>
            <p className="text-xs text-text-secondary truncate">
              {user?.email || ""}
            </p>
          </div>

          <button
            onClick={handleLogout}
            title="Log out"
            aria-label="Log out"
            className="p-2 rounded-control text-text-secondary hover:bg-surface-muted hover:text-negative transition-colors"
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
