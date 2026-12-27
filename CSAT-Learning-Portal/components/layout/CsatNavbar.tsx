'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Home, BookOpen, FileText, Trophy, Users, GraduationCap, Inbox, ChevronDown, Wallet, ChartNoAxesCombined,
  Calendar, ClipboardCheck, GitBranch, DollarSign, Info, LogOut, Menu, X, Sun, Moon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { billingLinks, billingSection } from '@/features/billing/navigation';
import { cn } from '@/lib/utils';

/* ================================================================
   CSAT Floating Pill Navbar — exact csatoj.vn style (Design Token Compliant)
   ================================================================ */

// ── Nav item definition ─────────────────────────────────────────
interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  iconColor: string;
  activeBg: string;
  activeText: string;
  children?: { href: string; label: string }[];
}

// ── Admin nav items ─────────────────────────────────────────────
const adminNavItems: NavItem[] = [
  { href: '/admin/dashboard',   label: 'Trang chủ',      icon: Home,          iconColor: '#38a9f0', activeBg: 'rgba(56,169,240,0.12)',  activeText: '#1272b8' },
  { href: '/admin/students',    label: 'Học sinh',        icon: Users,         iconColor: '#7d2fc4', activeBg: 'rgba(125,47,196,0.12)',  activeText: '#6f29ae', children: [{ href: '/admin/parents', label: 'Tra cứu phụ huynh' }, ...(process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'?[]:[{href:'/admin/oj/access', label:'Liên kết CSATOJ'}])] },
  { href: '/admin/consultations', label: 'Đăng ký & tư vấn', icon: Inbox, iconColor: '#108a51', activeBg: 'rgba(16,138,81,0.12)', activeText: '#0e7a47' },
  { href: '/admin/tutors',      label: 'Gia sư',         icon: GraduationCap, iconColor: '#108a51', activeBg: 'rgba(16,138,81,0.12)',   activeText: '#0e7a47',
  },
  { href: '/admin/classes',     label: 'Lớp học',        icon: Calendar,      iconColor: '#2b50e0', activeBg: 'rgba(43,80,224,0.12)',   activeText: '#2b50e0',
    children: [{ href: '/admin/programs', label: 'Chương trình học' }, { href: '/admin/learning', label: 'Nhận xét tháng' }]
  },
  ...(process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'?[{
    href:'/admin/quality', label:'Kiểm soát giảng dạy', icon:ClipboardCheck, iconColor:'#b25514',activeBg:'rgba(178,85,20,.12)',activeText:'#a94c12',
  },{
    href:'/admin/oj/access', label:'CSATOJ', icon:Trophy, iconColor:'#087e74',activeBg:'rgba(8,126,116,.12)',activeText:'#087e74',
    children:[{href:'/admin/oj/access?kind=student',label:'Liên kết tài khoản'},{href:'/admin/oj/access?kind=class',label:'Tổ chức của lớp'},
      {href:'/admin/oj/access?view=audit',label:'Đối soát quyền'},{href:'/admin/oj/access?view=history',label:'Nhật ký'}]
  }]:[]),
  { href: '/admin/billing',     label: 'Kế toán',        icon: FileText,      iconColor: '#ee4f2e', activeBg: 'rgba(238,79,46,0.12)',   activeText: '#c43a1c' },
  ...(process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'?[{
    href:'/admin/reports',label:'Báo cáo',icon:ChartNoAxesCombined,iconColor:'#08796f',activeBg:'rgba(8,121,111,.12)',activeText:'#08796f',
  }]:[]),
];

const compactAdmin = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' &&
  process.env.NEXT_PUBLIC_CSAT_COMPACT_ADMIN !== '0';
