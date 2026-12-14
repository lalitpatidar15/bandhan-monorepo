'use client';

import { useState } from 'react';

import Sidebar, { type AdminPage } from '@/components/Sidebar';
import Dashboard from '@/components/Dashboard';
import Users from '@/components/Users';
import Students from '@/components/Students';
import Instructors from '@/components/Instructors';
import Courses from '@/components/Courses';
import Enrollments from '@/components/Enrollments';
import JobSeekers from '@/components/JobSeekers';
import JobPosters from '@/components/JobPosters';
import Moderation from '@/components/Moderation';
import Reviews from '@/components/Reviews';
import Communities from '@/components/Communities';
import Categories from '@/components/Categories';
import Commissions from '@/components/Commissions';
import FeaturedListings from '@/components/FeaturedListings';
import Disputes from '@/components/Disputes';
import SupportTickets from '@/components/SupportTickets';
import RolesPermissions from '@/components/RolesPermissions';
import ContentGovernance from '@/components/ContentGovernance';
import Products from '@/components/Products';
import Orders from '@/components/Orders';
import RentalOrders from '@/components/RentalOrders';
import Analytics from '@/components/Analytics';
import Blogs from '@/components/Blogs';
import Banners from '@/components/Banners';
import Inspiration from '@/components/Inspiration';
import Settings from '@/components/Settings';
import CouponManager from '@/components/CouponManager';
import NotificationManager from '@/components/NotificationManager';
import FinancialReports from '@/components/FinancialReports';
import AuditLogs from '@/components/AuditLogs';
import Merchants from '@/components/Merchants';
import SellerVerifications from '@/components/SellerVerifications';
import Venues from '@/components/Venues';
import Services from '@/components/Services';
import EventTemplates from '@/components/EventTemplates';
import Events from '@/components/Events';
import Jobs from '@/components/Jobs';
import Applications from '@/components/Applications';
import AdminHeader from '@/components/AdminHeader';

export default function AdminDashboardPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [currentPage, setCurrentPage] =
    useState<AdminPage>('dashboard');

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard onNavigate={setCurrentPage} />;

      case 'users':
        return <Users />;

      case 'students':
        return <Students />;

      case 'instructors':
        return <Instructors />;

      case 'courses':
        return <Courses />;

      case 'enrollments':
        return <Enrollments />;

      case 'job-seekers':
        return <JobSeekers />;

      case 'job-posters':
        return <JobPosters />;

      case 'moderation':
        return <Moderation />;

      case 'reviews':
        return <Reviews />;

      case 'communities':
        return <Communities />;

      case 'categories':
        return <Categories />;

      case 'commissions':
        return <Commissions />;

      case 'featured-listings':
        return <FeaturedListings />;

      case 'disputes':
        return <Disputes />;

      case 'support-tickets':
        return <SupportTickets />;

      case 'roles-permissions':
        return <RolesPermissions />;

      case 'content-governance':
        return <ContentGovernance />;

      case 'products':
        return <Products />;

      case 'orders':
        return <Orders />;

      case 'rental-orders':
        return <RentalOrders />;

      case 'analytics':
        return <Analytics />;

      case 'blogs':
        return <Blogs />;

      case 'banners':
        return <Banners />;

      case 'inspiration':
        return <Inspiration />;

      case 'settings':
        return <Settings />;

      case 'coupons':
        return <CouponManager />;

      case 'notifications':
        return <NotificationManager />;

      case 'financial-reports':
        return <FinancialReports />;

      case 'audit-logs':
        return <AuditLogs />;

      case 'merchants':
        return <Merchants />;

      case 'seller-verifications':
        return <SellerVerifications />;

      case 'venues':
        return <Venues />;

      case 'services':
        return <Services />;

      case 'jobs':
        return <Jobs />;

      case 'applications':
        return <Applications />;

      case 'events':
        return <Events />;

      case 'event-templates':
        return <EventTemplates />;

      default:
        return <Dashboard onNavigate={setCurrentPage} />;
    }
  };

  const pageTitle = currentPage.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bhn-bg)]">
      <Sidebar
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        mobileOpen={mobileNavOpen}
        onMobileClose={() => setMobileNavOpen(false)}
      />

      <main className="min-w-0 flex-1 overflow-y-auto bg-[var(--bhn-bg)]">
        <AdminHeader title={pageTitle} onMenuClick={() => setMobileNavOpen(true)} />
        <div className="mx-auto min-h-full w-full max-w-[1680px] p-4 sm:p-6 lg:p-8 bhn-page-enter">
          {renderPage()}
        </div>
      </main>
    </div>
  );
}
