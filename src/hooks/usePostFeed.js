/**
 * usePostFeed.js — Paginated post feed hook
 * Covers: GET /v1/posts/feed/:animalType  &  GET /v1/posts/my-contributions
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { postAPI, commentAPI } from '@/services/api'

export default function usePostFeed(mode = 'feed', animalType = 'none') {
  const [posts, setPosts]           = useState([])
  const [loading, setLoading]       = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [page, setPage]             = useState(1)
  const [hasMore, setHasMore]       = useState(true)
  const [locationPrompt, setLocationPrompt] = useState(null)
  const locationRef = useRef({ lat: null, lng: null })

  // GPS
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          locationRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }
        },
        () => {}
      )
    }
  }, [])

  const fetchPage = useCallback(async (pg, append = false) => {
    if (pg === 1) setLoading(true)
    else setLoadingMore(true)

    try {
      let res
      if (mode === 'contributions') {
        res = await postAPI.getMyContributions({ page: pg, limit: 10 })
      } else {
        const params = { page: pg, limit: 10 }
        const { lat, lng } = locationRef.current
        if (lat && lng) {
          params.lat = lat
          params.lng = lng
        }
        res = await postAPI.getFeed(animalType, params)
        if (res.data?.location_prompt) setLocationPrompt(res.data.location_prompt)
        else setLocationPrompt(null)
      }

      if (res.data?.success) {
        const rawPosts = res.data.data?.posts || []
        const newPosts = rawPosts.map((p) => {
          const liked = Boolean(p.is_liked ?? p.liked_by_me)
          return {
            ...p,
            is_liked: liked,
            liked_by_me: liked,
            likes_count: Number(p.likes_count || 0),
          }
        })
        setPosts((prev) => append ? [...prev, ...newPosts] : newPosts)
        setHasMore(newPosts.length === 10)
      }
    } catch (e) {
      console.warn('[usePostFeed] fetch error', e)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [mode, animalType])

  // Reset and re-fetch when mode or animal type changes
  useEffect(() => {
    setPage(1)
    setHasMore(true)
    fetchPage(1, false)
  }, [fetchPage])

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) {
      const next = page + 1
      setPage(next)
      fetchPage(next, true)
    }
  }, [loadingMore, hasMore, page, fetchPage])

  // Optimistic like toggle
  const toggleLike = useCallback(async (postId) => {
    const target = posts.find((p) => p.id === postId)
    if (!target) return

    const prevLiked = Boolean(target.is_liked ?? target.liked_by_me)
    const prevCount = Number(target.likes_count || 0)
    const nextLiked = !prevLiked
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1))

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, is_liked: nextLiked, liked_by_me: nextLiked, likes_count: nextCount }
          : p
      )
    )
    try {
      const res = await postAPI.toggleLike(postId)
      const serverData = res?.data?.data || res?.data
      if (
        serverData &&
        typeof serverData === 'object' &&
        (serverData.is_liked !== undefined ||
          serverData.liked !== undefined ||
          serverData.liked_by_me !== undefined ||
          serverData.likes_count !== undefined)
      ) {
        const serverLiked = serverData.is_liked ?? serverData.liked ?? serverData.liked_by_me
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p
            const resolvedLiked =
              typeof serverLiked === 'boolean' ? serverLiked : Boolean(p.is_liked ?? p.liked_by_me)
            const resolvedCount =
              serverData.likes_count !== undefined ? Number(serverData.likes_count) : Number(p.likes_count || 0)
            return {
              ...p,
              is_liked: resolvedLiked,
              liked_by_me: resolvedLiked,
              likes_count: Math.max(0, resolvedCount),
            }
          })
        )
      }
    } catch (e) {
      console.warn('[usePostFeed] like error', e)
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, is_liked: prevLiked, liked_by_me: prevLiked, likes_count: prevCount }
            : p
        )
      )
    }
  }, [posts])

  // Optimistic delete
  const deletePost = useCallback(async (postId) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId))
    try { await postAPI.deletePost(postId) }
    catch (e) { console.warn('[usePostFeed] delete error', e) }
  }, [])

  // Add comment optimistically, return comment
  const addComment = useCallback(async (postId, content) => {
    const tempId = `temp-${Date.now()}`
    setPosts((prev) =>
      prev.map((p) => p.id !== postId ? p : { ...p, comments_count: (p.comments_count || 0) + 1 })
    )
    try {
      const res = await commentAPI.add('post', postId, content)
      return res.data?.data || { id: tempId, content, created_at: new Date().toISOString() }
    } catch (e) {
      console.warn('[usePostFeed] comment error', e)
      return null
    }
  }, [])

  return {
    posts,
    loading,
    loadingMore,
    hasMore,
    locationPrompt,
    loadMore,
    toggleLike,
    deletePost,
    addComment,
    refetch: () => fetchPage(1, false),
  }
}