const compactSections: Record<string, Pick<NavItem, 'label' | 'children'>> = {
  '/admin/dashboard': { label: 'Trang chủ' },
  '/admin/students': { label: 'Học viên', children: [
    { href: '/admin/consultations', label: 'Đăng ký & tư vấn' },
    { href: '/admin/parents', label: 'Tra cứu phụ huynh' },
  ] },
  '/admin/tutors': { label: 'Gia sư' },
  '/admin/classes': { label: 'Lớp học', children: [
    { href: '/admin/programs', label: 'Chương trình học' }, { href: '/admin/learning', label: 'Nhận xét tháng' },
    { href: '/admin/quality', label: 'Kiểm soát giảng dạy' },
  ] },
  '/admin/billing': { label: 'Tài chính', children: billingLinks },
  '/admin/reports': { label: 'Báo cáo', children: [
    { href: '/admin/reports?tab=students', label: 'Học viên' },
    { href: '/admin/reports?tab=tutors', label: 'Gia sư' },
    { href: '/admin/reports?tab=classes', label: 'Lớp học' },
    { href: '/admin/reports?tab=finance', label: 'Báo cáo tài chính' },
  ] },
};
const compactNav = adminNavItems.filter(item => compactSections[item.href])
  .map(item => ({ ...item, ...compactSections[item.href] }));

// ── Tutor nav items ─────────────────────────────────────────────
const tutorNavItems: NavItem[] = [
  { href: '/tutor/dashboard', label: 'Trang chủ', icon: Home, iconColor: '#38a9f0', activeBg: 'rgba(56,169,240,0.12)', activeText: '#1272b8' },
  { href: '/tutor/classes', label: 'Lớp giảng dạy', icon: BookOpen, iconColor: '#2b50e0', activeBg: 'rgba(43,80,224,0.12)', activeText: '#2b50e0' },
  { href: '/tutor/salary', label: 'Thu nhập', icon: Wallet, iconColor: '#108a51', activeBg: 'rgba(16,138,81,0.12)', activeText: '#0e7a47' },
];

function tutorSection(path: string) {
  switch (path.split('/')[2]) {
    case 'oj':
    case 'reviews':
    case 'students':
      return '/tutor/classes';
    case 'payments':
      return '/tutor/salary';
    default:
      return path;
  }
}

// ── Guest/Landing nav items ─────────────────────────────────────
const guestNavItems: NavItem[] = [
 { href: '/', label: 'Giới thiệu', icon: Home, iconColor: '#2b50e0', activeBg: '', activeText: '' },
 { href: '/roadmap', label: 'Lộ trình học tập', icon: BookOpen, iconColor: '#2b50e0', activeBg: '', activeText: '' },
 { href: 'https://csatoj.vn', label: 'CSATOJ', icon: Trophy, iconColor: '#b45309', activeBg: '', activeText: '' },
 { href: '/roadmap#consultation', label: 'Tư vấn', icon: Info, iconColor: '#108a51', activeBg: '', activeText: '' },
 { href: '/login', label: 'Phụ huynh', icon: Users, iconColor: '#7d2fc4', activeBg: '', activeText: '' },
 { href: '/tutor', label: 'Gia sư', icon: GraduationCap, iconColor: '#108a51', activeBg: '', activeText: '' },
];

// ── Props ───────────────────────────────────────────────────────
interface CsatNavbarProps {
  variant: 'admin' | 'tutor' | 'login' | 'guest';
  user?: {
    name: string;
    role: string;
    initials: string;
  };
}

// ── Theme Toggle ────────────────────────────────────────────────
function CsatThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isDark = mounted ? (resolvedTheme === 'dark') : false;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Chuyển đổi sáng/tối"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      title="Chuyển đổi giao diện"
      className="shrink-0 relative box-border w-12 h-[26px] mx-1 px-0 border border-border rounded-full bg-secondary shadow-inner cursor-pointer transition-colors"
    >
      <span
        className={cn(
          "absolute top-0.5 w-5 h-5 rounded-full bg-card shadow-sm flex items-center justify-center text-[11px] transition-all duration-200",
          isDark ? "left-6" : "left-0.5"
        )}
      >
        {isDark
          ? <Moon className="w-3 h-3 text-primary" />
          : <Sun className="w-3 h-3 text-amber-500" />
        }
      </span>
    </button>
  );
}

