import { createClient, SupabaseClient } from "@supabase/supabase-js";

const raw1 = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "").trim();
const raw2 = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "").trim();

function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function looksLikeApiKey(s: string): boolean {
  return s.startsWith("eyJ") || s.startsWith("sb_publishable") || s.startsWith("sb_secret");
}

// Auto-detect correct assignment regardless of which field has which value
let supabaseUrl = "";
let supabaseAnonKey = "";

if (isValidUrl(raw1) && !isValidUrl(raw2)) {
  supabaseUrl = raw1;
  supabaseAnonKey = raw2;
} else if (isValidUrl(raw2) && !isValidUrl(raw1)) {
  // Swapped — URL is in the key field
  supabaseUrl = raw2;
  supabaseAnonKey = raw1;
  console.warn("[Makako] Credenciales detectadas en orden invertido — corregidas automáticamente.");
} else if (looksLikeApiKey(raw1) && isValidUrl(raw2)) {
  supabaseUrl = raw2;
  supabaseAnonKey = raw1;
} else if (looksLikeApiKey(raw2) && isValidUrl(raw1)) {
  supabaseUrl = raw1;
  supabaseAnonKey = raw2;
} else {
  supabaseUrl = raw1;
  supabaseAnonKey = raw2;
}

export const isSupabaseConfigured = Boolean(supabaseUrl) && isValidUrl(supabaseUrl) && Boolean(supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
