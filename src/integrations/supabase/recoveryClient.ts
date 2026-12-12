import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "./client";
import type { RecoveryDatabase } from "@/types/recovery";

/**
 * The generated Supabase types currently expose no application tables. This
 * typed view adds the Community Recovery tables without weakening the rest of
 * the app's Supabase client.
 */
export const recoveryDb = supabase as unknown as SupabaseClient<RecoveryDatabase>;
