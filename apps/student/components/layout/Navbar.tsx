"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { centralLoginUrl, clearAcademySession } from "@/lib/session";

type NavbarProps = {
  title?: string;
  userName?: string;
};

export default function Navbar({
  title = "Dashboard",
  userName = "User",
}: NavbarProps) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <header className="flex min-h-14 items-center justify-between border-b border-[var(--bhn-border)] bg-[var(--bhn-surface)] px-4 sm:px-6">
      <h1 className="bhn-pageheader-title text-lg">{title}</h1>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="student-account-menu"
          aria-label={open ? "Close account menu" : "Open account menu"}
          className="flex min-h-11 items-center gap-2 rounded-lg px-2 transition-colors hover:bg-[var(--bhn-surface-2)]"
        >
          <div className="bhn-avatar bhn-avatar-sm bg-[var(--bhn-surface-3)] text-[var(--bhn-text-muted)]">
            {userName[0]}
          </div>
          <span className="hidden max-w-32 truncate text-sm sm:inline">{userName}</span>
        </button>

        <div
          id="student-account-menu"
          hidden={!open}
          className="absolute right-0 z-50 mt-2 w-44 rounded-lg border border-[var(--bhn-border)] bg-[var(--bhn-surface)] shadow-[var(--bhn-shadow)]"
        >
          <button
            type="button"
            onClick={() => router.push("/student/profile")}
            className="flex min-h-11 w-full items-center px-4 text-left text-sm hover:bg-[var(--bhn-surface-2)]"
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => router.push("/student/profile")}
            className="flex min-h-11 w-full items-center px-4 text-left text-sm hover:bg-[var(--bhn-surface-2)]"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => {
              clearAcademySession();
              window.location.assign(centralLoginUrl());
            }}
            className="flex min-h-11 w-full items-center px-4 text-left text-sm text-[var(--bhn-error-600)] hover:bg-[var(--bhn-error-50)]"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
