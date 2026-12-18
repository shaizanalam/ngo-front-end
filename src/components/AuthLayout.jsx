import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { PawPrint } from '@phosphor-icons/react';

const COMMUNITY_AVATARS = [
  { initials: 'AR', bg: '#f3e2df', color: '#9e4760' },
  { initials: 'SK', bg: '#e3f04a', color: '#22171a' },
  { initials: 'PM', bg: '#2a181c', color: '#f7e9e7' },
  { initials: 'NV', bg: '#f4e7e5', color: '#22171a' },
];

export function AuthLayout({ children, title = 'RescuePulse', subtitle }) {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col items-center justify-center px-4 py-10 font-sans antialiased">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[410px] rounded-[24px] bg-[var(--white)] border border-[var(--border)] p-7 sm:p-8 shadow-[0_20px_50px_-20px_rgba(34,23,26,0.1)] space-y-6"
      >
        {/* Centered Brand Emblem & Heading */}
        <div className="text-center space-y-2.5">
          <Link
            to="/"
            className="w-11 h-11 mx-auto rounded-full bg-[var(--plum)] text-[var(--lime)] grid place-items-center hover:scale-105 transition-transform"
            aria-label="RescuePulse Home"
          >
            <PawPrint size={20} weight="fill" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-medium tracking-tight text-[var(--ink)]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs text-[var(--ink-2)] mt-1">{subtitle}</p>
            )}
          </div>
        </div>

        {children}
      </motion.div>

      {/* Bottom Social Proof Strip */}
      <div className="mt-7 flex flex-col items-center gap-2.5 text-center">
        <p className="text-xs text-[var(--ink-2)]">
          Join <strong className="font-medium text-[var(--ink)]">hundreds</strong> of rescuers &amp; donors already using RescuePulse.
        </p>
        <div className="flex items-center -space-x-2">
          {COMMUNITY_AVATARS.map((av) => (
            <span
              key={av.initials}
              className="w-8 h-8 rounded-full grid place-items-center text-[11px] font-semibold ring-2 ring-[var(--paper)]"
              style={{ backgroundColor: av.bg, color: av.color }}
            >
              {av.initials}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuthModeTabs({ active }) {
  return (
    <div
      className="grid grid-cols-2 p-1 rounded-full bg-[var(--paper)] border border-[var(--border)]"
      role="tablist"
      aria-label="Authentication mode"
    >
      <Link
        to="/login"
        role="tab"
        aria-selected={active === 'login'}
        className={`text-center py-1.5 px-3 rounded-full text-xs font-medium transition-all ${
          active === 'login'
            ? 'bg-[var(--white)] text-[var(--ink)] shadow-xs'
            : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
        }`}
      >
        Sign in
      </Link>
      <Link
        to="/register"
        role="tab"
        aria-selected={active === 'register'}
        className={`text-center py-1.5 px-3 rounded-full text-xs font-medium transition-all ${
          active === 'register'
            ? 'bg-[var(--white)] text-[var(--ink)] shadow-xs'
            : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
        }`}
      >
        Create account
      </Link>
    </div>
  );
}
