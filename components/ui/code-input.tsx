"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

export const CODE_LENGTH = 6;

type CodeInputProps = {
  // One entry per box, "" while it is empty
  value: string[];
  onChange: (value: string[]) => void;
  // A whole code arrived at once: pasted, or filled in by the browser or phone
  onFill: (code: string) => void;
  readOnly?: boolean;
  invalid?: boolean;
  describedBy?: string;
  ref?: React.Ref<HTMLInputElement>; // the first box
};

// One box per digit. Without a maxLength, because phones and password managers
// put the whole code into the box that has the focus.
export const CodeInput = ({
  value,
  onChange,
  onFill,
  readOnly,
  invalid,
  describedBy,
  ref,
}: CodeInputProps) => {
  const group = useRef<HTMLDivElement>(null);

  const focusBox = (index: number) => {
    const box = group.current?.querySelectorAll("input")[index];
    box?.focus();
    box?.select();
  };

  const setBox = (index: number, digit: string) =>
    onChange(value.map((old, i) => (i === index ? digit : old)));

  // Puts digits into the boxes from `index` on, a whole code always from the first
  const insert = (index: number, digits: string) => {
    if (readOnly || !digits) return;
    const start = digits.length >= CODE_LENGTH ? 0 : index;
    onChange(value.map((old, i) => digits[i - start] ?? old));
    focusBox(Math.min(start + digits.length, CODE_LENGTH - 1));
    if (digits.length === CODE_LENGTH) onFill(digits);
  };

  const handleInput = (index: number, text: string) => {
    const digits = text.replace(/\D/g, "");
    if (!text) setBox(index, "");
    // Typed next to the digit that was there: the new one replaces it
    else if (digits.length === 2 && value[index])
      insert(index, digits.replace(value[index], ""));
    else insert(index, digits);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "Backspace") {
      // Not left to the browser: after a click the caret can be before the digit
      e.preventDefault();
      const box = value[index] ? index : Math.max(index - 1, 0);
      if (!readOnly) setBox(box, "");
      focusBox(box);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const next = index + (e.key === "ArrowLeft" ? -1 : 1);
      focusBox(Math.min(Math.max(next, 0), CODE_LENGTH - 1));
    }
  };

  return (
    <div ref={group} className="grid grid-cols-6 gap-2">
      {value.map((digit, index) => (
        <Input
          key={index}
          ref={index === 0 ? ref : undefined}
          aria-label={`Digit ${index + 1} of ${CODE_LENGTH}`}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          autoFocus={index === 0}
          required
          readOnly={readOnly}
          value={digit}
          // Not onChange: React skips it when the same digit is typed again
          onInput={(e) => handleInput(index, e.currentTarget.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={(e) => {
            e.preventDefault();
            insert(index, e.clipboardData.getData("text").replace(/\D/g, ""));
          }}
          onFocus={(e) => e.currentTarget.select()}
          className={cn(
            "h-14 px-0 text-center text-2xl font-medium tabular-nums md:text-2xl",
            readOnly && "opacity-50"
          )}
        />
      ))}
    </div>
  );
};
