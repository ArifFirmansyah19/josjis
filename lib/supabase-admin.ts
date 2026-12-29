import { createClient } from "@supabase/supabase-js";
import { fetchDenganAktor } from "@/lib/aktor";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error("Environment variable Supabase server belum lengkap.");
}

export const supabaseAdmin = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
  // identitas pengguna ikut terkirim supaya Audit Log mencatat pelakunya
  global: { fetch: fetchDenganAktor },
});
