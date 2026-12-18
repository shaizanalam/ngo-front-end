import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, PawPrint } from '@phosphor-icons/react';
import useAuthStore from '../store/authStore';

const LINKS = [
  { label: 'How to help', href: '#help' },
  { label: 'Rescue steps', href: '#process' },
  { label: 'Ledger', href: '#ledger' },
  { label: 'Programs', href: '#programs' },
  { label: 'FAQ', href: '#faq' },
];

export function Navbar({ onOpenSos }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();

  const handleNavSelect = (href) => {
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
      return;
    }
    document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSosClick = () => {
    if (onOpenSos) {
      onOpenSos();
    } else if (isAuthenticated) {
      navigate('/feed?sos=1');
    } else {
      navigate('/login');
    }
  };

  return (
    <header className="rp-nav flex items-center justify-between gap-4">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink)] min-h-[44px] focus-visible:outline-2 focus-visible:outline-[var(--ink)] rounded-full"
      >
        <PawPrint size={16} weight="regular" className="text-[var(--ink-2)]" />
        <span>RescuePulse</span>
      </Link>

      <nav
        aria-label="Primary navigation"
        className="hidden lg:flex items-center gap-6 text-[13px] font-normal text-[var(--ink-2)]"
      >
        {LINKS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            onClick={(e) => {
              e.preventDefault();
              handleNavSelect(item.href);
            }}
            className="hover:text-[var(--ink)] transition-colors py-2"
          >
            {item.label}
          </a>
        ))}
      </nav>

      <div className="flex items-center gap-2">
        <Link
          to={isAuthenticated ? '/feed' : '/login'}
          className="hidden sm:inline-flex items-center min-h-[44px] px-3 text-[13px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors"
        >
          {isAuthenticated ? 'Open Feed' : 'Log in'}
        </Link>
        <button
          type="button"
          onClick={handleSosClick}
          className="rp-btn lime"
        >
          <span>Report SOS</span>
          <span className="rp-btn-ic">
            <ArrowRight size={14} weight="regular" />
          </span>
        </button>
      </div>
    </header>
  );
}
