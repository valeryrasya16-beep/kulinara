
(function initSupabaseAdapter() {
  const config = window.STOKMATE_CONFIG || {};
  const supabaseConfig = config.supabase || { url: config.supabaseUrl, anonKey: config.supabaseAnonKey };
  const hasClient = typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function';
  const configured = Boolean(supabaseConfig.url && supabaseConfig.anonKey);

  window.stokmateSupabase = {
    enabled: hasClient && configured,
    client: hasClient && configured ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.anonKey) : null
  };
})();
