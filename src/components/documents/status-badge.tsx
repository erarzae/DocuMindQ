import { classifyDocumentProcessing } from "@/lib/processing/state";
import type { ProcessingStatus } from "@/types/document";

const styles: Record<
  ProcessingStatus,
  { className: string; dotClassName: string }
> = {
  pending: {
    className: "border-amber-200 bg-amber-50 text-amber-700",
    dotClassName: "bg-amber-500",
  },
  processing: {
    className: "border-sky-200 bg-sky-50 text-sky-700",
    dotClassName: "bg-sky-500 animate-pulse",
  },
  processed: {
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dotClassName: "bg-emerald-500",
  },
  error: {
    className: "border-red-200 bg-red-50 text-red-700",
    dotClassName: "bg-red-500",
  },
};

export function StatusBadge({ status }: { status: ProcessingStatus }) {
  const style = styles[status];
  const presentation = classifyDocumentProcessing(status);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${style.className}`}
    >
      <span className={`size-1.5 rounded-full ${style.dotClassName}`} />
      {presentation.label}
    </span>
  );
}
