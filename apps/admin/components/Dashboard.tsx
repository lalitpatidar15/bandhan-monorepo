'use client';

import { useEffect, useState } from 'react';
import { Users, Package, ShoppingCart, TrendingUp, AlertCircle, ArrowRight, BookOpen, BriefcaseBusiness, Handshake, Tags, SlidersHorizontal } from 'lucide-react';
import { useGetDashboardStatsQuery } from '@/lib/adminApi';
import { StatCard, PageHeader, Card } from '@bandhan/ui';

type DashboardProps = { onNavigate: (page: 'users' | 'products' | 'services' | 'courses' | 'jobs' | 'venues' | 'categories' | 'settings') => void };

export default function Dashboard({ onNavigate }: DashboardProps) {
  const { data, isLoading, isError, refetch } = useGetDashboardStatsQuery();
  const stats = data?.data;

  const [apiReachable, setApiReachable] = useState<boolean | null>(null);

  useEffect(() => {
    // Use the exact same endpoint resolution as lib/adminApi.ts.
    const raw = process.env.NEXT_PUBLIC_API_URL || 'https://api.bandhaneventshub.com';
    const base = raw.endsWith('/api') ? raw : `${raw.replace(/\/$/, '')}/api`;
    const origin = base.replace(/\/api\/?$/, '');
    fetch(`${origin}/health`)
      .then((res) => setApiReachable(res.ok))
      .catch(() => setApiReachable(false));
  }, []);

  const statCards = [
    {
      title: 'Total Users',
      value: stats?.totalUsers,
      icon: Users,
    },
    {
      title: 'Products & Services',
      value: stats?.totalProducts,
      icon: Package,
    },
    {
      title: 'Orders & Bookings',
      value: stats?.totalOrders,
      icon: ShoppingCart,
    },
    {
      title: 'Revenue',
      value: typeof stats?.revenue === 'number' ? `₹${(stats.revenue / 100000).toFixed(1)}L` : undefined,
      icon: TrendingUp,
    },
  ];

  const quickActions: Array<{ title: string; description: string; page: DashboardProps['onNavigate'] extends (page: infer P) => void ? P : never; icon: typeof Users }> = [
    {
      title: 'Onboard a user',
      description: 'Create buyer, seller, learner, event owner or job seeker accounts.',
      page: 'users', icon: Users,
    },
    {
      title: 'Add a product', description: 'Create and moderate marketplace products and rentals.', page: 'products', icon: Package,
    },
    {
      title: 'Add a service', description: 'Create services for event vendors and providers.', page: 'services', icon: Handshake,
    },
    { title: 'Add a course', description: 'Create courses and manage instructor content.', page: 'courses', icon: BookOpen },
    { title: 'Post a job', description: 'Add jobs and manage recruitment listings.', page: 'jobs', icon: BriefcaseBusiness },
    { title: 'Set categories', description: 'Create categories and subcategories used in listings.', page: 'categories', icon: Tags },
    { title: 'Configure dropdowns', description: 'Control portal form choices from one place.', page: 'settings', icon: SlidersHorizontal },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Overview of marketplace, learning, careers, and operations performance."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <StatCard
              key={card.title}
              label={card.title}
              value={isLoading || isError || card.value === undefined ? '—' : card.value}
              icon={<Icon size={18} />}
              accent
            />
          );
        })}
      </div>

      <section className="mb-4">
        <div className="mb-3">
          <h2 className="text-lg font-semibold" style={{ color: 'var(--bhn-text)' }}>Control centre</h2>
          <p className="text-sm" style={{ color: 'var(--bhn-text-muted)' }}>Start the work an admin needs to do most often.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return <button key={action.title} type="button" onClick={() => onNavigate(action.page)} className="group rounded-2xl border p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--bhn-shadow-sm)] cursor-pointer" style={{ borderColor: 'var(--bhn-border)', background: 'var(--bhn-surface)' }}>
              <div className="mb-4 flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'var(--bhn-brand-50)', color: 'var(--bhn-brand-700)' }}><Icon size={18} /></span><ArrowRight size={17} className="transition group-hover:translate-x-0.5" style={{ color: 'var(--bhn-text-soft)' }} /></div>
              <h3 className="font-semibold text-[var(--bhn-text)]">{action.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-[var(--bhn-text-muted)]">{action.description}</p>
            </button>;
          })}
        </div>
      </section>

      {isError && (
        <Card className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-[var(--bhn-text)]">Dashboard data is unavailable</h3>
              <p className="mt-1 text-sm text-[var(--bhn-text-muted)]">The figures are hidden until the admin API responds; they are not zero.</p>
            </div>
            <button type="button" className="admin-btn admin-btn-secondary" onClick={() => refetch()}>Retry</button>
          </div>
        </Card>
      )}

      <Card className="mt-4">
        <div className="mb-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" style={{ color: 'var(--bhn-warning-600)' }} />
          <h3 className="bhn-card-title">Backend API Status</h3>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <p style={{ color: 'var(--bhn-text-muted)' }}>API endpoint</p>
            <p className="font-semibold" style={{ color: 'var(--bhn-text)' }}>
              {process.env.NEXT_PUBLIC_API_URL ? 'Configured' : 'Default endpoint'}
            </p>
          </div>
          <div>
            <p style={{ color: 'var(--bhn-text-muted)' }}>Status</p>
            {apiReachable === null ? (
              <p className="font-semibold" style={{ color: 'var(--bhn-text-muted)' }}>Checking…</p>
            ) : apiReachable ? (
              <p className="font-semibold" style={{ color: 'var(--bhn-success-600)' }}>Connected</p>
            ) : (
              <p className="font-semibold" style={{ color: 'var(--bhn-error-600)' }}>Unreachable</p>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
