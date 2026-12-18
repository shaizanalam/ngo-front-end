import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useWebSocket from '../../hooks/useWebSocket';
import api, { donationAPI, rescueAPI, userAPI, postAPI, volunteerAPI } from '../../services/api';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import AdminPaymentsHub from '../../components/admin/payments/AdminPaymentsHub';
import AdminSubscriptionPlans from '../../components/admin/payments/AdminSubscriptionPlans';
import { EditCaseModal } from '../../components/admin/EditCaseModal';
import {
  CashflowBarChart,
  FundingMixDonutChart,
  ResolutionRadialGauge,
} from '../../components/admin/AdminAnalyticsCharts';
import {
  LayoutDashboard,
  CreditCard,
  Plus,
  TrendingUp,
  TrendingDown,
  Activity,
  DollarSign,
  Receipt,
  Ambulance,
  Users,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  HeartHandshake,
  Download,
  Search,
  RefreshCw,
  Clock,
  MapPin,
  CheckCircle2,
  XCircle,
  Filter,
  Calendar,
  ChevronRight,
  PieChart,
  BarChart3,
  Layers,
  Lock,
  Unlock,
  ExternalLink,
  Repeat,
  Heart,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Check,
  Pencil,
  Compass,
  Phone,
  ArrowUpRight,
} from 'lucide-react';

// ─── Formatters ───────────────────────────────────────────────────────────────
const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    : 'Recently';

const SPECIES_ICONS = {
  dog: 'DOG',
  cat: 'CAT',
  cow: 'COW',
  bird: 'BIRD',
  other: 'OTHER',
  none: 'ALL',
};

const SPECIES_COLORS = {
  dog: 'bg-amber-500',
  cat: 'bg-[#22171a]',
  cow: 'bg-emerald-500',
  bird: 'bg-cyan-500',
  other: 'bg-rose-500',
  none: 'bg-slate-400',
};

