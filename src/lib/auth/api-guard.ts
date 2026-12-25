import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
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
     const supabase = await createClient();
     const {
          data: { user: authUser },
          error: authError,
     } = await supabase.auth.getUser();

     if (authError || !authUser) {
          return {
               ok: false,
               response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
          };
     }

     const { data: profile, error: profileError } = await supabase
          .from('users')
          .select('id, school_id, role, full_name, email, assigned_class, created_at')
          .eq('id', authUser.id)
          .single();

     if (profileError || !profile) {
          return {
               ok: false,
               response: NextResponse.json({ error: 'Profile not found' }, { status: 403 }),
          };
     }

     if (!allowedRoles.includes(profile.role as UserRole)) {
          return {
               ok: false,
               response: NextResponse.json(
                    { error: 'Forbidden: insufficient role permissions' },
                    { status: 403 }
               ),
          };
     }

     const { data: school, error: schoolError } = await supabase
          .from('schools')
          .select('*')
          .eq('id', profile.school_id)
          .single();

     if (schoolError || !school) {
          return {
               ok: false,
               response: NextResponse.json({ error: 'School record missing' }, { status: 403 }),
          };
     }

     return {
          ok: true,
          supabase,
          user: profile as AppUser,
          school: school as School,
     };
}
