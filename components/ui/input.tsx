import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md border border-input bg-background px-3 text-base ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input
    className={cn(
      control,
      "flex h-10 py-2 md:text-sm aria-[invalid=true]:border-destructive file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground",
      className
    )}
    {...props}
  />
);

export const Select = (props: ComponentProps<"select">) => (
  <select className={cn(control, "h-10 md:text-sm")} {...props} />
);

export const Textarea = (props: ComponentProps<"textarea">) => (
  <textarea className={cn(control, "resize-y py-2 font-serif")} {...props} />
);

export const Field = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
  <div className="grid gap-2">
    <label htmlFor={id} className="text-sm font-medium">
      {label}
    </label>
    {children}
  </div>
);
