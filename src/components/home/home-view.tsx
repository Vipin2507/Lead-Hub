"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";

const actions = [
  { href: "/dashboard", label: "Open dashboard" },
  { href: "/leads", label: "Open leads" },
  { href: "/import", label: "Open import" },
  { href: "/lists", label: "Open lists" },
  { href: "/exports", label: "Open exports" },
  { href: "/analytics", label: "Open analytics" },
];

export function HomeView() {
  const reduced = useReducedMotion();
  const user = useCurrentUser();

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
      <div className="flex flex-col gap-phi-21">
        <header className="flex flex-col gap-phi-13">
          <p className="text-dense font-medium text-link">Optivexa Lead Hub</p>
          <h1 className="text-heading font-medium tracking-tight">Lead operations</h1>
          <p className="max-w-2xl text-text-muted">
            Signed in as {user.name}. Upload leads, assign ownership, export for outreach, and review
            who used each record.
          </p>
        </header>
        <div className="grid gap-phi-13">
          {[
            "Import a spreadsheet or add leads by hand.",
            "Filter unused leads, save a list, and export only eligible rows.",
            "Track ownership, contact history, and the audit log.",
          ].map((item, index) => (
            <motion.div
              key={item}
              initial={false}
              animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
              transition={{
                duration: reduced ? 0 : 0.35,
                delay: reduced ? 0 : index * 0.05,
                ease: "easeOut",
              }}
            >
              <Card>
                <CardBody className="pt-phi-21">
                  <p>{item}</p>
                </CardBody>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
      <aside className="flex flex-col gap-phi-13">
        <Card>
          <CardHeader>
            <CardTitle>Start here</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-13">
            <p className="text-text-muted">Import leads, then work the unused records from the dashboard.</p>
            <div className="flex flex-wrap gap-phi-8">
              {actions.map((action, index) => (
                <Button key={action.href} asChild variant={index === 0 ? "primary" : "secondary"}>
                  <Link href={action.href}>{action.label}</Link>
                </Button>
              ))}
              {user.role === "ADMIN" ? (
                <Button asChild variant="secondary">
                  <Link href="/admin">Open team</Link>
                </Button>
              ) : null}
            </div>
          </CardBody>
        </Card>
      </aside>
    </div>
  );
}
