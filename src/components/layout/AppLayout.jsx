import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import { userAPI } from '../../services/api';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import { reverseGeocodeName } from '../../utils/locationSync';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { CallDetailsModal, HelpModal, NotificationsModal, WalletModal } from './Modals';
import {
  Menu,
  Siren,
  Bell,
  Shield,
  X,
  LayoutGrid,
  User,
  Ambulance,
  Wallet,
  PhoneCall,
  HelpCircle,
  LogOut,
  Compass,
  MapPin,
  ChevronDown,
  Navigation,
  Check,
  Heart,
  BarChart3,
  Repeat,
  Calendar,
  CreditCard,
} from 'lucide-react';

const CG_PRESET_LOCATIONS = [
  { name: 'Raipur, Chhattisgarh', desc: 'Central Dispatch Hub', lat: 21.2514, lng: 81.6296 },
  { name: 'Telibandha, Raipur', desc: 'Marine Drive Sector', lat: 21.2415, lng: 81.6660 },
  { name: 'Naya Raipur (Atal Nagar)', desc: 'Smart Sector', lat: 21.1610, lng: 81.7865 },
  { name: 'Bhilai, Chhattisgarh', desc: 'Steel City Sector', lat: 21.1938, lng: 81.3509 },
  { name: 'Durg, Chhattisgarh', desc: 'West Sector', lat: 21.1904, lng: 81.2849 },
  { name: 'Bilaspur, Chhattisgarh', desc: 'North Sector', lat: 22.0797, lng: 82.1409 },
];

/**
 * AppLayout — Responsive Layout Shell
 * Desktop Sidebar (md+) + Mobile BottomNav (<md) + Top Bar with Menu & SOS Action.
 */
