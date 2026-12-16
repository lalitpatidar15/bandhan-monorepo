"use client";

import { PortalHeader } from "@bandhan/ui";
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import {
  Bell,
  BriefcaseBusiness,
  CalendarCheck,
  Heart,
  LogIn,
  Package,
  Store,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  JOB_PORTAL_URL,
  SELLER_PORTAL_URL,
  STUDENT_PORTAL_URL,
} from "@/lib/externalLinks";

const subscribeToBrowser = () => () => undefined;
const browserSnapshot = () => true;
const serverSnapshot = () => false;

export default function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isInitialized, logout } = useAuth();
  // Redux is rehydrated from browser storage. Do not let that change the first
  // client render, otherwise it disagrees with the anonymous HTML from SSR.
  const hasHydrated = useSyncExternalStore(subscribeToBrowser, browserSnapshot, serverSnapshot);
  const signedIn = hasHydrated && isInitialized && isAuthenticated;

  // A signed-in buyer uses this portal to shop/book; cross-portal links
  // (Courses/Jobs and other portal shortcuts) are hidden to keep the nav
  // focused. Anonymous visitors still see the full ecosystem nav.
  const isBuyer = signedIn && (!user?.role || user.role === "user");
  const navItems = [
    { label: "Home", href: "/" },
    { label: "Products", href: "/explore?type=products" },
    { label: "Rentals", href: "/rentals" },
    { label: "Services", href: "/explore?type=services" },
    { label: "Venues", href: "/explore?type=venues" },
    ...(!isBuyer
      ? [
          { label: "Courses", href: "/courses" },
          { label: "Jobs", href: "/jobs" },
        ]
      : []),
    { label: "Community", href: "/community" },
    { label: "Contact", href: "/contact" },
  ];

  const actions = signedIn
    ? [
        {
          icon: <Bell size={19} />,
          label: "Notifications",
          href: "/notification",
        },
      ]
    : [
        {
          icon: <LogIn size={17} />,
          label: "Login",
          href: "/login",
          showLabel: true,
        },
        {
          icon: <UserRoundPlus size={17} />,
          label: "Create account",
          href: "/signup",
          showLabel: true,
        },
      ];

  const dropdownItems = signedIn
    ? [
        {
          label: "My Account",
          href: "/profile",
          icon: <UserRound size={16} />,
        },
        {
          label: "Orders",
          href: "/orders",
          icon: <Package size={16} />,
        },
        {
          label: "Bookings",
          href: "/booking",
          icon: <CalendarCheck size={16} />,
        },
        {
          label: "Wishlist",
          href: "/wishlist",
          icon: <Heart size={16} />,
        },
        {
          label: "Notifications",
          href: "/notification",
          icon: <Bell size={16} />,
        },
        ...(!isBuyer
          ? [
              { divider: true },
              {
                label: "Seller Portal",
                href: `${SELLER_PORTAL_URL}`,
                external: true,
                icon: <Store size={16} />,
              },
              {
                label: "Student Portal",
                href: `${STUDENT_PORTAL_URL}`,
                external: true,
                icon: <UserRound size={16} />,
              },
              {
                label: "Careers Portal",
                href: `${JOB_PORTAL_URL}`,
                external: true,
                icon: <BriefcaseBusiness size={16} />,
              },
            ]
          : []),
        { divider: true },
        {
          label: "Logout",
          onClick: () => {
            logout();
            router.replace("/");
          },
          destructive: true,
        },
      ]
    : [];

  return (
    <PortalHeader
      navItems={navItems}
      actions={actions}
      userName={signedIn ? user?.name : undefined}
      dropdownItems={dropdownItems}
      onLogoClick={() => router.push("/")}
      activeNav={pathname}
    />
  );
}
