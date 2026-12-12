"use client";

import {
  useEffect,
  useRef,
  type TextareaHTMLAttributes,
} from "react";

/**
 * Textarea that grows with its content up to maxHeight, then scrolls.
 * Used by both document chat and comparison chat.
 */
export function AutoGrowTextarea({
  maxHeight = 200,
  value,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { maxHeight?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, maxHeight)}px`;
    element.style.overflowY =
      element.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [value, maxHeight]);

  return (
    <textarea
      ref={ref}
      value={value}
      className={className}
      {...props}
    />
  );
}
