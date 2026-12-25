-- SMART SCHOOL OFFICE 5-IN-1: SCHEMA + MULTI-TENANT RLS

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. CUSTOM ENUMS
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('principal', 'admin', 'faculty');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('P', 'A');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE fee_status AS ENUM ('Pending', 'Partial', 'Paid', 'Overdue');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE lead_status AS ENUM ('New', 'Visit Booked', 'Visited', 'Enrolled', 'Lost');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE circular_status AS ENUM ('draft', 'approved', 'sent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. CORE TABLES (Section 8 of Blueprint)

-- 3.1 Schools
CREATE TABLE IF NOT EXISTS public.schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  maps_url TEXT,
  brochure_url TEXT,
  logo_url TEXT,
  wa_phone_id TEXT,
  voice_agent_id TEXT,
  principal_sig_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.2 Users (Linked 1:1 with Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  role user_role NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  assigned_class TEXT, -- e.g., '7A' for faculty
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.3 Students
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  roll_no TEXT NOT NULL,
  name TEXT NOT NULL,
  class_section TEXT NOT NULL, -- e.g., '7A'
  parent_name TEXT NOT NULL,
  parent_whatsapp TEXT NOT NULL, -- E.164 format e.g., '919876543210'
  uses_bus BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, class_section, roll_no)
);

-- 3.4 Admission Leads (Service 1: Voice AI)
CREATE TABLE IF NOT EXISTS public.admission_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  parent_name TEXT,
  parent_phone TEXT NOT NULL,
  grade_interested TEXT NOT NULL,
  call_recording_url TEXT,
  transcript TEXT,
  visit_date DATE,
  status lead_status NOT NULL DEFAULT 'New',
  wa_brochure_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.5 Attendance Logs (Service 2: Vision AI Photo-to-Track)
CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  status attendance_status NOT NULL,
  register_photo_url TEXT,
  confirmed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  wa_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, date)
);

-- 3.6 Fee Ledger (Service 3: Zero-Risk Fee Reminders & Receipts)
CREATE TABLE IF NOT EXISTS public.fee_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  term_name TEXT NOT NULL,
  total_due NUMERIC(10, 2) NOT NULL CHECK (total_due >= 0),
  paid_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_date DATE NOT NULL,
  status fee_status NOT NULL DEFAULT 'Pending',
  receipt_no TEXT,
  receipt_pdf_url TEXT,
  paid_at TIMESTAMPTZ,
  last_reminder_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.7 Exam Marks (Service 4: Auto-PDF Report Cards)
CREATE TABLE IF NOT EXISTS public.exam_marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  exam_name TEXT NOT NULL,
  subjects_json JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g. {"Math": 92, "Science": 88}
  percentage NUMERIC(5, 2) NOT NULL,
  grade TEXT NOT NULL,
  attendance_pct NUMERIC(5, 2),
  report_pdf_url TEXT,
  wa_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, exam_name)
);

-- 3.8 Circulars (Service 5: Official WhatsApp Circulars)
CREATE TABLE IF NOT EXISTS public.circulars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  target_group TEXT NOT NULL, -- 'ALL', 'BUS', or class like '7A'
  message_body TEXT NOT NULL,
  attachment_url TEXT,
  status circular_status NOT NULL DEFAULT 'draft',
  sent_count INT NOT NULL DEFAULT 0,
  read_count INT NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. PERFORMANCE INDEXES

CREATE INDEX IF NOT EXISTS idx_students_school_class ON public.students(school_id, class_section);
CREATE INDEX IF NOT EXISTS idx_attendance_school_date ON public.attendance_logs(school_id, date);
CREATE INDEX IF NOT EXISTS idx_fee_ledger_school_status_due ON public.fee_ledger(school_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_exam_marks_school_exam ON public.exam_marks(school_id, exam_name);
CREATE INDEX IF NOT EXISTS idx_leads_school_created ON public.admission_leads(school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_circulars_school_status ON public.circulars(school_id, status);

-- 5. SECURITY DEFINER HELPERS (Prevents RLS Recursion)

CREATE OR REPLACE FUNCTION public.get_my_school_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT school_id FROM public.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$;

-- 6. ENABLE ROW-LEVEL SECURITY (STRICT MULTI-TENANT + RBAC)

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circulars ENABLE ROW LEVEL SECURITY;

-- Schools: users can only read their own school
CREATE POLICY "schools_select_own" ON public.schools
  FOR SELECT USING (id = public.get_my_school_id());

-- Users: users can read staff list within their own school
CREATE POLICY "users_select_own_school" ON public.users
  FOR SELECT USING (school_id = public.get_my_school_id());

-- Students: all roles in school can read; only admin can insert/update/delete
CREATE POLICY "students_select" ON public.students
  FOR SELECT USING (school_id = public.get_my_school_id());
CREATE POLICY "students_admin_write" ON public.students
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');

-- Admission Leads: principal & admin can read; only admin can write
CREATE POLICY "leads_select" ON public.admission_leads
  FOR SELECT USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'admin'));
CREATE POLICY "leads_admin_write" ON public.admission_leads
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');

-- Attendance Logs: all school roles can read; only admin confirms & writes
CREATE POLICY "attendance_select" ON public.attendance_logs
  FOR SELECT USING (school_id = public.get_my_school_id());
CREATE POLICY "attendance_admin_write" ON public.attendance_logs
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');

-- Fee Ledger: principal & admin can read; only admin can write
CREATE POLICY "fees_select" ON public.fee_ledger
  FOR SELECT USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'admin'));
CREATE POLICY "fees_admin_write" ON public.fee_ledger
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');

-- Exam Marks: all school roles can read; admin & faculty can write
CREATE POLICY "marks_select" ON public.exam_marks
  FOR SELECT USING (school_id = public.get_my_school_id());
CREATE POLICY "marks_staff_write" ON public.exam_marks
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'faculty'))
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'faculty'));

-- Circulars: all school roles can read; admin has full control; faculty can insert drafts only
CREATE POLICY "circulars_select" ON public.circulars
  FOR SELECT USING (school_id = public.get_my_school_id());
CREATE POLICY "circulars_admin_write" ON public.circulars
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');
CREATE POLICY "circulars_faculty_draft" ON public.circulars
  FOR INSERT WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'faculty'
    AND status = 'draft'
  );


-- 7. PRIVATE STORAGE BUCKET (Registers, Receipts, Report Cards)
INSERT INTO storage.buckets (id, name, public)
VALUES ('school-files', 'school-files', false)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: files are stored under "<school_id>/<folder>/<filename>"
CREATE POLICY "school_files_read" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'school-files'
    AND (storage.foldername(name))[1] = public.get_my_school_id()::text
  );

CREATE POLICY "school_files_admin_upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'school-files'
    AND (storage.foldername(name))[1] = public.get_my_school_id()::text
    AND public.get_my_role() IN ('admin', 'faculty')
  );
