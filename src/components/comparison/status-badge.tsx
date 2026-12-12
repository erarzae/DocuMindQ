import type { ComparisonStatus } from "@/types/comparison";

const styles: Record<
  ComparisonStatus,
  { label: string; className: string; dot: string }
> = {
  processing: {
    label: "Processing",
    className: "border-sky-200 bg-sky-50 text-sky-700",
    dot: "bg-sky-500 animate-pulse",
  },
  completed: {
    label: "Completed",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
  },
  error: {
    label: "Error",
    className: "border-red-200 bg-red-50 text-red-700",
    dot: "bg-red-500",
  },
};

export function ComparisonStatusBadge({
  status,
}: {
  status: ComparisonStatus;
}) {
  const style = styles[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${style.className}`}
    >
      <span className={`size-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}
