"use client";
import { useState } from "react";
import { Input } from "./form";

/** A number field that can be cleared and typed freely; what is saved is always inside the range. */
export function NumberInput({
  value,
  onChange,
  min,
  max,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "min" | "max" | "type"> & { value: number; onChange: (n: number) => void; min: number; max: number }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <Input
      inputMode="numeric"
      {...props}
      type="number"
      min={min}
      max={max}
      value={text ?? String(value)}
      onChange={(e) => {
        setText(e.target.value);
        const n = Math.round(Number(e.target.value));
        if (e.target.value !== "" && Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
      }}
      onBlur={(e) => {
        setText(null);
        props.onBlur?.(e);
      }}
    />
  );
}
