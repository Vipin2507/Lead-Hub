"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export function PageEnter({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      data-testid="page-enter"
      initial={false}
      animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
      transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
