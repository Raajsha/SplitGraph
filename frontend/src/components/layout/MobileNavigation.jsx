
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  ReceiptText,
  ArrowLeftRight,
} from "lucide-react";

const navigationItems = [
  {
    label: "Home",
    path: "/",
    icon: LayoutDashboard,
  },
  {
    label: "Groups",
    path: "/groups",
    icon: Users,
  },
  {
    label: "Expenses",
    path: "/expenses",
    icon: ReceiptText,
  },
  {
    label: "Settle",
    path: "/settlements",
    icon: ArrowLeftRight,
  },
];

function MobileNavigation() {
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface border-t border-border">
      <div className="grid grid-cols-4 h-16">
        {navigationItems.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-xs transition-colors ${
                  isActive
                    ? "text-accent font-semibold"
                    : "text-text-tertiary"
                }`
              }
            >
              <Icon size={20} strokeWidth={1.8} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

export default MobileNavigation;
