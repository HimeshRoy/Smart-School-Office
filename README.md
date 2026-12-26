# Smart School Office — Multi-Tenant School Management ERP

A modern, multi-tenant **School Management ERP** engineered for Indian K–12 schools using **Next.js (App Router)**, **Supabase (PostgreSQL, Auth, RLS, Storage)**, and **React-PDF**. Designed around a unified, borderless `#016563` design system with role-isolated workspaces for **Front-Office Admins**, **Faculty Teachers**, and **Principals**.

---
#### Visit: https://smart-school-office.vercel.app/

---
## Table of Contents

1. [Key Features by Portal](#key-features-by-portal)
2. [Tech Stack & Architecture](#tech-stack--architecture)
3. [End-to-End System Workflows](#end-to-end-system-workflows)
4. [Database Design & ERD](#database-design--erd)
5. [Storage & Security Architecture (RLS)](#storage--security-architecture-rls)
6. [Project Structure](#project-structure)
7. [API Endpoints Reference](#api-endpoints-reference)
8. [Demo Accounts & Credentials](#demo-accounts--credentials)
9. [Environment Variables & Local Setup](#environment-variables--local-setup)
10. [Pre-Push GitHub Security Checklist](#pre-push-github-security-checklist)

---

## Key Features by Portal

### 1. Front-Office Admin Portal (`/admin`)
- **Operations Dashboard (`/admin`)**: Centralized overview of daily campus operations.
- **Student Directory (`/admin/students`)**:
  - Full student profiles: **Admission Number** (auto-generated sequential `ADM-YYYY-XXXX` if blank), Roll No., Class/Section, Date of Birth, Gender, Blood Group, Admission Date, Parent/Guardian Name, normalized `+91` WhatsApp contact, Residential Address, and School Bus flag.
  - **Bulk CSV Import** (up to 500 students per upload via PapaParse) + downloadable CSV template.
  - Centered modals for Profile View, Add/Edit, and safe Delete confirmation.
- **Attendance Register Scanner (`/admin/attendance`)**: Office register scan ingestion synced automatically to `attendance_logs`.
- **Fee Ledger (`/admin/fees`)**:
  - Term billing, **Full & Partial Payments**, real-time pending balance tracking, and automatic status transitions (`Pending` → `Partial` → `Paid`).
  - **Dual-Copy A4 Fee Receipt PDF** (`PARENT COPY` + `OFFICE COPY` on one page) with Indian currency number-to-words (*Crore / Lakh / Thousand / Hundred*), Admission No., active Academic Session, and digital verification notice.
  - Automated PDF upload to private Supabase Storage and **WhatsApp Cloud API** dispatch.
- **Exam Report Cards (`/admin/reports`)**:
  - Image-free, single-page branded A4 Report Card PDFs displaying separated **Class & Section**, **Admission No.**, **Date of Birth**, **Active Session**, **8-Point Scholastic Grading Scale**, **Class Teacher Name**, and **Principal Name**.
  - Supports both single-exam marks and Term 1 / Term 2 scholastic breakdowns + Co-Scholastic grades.
- **Official Circulars (`/admin/circulars`)**: Broadcast notices to `ALL` parents, `BUS` commuters only, or specific classes with sent/read delivery audits.
- **Admission Calls & Leads (`/admin/leads`)**: Voice AI inquiry call logs, formatted dialogue transcripts, and stage tracking (`New`, `Visit Booked`, `Visited`, `Enrolled`, `Lost`).

### 2. Faculty Teacher Portal (`/faculty`)
- **Class Workspace (`/faculty`)**: Strictly scoped to the teacher's `assigned_class`.
  - **1-Tap Manual Daily Roll Call**: Tap student cards to toggle `PRESENT` / `ABSENT` for any date, auto-loads previously saved records, includes **All Present** reset, and syncs directly to Principal analytics and Report Cards.
  - **Cumulative Attendance History**: Per-student present/absent counts, term percentage progress bars, and a `<75%` attention filter.
- **Upload Exam Marks (`/faculty/marks`)**: Enter marks for assigned class students and preview/download report cards.
- **Draft Class Circulars (`/faculty/circulars`)**: Draft class-level circulars for Front-Office approval and dispatch.

### 3. Principal Command Center (`/principal`)
- **Executive Command Center (`/principal`)**:
  - Read-only executive KPIs (Latest Attendance %, Fee Collected vs. Billed, Admission Leads, Students & Circulars).
  - Interactive **School-Wide Attendance Trend** bar chart and **Fee Collection vs. Pending** donut chart (`Recharts`).
  - Interactive Admission Funnel filter + formatted **Voice AI Call Transcript** modal.
  - Circular Delivery Audit with read-rate progress bars and **1-Click Copy Executive Daily Brief**.
- **Academic Years & Classes Setup (`/principal/academics`)**:
  - Configure Academic Sessions (Start Date, End Date, Session Timeline progress bar) with PostgreSQL-enforced **single active session per school**.
  - Create single or multiple class sections in one step (e.g., Grade `8` → `8A`, `8B`, `8C`), manage classroom numbers, seat capacities, utilization bars, and inline Class Teacher assignments.
- **Teachers & Staff Directory (`/principal/teachers`)**:
  - Provision verified **Supabase Auth** accounts + `public.users` profiles with automatic Auth rollback on failure.
  - Built-in strong password generator + **1-Click Copy Login Credentials** card.
  - Inline Class Teacher reassignment, role switching (`faculty` / `admin`), password resets, and account removal.
- **Transfer Certificates (`/principal/tc`)**:
  - Auto-fills each student's **Admission Number** and **Date of Birth** from master student records.
  - **Live Fee-Dues Clearance Audit**: Automatically checks `fee_ledger` and blocks TC issuance if fees are pending unless **Principal Override** is explicitly enabled.
  - Generates sequential TC numbers (`TC-YYYY-XXXX`), branded A4 Transfer Certificate PDFs (with automatic `REVOKED / CANCELLED` banner if revoked), Revoke/Reinstate audit actions, and 1-click WhatsApp PDF delivery.

---

## Tech Stack & Architecture

| Layer | Technology | Role in Application |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router, Turbopack), React, TypeScript | Full-stack SSR/RSC dashboard pages and serverless REST API route handlers |
| **Styling & UI** | Tailwind CSS, Lucide React, Sonner | Borderless `#016563` / `#014241` / `#E7F3F2` theme, centered modals, responsive tables/cards, toast feedback |
| **Charts** | Recharts | Principal executive attendance bar charts and fee collection donut visualizations |
| **Database & Auth** | Supabase (PostgreSQL, Auth, `@supabase/ssr`) | Multi-tenant relational database, cookie-based SSR authentication, and Row-Level Security (RLS) |
| **File Storage** | Supabase Storage (`school-files` private bucket) | School-isolated PDF storage for Fee Receipts and Transfer Certificates with time-limited signed URLs |
| **PDF Engine** | `@react-pdf/renderer` | Server-side React-to-PDF buffer generation for Dual-Copy Fee Receipts, Report Cards, and Transfer Certificates |
| **Validation & Security** | Zod, Custom Sanitizer & Rate Limiter | Strict runtime payload validation, CSV/cell sanitization, and per-user API rate limiting |
| **CSV Processing** | PapaParse | Client-side CSV parsing & template export for bulk student onboarding |
| **Messaging** | WhatsApp Cloud API | Automated parent delivery of Fee Receipt PDFs, Report Cards, Circulars, and Transfer Certificates |

---

## End-to-End System Workflows

### 1. Authentication & Role-Based Routing
```mermaid
flowchart LR
    A["User Login (/login)"] --> B["Supabase Auth Cookie Session"]
    B --> C{"requireAuth / requireApiRole"}
    C -->|role = admin| D["/admin Front-Office Portal"]
    C -->|role = faculty| E["/faculty Assigned Class Workspace"]
    C -->|role = principal| F["/principal Executive Command Center"]
```

### 2. Dual-Channel Attendance Sync
```mermaid
flowchart LR
    A1[Front-Office Register Scan] --> B[(attendance_logs)]
    A2[Faculty 1-Tap Manual Roll Call] --> B
    B -->|UPSERT on student_id, date| C[Faculty Cumulative History]
    B --> D[Principal Attendance Trend Chart]
    B --> E[Report Card Attendance %]
```

### 3. Fee Collection, Receipt PDF & WhatsApp Dispatch
```mermaid
flowchart LR
    A[Admin Records Full/Partial Payment] --> B[POST /api/fees/mark-paid]
    B --> C[Validate Balance & Fetch Active Session + Admission No]
    C --> D[Render Dual-Copy A4 PDF via React-PDF]
    D --> E[Upload to Private Bucket via Admin Client]
    E --> F[Update fee_ledger Paid/Partial + receipt_no]
    F --> G[Generate 24h Signed URL]
    G --> H[Dispatch PDF via WhatsApp Cloud API]
```

### 4. Transfer Certificate (TC) Issuance & Dues Check
```mermaid
flowchart LR
    A[Principal Selects Student] --> B[Auto-Fill Admission No & DOB]
    B --> C[Live Check against fee_ledger]
    C -->|Pending > 0 & No Override| D[Block Issuance & Alert Principal]
    C -->|No Dues OR Principal Override| E[Assign Sequential TC-YYYY-XXXX]
    E --> F[Insert transfer_certificates]
    F --> G[Render A4 Branded TC PDF]
    G --> H[Download PDF / Send via WhatsApp / Revoke Audit]
```

---

## Database Design & ERD

All tables are strictly tenant-isolated using `school_id` referencing `public.schools(id)`.

```mermaid
erDiagram
    SCHOOLS ||--o{ USERS : employs
    SCHOOLS ||--o{ ACADEMIC_YEARS : defines
    SCHOOLS ||--o{ SCHOOL_CLASSES : contains
    SCHOOLS ||--o{ STUDENTS : enrolls
    SCHOOLS ||--o{ ATTENDANCE_LOGS : tracks
    SCHOOLS ||--o{ FEE_LEDGER : bills
    SCHOOLS ||--o{ EXAM_MARKS : records
    SCHOOLS ||--o{ CIRCULARS : broadcasts
    SCHOOLS ||--o{ ADMISSION_LEADS : captures
    SCHOOLS ||--o{ TRANSFER_CERTIFICATES : issues

    ACADEMIC_YEARS ||--o{ SCHOOL_CLASSES : scopes
    USERS ||--o{ SCHOOL_CLASSES : "class_teacher_id"
    USERS ||--o{ TRANSFER_CERTIFICATES : "issued_by"
    STUDENTS ||--o{ ATTENDANCE_LOGS : has
    STUDENTS ||--o{ FEE_LEDGER : owes
    STUDENTS ||--o{ EXAM_MARKS : earns
    STUDENTS ||--o{ TRANSFER_CERTIFICATES : receives
```

### Core Tables & Constraints

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`schools`** | `id (uuid PK)`, `name`, `address`, `wa_phone_id`, `created_at` | Root tenant entity |
| **`users`** | `id (uuid PK → auth.users)`, `school_id (FK)`, `full_name`, `email`, `role ('admin'\|'faculty'\|'principal')`, `assigned_class`, `subject`, `phone` | Links Supabase Auth user to school & RBAC role |
| **`academic_years`** | `id (uuid PK)`, `school_id (FK)`, `name` (e.g. `2026-27`), `start_date`, `end_date`, `is_active` | `CHECK (end_date > start_date)`, `UNIQUE (school_id, name)`, Partial Unique Index `idx_one_active_ay_per_school` (`WHERE is_active = true`) |
| **`school_classes`** | `id (uuid PK)`, `school_id (FK)`, `academic_year_id (FK)`, `grade`, `section`, `class_section`, `room_no`, `capacity`, `class_teacher_id (FK → users)` | `UNIQUE (school_id, class_section)`, `CHECK (capacity BETWEEN 1 AND 200)` |
| **`students`** | `id (uuid PK)`, `school_id (FK)`, `admission_no`, `roll_no`, `name`, `class_section`, `date_of_birth`, `gender`, `blood_group`, `admission_date`, `parent_name`, `parent_whatsapp`, `address`, `uses_bus` | Partial Unique Index `idx_students_school_admission_no` on `(school_id, admission_no) WHERE admission_no IS NOT NULL` |
| **`attendance_logs`** | `id (uuid PK)`, `school_id (FK)`, `student_id (FK)`, `date`, `status ('P'\|'A')` | `UNIQUE (student_id, date)` for idempotent scan & manual upserts |
| **`fee_ledger`** | `id (uuid PK)`, `school_id (FK)`, `student_id (FK)`, `term_name`, `total_due`, `paid_amount`, `due_date`, `status ('Pending'\|'Partial'\|'Paid')`, `receipt_no`, `receipt_pdf_url`, `paid_at` | Drives live balance calculations, receipts, and TC no-dues checks |
| **`exam_marks`** | `id (uuid PK)`, `school_id (FK)`, `student_id (FK)`, `exam_name`, `subjects_json (jsonb)`, `attendance_pct`, `created_at` | Stores flexible subject-score maps for Report Card PDFs |
| **`circulars`** | `id (uuid PK)`, `school_id (FK)`, `title`, `body`, `target_group ('ALL'\|'BUS'\|class)`, `status`, `sent_count`, `read_count`, `sent_at` | Tracks broadcast reach & parent read confirmations |
| **`admission_leads`** | `id (uuid PK)`, `school_id (FK)`, `parent_name`, `parent_phone`, `grade_interested`, `visit_date`, `status`, `transcript`, `created_at` | Stores Voice AI call logs & enrollment funnel |
| **`transfer_certificates`** | `id (uuid PK)`, `school_id (FK)`, `student_id (FK)`, `tc_number`, `student_name`, `roll_no`, `class_section`, `parent_name`, `parent_whatsapp`, `admission_no`, `date_of_birth`, `date_of_leaving`, `promotion_status`, `fee_dues_cleared`, `pending_fee_at_issue`, `conduct`, `reason_for_leaving`, `remarks`, `status ('Issued'\|'Revoked')`, `wa_sent`, `issued_by (FK → users)`, `issued_at` | `UNIQUE (school_id, tc_number)`, Index `idx_tc_school_issued (school_id, issued_at DESC)` |

---

## Storage & Security Architecture (RLS)

1. **Row-Level Security (RLS)**: Enabled across all tenant tables (`academic_years`, `school_classes`, `students`, `attendance_logs`, `fee_ledger`, `transfer_certificates`, etc.) so authenticated users can only query rows matching their `school_id`. Principal-only write policies restrict Academic Setup, Staff Management, and TC issuance.
2. **Private Storage Bucket (`school-files`)**:
   - Files are stored in tenant-prefixed paths:
     - Fee Receipts: `{school_id}/receipts/{receiptNo}_{timestamp}.pdf`
     - Transfer Certificates: `{school_id}/tc/{tcNumber}_{timestamp}.pdf`
   - Server-side PDF uploads use `createAdminClient()` after strict `requireApiRole()` verification and `school_id` ownership checks, generating 24-hour signed URLs for WhatsApp delivery while keeping files private.
   - Storage RLS policies (`INSERT`, `SELECT`, `UPDATE` on `storage.objects`) also restrict authenticated access strictly to `(storage.foldername(name))[1] = user.school_id`.
3. **API Hardening**: Every route validates inputs via **Zod**, sanitizes string inputs (`sanitizeCell`), enforces per-user rate limits (`enforceRateLimit`), and prevents privilege escalation (e.g., Principals cannot modify/delete Principal accounts via the Teachers endpoint).

---

## Project Structure

```text
src/
├── app/
│   ├── (auth)/login/                       # Unified role-aware login page
│   ├── (dashboard)/
│   │   ├── admin/                          # Front-Office Admin Portal
│   │   │   ├── page.tsx                    # Admin Dashboard
│   │   │   ├── students/page.tsx           # Student Directory & CSV Import
│   │   │   ├── attendance/page.tsx         # Attendance Register Scanner
│   │   │   ├── fees/page.tsx               # Fee Ledger & Payments
│   │   │   ├── reports/page.tsx            # Report Cards Manager
│   │   │   ├── circulars/page.tsx          # Circulars & Broadcasts
│   │   │   └── leads/page.tsx              # Voice AI Admission Calls
│   │   ├── faculty/                        # Faculty Teacher Portal
│   │   │   ├── page.tsx                    # 1-Tap Manual Roll Call & History
│   │   │   ├── marks/page.tsx              # Exam Marks Entry
│   │   │   └── circulars/page.tsx          # Class Circular Drafts
│   │   └── principal/                      # Principal Portal
│   │       ├── page.tsx                    # Executive Command Center
│   │       ├── academics/page.tsx          # Academic Years & Classes/Sections
│   │       ├── teachers/page.tsx           # Teachers & Staff Directory
│   │       └── tc/page.tsx                 # Transfer Certificates (TC)
│   └── api/
│       ├── students/                       # GET, POST (single/bulk), PATCH/DELETE [id]
│       ├── faculty/attendance/             # GET, POST manual class roll call
│       ├── fees/
│       │   ├── mark-paid/                  # Full/partial payment + PDF + WhatsApp
│       │   └── [id]/receipt/               # Direct dual-copy receipt PDF download
│       ├── reports/
│       │   ├── [id]/pdf/                   # Branded A4 Report Card PDF download
│       │   └── send/                       # WhatsApp Report Card dispatch
│       └── principal/
│           ├── academics/years/            # Academic Year CRUD & active session switch
│           ├── academics/classes/          # Multi-section Class CRUD & teacher linking
│           ├── teachers/                   # Staff Auth + Profile CRUD & password reset
│           └── tc/                         # TC issuance, dues check, revoke, WA & [id]/pdf
├── components/
│   ├── DashboardShell.tsx                  # Responsive sidebar, global search & role nav
│   ├── admin/StudentsManager.tsx           # Student table, CSV import & centered modals
│   ├── faculty/FacultyWorkspaceClient.tsx  # 1-Tap Roll Call + cumulative history UI
│   └── principal/
│       ├── PrincipalDashboard.tsx          # Executive KPIs, Recharts & transcripts
│       ├── AcademicsSetupManager.tsx       # Academic years & class sections UI
│       ├── TeachersManager.tsx             # Staff directory, credentials & inline assign
│       └── TransferCertificatesManager.tsx # TC register, dues check & audit modal
├── lib/
│   ├── auth/                               # session.ts (requireAuth), api-guard.ts
│   ├── supabase/                           # client.ts, server.ts, admin.ts
│   ├── academics/grading.ts                # Result computation & 8-point grading
│   ├── pdf/
│   │   ├── ReceiptPDF.tsx                  # Dual-copy A4 Fee Receipt PDF
│   │   ├── ReportCardPDF.tsx               # Image-free A4 Report Card PDF
│   │   └── TransferCertificatePDF.tsx      # Branded A4 Transfer Certificate PDF
│   ├── security/                           # sanitize.ts, rate-limit.ts
│   └── whatsapp/client.ts                  # WhatsApp Cloud API template dispatcher
└── types/database.ts                       # Core TypeScript domain models
```

---

## API Endpoints Reference

| Endpoint | Methods | Allowed Roles | Description |
| :--- | :--- | :--- | :--- |
| `/api/students` | `GET`, `POST` | `admin`, `principal` (`GET` also `faculty`) | Fetch roster, add single student, or bulk CSV import (auto-generates `ADM-YYYY-XXXX`) |
| `/api/students/[id]` | `PATCH`, `DELETE` | `admin`, `principal` | Update student profile fields or remove student |
| `/api/faculty/attendance` | `GET`, `POST` | `faculty` | Load date attendance and upsert manual Present/Absent roll call for assigned class |
| `/api/fees/mark-paid` | `POST` | `admin` | Record full/partial payment, generate & store dual-copy PDF, send WhatsApp receipt |
| `/api/fees/[id]/receipt` | `GET` | `admin`, `principal` | Download dual-copy A4 Fee Receipt PDF |
| `/api/reports/[id]/pdf` | `GET` | `admin`, `faculty`, `principal` | Download branded A4 Report Card PDF with live teacher, principal & session metadata |
| `/api/principal/academics/years` | `GET`, `POST` | `principal` (`GET` all staff) | List or create Academic Years |
| `/api/principal/academics/years/[id]` | `PATCH`, `DELETE` | `principal` | Edit dates, switch active session, or delete inactive session |
| `/api/principal/academics/classes` | `GET`, `POST` | `principal` (`GET` all staff) | List classes or bulk-create multiple sections (`8A`, `8B`, `8C`) |
| `/api/principal/academics/classes/[id]` | `PATCH`, `DELETE` | `principal` | Update room/capacity/class teacher (synced to `users.assigned_class`) or delete empty class |
| `/api/principal/teachers` | `GET`, `POST` | `principal` | List staff or create new Auth + profile account |
| `/api/principal/teachers/[id]` | `PATCH`, `DELETE` | `principal` | Reassign class, update profile, reset password, or remove staff account |
| `/api/principal/tc` | `GET`, `POST` | `principal` | List TCs or issue new TC with live fee-dues verification & WhatsApp dispatch |
| `/api/principal/tc/[id]` | `PATCH` | `principal` | Revoke/Reinstate TC or resend PDF via WhatsApp |
| `/api/principal/tc/[id]/pdf` | `GET` | `principal`, `admin` | Download official A4 Transfer Certificate PDF |

---

## Demo Accounts & Credentials

> **Security Note:** Replace the placeholder passwords below with the local/staging demo passwords configured in your Supabase Auth dashboard. **Never commit real production credentials or API keys to a public repository.**

| Role | Name (Demo Tenant) | Email | Default Demo Password | Portal Route | Scope |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Principal** | School Principal | `principal@school.test` | `<YOUR_DEMO_PASSWORD>` | `/principal` | Executive analytics, Academic Years, Classes, Staff & TCs |
| **Front-Office Admin** | Meena Verma | `admin@school.test` | `<YOUR_DEMO_PASSWORD>` | `/admin` | Students, Register Scans, Fees, Reports, Circulars & Leads |
| **Faculty Teacher** | Class Teacher | `faculty@school.test` | `<YOUR_DEMO_PASSWORD>` | `/faculty` | Manual Roll Call, Attendance History, Exam Marks & Circulars (Class `7A`) |

*New teacher and office staff accounts created from `/principal/teachers` are provisioned directly in Supabase Auth with auto-generated strong passwords (`Sch@XXXXXX`).*

---

## Environment Variables & Local Setup

### 1. Prerequisites
- **Node.js 20+** and **npm**
- A **Supabase** project (PostgreSQL + Auth + Storage)
- *(Optional)* Meta **WhatsApp Cloud API** credentials for live parent PDF delivery

### 2. Configure `.env.local`
Create a `.env.local` file in the project root (ensure `.env.local` is listed in `.gitignore`):

```env
## App Canonical URL (required for SEO sitemap, robots.txt & Open Graph cards)
NEXT_PUBLIC_APP_URL=https://your-domain.vercel.app

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-or-anon-key
SUPABASE_SECRET_KEY=your-supabase-secret-or-service-role-key

# Optional: Gemini Vision AI (Attendance Register Photo Scanner)
GEMINI_API_KEY=your-gemini-api-key

# Optional: Meta WhatsApp Cloud API (runs in sandbox log mode if unset)
META_WA_ACCESS_TOKEN=your-meta-whatsapp-access-token
META_WA_PHONE_NUMBER_ID=your-meta-phone-number-id
META_WA_VERIFY_TOKEN=your-webhook-verify-token
META_APP_SECRET=your-meta-app-secret

# Webhook & Scheduled Cron Secrets (use strong random strings in production)
VOICE_WEBHOOK_SECRET=your-voice-ai-webhook-secret
CRON_SECRET=your-vercel-cron-secret

```

### 3. Run Database & Storage Migrations
In your **Supabase SQL Editor**, execute the schema scripts in order:
1. Core tables (`schools`, `users`, `students`, `attendance_logs`, `fee_ledger`, `exam_marks`, `circulars`, `admission_leads`).
2. Staff metadata & Transfer Certificates (`users.subject`, `users.phone`, `transfer_certificates` + RLS).
3. Academic Years & Classes (`academic_years`, `school_classes` + single-active-session unique index + RLS).
4. Extended Student Profile fields (`admission_no`, `date_of_birth`, `gender`, `blood_group`, `admission_date`, `address` + backfill).
5. Private Storage bucket `school-files` and `storage.objects` RLS policies (`INSERT`, `SELECT`, `UPDATE`).

### 4. Install & Run Locally
```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Verify production TypeScript & Next.js build before pushing
npm run build
```

Open [http://localhost:3000/login](http://localhost:3000/login) and sign in with any of the role accounts above.

---

## Pre-Push GitHub Security Checklist

Before running `git push`:
- [ ] Verify `.gitignore` excludes `.env`, `.env.local`, `.next/`, and `node_modules/`.
- [ ] Confirm `SUPABASE_SERVICE_ROLE_KEY` and `WHATSAPP_API_TOKEN` are **not** hardcoded in any file.
- [ ] Run `npm run build` locally to confirm zero TypeScript or Next.js build errors.
- [ ] Keep demo CSVs (like `Students_Class_8_ABC_120.csv`) free of real student personal data if pushing to a public repo.
