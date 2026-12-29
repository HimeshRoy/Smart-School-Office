"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PageTransitionSkeleton } from "@/components/ui/PageTransitionSkeleton";

import {
  Bell,
  CalendarRange,
  Camera,
  ChevronRight,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  PhoneCall,
  Search,
  Users,
  X,
} from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import type { AppUser, School } from "@/types/database";

export interface ShellAlerts {
  pendingDrafts: number;
  overdueFees: number;
  newLeads: number;
}

interface NavItem {
  label: string;
  shortLabel: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
}

function getNavItems(role: AppUser["role"]): NavItem[] {
  if (role === "principal") {
    return [
      {
        label: "Command Center",
        shortLabel: "Overview",
        href: "/principal",
        icon: LayoutDashboard,
        keywords: "dashboard analytics kpi fees attendance leads",
      },
      {
        label: "Academics",
        shortLabel: "Session",
        href: "/principal/academics",
        icon: CalendarRange,
        keywords: "academic year session start end class section room capacity",
      },
      {
        label: "Teachers",
        shortLabel: "Teachers",
        href: "/principal/teachers",
        icon: GraduationCap,
        keywords: "faculty staff assign class add teacher password",
      },
      {
        label: "Transfer Certs",
        shortLabel: "TC",
        href: "/principal/tc",
        icon: FileCheck2,
        keywords: "tc transfer certificate leaving pdf student",
      },
    ];
  }

  if (role === "admin") {
    return [
      {
        label: "Dashboard",
        shortLabel: "Home",
        href: "/admin",
        icon: LayoutDashboard,
        keywords: "home overview desk calendar summary",
      },
      {
        label: "Students",
        shortLabel: "Students",
        href: "/admin/students",
        icon: Users,
        keywords: "roster directory csv import roll list",
      },
      {
        label: "Attendance",
        shortLabel: "Attend",
        href: "/admin/attendance",
        icon: Camera,
        keywords: "register photo vision ai absent whatsapp alert",
      },
      {
        label: "Fee Ledger",
        shortLabel: "Fees",
        href: "/admin/fees",
        icon: IndianRupee,
        keywords: "payments dues partial receipt pdf reminders cron",
      },
      {
        label: "Report Cards",
        shortLabel: "Reports",
        href: "/admin/reports",
        icon: FileSpreadsheet,
        keywords: "exam marks csv pdf marksheet grades",
      },
      {
        label: "Circulars",
        shortLabel: "Notices",
        href: "/admin/circulars",
        icon: Megaphone,
        keywords: "notices broadcast whatsapp drafts approval",
      },
      {
        label: "Admission Calls",
        shortLabel: "Calls",
        href: "/admin/leads",
        icon: PhoneCall,
        keywords: "voice ai leads crm campus visit brochure",
      },
    ];
  }

  return [
    {
      label: "My Class",
      shortLabel: "Class",
      href: "/faculty",
      icon: LayoutDashboard,
      keywords: "attendance history students class",
    },
    {
      label: "Upload Marks",
      shortLabel: "Marks",
      href: "/faculty/marks",
      icon: FileSpreadsheet,
      keywords: "exam csv grades report cards",
    },
    {
      label: "Draft Circular",
      shortLabel: "Notice",
      href: "/faculty/circulars",
      icon: Megaphone,
      keywords: "notice announcement draft parent",
    },
  ];
}

