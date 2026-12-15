'use client';

import { ArrowRight, Clock } from 'lucide-react';
import { useGetActiveCouponsQuery } from '@/store/api/couponApi';

export default function PromoStrip() {
  const { data, isLoading, isError } = useGetActiveCouponsQuery();
  const promotion = data?.data?.[0];

  // Promotions are optional CMS data. Never manufacture a coupon when the API
  // has no currently valid campaign.
  if (isLoading || isError || !promotion) return null;

  const offer = promotion.discountType === 'percentage'
    ? `${promotion.discountValue}% off`
    : `₹${promotion.discountValue.toLocaleString('en-IN')} off`;

  return (
    <section className="bhn-home-promo">
      <div className="bhn-home-promo-inner">
        <div>
          <div className="bhn-home-promo-label">
            <Clock size={15} aria-hidden="true" />
            <span>Limited time</span>
          </div>
          <h3 className="bhn-home-promo-title">
            {promotion.description || `${offer} on eligible marketplace products`}
          </h3>
          <p className="bhn-home-promo-copy">
            Use code <strong className="text-[var(--bhn-text)]">{promotion.code}</strong> at checkout
            {promotion.minOrderAmount ? ` on orders above ₹${promotion.minOrderAmount.toLocaleString('en-IN')}` : ''}.
          </p>
        </div>
        <a href="/explore?type=products" className="bhn-home-promo-button">
          Shop eligible products <ArrowRight size={15} />
        </a>
      </div>
    </section>
  );
}
