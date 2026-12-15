'use client';

import { ArrowRight, ShoppingBag, PartyPopper, MapPin, GraduationCap, Briefcase, Palette } from 'lucide-react';
import Link from 'next/link';

const categories = [
  { icon: ShoppingBag, label: 'Products', desc: 'Shop decor, gifts & essentials', href: '/explore?type=products' },
  { icon: PartyPopper, label: 'Rentals', desc: 'Rent premium items & save', href: '/rentals' },
  { icon: MapPin, label: 'Venues', desc: 'Banquets, lawns & halls', href: '/venues' },
  { icon: Palette, label: 'Services', desc: 'Photography, catering & more', href: '/explore?type=services' },
  { icon: GraduationCap, label: 'Courses', desc: 'Learn event & career skills', href: '/courses' },
  { icon: Briefcase, label: 'Careers', desc: 'Find current opportunities', href: '/jobs' },
];

export default function CategoryGrid() {
  return (
    <section className="bhn-home-section bhn-home-section--surface">
      <div className="bhn-home-section-inner">
        <div className="bhn-home-section-heading">
          <div>
            <p className="bhn-home-section-eyebrow">Browse by category</p>
            <h2 className="bhn-home-section-title">Top categories</h2>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(({ icon: Icon, label, desc, href }) => (
            <Link key={label} href={href} className="bhn-home-category-card group">
              <span className="bhn-home-category-icon" aria-hidden="true">
                <Icon size={22} />
              </span>
              <span>
                <span className="bhn-home-category-title">{label}</span>
                <span className="bhn-home-category-description">{desc}</span>
              </span>
              <ArrowRight className="bhn-home-category-arrow" size={16} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}