const ROLE_LABEL: Record<AppUser["role"], string> = {
  principal: "Principal",
  admin: "Front-Office",
  faculty: "Faculty",
};

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function LiveLocalClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const kickoff = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(id);
    };
  }, []);

  if (!now) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-[#F3F7F7] px-3 py-1.5 text-xs font-mono font-semibold text-[#556666] tabular-nums">
        <Clock className="h-3.5 w-3.5 text-[#016563]" />
        <span>--:--</span>
      </div>
    );
  }

  const timeShort = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(now);

  const timeFull = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(now);

  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(now);

  return (
    <div
      title={`Local time: ${dateLabel}, ${timeFull}`}
      className="inline-flex items-center gap-2 rounded-full bg-[#F2F7F7] px-3 py-1.5 text-xs text-[#101A1A] tabular-nums shrink-0"
    >
      <Clock className="h-3.5 w-3.5 text-[#016563] shrink-0" />
      <span className="font-mono font-semibold sm:hidden">{timeShort}</span>
      <span className="hidden sm:inline font-mono font-semibold">
        {timeFull}
      </span>
      <span className="hidden xl:inline text-[#C2D0D0]">|</span>
      <span className="hidden xl:inline text-[11px] font-medium text-[#556666]">
        {dateLabel}
      </span>
    </div>
  );
}

