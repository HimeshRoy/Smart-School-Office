import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAuthContext } from '@/lib/auth/session';
import type { AppUser, School, UserRole } from '@/types/database';

export type ApiAuthResult =
     | {
          ok: true;
          supabase: Awaited<ReturnType<typeof createClient>>;
          user: AppUser;
          school: School;
     }
     | {
          ok: false;
          response: NextResponse;
     };

export async function requireApiRole(
     allowedRoles: UserRole[]
): Promise<ApiAuthResult> {
     const ctx = await getAuthContext();

     if (!ctx) {
          return {
               ok: false,
               response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
          };
     }

     if (!allowedRoles.includes(ctx.user.role)) {
          return {
               ok: false,
               response: NextResponse.json(
                    { error: 'Forbidden: insufficient role permissions' },
                    { status: 403 }
               ),
          };
     }

     const supabase = await createClient();

     return {
          ok: true,
          supabase,
          user: ctx.user,
          school: ctx.school,
     };
}
