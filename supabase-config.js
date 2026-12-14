export const SUPABASE_CONFIG = {
  url: 'https://YOUR_PROJECT_REF.supabase.co',
  anonKey: 'YOUR_PUBLISHABLE_OR_ANON_KEY'
};

export function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_CONFIG.url) &&
    Boolean(SUPABASE_CONFIG.anonKey) &&
    SUPABASE_CONFIG.url.startsWith('https://') &&
    SUPABASE_CONFIG.url.includes('.supabase.co') &&
    !SUPABASE_CONFIG.url.includes('YOUR_PROJECT_REF') &&
    !SUPABASE_CONFIG.anonKey.includes('YOUR_PUBLISHABLE_OR_ANON_KEY')
  );
}
