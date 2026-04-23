import { createClient } from '@supabase/supabase-js';
import { config } from '../config/index.js';

// Service role client for backend writes (bypasses RLS when needed with a comment explaining why)
export const supabaseAdmin = createClient(
  config.supabaseUrl,
  config.supabaseServiceRoleKey
);

// Factory for user-scoped client (uses user's access token)
export function createUserClient(accessToken: string) {
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
