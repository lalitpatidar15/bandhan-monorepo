"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isPrivateRoute } from "@/lib/privateRoutes";
import { useAppSelector } from "@/hooks/useAppSelector";

function clearSession() {
  localStorage.removeItem("auth_token");
  localStorage.removeItem("auth_user");
  document.cookie = "bandhan_user_token=; Path=/; Max-Age=0; SameSite=Lax";
}

export default function RouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isInitialized, token } = useAppSelector((state) => state.auth);
  const protectedRoute = isPrivateRoute(pathname);
  const hasValidSession = isInitialized && Boolean(token);

  useEffect(() => {
    if (!isInitialized || !protectedRoute || hasValidSession) return;

    clearSession();
    const returnTo = `${pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(returnTo)}`);
  }, [hasValidSession, isInitialized, pathname, protectedRoute, router]);

  if (protectedRoute && (!isInitialized || !hasValidSession)) {
    return <div className="min-h-screen bg-[var(--bhn-surface-2)]" aria-label="Checking authentication" />;
  }
  return children;
}
