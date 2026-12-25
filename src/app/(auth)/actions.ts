'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getRoleHomePath } from '@/lib/auth/session';
import type { UserRole } from '@/types/database';

const loginSchema = z.object({
     email: z.string().email('Enter a valid school email address.'),
     password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export interface LoginState {
     error?: string;
}

export async function signInAction(
     _prevState: LoginState,
     formData: FormData
): Promise<LoginState> {
     const parsed = loginSchema.safeParse({
          email: formData.get('email'),
          password: formData.get('password'),
     });

     if (!parsed.success) {
          return { error: parsed.error.issues[0]?.message || 'Invalid credentials.' };
     }

     const supabase = await createClient();
     const { data, error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email.trim().toLowerCase(),
          password: parsed.data.password,
     });

     if (error || !data.user) {
          return { error: 'Incorrect email or password.' };
     }

     const adminSupabase = createAdminClient();
     const { data: profile, error: profileError } = await adminSupabase
          .from('users')
          .select('role')
          .eq('id', data.user.id)
          .single();

     if (profileError || !profile) {
          console.error('Profile lookup failed:', profileError);
          await supabase.auth.signOut();
          return {
               error: 'Your account is not linked to a school profile. Contact your administrator.',
          };
     }

     redirect(getRoleHomePath(profile.role as UserRole));
}

export async function signOutAction() {
     const supabase = await createClient();
     await supabase.auth.signOut();
     redirect('/login');
}
