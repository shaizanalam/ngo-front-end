import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useLocation, useNavigate, Navigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import { userAPI, postAPI } from '../../services/api';
import { AppLayout } from '../../components/layout/AppLayout';
import { resolveMediaUrl, getAnimalFallbackImage, extractTaggedDonors } from '../../utils/mediaUrl';
import {
  ArrowLeft,
  CheckCircle2,
  Calendar,
  MapPin,
  Heart,
  Receipt,
  Repeat,
  Award,
  ShieldCheck,
  Share2,
  Copy,
  Check,
  Compass,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  UserCheck,
  Shield,
  Layers,
} from 'lucide-react';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Recently';

export default function PublicUserProfile() {
  const { userId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user: currentUser } = useAuthStore();

  // Extract any passed donor / post payload from state for instant zero-latency render
  const stateDonor = location.state?.donor;
  const statePost = location.state?.post;

  const currentUserId = currentUser?.id || currentUser?.user_id;
  const isAdmin = String(currentUser?.role || '').toLowerCase() === 'admin';
  const isMe = Boolean(currentUserId && userId && String(currentUserId) === String(userId));

  // Profile data state
  const [profile, setProfile] = useState({
    name: stateDonor?.name || 'Rescue Supporter',
    userId: userId || stateDonor?.userId || '',
    role: stateDonor?.role || null, // actual role from database
    avatar: stateDonor?.avatar || null,
    is_verified: true,
    created_at: stateDonor?.created_at || null,
    is_monthly_donor: Boolean(stateDonor?.is_monthly_donor),
    monthly_pledge_amount: Number(stateDonor?.monthly_pledge_amount || 0),
  });

  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeTab, setActiveTab] = useState('rescues'); // 'rescues' | 'ledger' | 'about'
  const [speciesFilter, setSpeciesFilter] = useState('all'); // 'all' | 'dog' | 'cat' | 'cow'

  const [postsFeed, setPostsFeed] = useState([]);
  const [totalFundedAmount, setTotalFundedAmount] = useState(Number(stateDonor?.amount_used || 0));

  // ── Fetch user profile from API (if supported) & Posts to assemble verified impact
  useEffect(() => {
    if (!isAdmin && !isMe) return;
    let isMounted = true;
    setLoading(true);

    // 1. Fetch actual user profile directly from database
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
    if (userId && isUuid) {
      userAPI
        .getPublicProfile(userId)
        .then((res) => {
          if (!isMounted) return;
          const u = res.data?.data || res.data?.user || res.data;
          if (u && typeof u === 'object') {
            setProfile((prev) => ({
              ...prev,
              name: u.name || prev.name,
              avatar: u.profile_picture || prev.avatar,
              role: u.role || prev.role, // actual role from database (admin/volunteer/user)
              is_verified: u.is_verified ?? prev.is_verified,
              created_at: u.created_at || prev.created_at,
              is_monthly_donor: Boolean(u.is_monthly_donor ?? prev.is_monthly_donor),
              monthly_pledge_amount: Number(u.monthly_pledge_amount || prev.monthly_pledge_amount),
            }));
          }
        })
        .catch((err) => {
          console.warn('Could not fetch user profile from DB:', err);
        });
    }


    // 2. Fetch posts feed to compute funded rescue history
    postAPI
      .getFeed({ limit: 100 })
      .then((res) => {
        if (!isMounted) return;
        const rows = res.data?.data?.posts || res.data?.posts || res.data?.data || res.data || [];
        if (Array.isArray(rows)) {
          setPostsFeed(rows);
        }
      })
      .catch((err) => {
        console.warn('Could not load posts feed for user profile:', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [userId, isAdmin, isMe]);

  const fundedCases = useMemo(() => {
    const list = Array.isArray(postsFeed) ? [...postsFeed] : [];
    if (statePost && statePost.id && !list.some((p) => p.id === statePost.id)) {
      list.unshift(statePost);
    }

    const matches = [];
    for (const p of list) {
      const donors = extractTaggedDonors(p) || [];
      const matchedDonor = donors.find((d) => {
        const dId = d.userId || d.user_id || d.id;
        if (userId && dId && String(dId) === String(userId)) return true;
        if (profile?.name && d.name && d.name.trim().toLowerCase() === profile.name.trim().toLowerCase()) {
          return true;
        }
        return false;
      });
      const isAuthor = Boolean(userId && (p.author_id === userId || p.user_id === userId || p.creator_id === userId));
      if (matchedDonor || isAuthor) {
        matches.push({
          ...p,
          donorContribution: Number(matchedDonor?.amount || matchedDonor?.amount_used || 0),
        });
      }
    }
    return matches;
  }, [postsFeed, statePost, userId, profile?.name]);

  useEffect(() => {
    const sum = fundedCases.reduce((acc, c) => acc + Number(c.donorContribution || 0), 0);
    if (sum > 0) {
      setTotalFundedAmount(sum);
    }
  }, [fundedCases]);

  const filteredCases = useMemo(() => {
    if (speciesFilter === 'all') return fundedCases;
    return fundedCases.filter((c) =>
      String(c.animal_type || c.species || '').toLowerCase().includes(speciesFilter)
    );
  }, [fundedCases, speciesFilter]);

  const handleCopyId = useCallback(() => {
    if (!profile?.userId) return;
    navigator.clipboard?.writeText(String(profile.userId));
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  }, [profile?.userId]);

  const handleCopyLink = useCallback(() => {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }, []);

  if (!isAdmin && !isMe) {
    return <Navigate to="/feed" replace />;
  }

  if (isMe) {
    return <Navigate to="/profile" replace />;
  }

  const actualRole = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'User';
  const roleString = String(profile?.role || 'user').toLowerCase();
  const roleMeta = {
    admin: { label: 'Admin', tier: 'System Administrator' },
    volunteer: { label: 'Volunteer', tier: 'Field Responder' },
    user: { label: 'User', tier: 'Community Supporter' },
  }[roleString] ?? { label: actualRole, tier: 'Community Member' };

  const joinedDateFormatted = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : 'November 2026';

  const userInitial = profile?.name ? profile.name.trim().charAt(0).toUpperCase() : 'U';

  // Badges calculation
  const publicBadges = [
    {
      id: 1,
      icon: 'ID',
      name: 'Verified Account',
      desc: 'Account verified with registered contact details',
      tier: 'Verified',
      unlocked: true,
    },
    {
      id: 2,
      icon: 'DONOR',
      name: 'Case Donor',
      desc: totalFundedAmount > 0
        ? `Contributed ${fmtINR(totalFundedAmount)} toward clinic bills and care`
        : 'Supporter on RescuePulse',
      tier: totalFundedAmount >= 5000 ? 'Gold Supporter' : 'Supporter',
      unlocked: totalFundedAmount > 0,
    },
    {
      id: 3,
      icon: 'CASE',
      name: 'Rescue Supporter',
      desc: fundedCases.length > 0
        ? `Funded ${fundedCases.length} rescue cases`
        : 'Registered member in the Raipur area',
      tier: fundedCases.length >= 3 ? 'Regular Supporter' : 'Member',
      unlocked: fundedCases.length > 0,
    },
    {
      id: 4,
      icon: 'PLAN',
      name: 'Monthly Supporter',
      desc: profile?.is_monthly_donor
        ? `Monthly pledge active at ${fmtINR(profile.monthly_pledge_amount)}/mo`
        : 'Recurring monthly support option',
      tier: profile?.is_monthly_donor ? `${fmtINR(profile.monthly_pledge_amount)}/mo` : 'Member',
      unlocked: Boolean(profile?.is_monthly_donor),
    },
  ];

  return (
    <AppLayout onOpenSos={() => navigate('/feed')}>
      <div className="space-y-6 max-w-5xl mx-auto pb-16 select-none">
        {/* ── 0. Back Navigation Bar & Public Record Indicator ─────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F4F4F5] border border-black/10 text-xs font-medium text-[#171717] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#525252]" strokeWidth={1.5} />
            <span>Back to Feed</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#525252] text-xs font-medium border border-black/8">
              <ShieldCheck className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
              Public Impact Record
            </span>

            <button
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F4F4F5] border border-black/10 text-xs font-medium text-[#171717] transition-colors cursor-pointer"
              title="Share profile link"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                  <span className="text-[#22171a] font-semibold">Link Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                  <span>Share Profile</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ── Optional Notice if viewing own profile ────────────────────────── */}
        {isMe && (
          <div className="p-3.5 rounded-xl bg-white border border-black/8 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#171717] font-medium">
              <UserCheck className="w-4 h-4 text-[#22171a] shrink-0" strokeWidth={1.5} />
              <span>You are viewing your public community profile as other users see it.</span>
            </div>
            <button
              onClick={() => navigate('/profile')}
              className="px-3 py-1.5 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white font-semibold transition-colors shrink-0 cursor-pointer"
            >
              My Settings & Edit →
            </button>
          </div>
        )}

        {/* ── 1. Hero Profile Card ─────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-black/8 relative">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            {/* Left: Avatar & Public Identity */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              {/* Avatar Block */}
              <div className="relative shrink-0">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-[#F4F4F5] border border-black/10 relative">
                  {profile.avatar ? (
                    <img
                      src={resolveMediaUrl(profile.avatar)}
                      alt={profile.name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-full h-full bg-[#22171a] text-white font-semibold text-3xl sm:text-4xl flex items-center justify-center tracking-tight">
                      {userInitial}
                    </div>
                  )}
                </div>

                {/* Verified Identity Badge */}
                {profile.is_verified && (
                  <div
                    className="absolute -top-1 -right-1 w-7 h-7 rounded-full bg-[#22171a] text-white flex items-center justify-center border-2 border-white"
                    title="Verified Identity"
                  >
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                )}
              </div>

              {/* Name, Roles & Metadata */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-semibold text-[#171717] tracking-tight">
                    {profile.name}
                  </h1>

                  {/* Role Pill displaying actual database role */}
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-xs font-medium ${roleString === 'admin'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : roleString === 'volunteer'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-[#22171a]/8 text-[#22171a] border border-[#22171a]/15'
                      }`}
                  >
                    {actualRole}
                  </span>

                  {/* Verified Pill */}
                  {profile.is_verified && (
                    <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#22171a]/8 text-[#22171a] border border-[#22171a]/15 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                      Verified
                    </span>
                  )}
                </div>

                {/* Role Tier Subtitle */}
                <p className="text-xs font-medium text-[#22171a]">
                  {roleMeta.tier}
                </p>

                {/* Public Metadata Tags */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFAFA] text-[#525252] text-xs font-medium border border-black/8">
                    <Calendar className="w-3.5 h-3.5 text-[#737373]" strokeWidth={1.5} />
                    Member since {joinedDateFormatted}
                  </span>

                  {profile.userId && (
                    <button
                      onClick={handleCopyId}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#525252] text-xs font-medium transition-colors cursor-pointer border border-black/8"
                      title="Click to copy public ID"
                    >
                      <span className="font-mono text-xs font-medium text-[#171717]">
                        ID: #{String(profile.userId).slice(0, 8)}
                      </span>
                      {copiedId ? (
                        <Check className="w-3 h-3 text-[#22171a]" strokeWidth={1.5} />
                      ) : (
                        <Copy className="w-3 h-3 text-[#737373]" strokeWidth={1.5} />
                      )}
                    </button>
                  )}

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFAFA] text-[#525252] text-xs font-medium border border-black/8">
                    <MapPin className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
                    Raipur Rescue Sector
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#22171a]/8 text-[#22171a] text-xs font-medium border border-[#22171a]/15">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22171a]" />
                    Account: active
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Action Buttons */}
            <div className="flex flex-wrap md:flex-col items-stretch gap-2 w-full md:w-auto shrink-0 pt-2 md:pt-0">
              <div className="flex items-center gap-2 w-full">
                <button
                  onClick={() => navigate('/feed')}
                  className="flex-1 md:flex-initial px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4" strokeWidth={1.5} />
                  <span>Open Feed</span>
                </button>

                <button
                  onClick={handleCopyLink}
                  className="flex-1 md:flex-initial px-4 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#171717] border border-black/10 text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#22171a]" strokeWidth={1.5} />
                  <span>{copiedLink ? 'Link Copied' : 'Share Profile'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Active Monthly Donor Banner if applicable */}
          {profile.is_monthly_donor && (
            <div className="mt-5 p-3 rounded-xl bg-[#FAFAFA] border border-black/8 text-[#22171a] text-xs font-medium flex items-center gap-2">
              <Repeat className="w-4 h-4 text-[#9e4760]" strokeWidth={1.5} />
              <span>
                Active Monthly Donor · Contributing{' '}
                <span className="font-mono tabular-nums font-semibold">{fmtINR(profile.monthly_pledge_amount)}/month</span>
              </span>
            </div>
          )}
        </div>

        {/* ── 2. Verified Impact Stats Grid ─────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Rescues Contributed */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#525252]">
                Rescues Contributed
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#FAFAFA] text-[#22171a] border border-black/8 flex items-center justify-center">
                <Heart className="w-4 h-4" strokeWidth={1.5} />
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-3xl font-semibold text-[#171717] tracking-tight">
                  {fundedCases.length}
                </span>
                <span className="text-xs font-medium text-[#737373]">cases</span>
              </div>
              <p className="text-xs text-[#525252] mt-0.5">
                {fundedCases.length > 0
                  ? `${fundedCases.length} verified recoveries supported`
                  : 'Active community benefactor'}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className="text-[#22171a] font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Logged on Ledger
              </span>
              <span className="text-[#737373]">Verified</span>
            </div>
          </div>

          {/* Card 2: Total Donated */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#525252]">
                Total Impact
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#FAFAFA] text-[#22171a] border border-black/8 flex items-center justify-center">
                <Receipt className="w-4 h-4" strokeWidth={1.5} />
              </div>
            </div>
            <div className="mt-3">
              <span className="font-mono tabular-nums text-3xl font-semibold text-[#171717] tracking-tight">
                {fmtINR(totalFundedAmount)}
              </span>
              <p className="text-xs text-[#525252] mt-0.5">Used for clinic bills and care</p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className="text-[#22171a] font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Direct Care
              </span>
              <span className="text-[#737373]">FIFO Allocation</span>
            </div>
          </div>

          {/* Card 3: Guardian Status */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#525252]">
                Donor Status
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#FAFAFA] text-[#22171a] border border-black/8 flex items-center justify-center">
                <Repeat className="w-4 h-4" strokeWidth={1.5} />
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-semibold text-[#171717] tracking-tight truncate">
                  {profile.is_monthly_donor ? 'Monthly Donor' : 'Supporter'}
                </span>
              </div>
              <p className="text-xs text-[#525252] mt-0.5">
                {profile.is_monthly_donor
                  ? `${fmtINR(profile.monthly_pledge_amount)}/mo recurring pledge`
                  : 'General rescue supporter'}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className="text-[#22171a] font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Verified
              </span>
              <span className="text-[#737373]">Standing Pledge</span>
            </div>
          </div>

          {/* Card 4: Community Tier */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#525252]">
                Supporter Level
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#FAFAFA] text-[#9e4760] border border-black/8 flex items-center justify-center">
                <Award className="w-4 h-4" strokeWidth={1.5} />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-xl font-semibold text-[#171717] tracking-tight">
                {totalFundedAmount >= 5000
                  ? 'Gold Supporter'
                  : totalFundedAmount >= 500
                    ? 'Silver Supporter'
                    : 'Community Member'}
              </span>
              <p className="text-xs text-[#525252] mt-0.5">Active donor record</p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className="text-[#9e4760] font-medium flex items-center gap-1">
                <Award className="w-3.5 h-3.5" strokeWidth={1.5} /> Tier 1 Verified
              </span>
              <span className="text-[#737373]">Raipur</span>
            </div>
          </div>
        </div>

        {/* ── 3. Verified Badges & Honors Showcase ─────────────────────────── */}
        <div className="bg-white rounded-2xl p-6 border border-black/8 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#171717]">Badges</h3>
              <p className="text-xs text-[#525252] mt-0.5">
                Milestones reached by {profile.name}
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-medium text-[#22171a] bg-[#22171a]/8 border border-[#22171a]/15 px-2.5 py-1 rounded-md">
              {publicBadges.filter((b) => b.unlocked).length} / {publicBadges.length} Earned
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {publicBadges.map((badge) => (
              <div
                key={badge.id}
                className={`p-4 rounded-xl border transition-colors flex flex-col justify-between ${badge.unlocked
                  ? 'bg-[#FAFAFA] border-black/8 hover:border-black/15'
                  : 'bg-white border-black/8 opacity-60'
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded bg-[#22171a]/8 text-[#22171a]">{badge.icon}</span>
                    {badge.unlocked && (
                      <span className="text-[11px] font-medium text-[#22171a] bg-white px-2 py-0.5 rounded-md border border-[#22171a]/20">
                        {badge.tier}
                      </span>
                    )}
                  </div>
                  <h4 className="text-xs font-semibold text-[#171717] mt-2">{badge.name}</h4>
                  <p className="text-xs text-[#525252] mt-1 line-clamp-2">{badge.desc}</p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-black/8 flex items-center justify-between text-[11px]">
                  <span
                    className={`font-medium flex items-center gap-1 ${badge.unlocked ? 'text-[#22171a]' : 'text-[#737373]'
                      }`}
                  >
                    {badge.unlocked ? <Check className="w-3 h-3 text-[#22171a]" strokeWidth={1.5} /> : null}
                    {badge.unlocked ? 'Earned' : 'In Progress'}
                  </span>
                  <span className="text-[#737373] font-mono">Verified</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── 4. Main Activity Tabs ───────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-black/8 space-y-5">
          {/* Top Tabs */}
          <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-black/8">
            <button
              onClick={() => setActiveTab('rescues')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${activeTab === 'rescues'
                ? 'bg-[#22171a] text-white'
                : 'bg-[#FAFAFA] text-[#525252] border border-black/8 hover:bg-[#F4F4F5] hover:text-[#171717]'
                }`}
            >
              <span>Rescues Supported (<span className="font-mono tabular-nums">{fundedCases.length}</span>)</span>
            </button>

            <button
              onClick={() => setActiveTab('ledger')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${activeTab === 'ledger'
                ? 'bg-[#22171a] text-white'
                : 'bg-[#FAFAFA] text-[#525252] border border-black/8 hover:bg-[#F4F4F5] hover:text-[#171717]'
                }`}
            >
              <span>Transparency Ledger</span>
            </button>

            <button
              onClick={() => setActiveTab('about')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${activeTab === 'about'
                ? 'bg-[#22171a] text-white'
                : 'bg-[#FAFAFA] text-[#525252] border border-black/8 hover:bg-[#F4F4F5] hover:text-[#171717]'
                }`}
            >
              <span>About Supporter</span>
            </button>
          </div>

          {/* TAB 1: RESCUES SUPPORTED */}
          {activeTab === 'rescues' && (
            <div className="space-y-4">
              {/* Species Filter */}
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: 'All Species' },
                  { id: 'dog', label: 'Dogs' },
                  { id: 'cat', label: 'Cats' },
                  { id: 'cow', label: 'Cows' },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSpeciesFilter(s.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${speciesFilter === s.id
                      ? 'bg-[#22171a] text-white'
                      : 'bg-[#FAFAFA] text-[#525252] border border-black/8 hover:bg-[#F4F4F5]'
                      }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Cases Grid */}
              {filteredCases.length === 0 ? (
                <div className="p-8 text-center bg-[#FAFAFA] rounded-xl border border-dashed border-black/15 space-y-2">
                  <h4 className="text-sm font-semibold text-[#171717]">
                    No cases found in this category
                  </h4>
                  <p className="text-xs text-[#525252] max-w-md mx-auto">
                    {profile.name} has supported the animal rescue relief fund. Contributions are
                    automatically allocated to emergency medical treatments on a first-in, first-out
                    basis.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredCases.map((c, index) => {
                    const fallbackImg = getAnimalFallbackImage(c.animal_type, index);
                    const rawThumb = Array.isArray(c.media_urls) && c.media_urls[0]
                      ? typeof c.media_urls[0] === 'string'
                        ? c.media_urls[0]
                        : c.media_urls[0]?.url
                      : null;
                    const thumb = resolveMediaUrl(rawThumb) || fallbackImg;

                    return (
                      <div
                        key={c.id || index}
                        className="bg-white rounded-xl border border-black/8 overflow-hidden hover:border-black/20 transition-colors flex flex-col justify-between"
                      >
                        <div className="relative aspect-[4/5] w-full bg-[#F4F4F5] overflow-hidden">
                          <img
                            src={thumb}
                            alt={c.title || 'Rescue Case'}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.src = fallbackImg;
                            }}
                          />
                          <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md text-xs font-medium capitalize bg-white/90 text-[#22171a] border border-[#22171a]/15">
                            {c.status || 'Resolved'}
                          </span>
                          <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/75 text-white text-xs font-mono tabular-nums font-medium">
                            #{c.id ? String(c.id).slice(-6) : 'RP'}
                          </span>
                        </div>

                        <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-xs font-semibold text-[#171717] truncate">
                                {c.title || 'Rescue Operation'}
                              </h4>
                              <span className="text-xs text-[#737373] shrink-0">
                                {fmtDate(c.created_at)}
                              </span>
                            </div>

                            <p className="text-xs text-[#525252] line-clamp-2 mt-1">
                              {c.content || 'Medical care and recovery logs completed successfully.'}
                            </p>
                          </div>

                          {/* Allocation Info Pill */}
                          <div className="pt-2.5 border-t border-black/8 flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAFAFA] text-[#22171a] font-mono tabular-nums text-xs font-medium border border-black/8">
                              {fmtINR(c.donorContribution || stateDonor?.amount_used || 20)} funded
                              by {profile.name}
                            </span>

                            <button
                              onClick={() => navigate('/feed')}
                              className="text-[#22171a] hover:text-[#9e4760] font-semibold text-xs hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <span>View Case</span>
                              <ExternalLink className="w-3 h-3" strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TRANSPARENCY LEDGER */}
          {activeTab === 'ledger' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#22171a]/8 border border-[#22171a]/15 flex items-center justify-between text-xs text-[#22171a] font-medium">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#22171a] shrink-0" strokeWidth={1.5} />
                  <span>
                    Public Ledger: donations are matched directly to uploaded clinic bills.
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-[#22171a] bg-white px-2 py-0.5 rounded-md border border-[#22171a]/15">
                  FIFO Protocol
                </span>
              </div>

              {fundedCases.length === 0 ? (
                <div className="p-8 text-center bg-[#FAFAFA] rounded-xl border border-dashed border-black/15 space-y-2">
                  <p className="text-xs text-[#525252]">
                    Ledger records are generated automatically when a rescue medical expense is captured.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {fundedCases.map((c, i) => (
                    <div
                      key={c.id || i}
                      className="p-4 rounded-xl bg-white border border-black/8 hover:bg-[#FAFAFA] transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#FAFAFA] text-[#22171a] border border-black/8 flex items-center justify-center shrink-0">
                          <Receipt className="w-4 h-4" strokeWidth={1.5} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#171717] truncate">
                            {c.title || 'Emergency Medical Treatment'}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[11px] font-medium text-[#22171a] bg-[#22171a]/8 px-2 py-0.5 rounded-md">
                              Direct Care
                            </span>
                            <span className="text-[11px] text-[#737373] font-mono tabular-nums">
                              Case #{c.id ? String(c.id).slice(-6) : 'RP'}
                            </span>
                            <span className="text-[11px] text-[#737373]">· {fmtDate(c.created_at)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-sm font-semibold text-[#22171a]">
                          {fmtINR(c.donorContribution || stateDonor?.amount_used || 20)}
                        </p>
                        <span className="text-[11px] font-medium text-[#737373] flex items-center justify-end gap-1">
                          Allocated
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ABOUT SUPPORTER */}
          {activeTab === 'about' && (
            <div className="space-y-4">
              <div className="p-5 rounded-xl bg-[#FAFAFA] border border-black/8 space-y-3">
                <h4 className="text-xs font-semibold text-[#171717]">
                  Community Profile & Privacy
                </h4>
                <p className="text-xs text-[#525252] leading-relaxed">
                  <strong>{profile.name}</strong> is a registered member of the RescuePulse animal rescue
                  support network in Raipur, Chhattisgarh. In adherence to privacy standards, personal
                  contact numbers and private GPS coordinates are withheld, while verified donations,
                  funded rescues, and transparency records are publicly logged to celebrate community impact.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="p-3 bg-white rounded-lg border border-black/8 text-xs">
                    <span className="block text-xs text-[#737373]">
                      Community Standing
                    </span>
                    <span className="font-semibold text-[#171717]">Verified Rescue Benefactor</span>
                  </div>

                  <div className="p-3 bg-white rounded-lg border border-black/8 text-xs">
                    <span className="block text-xs text-[#737373]">
                      Impact Verification
                    </span>
                    <span className="font-semibold text-[#22171a]">100% Captured</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}