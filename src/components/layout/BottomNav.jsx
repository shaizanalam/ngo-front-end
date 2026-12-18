import { useLocation, useNavigate } from 'react-router-dom';
import { Compass, Heart, Bell, User, Siren } from 'lucide-react';

/**
 * BottomNav — Mobile PWA Navigation (below md)
 * Liquid Glass pill bar in the thumb zone, matching RescuePulse DESIGN.md.
 */
export const BottomNav = ({ onOpenSos, onOpenNotifications, unreadCount = 0 }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const isFeed = location.pathname === '/feed' || location.pathname === '/' || location.pathname === '/home';
  const isProfile = location.pathname.startsWith('/profile');
  const isFunded = location.pathname === '/funded-rescues' || location.pathname === '/my-funded-rescues';

  return (
    <nav className="md:hidden rp-mobile-bar flex items-center justify-around">
      {/* 1. Feed / Home */}
      <button
        onClick={() => navigate('/feed')}
        className={`flex flex-col items-center justify-center py-1.5 px-3.5 rounded-full transition-colors active:scale-[0.98] cursor-pointer ${
          isFeed ? 'text-[var(--ink)] bg-[var(--paper-deep)] font-medium' : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
        }`}
        aria-label="Feed"
      >
        <Compass className="w-5 h-5" strokeWidth={1.6} />
      </button>

      {/* 2. My Funded Rescues */}
      <button
        onClick={() => navigate('/funded-rescues')}
        className={`flex flex-col items-center justify-center py-1.5 px-3.5 rounded-full transition-colors active:scale-[0.98] cursor-pointer ${
          isFunded ? 'text-[var(--berry)] bg-[var(--rose)] font-medium' : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
        }`}
        aria-label="My Funded Rescues"
        title="My Funded Rescues"
      >
        <Heart className={`w-5 h-5 ${isFunded ? 'fill-[var(--berry)] text-[var(--berry)]' : ''}`} strokeWidth={1.6} />
      </button>

      {/* 3. Center SOS Button (Electric Lime CTA) */}
      <button
        onClick={onOpenSos}
        className="w-11 h-11 rounded-full bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--ink)] flex items-center justify-center shadow-sm active:scale-[0.96] transition-transform cursor-pointer"
        aria-label="Raise Emergency SOS"
      >
        <Siren className="w-5 h-5" strokeWidth={1.75} />
      </button>

      {/* 4. Notifications */}
      <button
        onClick={onOpenNotifications}
        className="flex flex-col items-center justify-center py-1.5 px-3.5 rounded-full text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors active:scale-[0.98] relative cursor-pointer"
        aria-label="Notifications"
      >
        <div className="relative">
          <Bell className="w-5 h-5" strokeWidth={1.6} />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-[var(--berry)] text-white text-[10px] font-mono tabular-nums font-semibold rounded-full flex items-center justify-center ring-2 ring-[var(--white)]">
              {unreadCount}
            </span>
          )}
        </div>
      </button>

      {/* 5. Profile */}
      <button
        onClick={() => navigate('/profile')}
        className={`flex flex-col items-center justify-center py-1.5 px-3.5 rounded-full transition-colors active:scale-[0.98] cursor-pointer ${
          isProfile ? 'text-[var(--ink)] bg-[var(--paper-deep)] font-medium' : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
        }`}
        aria-label="Profile"
      >
        <User className="w-5 h-5" strokeWidth={1.6} />
      </button>
    </nav>
  );
};
