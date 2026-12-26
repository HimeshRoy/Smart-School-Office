-- SMART SCHOOL OFFICE: COMPLETE MULTI-TENANT SCHEMA + RLS + STORAGE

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

-- 3. CORE TABLES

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
  assigned_class TEXT,
  subject TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone TEXT;

-- 3.3 Academic Years (Single active session per school)
CREATE TABLE IF NOT EXISTS public.academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date),
  UNIQUE (school_id, name)
);

-- 3.4 School Classes & Sections
CREATE TABLE IF NOT EXISTS public.school_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  academic_year_id UUID REFERENCES public.academic_years(id) ON DELETE SET NULL,
  grade TEXT NOT NULL,
  section TEXT NOT NULL,
  class_section TEXT NOT NULL,
  room_no TEXT,
  capacity INT NOT NULL DEFAULT 40 CHECK (capacity BETWEEN 1 AND 200),
  class_teacher_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, class_section)
);

-- 3.5 Students
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  admission_no TEXT,
  roll_no TEXT NOT NULL,
  name TEXT NOT NULL,
  class_section TEXT NOT NULL,
  date_of_birth DATE,
  gender TEXT CHECK (gender IN ('Male', 'Female', 'Other')),
  blood_group TEXT,
  admission_date DATE DEFAULT CURRENT_DATE,
  parent_name TEXT NOT NULL,
  parent_whatsapp TEXT NOT NULL,
  address TEXT,
  uses_bus BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, class_section, roll_no)
);

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS admission_no TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS blood_group TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS admission_date DATE DEFAULT CURRENT_DATE;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS address TEXT;

-- 3.6 Admission Leads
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

-- 3.7 Attendance Logs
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

-- 3.8 Fee Ledger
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

-- 3.9 Exam Marks
CREATE TABLE IF NOT EXISTS public.exam_marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  exam_name TEXT NOT NULL,
  subjects_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  percentage NUMERIC(5, 2) NOT NULL,
  grade TEXT NOT NULL,
  attendance_pct NUMERIC(5, 2),
  report_pdf_url TEXT,
  wa_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, exam_name)
);

-- 3.10 Circulars
CREATE TABLE IF NOT EXISTS public.circulars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  target_group TEXT NOT NULL,
  message_body TEXT NOT NULL,
  attachment_url TEXT,
  status circular_status NOT NULL DEFAULT 'draft',
  sent_count INT NOT NULL DEFAULT 0,
  read_count INT NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.11 Transfer Certificates
CREATE TABLE IF NOT EXISTS public.transfer_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  tc_number TEXT NOT NULL,
  student_name TEXT NOT NULL,
  roll_no TEXT NOT NULL,
  class_section TEXT NOT NULL,
  parent_name TEXT NOT NULL,
  parent_whatsapp TEXT NOT NULL,
  admission_no TEXT,
  date_of_birth DATE,
  date_of_leaving DATE NOT NULL,
  promotion_status TEXT NOT NULL,
  fee_dues_cleared BOOLEAN NOT NULL DEFAULT true,
  pending_fee_at_issue NUMERIC(10, 2) NOT NULL DEFAULT 0,
  conduct TEXT NOT NULL,
  reason_for_leaving TEXT NOT NULL,
  remarks TEXT,
  status TEXT NOT NULL DEFAULT 'Issued' CHECK (status IN ('Issued', 'Revoked')),
  wa_sent BOOLEAN NOT NULL DEFAULT false,
  issued_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, tc_number)
);

-- 4. PERFORMANCE & INTEGRITY INDEXES

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_ay_per_school
  ON public.academic_years (school_id)
  WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_school_admission_no
  ON public.students (school_id, admission_no)
  WHERE admission_no IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_students_school_class ON public.students(school_id, class_section);
CREATE INDEX IF NOT EXISTS idx_attendance_school_date ON public.attendance_logs(school_id, date);
CREATE INDEX IF NOT EXISTS idx_fee_ledger_school_status_due ON public.fee_ledger(school_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_exam_marks_school_exam ON public.exam_marks(school_id, exam_name);
CREATE INDEX IF NOT EXISTS idx_leads_school_created ON public.admission_leads(school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_circulars_school_status ON public.circulars(school_id, status);
CREATE INDEX IF NOT EXISTS idx_tc_school_issued ON public.transfer_certificates(school_id, issued_at DESC);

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
ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circulars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfer_certificates ENABLE ROW LEVEL SECURITY;

-- Schools
DROP POLICY IF EXISTS "schools_select_own" ON public.schools;
CREATE POLICY "schools_select_own" ON public.schools
  FOR SELECT USING (id = public.get_my_school_id());

-- Users
DROP POLICY IF EXISTS "users_select_own_school" ON public.users;
CREATE POLICY "users_select_own_school" ON public.users
  FOR SELECT USING (school_id = public.get_my_school_id());

-- Academic Years (all school staff read; principal writes)
DROP POLICY IF EXISTS "academic_years_select" ON public.academic_years;
CREATE POLICY "academic_years_select" ON public.academic_years
  FOR SELECT USING (school_id = public.get_my_school_id());

DROP POLICY IF EXISTS "academic_years_principal_write" ON public.academic_years;
CREATE POLICY "academic_years_principal_write" ON public.academic_years
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal');

-- School Classes (all school staff read; principal writes)
DROP POLICY IF EXISTS "school_classes_select" ON public.school_classes;
CREATE POLICY "school_classes_select" ON public.school_classes
  FOR SELECT USING (school_id = public.get_my_school_id());

DROP POLICY IF EXISTS "school_classes_principal_write" ON public.school_classes;
CREATE POLICY "school_classes_principal_write" ON public.school_classes
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal');

-- Students (all school roles read; admin & principal write)
DROP POLICY IF EXISTS "students_select" ON public.students;
CREATE POLICY "students_select" ON public.students
  FOR SELECT USING (school_id = public.get_my_school_id());

DROP POLICY IF EXISTS "students_admin_write" ON public.students;
CREATE POLICY "students_admin_write" ON public.students
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'principal'))
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'principal'));

