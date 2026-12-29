import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "../ui/button";

type Props = ButtonProps & {
  action: "save" | "mark-unread"; // Shortcuts finds the button by it
  label: string;
  bar?: boolean; // in the bar of an article: the icon only, large enough to tap
  pending: boolean;
  error: string;
  ref?: React.Ref<HTMLButtonElement>;
};

// A small button for the open article, and what went wrong with it. Goes into a
// wrapping row or, with `bar`, into a positioned bar.
export const ActionButton = ({
  action,
  label,
  bar,
  pending,
  error,
  className,
  onClick,
  children, // the icon
  ...props
}: Props) => (
  <>
    {/* Not disabled while pending, which would drop the keyboard focus. */}
    <Button
      type="button"
      variant="ghost"
      size={bar ? "icon" : "sm"}
      data-action={action}
      aria-label={bar ? label : undefined}
      title={bar ? label : undefined}
      aria-disabled={pending}
      onClick={(event) => !pending && onClick?.(event)}
      className={cn(
        "aria-disabled:opacity-50",
        bar ? "size-11" : "h-8 gap-1.5 px-2 text-xs",
        className
      )}
      {...props}
    >
      {children}
      {!bar && label}
    </Button>
    {error && (
      <p
        role="alert"
        className={cn(
          "text-sm text-destructive",
          bar
            ? "absolute inset-x-0 bottom-full border-t bg-background px-4 py-2"
            : "order-last basis-full px-2 py-1"
        )}
      >
        {error}
      </p>
    )}
  </>
);
