import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlayerProgressRow, ProgressSyncTransport } from "./progressSync";

/**
 * Supabase `public.player_progress` transport for `ProgressSyncController`.
 */
export function createSupabaseProgressTransport(
  supabase: SupabaseClient,
): ProgressSyncTransport {
  return {
    async pull(userId: string): Promise<PlayerProgressRow | null> {
      const { data, error } = await supabase
        .from("player_progress")
        .select("user_id, snapshot, schema_version, device_updated_at")
        .eq("user_id", userId)
        .maybeSingle();

      if (error) {
        throw new Error(`player_progress pull failed: ${error.message}`);
      }
      if (!data) return null;
      return data as PlayerProgressRow;
    },

    async push(row: PlayerProgressRow): Promise<void> {
      const { error } = await supabase
        .from("player_progress")
        .upsert(row, { onConflict: "user_id" });

      if (error) {
        throw new Error(`player_progress push failed: ${error.message}`);
      }
    },
  };
}
