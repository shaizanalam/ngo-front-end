import * as React from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { animate } from 'animejs';
import { ArrowRight, HandHeart, Siren, ShieldCheck, ArrowsClockwise } from '@phosphor-icons/react';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { StatsSkeletonGrid } from '@/components/ui/Skeleton';
import { RescuePipelineDiagram } from '@/components/RescuePipelineDiagram';
import { PROCESS_STEPS, STATS_DATA } from '@/data/rescuepulse';
import useAuthStore from '../../store/authStore';

const STEP_SHORT = ['Report', 'First aid', 'Rehab', 'Home'];
const STEP_IMAGES = [
  'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=85',
  'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=85',
  'https://images.unsplash.com/photo-1522276498395-f4f68f7f8454?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=85',
  'https://images.unsplash.com/photo-1587300003388-59208cc962cb?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=85',
];

const heroContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.05 },
  },
};

const heroItem = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 380, damping: 30 },
  },
};

export function HeroAndTimeline({
  onOpenSos,
  onOpenVolunteer,
  stats = null,
  statsLoading = false,
  onRefreshStats,
}) {
  const { isAuthenticated } = useAuthStore();
  const [activeStep, setActiveStep] = React.useState(0);
  const [auditedPct, setAuditedPct] = React.useState(100);

  const statItems = React.useMemo(() => {
    if (!stats) return STATS_DATA;
    const totalRaised = Number(stats.total_raised || stats.totalRaised || 0);
    const monthRaised = Number(stats.monthly_raised || stats.thisMonthRaised || 0);
    const verifiedLogs = Number(stats.resolved_cases || stats.verifiedCases || stats.total_cases || 0);
    return [
      {
        id: 'lifetime',
        value: `₹${totalRaised.toLocaleString('en-IN')}`,
        label: 'Total Lifetime Raised',
      },
      {
        id: 'month',
        value: `₹${monthRaised.toLocaleString('en-IN')}`,
        label: 'Raised This Month',
      },
      {
        id: 'logs',
        value: verifiedLogs.toLocaleString('en-IN'),
        label: 'Verified Rescue Logs',
      },
      {
        id: 'audited',
        value: '100%',
        label: 'Ledger Audited Bills',
      },
    ];
  }, [stats]);

  React.useEffect(() => {
    if (statsLoading) return;
    const obj = { pct: 0 };
    const anim = animate(obj, {
      pct: 100,
      duration: 850,
      ease: 'outCubic',
      onUpdate: () => setAuditedPct(Math.round(obj.pct)),
    });
    return () => {
      anim.pause();
    };
  }, [statsLoading]);

  return (
    <>
      {/* 1. Hero — Framer Motion staggered entrance */}
      <section
        id="top"
        className="relative lg:min-h-[86dvh] flex items-center overflow-hidden pt-24 pb-8 sm:pt-28 sm:pb-12 lg:pt-32 lg:pb-20"
      >
        <div
          className="hidden lg:block absolute inset-0 pointer-events-none select-none"
          aria-hidden="true"
        >
          <img
            src="/hero-dog.jpg"
            alt=""
            className="w-full h-full object-cover object-right mix-blend-multiply"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, var(--paper) 0%, rgba(250,242,241,0.95) 45%, rgba(250,242,241,0.25) 74%, transparent 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-28"
            style={{
              background: 'linear-gradient(0deg, var(--paper) 0%, transparent 100%)',
            }}
          />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-[1160px] px-4 sm:px-8 space-y-7">
          <motion.div
            variants={heroContainer}
            initial="hidden"
            animate="visible"
            className="max-w-xl space-y-4 sm:space-y-5"
          >
            <motion.p
              variants={heroItem}
              className="text-xs font-medium text-[var(--ink-2)]"
            >
              Raipur street animal rescue network
            </motion.p>

            <motion.h1 variants={heroItem} className="rp-h1">
              <span className="block text-[var(--ink)]">Every stray deserves</span>
              <span className="block text-[var(--berry)] mt-1">
                a second chance
              </span>
            </motion.h1>

            <motion.p
              variants={heroItem}
              className="rp-body text-[var(--ink-2)] max-w-[44ch]"
            >
              Report injured street animals with GPS, fund verified veterinary care, and track every rupee on our live ledger.
            </motion.p>

            <motion.div
              variants={heroItem}
              className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1"
            >
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                onClick={onOpenSos}
                className="rp-btn ink w-full sm:w-auto"
              >
                <Siren size={16} weight="regular" />
                <span>Report an injured animal</span>
                <span className="rp-btn-ic">
                  <ArrowRight size={14} weight="regular" />
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                onClick={onOpenVolunteer}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full rp-glass text-sm font-medium text-[var(--ink)] hover:opacity-90 transition-opacity cursor-pointer w-full sm:w-auto"
              >
                <HandHeart size={16} weight="regular" className="text-[var(--berry)]" />
                <span>Become a volunteer</span>
              </motion.button>
            </motion.div>
          </motion.div>

          {/* Mobile-only framed hero card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.22 }}
            className="lg:hidden rounded-[24px] overflow-hidden border border-[var(--border)] bg-[var(--paper-deep)] shadow-[0_12px_36px_-16px_rgba(34,23,26,0.16)]"
          >
            <div className="relative h-60 overflow-hidden bg-[var(--paper-deep)]">
              <img
                src="/hero-dog.jpg"
                alt="Rescued Indian street dog"
                className="w-full h-full object-cover mix-blend-multiply scale-[1.55] origin-[84%_46%]"
              />
              <div
                className="absolute inset-x-0 bottom-0 h-14"
                style={{
                  background: 'linear-gradient(0deg, var(--paper-deep) 0%, transparent 100%)',
                }}
              />
            </div>

            <div className="px-4 py-3.5 bg-[var(--white)] border-t border-[var(--border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck size={18} weight="regular" className="text-[var(--berry)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--ink)] truncate">
                    100% Vet Bills Audited
                  </div>
                  <div className="text-[11px] text-[var(--ink-2)] truncate">
                    Every rupee tracked on the ledger
                  </div>
                </div>
              </div>
              <Link
                to={isAuthenticated ? '/feed' : '/register'}
                className="shrink-0 px-3.5 py-2 rounded-full bg-[var(--lime)] text-[var(--ink)] text-xs font-medium whitespace-nowrap"
              >
                {isAuthenticated ? 'Open Feed' : 'Sponsor care'}
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Live Platform Impact & Accounting — Deep Plum Contrast Band */}
      <section
        id="stats"
        className="bg-[var(--plum)] text-[var(--plum-ink)] py-10 sm:py-14"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5 sm:mb-6">
            <div>
              <h2 className="rp-h3 text-[var(--plum-ink)]">
                Live Platform Impact &amp; Accounting
              </h2>
              <span className="text-xs text-[var(--plum-ink)]/70">
                Synced from RescuePulse database
              </span>
            </div>
            {onRefreshStats && (
              <button
                type="button"
                onClick={onRefreshStats}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full border border-[var(--border-plum)] bg-white/[0.06] text-xs font-medium text-[var(--plum-ink)]/85 hover:bg-white/[0.12] cursor-pointer transition-colors"
              >
                <ArrowsClockwise
                  size={14}
                  weight="regular"
                  className={statsLoading ? 'animate-spin' : ''}
                />
                <span>{statsLoading ? 'Syncing...' : 'Sync ledger'}</span>
              </button>
            )}
          </div>

          <AnimatePresence mode="wait">
            {statsLoading ? (
              <motion.div
                key="stats-skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <StatsSkeletonGrid />
              </motion.div>
            ) : (
              <motion.div
                key="stats-loaded"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
              >
                {statItems.map((stat) => (
                  <div
                    key={stat.id}
                    className="rounded-2xl border border-[var(--border-plum)] bg-white/[0.05] p-5 sm:p-6 space-y-1.5"
                  >
                    <div className="text-xs font-medium text-[var(--plum-ink)]/70">
                      {stat.label}
                    </div>
                    <div
                      className={`font-display text-2xl sm:text-4xl font-normal tracking-tight tabular-nums ${
                        stat.id === 'audited' ? 'text-[var(--lime)]' : 'text-[var(--plum-ink)]'
                      }`}
                    >
                      {stat.id === 'audited' ? `${auditedPct}%` : stat.value}
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* 3. How RescuePulse Works (anime.js SVG + Framer Motion Crossfade) */}
      <section id="process" className="mx-auto max-w-[1160px] px-4 sm:px-8 py-8 sm:py-16">
        <div className="rounded-[20px] bg-[var(--white)] border border-[var(--border)] p-5 sm:p-10 space-y-6">
          <RescuePipelineDiagram
            activeStep={activeStep}
            onSelectStep={setActiveStep}
          />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 sm:gap-8 items-center">
            <div className="space-y-5 min-w-0">
              <div className="space-y-2">
                <h2 className="rp-h2">
                  From distress call to safe recovery
                </h2>
                <p className="rp-body text-[var(--ink-2)]">
                  Every SOS follows a clear, accountable 4-step care pipeline.
                </p>
              </div>

              <SegmentedControl
                label="Rescue steps"
                value={String(activeStep)}
                onChange={(val) => setActiveStep(Number(val))}
                layout="fill"
                size="sm"
              >
                {STEP_SHORT.map((label, idx) => (
                  <SegmentedControlItem
                    key={label}
                    value={String(idx)}
                    label={label}
                  />
                ))}
              </SegmentedControl>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStep}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="space-y-1.5 pt-1 min-h-[76px]"
                >
                  <h3 className="rp-h3 text-[var(--ink)]">
                    {PROCESS_STEPS[activeStep].step} · {PROCESS_STEPS[activeStep].title}
                  </h3>
                  <p className="rp-body text-[var(--ink-2)]">
                    {PROCESS_STEPS[activeStep].description}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="min-w-0">
              <div className="rounded-2xl overflow-hidden aspect-[4/3] bg-[var(--rose)]">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activeStep}
                    src={STEP_IMAGES[activeStep]}
                    alt={PROCESS_STEPS[activeStep].title}
                    initial={{ opacity: 0, scale: 1.02 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                    className="w-full h-full object-cover"
                  />
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
