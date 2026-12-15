"use client";

import React, { FormEvent, useId, useState } from "react";
import { Logo } from "@bandhan/ui";
import { usePathname } from "next/navigation";
import { getApiMessage } from "@/lib/apiError";
import { useSubscribeNewsletterMutation } from "@/store/api/publicApi";

interface FooterLink {
  label: string;
  href: string;
}

interface FooterProps {
  variant?:
    | "simple"
    | "explore"
    | "viewdetails"
    | "full"
    | "checkout"
    | "conformation"
    | "booking";
  className?: string;
}

export default function Footer({
  variant = "full",
  className = "",
}: FooterProps) {
  const pathname = usePathname();
  const emailInputId = useId();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [subscribe, { isLoading }] = useSubscribeNewsletterMutation();

  const handleSubscribe = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");

    try {
      const result = await subscribe({ email: email.trim() }).unwrap();
      setEmail("");
      setMessage(result.message || "You are subscribed to Bandhan updates.");
    } catch (error) {
      setMessage(getApiMessage(error, "We could not subscribe you right now. Please try again."));
    }
  };

  const renderMinimalFooter = (
    brand: string,
    copyright: string,
    links: FooterLink[]
  ) => {
    return (
      <footer
        className={`bg-[var(--bhn-bg)] border-t border-[var(--bhn-border)] py-4 ${className}`}
      >
        <div className="max-w-6xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-2 text-[10px] text-[var(--bhn-text-muted)]">

          {/* LEFT */}
          <p className="font-medium text-[var(--bhn-text)] text-xs">
            {brand}
          </p>

          <p className="text-[10px] text-[var(--bhn-text-soft)] text-center">
            {copyright}
          </p>

          <div className="flex items-center gap-3 flex-wrap justify-center md:justify-end">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[10px] tracking-wide uppercase hover:text-[var(--bhn-text)] hover:underline"
              >
                {link.label}
              </a>
            ))}
          </div>

        </div>
      </footer>
    );
  };


  if (variant === "booking") {
    return renderMinimalFooter(
      "Bandhan",
      "© 2026 BANDHAN EVENT HUB. ALL RIGHTS RESERVED.",
      [
        { label: "Terms", href: "/terms-of-service" },
        { label: "Privacy", href: "/privacy-policy" },
        { label: "Contact", href: "/contact-us" },
        { label: "Community", href: "/community" },
      ]
    );
  }

  if (variant === "conformation" || variant === "checkout") {
    return renderMinimalFooter(
      "Bandhan",
      "© 2026 BANDHAN EVENT HUB. ALL RIGHTS RESERVED.",
      variant === "checkout"
        ? [
            { label: "Privacy Policy", href: "/privacy-policy" },
            { label: "Terms of Service", href: "/terms-of-service" },
            { label: "Help Center", href: "/support" },
            { label: "Contact Us", href: "/contact-us" },
          ]
        : [
            { label: "Terms", href: "/terms-of-service" },
            { label: "Privacy", href: "/privacy-policy" },
            { label: "Contact", href: "/contact-us" },
          ]
    );
  }

  // ✅ SIMPLE FOOTER (OLD BANDHAN)
  if (variant === "simple") {
    return (
      <footer
        className={`text-center text-xs bg-[var(--bhn-bg)] text-[var(--bhn-text-muted)] py-4 ${className}`}
      >
        <div className="mx-auto mb-2 flex justify-center">
          <Logo size="sm" />
        </div>
        <div className="flex flex-wrap justify-center gap-3 mb-1">
          <a href="/terms-of-service" className="hover:text-[var(--bhn-brand-700)]">TERMS OF SERVICE</a>
          <a href="/privacy-policy" className="hover:text-[var(--bhn-brand-700)]">PRIVACY POLICY</a>
          <a href="/contact-us" className="hover:text-[var(--bhn-brand-700)]">CONTACT US</a>
          <a href="/about" className="hover:text-[var(--bhn-brand-700)]">ABOUT</a>
        </div>
        <p className="mt-2">
          © 2026 BANDHAN EVENT PLANNING. ALL RIGHTS RESERVED.
        </p>
      </footer>
    );
  }

  // ✅ EXPLORE FOOTER
  if (variant === "explore") {
    return (
      <footer className={`w-full bg-[var(--bhn-surface-2)] border-t border-[var(--bhn-border)] mt-6 ${className}`}>
        <div className="w-full px-4 py-4 grid md:grid-cols-4 gap-4 text-xs">

          <div>
            <div className="mb-3">
              <Logo size="sm" />
            </div>
            <p className="text-[var(--bhn-text-muted)]">
              Connecting you with the world&apos;s most exceptional event artisans.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[var(--bhn-text)] mb-1">Explore</h3>
            <a href="/explore?type=venues" className="block hover:text-[var(--bhn-brand-700)]">All Venues</a>
            <a href="/explore?type=services" className="block hover:text-[var(--bhn-brand-700)]">Featured Services</a>
            <a href="/explore?type=products" className="block hover:text-[var(--bhn-brand-700)]">Products</a>
            <a href="/rentals" className="block hover:text-[var(--bhn-brand-700)]">Rentals</a>
          </div>

          <div>
            <h3 className="font-semibold text-[var(--bhn-text)] mb-1">Company</h3>
            <a href="/about" className="block hover:text-[var(--bhn-brand-700)]">Our Story</a>
            <a href="/blogs" className="block hover:text-[var(--bhn-brand-700)]">Stories</a>
            <a href="/contact-us" className="block hover:text-[var(--bhn-brand-700)]">Contact Us</a>
            <a href="/offers" className="block hover:text-[var(--bhn-brand-700)]">Offers</a>
          </div>

          <div>
            <h3 className="font-semibold text-[var(--bhn-text)] mb-1">Stay Inspired</h3>
            <form onSubmit={handleSubscribe} className="flex">
              <label htmlFor={emailInputId} className="sr-only">Email address</label>
              <input
                id={emailInputId}
                type="email"
                required
                autoComplete="email"
                placeholder="Your email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="flex-1 px-2.5 py-1.5 border border-[var(--bhn-border-strong)] rounded-l-md text-xs bg-[var(--bhn-surface)] text-[var(--bhn-text)]"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="px-4 bg-[var(--bhn-brand-700)] text-[var(--bhn-text-on-brand)] rounded-r-md disabled:opacity-70"
              >
                {isLoading ? "Joining…" : "Join"}
              </button>
            </form>
            {message ? <p className="mt-1 text-[10px] text-[var(--bhn-text-muted)]" role="status">{message}</p> : null}
          </div>
        </div>

        <div className="border-t border-[var(--bhn-border)] px-4 py-3 text-[10px] text-[var(--bhn-text-muted)] flex justify-between">
          <p>© 2026 BANDHAN EVENT HUB. ALL RIGHTS RESERVED.</p>
          <div className="flex gap-4">
            <a href="/privacy-policy" className="hover:text-[var(--bhn-brand-700)]">Privacy Policy</a>
            <a href="/terms-of-service" className="hover:text-[var(--bhn-brand-700)]">Terms of Service</a>
          </div>
        </div>
      </footer>
    );
  }

  // ✅ VIEW DETAILS
  if (variant === "viewdetails") {
    return (
      <footer
        className={`mt-16 border-t border-[var(--bhn-border)] bg-[var(--bhn-bg)] ${className}`}
      >
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col md:flex-row justify-between text-xs text-[var(--bhn-text-muted)]">
          <p>© 2026 BANDHAN EVENT HUB. ALL RIGHTS RESERVED.</p>
          <div className="flex flex-wrap gap-2 sm:gap-3 mt-1 md:mt-0">
            <a href="/privacy-policy" className="hover:text-[var(--bhn-brand-700)]">Privacy Policy</a>
            <a href="/terms-of-service" className="hover:text-[var(--bhn-brand-700)]">Terms of Service</a>
            <a href="/about" className="hover:text-[var(--bhn-brand-700)]">About Us</a>
            <a href="/contact-us" className="hover:text-[var(--bhn-brand-700)]">Contact Us</a>
          </div>
        </div>
      </footer>
    );
  }

  // ✅ FULL (DEFAULT)
  return (
    <footer className={`bg-[var(--bhn-surface-2)] text-[var(--bhn-text)] border-t border-[var(--bhn-border)] pt-12 pb-6 px-4 sm:px-6 ${className}`}>
      <div className="max-w-7xl mx-auto">
        {pathname !== "/" ? (
          <div className="grid gap-8 md:grid-cols-2 items-center border-b border-[var(--bhn-border)] pb-8">
            <div>
              <h3 className="text-[var(--bhn-text)] text-lg font-semibold">Stay inspired</h3>
              <p className="text-sm text-[var(--bhn-text-muted)] mt-1 max-w-md">
                Get curated ideas, vendor highlights and seasonal offers for your perfect event.
              </p>
            </div>
            <form
              onSubmit={handleSubscribe}
              className="flex w-full max-w-md flex-wrap gap-2 md:ml-auto"
            >
              <label htmlFor={emailInputId} className="sr-only">Email address</label>
              <input
                id={emailInputId}
                type="email"
                required
                autoComplete="email"
                placeholder="Your email address"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="bhn-input min-w-0 flex-1"
              />
              <button type="submit" disabled={isLoading} className="bhn-btn bhn-btn-primary disabled:opacity-70">
                {isLoading ? "Subscribing…" : "Subscribe"}
              </button>
              {message ? <p className="w-full text-xs text-[var(--bhn-text-muted)]" role="status">{message}</p> : null}
            </form>
          </div>
        ) : null}

        {/* Link columns */}
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-5 pt-8">
          <div className="col-span-2 lg:col-span-1">
            <Logo />
            <p className="text-xs leading-relaxed text-[var(--bhn-text-muted)] mt-3">
              Bridging timeless Indian traditions with professional event excellence.
            </p>
            <div className="mt-4 flex gap-2">
              {["IG", "FB", "YT", "IN"].map((s) => (
                <span
                  key={s}
                  title="Social profiles are not configured"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--bhn-border-strong)] text-[10px] font-semibold text-[var(--bhn-text-muted)]"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-[var(--bhn-text)] text-sm font-semibold mb-3">Shop</h4>
            <ul className="space-y-2 text-xs text-[var(--bhn-text-muted)]">
              <li><a href="/explore?type=products" className="hover:text-[var(--bhn-brand-700)]">All Products</a></li>
              <li><a href="/explore?type=products" className="hover:text-[var(--bhn-brand-700)]">Rentals</a></li>
              <li><a href="/explore?type=services" className="hover:text-[var(--bhn-brand-700)]">Services</a></li>
              <li><a href="/explore?type=venues" className="hover:text-[var(--bhn-brand-700)]">Venues</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-[var(--bhn-text)] text-sm font-semibold mb-3">Company</h4>
            <ul className="space-y-2 text-xs text-[var(--bhn-text-muted)]">
              <li><a href="/about" className="hover:text-[var(--bhn-brand-700)]">About Us</a></li>
              <li><a href="/contact-us" className="hover:text-[var(--bhn-brand-700)]">Contact</a></li>
              <li><a href="/blogs" className="hover:text-[var(--bhn-brand-700)]">Stories</a></li>
              <li><a href="/offers" className="hover:text-[var(--bhn-brand-700)]">Offers</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-[var(--bhn-text)] text-sm font-semibold mb-3">Support</h4>
            <ul className="space-y-2 text-xs text-[var(--bhn-text-muted)]">
              <li><a href="/support" className="hover:text-[var(--bhn-brand-700)]">Help Center</a></li>
              <li><a href="/refunds" className="hover:text-[var(--bhn-brand-700)]">Cancellation</a></li>
              <li><a href="/privacy-policy" className="hover:text-[var(--bhn-brand-700)]">Privacy Policy</a></li>
              <li><a href="/terms-of-service" className="hover:text-[var(--bhn-brand-700)]">Terms of Service</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-[var(--bhn-text)] text-sm font-semibold mb-3">Community</h4>
            <ul className="space-y-2 text-xs text-[var(--bhn-text-muted)]">
              <li><a href="/community" className="hover:text-[var(--bhn-brand-700)]">Community</a></li>
              <li><a href="/blogs" className="hover:text-[var(--bhn-brand-700)]">Stories</a></li>
              <li><a href="/offers" className="hover:text-[var(--bhn-brand-700)]">Refer & Earn</a></li>
            </ul>
          </div>
        </div>

        {/* Payments + copyright */}
        <div className="mt-8 flex flex-col gap-4 border-t border-[var(--bhn-border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-[var(--bhn-text-soft)]">
            © 2026 BANDHAN EVENT HUB. ALL RIGHTS RESERVED.
          </p>
          <div className="flex flex-wrap gap-2">
            {["VISA", "MC", "UPI", "RuPay", "GPay"].map((p) => (
              <span
                key={p}
                className="rounded-md border border-[var(--bhn-border-strong)] px-2 py-1 text-[10px] font-medium text-[var(--bhn-text-muted)]"
              >
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