function Account({ user, active, admin }: { admin?: boolean; user: NonNullable<CsatNavbarProps['user']>; active: boolean }) {
  const trigger = useRef<HTMLButtonElement>(null);
  function accountOffset() {
    const button = trigger.current;
    const bar = button?.closest('nav');
    return button && bar ? bar.getBoundingClientRect().bottom - button.getBoundingClientRect().bottom + 8 : 12;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        aria-label={'Tài khoản của ' + user.name}
        className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-2 text-sm font-bold hover:bg-accent/60 data-popup-open:bg-accent', active && 'text-primary')}
      >
        <span className="flex size-8 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-xs font-bold text-primary">
          {user.initials}
        </span>
        <span className="hidden max-w-40 truncate min-[1200px]:block">{user.name}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={accountOffset} className="w-52 rounded-xl p-1.5">
        <p className="truncate px-3 py-2 text-xs font-medium text-muted-foreground min-[1200px]:hidden">{user.name}</p>
        {admin ? <>
          <DropdownMenuItem render={<Link href="/admin/oj/access" />} className="min-h-11 cursor-pointer font-semibold">
            Thiết lập CSATOJ
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/admin/settings" />} className="min-h-11 cursor-pointer font-semibold">
            Cài đặt chung
          </DropdownMenuItem>
        </> : <DropdownMenuItem render={<Link href="/tutor/profile" />} aria-current={active ? 'page' : undefined}
          className="min-h-11 cursor-pointer gap-3 rounded-lg px-3 font-semibold no-underline data-highlighted:bg-accent">
          <GraduationCap /> Hồ sơ của tôi
        </DropdownMenuItem>}
        <DropdownMenuSeparator />
        <form action="/api/auth/signout" method="POST">
          <DropdownMenuItem nativeButton render={<button type="submit" />} variant="destructive"
            className="min-h-11 w-full cursor-pointer gap-3 rounded-lg px-3 font-semibold data-highlighted:bg-destructive/10">
            <LogOut /> Đăng xuất
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MobileSubmenu({ children, close }: { children: NonNullable<NavItem['children']>; close: () => void }) {
  const path = usePathname();
  const params = useSearchParams();
  let active = path;
  if (path === '/admin/billing') {
    const section = billingSection(params.get('view'));
    if (section) active += '?view=' + section;
  } else if (path === '/admin/reports') {
    active += '?tab=' + params.get('tab');
  }
  return children.map(child => (
    <Link key={child.href} href={child.href} onClick={close}
      aria-current={active === child.href ? 'page' : undefined}
      className={cn(
        "flex items-center h-9 rounded-lg pl-8 pr-3 text-[13px] font-semibold no-underline transition-colors cursor-pointer",
        active === child.href ? "text-primary font-bold" : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
      )}>
      {child.label}
    </Link>
  ));
}

// ── Main Navbar Component ───────────────────────────────────────
export function CsatNavbar({ variant, user }: CsatNavbarProps) {
  const pathname = usePathname();
  const parent = variant === 'admin' && compactAdmin
    ? compactNav.find(item => item.children?.some(child => child.href === pathname))
    : undefined;
  const current = variant === 'tutor' ? tutorSection(pathname) : parent?.href ?? pathname;
  const [mobileSection, setMobileSection] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  // Select nav items by variant
  const navItems = variant === 'admin' ? (compactAdmin ? compactNav : adminNavItems)
                 : variant === 'tutor' ? tutorNavItems
                 : variant === 'guest' ? guestNavItems
                 : [];

  // Close mobile menu on route change
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Close on outside click
  useEffect(() => {
    if (!mobileOpen) return;
    const handler = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [mobileOpen]);

  return (
    <nav
      ref={navRef}
      aria-label={variant === 'tutor' ? 'Điều hướng gia sư' : undefined}
      onKeyDown={e => { if(e.key === "Escape") { setMobileOpen(false); navRef.current?.querySelector<HTMLButtonElement>(".csat-navicon")?.focus(); } }}
      className="fixed top-2.5 left-3 right-3 pointer-events-none"
      style={{ zIndex: 500 }}
    >
      {/* ── Pill container ── */}
      <div
        id="nav-container"
        className="pointer-events-auto mx-auto h-[58px] bg-card/95 backdrop-blur-md border border-border rounded-full shadow-sm flex items-center px-3 gap-0"
      >
        {/* ── Hamburger — mobile ── */}
        {variant !== 'tutor' && <button
          onClick={() => {
            setMobileSection(current);
            setMobileOpen(!mobileOpen);
          }}
          className="csat-navicon text-foreground p-2 bg-transparent border-none cursor-pointer transition-colors rounded-full"
          aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={mobileOpen}
          aria-controls="csat-mobile-navigation"
          style={{ display: 'none' }}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>}

        {/* ── Logo ── */}
        <Link
          href={variant === 'admin' ? '/admin/dashboard' : variant === 'tutor' ? '/tutor/dashboard' : '/'}
          className="flex items-center px-2 py-0 h-11 bg-transparent no-underline shrink-0"
        >
          <Image
            src="/icon/csat-nav-logo.png"
            alt="CSAT"
            width={30}
            height={30}
            className="h-[30px] w-auto rounded-lg block"
            unoptimized
          />
        </Link>

        {/* ── Nav items — desktop ── */}
        <ul
          id="nav-list"
          className="csat-nav-list flex items-center m-0 p-0 min-w-0 list-none flex-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isExternal = item.href.startsWith('http');
            const isActive = !isExternal && (item.href === '/' ? current === '/' : current.startsWith(item.href));
            const hasSubmenu = item.children && item.children.length > 0;

            return (
              <li
                key={item.href}
                className="block relative"
                onFocus={() => hasSubmenu && setOpenSubmenu(item.href)}
                onBlur={e => {
                  if (!e.currentTarget.contains(e.relatedTarget))
                    setOpenSubmenu(open => open === item.href ? null : open);
                }}
                onKeyDown={e => { if(e.key === "Escape") { setOpenSubmenu(null); e.stopPropagation(); } }}
                onMouseEnter={() => hasSubmenu && setOpenSubmenu(item.href)}
                onMouseLeave={() => hasSubmenu && setOpenSubmenu(null)}
              >
                  {item.href.startsWith('http') ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        "flex items-center gap-1.5 no-underline font-heading font-bold text-[13.5px] px-3.5 h-[38px] rounded-full mx-0.5 whitespace-nowrap transition-colors cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent/50"
                      )}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: item.iconColor }} />
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      href={item.href}
                      aria-current={isActive ? (pathname === item.href ? 'page' : 'location') : undefined}
                      className={cn(
                        "flex items-center gap-1.5 no-underline font-heading font-bold text-[13.5px] px-3.5 h-[38px] rounded-full mx-0.5 whitespace-nowrap transition-colors cursor-pointer",
                        isActive
                          ? "bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-foreground font-extrabold"
                          : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                      )}
                    >
                      <Icon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: isActive ? undefined : item.iconColor }}
                      />
                      {item.label}
                      {compactAdmin && hasSubmenu && <ChevronDown className="size-3" aria-hidden />}
                    </Link>
                  )}

                {/* ── Submenu dropdown ── */}
                {hasSubmenu && openSubmenu === item.href && (
                  <ul
                    className="absolute top-full left-1 min-w-[12em] bg-card border border-border rounded-xl shadow-lg p-1.5 m-0 list-none z-510 animate-fade-in"
                  >
                    {/* Invisible hover bridge */}
                    <div className="absolute left-0 right-0 bottom-full h-2" />
                    {item.children!.map((child) => (
                      <li key={child.href} className="block">
                        <Link
                          href={child.href}
                          className="flex items-center h-9 rounded-lg px-3 text-[13px] font-semibold text-muted-foreground hover:text-foreground hover:bg-accent/50 no-underline transition-colors cursor-pointer"
                        >
                          {child.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        {/* ── Right section: user links ── */}
        <div
          id="user-links"
          className="flex items-center gap-0.5 ml-auto shrink-0"
        >
          {/* Theme toggle */}
          <CsatThemeToggle />

          {user && variant === 'admin' ? (
            <Account user={user} admin active={pathname === '/admin/oj/access' || pathname === '/admin/settings'} />
          ) : user && variant === 'tutor' ? (
            <Account user={user} active={pathname === '/tutor/profile'} />
          ) : user ? (
            <div className="flex items-center gap-1">
              <div
                className="flex items-center gap-1.5 py-1.5 px-3 rounded-full cursor-pointer hover:bg-accent/50 transition-colors font-heading font-bold text-[13px] text-foreground"
              >
                <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-[11px] font-bold text-primary select-none">
                  {user.initials}
                </div>
                <span className="csat-nav-username whitespace-nowrap">{user.name}</span>
              </div>

              {/* Logout */}
              <form action="/api/auth/signout" method="POST" className="m-0">
                <button
                  type="submit"
                  title="Đăng xuất"
                  className="flex items-center justify-center w-8 h-8 rounded-full border-none bg-transparent text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          ) : variant === 'guest' || variant === 'login' ? (
            /* ── Not logged in: guest/login specific buttons can go here if needed ── */
            null
          ) : null}
        </div>
      </div>

      {/* ── Mobile dropdown menu ── */}
      {mobileOpen && (
        <ul
          id="csat-mobile-navigation"
          className="csat-mobile-menu pointer-events-auto fixed top-16 left-2 w-60 bg-card border border-border rounded-2xl shadow-xl p-2 m-0 list-none z-510 animate-fade-in"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isExternal = item.href.startsWith('http');
            const isActive = !isExternal && (item.href === '/' ? current === '/' : current.startsWith(item.href));

            return (
              <li key={item.href} className="relative">
                {isExternal ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 no-underline font-heading font-bold text-[13.5px] px-3.5 h-10 rounded-xl transition-colors cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent/50"
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: item.iconColor }} />
                    {item.label}
                  </a>
                ) : (
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2 no-underline font-heading font-bold text-[13.5px] px-3.5 h-10 rounded-xl transition-colors cursor-pointer",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: item.iconColor }} />
                    {item.label}
                  </Link>
                )}
                {compactAdmin && item.children && (
                  <button type="button" aria-label={'Mục con của ' + item.label}
                    aria-expanded={mobileSection === item.href}
                    className="absolute top-0 right-0 grid size-10 place-items-center rounded-xl hover:bg-accent"
                    onClick={() => setMobileSection(mobileSection === item.href ? '' : item.href)}>
                    <ChevronDown className={cn('size-4', mobileSection === item.href && 'rotate-180')} />
                  </button>
                )}
                {(!compactAdmin || mobileSection === item.href) && item.children && (
                  <MobileSubmenu close={() => setMobileOpen(false)}>{item.children}</MobileSubmenu>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* ── Responsive CSS — show hamburger, hide nav-list on mobile ── */}
      <style>{variant === 'tutor' ? `
        @media (max-width: 760px) {
          #nav-container { flex-wrap: wrap; height: auto; border-radius: 18px; padding: 2px 5px 5px; }
          #nav-list { order: 3; flex-basis: 100%; justify-content: center; }
          #nav-list li { flex: 1 0 auto; }
          #nav-list a { justify-content: center; height: 42px; padding: 0 4px; border-radius: 12px; }
        }
        @media (max-width: 390px) {
          #nav-list a { font-size: 12.5px; }
          #nav-list svg { display: none; }
        }
      ` : `
        ${variant==='admin' && process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1' ? `
          @media(min-width:1200px) and (max-width:1499px) {
             #nav-list > li > a, #nav-list > li > button {padding-left:7px;padding-right:7px;font-size:13px}
             #nav-container .csat-nav-username {display:none}
          }
          @media(min-width:1200px) and (max-width:1319px) {#nav-list > li > a svg {display:none}}
          #csat-mobile-navigation {max-height:calc(100dvh - 80px);overflow:auto}
        ` : ''}
        @media (max-width: ${variant === 'admin' ? 1199 : 760}px) {
          .csat-navicon { display: flex !important; }
          .csat-nav-list { display: none !important; }
          .csat-nav-username { display: none !important; }
          #nav-container {
            height: 48px !important;
            border-radius: 16px !important;
            padding: 0 6px !important;
          }
        }
      `}</style>
    </nav>
  );
}
