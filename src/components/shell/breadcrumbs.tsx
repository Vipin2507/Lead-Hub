"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { pageTitles } from "@/lib/navigation";

export function Breadcrumbs() {
  const pathname = usePathname();
  const crumbs =
    pathname === "/"
      ? [{ href: "/", label: "Overview" }]
      : pathname.startsWith("/leads/")
        ? [
            { href: "/", label: "Overview" },
            { href: "/leads", label: "Leads" },
            { href: pathname, label: pathname === "/leads/new" ? "Add lead" : "Lead" },
          ]
        : pathname.startsWith("/imports/")
          ? [
              { href: "/", label: "Overview" },
              { href: "/imports", label: "Import history" },
              { href: pathname, label: "Import" },
            ]
        : pathname.startsWith("/lists/")
          ? [
              { href: "/", label: "Overview" },
              { href: "/lists", label: "Lists" },
              { href: pathname, label: "List" },
            ]
        : pathname.startsWith("/admin/users/")
        ? [
            { href: "/", label: "Overview" },
            { href: "/admin", label: "Team" },
            { href: pathname, label: "User" },
          ]
        : [
            { href: "/", label: "Overview" },
            { href: pathname, label: pageTitles[pathname] ?? "Lead Hub" },
          ];

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-phi-8 text-dense text-text-muted">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={crumb.href} className="flex items-center gap-phi-8">
              {index > 0 ? <span aria-hidden="true">/</span> : null}
              {last ? (
                <span className="truncate text-text" aria-current="page">
                  {crumb.label}
                </span>
              ) : (
                <Link href={crumb.href} className="text-link hover:underline">
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
