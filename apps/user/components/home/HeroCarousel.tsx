"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, Search, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

const discoveryLinks = [
  { label: "Products", href: "/explore?type=products" },
  { label: "Services", href: "/explore?type=services" },
  { label: "Venues", href: "/explore?type=venues" },
  { label: "Rentals", href: "/rentals" },
];

export default function HeroCarousel() {
  const reduceMotion = useReducedMotion();
  const itemVariants = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: reduceMotion ? 0 : 0.4, ease: "easeOut" as const },
    },
  };

  return (
    <section className="bhn-home-hero" aria-labelledby="home-heading">
      <div className="bhn-home-hero-inner">
        <motion.div
          className="bhn-home-hero-copy"
          initial={reduceMotion ? false : "hidden"}
          animate="visible"
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: 1,
              transition: { staggerChildren: reduceMotion ? 0 : 0.08 },
            },
          }}
        >
          <motion.p variants={itemVariants} className="bhn-home-kicker"><Sparkles size={14} aria-hidden="true" /> Weddings, events and beyond</motion.p>
          <motion.h1 variants={itemVariants} id="home-heading">Everything for your celebration, <em>all in one place.</em></motion.h1>
          <motion.p variants={itemVariants} className="bhn-home-lead">
            Compare products, trusted services and memorable venues—then keep every booking and plan together.
          </motion.p>
          <motion.div variants={itemVariants} className="bhn-home-actions">
            <Link className="bhn-home-primary" href="/explore?type=products">
              <Search size={18} aria-hidden="true" /> Explore marketplace <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link className="bhn-home-secondary" href="/planner">
              <CalendarDays size={18} aria-hidden="true" /> Plan an event
            </Link>
          </motion.div>
          <motion.nav variants={itemVariants} className="bhn-home-discovery" aria-label="Explore Bandhan">
            <span>Popular:</span>
            {discoveryLinks.map((item) => <Link key={item.label} href={item.href}>{item.label}</Link>)}
          </motion.nav>
        </motion.div>
        <motion.div variants={itemVariants} className="bhn-home-hero-visual">
          <div className="bhn-home-hero-image-frame">
            <Image
              src="/venue.png"
              alt="An elegant Indian celebration venue"
              fill
              priority
              sizes="(max-width: 900px) 100vw, 48vw"
              className="bhn-home-hero-image"
            />
            <div className="bhn-home-hero-caption">
              <span className="bhn-home-caption-icon" aria-hidden="true"><Sparkles size={17} /></span>
              <div>
                <p>Make room for meaningful moments</p>
                <span>Venues, services and details for your celebration.</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
