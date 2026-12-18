import { useLocation, useNavigate } from 'react-router-dom';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import {
  User,
  Ambulance,
  Wallet,
  Bell,
  PhoneCall,
  HelpCircle,
  LogOut,
  Compass,
  Heart,
  BarChart3,
  ShieldAlert,
  Repeat,
  Calendar,
  CreditCard,
} from 'lucide-react';

/**
 * Sidebar — Desktop Navigation Shell (md and above)
 * Heavily icon-driven, minimal text, clean modern aesthetic with active states & routing.
 */
export const Sidebar = ({
  user,
  onLogout,
  onOpenCallDetails,
  onOpenHelp,
  onOpenNotifications,
  onOpenWallet,
  onOpenSos,
  unreadCount = 0,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const isFeed = location.pathname === '/feed' || location.pathname === '/' || location.pathname === '/home';
  const isRescueView = isFeed && location.search.includes('view=rescue');
  const isProfile = location.pathname.startsWith('/profile');
  const isRadar = location.pathname.startsWith('/volunteer');
  const isAdminPage = location.pathname.startsWith('/admin');

  const userDp = user?.profile_picture || user?.avatar || user?.profilePicture;

  const menuItems = [
    {
      id: 'feed',
      label: 'Feed',
      icon: Compass,
      active: isFeed && !isRescueView,
      onClick: () => navigate('/feed'),
    },
    ...(user?.role === 'admin'
      ? [
        {
          id: 'admin-dashboard',
          label: 'Admin Analytics',
          icon: BarChart3,
          active: isAdminPage,
          onClick: () => navigate('/admin'),
        },
      ]
      : []),
    {
      id: 'profile',
      label: 'Profile',
      icon: User,
      active: isProfile,
      onClick: () => navigate('/profile'),
    },
    {
      id: 'funded-rescues',
      label: 'My Funded Rescues',
      icon: Heart,
      active: location.pathname === '/funded-rescues' || location.pathname === '/my-funded-rescues',
      onClick: () => navigate('/funded-rescues'),
    },
    {
      id: 'subscriptions',
      label: 'Care Plans',
      icon: Repeat,
      active: location.pathname.startsWith('/subscriptions'),
      onClick: () => navigate('/subscriptions'),
    },
    {
      id: 'my-subscription',
      label: 'My Subscription',
      icon: Calendar,
      active: location.pathname.startsWith('/my-subscription'),
      onClick: () => navigate('/my-subscription'),
    },
    {
      id: 'my-payments',
      label: 'My Payments',
      icon: CreditCard,
      active: location.pathname.startsWith('/payments'),
      onClick: () => navigate('/payments'),
    },
    {
      id: 'rescue-case',
      label: 'Rescue Case',
      icon: Ambulance,
      active: isRadar || isRescueView,
      onClick: () => {
        if (user?.role === 'volunteer' || user?.role === 'admin') {
          navigate('/volunteer');
        } else {
          navigate('/feed?view=rescue');
        }
      },
    },
    {
      id: 'wallet',
      label: 'Wallet',
      icon: Wallet,
      active: false,
      onClick: onOpenWallet,
    },
    {
      id: 'notification',
      label: 'Notification',
      icon: Bell,
      active: false,
      badge: unreadCount > 0 ? unreadCount : null,
      onClick: onOpenNotifications,
    },
    {
      id: 'call-details',
      label: 'Call Details',
      icon: PhoneCall,
      active: false,
      onClick: onOpenCallDetails,
    },
    {
      id: 'help',
      label: 'Help',
      icon: HelpCircle,
      active: false,
      onClick: onOpenHelp,
    },
  ];

  return (
    <aside className="hidden md:flex flex-col w-[248px] flex-none rounded-[26px] bg-[var(--white)] border border-[var(--border)] h-[calc(100vh-28px)] sticky top-3.5 z-40 p-4 justify-between select-none overflow-y-auto">
      {/* ── Brand Header ───────────────────────────────────────────────────── */}
      <div>
        <div
          onClick={() => navigate('/feed')}
          className="flex items-center gap-2.5 cursor-pointer p-2 rounded-2xl hover:bg-[var(--paper)] transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-[var(--plum)] text-[var(--lime)] flex items-center justify-center shrink-0">
            <span className="text-sm font-semibold font-display">RP</span>
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-[var(--ink)] text-base tracking-tight leading-tight font-display">
              RescuePulse
            </p>
            <p className="text-[11px] text-[var(--ink-2)] leading-tight mt-0.5">
              Dispatch &amp; Care
            </p>
          </div>
        </div>

        {/* ── Emergency SOS Trigger ────────────────────────────────────────── */}
        {onOpenSos && (
          <button
            onClick={onOpenSos}
            className="w-full mt-3.5 flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] font-medium text-xs active:scale-[0.98] transition-colors cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" strokeWidth={1.75} />
            <span>Raise Emergency SOS</span>
          </button>
        )}

        {/* ── Navigation Menu Items ────────────────────────────────────────── */}
        <p className="mt-6 px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-2)]">
          Menu
        </p>
        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={item.onClick}
                className={`w-full h-9 flex items-center gap-3 px-3.5 rounded-full text-xs transition-colors relative text-left cursor-pointer ${item.active
                  ? 'bg-[var(--plum)] text-[var(--plum-ink)] font-medium'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper)] font-medium'
                  }`}
                title={item.label}
              >
                <div className="relative shrink-0">
                  <Icon className={`w-4 h-4 ${item.active ? 'text-[var(--lime)]' : 'text-[var(--ink-2)]'}`} strokeWidth={1.6} />
                  {item.badge && (
                    <span className="absolute -top-1.5 -right-2 px-1 min-w-4 h-4 bg-[var(--berry)] text-white rounded-full text-[10px] font-mono tabular-nums font-semibold flex items-center justify-center ring-2 ring-[var(--white)]">
                      {item.badge}
                    </span>
                  )}
                </div>

                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ── Bottom Section: User Micro Profile & Logout ────────────────────── */}
      <div className="pt-4 mt-4 border-t border-[var(--border)] space-y-2">
        <button
          onClick={onLogout}
          className="w-full h-9 flex items-center gap-3 px-3.5 rounded-full text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0 text-rose-600" strokeWidth={1.5} />
          <span>Logout</span>
        </button>

        <div
          onClick={() => navigate('/profile')}
          className="flex items-center gap-2.5 p-2.5 rounded-[18px] bg-[var(--paper)] hover:bg-[var(--paper-deep)] border border-[var(--border)] cursor-pointer transition-colors"
        >
          <div className="w-8 h-8 rounded-full overflow-hidden bg-[var(--plum)] shrink-0 relative flex items-center justify-center">
            <span className="text-[var(--lime)] font-semibold text-xs select-none">
              {user?.name?.[0]?.toUpperCase() || 'U'}
            </span>
            {userDp && (
              <img
                key={userDp}
                src={resolveMediaUrl(userDp)}
                alt={user?.name || 'User'}
                className="w-full h-full object-cover absolute inset-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[var(--ink)] truncate">{user?.name || 'User'}</p>
            <p className="text-[11px] text-[var(--ink-2)] capitalize truncate">
              {user?.role ? String(user.role).toLowerCase() : 'user'}
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
};
