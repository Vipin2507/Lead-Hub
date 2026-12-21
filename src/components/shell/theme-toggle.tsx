"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const themes = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // The stored theme is only known in the browser. Wait one frame so the
    // server and the first client render stay identical.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydration gate
    setReady(true);
  }, []);

  return (
    <div className="flex items-center gap-phi-8">
      <span className="relative hidden size-5 text-text sm:block" aria-hidden="true">
        <Sun className="absolute size-4 transition-opacity duration-150 dark:opacity-0" />
        <Moon className="absolute size-4 opacity-0 transition-opacity duration-150 dark:opacity-100" />
      </span>
      <div
        className="flex rounded-control border border-border p-phi-4"
        role="group"
        aria-label="Color theme"
      >
        {themes.map((item) => {
          const active = ready && theme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`theme-${item.id}`}
              aria-pressed={active}
              suppressHydrationWarning
              onClick={() => setTheme(item.id)}
              className={cn(
                "rounded-control px-phi-8 py-phi-4 text-dense transition-colors duration-150",
                active
                  ? "bg-action text-on-action"
                  : "text-text-muted hover:bg-surface-hover hover:text-text",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
