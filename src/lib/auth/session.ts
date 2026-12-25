import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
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

export async function getAuthContext(): Promise<AuthContext | null> {
     const supabase = await createClient();
     const {
          data: { user: authUser },
          error: authError,
     } = await supabase.auth.getUser();

     if (authError || !authUser) return null;

     const { data: profile, error: profileError } = await supabase
          .from('users')
          .select('id, school_id, role, full_name, email, assigned_class, created_at')
          .eq('id', authUser.id)
          .single();

     if (profileError || !profile) return null;

     const { data: school, error: schoolError } = await supabase
          .from('schools')
          .select('*')
          .eq('id', profile.school_id)
          .single();

     if (schoolError || !school) return null;

     return {
          user: profile as AppUser,
          school: school as School,
     };
}

export async function requireAuth(allowedRoles?: UserRole[]): Promise<AuthContext> {
     const ctx = await getAuthContext();
     if (!ctx) {
          redirect('/login');
     }

     if (allowedRoles && !allowedRoles.includes(ctx.user.role)) {
          redirect(getRoleHomePath(ctx.user.role));
     }

     return ctx;
}
