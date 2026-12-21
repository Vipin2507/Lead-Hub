import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-phi-8 rounded-control text-body font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-action text-on-action hover:bg-action-hover active:bg-action-pressed",
        secondary:
          "border border-border bg-surface text-text hover:bg-surface-hover",
        ghost: "text-text hover:bg-surface-hover",
        destructive: "bg-error-700 text-neutral-50 hover:bg-error-800",
      },
      size: {
        sm: "h-8 px-phi-8 text-dense",
        md: "h-10 px-phi-13",
        lg: "h-12 px-phi-21",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, type = "button", ...props },
  ref,
) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return <Slot className={classes} {...props} />;
  }
  return <button ref={ref} type={type} className={classes} {...props} />;
});

export { buttonVariants };