export function DashboardShell({
  user,
  school,
  alerts,
  children,
}: {
  user: AppUser;
  school: School;
  alerts: ShellAlerts;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingNav, setPendingNav] = useState<{
    from: string;
    to: string;
  } | null>(null);

  const isNavigating = Boolean(pendingNav && pendingNav.from === pathname);
  const activeHref = isNavigating && pendingNav ? pendingNav.to : pathname;

  const navItems = useMemo(() => getNavItems(user.role), [user.role]);
  const currentItem =
    navItems.find((i) => i.href === activeHref) || navItems[0];
  const mobileBarItems = navItems.slice(0, 4);
  const totalAlerts =
    alerts.pendingDrafts + alerts.overdueFees + alerts.newLeads;

  const filteredNav = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.keywords.toLowerCase().includes(q),
    );
  }, [navItems, searchQuery]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function handleNavClick(href: string) {
    setMobileOpen(false);
    if (href !== pathname) {
      setPendingNav({ from: pathname, to: href });
    }
  }

  const sidebarInner = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#015D5B] via-[#014E4C] to-[#013B3A] text-white select-none">
      <div className="flex items-center justify-between px-5 pt-6 pb-5">
        <Link
          href={navItems[0]?.href || "/"}
          onClick={() => handleNavClick(navItems[0]?.href || "/")}
          className="flex items-center gap-3 min-w-0"
        >
          <div className="relative h-11 w-11 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-[0_8px_18px_rgba(0,0,0,0.22)] ring-1 ring-white/40 overflow-hidden">
            {school.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={school.logo_url}
                alt={school.name}
                className="h-full w-full object-contain"
              />
            ) : (
              <Image
                src="/images/school-crest.png"
                alt="School crest"
                width={36}
                height={36}
                priority
                className="h-full w-full object-contain"
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[14.5px] font-extrabold tracking-tight text-white truncate leading-tight">
              SMART SCHOOL
            </p>
            <p className="text-[11px] text-[#BFE3E1] truncate mt-0.5 font-medium">
              {school.name}
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-xl text-white/75 hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-3.5 py-2 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const active = activeHref === item.href;
          const loadingThis = isNavigating && pendingNav?.to === item.href;
          const Icon = item.icon;
          const badge =
            item.href === "/admin/circulars" && alerts.pendingDrafts > 0
              ? alerts.pendingDrafts
              : item.href === "/admin/fees" && alerts.overdueFees > 0
                ? alerts.overdueFees
                : item.href === "/admin/leads" && alerts.newLeads > 0
                  ? alerts.newLeads
                  : 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              onClick={() => handleNavClick(item.href)}
              className={`group flex items-center justify-between rounded-2xl px-4 py-3 text-[13.5px] font-medium transition-colors duration-150 ${
                active
                  ? "bg-white text-[#016563] font-semibold shadow-[0_8px_20px_-6px_rgba(0,0,0,0.3)]"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                {loadingThis ? (
                  <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin text-[#016563]" />
                ) : (
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      active
                        ? "text-[#016563]"
                        : "text-white/65 group-hover:text-white"
                    }`}
                  />
                )}
                <span className="truncate">{item.label}</span>
              </span>

              {badge > 0 && (
                <span
                  className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active
                      ? "bg-[#E7F3F2] text-[#016563]"
                      : "bg-[#EAB54F] text-[#101A1A]"
                  }`}
                >
                  {badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-5 mt-2 border-t border-white/10 space-y-3">
        <div className="flex items-center gap-3 px-1">
          <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#EAB54F] to-[#D49A2A] text-[#101A1A] text-xs font-extrabold flex items-center justify-center shrink-0 shadow-sm">
            {getInitials(user.full_name)}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {user.full_name}
            </p>
            <p className="text-[11px] text-white/65 truncate">
              {ROLE_LABEL[user.role]}
              {user.assigned_class ? ` · ${user.assigned_class}` : ""}
            </p>
          </div>
        </div>

        <form action={signOutAction}>
          <button
            type="submit"
            className="w-full flex items-center gap-3 rounded-2xl px-4 py-2.5 text-[13px] font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#ECF1F1] px-2.5 pb-4 sm:px-4 lg:px-5">
      <div className="mx-auto flex w-full max-w-[1540px] items-start gap-4 lg:gap-5">
        <aside className="hidden lg:block w-[244px] shrink-0 sticky top-5 mt-5 h-[calc(100vh-2.5rem)] rounded-[26px] overflow-hidden sidebar-float">
          {sidebarInner}
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex p-2.5">
            <div
              className="fixed inset-0 bg-[#101A1A]/50"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 w-[264px] max-w-[82vw] h-full rounded-[26px] overflow-hidden shadow-2xl">
              {sidebarInner}
            </div>
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          <div className="sticky top-0 z-30 bg-[#ECF1F1] pt-2.5 pb-3.5 sm:pt-4 sm:pb-4 lg:pt-5 lg:pb-5">
            <header className="h-[64px] rounded-[22px] bg-white px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 surface-card">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="lg:hidden h-9 w-9 rounded-xl bg-[#F3F7F7] hover:bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="flex items-center gap-2.5 min-w-0">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight text-[#101A1A] truncate">
                    {currentItem?.label || "Dashboard"}
                  </h1>
                  {isNavigating && (
                    <Loader2 className="h-4 w-4 animate-spin text-[#016563] shrink-0" />
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden md:flex items-center justify-between gap-3 flex-1 max-w-md rounded-full bg-[#F3F7F7] hover:bg-[#EBF2F2] px-4 py-2.5 text-xs text-[#7C8C8C] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Search className="h-4 w-4 text-[#7C8C8C] shrink-0" />
                  <span className="truncate">
                    Search students, fees, attendance, reports...
                  </span>
                </span>
                <kbd className="rounded-md bg-white px-2 py-0.5 text-[10px] font-mono font-semibold text-[#556666] shadow-2xs">
                  Ctrl K
                </kbd>
              </button>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search workspace"
                  className="md:hidden h-9 w-9 rounded-full bg-[#F3F7F7] text-[#556666] flex items-center justify-center cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                </button>

                <LiveLocalClock />

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNotifOpen((v) => !v)}
                    aria-label="Notifications"
                    className="relative h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-[#F3F7F7] hover:bg-[#E7F3F2] text-[#556666] hover:text-[#016563] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Bell className="h-[18px] w-[18px]" />
                    {totalAlerts > 0 && (
                      <span className="absolute top-0.5 right-0.5 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                        {totalAlerts}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setNotifOpen(false)}
                      />
                      <div className="absolute right-0 mt-2.5 w-72 sm:w-80 rounded-2xl bg-white shadow-2xl ring-1 ring-[#E4EBEB] z-50 overflow-hidden">
                        <div className="px-4 py-3 border-b border-[#EEF3F3] flex items-center justify-between">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#101A1A]">
                            Action Alerts
                          </p>
                          <span className="text-[11px] font-semibold text-[#016563]">
                            {totalAlerts} active
                          </span>
                        </div>
                        <div className="divide-y divide-[#EEF3F3]">
                          {totalAlerts === 0 ? (
                            <p className="p-4 text-xs text-[#647474] text-center">
                              All caught up! No pending drafts or overdue
                              alerts.
                            </p>
                          ) : (
                            <>
                              {alerts.pendingDrafts > 0 && (
                                <Link
                                  href="/admin/circulars"
                                  onClick={() => {
                                    setNotifOpen(false);
                                    handleNavClick("/admin/circulars");
                                  }}
                                  className="flex items-center justify-between px-4 py-3 hover:bg-[#F4F8F8]"
                                >
                                  <div>
                                    <p className="text-xs font-semibold text-[#101A1A]">
                                      {alerts.pendingDrafts} Circular Draft(s)
                                    </p>
                                    <p className="text-[11px] text-[#647474]">
                                      Waiting for office approval
                                    </p>
                                  </div>
                                  <ChevronRight className="h-4 w-4 text-[#839494]" />
                                </Link>
                              )}
                              {alerts.overdueFees > 0 && (
                                <Link
                                  href="/admin/fees"
                                  onClick={() => {
                                    setNotifOpen(false);
                                    handleNavClick("/admin/fees");
                                  }}
                                  className="flex items-center justify-between px-4 py-3 hover:bg-[#F4F8F8]"
                                >
                                  <div>
                                    <p className="text-xs font-semibold text-[#101A1A]">
                                      {alerts.overdueFees} Overdue Fee(s)
                                    </p>
                                    <p className="text-[11px] text-[#647474]">
                                      Send WhatsApp reminders
                                    </p>
                                  </div>
                                  <ChevronRight className="h-4 w-4 text-[#839494]" />
                                </Link>
                              )}
                              {alerts.newLeads > 0 && (
                                <Link
                                  href="/admin/leads"
                                  onClick={() => {
                                    setNotifOpen(false);
                                    handleNavClick("/admin/leads");
                                  }}
                                  className="flex items-center justify-between px-4 py-3 hover:bg-[#F4F8F8]"
                                >
                                  <div>
                                    <p className="text-xs font-semibold text-[#101A1A]">
                                      {alerts.newLeads} New Admission Lead(s)
                                    </p>
                                    <p className="text-[11px] text-[#647474]">
                                      Review Voice AI enquiry
                                    </p>
                                  </div>
                                  <ChevronRight className="h-4 w-4 text-[#839494]" />
                                </Link>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div
                  title={`${user.full_name} (${ROLE_LABEL[user.role]})`}
                  className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-gradient-to-br from-[#027875] to-[#014C4A] text-white text-xs font-bold flex items-center justify-center shadow-sm shrink-0"
                >
                  {getInitials(user.full_name)}
                </div>
              </div>
            </header>
          </div>

          <main className="w-full min-w-0 pb-24 lg:pb-6">
            {isNavigating ? <PageTransitionSkeleton /> : children}
          </main>
        </div>
      </div>

      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-[#101A1A]/50">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-[#EEF3F3]">
              <Search className="h-4 w-4 text-[#016563]" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to module (Fees, Attendance, Report Cards)..."
                className="flex-1 text-sm text-[#101A1A] placeholder:text-[#8E9E9E] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-[#7C8C8C] hover:text-[#101A1A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-2 max-h-72 overflow-y-auto">
              {filteredNav.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#647474]">
                  No matching module found.
                </p>
              ) : (
                filteredNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery("");
                        handleNavClick(item.href);
                        router.push(item.href);
                      }}
                      className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm text-[#101A1A] hover:bg-[#E7F3F2] hover:text-[#016563] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-[#016563]" />
                        <span className="font-medium">{item.label}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#839494]" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {mobileBarItems.length > 1 && (
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-3 inset-x-3 z-40 rounded-2xl bg-white px-2 py-1.5 surface-card ring-1 ring-[#E4EBEB]"
        >
          <div className="grid grid-cols-5 gap-1">
            {mobileBarItems.map((item) => {
              const active = activeHref === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => handleNavClick(item.href)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors ${
                    active
                      ? "text-[#016563] bg-[#E7F3F2] font-semibold"
                      : "text-[#556666]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">{item.shortLabel}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium text-[#556666] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
              <span>More</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
