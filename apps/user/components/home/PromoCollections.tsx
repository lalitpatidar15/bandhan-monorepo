'use client';

import { ArrowRight } from 'lucide-react';
import Image from 'next/image';

const collections = [
  { title: 'Wedding essentials', desc: 'Search live wedding products', image: '/image1.png', href: '/explore?type=products&q=wedding' },
  { title: 'Festival decor', desc: 'Search live festival products', image: '/image2.png', href: '/explore?type=products&q=festival' },
  { title: 'Birthday services', desc: 'Search services for a celebration', image: '/image3.png', href: '/explore?type=services&q=birthday' },
  { title: 'Corporate venues', desc: 'Search venues for business events', image: '/image4.png', href: '/explore?type=venues&q=corporate' },
];

export default function PromoCollections() {
  return (
    <section className="bhn-home-section bhn-home-section--surface">
      <div className="bhn-home-section-inner">
        <div className="bhn-home-section-heading">
          <div>
            <p className="bhn-home-section-eyebrow">Curated for you</p>
            <h2 className="bhn-home-section-title">Shop by collection</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {collections.map((c) => (
            <a key={c.title} href={c.href} className="bhn-home-collection group">
              <Image src={c.image} alt="" fill sizes="(max-width: 768px) 50vw, 25vw" className="bhn-home-collection-image object-cover" />
              <div className="bhn-home-collection-overlay" aria-hidden="true" />
              <div className="bhn-home-collection-content">
                <h3 className="text-lg font-bold text-[var(--bhn-text-on-brand)] sm:text-xl">{c.title}</h3>
                <p className="mt-1 text-xs text-[color-mix(in_srgb,var(--bhn-text-on-brand)_75%,transparent)]">{c.desc}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[color-mix(in_srgb,var(--bhn-text-on-brand)_90%,transparent)] transition group-hover:text-[var(--bhn-text-on-brand)]">
                  View live results <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}