-- Admission Leads (principal & admin read; admin writes)
DROP POLICY IF EXISTS "leads_select" ON public.admission_leads;
CREATE POLICY "leads_select" ON public.admission_leads
  FOR SELECT USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'admin'));

DROP POLICY IF EXISTS "leads_admin_write" ON public.admission_leads;
CREATE POLICY "leads_admin_write" ON public.admission_leads
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');

-- Attendance Logs (all school roles read; admin & faculty write)
DROP POLICY IF EXISTS "attendance_select" ON public.attendance_logs;
CREATE POLICY "attendance_select" ON public.attendance_logs
  FOR SELECT USING (school_id = public.get_my_school_id());

DROP POLICY IF EXISTS "attendance_admin_write" ON public.attendance_logs;
CREATE POLICY "attendance_admin_write" ON public.attendance_logs
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'faculty'))
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'faculty'));

-- Fee Ledger (principal & admin read; admin writes)
DROP POLICY IF EXISTS "fees_select" ON public.fee_ledger;
CREATE POLICY "fees_select" ON public.fee_ledger
  FOR SELECT USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'admin'));

DROP POLICY IF EXISTS "fees_admin_write" ON public.fee_ledger;
CREATE POLICY "fees_admin_write" ON public.fee_ledger
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');

-- Exam Marks (all school roles read; admin & faculty write)
DROP POLICY IF EXISTS "marks_select" ON public.exam_marks;
CREATE POLICY "marks_select" ON public.exam_marks
  FOR SELECT USING (school_id = public.get_my_school_id());

DROP POLICY IF EXISTS "marks_staff_write" ON public.exam_marks;
CREATE POLICY "marks_staff_write" ON public.exam_marks
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'faculty'))
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() IN ('admin', 'faculty'));

-- Circulars (all read; admin full write; faculty insert drafts only)
DROP POLICY IF EXISTS "circulars_select" ON public.circulars;
CREATE POLICY "circulars_select" ON public.circulars
  FOR SELECT USING (school_id = public.get_my_school_id());

DROP POLICY IF EXISTS "circulars_admin_write" ON public.circulars;
CREATE POLICY "circulars_admin_write" ON public.circulars
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "circulars_faculty_draft" ON public.circulars;
CREATE POLICY "circulars_faculty_draft" ON public.circulars
  FOR INSERT WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'faculty'
    AND status = 'draft'
  );

-- Transfer Certificates (principal & admin read; principal writes)
DROP POLICY IF EXISTS "tc_select" ON public.transfer_certificates;
CREATE POLICY "tc_select" ON public.transfer_certificates
  FOR SELECT USING (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'admin'));

DROP POLICY IF EXISTS "tc_principal_write" ON public.transfer_certificates;
CREATE POLICY "tc_principal_write" ON public.transfer_certificates
  FOR ALL USING (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  WITH CHECK (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal');

-- 7. PRIVATE STORAGE BUCKET & RLS

INSERT INTO storage.buckets (id, name, public)
VALUES ('school-files', 'school-files', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "school_files_read" ON storage.objects;
CREATE POLICY "school_files_read" ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'school-files'
    AND (storage.foldername(name))[1] = public.get_my_school_id()::text
  );

DROP POLICY IF EXISTS "school_files_admin_upload" ON storage.objects;
CREATE POLICY "school_files_admin_upload" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'school-files'
    AND (storage.foldername(name))[1] = public.get_my_school_id()::text
    AND public.get_my_role() IN ('admin', 'faculty', 'principal')
  );

DROP POLICY IF EXISTS "school_files_staff_update" ON storage.objects;
CREATE POLICY "school_files_staff_update" ON storage.objects
  FOR UPDATE TO authenticated USING (
    bucket_id = 'school-files'
    AND (storage.foldername(name))[1] = public.get_my_school_id()::text
    AND public.get_my_role() IN ('admin', 'faculty', 'principal')
  )
  WITH CHECK (
    bucket_id = 'school-files'
    AND (storage.foldername(name))[1] = public.get_my_school_id()::text
    AND public.get_my_role() IN ('admin', 'faculty', 'principal')
  );
