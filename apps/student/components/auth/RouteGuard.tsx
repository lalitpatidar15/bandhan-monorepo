"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { centralLoginUrl, clearAcademySession, getCookie, readTokenRole, setAcademySession, type AcademyRole } from "@/lib/session";

const studentPublicRoutes = new Set(["/student", "/student/auth", "/student/login", "/student/courses"]);
const instructorPublicRoutes = new Set(["/instructor", "/instructor/login"]);

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function requiredRole(pathname: string): AcademyRole | null {
  if (pathname.startsWith("/student/view_details/")) return null;
  if (pathname.startsWith("/student/") && !studentPublicRoutes.has(pathname)) return "student";
  if (pathname.startsWith("/instructor/") && !instructorPublicRoutes.has(pathname)) return "instructor";
  if (["/course-player", "/live-session", "/my-courses"].some((path) => pathname === path || pathname.startsWith(`${path}/`))) return "student";
  return null;
}

export default function RouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const role = requiredRole(pathname);
  const isAuthorized = useSyncExternalStore(
    subscribeToStorage,
    () => {
      if (!role) return true;
      const token = [localStorage.getItem("token"), getCookie("bandhan_academy_token")]
        .find((candidate): candidate is string => Boolean(candidate && readTokenRole(candidate) === role));
      return Boolean(token);
    },
    () => role === null,
  );

  useEffect(() => {
    if (!role) return;
    if (!isAuthorized) {
      clearAcademySession();
      window.location.assign(centralLoginUrl());
      return;
    }

    const cookieToken = getCookie("bandhan_academy_token");
    const token = [localStorage.getItem("token"), cookieToken]
      .find((candidate): candidate is string => Boolean(candidate && readTokenRole(candidate) === role));
    if (token && localStorage.getItem("token") !== token) setAcademySession(token, role);
  }, [isAuthorized, role]);

  if (!isAuthorized) {
    return <div className="min-h-screen bg-[#F8F5F2] dark:bg-[#171717]" aria-label="Checking authentication" />;
  }

  return children;
}
