'use client';

import { useActionState, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Camera,
  Eye,
  EyeOff,
  FileSpreadsheet,
  IndianRupee,
  Lock,
  Mail,
  Megaphone,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import { signInAction, type LoginState } from '../actions';

const initialState: LoginState = {};

const SUITE_MODULES = [
  {
    name: 'Voice AI Calls',
    sub: '24/7 Admissions',
    icon: PhoneCall,
    iconStyle: 'text-[#016563] bg-[#E7F3F2] border-[#CBE5E3]',
  },
  {
    name: 'Register Scan',
    sub: 'Vision Attendance',
    icon: Camera,
    iconStyle: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
  {
    name: 'Fee Ledger',
    sub: 'Auto PDF Receipts',
    icon: IndianRupee,
    iconStyle: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },
  {
    name: 'Report Cards',
    sub: 'Batch Marksheets',
    icon: FileSpreadsheet,
    iconStyle: 'text-teal-700 bg-teal-50 border-teal-200/80',
  },
  {
    name: 'Circulars',
    sub: 'Official WhatsApp',
    icon: Megaphone,
    iconStyle: 'text-sky-700 bg-sky-50 border-sky-200/80',
  },
  {
    name: 'Principal KPI',
    sub: 'Live Analytics',
    icon: BarChart3,
    iconStyle: 'text-slate-700 bg-slate-100 border-slate-200/90',
  },
];

const SECURITY_PILLARS = [
  {
    name: 'Zero Phones',
    sub: 'Paper register flow',
    icon: Camera,
    iconStyle: 'text-[#016563] bg-[#E7F3F2] border-[#CBE5E3]',
  },
  {
    name: 'Zero UPI Risk',
    sub: 'Counter collections',
    icon: IndianRupee,
    iconStyle: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
  {
    name: '1-Tap Confirm',
    sub: 'Zero wrong alerts',
    icon: ShieldCheck,
    iconStyle: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },
  {
    name: 'Isolated RLS',
    sub: 'Multi-tenant DB',
    icon: Lock,
    iconStyle: 'text-teal-700 bg-teal-50 border-teal-200/80',
  },
];

export default function LoginPage() {
  const [state, formAction, isPending] = useActionState(signInAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [slide, setSlide] = useState<0 | 1>(0);

  const activeGrid = slide === 0 ? SUITE_MODULES : SECURITY_PILLARS;

  return (
    <main className="min-h-screen bg-[#EFF3F3] bg-[radial-gradient(ellipse_at_top,_rgba(1,101,99,0.06),_transparent_60%)] flex flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      {/* Main Centered Tactile Split Card (Logo lives inside the box) */}
      <section className="w-full max-w-[1120px] bg-white rounded-[26px] border border-[#DCE4E4] card-3d overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:min-h-[640px]">
        {/* LEFT PANEL: Sweeping #016563 S-Curve + Pure White Module Pocket */}
        <div className="lg:col-span-6 relative bg-white flex flex-col justify-between overflow-hidden border-b lg:border-b-0 lg:border-r border-[#EAEFEF]">
          {/* Desktop S-Curve Background: strictly stays above y=36% and right of x=85% */}
          <div
            aria-hidden
            className="hidden lg:block absolute inset-0 pointer-events-none select-none"
          >
            <svg
              viewBox="0 0 600 660"
              preserveAspectRatio="none"
              className="w-full h-full"
            >
              <defs>
                <linearGradient id="sso-teal-wave" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#027370" />
                  <stop offset="55%" stopColor="#016563" />
                  <stop offset="100%" stopColor="#014B49" />
                </linearGradient>
                <pattern
                  id="sso-edu-pattern"
                  width="86"
                  height="86"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(-14)"
                >
                  <path
                    d="M20 33 L43 21 L66 33 L43 45 Z M30 39 V52 C30 56 56 56 56 52 V39"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="1.45"
                    strokeOpacity="0.11"
                    strokeLinejoin="round"
                  />
                </pattern>
              </defs>

              {/* Soft depth shadow beneath the wave */}
              <path
                d="M0,0 L600,0 L600,660 L548,660 C530,545 524,415 520,300 C516,236 494,220 432,220 C300,220 112,224 0,176 Z"
                fill="rgba(1, 68, 66, 0.08)"
                transform="translate(-4, 6)"
              />
              {/* Main #016563 S-Curve */}
              <path
                d="M0,0 L600,0 L600,660 L552,660 C534,545 528,415 524,300 C520,236 498,220 436,220 C305,220 115,224 0,176 Z"
                fill="url(#sso-teal-wave)"
              />
              <path
                d="M0,0 L600,0 L600,660 L552,660 C534,545 528,415 524,300 C520,236 498,220 436,220 C305,220 115,224 0,176 Z"
                fill="url(#sso-edu-pattern)"
              />
            </svg>
          </div>

          {/* Mobile & Tablet Top Banner (Logo inside the box) */}
          <div className="lg:hidden relative bg-gradient-to-br from-[#027370] via-[#016563] to-[#014B49] text-white px-6 pt-6 pb-10 overflow-hidden">
            <div
              aria-hidden
              className="absolute inset-0 opacity-10 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 2px 2px, #ffffff 1px, transparent 0)',
                backgroundSize: '20px 20px',
              }}
            />
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2.5 mb-5">
                <div className="h-9 w-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
                  <Building2 className="h-4 w-4 text-white" />
                </div>
                <div className="leading-tight">
                  <span className="block text-base font-bold tracking-tight text-white">
                    Smart School Office
                  </span>
                  <span className="block text-[9px] font-semibold tracking-[0.14em] uppercase text-white/75">
                    5-in-1 Operations Suite
                  </span>
                </div>
              </div>

              <p className="text-xs font-medium text-white/80">
                With your staff account
              </p>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-1 leading-snug">
                Get access to all Smart School Office modules
              </h1>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {SUITE_MODULES.map((m) => (
                  <span
                    key={m.name}
                    className="inline-flex items-center rounded-full bg-white/14 border border-white/20 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    {m.name}
                  </span>
                ))}
              </div>
            </div>

            <svg
              aria-hidden
              viewBox="0 0 400 28"
              preserveAspectRatio="none"
              className="absolute bottom-0 left-0 w-full h-5 block"
            >
              <path
                d="M0,28 L0,8 Q130,28 250,12 T400,6 L400,28 Z"
                fill="#ffffff"
              />
            </svg>
          </div>

          {/* Desktop Top Headline inside the #016563 Wave */}
          <div className="hidden lg:block relative z-10 px-9 pt-10 pb-2 text-white max-w-[430px]">
            <p className="text-[13px] font-medium text-white/80">
              With your staff account
            </p>
            <h1 className="text-[26px] xl:text-[28px] font-bold tracking-tight leading-[1.22] mt-1.5">
              Get access to all Smart School Office modules
            </h1>
          </div>

          {/* Desktop Lower-Left Pure White Pocket — strictly within 0..82% width & below wave */}
          <div className="hidden lg:flex relative z-10 flex-col justify-between flex-1 pl-8 pr-[18%] pt-24 pb-9">
            <div className="grid grid-cols-2 gap-3 xl:gap-3.5">
              {activeGrid.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.name}
                    className="flex items-center gap-2.5 xl:gap-3 rounded-2xl bg-white px-3 py-2.5 xl:px-3.5 xl:py-3 border border-[#E5ECEC] shadow-[0_2px_6px_rgba(16,26,26,0.04),0_10px_20px_-12px_rgba(1,101,99,0.18)] hover:-translate-y-0.5 hover:border-[#B8DCDA] transition-all min-w-0"
                  >
                    <div
                      className={`h-8 w-8 xl:h-9 xl:w-9 rounded-xl border flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] ${item.iconStyle}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] xl:text-[13px] font-semibold text-[#101A1A] leading-tight truncate">
                        {item.name}
                      </p>
                      <p className="text-[10.5px] xl:text-[11px] text-[#647474] mt-0.5 truncate">
                        {item.sub}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Dots */}
            <div className="mt-8 flex items-center gap-2.5 pl-1">
              {[0, 1].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlide(idx as 0 | 1)}
                  aria-label={
                    idx === 0 ? 'Show school modules' : 'Show built-in safeguards'
                  }
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    slide === idx
                      ? 'w-7 bg-[#016563]'
                      : 'w-2.5 bg-[#D1DCDC] hover:bg-[#9EB6B6]'
                  }`}
                />
              ))}
              <span className="ml-1.5 text-xs font-medium text-[#647474]">
                {slide === 0 ? '5-in-1 Modules' : 'Built-in Safeguards'}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Pure White Sign-In Workspace (Brand Header Inside Box) */}
        <div className="lg:col-span-6 bg-white px-6 py-8 sm:px-11 sm:py-11 lg:px-14 lg:py-12 flex flex-col justify-center">
          <div className="w-full max-w-[420px] mx-auto">
            {/* Desktop Brand Identity Inside the Box */}
            <div className="hidden lg:inline-flex items-center gap-3 mb-7 pb-6 border-b border-[#EDF2F2] w-full">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-b from-[#027875] to-[#015957] text-white flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_14px_-4px_rgba(1,101,99,0.45)]">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="leading-tight">
                <span className="block text-[19px] font-bold tracking-tight text-[#101A1A]">
                  Smart School<span className="text-[#016563]"> Office</span>
                </span>
                <span className="block text-[10px] font-semibold tracking-[0.14em] uppercase text-[#526161] mt-0.5">
                  5-in-1 Operations Suite
                </span>
              </div>
            </div>

            <div>
              <h2 className="text-[28px] font-bold tracking-tight text-[#101A1A]">
                Sign in
              </h2>
              <p className="text-sm text-[#526161] mt-1.5 leading-relaxed">
                Enter your school credentials. You will be automatically routed to your
                assigned Principal, Front-Office, or Faculty dashboard.
              </p>
            </div>

            {state.error && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {state.error}
              </div>
            )}

            <form action={formAction} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="email"
                  className="block text-[12px] font-semibold uppercase tracking-wider text-[#425252] mb-2"
                >
                  School Email Address
                </label>
                <div className="relative">
                  <Mail className="h-[17px] w-[17px] text-[#7C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="office@school.test"
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white pl-10 pr-4 py-3 text-[15px] text-[#101A1A] placeholder:text-[#94A3A3] shadow-[inset_0_1px_2px_rgba(16,26,26,0.04)] focus:border-[#016563] focus:outline-none focus:ring-4 focus:ring-[#016563]/12 transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-[12px] font-semibold uppercase tracking-wider text-[#425252] mb-2"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-[17px] w-[17px] text-[#7C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white pl-10 pr-11 py-3 text-[15px] text-[#101A1A] placeholder:text-[#94A3A3] shadow-[inset_0_1px_2px_rgba(16,26,26,0.04)] focus:border-[#016563] focus:outline-none focus:ring-4 focus:ring-[#016563]/12 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#7C8C8C] hover:text-[#101A1A] hover:bg-[#F3F6F6] transition cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[17px] w-[17px]" />
                    ) : (
                      <Eye className="h-[17px] w-[17px]" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full btn-3d-brand inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-60 text-white font-semibold py-3.5 px-5 text-[15px] cursor-pointer"
                >
                  {isPending ? (
                    'Signing in...'
                  ) : (
                    <>
                      Sign in to Workspace
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>

            <div className="mt-7 pt-5 border-t border-[#EDF2F2] flex items-center justify-center gap-2 text-xs text-[#647474]">
              <ShieldCheck className="h-4 w-4 text-[#016563] shrink-0" />
              <span>Protected by role-based access &amp; multi-tenant school isolation</span>
            </div>
          </div>
        </div>
      </section>

      {/* Subtle Bottom Footer */}
      <footer className="w-full max-w-[1120px] pt-6 flex items-center justify-center gap-3 text-xs text-[#647474]">
        <span>Smart School Office</span>
        <span className="text-[#CBD6D6]">|</span>
        <span>Protected Staff Portal</span>
      </footer>
    </main>
  );
}
