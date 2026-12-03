"use client";
import * as React from "react";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    const { t } = useLocale();
    return (
      <input
        autoComplete="off"
        {...props}
        placeholder={props.placeholder ? t(props.placeholder) : undefined}
        aria-label={props["aria-label"] ? t(props["aria-label"]) : undefined}
        type={type}
        className={cn(
          "flex h-10 w-full rounded-lg border border-[#dbc1b9]/50 dark:border-white/10 bg-[#f4f3f1] dark:bg-[#1a1a1a] px-3 py-2 text-[16px] sm:text-sm text-foreground dark:text-white transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-[#776961] dark:placeholder:text-white/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#99462a] dark:focus-visible:ring-[#ccff00] focus-visible:border-[#99462a]/40 dark:focus-visible:border-[#ccff00]/30 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
