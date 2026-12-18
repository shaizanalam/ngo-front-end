import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

/**
 * Zustand Auth Store — RescuePulse
 *
 * Persists authentication state to localStorage so the user stays
 * logged in across hard refreshes without an extra API call.
 *
 * Shape of `user`:
 *   { id, name, email, role: 'admin' | 'volunteer' | 'user', avatar? }
 */
const useAuthStore = create(
  persist(
    (set, get) => ({
      // ─── State ───────────────────────────────────────────────────────────
      user: null,
      token: null,
      isAuthenticated: false,

      // ─── Actions ─────────────────────────────────────────────────────────

      /**
       * Called after a successful /auth/login or /auth/register response.
       * @param {Object} userData  - The user object returned by the API.
       * @param {string} accessToken - The JWT access token.
       */
      login: (userData, accessToken) => {
        set({
          user: userData,
          token: accessToken,
          isAuthenticated: true,
        });
      },

      /**
       * Clears all auth state and removes the persisted storage key.
       * Call this on explicit logout OR when the backend returns 401.
       */
      logout: () => {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
        // Also nuke the persisted keys so stale data never survives across users
        useAuthStore.persist.clearStorage();
        try {
          localStorage.removeItem('helpit_user_location');
        } catch {}
      },

      /**
       * Merge partial updates into the user object (e.g. after profile edit).
       * @param {Partial<Object>} userData - Fields to update on the user object.
       */
      updateUser: (userData) => {
        const current = get().user;
        if (!current) return;
        set({ user: { ...current, ...userData } });
      },
    }),
    {
      name: 'rescuepulse-auth',          // localStorage key
      storage: createJSONStorage(() => localStorage),
      // Only persist the essential fields — never store sensitive computed data
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

export default useAuthStore;

