import {
  BarChart3,
  Download,
  GitCompare,
  LayoutDashboard,
  List,
  ScrollText,
  Shield,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AppRole } from "@/lib/auth/types";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  available: boolean;
  phase: string;
  adminOnly?: boolean;
};

export const navItems: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    icon: LayoutDashboard,
    available: true,
    phase: "1",
  },
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: BarChart3,
    available: true,
    phase: "7",
  },
  {
    href: "/leads",
    label: "Leads",
    icon: Users,
    available: true,
    phase: "2",
  },
  {
    href: "/import",
    label: "Import",
    icon: Upload,
    available: true,
    phase: "3",
  },
  {
    href: "/lists",
    label: "Lists",
    icon: List,
    available: true,
    phase: "4",
  },
  {
    href: "/duplicates",
    label: "Duplicates",
    icon: GitCompare,
    available: true,
    phase: "6",
  },
  {
    href: "/exports",
    label: "Exports",
    icon: Download,
    available: true,
    phase: "5",
  },
  {
    href: "/analytics",
    label: "Analytics",
    icon: BarChart3,
    available: true,
    phase: "7",
  },
  {
    href: "/admin",
    label: "Admin",
    icon: Shield,
    available: true,
    phase: "1",
    adminOnly: true,
  },
  {
    href: "/admin/templates",
    label: "Templates",
    icon: ScrollText,
    available: true,
    phase: "5",
    adminOnly: true,
  },
  {
    href: "/admin/suppression",
    label: "Suppression",
    icon: Shield,
    available: true,
    phase: "5",
  },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: Shield,
    available: true,
    phase: "5",
    adminOnly: true,
  },
  {
    href: "/admin/audit",
    label: "Audit",
    icon: ScrollText,
    available: true,
    phase: "7",
  },
];

export function navForRole(role: AppRole): NavItem[] {
  return navItems.filter((item) => !item.adminOnly || role === "ADMIN");
}

export const pageTitles: Record<string, string> = {
  "/": "Overview",
  "/dashboard": "Dashboard",
  "/analytics": "Analytics",
  "/showcase": "Design system",
  "/admin": "Team",
  "/leads": "Leads",
  "/leads/new": "Add lead",
  "/import": "Import",
  "/imports": "Import history",
  "/lists": "Lists",
  "/exports": "Exports",
  "/duplicates": "Duplicates",
  "/admin/templates": "Templates",
  "/admin/suppression": "Suppression",
  "/admin/settings": "Settings",
  "/admin/audit": "Audit",
  "/login": "Sign in",
  "/change-password": "Change password",
  "/profile": "Profile",
  "/forbidden": "No access",
};
