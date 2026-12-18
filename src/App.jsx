import { useState, useCallback, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Store
import useAuthStore from './store/authStore';
import { userAPI } from './services/api';

// Hook
import useWebSocket from './hooks/useWebSocket';

// Components
import ProtectedRoute from './components/ProtectedRoute';

// Pages — Public
import LandingPage from './components/LandingPage';

// Pages — Auth
import LoginPage from './pages/Auth/LoginPage';
import RegisterPage from './pages/Auth/RegisterPage';
import VerifyOtpPage from './pages/Auth/VerifyOtpPage';
import ForgotPasswordPage from './pages/Auth/ForgotPasswordPage';

// Pages — Protected
import FeedPage from './pages/Feed/FeedPage';
import FundedRescuesPage from './pages/Feed/FundedRescuesPage';
import AdminDashboard from './pages/Admin/AdminDashboard';
import VolunteerRadar from './pages/Volunteer/VolunteerRadar';
import UserProfile from './pages/User/UserProfile';
import PublicUserProfile from './pages/User/PublicUserProfile';
import SubscriptionPlansPage from './pages/Payments/SubscriptionPlansPage';
import MySubscriptionPage from './pages/Payments/MySubscriptionPage';
import MyPaymentsPage from './pages/Payments/MyPaymentsPage';

// ─── Unauthorized page ───────────────────────────────────────────────────────
const UnauthorizedPage = () => (
  <main className="min-h-screen flex flex-col items-center justify-center bg-[var(--paper)] px-4 text-center space-y-4 text-[var(--ink)]">
    <h1 className="rp-h2 text-[var(--ink)]">Access Denied</h1>
    <p className="text-[var(--ink-2)] max-w-sm text-sm">
      You do not have permission to view this page.
    </p>
    <a
      href="/"
      className="px-5 py-2.5 bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] rounded-full text-sm font-medium transition-colors"
    >
      Back to Home
    </a>
  </main>
);

// ─── Real-Time Notification Toast (SOS Alerts & Rescue Accepted) ────────────
const SosToast = ({ alert, onClose }) => {
  // Auto-dismiss after 8 seconds
  useEffect(() => {
    const timer = setTimeout(onClose, 8000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const isAccepted = alert?.isAccepted;
  const isVolunteerNotice = alert?.isVolunteerNotice;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`
        fixed bottom-6 right-6 z-50 w-84 sm:w-96
        ${isAccepted || isVolunteerNotice ? 'bg-[var(--plum)] border border-[var(--border-plum)] ring-4 ring-[var(--plum)]/20 text-[var(--plum-ink)]' : 'bg-[var(--lime)] border border-[var(--border)] ring-4 ring-[var(--lime)]/30 text-[var(--ink)]'} rounded-2xl shadow-2xl
        flex items-start gap-3 p-4
        animate-[slide-in_0.3s_ease-out]
      `}
    >
      <span className="text-[11px] font-mono font-semibold uppercase px-2 py-0.5 rounded bg-white/20 mt-0.5 shrink-0">{alert.icon || (isAccepted ? 'UPDATE' : 'SOS')}</span>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm leading-tight">
          {alert.title || (isAccepted ? 'Help Is On The Way' : 'New SOS Alert')}
        </p>
        <p className="text-xs opacity-95 mt-1 font-medium leading-relaxed">
          {alert.message || alert.title || 'An animal needs urgent help.'}
        </p>
        {(alert.location || alert.areaName) && (
          <p className="text-[11px] opacity-80 mt-1 truncate">
            Location: {alert.location || alert.areaName}
          </p>
        )}
        {alert.volunteerPhone && (
          <p className="text-[11px] opacity-90 mt-1 font-semibold">
            Volunteer Phone: {alert.volunteerPhone}
          </p>
        )}
      </div>
      <button
        onClick={onClose}
        aria-label="Dismiss notification"
        className="shrink-0 opacity-70 hover:opacity-100 transition-opacity text-lg leading-none cursor-pointer"
      >
        ×
      </button>
    </div>
  );
};

// ─── Payment & Subscription Notification Toast ────────────────────────────────
const PaymentToast = ({ toast, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const toneMap = {
    success: 'bg-[#005F54] border-[#204B46] ring-[#005F54]/25',
    error: 'bg-rose-700 border-rose-800 ring-rose-700/25',
    warning: 'bg-[#d98904] border-[#b46f02] ring-[#F29E0B]/25',
    info: 'bg-[#204B46] border-[#005F54] ring-[#204B46]/25',
  };
  const iconMap = {
    success: 'OK',
    error: 'ERR',
    warning: 'WARN',
    info: 'INFO',
  };
  const cls = toneMap[toast?.severity] || toneMap.info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 md:bottom-6 left-4 sm:left-6 z-50 w-80 sm:w-96 ${cls} border ring-4 text-white rounded-2xl shadow-2xl flex items-start gap-3 p-4 animate-[slide-in_0.3s_ease-out]`}
    >
      <span className="text-[11px] font-mono font-semibold uppercase px-2 py-0.5 rounded bg-white/20 mt-0.5 shrink-0">{iconMap[toast?.severity] || 'INFO'}</span>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm leading-tight">{toast.title || 'Payment Update'}</p>
        <p className="text-xs opacity-95 mt-1 font-medium leading-relaxed">{toast.message}</p>
      </div>
      <button
        onClick={onClose}
        aria-label="Dismiss payment notification"
        className="shrink-0 opacity-70 hover:opacity-100 transition-opacity text-lg leading-none cursor-pointer"
      >
        ×
      </button>
    </div>
  );
};

// ─── App — global layout, routing, and WS toast orchestration ────────────────
const App = () => {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const [paymentToast, setPaymentToast] = useState(null);

  useEffect(() => {
    const onPaymentToast = (e) => {
      if (e?.detail) setPaymentToast(e.detail);
    };
    window.addEventListener('helpit:payment-toast', onPaymentToast);
    return () => window.removeEventListener('helpit:payment-toast', onPaymentToast);
  }, []);

  // Background sync of user profile & DP whenever user is authenticated
  useEffect(() => {
    if (!user?.id) return;
    let isMounted = true;
    userAPI
      .getProfile()
      .then((res) => {
        if (!isMounted) return;
        const p = res.data?.data || res.data?.user || res.data;
        if (p) {
          updateUser(p);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [user?.id, updateUser]);

  const [sosToast, setSosToast] = useState(null);

  const handleNewAlert = useCallback(
    (data, eventType) => {
      if (!data) return;

      if (eventType === 'RESCUE_ACCEPTED') {
        const myId = user?.id || user?._id || user?.userId;
        const targetCreatorId = data?.creatorId || data?.creator_id;
        let savedRequests = [];
        try {
          savedRequests = JSON.parse(localStorage.getItem('helpit_my_sos_requests') || '[]');
        } catch {}

        const isMyRescue = Boolean(
          (myId && targetCreatorId && String(myId).trim().toLowerCase() === String(targetCreatorId).trim().toLowerCase()) ||
          (data?.requestId && savedRequests.map((x) => String(x).trim().toLowerCase()).includes(String(data.requestId).trim().toLowerCase()))
        );

        const title = isMyRescue ? 'Volunteer On The Way' : 'Rescue Accepted';
        const message = isMyRescue
          ? `Volunteer ${data.volunteerName || 'A volunteer'} accepted your rescue alert "${data.title || 'SOS'}" and is heading to the location.`
          : `Volunteer ${data.volunteerName || 'A volunteer'} accepted rescue case "${data.title || 'Emergency'}".`;

        // Store notification persistently in localStorage
        const notificationItem = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'rescue_accepted',
          title,
          description: message,
          message,
          requestId: data.requestId,
          volunteerName: data.volunteerName,
          volunteerPhone: data.volunteerPhone,
          areaName: data.areaName,
          isOwner: isMyRescue,
          read: false,
          timestamp: data.timestamp || new Date().toISOString(),
        };

        try {
          const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
          const filtered = stored.filter((n) => !(n.type === 'rescue_accepted' && n.requestId === data.requestId));
          const updated = [notificationItem, ...filtered].slice(0, 40);
          localStorage.setItem('helpit_user_notifications', JSON.stringify(updated));
        } catch (e) {
          console.warn('Could not persist notification:', e);
        }

        // Show notification toast if the current user is the reporter who created this SOS, or volunteer/admin
        if (isMyRescue || user?.role === 'admin' || user?.role === 'volunteer') {
          setSosToast({
            ...data,
            isAccepted: true,
            isOwner: isMyRescue,
            title,
            message,
          });
        }

        // Broadcast custom events so PostFeed, AppLayout, and nearby lists update in real time
        window.dispatchEvent(new CustomEvent('helpit:rescue-accepted', { detail: { ...data, isOwner: isMyRescue } }));
        window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
        return;
      }

      if (eventType === 'RESCUE_RESOLVED') {
        const myId = user?.id || user?._id || user?.userId;
        const targetCreatorId = data?.creatorId || data?.creator_id;
        let savedRequests = [];
        try {
          savedRequests = JSON.parse(localStorage.getItem('helpit_my_sos_requests') || '[]');
        } catch {}

        const isMyRescue = Boolean(
          (myId && targetCreatorId && String(myId).trim().toLowerCase() === String(targetCreatorId).trim().toLowerCase()) ||
          (data?.requestId && savedRequests.map((x) => String(x).trim().toLowerCase()).includes(String(data.requestId).trim().toLowerCase()))
        );

        const donorList = Array.isArray(data?.donorContributions) ? data.donorContributions : [];
        const matchedDonorEntry = myId
          ? donorList.find((d) => d?.user_id && String(d.user_id).trim().toLowerCase() === String(myId).trim().toLowerCase())
          : null;
        const isTaggedDonor = Boolean(
          matchedDonorEntry ||
          (myId && Array.isArray(data?.donorUserIds) && data.donorUserIds.some((id) => String(id).trim().toLowerCase() === String(myId).trim().toLowerCase()))
        );

        if (isMyRescue || isTaggedDonor || String(user?.role || '').toLowerCase() === 'admin') {
          const donorAmt = Number(matchedDonorEntry?.amount_used || 0);
          const title = isTaggedDonor && !isMyRescue
            ? 'Your Donation Helped Resolve a Case'
            : isMyRescue && isTaggedDonor
              ? 'Your Rescue Was Resolved & Donation Used'
              : isMyRescue
                ? 'Your Rescue Request Was Resolved'
                : 'Rescue Request Resolved';
          const adminMsg = data.customMessage || data.message || 'The rescue request has been marked as resolved.';
          const message = isTaggedDonor && donorAmt > 0
            ? `"${data.title || 'Rescue Case'}" was settled using ₹${donorAmt.toLocaleString('en-IN')} from your donations${Number(data.totalExpense || 0) > 0 ? ` (Total: ₹${Number(data.totalExpense).toLocaleString('en-IN')})` : ''}. ${adminMsg}`
            : data.title
              ? `"${data.title}": ${adminMsg}`
              : adminMsg;

          const notifType = isTaggedDonor && !isMyRescue ? 'donor_funds_used' : 'rescue_resolved';
          const notificationItem = {
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: notifType,
            title,
            description: message,
            message,
            requestId: data.requestId,
            areaName: data.areaName,
            totalExpense: data.totalExpense,
            amountUsed: donorAmt || null,
            isOwner: isMyRescue,
            read: false,
            timestamp: data.timestamp || new Date().toISOString(),
          };

          try {
            const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
            const filtered = stored.filter((n) => !(n.type === notifType && n.requestId === data.requestId));
            localStorage.setItem('helpit_user_notifications', JSON.stringify([notificationItem, ...filtered].slice(0, 40)));
          } catch (e) {
            console.warn('Could not persist resolution notification:', e);
          }

          setSosToast({
            ...data,
            isAccepted: true,
            icon: 'DONE',
            isOwner: isMyRescue,
            title,
            message,
          });
        }

        window.dispatchEvent(new CustomEvent('helpit:rescue-resolved', { detail: { ...data, isOwner: isMyRescue, isTaggedDonor } }));
        window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
        return;
      }

      if (eventType === 'NEW_VOLUNTEER_APPLICATION') {
        if (String(user?.role || '').toLowerCase() === 'admin') {
          const title = 'New Volunteer Application';
          const message = data.message || `${data.name || 'A user'} applied to become a volunteer.`;
          const notificationItem = {
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'volunteer_application',
            title,
            description: message,
            message,
            userId: data.userId,
            read: false,
            timestamp: data.appliedAt || new Date().toISOString(),
          };
          try {
            const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
            localStorage.setItem('helpit_user_notifications', JSON.stringify([notificationItem, ...stored].slice(0, 40)));
          } catch {}

          setSosToast({
            ...data,
            isVolunteerNotice: true,
            icon: 'NEW',
            title,
            message,
          });
          window.dispatchEvent(new CustomEvent('helpit:volunteer-application', { detail: data }));
          window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
        }
        return;
      }

      if (eventType === 'VOLUNTEER_STATUS_UPDATED') {
        const myId = user?.id || user?._id || user?.userId;
        if (myId && data.userId && String(myId).toLowerCase() === String(data.userId).toLowerCase()) {
          const approved = data.volunteer_status === 'approved';
          updateUser({
            volunteer_status: data.volunteer_status,
            ...(data.role ? { role: data.role } : {}),
          });
          const title = approved ? 'Volunteer Approved' : 'Volunteer Application Update';
          const message = data.message || (approved
            ? 'Your volunteer application was approved. Please sign in again to refresh your Volunteer session.'
            : 'Your volunteer application was not approved.');
          const notificationItem = {
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'volunteer_status',
            title,
            description: message,
            message,
            read: false,
            timestamp: new Date().toISOString(),
          };
          try {
            const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
            localStorage.setItem('helpit_user_notifications', JSON.stringify([notificationItem, ...stored].slice(0, 40)));
          } catch {}

          setSosToast({
            ...data,
            isVolunteerNotice: true,
            icon: approved ? 'OK' : 'INFO',
            title,
            message,
          });
          window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
        }
        return;
      }

      // Payment / Subscription real-time events (if emitted by backend)
      const paymentEventTitles = {
        PAYMENT_SUCCESS: { title: 'Payment Confirmed', severity: 'success' },
        PAYMENT_FAILED: { title: 'Payment Failed', severity: 'error' },
        SUBSCRIPTION_ACTIVATED: { title: 'Subscription Activated', severity: 'success' },
        SUBSCRIPTION_RENEWED: { title: 'Subscription Renewed', severity: 'success' },
        SUBSCRIPTION_CANCELLED: { title: 'Subscription Cancelled', severity: 'warning' },
        SUBSCRIPTION_EXPIRING: { title: 'Subscription Expiring Soon', severity: 'warning' },
        SUBSCRIPTION_EXPIRED: { title: 'Subscription Expired', severity: 'warning' },
        REFUND_INITIATED: { title: 'Refund Initiated', severity: 'info' },
        REFUND_PROCESSED: { title: 'Refund Processed', severity: 'success' },
      };
      if (paymentEventTitles[eventType]) {
        const meta = paymentEventTitles[eventType];
        const msg = data.message || meta.title;
        const notif = {
          id: `ws-pay-${Date.now()}`,
          type: eventType.toLowerCase(),
          title: meta.title,
          description: msg,
          message: msg,
          severity: meta.severity,
          read: false,
          timestamp: data.timestamp || new Date().toISOString(),
        };
        try {
          const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
          localStorage.setItem('helpit_user_notifications', JSON.stringify([notif, ...stored].slice(0, 40)));
        } catch {}
        setPaymentToast(notif);
        window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
        return;
      }

      // Default: NEW_SOS_ALERT — broadcast to volunteers and admins
      if (user?.role === 'admin' || user?.role === 'volunteer') {
        const title = 'New SOS Alert';
        const message = data.message || data.title || 'An animal needs emergency help.';
        const notificationItem = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'new_sos_alert',
          title,
          description: message,
          message,
          requestId: data.id || data.requestId,
          areaName: data.area_name || data.location,
          isOwner: false,
          read: false,
          timestamp: data.timestamp || new Date().toISOString(),
        };

        try {
          const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
          const updated = [notificationItem, ...stored].slice(0, 40);
          localStorage.setItem('helpit_user_notifications', JSON.stringify(updated));
        } catch (e) {
          console.warn('Could not persist SOS alert:', e);
        }

        setSosToast(data);
        window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
      }
    },
    [user?.id, user?._id, user?.userId, user?.role]
  );

  // Global socket listener across the entire app
  useWebSocket(handleNewAlert);

  return (
    <BrowserRouter>
      <Routes>
        {/* ── Public ──────────────────────────────────────────────────── */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-otp" element={<VerifyOtpPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ForgotPasswordPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* ── Protected — Role-Adaptive Feed / Homepage (All Roles) ────── */}
        <Route
          path="/feed/*"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <FeedPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/funded-rescues"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <FundedRescuesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-funded-rescues"
          element={<Navigate to="/funded-rescues" replace />}
        />
        <Route
          path="/subscriptions"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <SubscriptionPlansPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-subscription"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <MySubscriptionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/payments"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <MyPaymentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/home"
          element={<Navigate to="/feed" replace />}
        />

        {/* ── Protected — Admin only ───────────────────────────────────── */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* ── Protected — Admin + Volunteer ────────────────────────────── */}
        <Route
          path="/volunteer/*"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer']}>
              <VolunteerRadar />
            </ProtectedRoute>
          }
        />

        {/* ── Protected — All authenticated roles ──────────────────────── */}
        <Route
          path="/profile/:userId"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <PublicUserProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/user/:userId"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <PublicUserProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <UserProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/*"
          element={
            <ProtectedRoute allowedRoles={['admin', 'volunteer', 'user']}>
              <UserProfile />
            </ProtectedRoute>
          }
        />

        {/* ── 404 fallback ─────────────────────────────────────────────── */}
        <Route
          path="*"
          element={
            <main className="min-h-screen bg-[var(--paper)] flex flex-col items-center justify-center gap-4 text-center px-4">
              <h1 className="rp-h2 text-[var(--ink)]">404: Page Not Found</h1>
              <a href="/" className="px-5 py-2.5 rounded-full bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] text-sm font-medium transition-colors">
                Back to Home
              </a>
            </main>
          }
        />
      </Routes>

      {/* ── Global SOS & Rescue Notification Toast (bottom-right) ─────────── */}
      {sosToast && (
        <SosToast alert={sosToast} onClose={() => setSosToast(null)} />
      )}
      {paymentToast && (
        <PaymentToast toast={paymentToast} onClose={() => setPaymentToast(null)} />
      )}
    </BrowserRouter>
  );
};

export default App;
