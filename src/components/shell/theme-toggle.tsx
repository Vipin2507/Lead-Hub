"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // The stored theme is only known in the browser. Wait one frame so the
    // server and the first client render stay identical.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydration gate
    setReady(true);
  }, []);

  const dark = ready && resolvedTheme === "dark";

  return (
    <button
      type="button"
      data-testid="theme-toggle"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      suppressHydrationWarning
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="grid size-10 place-items-center rounded-control text-text transition-colors duration-150 hover:bg-surface-hover"
    >
      {dark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
    </button>
  );
}
