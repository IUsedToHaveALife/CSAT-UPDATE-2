'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Menu, X, Sun, Moon, MessageCircle, ArrowUpRight, Bell, BookOpen, Send, Trophy, UsersRound, Newspaper, MessageSquareText, Mail } from 'lucide-react';
import { RoadmapNavigation } from './RoadmapNavigation';
import { publicContactChannels, publicContactEmail } from '@/lib/public-contact';
export function PublicNavigation() {
    const path = usePathname(), { resolvedTheme, setTheme } = useTheme();
    const [menu, setMenu] = useState(false), [dock, setDock] = useState(false), [mounted, setMounted] = useState(false);
    const [materialsNotice, setMaterialsNotice] = useState(true);
    const header = useRef<HTMLElement>(null), aside = useRef<HTMLElement>(null), menuButton = useRef<HTMLButtonElement>(null), dockButton = useRef<HTMLButtonElement>(null);
    useEffect(() => setMounted(true), []);
    useEffect(() => { if (menu)
        header.current?.querySelector<HTMLElement>('nav summary, nav a')?.focus(); }, [menu]);
    useEffect(() => { if (dock)
        aside.current?.querySelector<HTMLAnchorElement>('a')?.focus(); }, [dock]);
    useEffect(() => {
        const outside = (e: PointerEvent) => { if (!header.current?.contains(e.target as Node))
            setMenu(false); if (!aside.current?.contains(e.target as Node))
            setDock(false); };
        const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') {
            if (menu) {
                setMenu(false);
                menuButton.current?.focus();
            }
            if (dock) {
                setDock(false);
                dockButton.current?.focus();
            }
        } };
        const wide = matchMedia('(min-width:1281px)'), resize = () => { if (wide.matches)
            setMenu(false); };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        wide.addEventListener('change', resize);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); wide.removeEventListener('change', resize); };
    }, [menu, dock]);
    const close = () => { setMenu(false); setDock(false); };
    return <><header className="site-header" ref={header}><div className="navbar wrap"><Link href="/" className="brand" onClick={close} aria-label="CSAT — trang giới thiệu"><Image src="/icon/csat-logo-compact.svg" alt="CSAT" width={91} height={40}/><span className="brand-caption">Lập trình thi đấu &amp;<br />Tư duy thuật toán</span></Link><nav id="public-navigation" className={`nav-links${menu ? ' is-open' : ''}`} aria-label="Điều hướng chính"><RoadmapNavigation onNavigate={close} /><Link href="/enroll" aria-current={path === '/enroll' ? 'page' : undefined} onClick={close}><Send className="nav-icon nav-icon-register" size={18} strokeWidth={2.4} aria-hidden="true" />Đăng ký học</Link><Link href="/achievements" aria-current={path === "/achievements" ? "page" : undefined} onClick={close}><Trophy className="nav-icon nav-icon-awards" size={18} strokeWidth={2.4} aria-hidden="true" />Thành tích</Link><Link href="/team" aria-current={path === "/team" ? "page" : undefined} onClick={close}><UsersRound className="nav-icon nav-icon-team" size={18} strokeWidth={2.4} aria-hidden="true" />Đội ngũ</Link><Link href="/posts" aria-current={path.startsWith("/posts") ? "page" : undefined} onClick={close}><Newspaper className="nav-icon nav-icon-posts" size={18} strokeWidth={2.4} aria-hidden="true" />Bài đăng</Link><Link href="/self-study" aria-current={path === '/self-study' ? 'page' : undefined} onClick={close}><BookOpen className="nav-icon nav-icon-study" size={18} strokeWidth={2.4} aria-hidden="true" />Tự học</Link><span className="nav-spacer"/><Link className="nav-channel" href="/login" aria-current={path === "/login" || path.startsWith("/parents") ? "page" : undefined} onClick={close}><MessageSquareText className="nav-icon nav-icon-portal" size={18} strokeWidth={2.4} aria-hidden="true" />Trang liên lạc</Link><a className="nav-oj" href="https://csatoj.vn" target="_blank" rel="noopener noreferrer" aria-label="Kho đề thi và bài tập CSATOJ — mở tab mới"><span className="oj-caption">Kho đề thi<br />&amp; bài tập</span><Image src="/icon/csatoj-logo-compact.svg" alt="CSATOJ" width={106} height={41}/></a></nav><button type="button" className="icon-btn" aria-label="Chuyển giao diện sáng/tối" aria-pressed={mounted && resolvedTheme === 'dark'} onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>{mounted && resolvedTheme === 'dark' ? <Sun size={22}/> : <Moon size={22}/>}</button><button ref={menuButton} type="button" className="icon-btn menu-button" aria-label={menu ? 'Đóng menu' : 'Mở menu'} aria-expanded={menu} aria-controls="public-navigation" onClick={() => { setMenu(!menu); setDock(false); }}>{menu ? <X size={22}/> : <Menu size={22}/>}</button></div></header>{path !== '/login' && path !== '/tutor' && path !== '/privacy-policy' && <aside ref={aside} className="contact-dock" aria-label="Liên hệ CSAT">
      {materialsNotice && !path.startsWith('/parents') && !dock && !menu && path !== '/free-resources' && path !== '/enroll' && path !== '/achievements' && path !== '/self-study' && !path.startsWith('/roadmap') && <div className="dock-materials-notice">
        <Link href="/free-resources" onClick={close}><span className="dock-notice-icon"><Bell size={24} aria-hidden="true" /></span><span>Nhận học liệu chuyên Tin<br /><strong>ngay bây giờ! <ArrowUpRight size={16} aria-hidden="true" /></strong></span></Link>
        <button type="button" aria-label="Ẩn gợi ý học liệu" onClick={() => { setMaterialsNotice(false); dockButton.current?.focus(); }}><X size={16} /></button>
      </div>}
      <div className="dock-panel" id="contact-panel" hidden={!dock}>
        <Link href="/free-resources" onClick={close}><span>Học liệu miễn phí<br /><small>Trao đổi cùng gia sư CSAT</small></span><BookOpen size={20} /></Link>
        <a href={`mailto:${publicContactEmail}`}><span>Email<br /><small>{publicContactEmail}</small></span><Mail size={20} aria-hidden="true" /></a>
        {publicContactChannels.map(channel => <a key={channel.name} href={channel.url} target="_blank" rel="noopener noreferrer"><span>{channel.name}<br /><small>{channel.label}</small></span><ArrowUpRight size={20} /></a>)}
      </div>
      <button ref={dockButton} type="button" className="icon-btn dock-toggle" aria-controls="contact-panel" aria-expanded={dock} aria-label={dock ? 'Đóng các kênh liên hệ' : 'Mở các kênh liên hệ'} onClick={() => { setDock(!dock); setMenu(false); }}><MessageCircle size={24}/></button>
    </aside>}</>;
}
