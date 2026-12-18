import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { MotionConfig, motion, useScroll, useSpring } from 'motion/react';
import { Siren, HandHeart } from '@phosphor-icons/react';
import { LiquidGlassShell } from '@/components/ui/liquid-glass-shell';
import { Navbar } from '@/components/Navbar';
import { VolunteerModal } from '@/components/VolunteerModal';
import { HeroAndTimeline } from '@/components/sections/HeroAndTimeline';
import { EditorialAndDarkSections } from '@/components/sections/EditorialAndDarkSections';
import { donationAPI, postAPI } from '../services/api';
import useAuthStore from '../store/authStore';

export default function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();
  const [volunteerOpen, setVolunteerOpen] = React.useState(false);

  const [stats, setStats] = React.useState(null);
  const [statsLoading, setStatsLoading] = React.useState(true);
  const [feedPosts, setFeedPosts] = React.useState([]);
  const [feedLoading, setFeedLoading] = React.useState(true);
  const [stories, setStories] = React.useState([]);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 30,
    restDelta: 0.001,
  });

  const fetchStats = React.useCallback(async () => {
    setStatsLoading(true);
    try {
      const res = await donationAPI.getStats();
      const data = res.data?.data || res.data || null;
      setStats(data);
    } catch {
      setStats(null);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const fetchFeed = React.useCallback(async () => {
    setFeedLoading(true);
    try {
      const res = await postAPI.getFeed();
      const list = res.data?.data?.posts || res.data?.posts || res.data?.data || [];
      const arr = Array.isArray(list) ? list : [];
      setFeedPosts(arr);
      const resolved = arr.filter((p) => String(p.status || '').toLowerCase() === 'resolved');
      if (resolved.length > 0) {
        setStories(
          resolved.map((p) => ({
            id: p.id || p._id,
            title: p.title || 'Resolved Rescue',
            quote: p.description || p.caption || '',
            author: `${p.title || 'Rescue Case'} — ${p.area_name || p.location || 'Raipur'}`,
            tag: 'Verified Recovery',
          }))
        );
      }
    } catch {
      setFeedPosts([]);
    } finally {
      setFeedLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await donationAPI.getStats();
        if (!active) return;
        setStats(res.data?.data || res.data || null);
      } catch {
        if (active) setStats(null);
      } finally {
        if (active) setStatsLoading(false);
      }
    })();
    (async () => {
      try {
        const res = await postAPI.getFeed();
        if (!active) return;
        const list = res.data?.data?.posts || res.data?.posts || res.data?.data || [];
        const arr = Array.isArray(list) ? list : [];
        setFeedPosts(arr);
        const resolved = arr.filter((p) => String(p.status || '').toLowerCase() === 'resolved');
        if (resolved.length > 0) {
          setStories(
            resolved.map((p) => ({
              id: p.id || p._id,
              title: p.title || 'Resolved Rescue',
              quote: p.description || p.caption || '',
              author: `${p.title || 'Rescue Case'} — ${p.area_name || p.location || 'Raipur'}`,
              tag: 'Verified Recovery',
            }))
          );
        }
      } catch {
        if (active) setFeedPosts([]);
      } finally {
        if (active) setFeedLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleOpenSos = React.useCallback(() => {
    if (isAuthenticated) {
      navigate('/feed?sos=1');
    } else {
      navigate('/login');
    }
  }, [isAuthenticated, navigate]);

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[2px] bg-[var(--berry)] origin-left z-[60] pointer-events-none"
        aria-hidden="true"
      />

      <LiquidGlassShell className="pb-[calc(76px+var(--safe-area-inset-bottom))] md:pb-0">
        <Navbar onOpenSos={handleOpenSos} />

        <main>
          <HeroAndTimeline
            onOpenSos={handleOpenSos}
            onOpenVolunteer={() => setVolunteerOpen(true)}
            stats={stats}
            statsLoading={statsLoading}
            onRefreshStats={fetchStats}
          />
          <EditorialAndDarkSections
            onOpenSos={handleOpenSos}
            onOpenVolunteer={() => setVolunteerOpen(true)}
            feedPosts={feedPosts}
            feedLoading={feedLoading}
            onRefreshFeed={fetchFeed}
            stories={stories}
          />
        </main>

        {/* Mobile Thumb-Zone Action Bar */}
        <div
          className="md:hidden rp-mobile-bar flex items-center gap-2"
          role="region"
          aria-label="Quick emergency actions"
        >
          <button
            type="button"
            onClick={handleOpenSos}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-[var(--lime)] text-[var(--ink)] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <Siren size={16} weight="regular" />
            <span>Report SOS</span>
          </button>
          <button
            type="button"
            onClick={() => setVolunteerOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--white)] border border-[var(--border)] text-[var(--ink)] text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
          >
            <HandHeart size={16} weight="regular" />
            <span>Volunteer</span>
          </button>
        </div>

        <VolunteerModal
          open={volunteerOpen}
          onClose={() => setVolunteerOpen(false)}
        />
      </LiquidGlassShell>
    </MotionConfig>
  );
}
