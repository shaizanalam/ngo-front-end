/**
 * useRescuePulse.js — Global Data Hook
 * 
 * Central custom hook that fetches & exposes all backend data needed across
 * pages. Uses request deduplication and caching to minimize API calls.
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { donationAPI, postAPI, rescueAPI } from '@/services/api'
import useAuthStore from '@/store/authStore'

// ─── Cache store (module-level, lives for the browser session) ───────────────
const CACHE = {}
const CACHE_TTL_MS = 60_000 // 1 minute

function isFresh(key) {
  const entry = CACHE[key]
  return entry && Date.now() - entry.ts < CACHE_TTL_MS
}

function setCache(key, data) {
  CACHE[key] = { data, ts: Date.now() }
}

function getCache(key) {
  return CACHE[key]?.data ?? null
}

export function invalidateCache(pattern) {
  Object.keys(CACHE).forEach((k) => {
    if (!pattern || k.includes(pattern)) delete CACHE[k]
  })
}

// ─── Main Hook ────────────────────────────────────────────────────────────────
export default function useRescuePulse() {
  const user = useAuthStore((s) => s.user)
  const role = user?.role || 'user'

  const [donationStats, setDonationStats]       = useState(null)
  const [monthlyExpenses, setMonthlyExpenses]   = useState([])
  const [leaderboard, setLeaderboard]           = useState([])
  const [dueDonors, setDueDonors]               = useState([])
  const [nearbyRequests, setNearbyRequests]     = useState([])
  const [loading, setLoading]                   = useState(false)
  const [error, setError]                       = useState(null)

  const locationRef = useRef({ lat: 28.6139, lon: 77.2090 })

  // Try to get real GPS coords
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          locationRef.current = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          }
        },
        () => {} // silence errors
      )
    }
  }, [])

  const fetchDonationStats = useCallback(async () => {
    const key = 'donation:stats'
    if (isFresh(key)) { setDonationStats(getCache(key)); return }
    try {
      const res = await donationAPI.getStats()
      if (res.data?.success) {
        setCache(key, res.data.data)
        setDonationStats(res.data.data)
      }
    } catch (e) {
      console.warn('[useRescuePulse] donation stats error', e)
    }
  }, [])

  const fetchMonthlyExpenses = useCallback(async () => {
    const key = 'donation:expenses:monthly'
    if (isFresh(key)) { setMonthlyExpenses(getCache(key)); return }
    try {
      const res = await donationAPI.getMonthlyExpenses()
      if (res.data?.success) {
        setCache(key, res.data.data)
        setMonthlyExpenses(res.data.data || [])
      }
    } catch (e) {
      console.warn('[useRescuePulse] monthly expenses error', e)
    }
  }, [])

  const fetchLeaderboard = useCallback(async () => {
    const key = 'donation:leaderboard'
    if (isFresh(key)) { setLeaderboard(getCache(key)); return }
    try {
      const res = await donationAPI.getLeaderboard({ limit: 10 })
      if (res.data?.success) {
        setCache(key, res.data.data?.donors || [])
        setLeaderboard(res.data.data?.donors || [])
      }
    } catch (e) {
      console.warn('[useRescuePulse] leaderboard error', e)
    }
  }, [])

  const fetchDueDonors = useCallback(async () => {
    if (role !== 'admin') return
    const key = 'donation:due-monthly'
    if (isFresh(key)) { setDueDonors(getCache(key)); return }
    try {
      const res = await donationAPI.getDueMonthly({ limit: 50 })
      if (res.data?.success) {
        setCache(key, res.data.data?.users || [])
        setDueDonors(res.data.data?.users || [])
      }
    } catch (e) {
      console.warn('[useRescuePulse] due donors error', e)
    }
  }, [role])

  const fetchNearbyRequests = useCallback(async (radius = 2000) => {
    const { lat, lon } = locationRef.current
    const key = `rescue:nearby:${radius}:${lat.toFixed(2)}:${lon.toFixed(2)}`
    if (isFresh(key)) { setNearbyRequests(getCache(key)); return }
    try {
      const res = await rescueAPI.getNearby(lat, lon, radius)
      if (res.data?.success) {
        const all = [
          ...(res.data.data?.within1km || []),
          ...(res.data.data?.within2km || []),
          ...(res.data.data?.beyond2km || []),
        ]
        setCache(key, all)
        setNearbyRequests(all)
      }
    } catch (e) {
      console.warn('[useRescuePulse] nearby requests error', e)
    }
  }, [])

  // Load data based on role
  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const promises = [fetchDonationStats(), fetchLeaderboard()]
      if (role === 'admin') {
        promises.push(fetchMonthlyExpenses(), fetchDueDonors())
      }
      if (role === 'volunteer' || role === 'admin') {
        promises.push(fetchNearbyRequests())
      }
      await Promise.allSettled(promises)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [role, fetchDonationStats, fetchLeaderboard, fetchMonthlyExpenses, fetchDueDonors, fetchNearbyRequests])

  useEffect(() => {
    if (user) loadAll()
  }, [user, loadAll])

  return {
    donationStats,
    monthlyExpenses,
    leaderboard,
    dueDonors,
    nearbyRequests,
    loading,
    error,
    refetch: loadAll,
    fetchNearbyRequests,
    location: locationRef,
  }
}

