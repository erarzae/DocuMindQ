import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ComparisonDetailView } from "@/components/comparison/comparison-detail-view";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type {
  ComparisonDetail,
  ComparisonResult,
  ComparisonStatus,
} from "@/types/comparison";

export const metadata: Metadata = {
  title: "Comparison",
};

export default async function ComparisonDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { id } = await params;
  const { view } = await searchParams;

  if (!z.uuid().safeParse(id).success) {
    notFound();
  }

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comparisons")
    .select("id, title, status, result, error_message, created_at, updated_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Could not load comparison:", error.message);
  }

  if (!data) {
    notFound();
  }

  const status = data.status as ComparisonStatus;
  const detail: ComparisonDetail = {
    id: data.id,
    title: data.title,
    status,
    result:
      status === "completed" ? (data.result as ComparisonResult | null) : null,
    error: status === "error" ? data.error_message : null,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };

  return (
    <ComparisonDetailView
      initial={detail}
      initialView={view === "chat" ? "chat" : "comparison"}
    />
  );
}
