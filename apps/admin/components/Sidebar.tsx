'use client';

import { useState } from 'react';
import { BarChart3, Bell, BookOpen, BriefcaseBusiness, Building2, CalendarDays, ChevronDown, ClipboardList, DollarSign, FileText, GraduationCap, LayoutDashboard, LifeBuoy, LogOut, MessageSquareText, Package, Scale, Settings, ShieldCheck, ShoppingCart, Sparkles, Tags, TicketPercent, Users, UsersRound, X } from 'lucide-react';

export type AdminPage =
  | 'dashboard' | 'users' | 'students' | 'instructors' | 'courses' | 'enrollments' | 'job-seekers' | 'job-posters' | 'moderation' | 'reviews' | 'communities' | 'categories' | 'commissions' | 'featured-listings' | 'disputes' | 'support-tickets' | 'roles-permissions' | 'content-governance' | 'products' | 'orders' | 'rental-orders' | 'analytics' | 'blogs' | 'banners' | 'inspiration' | 'settings' | 'coupons' | 'notifications' | 'financial-reports' | 'audit-logs' | 'merchants' | 'seller-verifications' | 'venues' | 'services' | 'jobs' | 'applications' | 'events' | 'event-templates';

interface SidebarProps {
  currentPage: AdminPage;
  setCurrentPage: (page: AdminPage) => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

const sections: Array<{ title: string; items: Array<{ id: AdminPage; label: string; icon: typeof LayoutDashboard }> }> = [
  { title: 'Overview', items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }, { id: 'analytics', label: 'Analytics', icon: BarChart3 }, { id: 'notifications', label: 'Notifications', icon: Bell }] },
  { title: 'Commerce', items: [{ id: 'products', label: 'Products', icon: Package }, { id: 'services', label: 'Services', icon: Building2 }, { id: 'venues', label: 'Venues', icon: Building2 }, { id: 'inspiration', label: 'Wedding inspiration', icon: Sparkles }, { id: 'featured-listings', label: 'Featured listings', icon: Sparkles }, { id: 'events', label: 'Events', icon: CalendarDays }, { id: 'event-templates', label: 'Event templates', icon: ClipboardList }, { id: 'orders', label: 'Orders & bookings', icon: ShoppingCart }, { id: 'rental-orders', label: 'Rental orders', icon: ClipboardList }, { id: 'merchants', label: 'Merchants', icon: Building2 }] },
  { title: 'People & learning', items: [{ id: 'users', label: 'Users', icon: Users }, { id: 'communities', label: 'Communities', icon: UsersRound }, { id: 'students', label: 'Students', icon: GraduationCap }, { id: 'instructors', label: 'Instructors', icon: GraduationCap }, { id: 'courses', label: 'Courses', icon: BookOpen }, { id: 'enrollments', label: 'Enrollments', icon: ClipboardList }] },
  { title: 'Content & growth', items: [{ id: 'blogs', label: 'Blogs', icon: FileText }, { id: 'banners', label: 'Banners', icon: Sparkles }] },
  { title: 'Jobs', items: [{ id: 'jobs', label: 'All jobs', icon: BriefcaseBusiness }, { id: 'applications', label: 'Applications', icon: ClipboardList }, { id: 'job-seekers', label: 'Job seekers', icon: Users }, { id: 'job-posters', label: 'Job posters', icon: Building2 }] },
  { title: 'Configuration', items: [{ id: 'categories', label: 'Categories', icon: Tags }, { id: 'coupons', label: 'Coupons', icon: TicketPercent }, { id: 'commissions', label: 'Commissions', icon: DollarSign }, { id: 'financial-reports', label: 'Finance', icon: DollarSign }, { id: 'roles-permissions', label: 'Roles & permissions', icon: ShieldCheck }, { id: 'settings', label: 'Settings', icon: Settings }] },
  { title: 'Trust & support', items: [{ id: 'moderation', label: 'Moderation', icon: ShieldCheck }, { id: 'reviews', label: 'Review moderation', icon: MessageSquareText }, { id: 'seller-verifications', label: 'Seller verification', icon: ShieldCheck }, { id: 'content-governance', label: 'Content', icon: FileText }, { id: 'disputes', label: 'Disputes', icon: Scale }, { id: 'support-tickets', label: 'Support tickets', icon: LifeBuoy }, { id: 'audit-logs', label: 'Audit log', icon: ClipboardList }] },
];

