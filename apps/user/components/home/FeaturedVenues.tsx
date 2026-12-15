'use client';

import { MapPin, Users, ArrowRight } from 'lucide-react';
import Image from 'next/image';
import { EmptyState, Skeleton, Badge, PriceDisplay, RatingDisplay } from '@bandhan/ui';
import { useGetLandingCatalogueQuery } from '@/store/api/publicApi';

export default function FeaturedVenues() {
  const { data, isLoading, isError, refetch } = useGetLandingCatalogueQuery(6);
  const venues = (data?.venues || []).slice(0, 4);

  return (
    <section className="bhn-home-section bhn-home-section--surface">
      <div className="bhn-home-section-inner">
        <div className="bhn-home-section-heading">
          <div>
            <p className="bhn-home-section-eyebrow">Handpicked venues</p>
            <h2 className="bhn-home-section-title">Featured venues</h2>
          </div>
          <a href="/venues" className="bhn-home-view-all hidden sm:inline-flex">
            View all <ArrowRight size={15} />
          </a>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} height={300} />)}
          </div>
        ) : venues.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {venues.map((venue) => (
              <a key={venue.id} href={`/listings/venue/${venue.id}`} className="bhn-listing-card group">
                <div className="bhn-listing-card-image relative overflow-hidden aspect-[4/3]">
                  <Image
                    src={venue.image || '/venue.png'}
                    alt={venue.title}
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                    unoptimized
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  {venue.category && (
                    <Badge tone="brand" className="absolute left-3 top-3 text-xs">
                      {venue.category}
                    </Badge>
                  )}
                </div>
                <div className="bhn-listing-card-body">
                  <h3 className="bhn-listing-card-title">{venue.title}</h3>
                  <div className="bhn-listing-card-meta">
                    {venue.location && (
                      <span className="flex items-center gap-1">
                        <MapPin size={11} className="text-[var(--bhn-text-soft)]" />
                        {venue.location}
                      </span>
                    )}
                    {venue.guests && (
                      <span className="flex items-center gap-1">
                        <Users size={11} className="text-[var(--bhn-text-soft)]" />
                        Up to {venue.guests}
                      </span>
                    )}
                  </div>
                  {Number(venue.rating) > 0 ? (
                    <div className="bhn-listing-card-meta">
                      <RatingDisplay value={Number(venue.rating)} max={5} showValue={true} size="sm" />
                    </div>
                  ) : null}
                </div>
                <div className="bhn-listing-card-footer">
                  <PriceDisplay current={venue.price ?? 0} currency="₹" unit="/ day" size="sm" />
                  <span className="text-xs font-semibold text-[var(--bhn-text)] ml-auto">View details →</span>
                </div>
              </a>
            ))}
          </div>
        ) : (
          <div className="mt-8">
            <EmptyState
              title={isError ? 'Venues could not be loaded' : 'No venues are available yet'}
              description={isError ? 'Check your connection and try again.' : 'Published venues will appear here.'}
              action={isError ? <button type="button" className="bhn-btn bhn-btn-secondary" onClick={() => refetch()}>Try again</button> : undefined}
            />
          </div>
        )}
        <div className="mt-6 text-center sm:hidden">
          <a href="/venues" className="bhn-home-view-all">
            View all venues <ArrowRight size={15} />
          </a>
        </div>
      </div>
    </section>
  );
}