const URGENCY_COLORS = {
  critical: 'bg-red-500 text-white border-red-600',
  high: 'bg-rose-100 text-rose-800 border-rose-300',
  medium: 'bg-amber-100 text-amber-800 border-amber-300',
  low: 'bg-slate-100 text-slate-700 border-slate-300',
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const canViewContact = ['admin', 'volunteer'].includes(String(user?.role || '').toLowerCase());

  // ── Navigation & Active View ───────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'financials' | 'plans' | 'payments' | 'operations' | 'community' | 'governance'
  const [autoOpenCreatePlan, setAutoOpenCreatePlan] = useState(false);
  const [timeRange, setTimeRange] = useState('all'); // 'all' | 'month' | 'quarter' | 'year'

  // ── Core Server Metrics ────────────────────────────────────────────────────
  const [stats, setStats] = useState({
    lifetime_donations: 0,
    this_month_donations: 0,
    remaining_balance: 0,
    utilized_amount: 0,
    lifetime_expenses: 0,
    this_month_expenses: 0,
    expense_posts_count: 0,
    monthly_expenses: 0,
    due_donors_count: 0,
    total_transactions: 0,
    breakdown: {
      occasional: { total: 0, count: 0 },
      subscription: { total: 0, count: 0 },
      case_specific: { total: 0, count: 0 },
      monthly: { total: 0, count: 0 },
    },
    monthly_inflow: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  // ── Server Datasets ────────────────────────────────────────────────────────
  const [dueDonors, setDueDonors] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [resolvedRescues, setResolvedRescues] = useState([]);
  const [togglingVisibilityId, setTogglingVisibilityId] = useState(null);
  const [editingCaseItem, setEditingCaseItem] = useState(null);
  const [feedPosts, setFeedPosts] = useState([]);
  const [pendingVolunteers, setPendingVolunteers] = useState([]);
  const [verifyingVolunteerId, setVerifyingVolunteerId] = useState(null);
  const [volunteerActionMsg, setVolunteerActionMsg] = useState('');
  const [geoZones, setGeoZones] = useState({ within1km: 0, within2km: 0, beyond2km: 0 });

  // ── Filters & Search ───────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('all');
  const [urgencyFilter, setUrgencyFilter] = useState('all');

  // ── Moderation Tools ───────────────────────────────────────────────────────
  const [moderateUserId, setModerateUserId] = useState('');
  const [moderationMsg, setModerationMsg] = useState('');
  const [moderating, setModerating] = useState(false);
  const [moderationHistory, setModerationHistory] = useState([
    {
      id: 'log-1',
      action: 'PLATFORM_BOOT',
      detail: 'Admin System Monitoring Initialized',
      time: new Date().toLocaleTimeString(),
      status: 'success',
    },
  ]);

  // ── Settle & Resolve Modal ─────────────────────────────────────────────────
  const [resolveModal, setResolveModal] = useState(false);
  const [resolveForm, setResolveForm] = useState({
    requestId: '',
    total_expense: '',
    remarks: '',
    show_in_raiser_rescues: true,
    bills: [],
  });
  const [resolving, setResolving] = useState(false);
  const [resolveMsg, setResolveMsg] = useState('');

  // ── Fetch All Platform Data on Mount / Refresh ─────────────────────────────
  const loadPlatformData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const [statsRes, dueRes, expRes, boardRes, nearbyRes, postsRes, pendingVolRes, resolvedRes] = await Promise.allSettled([
        donationAPI.getStats(),
        donationAPI.getDueMonthly({ page: 1, limit: 50 }),
        donationAPI.getMonthlyExpenses(),
        donationAPI.getLeaderboard({ timeframe: 'all_time', page: 1, limit: 25 }),
        rescueAPI.getNearby(21.2514, 81.6296, 5000),
        postAPI.getFeed('none', { page: 1, limit: 50 }),
        volunteerAPI.getPending({ page: 1, limit: 50 }),
        typeof rescueAPI?.getAdminResolved === 'function'
          ? rescueAPI.getAdminResolved()
          : api.get('/v1/rescue/admin/resolved'),
      ]);

      // 1. Stats
      let lifetime = 0;
      let thisMonth = 0;
      let remainingBal = 0;
      let utilizedAmt = 0;
      let lifetimeExpFromStats = 0;
      let thisMonthExpFromStats = 0;
      let expensePostsCount = 0;
      let totalTx = 0;
      let breakdown = {
        occasional: { total: 0, count: 0 },
        subscription: { total: 0, count: 0 },
        case_specific: { total: 0, count: 0 },
        monthly: { total: 0, count: 0 },
      };
      let monthlyInflow = [];
      if (statsRes.status === 'fulfilled' && statsRes.value?.data?.success) {
        const d = statsRes.value.data.data || {};
        lifetime = Number(d.lifetime_donations || 0);
        thisMonth = Number(d.this_month_donations || 0);
        remainingBal = Number(d.remaining_balance ?? 0);
        utilizedAmt = Number(d.utilized_amount ?? 0);
        lifetimeExpFromStats = Number(d.lifetime_expenses ?? 0);
        thisMonthExpFromStats = Number(d.this_month_expenses ?? 0);
        expensePostsCount = Number(d.expense_posts_count ?? 0);
        totalTx = Number(d.total_transactions || 0);
        if (d.breakdown) breakdown = { ...breakdown, ...d.breakdown };
        if (Array.isArray(d.monthly_inflow)) monthlyInflow = d.monthly_inflow;
      }

      // 2. Due Donors
      let dueCount = 0;
      let dueList = [];
      if (dueRes.status === 'fulfilled' && dueRes.value?.data?.success) {
        const d = dueRes.value.data.data || {};
        dueList = d.users || [];
        dueCount = Number(d.total_due_users || dueList.length);
        setDueDonors(dueList);
      }

      // 3. Monthly Expenses Breakdown
      let currentMonthExp = thisMonthExpFromStats;
      if (expRes.status === 'fulfilled' && expRes.value?.data?.success) {
        const list = expRes.value.data.data || [];
        setExpenses(list);
        const nowYm = new Date().toISOString().slice(0, 7);
        const thisMonthEntry = list.find((item) => item?.month === nowYm);
        if (!currentMonthExp && thisMonthEntry) {
          currentMonthExp = Number(thisMonthEntry.total || 0);
        }
      }

      // Update KPI
      setStats({
        lifetime_donations: lifetime,
        this_month_donations: thisMonth,
        remaining_balance: remainingBal,
        utilized_amount: utilizedAmt,
        lifetime_expenses: lifetimeExpFromStats,
        this_month_expenses: currentMonthExp,
        expense_posts_count: expensePostsCount,
        monthly_expenses: currentMonthExp,
        due_donors_count: dueCount,
        total_transactions: totalTx,
        breakdown,
        monthly_inflow: monthlyInflow,
      });

      // 4. Leaderboard
      if (boardRes.status === 'fulfilled' && boardRes.value?.data?.success) {
        const boardData = boardRes.value.data.data;
        const boardList = boardData?.donors || boardData?.users || boardData || [];
        setLeaderboard(Array.isArray(boardList) ? boardList : []);
      }

      // 5. Nearby emergencies & GIS Clusters
      if (nearbyRes.status === 'fulfilled' && nearbyRes.value?.data?.success) {
        const d = nearbyRes.value.data.data || {};
        const z1 = d.within1km || [];
        const z2 = d.within2km || [];
        const z3 = d.beyond2km || [];
        setGeoZones({
          within1km: z1.length,
          within2km: z2.length,
          beyond2km: z3.length,
        });
        const allAlerts = [...z1, ...z2, ...z3];
        setAlerts(allAlerts);
      }

      // 6. Posts Feed for Content & Expense Transparency Analytics
      if (postsRes.status === 'fulfilled' && postsRes.value?.data?.success) {
        const postsList = postsRes.value.data.data?.posts || postsRes.value.data.posts || [];
        setFeedPosts(Array.isArray(postsList) ? postsList : []);
      }

      // 7. Pending Volunteer Applications
      if (pendingVolRes.status === 'fulfilled' && pendingVolRes.value?.data?.success) {
        const applicants = pendingVolRes.value.data.data?.applicants || [];
        setPendingVolunteers(Array.isArray(applicants) ? applicants : []);
      }

      // 8. Resolved / Settled Rescues (for visibility control + expense tracking)
      if (resolvedRes.status === 'fulfilled' && resolvedRes.value?.data?.success) {
        const resList = resolvedRes.value.data.data?.rescues || [];
        setResolvedRescues(Array.isArray(resList) ? resList : []);
      }

      setLastUpdated(new Date());
    } catch (err) {
      console.warn('Admin load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPlatformData();
  }, [loadPlatformData]);

  useEffect(() => {
    const onDataChanged = () => loadPlatformData(true);
    window.addEventListener('helpit:post-created', onDataChanged);
    window.addEventListener('helpit:post-updated', onDataChanged);
    window.addEventListener('helpit:rescue-resolved', onDataChanged);
    return () => {
      window.removeEventListener('helpit:post-created', onDataChanged);
      window.removeEventListener('helpit:post-updated', onDataChanged);
      window.removeEventListener('helpit:rescue-resolved', onDataChanged);
    };
  }, [loadPlatformData]);

  // ── Real-Time incoming alerts from WebSocket ───────────────────────────────
  useWebSocket((data, eventType) => {
    if (eventType === 'RESCUE_ACCEPTED' || eventType === 'RESCUE_RESOLVED') {
      loadPlatformData();
      return;
    }
    if (eventType === 'NEW_VOLUNTEER_APPLICATION') {
      loadPlatformData(true);
      if (data?.name) {
        setModerationHistory((prev) => [
          {
            id: `vol-app-${Date.now()}`,
            action: 'VOLUNTEER_APPLY',
            detail: `${data.name} (${data.phone || 'no phone'}) applied for Volunteer verification`,
            time: new Date().toLocaleTimeString(),
            status: 'warning',
          },
          ...prev.slice(0, 19),
        ]);
      }
      return;
    }
    if (eventType === 'VOLUNTEER_STATUS_UPDATED') {
      loadPlatformData(true);
      return;
    }
    if (eventType === 'NEW_SOS_ALERT' && data) {
      const incomingAlert = {
        id: data.id || `ws-${Date.now()}`,
        title: data.title || 'Live Emergency SOS',
        description: data.description || 'Incoming emergency reported.',
        animal_type: data.animal_type || 'other',
        urgency_level: data.urgency_level || 'critical',
        area_name: data.area_name || data.location || 'Raipur Patrol Area',
        created_at: new Date().toISOString(),
        isLive: true,
      };

      setAlerts((prev) => [incomingAlert, ...prev]);

      // Add to moderation & audit stream
      setModerationHistory((prev) => [
        {
          id: `alert-${Date.now()}`,
          action: 'DISPATCH_INCOMING',
          detail: `Emergency #${String(incomingAlert.id).slice(-6)}: ${incomingAlert.title}`,
          time: new Date().toLocaleTimeString(),
          status: 'warning',
        },
        ...prev.slice(0, 19),
      ]);
    }
  });

  // ── Volunteer Application Verification Handler ─────────────────────────────
  const handleVerifyVolunteer = async (applicant, action) => {
    if (!applicant?.id) return;
    setVerifyingVolunteerId(applicant.id);
    setVolunteerActionMsg('');
    try {
      const res = await volunteerAPI.verify(applicant.id, action);
      setPendingVolunteers((prev) => prev.filter((u) => u.id !== applicant.id));
      const verb = action === 'approve' ? 'approved as Volunteer' : 'rejected (remains User)';
      setVolunteerActionMsg(`${applicant.name} has been ${verb}.`);
      setModerationHistory((prev) => [
        {
          id: `vol-verify-${Date.now()}`,
          action: action === 'approve' ? 'VOLUNTEER_APPROVED' : 'VOLUNTEER_REJECTED',
          detail: res.data?.message || `${applicant.name} (${applicant.id}) ${verb}`,
          time: new Date().toLocaleTimeString(),
          status: action === 'approve' ? 'success' : 'danger',
        },
        ...prev.slice(0, 19),
      ]);
    } catch (err) {
      setVolunteerActionMsg(`Error: ${err.response?.data?.message || 'Failed to process volunteer application.'}`);
    } finally {
      setVerifyingVolunteerId(null);
    }
  };

  // ── User Moderation Handlers ───────────────────────────────────────────────
  const handleBlockUser = async (targetId) => {
    const id = targetId || moderateUserId.trim();
    if (!id) return;
    setModerating(true);
    setModerationMsg('');
    try {
      await userAPI.blockUser(id);
      setModerationMsg(`Account [${id}] has been suspended and blocked.`);
      setModerateUserId('');
      setModerationHistory((prev) => [
        {
          id: `mod-${Date.now()}`,
          action: 'BLOCK_USER',
          detail: `Account ${id} suspended by Admin`,
          time: new Date().toLocaleTimeString(),
          status: 'danger',
        },
        ...prev.slice(0, 19),
      ]);
      loadPlatformData(true);
    } catch (err) {
      setModerationMsg(`Error: ${err.response?.data?.message || 'Failed to block user.'}`);
    } finally {
      setModerating(false);
    }
  };

  const handleUnblockUser = async (targetId) => {
    const id = targetId || moderateUserId.trim();
    if (!id) return;
    setModerating(true);
    setModerationMsg('');
    try {
      await userAPI.unblockUser(id);
      setModerationMsg(`Account [${id}] has been restored and unblocked.`);
      setModerateUserId('');
      setModerationHistory((prev) => [
        {
          id: `mod-${Date.now()}`,
          action: 'UNBLOCK_USER',
          detail: `Account ${id} restored by Admin`,
          time: new Date().toLocaleTimeString(),
          status: 'success',
        },
        ...prev.slice(0, 19),
      ]);
      loadPlatformData(true);
    } catch (err) {
      setModerationMsg(`Error: ${err.response?.data?.message || 'Failed to unblock user.'}`);
    } finally {
      setModerating(false);
    }
  };

  // ── Toggle visibility of settled rescue in raiser's "My Rescues" section
  const handleToggleRaiserVisibility = async (requestId, nextShow) => {
    if (!requestId) return;
    setTogglingVisibilityId(requestId);
    try {
      if (typeof rescueAPI?.toggleRaiserVisibility === 'function') {
        await rescueAPI.toggleRaiserVisibility(requestId, nextShow);
      } else {
        await api.patch(`/v1/rescue/${requestId}/raiser-visibility`, {
          show_in_raiser_rescues: Boolean(nextShow),
        });
      }
      setResolvedRescues((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, show_in_raiser_rescues: nextShow } : r))
      );
      setModerationHistory((prev) => [
        {
          id: `vis-${Date.now()}`,
          action: nextShow ? 'SETTLED_CASE_SHOWN' : 'SETTLED_CASE_HIDDEN',
          detail: `Settled case #${String(requestId).slice(-8)} ${nextShow ? 'shown to' : 'hidden from'} users`,
          time: new Date().toLocaleTimeString(),
          status: nextShow ? 'success' : 'warning',
        },
        ...prev.slice(0, 19),
      ]);
      window.dispatchEvent(new CustomEvent('helpit:rescue-resolved', { detail: { requestId } }));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update visibility setting.');
    } finally {
      setTogglingVisibilityId(null);
    }
  };

  // ── Resolve Emergency Case (Optional expense; deducts FIFO & tags donors if > 0)
  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    const customMsg = (resolveForm.remarks || '').trim();
    if (!resolveForm.requestId) {
      setResolveMsg('Please fill in Rescue Request ID.');
      return;
    }
    const rawExp = String(resolveForm.total_expense ?? '').trim();
    const numericExp = rawExp === '' ? 0 : Number(rawExp);
    if (Number.isNaN(numericExp) || numericExp < 0) {
      setResolveMsg('Expense amount must be 0 or a positive number.');
      return;
    }
    if (!customMsg) {
      setResolveMsg('Please enter a custom message to send to the rescue request raiser.');
      return;
    }
    setResolving(true);
    setResolveMsg('');
    try {
      const fd = new FormData();
      fd.append('requestId', resolveForm.requestId.trim());
      fd.append('total_expense', String(numericExp));
      fd.append('custom_message', customMsg);
      fd.append('remarks', customMsg);
      fd.append('show_in_raiser_rescues', String(resolveForm.show_in_raiser_rescues !== false));
      Array.from(resolveForm.bills || []).forEach((b) => fd.append('bills', b));

      const res = await rescueAPI.resolve(resolveForm.requestId.trim(), fd);
      if (res.data?.success) {
        setResolveMsg(
          numericExp > 0
            ? 'Case settled. Expense deducted via FIFO, donors tagged, and users notified.'
            : 'Case settled and raiser notified by email and app.'
        );
        setModerationHistory((prev) => [
          {
            id: `settle-${Date.now()}`,
            action: 'CASE_RESOLVED',
            detail:
              numericExp > 0
                ? `Settled #${resolveForm.requestId.trim()} (deducted ${fmtINR(numericExp)} & tagged donors)`
                : `Settled #${resolveForm.requestId.trim()} (no expense deducted)`,
            time: new Date().toLocaleTimeString(),
            status: 'success',
          },
          ...prev.slice(0, 19),
        ]);
        window.dispatchEvent(new CustomEvent('helpit:rescue-resolved', { detail: { requestId: resolveForm.requestId.trim() } }));
        setTimeout(() => {
          setResolveModal(false);
          setResolveForm({ requestId: '', total_expense: '', remarks: '', show_in_raiser_rescues: true, bills: [] });
          setResolveMsg('');
          loadPlatformData(true);
        }, 1200);
      }
    } catch (err) {
      setResolveMsg(err.response?.data?.message || 'Failed to resolve emergency request.');
    } finally {
      setResolving(false);
    }
  };

  // ── Comprehensive Analytical Computations ──────────────────────────────────
  const analytics = useMemo(() => {
    // 1. Total Disbursed Expenses across lifetime
    const totalExpensesFromList = expenses.reduce((acc, curr) => acc + Number(curr.total || 0), 0);
    const totalLifetimeExpenses = Math.max(Number(stats.lifetime_expenses || 0), totalExpensesFromList);

    // 2. FIFO Transparent Reserve Balance (Directly from donations.remaining_balance when available)
    const lifetimeDonations = Number(stats.lifetime_donations || 0);
    const reserveBalance =
      stats.remaining_balance !== undefined && stats.remaining_balance !== null
        ? Number(stats.remaining_balance)
        : Math.max(0, lifetimeDonations - totalLifetimeExpenses);
    const utilizedFromPool =
      stats.utilized_amount !== undefined && stats.utilized_amount !== null
        ? Number(stats.utilized_amount)
        : Math.max(0, lifetimeDonations - reserveBalance);
    const fundUtilizationRate =
      lifetimeDonations > 0 ? Math.min(100, Math.round((utilizedFromPool / lifetimeDonations) * 100)) : 0;

    // 3. Due monthly pledge sum
    const totalPledgedDueAmount = dueDonors.reduce(
      (sum, d) => sum + Number(d.monthly_pledge || d.monthly_pledge_amount || 0),
      0
    );

    // 4. Species Distribution across emergencies + posts
    const speciesCount = { dog: 0, cat: 0, cow: 0, bird: 0, other: 0 };
    alerts.forEach((a) => {
      const key = (a.animal_type || 'other').toLowerCase();
      if (speciesCount[key] !== undefined) speciesCount[key] += 1;
      else speciesCount.other += 1;
    });
    feedPosts.forEach((p) => {
      const key = (p.animal_type || 'other').toLowerCase();
      if (speciesCount[key] !== undefined && key !== 'none') speciesCount[key] += 1;
    });
    const totalSpeciesCount = Math.max(
      1,
      Object.values(speciesCount).reduce((a, b) => a + b, 0)
    );

    // 5. Emergency Urgency Distribution
    const urgencyCount = { critical: 0, high: 0, medium: 0, low: 0 };
    alerts.forEach((a) => {
      const u = (a.urgency_level || 'critical').toLowerCase();
      if (urgencyCount[u] !== undefined) urgencyCount[u] += 1;
      else urgencyCount.critical += 1;
    });

    // 6. Community & Content Engagement
    let totalLikes = 0;
    let totalComments = 0;
    let totalPostExpenses = 0;
    let totalTaggedDonorsCount = 0;

    feedPosts.forEach((p) => {
      totalLikes += Number(p.likes_count || 0);
      totalComments += Number(p.comments_count || 0);
      totalPostExpenses += Number(p.expense_amount || 0);
      if (Array.isArray(p.tagged_donors)) {
        totalTaggedDonorsCount += p.tagged_donors.length;
      }
    });

    // 7. Case Resolution Rate
    const totalCases = alerts.length + feedPosts.length;
    const resolvedCases = feedPosts.length;
    const resolutionRate = totalCases > 0 ? Math.round((resolvedCases / totalCases) * 100) : 100;

    // 8. Monthly Average Expense
    const avgMonthlyExpense =
      expenses.length > 0 ? Math.round(totalLifetimeExpenses / expenses.length) : stats.monthly_expenses;

    // 9. Peak Expense Month
    const peakExpense = expenses.reduce(
      (max, curr) => (Number(curr.total || 0) > Number(max.total || 0) ? curr : max),
      { month: 'N/A', total: 0 }
    );

    // 10. Cashflow Comparison Series (Monthly Inflow vs Disbursed Expenses)
    const monthMap = new Map();
    (stats.monthly_inflow || []).forEach((m) => {
      if (!m?.month) return;
      monthMap.set(m.month, { month: m.month, inflow: Number(m.total || 0), expense: 0, txCount: Number(m.count || 0) });
    });
    expenses.forEach((e) => {
      if (!e?.month) return;
      const prev = monthMap.get(e.month) || { month: e.month, inflow: 0, expense: 0, txCount: 0 };
      monthMap.set(e.month, { ...prev, expense: Number(e.total || 0) });
    });
    const cashflowSeries = Array.from(monthMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);

    // 11. Funding Mix Donut Breakdown (Occasional, Subscription, Case Specific, Monthly)
    const bd = stats.breakdown || {};
    const mixRaw = [
      { key: 'subscription', label: 'Subscriptions', total: Number(bd.subscription?.total || 0), count: Number(bd.subscription?.count || 0), color: '#22171a' },
      { key: 'occasional', label: 'Occasional', total: Number(bd.occasional?.total || 0), count: Number(bd.occasional?.count || 0), color: '#e3f04a' },
      { key: 'case_specific', label: 'Case Specific', total: Number(bd.case_specific?.total || 0), count: Number(bd.case_specific?.count || 0), color: '#0ea5e9' },
      { key: 'monthly', label: 'Monthly Pledge', total: Number(bd.monthly?.total || 0), count: Number(bd.monthly?.count || 0), color: '#10b981' },
    ];
    const mixTotal = mixRaw.reduce((s, item) => s + item.total, 0);
    let runningOffset = 0;
    const fundingMixSegments = mixRaw.map((item) => {
      const pct = mixTotal > 0 ? Math.round((item.total / mixTotal) * 100) : 0;
      const dash = mixTotal > 0 ? (item.total / mixTotal) * 100 : 0;
      const seg = { ...item, pct, dash, offset: runningOffset };
      runningOffset += dash;
      return seg;
    });

    const totalGeoAlerts = Math.max(1, geoZones.within1km + geoZones.within2km + geoZones.beyond2km);

    // 12. Combined Expense Records (Expense Posts + Settled Rescue Case Expenses)
    const postExpenseItems = feedPosts
      .filter((p) => Number(p.expense_amount || 0) > 0)
      .map((p) => ({
        id: `post-${p.id}`,
        title: p.title,
        kind: 'Expense Post',
        animal_type: p.animal_type,
        amount: Number(p.expense_amount || 0),
        author: p.author_name || 'Rescue Unit',
        date: p.created_at,
        donors: Array.isArray(p.tagged_donors) ? p.tagged_donors : [],
      }));

    const resolvedExpenseItems = resolvedRescues
      .filter((r) => Number(r.total_expense || 0) > 0)
      .map((r) => ({
        id: `res-${r.id}`,
        title: r.title,
        kind: 'Settled Case',
        animal_type: r.animal_type,
        amount: Number(r.total_expense || 0),
        author: r.creator_name ? `Raiser: ${r.creator_name}` : 'Settled Case',
        date: r.resolved_at || r.created_at,
        donors: Array.isArray(r.donor_contributions) ? r.donor_contributions : [],
      }));

    const allExpenseRecords = [...postExpenseItems, ...resolvedExpenseItems].sort(
      (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
    );
    const combinedExpenseRecordsTotal = allExpenseRecords.reduce((s, x) => s + x.amount, 0);

    return {
      totalLifetimeExpenses,
      reserveBalance,
      fundUtilizationRate,
      totalPledgedDueAmount,
      speciesCount,
      totalSpeciesCount,
      urgencyCount,
      totalLikes,
      totalComments,
      totalPostExpenses: combinedExpenseRecordsTotal || totalPostExpenses,
      allExpenseRecords,
      totalTaggedDonorsCount,
      resolutionRate,
      avgMonthlyExpense,
      peakExpense,
      cashflowSeries,
      fundingMixSegments,
      mixTotal,
      totalGeoAlerts,
    };
  }, [stats, expenses, dueDonors, alerts, feedPosts, resolvedRescues, geoZones]);

  // ── Filtered Alerts Stream ─────────────────────────────────────────────────
  const filteredAlerts = useMemo(() => {
    return alerts.filter((al) => {
      const matchSearch =
        !searchQuery.trim() ||
        (al.title && al.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (al.area_name && al.area_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (al.description && al.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        String(al.id).includes(searchQuery);

      const matchSpecies =
        speciesFilter === 'all' ||
        String(al.animal_type || '').toLowerCase() === speciesFilter.toLowerCase();

      const matchUrgency =
        urgencyFilter === 'all' ||
        String(al.urgency_level || '').toLowerCase() === urgencyFilter.toLowerCase();

      return matchSearch && matchSpecies && matchUrgency;
    });
  }, [alerts, searchQuery, speciesFilter, urgencyFilter]);

  // ── Filtered Leaderboard ───────────────────────────────────────────────────
  const filteredLeaderboard = useMemo(() => {
    if (!searchQuery.trim()) return leaderboard;
    return leaderboard.filter(
      (donor) =>
        (donor.name && donor.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (donor.email && donor.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (donor.phone && donor.phone.includes(searchQuery)) ||
        String(donor.user_id || donor.id).includes(searchQuery)
    );
  }, [leaderboard, searchQuery]);

  // ── Export Comprehensive Analytics Report (JSON & CSV) ────────────────────
  const handleExportReport = (format = 'json') => {
    const reportData = {
      exportTimestamp: new Date().toISOString(),
      generatedBy: user?.name || 'Administrator',
      platform: 'RescuePulse',
      financials: {
        lifetimeRaised: stats.lifetime_donations,
        thisMonthRaised: stats.this_month_donations,
        monthlyExpenses: stats.monthly_expenses,
        totalDisbursedLifetime: analytics.totalLifetimeExpenses,
        transparentReserveBalance: analytics.reserveBalance,
        fundUtilizationRate: `${analytics.fundUtilizationRate}%`,
        duePledgesSum: analytics.totalPledgedDueAmount,
        unpaidDonorsCount: stats.due_donors_count,
        monthlyHistory: expenses,
      },
      operations: {
        totalActiveEmergencies: alerts.length,
        totalCasesResolved: feedPosts.length,
        resolutionRate: `${analytics.resolutionRate}%`,
        speciesBreakdown: analytics.speciesCount,
        urgencyBreakdown: analytics.urgencyCount,
        geoGrid: geoZones,
      },
      community: {
        topContributorsCount: leaderboard.length,
        socialLikes: analytics.totalLikes,
        socialComments: analytics.totalComments,
        transparentDonorsTaggedInLedger: analytics.totalTaggedDonorsCount,
      },
    };

    if (format === 'json') {
      const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `RescuePulse-Platform-Analytics-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      // CSV format summary
      const rows = [
        ['RescuePulse Platform Analytics Audit Report'],
        ['Generated At', new Date().toLocaleString()],
        ['Admin User', user?.name || 'Admin'],
        [],
        ['Metric', 'Value'],
        ['Lifetime Donations Raised (INR)', stats.lifetime_donations],
        ['This Month Donations Raised (INR)', stats.this_month_donations],
        ['Current Month Expenses (INR)', stats.monthly_expenses],
        ['Total Disbursed Expenses (INR)', analytics.totalLifetimeExpenses],
        ['FIFO Transparent Reserve Balance (INR)', analytics.reserveBalance],
        ['Fund Utilization Rate', `${analytics.fundUtilizationRate}%`],
        ['Unpaid Monthly Pledges Count', stats.due_donors_count],
        ['Total Unpaid Pledge Value (INR)', analytics.totalPledgedDueAmount],
        ['Active Emergency Alerts', alerts.length],
        ['Resolved Stories on Feed', feedPosts.length],
        ['Case Resolution Rate', `${analytics.resolutionRate}%`],
        ['Total Tagged Donors in FIFO Ledger', analytics.totalTaggedDonorsCount],
        [],
        ['Species Incident Breakdown'],
        ['Dogs', analytics.speciesCount.dog],
        ['Cats', analytics.speciesCount.cat],
        ['Cows', analytics.speciesCount.cow],
        ['Birds', analytics.speciesCount.bird],
        ['Other Wildlife', analytics.speciesCount.other],
      ];
      const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `RescuePulse-Analytics-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const adminTabs = [
    { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
    { id: 'financials', label: 'Financials & FIFO Ledger', icon: DollarSign },
    { id: 'plans', label: 'Subscription Plans', icon: Repeat },
    { id: 'payments', label: 'Razorpay & Payments', icon: CreditCard },
    { id: 'operations', label: 'Rescue & Field Operations', icon: Ambulance },
    { id: 'community', label: 'Donors & Leaderboard', icon: Users },
    {
      id: 'governance',
      label: pendingVolunteers.length > 0
        ? `Governance (${pendingVolunteers.length})`
        : 'Governance',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex gap-3.5 p-2.5 sm:p-3.5 font-sans antialiased">
      {/* ── Fernly-Style Calm Left Sidebar (Desktop lg+) ────────────────────── */}
      <aside className="hidden lg:flex w-[248px] flex-none flex-col rounded-[26px] bg-[var(--white)] border border-[var(--border)] p-4 justify-between sticky top-3.5 h-[calc(100vh-28px)] overflow-y-auto">
        <div>
          <button
            type="button"
            onClick={() => navigate('/feed')}
            className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-[var(--paper)] transition-colors text-left cursor-pointer"
            title="Return to Feed"
          >
            <div className="w-10 h-10 rounded-xl bg-[var(--plum)] text-[var(--lime)] flex items-center justify-center shrink-0">
              <span className="text-sm font-semibold font-display">RP</span>
            </div>
            <div className="min-w-0">
              <p className="font-display font-semibold text-[var(--ink)] text-base tracking-tight leading-tight truncate">
                RescuePulse
              </p>
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--rose)] text-[var(--berry)]">
                Admin Console
              </span>
            </div>
          </button>

          <div className="mt-6">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-2)]">
              Menu
            </p>
            <nav className="space-y-1">
              {adminTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-xs font-medium transition-colors text-left cursor-pointer ${
                      isActive
                        ? 'bg-[var(--plum)] text-[var(--plum-ink)]'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper)]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--lime)]' : 'text-[var(--ink-2)]'}`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-6">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-2)]">
              Quick Routes
            </p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => navigate('/feed')}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-full text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper)] transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[var(--berry)]" strokeWidth={1.75} />
                <span>Live Feed</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/volunteer')}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-full text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper)] transition-colors cursor-pointer"
              >
                <Ambulance className="w-4 h-4 text-[var(--berry)]" strokeWidth={1.75} />
                <span>Rescue Radar</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/funded-rescues')}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-full text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper)] transition-colors cursor-pointer"
              >
                <Heart className="w-4 h-4 text-[var(--berry)]" strokeWidth={1.75} />
                <span>Funded Rescues</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Plum Health Card */}
        <div className="mt-6 rounded-[20px] bg-[var(--plum)] text-[var(--plum-ink)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="w-7 h-7 rounded-full bg-white/15 text-[var(--lime)] grid place-items-center">
              <Activity className="w-3.5 h-3.5" strokeWidth={2} />
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[var(--lime)]">
              99.4% Live
            </span>
          </div>
          <div>
            <p className="font-display text-sm font-medium leading-snug">
              Raipur PostGIS Grid
            </p>
            <p className="text-[11px] text-[var(--plum-ink)]/70 mt-0.5 font-mono tabular-nums">
              Synced {lastUpdated.toLocaleTimeString()}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResolveModal(true)}
            className="w-full py-2 px-3 rounded-full bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] text-xs font-medium transition-colors cursor-pointer"
          >
            Settle Rescue Case
          </button>
        </div>
      </aside>

      {/* ── Main Content Shell ──────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col gap-3.5">
        {/* Top Floating Header Bar */}
        <header className="sticky top-2.5 z-30 rounded-[22px] sm:rounded-[26px] bg-[var(--white)] border border-[var(--border)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_4px_20px_rgba(34,23,26,0.05)]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/feed')}
              className="lg:hidden w-9 h-9 rounded-xl bg-[var(--plum)] text-[var(--lime)] flex items-center justify-center font-display font-semibold text-xs cursor-pointer"
              title="Return to Feed"
            >
              RP
            </button>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-medium tracking-tight text-[var(--ink)] leading-tight">
                {adminTabs.find((t) => t.id === activeTab)?.label || 'Executive Overview'}
              </h1>
              <p className="text-xs text-[var(--ink-2)] hidden sm:block">
                Real-time FIFO ledger, rescue dispatch, and community governance.
              </p>
            </div>
          </div>

          {/* Header Right Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => loadPlatformData(true)}
              disabled={refreshing}
              className="h-9 px-3.5 rounded-full bg-[var(--paper)] hover:bg-[var(--paper-deep)] border border-[var(--border)] text-[var(--ink)] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh analytics data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[var(--berry)]' : ''}`} />
              <span className="hidden sm:inline">{refreshing ? 'Syncing…' : 'Sync'}</span>
            </button>

            <div className="flex items-center gap-0.5 bg-[var(--paper)] rounded-full p-0.5 border border-[var(--border)]">
              <button
                type="button"
                onClick={() => handleExportReport('json')}
                className="px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--white)] rounded-full transition-colors flex items-center gap-1 cursor-pointer"
                title="Download JSON Analytics Audit Report"
              >
                <Download className="w-3.5 h-3.5 text-[var(--berry)]" />
                <span className="hidden sm:inline">JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportReport('csv')}
                className="px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--white)] rounded-full transition-colors flex items-center gap-1 cursor-pointer"
                title="Download CSV Spreadsheet Report"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--ink-2)]" />
                <span className="hidden sm:inline">CSV</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab('plans');
                setAutoOpenCreatePlan(true);
              }}
              className="h-9 px-3.5 rounded-full bg-[var(--white)] hover:bg-[var(--paper)] border border-[var(--border)] text-[var(--ink)] font-medium text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--berry)]" />
              <span>Add Plan</span>
            </button>

            <button
              type="button"
              onClick={() => setResolveModal(true)}
              className="h-9 px-4 rounded-full bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] font-medium text-xs active:scale-[0.98] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Settle Case</span>
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-[var(--border)]">
              <button
                onClick={() => navigate('/profile')}
                className="flex items-center gap-2 text-xs text-[var(--ink)] hover:text-[var(--berry)] font-medium cursor-pointer transition-colors"
                title="View your admin profile"
              >
                <div className="w-8 h-8 rounded-full bg-[var(--plum)] text-[var(--lime)] flex items-center justify-center font-semibold text-xs">
                  {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
                </div>
                <span className="hidden xl:inline">{user?.name || 'Admin'}</span>
              </button>
              <button
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="text-[var(--ink-2)] hover:text-[var(--ink)] text-xs font-medium px-2.5 py-1.5 rounded-full hover:bg-[var(--paper)] transition-colors cursor-pointer"
                title="Logout"
              >
                Logout
              </button>
            </div>
          </div>
        </header>

        {/* Mobile/Tablet Pill Tabs (below lg) */}
        <div className="lg:hidden rounded-[20px] bg-[var(--white)] border border-[var(--border)] p-1.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            {adminTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--plum)] text-[var(--plum-ink)]'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper)]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[var(--lime)]' : 'text-[var(--ink-2)]'}`} strokeWidth={1.75} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Main Analytics Viewport ─────────────────────────────────────────── */}
        <main className="flex-1 w-full rounded-[22px] sm:rounded-[26px] bg-[var(--paper-deep)]/55 border border-[var(--border)] p-4 sm:p-6 space-y-6">
          {/* ══════════════════════════════════════════════════════════════════════
              TAB 1: EXECUTIVE OVERVIEW
          ══════════════════════════════════════════════════════════════════════ */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Top 4 Primary KPI Cards (Fernly clean geometry + RescuePulse palette) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Card 1: Hero Plum Card — Lifetime Raised */}
                <div className="bg-[var(--plum)] text-[var(--plum-ink)] rounded-[20px] p-5 flex flex-col justify-between min-h-[158px] shadow-[0_14px_30px_-16px_rgba(42,24,28,0.45)]">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--plum-ink)]/80">
                      Total raised (lifetime)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('financials')}
                      aria-label="Open Financials"
                      className="w-8 h-8 rounded-full bg-[var(--lime)] text-[var(--ink)] grid place-items-center hover:scale-105 transition-transform cursor-pointer shrink-0"
                    >
                      <ArrowUpRight className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                  <p className="font-display text-3xl sm:text-4xl font-normal tabular-nums tracking-tight my-2">
                    {loading ? '…' : fmtINR(stats.lifetime_donations)}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--plum-ink)]/75">
                    <span className="font-mono tabular-nums inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[var(--lime)]">
                      <TrendingUp className="w-3 h-3" />
                      {stats.total_transactions} Tx
                    </span>
                    <span className="truncate">
                      Reserve: <strong className="font-mono tabular-nums text-[var(--plum-ink)]">{fmtINR(analytics.reserveBalance)}</strong>
                    </span>
                  </div>
                </div>

                {/* Card 2: This Month Raised */}
                <div className="bg-[var(--white)] rounded-[20px] p-5 border border-[var(--border)] flex flex-col justify-between min-h-[158px] hover:border-[var(--ink)]/25 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--ink-2)]">
                      This month raised
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('payments')}
                      aria-label="Open Payments"
                      className="w-8 h-8 rounded-full border border-[var(--border)] text-[var(--ink)] grid place-items-center hover:bg-[var(--ink)] hover:text-[var(--white)] transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowUpRight className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  <p className="font-display text-3xl sm:text-4xl font-normal tabular-nums text-[var(--ink)] tracking-tight my-2">
                    {loading ? '…' : fmtINR(stats.this_month_donations)}
                  </p>
                  <p className="text-xs text-[var(--ink-2)]">
                    Current calendar billing cycle
                  </p>
                </div>

                {/* Card 3: Total Medical Expenses Disbursed */}
                <div className="bg-[var(--white)] rounded-[20px] p-5 border border-[var(--border)] flex flex-col justify-between min-h-[158px] hover:border-[var(--ink)]/25 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--ink-2)]">
                      Monthly expenses paid
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('operations')}
                      aria-label="Open Operations"
                      className="w-8 h-8 rounded-full border border-[var(--border)] text-[var(--ink)] grid place-items-center hover:bg-[var(--ink)] hover:text-[var(--white)] transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowUpRight className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  <p className="font-display text-3xl sm:text-4xl font-normal tabular-nums text-[var(--berry)] tracking-tight my-2">
                    {loading ? '…' : fmtINR(stats.monthly_expenses)}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-2)]">
                    <span className="font-mono tabular-nums">
                      {stats.expense_posts_count || feedPosts.filter((p) => Number(p.expense_amount || 0) > 0).length} posts
                    </span>
                    <span>
                      Total: <strong className="font-mono tabular-nums text-[var(--ink)]">{fmtINR(analytics.totalLifetimeExpenses)}</strong>
                    </span>
                  </div>
                </div>

                {/* Card 4: Due Monthly Donors & Pledges */}
                <div className="bg-[var(--white)] rounded-[20px] p-5 border border-[var(--border)] flex flex-col justify-between min-h-[158px] hover:border-[var(--ink)]/25 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--ink-2)]">
                      Due monthly donors
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('financials')}
                      aria-label="View due donors"
                      className="w-8 h-8 rounded-full border border-[var(--border)] text-[var(--ink)] grid place-items-center hover:bg-[var(--ink)] hover:text-[var(--white)] transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowUpRight className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  <p className="font-display text-3xl sm:text-4xl font-normal tabular-nums text-[var(--ink)] tracking-tight my-2">
                    {loading ? '…' : stats.due_donors_count}
                  </p>
                  <div className="flex items-center justify-between text-xs text-[var(--ink-2)]">
                    <span className="font-mono tabular-nums text-[var(--berry)] font-medium">
                      Pledged: {fmtINR(analytics.totalPledgedDueAmount)}
                    </span>
                    <button
                      onClick={() => setActiveTab('financials')}
                      className="text-[var(--ink)] font-medium hover:underline cursor-pointer"
                    >
                      View list →
                    </button>
                  </div>
                </div>
              </div>

            {/* Row 2: Executive Cashflow & Funding Mix Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <CashflowBarChart
                series={analytics.cashflowSeries}
                lifetimeRaised={stats.lifetime_donations}
                lifetimeExpenses={analytics.totalLifetimeExpenses}
              />
              <FundingMixDonutChart
                segments={analytics.fundingMixSegments}
                totalRaised={stats.lifetime_donations}
                totalTransactions={stats.total_transactions}
              />
            </div>

            {/* Row 3: Reserve Health, Case Turnaround & 5km Radar */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Financial Reserve Gauge */}
              <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                      <Repeat className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                      FIFO Reserve Health
                    </h3>
                    <p className="text-xs text-neutral-500">Auditable unallocated community pool</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20">
                    Live
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-neutral-600 font-medium">Unallocated Reserve Balance:</span>
                    <span className="font-mono tabular-nums font-semibold text-neutral-900">
                      {fmtINR(analytics.reserveBalance)}
                    </span>
                  </div>
                  <div className="w-full bg-neutral-100 border border-black/8 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-[#22171a] h-full rounded-full transition-opacity duration-500"
                      style={{ width: `${analytics.fundUtilizationRate}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-neutral-500 font-medium">
                    <span>Deployment Rate: {analytics.fundUtilizationRate}%</span>
                    <span>Surplus: {fmtINR(analytics.reserveBalance)}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-black/8 grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-neutral-50 rounded-xl border border-black/8">
                    <p className="text-neutral-500 text-[11px] font-medium">Total disbursed</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-neutral-900 mt-0.5">
                      {fmtINR(analytics.totalLifetimeExpenses)}
                    </p>
                  </div>
                  <div className="p-3 bg-neutral-50 rounded-xl border border-black/8">
                    <p className="text-neutral-500 text-[11px] font-medium">Avg monthly outflow</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-[#9e4760] mt-0.5">
                      {fmtINR(analytics.avgMonthlyExpense)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Case Resolution Rate */}
              <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                      <Ambulance className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                      Rescue Resolution Turnaround
                    </h3>
                    <p className="text-xs text-neutral-500">Reported emergencies vs cases settled</p>
                  </div>
                  <ResolutionRadialGauge rate={analytics.resolutionRate} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-3 bg-neutral-50 rounded-xl border border-black/8">
                    <p className="text-[11px] text-neutral-500 font-medium">Pending</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-rose-600 mt-0.5">{alerts.length}</p>
                  </div>
                  <div className="p-3 bg-neutral-50 rounded-xl border border-black/8">
                    <p className="text-[11px] text-neutral-500 font-medium">Settled</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-[#22171a] mt-0.5">{feedPosts.length}</p>
                  </div>
                  <div className="p-3 bg-neutral-50 rounded-xl border border-black/8">
                    <p className="text-[11px] text-neutral-500 font-medium">Total</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-neutral-900 mt-0.5">
                      {alerts.length + feedPosts.length}
                    </p>
                  </div>
                </div>

                <div className="pt-2 text-xs text-neutral-600 space-y-1.5 border-t border-black/8">
                  <div className="flex justify-between">
                    <span>Critical alert priority:</span>
                    <span className="text-rose-600 font-semibold font-mono tabular-nums">
                      {analytics.urgencyCount.critical} Critical Cases
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Community posts published:</span>
                    <span className="text-neutral-900 font-semibold font-mono tabular-nums">{feedPosts.length} Published</span>
                  </div>
                </div>
              </div>

              {/* Geographic PostGIS Grid */}
              <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                      5km Radar Radius Breakdown
                    </h3>
                    <p className="text-xs text-neutral-500">Proximity to central volunteer units</p>
                  </div>
                  <span className="text-xs font-mono font-medium text-neutral-600 bg-neutral-100 px-2.5 py-1 rounded-md border border-black/8">
                    Raipur Area
                  </span>
                </div>

                <div className="space-y-3 text-xs">
                  {[
                    {
                      label: 'Within 1km (Immediate)',
                      count: geoZones.within1km,
                      dot: 'bg-[#22171a]',
                      bar: 'bg-[#22171a]',
                      text: 'text-[#22171a]',
                    },
                    {
                      label: '1km – 2km (Secondary)',
                      count: geoZones.within2km,
                      dot: 'bg-[#9e4760]',
                      bar: 'bg-[#9e4760]',
                      text: 'text-amber-800',
                    },
                    {
                      label: 'Beyond 2km (Extended)',
                      count: geoZones.beyond2km,
                      dot: 'bg-rose-500',
                      bar: 'bg-rose-500',
                      text: 'text-rose-700',
                    },
                  ].map((zone) => {
                    const pct = Math.round((zone.count / analytics.totalGeoAlerts) * 100);
                    return (
                      <div key={zone.label} className="p-2.5 bg-neutral-50 rounded-xl border border-black/8 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className={`flex items-center gap-2 font-medium ${zone.text}`}>
                            <span className={`w-2 h-2 rounded-full ${zone.dot}`} />
                            {zone.label}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-neutral-900">{zone.count}</span>
                        </div>
                        <div className="w-full h-1.5 bg-white border border-black/5 rounded-full overflow-hidden">
                          <div className={`h-full ${zone.bar} rounded-full`} style={{ width: `${zone.count > 0 ? Math.max(6, pct) : 0}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Triage Stream Preview & Settle Action */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                    Live Emergency Dispatch Queue
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Incoming field cases awaiting medical treatment or ledger settlement
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('operations')}
                    className="text-xs font-semibold text-[#22171a] hover:text-[#9e4760] transition-colors cursor-pointer"
                  >
                    View Operations Deck →
                  </button>
                </div>
              </div>

              {alerts.length === 0 ? (
                <div className="py-12 text-center text-neutral-500 border border-dashed border-black/15 bg-neutral-50 rounded-xl">
                  <p className="text-xs font-medium mt-2">
                    No open emergency calls right now.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-black/6 max-h-72 overflow-y-auto pr-1">
                  {alerts.slice(0, 6).map((al) => (
                    <div
                      key={al.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${URGENCY_COLORS[(al.urgency_level || 'critical').toLowerCase()] ||
                              URGENCY_COLORS.critical
                              }`}
                          >
                            ● {al.urgency_level || 'CRITICAL'}
                          </span>
                          <span className="font-mono tabular-nums text-neutral-500">
                            #{String(al.id).slice(-8)}
                          </span>
                          {al.animal_type && (
                            <span className="bg-neutral-100 border border-black/8 px-2 py-0.5 rounded-md text-neutral-800 font-medium capitalize">
                              {al.animal_type}
                            </span>
                          )}
                          {al.area_name && (
                            <span className="text-neutral-600 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#22171a]" />
                              <span>{al.area_name}</span>
                            </span>
                          )}
                          {(al.creator_name || al.reporter_name) && (
                            <span className="text-neutral-800 font-medium">
                              by {al.creator_name || al.reporter_name}
                            </span>
                          )}
                          {canViewContact && (al.creator_phone || al.reporter_phone) && (
                            <a
                              href={`tel:${al.creator_phone || al.reporter_phone}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20 font-mono tabular-nums font-medium hover:bg-[#22171a]/20 transition-colors"
                              title={`Call ${al.creator_name || al.reporter_name || 'Reporter'}`}
                            >
                              <Phone className="w-3 h-3" />
                              <span>{al.creator_phone || al.reporter_phone}</span>
                            </a>
                          )}
                        </div>
                        <p className="font-semibold text-neutral-900 truncate max-w-xl">{al.title}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setResolveForm((f) => ({ ...f, requestId: al.id }));
                          setResolveModal(true);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white font-semibold text-xs shrink-0 self-start sm:self-center transition-colors cursor-pointer"
                      >
                        Settle &amp; Tag Donors
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Transparent Expense Records Preview */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                    Recent Expense Records &amp; Donor Deductions
                  </h3>
                  <p className="text-xs text-neutral-600">
                    This Month: <strong className="font-mono tabular-nums text-[#9e4760]">{fmtINR(stats.this_month_expenses || stats.monthly_expenses)}</strong>
                    {' · '}
                    Remaining Pool: <strong className="font-mono tabular-nums text-[#22171a]">{fmtINR(analytics.reserveBalance)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('financials')}
                  className="text-xs font-semibold text-[#22171a] hover:text-[#9e4760] transition-colors cursor-pointer self-start sm:self-center"
                >
                  View Full Expense Ledger →
                </button>
              </div>

              {analytics.allExpenseRecords.length === 0 ? (
                <div className="py-10 text-center text-neutral-500 border border-dashed border-black/15 bg-neutral-50 rounded-xl">
                  <p className="text-xs font-medium">No transparent expense posts or settled expenses recorded yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-black/6 max-h-72 overflow-y-auto pr-1">
                  {analytics.allExpenseRecords.slice(0, 8).map((item) => {
                    const donorsList = item.donors || [];
                    return (
                      <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-neutral-900 truncate">{item.title}</span>
                            <span className="px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] text-[11px] font-medium">
                              {item.kind}
                            </span>
                            {item.animal_type && item.animal_type !== 'none' && (
                              <span className="px-2 py-0.5 rounded-md bg-neutral-100 border border-black/8 text-[11px] font-medium capitalize text-neutral-700">
                                {item.animal_type}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500">
                            <span className="font-mono tabular-nums">{fmtDate(item.date)}</span>
                            {donorsList.slice(0, 3).map((dn, idx) => (
                              <span
                                key={`${item.id}-ov-dn-${idx}`}
                                className="px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] text-[11px] font-medium font-mono tabular-nums"
                              >
                                {dn.name || 'Donor'}: {fmtINR(dn.amount_used)}
                              </span>
                            ))}
                            {donorsList.length > 3 && (
                              <span className="text-[11px] font-mono tabular-nums font-medium text-neutral-500">
                                +{donorsList.length - 3} more
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-mono tabular-nums font-semibold text-[#9e4760] shrink-0">
                          {fmtINR(item.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB 2: FINANCIALS & FIFO LEDGER
        ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'financials' && (
          <div className="space-y-6">
            {/* Live FIFO Pool & Expense Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl p-5 border border-[#22171a]/20 shadow-xs">
                <p className="text-xs font-medium text-neutral-500">
                  Remaining donation pool (FIFO)
                </p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-[#22171a] mt-1">
                  {fmtINR(analytics.reserveBalance)}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-neutral-500 mt-1">
                  Out of {fmtINR(stats.lifetime_donations)} raised ({analytics.fundUtilizationRate}% deployed)
                </p>
              </div>
              <div className="bg-white rounded-2xl p-5 border border-amber-200 shadow-xs">
                <p className="text-xs font-medium text-neutral-500">
                  This month expense
                </p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-[#9e4760] mt-1">
                  {fmtINR(stats.this_month_expenses || stats.monthly_expenses)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Current calendar month published bills
                </p>
              </div>
              <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs">
                <p className="text-xs font-medium text-neutral-500">
                  Total lifetime expenses
                </p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-neutral-900 mt-1">
                  {fmtINR(analytics.totalLifetimeExpenses)}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-neutral-500 mt-1">
                  Across {feedPosts.filter((p) => Number(p.expense_amount || 0) > 0).length} transparent expense posts
                </p>
              </div>
            </div>

            {/* Monthly Trend Chart */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                    12-Month Expense Disbursal Trend
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Transparent medical and clinic bills allocated across calendar months
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-neutral-600">
                    Peak Month:{' '}
                    <strong className="font-mono tabular-nums text-[#22171a]">
                      {analytics.peakExpense.month} ({fmtINR(analytics.peakExpense.total)})
                    </strong>
                  </span>
                </div>
              </div>

              {expenses.length === 0 ? (
                <p className="text-xs text-neutral-500 py-8 text-center bg-neutral-50 rounded-xl border border-dashed border-black/15">
                  No monthly expenses recorded yet on /v1/donations/expenses/monthly.
                </p>
              ) : (
                <div className="space-y-3 pt-2">
                  {expenses.map((exp) => {
                    const maxVal = Math.max(...expenses.map((e) => Number(e.total || 0)), 1);
                    const pct = Math.min(100, Math.round((Number(exp.total || 0) / maxVal) * 100));

                    return (
                      <div key={exp.month} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-mono tabular-nums font-medium text-neutral-800">{exp.month}</span>
                          <span className="font-mono tabular-nums font-semibold text-[#9e4760]">
                            {fmtINR(exp.total)}
                          </span>
                        </div>
                        <div className="w-full bg-neutral-100 border border-black/8 h-3 rounded-full overflow-hidden relative">
                          <div
                            className="bg-[#22171a] h-full rounded-full transition-opacity duration-500"
                            style={{ width: `${Math.max(pct, 4)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Two-Column: Due Monthly Donors & Expense Posts Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Due Donors */}
              <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-rose-600" strokeWidth={1.75} />
                      Unpaid Monthly Pledges <span className="font-mono tabular-nums text-neutral-500">({stats.due_donors_count})</span>
                    </h3>
                    <p className="text-xs text-neutral-500 font-mono tabular-nums">
                      Subscribers with pledge due this cycle ({fmtINR(analytics.totalPledgedDueAmount)})
                    </p>
                  </div>
                </div>

                {dueDonors.length === 0 ? (
                  <div className="py-12 text-center bg-neutral-50 rounded-xl border border-dashed border-black/15">
                    <p className="text-xs font-medium text-[#22171a] mt-2">
                      No unpaid monthly pledges right now.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-black/6 max-h-80 overflow-y-auto pr-1">
                    {dueDonors.map((d) => (
                      <div
                        key={d.user_id || d.id}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => navigate(`/profile/${d.user_id || d.id}`)}
                            className="font-semibold text-neutral-900 hover:text-[#22171a] hover:underline truncate text-left block cursor-pointer"
                            title="View Donor Profile"
                          >
                            {d.name || 'Pledged Donor'}
                          </button>
                          <p className="text-[11px] text-neutral-500 truncate">
                            {d.email || d.phone || 'No direct contact'}
                          </p>
                        </div>

                        <div className="text-right flex items-center gap-2.5 shrink-0">
                          <span className="font-mono tabular-nums font-semibold text-rose-600">
                            {fmtINR(d.monthly_pledge || d.monthly_pledge_amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleBlockUser(d.user_id || d.id)}
                            className="px-2 py-1 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-medium text-[11px] cursor-pointer transition-colors"
                            title="Suspend Account"
                          >
                            Block
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Feed Expense Posts & Settled Rescue Expenses Ledger */}
              <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                      All Expense Records <span className="font-mono tabular-nums text-neutral-500">({analytics.allExpenseRecords.length})</span>
                    </h3>
                    <p className="text-xs text-neutral-500">Expense posts &amp; settled rescue cases with FIFO donor deductions</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#22171a]">
                    {fmtINR(analytics.totalPostExpenses)}
                  </span>
                </div>

                {analytics.allExpenseRecords.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-12 text-center bg-neutral-50 rounded-xl border border-dashed border-black/15">
                    No verified expense posts or settled expenses found.
                  </p>
                ) : (
                  <div className="divide-y divide-black/6 max-h-96 overflow-y-auto pr-1">
                    {analytics.allExpenseRecords.map((item) => {
                      const donorsList = item.donors || [];
                      return (
                        <div key={item.id} className="py-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-neutral-900 truncate">{item.title}</p>
                                <span className="px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] text-[11px] font-medium">
                                  {item.kind}
                                </span>
                              </div>
                              <p className="text-[11px] font-mono tabular-nums text-neutral-500">
                                {item.author} • {fmtDate(item.date)}
                                {item.animal_type && item.animal_type !== 'none' ? ` • ${item.animal_type}` : ''}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-mono tabular-nums font-semibold text-[#9e4760] block">
                                {fmtINR(item.amount)}
                              </span>
                              <span className="text-[11px] text-neutral-500">
                                {donorsList.length} {donorsList.length === 1 ? 'Donor Used' : 'Donors Used'}
                              </span>
                            </div>
                          </div>
                          {donorsList.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {donorsList.map((dn, i) => (
                                <span
                                  key={`${item.id}-dn-${i}`}
                                  className="px-2 py-0.5 rounded-md bg-neutral-100 border border-black/8 text-[11px] font-medium text-neutral-700"
                                >
                                  {dn.name || 'Donor'}: <strong className="font-mono tabular-nums text-[#22171a]">{fmtINR(dn.amount_used)}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB 2.4: SUBSCRIPTION PLANS MANAGEMENT (Direct Top-Level Access)
        ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'plans' && (
          <AdminSubscriptionPlans
            autoOpenCreate={autoOpenCreatePlan}
            onAutoOpenHandled={() => setAutoOpenCreatePlan(false)}
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB 2.5: RAZORPAY PAYMENTS & SUBSCRIPTIONS
        ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'payments' && <AdminPaymentsHub />}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB 3: RESCUE & FIELD OPERATIONS
        ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'operations' && (
          <div className="space-y-6">
            {/* Operations Header & Search Bar */}
            <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex-1 max-w-md relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search emergencies by ID, area, or description…"
                  className="w-full text-xs pl-9 pr-4 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                />
              </div>

              <div className="flex items-center gap-2.5 flex-wrap text-xs">
                <select
                  value={speciesFilter}
                  onChange={(e) => setSpeciesFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none cursor-pointer focus:border-[#22171a]"
                >
                  <option value="all">All Species</option>
                  <option value="dog">Dogs Only</option>
                  <option value="cat">Cats Only</option>
                  <option value="cow">Cows Only</option>
                  <option value="bird">Birds Only</option>
                  <option value="other">Other Wildlife</option>
                </select>

                <select
                  value={urgencyFilter}
                  onChange={(e) => setUrgencyFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none cursor-pointer focus:border-[#22171a]"
                >
                  <option value="all">All Urgency Levels</option>
                  <option value="critical">Critical Priority</option>
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </div>
            </div>

            {/* Species Distribution Visual Bars */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                    Species Incident Distribution
                  </h3>
                  <p className="text-xs text-neutral-500">Total animal rescues segmented by species</p>
                </div>
                <span className="text-xs font-mono tabular-nums font-medium text-[#22171a] bg-[#22171a]/10 px-2.5 py-1 rounded-md">
                  {analytics.totalSpeciesCount} Cases Catalogued
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {Object.entries(analytics.speciesCount).map(([specie, count]) => {
                  const pct = Math.round((count / analytics.totalSpeciesCount) * 100);
                  const icon = SPECIES_ICONS[specie] || 'OTHER';
                  const color = SPECIES_COLORS[specie] || 'bg-[#22171a]';

                  return (
                    <div
                      key={specie}
                      className="p-3.5 bg-neutral-50 rounded-xl border border-black/8 space-y-2 text-center"
                    >
                      <span className="text-[11px] font-medium text-neutral-500 capitalize">{icon}</span>
                      <p className="text-xs font-semibold text-neutral-900 capitalize">
                        {specie}
                      </p>
                      <p className="text-lg font-mono tabular-nums font-semibold text-[#22171a]">{count}</p>
                      <div className="w-full bg-white border border-black/8 h-1.5 rounded-full overflow-hidden">
                        <div className={`${color} h-full rounded-full`} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[11px] font-mono tabular-nums text-neutral-500 font-medium">{pct}% of incidents</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Emergency Alerts Feed Table */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                    <Ambulance className="w-4 h-4 text-rose-600" strokeWidth={1.75} />
                    Field Emergency Dispatch Triage <span className="font-mono tabular-nums text-neutral-500">({filteredAlerts.length})</span>
                  </h3>
                  <p className="text-xs text-neutral-500">Active incidents with GIS coordinates</p>
                </div>
              </div>

              {filteredAlerts.length === 0 ? (
                <div className="py-12 text-center text-neutral-500 border border-dashed border-black/15 bg-neutral-50 rounded-xl">
                  <p className="text-xs font-medium mt-2">
                    No emergency requests match these filters.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-black/6 max-h-96 overflow-y-auto pr-1">
                  {filteredAlerts.map((al) => (
                    <div
                      key={al.id}
                      className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs hover:bg-neutral-50 px-2 rounded-lg transition-colors"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${URGENCY_COLORS[(al.urgency_level || 'critical').toLowerCase()] ||
                              URGENCY_COLORS.critical
                              }`}
                          >
                            {al.urgency_level || 'CRITICAL'}
                          </span>
                          <span className="font-mono tabular-nums text-neutral-500">#{String(al.id).slice(-8)}</span>
                          <span className="bg-neutral-100 border border-black/8 px-2 py-0.5 rounded-md text-neutral-800 font-medium capitalize">
                            {String(al.animal_type || 'Animal')}
                          </span>
                          <span className="text-neutral-500 font-mono tabular-nums flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#22171a]" />
                            <span>{fmtDate(al.created_at)}</span>
                          </span>
                          {(al.creator_name || al.reporter_name) && (
                            <span className="text-neutral-800 font-medium">
                              by {al.creator_name || al.reporter_name}
                            </span>
                          )}
                          {canViewContact && (al.creator_phone || al.reporter_phone) && (
                            <a
                              href={`tel:${al.creator_phone || al.reporter_phone}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20 font-mono tabular-nums font-medium hover:bg-[#22171a]/20 transition-colors"
                              title={`Call ${al.creator_name || al.reporter_name || 'Reporter'}`}
                            >
                              <Phone className="w-3 h-3" />
                              <span>{al.creator_phone || al.reporter_phone}</span>
                            </a>
                          )}
                        </div>
                        <p className="font-semibold text-neutral-900 text-sm">{al.title}</p>
                        <p className="text-neutral-600 line-clamp-1">
                          {al.description || al.area_name || 'No extra notes provided.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 self-start md:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setResolveForm((f) => ({ ...f, requestId: al.id }));
                            setResolveModal(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Settle Case
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Settled Rescues — Raiser My Rescues Visibility & Tagged Donors */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                    Settled &amp; Resolved Cases Visibility <span className="font-mono tabular-nums text-neutral-500">({resolvedRescues.length})</span>
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Show or hide each settled/resolved case from users (Profile Resolved Cases, Funded Rescues &amp; Live Radar) and review tagged donors
                  </p>
                </div>
              </div>

              {resolvedRescues.length === 0 ? (
                <div className="py-10 text-center text-neutral-500 border border-dashed border-black/15 bg-neutral-50 rounded-xl">
                  <p className="text-xs font-medium">No settled rescue cases yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-black/6 max-h-96 overflow-y-auto pr-1">
                  {resolvedRescues.map((rr) => {
                    const isVisible = rr.show_in_raiser_rescues !== false;
                    const isBusy = togglingVisibilityId === rr.id;
                    const tagged = Array.isArray(rr.donor_contributions) ? rr.donor_contributions : [];
                    const rrUpdates = Array.isArray(rr.case_updates) ? rr.case_updates : [];

                    return (
                      <div key={rr.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20 text-[11px] font-medium">
                              Resolved
                            </span>
                            <span className="font-mono tabular-nums text-neutral-500">#{String(rr.id).slice(-8)}</span>
                            <span className="font-semibold text-neutral-900">{rr.title || 'Rescue Case'}</span>
                            {Number(rr.total_expense || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-mono tabular-nums font-medium text-[11px]">
                                Expense: {fmtINR(rr.total_expense)}
                              </span>
                            )}
                            {rrUpdates.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] font-mono tabular-nums font-medium text-[11px]">
                                {rrUpdates.length} Update{rrUpdates.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {rr.admin_remarks && (
                            <p className="text-[11px] text-neutral-600 line-clamp-1">{rr.admin_remarks}</p>
                          )}
                          <p className="text-[11px] text-neutral-500">
                            Raiser: <strong className="text-neutral-800">{rr.creator_name || 'Citizen'}</strong>
                            {rr.area_name ? ` · ${rr.area_name}` : ''}
                            {rr.resolved_at ? ` · Settled ${fmtDate(rr.resolved_at)}` : ''}
                          </p>
                          {tagged.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {tagged.map((dn, idx) => (
                                <span
                                  key={`${rr.id}-dn-${idx}`}
                                  className="px-2 py-0.5 rounded-md bg-neutral-100 border border-black/8 text-[11px] font-medium text-neutral-700"
                                >
                                  {dn.name || 'Donor'}: <strong className="font-mono tabular-nums text-[#22171a]">{fmtINR(dn.amount_used)}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCaseItem({ item: rr, mode: 'resolved' })}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-colors cursor-pointer"
                            title="Add extra expense, bills & recovery images"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit / Add Update</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleRaiserVisibility(rr.id, !isVisible)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-50 ${isVisible
                              ? 'bg-[#22171a]/10 hover:bg-[#22171a]/20 text-[#22171a] border-[#22171a]/25'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                              }`}
                            title={
                              isVisible
                                ? 'Click to hide this settled case from users'
                                : 'Click to show this settled case to users'
                            }
                          >
                            {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{isVisible ? 'Shown to Users' : 'Hidden from Users'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Community Posts — Edit & Add Recovery Updates */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                    Community Posts &amp; Recovery Updates <span className="font-mono tabular-nums text-neutral-500">({feedPosts.length})</span>
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Edit any post to add extra expenses (auto-tags new donors), bills, and follow-up recovery images
                  </p>
                </div>
              </div>

              {feedPosts.length === 0 ? (
                <div className="py-8 text-center text-neutral-500 border border-dashed border-black/15 bg-neutral-50 rounded-xl">
                  <p className="text-xs font-medium">No published community posts yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-black/6 max-h-80 overflow-y-auto pr-1">
                  {feedPosts.map((fp) => {
                    const fpDonors = Array.isArray(fp.tagged_donors) ? fp.tagged_donors : [];
                    const fpUpdates = Array.isArray(fp.case_updates) ? fp.case_updates : [];
                    return (
                      <div key={fp.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-neutral-100 border border-black/8 text-[11px] font-medium capitalize text-neutral-700">
                              {String(fp.animal_type || 'none')}
                            </span>
                            <span className="font-semibold text-neutral-900">{fp.title}</span>
                            {Number(fp.expense_amount || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-mono tabular-nums font-medium text-[11px]">
                                Expense: {fmtINR(fp.expense_amount)}
                              </span>
                            )}
                            {fpUpdates.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] font-mono tabular-nums font-medium text-[11px]">
                                {fpUpdates.length} Update{fpUpdates.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {fpDonors.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {fpDonors.map((dn, idx) => (
                                <span
                                  key={`${fp.id}-dn-${idx}`}
                                  className="px-2 py-0.5 rounded-md bg-neutral-100 border border-black/8 text-[11px] font-medium text-neutral-700"
                                >
                                  {dn.name || 'Donor'}: <strong className="font-mono tabular-nums text-[#22171a]">{fmtINR(dn.amount_used)}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingCaseItem({ item: fp, mode: 'post' })}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit / Add Update</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB 4: DONORS & LEADERBOARD
        ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'community' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                    Top Contributors Leaderboard (All-Time)
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Highest contributing patrons on RescuePulse. Click any user to view profile.
                  </p>
                </div>
                <div className="w-full sm:w-64 relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search donors…"
                    className="w-full text-xs pl-8 pr-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                  />
                </div>
              </div>

              {filteredLeaderboard.length === 0 ? (
                <div className="py-12 text-center bg-neutral-50 rounded-xl border border-dashed border-black/15">
                  <p className="text-xs font-medium text-neutral-500 mt-2">
                    No donors recorded yet.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-black/6 max-h-96 overflow-y-auto pr-1">
                  {filteredLeaderboard.map((item, idx) => {
                    const targetId = item.user_id || item.id || `donor-${idx}`;
                    const rankMedal = `#${idx + 1}`;

                    return (
                      <div
                        key={targetId}
                        className="py-3 flex items-center justify-between gap-3 text-xs hover:bg-neutral-50 px-2 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono tabular-nums font-semibold text-sm w-7 text-center text-neutral-500">
                            {rankMedal}
                          </span>

                          <button
                            type="button"
                            onClick={() => navigate(`/profile/${targetId}`)}
                            className="w-9 h-9 rounded-full bg-neutral-100 border border-black/10 overflow-hidden shrink-0 hover:ring-2 hover:ring-[#9e4760] transition-colors cursor-pointer"
                            title={`View ${item.name}'s Profile`}
                          >
                            {item.profile_picture ? (
                              <img
                                src={resolveMediaUrl(item.profile_picture)}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="w-full h-full flex items-center justify-center font-semibold text-[#22171a]">
                                {item.name ? item.name.charAt(0).toUpperCase() : 'D'}
                              </span>
                            )}
                          </button>

                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => navigate(`/profile/${targetId}`)}
                              className="font-semibold text-neutral-900 hover:text-[#22171a] hover:underline truncate text-left block text-xs cursor-pointer"
                              title={`View ${item.name}'s Profile`}
                            >
                              {item.name || 'Anonymous Supporter'}
                            </button>
                            <p className="text-[11px] text-neutral-500 truncate">
                              {item.email || item.phone || 'Verified Community Patron'}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono tabular-nums font-semibold text-[#22171a] text-sm block">
                            {fmtINR(item.total_donated || item.total_amount || item.amount)}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                            {item.number_of_donations ? `${item.number_of_donations} tx · ` : ''}Lifetime Contributed
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB 5: GOVERNANCE & MODERATION
        ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'governance' && (
          <div className="space-y-6">
            {/* Pending Volunteer Applications */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                    <Ambulance className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                    Pending Volunteer Applications <span className="font-mono tabular-nums text-neutral-500">({pendingVolunteers.length})</span>
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Applicants retain standard User role until explicitly approved by an Admin
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => loadPlatformData(true)}
                  className="self-start text-xs font-medium px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-black/8 cursor-pointer transition-colors"
                >
                  Refresh Queue
                </button>
              </div>

              {volunteerActionMsg && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium border ${!volunteerActionMsg.startsWith('Error:')
                    ? 'bg-[#22171a]/10 border-[#22171a]/20 text-[#22171a]'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                >
                  {volunteerActionMsg}
                </div>
              )}

              {pendingVolunteers.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500 bg-neutral-50 rounded-xl border border-dashed border-black/15">
                  No pending volunteer applications right now.
                </div>
              ) : (
                <div className="divide-y divide-black/6">
                  {pendingVolunteers.map((applicant) => {
                    const isBusy = verifyingVolunteerId === applicant.id;
                    return (
                      <div
                        key={applicant.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-neutral-900">{applicant.name}</span>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 capitalize">
                              Pending Verification · Role: {applicant.role || 'user'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-neutral-600">
                            {applicant.phone && <span>Phone: {applicant.phone}</span>}
                            {applicant.email && <span className="font-sans">Email: {applicant.email}</span>}
                            {applicant.latitude != null && applicant.longitude != null && (
                              <span>GPS: {Number(applicant.latitude).toFixed(3)}, {Number(applicant.longitude).toFixed(3)}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleVerifyVolunteer(applicant, 'approve')}
                            className="px-3.5 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'Processing…' : 'Approve'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleVerifyVolunteer(applicant, 'reject')}
                            className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* User Moderation Tool */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                  Account Moderation &amp; Security Governance
                </h3>
                <p className="text-xs text-neutral-500">
                  Suspend or restore member accounts via Admin UUID authorization
                </p>
              </div>

              {moderationMsg && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium border ${!moderationMsg.startsWith('Error:')
                    ? 'bg-[#22171a]/10 border-[#22171a]/20 text-[#22171a]'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                >
                  {moderationMsg}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-3">
                <input
                  type="text"
                  value={moderateUserId}
                  onChange={(e) => setModerateUserId(e.target.value)}
                  placeholder="Enter User UUID (e.g. d0b49a68-04ba-49ed-834a-5c58098d7a4d)"
                  className="flex-1 text-xs font-mono px-3.5 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a] w-full"
                />
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => handleBlockUser()}
                    disabled={moderating || !moderateUserId.trim()}
                    className="flex-1 sm:flex-initial text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Block Account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUnblockUser()}
                    disabled={moderating || !moderateUserId.trim()}
                    className="flex-1 sm:flex-initial text-xs font-medium bg-[#22171a] hover:bg-[#2a181c] text-white px-4 py-2 rounded-lg disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Unblock Account</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Audit Log Stream */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                    Admin Action Audit Trail
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Real-time operational log for compliance and accountability
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-medium text-[#22171a] bg-[#22171a]/10 px-2.5 py-1 rounded-md">
                  {moderationHistory.length} Logged Events
                </span>
              </div>

              <div className="space-y-2">
                {moderationHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-neutral-50 rounded-lg border border-black/8 flex items-center justify-between gap-3 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${item.status === 'danger'
                          ? 'bg-rose-500'
                          : item.status === 'warning'
                            ? 'bg-[#9e4760]'
                            : 'bg-[#22171a]'
                          }`}
                      />
                      <span className="font-semibold text-neutral-900">[{item.action}]</span>
                      <span className="text-neutral-600">{item.detail}</span>
                    </div>
                    <span className="text-[11px] text-neutral-500 shrink-0">{item.time}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
      </div>

      {/* ── Settle & Resolve Modal ───────────────────────────────────────────── */}
      {resolveModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setResolveModal(false)}
        >
          <div
            className="bg-white border border-black/8 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 text-neutral-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <div>
                <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                  Resolve Rescue Case
                </h3>
                <p className="text-xs text-neutral-500">Expense is optional; entering an amount deducts via FIFO &amp; tags donors</p>
              </div>
              <button
                onClick={() => setResolveModal(false)}
                className="text-neutral-500 hover:text-neutral-900 text-xl font-medium cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Rescue Request ID
                </label>
                <input
                  type="text"
                  value={resolveForm.requestId}
                  onChange={(e) => setResolveForm({ ...resolveForm, requestId: e.target.value })}
                  placeholder="UUID of emergency incident"
                  className="w-full text-xs font-mono px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Expense Amount (Optional, ₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={resolveForm.total_expense}
                  onChange={(e) => setResolveForm({ ...resolveForm, total_expense: e.target.value })}
                  placeholder="Leave blank or 0 for no deduction"
                  className="w-full text-xs font-mono tabular-nums px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                  min={0}
                />
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-neutral-50 border border-black/8 text-xs font-medium text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resolveForm.show_in_raiser_rescues !== false}
                  onChange={(e) =>
                    setResolveForm({ ...resolveForm, show_in_raiser_rescues: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#22171a] rounded"
                />
                <span>Show settled / resolved case to users (Profile &amp; Radar)</span>
              </label>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Resolution Message (Sent to Request Raiser &amp; Tagged Donors) *
                </label>
                <textarea
                  value={resolveForm.remarks}
                  onChange={(e) => setResolveForm({ ...resolveForm, remarks: e.target.value })}
                  placeholder="Write the message to send to the rescue request raiser..."
                  rows={3}
                  required
                  className="w-full text-xs px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a] resize-none"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Upload Invoice / Medical Bills (Optional)
                </label>
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  onChange={(e) => setResolveForm({ ...resolveForm, bills: e.target.files })}
                  className="w-full text-xs text-neutral-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border file:border-black/10 file:text-xs file:font-medium file:bg-neutral-100 file:text-neutral-800 cursor-pointer"
                />
              </div>

              {resolveMsg && (
                <p
                  className={`text-xs font-medium ${resolveMsg.startsWith('Case settled') ? 'text-[#22171a]' : 'text-rose-600'
                    }`}
                >
                  {resolveMsg}
                </p>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={resolving}
                  className="flex-1 text-xs font-semibold bg-[#9e4760] hover:bg-[#85384f] text-white py-2.5 rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {resolving ? 'Resolving…' : 'Resolve & Notify Raiser & Donors'}
                </button>
                <button
                  type="button"
                  onClick={() => setResolveModal(false)}
                  className="flex-1 text-xs font-medium bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-700 py-2.5 rounded-lg cursor-pointer transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {editingCaseItem && (
        <EditCaseModal
          item={editingCaseItem.item}
          mode={editingCaseItem.mode}
          onClose={() => setEditingCaseItem(null)}
          onSaved={() => loadPlatformData(true)}
        />
      )}
    </div>
  );
}
