import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createJsClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/** Session-aware client (uses the logged-in user's cookies). Used for auth only. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            /* called from a Server Component – middleware refreshes the session */
          }
        },
      },
    },
  );
}

let _admin: ReturnType<typeof createJsClient> | null = null;

/**
 * Service-role client. Bypasses RLS — only call it on the server AFTER
 * checking the current user's permissions (see lib/auth.ts).
 */
export function admin() {
  if (!_admin) {
    _admin = createJsClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return _admin;
}
