export const SUPABASE_CONFIG = {
  url: 'sb_publishable_ulq6LHoWkNu0nGWX6TOp5A_ziHGaJVe',
  anonKey: 'sb_secret_jybyQEnAspHqReJnqTvIag_BIoINzu-'
};

export function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_CONFIG.url) &&
    Boolean(SUPABASE_CONFIG.anonKey) &&
    SUPABASE_CONFIG.url.startsWith('https://') &&
    SUPABASE_CONFIG.url.includes('.supabase.co') &&
    !SUPABASE_CONFIG.url.includes('sb_publishable_ulq6LHoWkNu0nGWX6TOp5A_ziHGaJVe') &&
    !SUPABASE_CONFIG.anonKey.includes('sb_secret_jybyQEnAspHqReJnqTvIag_BIoINzu-')
  );
}
