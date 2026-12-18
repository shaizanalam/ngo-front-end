import * as React from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  PawPrint,
  Ambulance,
  House,
  Syringe,
  BowlFood,
  Sparkle,
  Heart,
  HandHeart,
  UserPlus,
  ArrowsClockwise,
  MapPin,
} from '@phosphor-icons/react';
import { Collapsible, CollapsibleGroup } from '@astryxdesign/core/Collapsible';
import { GlassCard } from '@/components/ui/liquid-glass-shell';
import { FeedSkeletonCard } from '@/components/ui/Skeleton';
import DoodleCrewFooter from '@/components/ui/doodle-crew-footer-sunny';
import {
  MISSION_CARDS,
  PROGRAMS_DATA,
  INVOLVEMENT_CARDS,
  FAQ_DATA,
} from '@/data/rescuepulse';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import useAuthStore from '../../store/authStore';

const PROGRAM_ICONS = {
  ambulance: Ambulance,
  home: House,
  syringe: Syringe,
  bowl: BowlFood,
  sparkle: Sparkle,
  heart: Heart,
};

const gridVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.07 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 360, damping: 28 },
  },
};

export function EditorialAndDarkSections({
  onOpenSos,
  onOpenVolunteer,
  feedPosts = [],
  feedLoading = false,
  onRefreshFeed,
  stories = [],
}) {
  const { isAuthenticated } = useAuthStore();
  const [istTime, setIstTime] = React.useState('');

  React.useEffect(() => {
    const updateClock = () => {
      try {
        setIstTime(
          new Intl.DateTimeFormat('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }).format(new Date())
        );
      } catch {
        setIstTime('IST');
      }
    };
    updateClock();
    const id = setInterval(updateClock, 30000);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      {/* 4. Our Mission & Vision — Soft Rose Band */}
      <section
        id="mission"
        className="bg-[var(--rose)]/75 border-y border-[var(--border)] py-14 sm:py-20"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="rp-h2">
              Compassion backed by immediate action
            </h2>
            <p className="rp-body text-[var(--ink-2)]">
              “No street animal should suffer unseen when neighbors, volunteers, and transparent care are minutes away.”
            </p>
          </div>

          <motion.div
            variants={gridVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-40px' }}
            className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5"
          >
            {MISSION_CARDS.map((card) => (
              <motion.div key={card.title} variants={cardVariants} className="min-w-0">
                <GlassCard className="h-full flex flex-col gap-4">
                  <div className="rounded-xl overflow-hidden aspect-[16/9] bg-[var(--rose)]">
                    <img
                      src={card.image}
                      alt={card.imageAlt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-2 flex-1 flex flex-col">
                    <div className="text-xs font-medium text-[var(--berry)]">
                      {card.eyebrow}
                    </div>
                    <h3 className="rp-h3 text-[var(--ink)]">{card.title}</h3>
                    <p className="rp-body text-[var(--ink-2)] flex-1">
                      {card.copy}
                    </p>
                    <div className="pt-3 mt-1 border-t border-[var(--border)] text-xs text-[var(--ink-2)]">
                      {card.footer}
                    </div>
                  </div>
                </GlassCard>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* 5. Welfare Initiatives (6 Programs) */}
      <section
        id="programs"
        className="mx-auto max-w-[1160px] px-4 sm:px-8 py-12 sm:py-16 space-y-8"
      >
        <div className="max-w-2xl space-y-2">
          <h2 className="rp-h2">
            Holistic street animal programs
          </h2>
          <p className="rp-body text-[var(--ink-2)]">
            From emergency rescues and recovery homes to preventive sterilization, vaccination, and reflective safety drives.
          </p>
        </div>

        <motion.div
          variants={gridVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-40px' }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {PROGRAMS_DATA.map((prog, idx) => {
            const Icon = PROGRAM_ICONS[prog.icon];
            const wellStyles =
              idx % 3 === 0
                ? 'bg-[var(--rose)] text-[var(--berry)]'
                : idx % 3 === 1
                  ? 'bg-[var(--lime)] text-[var(--ink)]'
                  : 'bg-[var(--plum)] text-[var(--plum-ink)]';
            return (
              <motion.div
                key={prog.title}
                variants={cardVariants}
                whileHover={{ y: -2 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              >
                <GlassCard className="h-full flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`w-10 h-10 rounded-xl grid place-items-center ${wellStyles}`}>
                      <Icon size={18} weight="regular" />
                    </span>
                    <span className="text-xs font-medium text-[var(--ink-2)]">
                      {prog.badge}
                    </span>
                  </div>
                  <h3 className="rp-h3 text-[var(--ink)]">
                    {prog.title}
                  </h3>
                  <p className="text-sm text-[var(--ink-2)] leading-relaxed">
                    {prog.description}
                  </p>
                </GlassCard>
              </motion.div>
            );
          })}
        </motion.div>
      </section>

      {/* 6. Live Animal Rescue Feed & Ledger — Soft Rose-Paper Band */}
      <section
        id="ledger"
        className="bg-[var(--paper-deep)] border-y border-[var(--border)] py-14 sm:py-20"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <div className="text-xs font-medium text-[var(--berry)]">
                Real database cases
              </div>
              <h2 className="rp-h2">
                Live Animal Rescue Feed
              </h2>
              <p className="rp-body text-[var(--ink-2)]">
                Directly pulled from the RescuePulse emergency &amp; recovery ledger.
              </p>
            </div>
            {onRefreshFeed && (
              <button
                type="button"
                onClick={onRefreshFeed}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--white)] text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer transition-colors"
              >
                <ArrowsClockwise
                  size={14}
                  weight="regular"
                  className={feedLoading ? 'animate-spin' : ''}
                />
                <span>{feedLoading ? 'Checking feed...' : 'Refresh feed'}</span>
              </button>
            )}
          </div>

          <AnimatePresence mode="wait">
            {feedLoading ? (
              <motion.div
                key="feed-skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <FeedSkeletonCard />
              </motion.div>
            ) : feedPosts.length > 0 ? (
              <motion.div
                key="feed-posts"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {feedPosts.slice(0, 3).map((post) => {
                    const imgRaw = post.media_urls?.[0] || post.mediaUrls?.[0] || post.image_url;
                    const imgSrc = imgRaw ? resolveMediaUrl(imgRaw) : null;
                    const title = post.title || 'Emergency Rescue Case';
                    const desc = post.description || post.caption || 'Active animal rescue update.';
                    const loc = post.area_name || post.location || 'Raipur Sector';
                    const statusLabel = post.status || 'Active';

                    return (
                      <GlassCard key={post.id || post._id} className="flex flex-col gap-3">
                        {imgSrc && (
                          <div className="rounded-xl overflow-hidden aspect-[16/10] bg-[var(--rose)]">
                            <img src={imgSrc} alt={title} className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="px-2.5 py-1 rounded-full bg-[var(--rose)] text-[var(--berry)] font-medium capitalize">
                            {statusLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--ink-2)] truncate">
                            <MapPin size={12} weight="regular" />
                            <span className="truncate">{loc}</span>
                          </span>
                        </div>
                        <h3 className="rp-h3 text-[var(--ink)] line-clamp-1">{title}</h3>
                        <p className="text-sm text-[var(--ink-2)] line-clamp-2 flex-1">{desc}</p>
                        <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between">
                          <Link
                            to={isAuthenticated ? '/feed' : '/login'}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink)] hover:text-[var(--berry)] transition-colors"
                          >
                            <span>View on live feed</span>
                            <ArrowRight size={13} weight="regular" />
                          </Link>
                        </div>
                      </GlassCard>
                    );
                  })}
                </div>
                <div className="flex justify-center">
                  <Link to={isAuthenticated ? '/feed' : '/login'} className="rp-btn lime">
                    <span>Open Dispatch Feed</span>
                    <span className="rp-btn-ic">
                      <ArrowRight size={14} weight="regular" />
                    </span>
                  </Link>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="feed-loaded"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="max-w-2xl mx-auto rounded-[20px] bg-[var(--white)] border border-dashed border-[var(--border)] p-8 sm:p-10 text-center space-y-4"
              >
                <div className="w-11 h-11 mx-auto rounded-full grid place-items-center bg-[var(--rose)] text-[var(--berry)]">
                  <PawPrint size={22} weight="regular" />
                </div>
                <h3 className="rp-h3 text-[var(--ink)]">
                  Zero Open Critical Trauma Cases
                </h3>
                <p className="text-sm text-[var(--ink-2)] max-w-md mx-auto leading-relaxed">
                  Recent rescue operations have been resolved. Log in to the feed to report new emergencies or support ongoing recovery care.
                </p>
                <div className="pt-1">
                  <Link to={isAuthenticated ? '/feed' : '/login'} className="rp-btn lime">
                    <span>Open Dispatch Feed</span>
                    <span className="rp-btn-ic">
                      <ArrowRight size={14} weight="regular" />
                    </span>
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* 7. Make a Difference Today (3 Distinct Tonal Cards: White / Lime / Deep Plum) */}
      <section
        id="help"
        className="mx-auto max-w-[1160px] px-4 sm:px-8 py-14 sm:py-20 space-y-8"
      >
        <div className="max-w-2xl space-y-2">
          <h2 className="rp-h2">
            Three ways you can save lives
          </h2>
          <p className="rp-body text-[var(--ink-2)]">
            Choose how you want to participate in Raipur’s street animal rescue network.
          </p>
        </div>

        <motion.div
          variants={gridVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-40px' }}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {INVOLVEMENT_CARDS.map((card, idx) => {
            const Icon =
              card.id === 'adopt' ? House : card.id === 'volunteer' ? UserPlus : HandHeart;

            const isLime = card.id === 'volunteer';
            const isPlum = card.id === 'donate';

            const cardClasses = isLime
              ? 'rounded-2xl bg-[var(--lime)] text-[var(--ink)] border border-[var(--border)] p-6 sm:p-7 h-full flex flex-col gap-5'
              : isPlum
                ? 'rounded-2xl bg-[var(--plum)] text-[var(--plum-ink)] border border-[var(--border-plum)] p-6 sm:p-7 h-full flex flex-col gap-5'
                : 'rounded-2xl bg-[var(--white)] text-[var(--ink)] border border-[var(--border)] p-6 sm:p-7 h-full flex flex-col gap-5';

            const iconClasses = isLime
              ? 'w-10 h-10 rounded-xl grid place-items-center bg-[var(--ink)] text-[var(--lime)]'
              : isPlum
                ? 'w-10 h-10 rounded-xl grid place-items-center bg-white/10 text-[var(--lime)]'
                : 'w-10 h-10 rounded-xl grid place-items-center bg-[var(--rose)] text-[var(--berry)]';

            const indexClasses = isPlum
              ? 'text-xs font-medium tabular-nums text-[var(--lime)]'
              : isLime
                ? 'text-xs font-medium tabular-nums text-[var(--ink)]/70'
                : 'text-xs font-medium tabular-nums text-[var(--berry)]';

            const descClasses = isPlum
              ? 'text-sm text-[var(--plum-ink)]/75 leading-relaxed'
              : 'text-sm text-[var(--ink)]/75 leading-relaxed';

            return (
              <motion.div
                key={card.id}
                variants={cardVariants}
                whileHover={{ y: -3 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              >
                <div className={cardClasses}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={iconClasses}>
                      <Icon size={18} weight="regular" />
                    </span>
                    <span className={indexClasses}>0{idx + 1}</span>
                  </div>
                  <div className="space-y-2 flex-1">
                    <h3 className={`rp-h3 ${isPlum ? 'text-[var(--plum-ink)]' : 'text-[var(--ink)]'}`}>
                      {card.title}
                    </h3>
                    <p className={descClasses}>
                      {card.description}
                    </p>
                  </div>
                  <div className="pt-2">
                    {card.action === 'volunteer' ? (
                      <button
                        type="button"
                        onClick={onOpenVolunteer}
                        className="rp-btn ink"
                      >
                        <span>{card.cta}</span>
                        <span className="rp-btn-ic">
                          <ArrowRight size={14} weight="regular" />
                        </span>
                      </button>
                    ) : isPlum ? (
                      <Link
                        to={isAuthenticated ? '/feed' : '/login'}
                        className="rp-btn lime"
                      >
                        <span>{card.cta}</span>
                        <span className="rp-btn-ic">
                          <ArrowRight size={14} weight="regular" />
                        </span>
                      </Link>
                    ) : (
                      <Link
                        to={isAuthenticated ? '/feed' : '/register'}
                        className="rp-btn ink"
                      >
                        <span>{card.cta}</span>
                        <span className="rp-btn-ic">
                          <ArrowRight size={14} weight="regular" />
                        </span>
                      </Link>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </section>

      {/* 8. Stories of Hope & Healing (Dark Plum Contrast Band) */}
      <section
        id="stories"
        className="bg-[var(--plum)] text-[var(--plum-ink)] py-16 sm:py-24 mt-6"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-8 space-y-8 text-center">
          <div className="max-w-xl mx-auto space-y-2">
            <div className="text-xs font-medium text-[var(--lime)]">
              Verified recovery archive
            </div>
            <h2 className="rp-h2 text-[var(--plum-ink)]">
              Stories of hope and healing
            </h2>
            <p className="text-sm text-[var(--plum-ink)]/70">
              Synced from completed and audited RescuePulse cases.
            </p>
          </div>

          {stories.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              {stories.slice(0, 3).map((story, idx) => (
                <div
                  key={story.id || idx}
                  className="rounded-2xl border border-[var(--border-plum)] bg-white/[0.05] p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <span className="text-xs font-medium text-[var(--lime)]">
                      {story.tag || 'Verified Recovery'}
                    </span>
                    <p className="text-sm text-[var(--plum-ink)]/90 leading-relaxed">
                      “{story.quote || story.description}”
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[var(--border-plum)] text-xs font-medium text-[var(--plum-ink)]">
                    {story.author || story.title}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="max-w-2xl mx-auto rounded-[20px] border border-dashed border-[var(--border-plum)] bg-white/[0.04] p-8 sm:p-10 space-y-4">
              <div className="w-11 h-11 mx-auto rounded-full grid place-items-center bg-white/10 text-[var(--lime)]">
                <Heart size={20} weight="regular" />
              </div>
              <h3 className="rp-h3 text-[var(--plum-ink)]">
                No published recovery stories yet
              </h3>
              <p className="text-sm text-[var(--plum-ink)]/70 max-w-md mx-auto leading-relaxed">
                Verified rescue stories and clinic milestones appear here once active cases are completed and published by the dispatch team.
              </p>
              <div className="pt-1">
                <Link
                  to={isAuthenticated ? '/feed' : '/login'}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full border border-[var(--border-plum)] text-sm font-medium text-[var(--plum-ink)] hover:bg-white/10 transition-colors"
                >
                  <span>View case archive</span>
                  <ArrowRight size={14} weight="regular" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 9. Frequently Asked Questions (Astryx CollapsibleGroup) */}
      <section
        id="faq"
        className="mx-auto max-w-[1160px] px-4 sm:px-8 py-14 sm:py-20 space-y-8"
      >
        <h2 className="rp-h2">
          Everything you need to know
        </h2>

        <GlassCard className="!p-2 sm:!p-4">
          <CollapsibleGroup type="single" hasDividers density="spacious">
            {FAQ_DATA.map((item, idx) => (
              <div
                key={item.q}
                className={idx < FAQ_DATA.length - 1 ? 'border-b border-[var(--border)]' : ''}
              >
                <Collapsible
                  value={String(idx)}
                  trigger={
                    <span className="block py-3.5 sm:py-4 text-sm sm:text-[15px] font-medium text-[var(--ink)] leading-snug">
                      {item.q}
                    </span>
                  }
                >
                  <p className="pb-4 text-sm text-[var(--ink-2)] leading-relaxed">
                    {item.a}
                  </p>
                </Collapsible>
              </div>
            ))}
          </CollapsibleGroup>
        </GlassCard>
      </section>

      {/* 10. Doodle Crew Footer (RescuePulse Colors + Dog, Cat & Human Crew) */}
      <DoodleCrewFooter
        palette={{ background: '#2a181c', ink: '#f7e9e7', accent: '#e3f04a' }}
        wordmark="RESCUE"
        brand="RescuePulse"
        blurb="Community animal rescue, rehabilitation, and transparent care ledger in Raipur, Chhattisgarh."
        tagline="Every rupee audited. Every life counts."
        actions={[
          { label: 'Report SOS now', icon: 'heart', variant: 'solid', onClick: onOpenSos },
          { label: 'Apply as Volunteer', icon: 'sparkle', variant: 'outline', onClick: onOpenVolunteer },
        ]}
        crew={[
          { kind: 'dog', letter: 0, seat: 'front', offset: -0.32, name: 'Sheru', says: 'Ready for rescue!' },
          { kind: 'cat', letter: 1, seat: 'top', offset: 0.02, name: 'Mimi', says: 'Safe & fed.' },
          { kind: 'kid', letter: 2, seat: 'top', offset: -0.05, name: 'Juno', says: 'Every rupee counts!' },
          { kind: 'dog', letter: 4, seat: 'behind', offset: 0, name: 'Bholu', says: 'Thanks for helping!' },
          { kind: 'cat', letter: 5, seat: 'front', offset: 0.42, flip: true, name: 'Patch', says: 'Report SOS anytime.' },
        ]}
        doodles={['heart', 'star', 'sparkle', 'heart', 'bolt', 'star']}
        doodleCount={10}
        columns={[
          { title: 'Rescue', links: [{ label: 'Mission', href: '#mission' }, { label: 'Programs', href: '#programs' }, { label: 'Rescue Process', href: '#process' }] },
          { title: 'Ledger', links: [{ label: 'Live Feed', href: '#ledger' }, { label: 'Stories', href: '#stories' }, { label: 'FAQ', href: '#faq' }] },
          { title: 'Account', links: [{ label: 'Sign In', href: '/login' }, { label: 'Register', href: '/register' }] },
          { title: 'Raipur', links: [{ label: '24/7 Emergency SOS', href: '#top' }, { label: 'Adopt · Volunteer · Donate', href: '#help' }] },
        ]}
        socials={[{ label: `Raipur · ${istTime || '24/7 SOS'}`, href: '#top' }]}
        legal={[{ label: 'Sign In', href: '/login' }, { label: 'Register', href: '/register' }]}
        copyright="© 2026 RescuePulse Platform. All rights reserved."
      />
    </>
  );
}
