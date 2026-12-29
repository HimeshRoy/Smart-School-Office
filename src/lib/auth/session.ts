import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AppUser, AuthContext, School, UserRole } from '@/types/database';

export function getRoleHomePath(role: UserRole): string {
     switch (role) {
          case 'principal':
               return '/principal';
          case 'admin':
               return '/admin';
          case 'faculty':
               return '/faculty';
     }
}

const getCachedProfileAndSchool = unstable_cache(
     async (userId: string): Promise<AuthContext | null> => {
          const adminSupabase = createAdminClient();
          const { data: profile, error } = await adminSupabase
               .from('users')
               .select(
                    'id, school_id, role, full_name, email, assigned_class, created_at, schools!inner(*)'
               )
               .eq('id', userId)
               .single();

          if (error || !profile) return null;

          const rawSchool = Array.isArray(profile.schools)
               ? profile.schools[0]
               : profile.schools;

          if (!rawSchool) return null;

          const user: AppUser = {
               id: profile.id,
               school_id: profile.school_id,
               role: profile.role as UserRole,
               full_name: profile.full_name,
               email: profile.email,
               assigned_class: profile.assigned_class,
               created_at: profile.created_at,
          };

          return {
               user,
               school: rawSchool as School,
          };
     },
     ['auth-profile-school'],
     { revalidate: 30 }
);

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
     const supabase = await createClient();
     const { data, error } = await supabase.auth.getClaims();
     const userId = data?.claims?.sub;

     if (error || !userId) return null;

     return await getCachedProfileAndSchool(userId);
});

export async function requireAuth(
     allowedRoles?: UserRole[]
): Promise<AuthContext> {
     const ctx = await getAuthContext();
     if (!ctx) {
          redirect('/login');
     }

     if (allowedRoles && !allowedRoles.includes(ctx.user.role)) {
          redirect(getRoleHomePath(ctx.user.role));
     }

     return ctx;
}
