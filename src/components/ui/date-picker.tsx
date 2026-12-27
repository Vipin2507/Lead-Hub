"use client";

import { CalendarDays } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import {
  calendarDays,
  formatDayLabel,
  monthLabels,
  parseDayKey,
  shiftMonth,
  todayKey,
  weekdayLabels,
  yearOptions,
} from "@/lib/dates/calendar";
import { cn } from "@/lib/utils";

type DatePickerProps = {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  "aria-label"?: string;
};

type PanelPosition = {
  top: number;
  left: number;
};

function initialMonth(value: string): { year: number; monthIndex: number } {
  const parsed = parseDayKey(value);
  if (parsed) {
    return { year: parsed.year, monthIndex: parsed.monthIndex };
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

export function DatePicker({
  value,
  defaultValue = "",
  onChange,
  name,
  id,
  placeholder = "Select date",
  disabled = false,
  compact = false,
  className,
  "aria-label": ariaLabel,
}: DatePickerProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const dialogId = `${triggerId}-dialog`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const selected = value ?? uncontrolled;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(selected || todayKey());
  const [visible, setVisible] = useState(() => initialMonth(selected));
  const [position, setPosition] = useState<PanelPosition>({ top: 0, left: 0 });
  const days = calendarDays(visible.year, visible.monthIndex);
  const today = todayKey();

  function commit(next: string) {
    if (value === undefined) {
      setUncontrolled(next);
    }
    onChange?.(next);
  }

  function placePanel() {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const width = 320;
    const height = 420;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const below = rect.bottom + 8;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 8) : below;
    setPosition({ top, left });
  }

  function openPanel() {
    if (disabled) {
      return;
    }
    const next = selected || todayKey();
    setDraft(next);
    setVisible(initialMonth(next));
    placePanel();
    setOpen(true);
  }

  function closePanel() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closePanel();
      }
    }

    function onReposition() {
      placePanel();
    }

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  const panel =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            id={dialogId}
            role="dialog"
            aria-modal="true"
            aria-label="Select Date"
            className="fixed z-50 w-[min(320px,calc(100vw-16px))] rounded-control border border-border bg-surface-raised p-phi-13 shadow-none"
            style={{ top: position.top, left: position.left }}
          >
            <div className="mb-phi-13 flex items-start justify-between gap-phi-8">
              <div>
                <p className="text-body font-medium text-text">Select Date</p>
                <div className="mt-phi-8 flex flex-wrap gap-phi-8">
                  <label className="sr-only" htmlFor={`${triggerId}-month`}>
                    Month
                  </label>
                  <select
                    id={`${triggerId}-month`}
                    className="h-8 rounded-control border border-border bg-surface px-phi-8 text-dense text-text"
                    value={visible.monthIndex}
                    onChange={(event) =>
                      setVisible((current) => ({ ...current, monthIndex: Number(event.target.value) }))
                    }
                  >
                    {monthLabels.map((label, index) => (
                      <option key={label} value={index}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor={`${triggerId}-year`}>
                    Year
                  </label>
                  <select
                    id={`${triggerId}-year`}
                    className="h-8 rounded-control border border-border bg-surface px-phi-8 text-dense text-text"
                    value={visible.year}
                    onChange={(event) =>
                      setVisible((current) => ({ ...current, year: Number(event.target.value) }))
                    }
                  >
                    {yearOptions(visible.year).map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <span className="grid size-10 place-items-center rounded-control bg-action text-on-action">
                <CalendarDays className="size-5" aria-hidden="true" />
              </span>
            </div>

            <div className="grid grid-cols-7 gap-phi-4 text-center text-dense">
              {weekdayLabels.map((label, index) => (
                <span
                  key={label}
                  className={cn("py-phi-4 font-medium", index === 0 ? "text-link" : "text-text")}
                >
                  {label}
                </span>
              ))}
              {days.map((item) => {
                const selectedDay = item.key === draft;
                const isToday = item.key === today;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-label={formatDayLabel(item.key)}
                    aria-pressed={selectedDay}
                    onClick={() => {
                      setDraft(item.key);
                      if (!item.inMonth) {
                        const parsed = parseDayKey(item.key);
                        if (parsed) {
                          setVisible({ year: parsed.year, monthIndex: parsed.monthIndex });
                        }
                      }
                    }}
                    className={cn(
                      "grid h-8 place-items-center rounded-control text-dense transition-colors duration-150",
                      item.inMonth ? "text-text" : "text-text-muted",
                      !selectedDay && "hover:bg-surface-hover",
                      selectedDay && "bg-action font-medium text-on-action",
                      isToday && !selectedDay && "ring-1 ring-focus",
                    )}
                  >
                    {String(item.day).padStart(2, "0")}
                  </button>
                );
              })}
            </div>

            <div className="mt-phi-13 flex items-center justify-between gap-phi-8">
              <button
                type="button"
                className="text-dense text-text-muted hover:text-text"
                onClick={() => {
                  const key = todayKey();
                  setDraft(key);
                  setVisible(initialMonth(key));
                }}
              >
                Today
              </button>
              <div className="flex gap-phi-4">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setVisible((current) => shiftMonth(current.year, current.monthIndex, -1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setVisible((current) => shiftMonth(current.year, current.monthIndex, 1))}
                >
                  Next
                </Button>
              </div>
            </div>

            <Button
              type="button"
              className="mt-phi-13 w-full"
              onClick={() => {
                commit(draft);
                closePanel();
              }}
            >
              Confirm
            </Button>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={cn("relative", className)}>
      {name ? <input type="hidden" name={name} value={selected} /> : null}
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        data-testid="date-picker"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => (open ? closePanel() : openPanel())}
        className={cn(
          "flex w-full items-center justify-between gap-phi-8 rounded-control border border-border bg-surface px-phi-13 text-left text-text transition-colors duration-150 hover:bg-surface-hover disabled:opacity-50",
          compact ? "h-8 text-dense" : "h-10 text-body",
        )}
      >
        <span className={selected ? "text-text" : "text-text-muted"}>
          {selected ? formatDayLabel(selected) : placeholder}
        </span>
        <CalendarDays className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
      </button>
      {panel}
    </div>
  );
}
