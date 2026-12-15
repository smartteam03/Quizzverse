export const SUPABASE_CONFIG = {
  url: "https://vfotzuxptutrglpelyqp.supabase.co/rest/v1/",
  anonKey: "sb_publishable_nP_k2Wzn5TnMe3FrLfolEQ_isByXWAt"
};

export function isSupabaseConfigured() {
  const url = String(SUPABASE_CONFIG?.url || "").trim();
  const key = String(SUPABASE_CONFIG?.anonKey || "").trim();
  return (
    url.startsWith("https://vfotzuxptutrglpelyqp.supabase.co/rest/v1/") &&
    key.length > 20 &&
    !key.includes("sb_publishable_nP_k2Wzn5TnMe3FrLfolEQ_isByXWAt")
  );
}
