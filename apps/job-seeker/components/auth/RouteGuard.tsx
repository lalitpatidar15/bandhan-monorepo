"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { centralLoginUrl, clearJobPortalSession, getCookie, readTokenRole, setJobPortalSession } from "@/lib/session";

const publicPaths = ["/Jobseeker/login", "/Jobseeker/signup", "/jobposter/login", "/jobposter/register", "/jobposter/forgot-password", "/jobposter/privacy-policy", "/jobposter/terms-of-service", "/jobposter/cookie-policy", "/jobposter/contact-support"];

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function requiredRole(pathname: string) {
  if (pathname.startsWith("/Jobseeker/")) return "jobseeker";
  if (pathname.startsWith("/jobposter/")) return "recruiter";
  return null;
}

export default function RouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const role = requiredRole(pathname);
  const isAuthorized = useSyncExternalStore(
    subscribeToStorage,
    () => {
      if (!role || publicPaths.includes(pathname)) return true;
      return [localStorage.getItem("token"), getCookie("bandhan_job_token")]
        .some((candidate) => Boolean(candidate && readTokenRole(candidate) === role));
    },
    () => role === null || publicPaths.includes(pathname),
  );

  useEffect(() => {
    if (!role || publicPaths.includes(pathname)) return;
    if (!isAuthorized) {
      clearJobPortalSession();
      window.location.assign(centralLoginUrl());
      return;
    }

    const token = [localStorage.getItem("token"), getCookie("bandhan_job_token")]
      .find((candidate): candidate is string => Boolean(candidate && readTokenRole(candidate) === role));
    if (token && localStorage.getItem("token") !== token) setJobPortalSession(token, role);
  }, [isAuthorized, pathname, role]);

  if (!isAuthorized) {
    return <div className="min-h-screen bg-[#F8F5F2] dark:bg-[#1a1a1a]" />;
  }

  return children;
}
