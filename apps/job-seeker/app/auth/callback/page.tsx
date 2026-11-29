"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { setJobPortalSession } from "@/lib/session";
import { SsoLoadingScreen } from "@bandhan/ui";

const apiUrl = () => {
  const raw = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api";
  return raw.endsWith("/api") ? raw : `${raw.replace(/\/$/, "")}/api`;
};

export default function JobSsoCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const exchangeStartedRef = useRef(false);

  useEffect(() => {
    const code = searchParams.get("sso");
    const role = searchParams.get("role");
    if (!code || (role !== "jobseeker" && role !== "recruiter")) {
      setError("This sign-in link is missing or invalid.");
      return;
    }

    // React Strict Mode re-runs effects in development; a one-time SSO code
    // must only be exchanged once.
    if (exchangeStartedRef.current) return;
    exchangeStartedRef.current = true;

    window.history.replaceState(null, "", window.location.pathname);
    fetch(`${apiUrl()}/auth/sso/exchange`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, role }), credentials: "include",
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.token) throw new Error("No session returned");
        setJobPortalSession(result.token, role);
        router.replace(role === "recruiter" ? "/jobposter/dashboard" : "/Jobseeker/dashboard");
      })
      .catch(() => setError("This sign-in link has expired. Please return to the central login page and try again."));
  }, [router, searchParams]);

  if (!error) return <SsoLoadingScreen portalName="your careers portal" />;
  return <main className="flex min-h-screen items-center justify-center bg-[var(--bhn-bg)] p-6 text-center text-[var(--bhn-text)]"><p>{error}</p></main>;
}
