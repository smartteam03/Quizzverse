export const SUPABASE_CONFIG = {
  url: 'sb_publishable_ulq6LHoWkNu0nGWX6TOp5A_ziHGaJVe',
  anonKey: 'sb_secret_jybyQEnAspHqReJnqTvIag_BIoINzu-'
};

export function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_CONFIG.url) &&
    Boolean(SUPABASE_CONFIG.anonKey) &&
    !SUPABASE_CONFIG.url.includes('YOUR_PROJECT_REF') &&
    !SUPABASE_CONFIG.anonKey.includes('YOUR_SUPABASE_ANON_KEY')
  );
}