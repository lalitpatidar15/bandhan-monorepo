'use client';

import { Send } from 'lucide-react';
import { FormEvent, useId, useState } from 'react';
import { useSubscribeNewsletterMutation } from '@/store/api/publicApi';

export default function Newsletter() {
  const emailInputId = useId();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [subscribe, { isLoading }] = useSubscribeNewsletterMutation();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');

    try {
      const result = await subscribe({ email: email.trim() }).unwrap();
      setEmail('');
      setMessage(result.message || 'You are subscribed to Bandhan updates.');
    } catch (error) {
      const apiMessage = error && typeof error === 'object' && 'data' in error
        ? (error.data as { message?: string } | undefined)?.message
        : undefined;
      setMessage(apiMessage || 'We could not subscribe you right now. Please try again.');
    }
  };

  return (
    <section className="bhn-home-newsletter">
      <div className="bhn-home-newsletter-inner">
        <div>
          <p className="bhn-home-section-eyebrow">Stay updated</p>
          <h2 className="bhn-home-section-title">Get deals & event ideas</h2>
          <p className="bhn-home-section-description">Subscribe for exclusive offers, trending collections and event planning tips.</p>
        </div>
        <div>
          <form onSubmit={handleSubmit} className="bhn-home-newsletter-form">
            <label htmlFor={emailInputId} className="sr-only">Email address</label>
            <input
              id={emailInputId}
              required
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="bhn-home-newsletter-input"
            />
            <button type="submit" disabled={isLoading} className="bhn-home-newsletter-button">
              <Send size={14} aria-hidden="true" /> {isLoading ? 'Subscribing…' : 'Subscribe'}
            </button>
          </form>
          {message ? <p className="mt-3 text-sm text-[var(--bhn-text-muted)]" role="status">{message}</p> : null}
          <p className="mt-2 text-xs leading-relaxed text-[var(--bhn-text-soft)]">By subscribing, you agree to receive Bandhan marketing updates. You can unsubscribe at any time.</p>
        </div>
      </div>
    </section>
  );
}
