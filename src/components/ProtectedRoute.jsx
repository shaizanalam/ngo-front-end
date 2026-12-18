import { Navigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import NGOLandingPage from './LandingPage';

/**
 * ProtectedRoute — RescuePulse
 *
 * Wraps any route that requires authentication and/or specific roles.
 *
 * Usage:
 *   <ProtectedRoute allowedRoles={['admin']}>
 *     <AdminDashboard />
 *   </ProtectedRoute>
 *
 * Flow:
 *   1. Not authenticated  → render <NGOLandingPage /> in-place with Log In / Sign Up in the navbar
 *   2. Authenticated but wrong role → redirect to /unauthorized
 *   3. All checks pass → render children
 *
 * @param {React.ReactNode} children    - The page component to render.
 * @param {string[]}        allowedRoles - Roles that may access this route.
 *                                        Pass an empty array [] to allow any
 *                                        authenticated user regardless of role.
 */
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { user, isAuthenticated } = useAuthStore();

  // ── Guard 1: not logged in → show full landing page with auth CTAs ────────
  if (!isAuthenticated || !user) {
    return <NGOLandingPage />;
  }

  // ── Guard 2: role check (skip if allowedRoles is empty) ──────────────────
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  // ── All clear ────────────────────────────────────────────────────────────
  return children;
};

export default ProtectedRoute;

