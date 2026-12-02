import "server-only";
import { unstable_cache } from "next/cache";
import { admin } from "./supabase/server";

export const getPublicPrograms = unstable_cache(
  async () => {
    const { data } = await admin()
      .from("programs")
      .select("*")
      .eq("active", true)
      .eq("show_on_site", true)
      .order("sort_order")
      .order("created_at");
    return (data ?? []) as any[];
  },
  ["public-programs"],
  { tags: ["programs"], revalidate: 600 },
);
