import { createServerSupabaseClient } from "./supabase/server";

export const DEVICE_ACTIVE_WINDOW_MS = 2 * 60 * 1000;

export async function getActiveDeviceCounts(): Promise<Record<string, number>> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) throw new Error("Supabase belum siap");

  const now = new Date();
  const activeSince = new Date(now.getTime() - DEVICE_ACTIVE_WINDOW_MS).toISOString();
  const { data, error } = await supabase
    .from("user_device_sessions")
    .select("user_id")
    .gte("last_seen_at", activeSince)
    .lte("last_seen_at", now.toISOString());

  if (error) throw new Error(`Gagal mengambil sesi perangkat: ${error.message}`);

  return (data ?? []).reduce<Record<string, number>>((counts, session) => {
    counts[session.user_id] = (counts[session.user_id] ?? 0) + 1;
    return counts;
  }, {});
}
