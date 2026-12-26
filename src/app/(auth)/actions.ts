'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getRoleHomePath } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/security/rate-limit';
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
          return {
               error: parsed.error.issues[0]?.message || 'Invalid credentials.',
          };
     }

     const email = parsed.data.email.trim().toLowerCase();
     const hdrs = await headers();
     const ip =
          hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ||
          hdrs.get('x-real-ip') ||
          'local';

     const limitRes = checkRateLimit(`login:${ip}:${email}`, 10, 5 * 60_000);
     if (!limitRes.allowed) {
          return {
               error: `Too many sign-in attempts. Try again in ${limitRes.retryAfterSec}s.`,
          };
     }

     const supabase = await createClient();
     const { data, error } = await supabase.auth.signInWithPassword({
          email,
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
          await supabase.auth.signOut();
          return {
               error:
                    'Your account is not linked to a school profile. Contact your administrator.',
          };
     }

     redirect(getRoleHomePath(profile.role as UserRole));
}

export async function signOutAction() {
     const supabase = await createClient();
     await supabase.auth.signOut();
     redirect('/login');
}
