import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
  ghost: "hover:bg-accent hover:text-accent-foreground",
};

const SIZES = {
  default: "h-10 px-4 py-2",
  sm: "h-9 rounded-md px-3",
  lg: "h-11 rounded-md px-8",
  icon: "size-10",
};

type Style = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES; className?: string };

// For links that look like a button
export const buttonClass = ({ variant = "primary", size = "default", className }: Style) =>
  cn(
    "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className
  );

export type ButtonProps = ComponentProps<"button"> & Style & { pending?: boolean };

export const Button = ({ variant, size, className, pending, onClick, ...props }: ButtonProps) => (
  <button
    // Not disabled while pending, which would drop the keyboard focus.
    aria-disabled={pending || undefined}
    onClick={pending ? (event) => event.preventDefault() : onClick}
    className={buttonClass({ variant, size, className })}
    {...props}
  />
);
