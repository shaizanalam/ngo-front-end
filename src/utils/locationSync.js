import useAuthStore from '../store/authStore';
import { userAPI } from '../services/api';

const LOCATION_STORAGE_KEY = 'helpit_user_location';

export const formatCoordsLabel = (lat, lng) =>
  `Current Location (${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)})`;

/**
 * Reverse-geocode GPS coordinates to a readable area/city label,
 * with a short timeout and fallback to formatted coordinates.
 */
export async function reverseGeocodeName(lat, lng) {
  const fallback = formatCoordsLabel(lat, lng);
  if (typeof fetch !== 'function') return fallback;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=14`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return fallback;
    const data = await res.json();
    const addr = data?.address || {};
    const locality =
      addr.suburb ||
      addr.neighbourhood ||
      addr.village ||
      addr.town ||
      addr.city_district ||
      addr.city ||
      addr.county;
    const region = addr.city || addr.state_district || addr.state;
    if (locality && region && locality !== region) {
      return `${locality}, ${region}`;
    }
    return locality || region || fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

export function broadcastLocationChange(locationPayload) {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(locationPayload));
  } catch {}
  window.dispatchEvent(new CustomEvent('helpit:location-changed', { detail: locationPayload }));
}

/**
 * Seed localStorage and active listeners from the logged-in user's saved DB coordinates
 * so a new login never inherits stale localStorage coordinates from an earlier session.
 */
export function syncProfileLocationBaseline(profile) {
  const lat = Number(profile?.latitude);
  const lng = Number(profile?.longitude);
  if (
    profile?.latitude != null &&
    profile?.longitude != null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0)
  ) {
    broadcastLocationChange({
      name: formatCoordsLabel(lat, lng),
      lat,
      lng,
      source: 'profile',
    });
  } else {
    try {
      localStorage.removeItem(LOCATION_STORAGE_KEY);
    } catch {}
  }
}

/**
 * Detect fresh browser geolocation (maximumAge: 0) after every login,
 * persist latitude/longitude to the backend profile, update Zustand user state,
 * and broadcast the updated location to AppLayout, FeedPage, PostFeed, and Radar.
 */
export function detectAndSyncUserLocation() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(6));
        const longitude = Number(pos.coords.longitude.toFixed(6));

        const initialPayload = {
          name: formatCoordsLabel(latitude, longitude),
          lat: latitude,
          lng: longitude,
          source: 'gps',
          updatedAt: Date.now(),
        };
        broadcastLocationChange(initialPayload);
        useAuthStore.getState().updateUser({ latitude, longitude });

        try {
          await userAPI.updateProfile({ latitude, longitude });
        } catch (err) {
          console.warn('Could not save detected login location to profile:', err);
        }

        const resolvedName = await reverseGeocodeName(latitude, longitude);
        if (resolvedName && resolvedName !== initialPayload.name) {
          const namedPayload = {
            ...initialPayload,
            name: resolvedName,
          };
          broadcastLocationChange(namedPayload);
          resolve(namedPayload);
          return;
        }

        resolve(initialPayload);
      },
      (err) => {
        console.warn('Post-login location detection skipped or denied:', err?.message || err);
        resolve(null);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  });
}