export const AppLayout = ({
  children,
  onOpenSos,
  liveAlerts = [],
  onLocationChange,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, updateUser } = useAuthStore();

  // Auto-sync user profile to guarantee DP & actual role/details show immediately on Home page
  useEffect(() => {
    let isMounted = true;
    if (user?.id) {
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
    }
    return () => {
      isMounted = false;
    };
  }, [user?.id, updateUser]);

  const userDp = user?.profile_picture || user?.avatar || user?.profilePicture;

  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [callDetailsOpen, setCallDetailsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  // ── Persistent Alerts State (Synchronized across tabs, pages, and server DB)
  const [storedAlerts, setStoredAlerts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
    } catch {
      return [];
    }
  });
  const [serverAlerts, setServerAlerts] = useState([]);

  const fetchServerNotifications = React.useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await userAPI.getNotifications();
      const list = res.data?.data?.notifications || [];
      if (Array.isArray(list)) {
        setServerAlerts(list);
      }
    } catch {}
  }, [user?.id]);

  useEffect(() => {
    fetchServerNotifications();
  }, [fetchServerNotifications]);

  useEffect(() => {
    const syncAlerts = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
        setStoredAlerts(stored);
      } catch {}
    };
    const handleResolvedSync = () => {
      syncAlerts();
      fetchServerNotifications();
    };

    window.addEventListener('helpit:notification-updated', syncAlerts);
    window.addEventListener('helpit:rescue-accepted', syncAlerts);
    window.addEventListener('helpit:rescue-resolved', handleResolvedSync);
    window.addEventListener('storage', syncAlerts);

    return () => {
      window.removeEventListener('helpit:notification-updated', syncAlerts);
      window.removeEventListener('helpit:rescue-accepted', syncAlerts);
      window.removeEventListener('helpit:rescue-resolved', handleResolvedSync);
      window.removeEventListener('storage', syncAlerts);
    };
  }, [fetchServerNotifications]);

  const combinedAlerts = React.useMemo(() => {
    const map = new Map();
    [...serverAlerts, ...storedAlerts, ...liveAlerts].forEach((item) => {
      const dedupeByEvent =
        item.requestId && (item.type === 'rescue_resolved' || item.type === 'donor_funds_used')
          ? `${item.type}-${item.requestId}`
          : null;
      const key = dedupeByEvent || item.id || `${item.type}-${item.timestamp}-${item.title}`;
      if (!map.has(key)) {
        map.set(key, item);
      } else if (item.read && !map.get(key).read) {
        map.set(key, { ...map.get(key), read: true });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );
  }, [serverAlerts, storedAlerts, liveAlerts]);

  const unreadAlertsCount = React.useMemo(() => {
    return combinedAlerts.filter((a) => !a.read).length;
  }, [combinedAlerts]);

  const handleOpenNotificationsModal = () => {
    setNotificationsOpen(true);
    try {
      const updated = storedAlerts.map((a) => ({ ...a, read: true }));
      localStorage.setItem('helpit_user_notifications', JSON.stringify(updated));
      setStoredAlerts(updated);
    } catch {}
    setServerAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
    if (user?.id) {
      userAPI.markNotificationsRead().catch(() => {});
    }
  };

  const handleClearNotifications = () => {
    try {
      localStorage.removeItem('helpit_user_notifications');
      setStoredAlerts([]);
    } catch {}
    setServerAlerts([]);
    if (user?.id) {
      userAPI.clearNotifications().catch(() => {});
    }
    window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
  };

  // ── Location State (Default: Raipur, Chhattisgarh)
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(() => {
    try {
      const saved = localStorage.getItem('helpit_user_location');
      if (saved) return JSON.parse(saved);
    } catch { }
    return {
      name: 'Raipur, Chhattisgarh',
      lat: 21.2514,
      lng: 81.6296,
    };
  });
  const [tempLocationName, setTempLocationName] = useState('Raipur, Chhattisgarh');
  const [tempLat, setTempLat] = useState('21.2514');
  const [tempLng, setTempLng] = useState('81.6296');

  // Keep header location pill synchronized with post-login geolocation updates
  useEffect(() => {
    const syncLocationFromEvent = (e) => {
      const detail = e?.detail;
      if (!detail || detail.lat == null || detail.lng == null) return;
      const nextLoc = {
        name: detail.name || `Current Location (${Number(detail.lat).toFixed(4)}, ${Number(detail.lng).toFixed(4)})`,
        lat: Number(detail.lat),
        lng: Number(detail.lng),
      };
      setCurrentLocation(nextLoc);
    };
    window.addEventListener('helpit:location-changed', syncLocationFromEvent);
    return () => window.removeEventListener('helpit:location-changed', syncLocationFromEvent);
  }, []);

  const handleOpenLocationModal = () => {
    setTempLocationName(currentLocation.name);
    setTempLat(String(currentLocation.lat));
    setTempLng(String(currentLocation.lng));
    setLocationModalOpen(true);
  };

  const handleDetectGpsLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setTempLat(latitude.toFixed(4));
        setTempLng(longitude.toFixed(4));
        const resolvedName = await reverseGeocodeName(latitude, longitude);
        setTempLocationName(resolvedName);
        setDetectingGps(false);
      },
      (err) => {
        console.warn('GPS detection failed:', err);
        setDetectingGps(false);
        alert('Could not access GPS. Retaining default Raipur, Chhattisgarh.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSaveLocation = async () => {
    const updated = {
      name: tempLocationName.trim() || 'Raipur, Chhattisgarh',
      lat: Number(tempLat) || 21.2514,
      lng: Number(tempLng) || 81.6296,
    };
    setCurrentLocation(updated);
    try {
      localStorage.setItem('helpit_user_location', JSON.stringify(updated));
    } catch { }

    window.dispatchEvent(new CustomEvent('helpit:location-changed', { detail: updated }));

    if (onLocationChange) {
      onLocationChange(updated);
    }

    if (user?.id) {
      try {
        await userAPI.updateProfile({
          latitude: updated.lat,
          longitude: updated.lng,
        });
      } catch (e) {
        console.warn('Profile location sync warning:', e);
      }
    }

    setLocationModalOpen(false);
  };

  const isFeed = location.pathname === '/feed' || location.pathname === '/' || location.pathname === '/home';
  const isRescueView = isFeed && location.search.includes('view=rescue');
  const isProfile = location.pathname.startsWith('/profile');
  const isRadar = location.pathname.startsWith('/volunteer');
  const isAdminPage = location.pathname.startsWith('/admin');

  const actualUserRole = user?.role ? String(user.role).toUpperCase() : 'USER';
  const roleMeta = {
    admin: { label: 'ADMIN', badge: 'bg-red-100 text-red-700' },
    volunteer: { label: 'VOLUNTEER', badge: 'bg-amber-100 text-amber-800' },
    user: { label: 'USER', badge: 'bg-[#005F54]/10 text-[#005F54]' },
  }[String(user?.role || '').toLowerCase()] || { label: actualUserRole, badge: 'bg-[#005F54]/10 text-[#005F54]' };

  const categories = [
    { id: 'none', label: 'All Cases', icon: 'All' },
    { id: 'dog', label: 'Dogs', icon: 'Dog' },
    { id: 'cat', label: 'Cats', icon: 'Cat' },
    { id: 'cow', label: 'Cows', icon: 'Cow' },
    { id: 'bird', label: 'Birds', icon: 'Bird' },
    { id: 'other', label: 'Wildlife / Other', icon: 'Other' },
  ];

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
      onClick: () => setWalletOpen(true),
    },
    {
      id: 'notification',
      label: 'Notification',
      icon: Bell,
      active: false,
      badge: unreadAlertsCount > 0 ? unreadAlertsCount : null,
      onClick: handleOpenNotificationsModal,
    },
    {
      id: 'call-details',
      label: 'Call Details',
      icon: PhoneCall,
      active: false,
      onClick: () => setCallDetailsOpen(true),
    },
    {
      id: 'help',
      label: 'Help',
      icon: HelpCircle,
      active: false,
      onClick: () => setHelpOpen(true),
    },
    {
      id: 'logout',
      label: 'Logout',
      icon: LogOut,
      active: false,
      isDanger: true,
      onClick: () => {
        logout();
        navigate('/');
      },
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--paper)] flex gap-3.5 p-2.5 sm:p-3.5 antialiased text-[var(--ink)] font-sans">
      {/* ── Desktop Left Sidebar ─────────────────────────────────────────── */}
      <Sidebar
        user={user}
        onLogout={() => {
          logout();
          navigate('/');
        }}
        onOpenCallDetails={() => setCallDetailsOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenNotifications={handleOpenNotificationsModal}
        onOpenWallet={() => setWalletOpen(true)}
        onOpenFundedRescues={() => navigate('/funded-rescues')}
        onOpenSos={onOpenSos}
        unreadCount={unreadAlertsCount}
      />

      {/* ── Main Content Area ─────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 gap-3.5">

        {/* ── Top Header (Floating Pill Header) ───────────────────────── */}
        <header className="sticky top-2.5 z-30 rounded-[22px] sm:rounded-[26px] bg-[var(--white)] border border-[var(--border)] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shadow-[0_4px_20px_rgba(34,23,26,0.05)]">
          {/* Top Left Corner: Menu */}
          <div className="flex items-center">
            <button
              onClick={() => setMenuDrawerOpen(true)}
              className="w-9 h-9 rounded-full bg-[var(--white)] hover:bg-[var(--paper-deep)] text-[var(--ink)] flex items-center justify-center transition-colors border border-[var(--border)] cursor-pointer"
              aria-label="Toggle Navigation Menu"
              title="Menu"
            >
              <Menu className="w-4 h-4 text-[var(--ink)]" strokeWidth={1.5} />
            </button>
          </div>

          {/* Center: Location Pill (Default: Raipur, Chhattisgarh - Click to Edit Location) */}
          <div className="flex items-center justify-center">
            <button
              onClick={handleOpenLocationModal}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--white)] hover:bg-[var(--paper-deep)] border border-[var(--border)] transition-colors cursor-pointer max-w-[220px] sm:max-w-xs text-[var(--ink)]"
              title="Click to edit location"
            >
              <MapPin className="w-4 h-4 text-[var(--berry)] shrink-0" strokeWidth={1.5} />

              <div className="text-left min-w-0">
                <p className="text-xs font-medium text-[var(--ink)] truncate leading-tight">
                  {currentLocation.name || 'Raipur, Chhattisgarh'}
                </p>
              </div>

              <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0 ml-0.5" strokeWidth={1.5} />
            </button>
          </div>

          {/* Right: User Micro Avatar & Status */}
          <div className="flex items-center gap-2.5">
            <div
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2 cursor-pointer p-1 rounded-full hover:bg-[var(--paper-deep)] transition-colors"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden bg-[var(--plum)] border border-[var(--border)] shrink-0 relative flex items-center justify-center">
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

              <div className="hidden lg:block text-left pr-2 leading-tight">
                <p className="text-xs font-medium text-[var(--ink)] truncate max-w-[110px]">{user?.name || 'Citizen'}</p>
                <p className="text-[11px] text-[var(--ink-2)] capitalize">
                  {roleMeta.label}
                </p>
              </div>
            </div>

            {/* Quick Desktop SOS Button (Electric Lime CTA) */}
            {onOpenSos && (
              <button
                onClick={onOpenSos}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] text-xs font-medium active:scale-[0.98] transition-colors cursor-pointer"
                title="Raise Emergency SOS Alert"
              >
                <Siren className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>SOS Alert</span>
              </button>
            )}

            {/* Notifications Bell Icon Button */}
            <button
              onClick={handleOpenNotificationsModal}
              className="w-9 h-9 rounded-full bg-[var(--white)] hover:bg-[var(--paper-deep)] text-[var(--ink)] flex items-center justify-center transition-colors border border-[var(--border)] relative cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" strokeWidth={1.5} />
              {unreadAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[var(--berry)] text-white font-mono tabular-nums text-[10px] font-semibold rounded-full flex items-center justify-center ring-2 ring-[var(--white)]">
                  {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* ── Main Feed Body (Fernly Rounded Workspace Container) ──────── */}
        <main className="flex-1 w-full rounded-[22px] sm:rounded-[26px] bg-[var(--paper-deep)]/55 border border-[var(--border)] p-3 sm:p-6 pb-24 md:pb-8">
          <div className="max-w-5xl mx-auto w-full">
            {children}
          </div>
        </main>
      </div>

      {/* ── Slide-Over Navigation Menu Drawer (Top-Left Menu Triggered) ────── */}
      <div
        className={`fixed inset-0 z-50 flex transition-opacity duration-200 ${menuDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
      >
        {/* Backdrop */}
        <div
          onClick={() => setMenuDrawerOpen(false)}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        />

        {/* Drawer Panel */}
        <div
          className={`relative w-72 max-w-[85vw] bg-[var(--white)] h-full z-10 shadow-xl flex flex-col justify-between p-4 border-r border-[var(--border)] select-none overflow-y-auto transform transition-transform duration-200 ease-out ${menuDrawerOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
        >
          {/* Header & Nav Items */}
          <div>
            {/* Drawer Top Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
              <div
                onClick={() => {
                  navigate('/feed');
                  setMenuDrawerOpen(false);
                }}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-[var(--plum)] text-[var(--lime)] flex items-center justify-center">
                  <span className="text-sm font-semibold font-display">RP</span>
                </div>
                <div>
                  <p className="font-semibold text-[var(--ink)] text-sm tracking-tight font-display">
                    RescuePulse
                  </p>
                  <p className="text-xs text-[var(--ink-2)]">
                    Dispatch & Care
                  </p>
                </div>
              </div>

              <button
                onClick={() => setMenuDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-[var(--paper)] hover:bg-[var(--paper-deep)] text-[var(--ink)] flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* User Micro Profile Card */}
            <div
              onClick={() => {
                navigate('/profile');
                setMenuDrawerOpen(false);
              }}
              className="mt-4 p-2.5 rounded-2xl bg-[var(--paper)] hover:bg-[var(--paper-deep)] transition-colors cursor-pointer flex items-center gap-2.5 border border-[var(--border)]"
            >
              <div className="w-9 h-9 rounded-xl overflow-hidden bg-[var(--plum)] shrink-0 relative flex items-center justify-center">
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
                <p className="text-xs font-medium text-[var(--ink)] truncate">{user?.name || 'Citizen'}</p>
                <p className="text-[11px] text-[var(--ink-2)] capitalize truncate">
                  {roleMeta.label}
                </p>
              </div>
            </div>

            {/* Menu Items List */}
            <nav className="mt-5 space-y-1">
              {menuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      item.onClick();
                      setMenuDrawerOpen(false);
                    }}
                    className={`w-full h-9 flex items-center gap-3 px-3 rounded-full text-xs transition-colors text-left cursor-pointer ${item.isDanger
                      ? 'text-rose-700 hover:bg-rose-50 mt-2 font-medium'
                      : item.active
                        ? 'bg-[var(--ink)] text-[var(--white)] font-medium'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper)] font-medium'
                      }`}
                  >
                    <div className="relative shrink-0">
                      <Icon
                        className={`w-4 h-4 ${item.isDanger
                          ? 'text-rose-600'
                          : item.active
                            ? 'text-[var(--lime)]'
                            : 'text-[var(--ink-2)]'
                          }`}
                        strokeWidth={1.5}
                      />
                      {item.badge && (
                        <span className="absolute -top-1 -right-2 px-1 min-w-3.5 h-3.5 bg-[var(--berry)] text-white font-mono tabular-nums rounded-full text-[9px] font-semibold flex items-center justify-center">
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

          {/* Drawer Footer: Hotline Card */}
          <div className="pt-4 border-t border-[var(--border)]">
            <div className="p-3.5 rounded-2xl bg-[var(--plum)] text-[var(--plum-ink)] border border-[var(--border-plum)]">
              <p className="text-xs font-medium text-[var(--plum-ink)] flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-[var(--lime)]" strokeWidth={1.5} />
                24/7 Rescue Hotline
              </p>
              <p className="text-xs font-mono font-semibold tabular-nums text-[var(--plum-ink)] mt-1">1-800-PULSE (78573)</p>
              <a
                href="tel:1-800-78573"
                className="mt-2.5 block w-full text-center py-2 bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] rounded-full text-xs font-medium transition-colors"
              >
                Direct Call Dispatch
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* ── Mobile Bottom Navigation Bar (< md) ───────────────────────────── */}
      <BottomNav
        onOpenSos={onOpenSos}
        onOpenNotifications={handleOpenNotificationsModal}
        unreadCount={unreadAlertsCount}
      />

      {/* ── Edit Location Modal (Click Location to Open) ───────────────────── */}
      {locationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10 relative max-h-[92vh] overflow-y-auto">
            {/* Close Button */}
            <button
              onClick={() => setLocationModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-black/10 text-[#525252] hover:text-[#171717] flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-[#005F54]/10 text-[#005F54] flex items-center justify-center">
                <MapPin className="w-5 h-5 text-[#005F54]" strokeWidth={1.5} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#171717]">Edit Location</h3>
                <p className="text-xs text-[#525252]">Set active city & dispatch coordinates</p>
              </div>
            </div>

            {/* GPS Auto Detect Button */}
            <button
              onClick={handleDetectGpsLocation}
              disabled={detectingGps}
              className="w-full mb-4 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#005F54] text-xs font-semibold transition-colors border border-black/10 cursor-pointer active:scale-[0.98]"
            >
              <Navigation className={`w-4 h-4 ${detectingGps ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              <span>{detectingGps ? 'Detecting GPS Coordinates…' : 'Use Current Device GPS'}</span>
            </button>

            {/* Manual Location Name Input */}
            <div className="space-y-3 mb-4">
              <div>
                <label className="block text-xs font-medium text-[#171717] mb-1">
                  Location / Area Name
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={tempLocationName}
                    onChange={(e) => setTempLocationName(e.target.value)}
                    placeholder="e.g. Raipur, Chhattisgarh"
                    className="w-full text-xs font-medium px-3.5 py-2.5 pl-9 bg-white border border-black/12 text-[#171717] rounded-lg outline-none focus:ring-2 focus:ring-[#005F54]/20 focus:border-[#005F54]"
                  />
                  <MapPin className="w-4 h-4 text-[#D97706] absolute left-3 top-2.5" strokeWidth={1.5} />
                </div>
              </div>

              {/* Coordinates: Lat & Lng */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#525252] mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={tempLat}
                    onChange={(e) => setTempLat(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-white border border-black/12 text-[#171717] rounded-lg outline-none focus:border-[#005F54] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525252] mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={tempLng}
                    onChange={(e) => setTempLng(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-white border border-black/12 text-[#171717] rounded-lg outline-none focus:border-[#005F54] font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Quick Presets for Chhattisgarh */}
            <div className="mb-5">
              <p className="text-xs font-medium text-[#525252] mb-2">
                Quick Select Areas (Chhattisgarh)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {CG_PRESET_LOCATIONS.map((preset) => {
                  const isSelected = tempLocationName === preset.name;
                  return (
                    <button
                      key={preset.name}
                      onClick={() => {
                        setTempLocationName(preset.name);
                        setTempLat(String(preset.lat));
                        setTempLng(String(preset.lng));
                      }}
                      className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-colors flex flex-col justify-between cursor-pointer ${isSelected
                        ? 'bg-[#005F54] text-white border-[#005F54]'
                        : 'bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#171717] border-black/8'
                        }`}
                    >
                      <span className="truncate font-semibold">{preset.name}</span>
                      <span className={`text-[11px] mt-0.5 ${isSelected ? 'text-white/80' : 'text-[#737373]'}`}>
                        {preset.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Save & Confirm Button */}
            <button
              onClick={handleSaveLocation}
              className="w-full py-2.5 rounded-full bg-[var(--lime)] hover:bg-[var(--lime-hover)] active:scale-[0.98] text-[var(--ink)] font-medium text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" strokeWidth={1.5} />
              <span>Confirm Location</span>
            </button>
          </div>
        </div>
      )}

      {/* ── Dialog Modals (Call, Help, Notifications, Wallet) ─────────────── */}
      <CallDetailsModal isOpen={callDetailsOpen} onClose={() => setCallDetailsOpen(false)} />
      <HelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
      <NotificationsModal
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        alerts={combinedAlerts}
        onClear={handleClearNotifications}
      />
      <WalletModal
        isOpen={walletOpen}
        onClose={() => setWalletOpen(false)}
        user={user}
        onOpenDonate={() => navigate('/feed')}
      />
    </div>
  );
};