export default function Sidebar({ currentPage, setCurrentPage, mobileOpen = false, onMobileClose }: SidebarProps) {
  const [open, setOpen] = useState<Record<string, boolean>>({ Overview: true, Commerce: true, 'People & learning': true, 'Content & growth': true, Jobs: true, Configuration: true, 'Trust & support': true });
  const selectPage = (page: AdminPage) => {
    setCurrentPage(page);
    onMobileClose?.();
  };

  return <>
    {mobileOpen ? <button type="button" aria-label="Close admin navigation" className="fixed inset-0 z-40 bg-[color-mix(in_srgb,var(--bhn-text)_45%,transparent)] backdrop-blur-[2px] lg:hidden" onClick={onMobileClose} /> : null}
    <aside aria-label="Admin navigation" className={`admin-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[17.5rem] shrink-0 flex-col overflow-hidden transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
    <div className="border-b border-[color-mix(in_srgb,var(--bhn-surface)_10%,transparent)] px-5 py-5"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bhn-brand-600)] text-lg font-black text-[var(--bhn-text-on-brand)] shadow-lg shadow-[color-mix(in_srgb,var(--bhn-text)_30%,transparent)]">B</span><div className="min-w-0 flex-1"><p className="font-bold tracking-tight text-[var(--bhn-text-on-brand)]">Bandhan</p><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--bhn-text-soft)]">Admin control centre</p></div><button type="button" aria-label="Close navigation" onClick={onMobileClose} className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--bhn-text-soft)] hover:bg-[color-mix(in_srgb,var(--bhn-surface)_10%,transparent)] hover:text-[var(--bhn-text-on-brand)] lg:hidden"><X className="h-5 w-5" /></button></div></div>
    <nav className="admin-scrollbar flex-1 overflow-y-auto px-3 py-4">{sections.map((section) => { const expanded = open[section.title]; return <div key={section.title} className="mb-3"><button type="button" aria-expanded={expanded} onClick={() => setOpen((previous) => ({ ...previous, [section.title]: !expanded }))} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--bhn-text-soft)] hover:bg-[color-mix(in_srgb,var(--bhn-surface)_5%,transparent)] hover:text-[var(--bhn-text-on-brand)]"><span>{section.title}</span><ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? '' : '-rotate-90'}`} /></button>{expanded && <div className="mt-1 space-y-1">{section.items.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => selectPage(id)} className={`admin-sidebar-item w-full ${currentPage === id ? 'admin-sidebar-item-active' : ''}`}><Icon className="h-4 w-4 shrink-0" /><span>{label}</span></button>)}</div>}</div>; })}</nav>
    <div className="border-t border-[color-mix(in_srgb,var(--bhn-surface)_10%,transparent)] p-3"><div className="mb-2 rounded-xl bg-[color-mix(in_srgb,var(--bhn-surface)_5%,transparent)] px-3 py-2.5"><p className="text-xs font-semibold text-[var(--bhn-text-on-brand)]">Administrator</p><p className="mt-0.5 text-[11px] text-[var(--bhn-text-soft)]">Full platform access</p></div><button type="button" onClick={() => { localStorage.removeItem('adminToken'); localStorage.removeItem('adminUser'); window.location.href = '/admin/login'; }} className="admin-sidebar-item w-full text-[var(--bhn-error-500)] hover:bg-[var(--bhn-error-50)] hover:text-[var(--bhn-error-700)]"><LogOut className="h-4 w-4" /> Logout</button></div>
  </aside>
  </>;
}
