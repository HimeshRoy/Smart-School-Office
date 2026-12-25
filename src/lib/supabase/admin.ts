import { createClient as createSupabaseClient } from '@supabase/supabase-js';

export function createAdminClient() {
     const secretKey =
          process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

     if (!secretKey) {
          throw new Error('Missing SUPABASE_SECRET_KEY in .env.local');
     }

     return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, secretKey, {
          auth: {
               autoRefreshToken: false,
               persistSession: false,
          },
     });
}
