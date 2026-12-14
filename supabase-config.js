export const SUPABASE_CONFIG = {
  url: 'https://vfotzuxptutrglpelyqp.supabase.co',
  anonKey: 'sb_publishable_nP_k2Wzn5TnMe3FrLfolEQ_isByXWAt'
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
