import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Heart,
  MessageCircle,
  Share2,
  Receipt,
  CheckCircle2,
  IndianRupee,
  Send,
  X,
  FileText,
  Clock,
  ChevronDown,
  ChevronUp,
  Layers,
  Pencil,
  Trash2,
  Check,
  Loader2,
  Users,
  Wallet,
  ShieldCheck,
  ExternalLink,
  MapPin,
  Navigation,
  Ambulance,
  ArrowRight,
  Phone,
  Maximize2,
} from 'lucide-react';
import { postAPI, commentAPI, rescueAPI } from '../../services/api';
import {
  resolveMediaUrl,
  extractMediaItems,
  extractBillItems,
  extractTaggedDonors,
  getAnimalFallbackImage,
  getRescueThumbnail,
} from '../../utils/mediaUrl';
import { InstagramMediaGallery } from './InstagramMediaGallery';
import { CaseUpdatesTimeline } from './CaseUpdatesTimeline';
import { ImageLightbox } from './ImageLightbox';
import { EditCaseModal } from '../admin/EditCaseModal';

const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const fmtDate = (d) => {
  if (!d) return 'Recent';
  const date = new Date(d);
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
};

// Distance calculation helper (Haversine formula in meters)
const getDistanceMeters = (lat1, lon1, lat2, lon2) => {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371e3;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

// Distance formatter
const formatDistance = (meters) => {
  if (meters == null || meters >= 900000) return 'Nearby';
  if (meters < 1000) return `${Math.round(meters)} m away`;
  return `${(meters / 1000).toFixed(1)} km away`;
};

/**
 * Normalizes raw comment API data into a guaranteed Array
 */
const normalizeCommentsList = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.comments)) return raw.comments;
    if (Array.isArray(raw.data?.comments)) return raw.data.comments;
    if (Array.isArray(raw.data)) return raw.data;
  }
  return [];
};

/**
 * PostFeed — Clean, Focused Recent Posts Feed
 * Icon-driven, minimal text, no extra banners or widgets.
 */
export const PostFeed = ({
  user,
  selectedCategory = 'none',
  onSelectCategory,
  onOpenDonate,
  initialMode = 'community',
  hideModeBar = false,
  refreshTrigger,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const isStaffResponder = ['admin', 'volunteer'].includes(String(user?.role || '').toLowerCase());
  const canViewContact = isStaffResponder;
  const canAcceptRescue = isStaffResponder;
  const [feedMode, setFeedMode] = useState(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const view = sp.get('view');
      if (view === 'funded') return 'funded';
      if (view === 'rescue') return 'rescue';
    } catch { }
    return initialMode;
  });

  // Keep feedMode synchronized when navigating via Sidebar (?view=rescue or /feed)
  useEffect(() => {
    if (hideModeBar) return;
    const sp = new URLSearchParams(location.search);
    const view = sp.get('view');
    if (view === 'rescue') setFeedMode('rescue');
    else if (view === 'funded') setFeedMode('funded');
    else if (location.pathname === '/feed' || location.pathname === '/home') setFeedMode('community');
  }, [location.pathname, location.search, hideModeBar]);

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  // ── Pending Rescue Requests State
  const [rescueRequests, setRescueRequests] = useState([]);
  const [loadingRescues, setLoadingRescues] = useState(false);
  const [rescueError, setRescueError] = useState('');
  const [rescueRadius, setRescueRadius] = useState(5000); // 1000 | 2000 | 5000
  const [userLocation, setUserLocation] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('helpit_user_location') || 'null');
      const sLat = Number(saved?.lat);
      const sLng = Number(saved?.lng);
      if (Number.isFinite(sLat) && Number.isFinite(sLng) && (sLat !== 0 || sLng !== 0)) {
        return { lat: sLat, lng: sLng };
      }
    } catch { }
    const uLat = Number(user?.latitude);
    const uLng = Number(user?.longitude);
    if (user?.latitude != null && user?.longitude != null && Number.isFinite(uLat) && Number.isFinite(uLng)) {
      return { lat: uLat, lng: uLng };
    }
    return { lat: 21.2514, lng: 81.6296 };
  });
  const [acceptingId, setAcceptingId] = useState(null);

  const [activeCommentsPostId, setActiveCommentsPostId] = useState(null);
  const [commentsMap, setCommentsMap] = useState({});
  const [loadingCommentsPostId, setLoadingCommentsPostId] = useState(null);
  const [commentInput, setCommentInput] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editCommentContent, setEditCommentContent] = useState('');
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState(null);
  const [expandedBills, setExpandedBills] = useState({});
  const [expandedDonorsMap, setExpandedDonorsMap] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [editingCase, setEditingCase] = useState(null);
  const [rescueLightbox, setRescueLightbox] = useState(null);

  // ── Sync location only when user explicitly updates location in header/modal
  useEffect(() => {
    const handleLocationChanged = (e) => {
      const nextLat = Number(e.detail?.lat);
      const nextLng = Number(e.detail?.lng);
      if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
        setUserLocation({ lat: nextLat, lng: nextLng });
      }
    };
    window.addEventListener('helpit:location-changed', handleLocationChanged);
    return () => window.removeEventListener('helpit:location-changed', handleLocationChanged);
  }, []);

  // ── Fetch Pending Rescue Requests sorted by location in ascending order
  const fetchRescueRequests = useCallback(async () => {
    setLoadingRescues(true);
    setRescueError('');
    try {
      const res = await rescueAPI.getNearby(userLocation.lat, userLocation.lng, rescueRadius);

      const resData = res.data?.data;
      let rawList = [];
      if (Array.isArray(resData)) {
        rawList = resData;
      } else if (resData && typeof resData === 'object') {
        if (Array.isArray(resData.requests)) {
          rawList = resData.requests;
        } else {
          rawList = [
            ...(resData.within1km || []),
            ...(resData.within2km || []),
            ...(resData.beyond2km || []),
          ];
        }
      }

      // Filter: only active pending / in-progress rescue requests
      const pendingList = rawList.filter((r) => {
        const s = String(r.status || 'pending').toLowerCase();
        return s === 'pending' || s === 'in-progress' || (s !== 'resolved' && s !== 'cancelled' && s !== 'fake');
      });

      // Calculate distance if missing, and sort strictly by location in ascending order (closest first)
      const listWithDistance = pendingList.map((r) => {
        let dist = r.distance_meters != null ? Number(r.distance_meters) : null;
        const reqLon = r.geo?.coordinates?.[0] ?? r.longitude ?? r.lng;
        const reqLat = r.geo?.coordinates?.[1] ?? r.latitude ?? r.lat;

        if (dist == null && reqLat != null && reqLon != null) {
          dist = getDistanceMeters(userLocation.lat, userLocation.lng, Number(reqLat), Number(reqLon));
        }

        return {
          ...r,
          reqLat,
          reqLon,
          distance_meters: dist != null ? dist : 999999,
        };
      });

      // Sort by location in ascending order
      listWithDistance.sort((a, b) => a.distance_meters - b.distance_meters);

      setRescueRequests(listWithDistance);
    } catch (err) {
      console.warn('Could not load nearby rescue requests:', err);
      setRescueError(err.response?.data?.message || 'Could not load rescue requests right now.');
    } finally {
      setLoadingRescues(false);
    }
  }, [userLocation.lat, userLocation.lng, rescueRadius]);

  // Initial fetch and trigger updates for rescue requests
  useEffect(() => {
    fetchRescueRequests();
  }, [fetchRescueRequests, refreshTrigger]);

  // Realtime cross-component sync for newly raised rescues and accepted missions
  useEffect(() => {
    const handleRescueEvent = () => {
      fetchRescueRequests();
    };
    const handleAcceptedEvent = (e) => {
      const acceptedId = e.detail?.requestId;
      if (acceptedId) {
        setRescueRequests((prev) =>
          prev.map((r) =>
            r.id === acceptedId ? { ...r, status: 'in-progress' } : r
          )
        );
      }
      fetchRescueRequests();
    };

    const handleResolvedEvent = (e) => {
      const resolvedId = e.detail?.requestId;
      if (resolvedId) {
        setRescueRequests((prev) =>
          prev.map((r) =>
            r.id === resolvedId ? { ...r, status: 'resolved' } : r
          )
        );
      }
      fetchRescueRequests();
    };

    window.addEventListener('helpit:rescue-raised', handleRescueEvent);
    window.addEventListener('helpit:rescue-accepted', handleAcceptedEvent);
    window.addEventListener('helpit:rescue-resolved', handleResolvedEvent);
    return () => {
      window.removeEventListener('helpit:rescue-raised', handleRescueEvent);
      window.removeEventListener('helpit:rescue-accepted', handleAcceptedEvent);
      window.removeEventListener('helpit:rescue-resolved', handleResolvedEvent);
    };
  }, [fetchRescueRequests]);

  // ── Handle Accept Rescue Request
  const handleAcceptRescue = async (requestId) => {
    if (!canAcceptRescue) return;
    setAcceptingId(requestId);
    try {
      await rescueAPI.accept(requestId);
      setRescueRequests((prev) =>
        prev.map((r) =>
          r.id === requestId ? { ...r, status: 'in-progress', accepted_by_me: true } : r
        )
      );
      alert('Rescue case accepted. The reporter has been notified that you are on the way.');
    } catch (err) {
      if (err.response?.status === 409) {
        setRescueRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, status: 'in-progress' } : r
          )
        );
        alert(err.response?.data?.message || 'This rescue request was already accepted by another responder.');
      } else {
        alert(err.response?.data?.message || 'Could not accept rescue request. Please try again.');
      }
    } finally {
      setAcceptingId(null);
    }
  };

  // ── Displayed rescue requests (Ascending location order)
  const displayedRescueRequests = useMemo(() => {
    return rescueRequests;
  }, [rescueRequests]);

  const pendingRescueCount = rescueRequests.filter(
    (r) => String(r.status || 'pending').toLowerCase() === 'pending'
  ).length;
  const activeRescueCount = rescueRequests.length;

  // ── Fetch Real Posts from backend
  const fetchPosts = useCallback(async () => {
    if (feedMode === 'rescue') return;
    setLoading(true);
    try {
      const normalizePost = (p) => {
        const liked = Boolean(p.is_liked ?? p.liked_by_me);
        return {
          ...p,
          is_liked: liked,
          liked_by_me: liked,
          likes_count: Number(p.likes_count || 0),
        };
      };

      if (feedMode === 'funded') {
        const res = await postAPI.getMyContributions({ page: 1, limit: 20 });
        const fetched = res.data?.data?.posts || res.data?.posts || [];
        setPosts(Array.isArray(fetched) ? fetched.map(normalizePost) : []);
      } else {
        const res = await postAPI.getFeed('none', {
          page: 1,
          limit: 20,
          lat: user?.latitude,
          lng: user?.longitude,
        });
        const fetched = res.data?.data?.posts || res.data?.posts || [];
        setPosts(Array.isArray(fetched) ? fetched.map(normalizePost) : []);
      }
    } catch (err) {
      console.warn('Feed fetch error:', err);
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [feedMode, user]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts, refreshTrigger]);

  useEffect(() => {
    const handleRefreshPosts = () => {
      fetchPosts();
    };
    window.addEventListener('helpit:post-created', handleRefreshPosts);
    window.addEventListener('helpit:post-updated', handleRefreshPosts);
    window.addEventListener('helpit:rescue-resolved', handleRefreshPosts);
    return () => {
      window.removeEventListener('helpit:post-created', handleRefreshPosts);
      window.removeEventListener('helpit:post-updated', handleRefreshPosts);
      window.removeEventListener('helpit:rescue-resolved', handleRefreshPosts);
    };
  }, [fetchPosts]);

  // ── Unified Profile Navigation for any user (Author, Commenter, Donor, Reporter)
  const navigateToUserProfile = ({ userId, name, avatar, role = null, post = null, amount_used = 0 }) => {
    if (!userId && !name) return;
    const currentUserId = user?.id || user?.user_id;

    // Check if this is the currently authenticated user
    const isMe = Boolean(
      (userId && currentUserId && String(userId) === String(currentUserId)) ||
      (!userId && name && user?.name && name.trim().toLowerCase() === user.name.trim().toLowerCase())
    );

    if (isMe) {
      navigate('/profile');
      return;
    }

    if (!isAdmin) return;

    const targetId = userId || name;
    navigate(`/profile/${targetId}`, {
      state: {
        donor: {
          name: name || 'Animal Supporter',
          userId: targetId,
          avatar: avatar || null,
          role: role || null,
          amount_used,
        },
        post,
      },
    });
  };

  // ── Navigate to donor profile
  const handleDonorClick = (donor, post = null) => {
    if (!donor) return;
    const donorId = donor.userId || donor.user_id || donor.id;
    const donorName = donor.name || 'Anonymous Donor';
    if (donor.isReserve && !donorId) return;

    navigateToUserProfile({
      userId: donorId,
      name: donorName,
      avatar: donor.avatar || donor.profile_picture || null,
      role: donor.role || null,
      amount_used: donor.amount || donor.amount_used || 0,
      post,
    });
  };

  // ── Navigate to author profile
  const handleAuthorClick = (post) => {
    if (!post) return;
    const authorId = post.author_id || post.user_id || post.creator_id || post.author?.id;
    const authorName = post.author_name || 'Rescue Unit';

    navigateToUserProfile({
      userId: authorId || authorName,
      name: authorName,
      avatar: post.author_avatar,
      role: post.author_role || null,
      post,
    });
  };

  // ── Navigate to commenter profile
  const handleCommenterClick = (comment) => {
    if (!comment) return;
    navigateToUserProfile({
      userId: comment.user_id || comment.userId,
      name: comment.user_name || comment.name || 'Supporter',
      avatar: comment.user_avatar || comment.avatar,
      role: comment.user_role || comment.role,
    });
  };

  // ── Navigate to reporter profile
  const handleReporterClick = (rescue) => {
    if (!rescue) return;
    navigateToUserProfile({
      userId: rescue.creator_id || rescue.reporter_id || rescue.user_id,
      name: rescue.creator_name || rescue.reporter_name || rescue.user_name || 'Citizen Reporter',
      avatar: rescue.reporter_avatar || rescue.user_avatar,
      role: rescue.reporter_role || rescue.role,
    });
  };

  // ── Like toggle action
  const handleLikeToggle = async (postId) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;

    const prevLiked = Boolean(targetPost.is_liked ?? targetPost.liked_by_me);
    const prevCount = Number(targetPost.likes_count || 0);
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
            ...p,
            is_liked: nextLiked,
            liked_by_me: nextLiked,
            likes_count: nextCount,
          }
          : p
      )
    );

    try {
      const res = await postAPI.toggleLike(postId);
      const serverData = res?.data?.data || res?.data;
      if (
        serverData &&
        typeof serverData === 'object' &&
        (serverData.is_liked !== undefined ||
          serverData.liked !== undefined ||
          serverData.liked_by_me !== undefined ||
          serverData.likes_count !== undefined)
      ) {
        const serverLiked = serverData.is_liked ?? serverData.liked ?? serverData.liked_by_me;
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p;
            const resolvedLiked =
              typeof serverLiked === 'boolean' ? serverLiked : Boolean(p.is_liked ?? p.liked_by_me);
            const resolvedCount =
              serverData.likes_count !== undefined ? Number(serverData.likes_count) : Number(p.likes_count || 0);
            return {
              ...p,
              is_liked: resolvedLiked,
              liked_by_me: resolvedLiked,
              likes_count: Math.max(0, resolvedCount),
            };
          })
        );
      }
    } catch (err) {
      console.warn('Like failed on server:', err);
      // Revert optimistic update if backend request fails
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
              ...p,
              is_liked: prevLiked,
              liked_by_me: prevLiked,
              likes_count: prevCount,
            }
            : p
        )
      );
    }
  };

  // ── Comments toggle
  const handleToggleComments = async (postId) => {
    if (activeCommentsPostId === postId) {
      setActiveCommentsPostId(null);
      setEditingCommentId(null);
      return;
    }
    setActiveCommentsPostId(postId);
    setEditingCommentId(null);

    if (!commentsMap[postId]) {
      const targetPost = posts.find((p) => p.id === postId);
      const isResolution = targetPost?.source_type === 'rescue_resolution' && targetPost?.request_id;
      const entityType = isResolution ? 'request' : 'post';
      const entityId = isResolution ? targetPost.request_id : postId;

      setLoadingCommentsPostId(postId);
      try {
        const res = await commentAPI.getAll(entityType, entityId);
        // Fastify backend returns { success: true, message: "...", data: { total_comments: N, comments: [...] } }
        const raw = res.data?.data?.comments || res.data?.comments || res.data?.data || [];
        const list = normalizeCommentsList(raw);
        setCommentsMap((prev) => ({ ...prev, [postId]: list }));
      } catch (err) {
        console.warn('Failed to fetch comments for post:', postId, err);
        setCommentsMap((prev) => ({ ...prev, [postId]: [] }));
      } finally {
        setLoadingCommentsPostId(null);
      }
    }
  };

  // ── Add comment
  const handleAddComment = async (postId) => {
    if (!commentInput.trim()) return;
    setSubmittingComment(true);
    const text = commentInput.trim();
    const targetPost = posts.find((p) => p.id === postId);
    const isResolution = targetPost?.source_type === 'rescue_resolution' && targetPost?.request_id;
    const entityType = isResolution ? 'request' : 'post';
    const entityId = isResolution ? targetPost.request_id : postId;

    try {
      const res = await commentAPI.add(entityType, entityId, text);
      const serverData = res.data?.data || res.data?.comment || {};
      const newComment = {
        comment_id: serverData.id || serverData.comment_id || `c-${Date.now()}`,
        id: serverData.id || serverData.comment_id || `c-${Date.now()}`,
        content: serverData.content || text,
        user_id: user?.id,
        user_name: user?.name || 'Supporter',
        user_avatar: user?.profile_picture || user?.avatar || user?.profilePicture || null,
        created_at: serverData.created_at || new Date().toISOString(),
        updated_at: null,
      };

      setCommentsMap((prev) => {
        const currentList = normalizeCommentsList(prev[postId]);
        return {
          ...prev,
          [postId]: [...currentList, newComment],
        };
      });

      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments_count: (p.comments_count || 0) + 1 } : p))
      );

      setCommentInput('');
    } catch (err) {
      console.warn('Add comment failed:', err);
      alert(err.response?.data?.message || 'Could not post comment. Please try again.');
    } finally {
      setSubmittingComment(false);
    }
  };

  // ── Edit comment
  const handleEditComment = async (postId, commentId) => {
    if (!editCommentContent.trim()) return;
    setSubmittingEdit(true);
    const text = editCommentContent.trim();

    try {
      await commentAPI.edit(commentId, text);
      setCommentsMap((prev) => {
        const currentList = normalizeCommentsList(prev[postId]);
        return {
          ...prev,
          [postId]: currentList.map((c) => {
            const cid = c.comment_id || c.id;
            if (cid === commentId) {
              return {
                ...c,
                content: text,
                updated_at: new Date().toISOString(),
              };
            }
            return c;
          }),
        };
      });
      setEditingCommentId(null);
      setEditCommentContent('');
    } catch (err) {
      console.error('Edit comment failed:', err);
      alert(err.response?.data?.message || 'Could not update comment. Please try again.');
    } finally {
      setSubmittingEdit(false);
    }
  };

  // ── Delete comment
  const handleDeleteComment = async (postId, commentId) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) return;
    setDeletingCommentId(commentId);

    try {
      await commentAPI.delete(commentId);
      setCommentsMap((prev) => {
        const currentList = normalizeCommentsList(prev[postId]);
        return {
          ...prev,
          [postId]: currentList.filter((c) => (c.comment_id || c.id) !== commentId),
        };
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments_count: Math.max(0, (p.comments_count || 1) - 1) } : p
        )
      );
    } catch (err) {
      console.error('Delete comment failed:', err);
      alert(err.response?.data?.message || 'Could not delete comment. Please try again.');
    } finally {
      setDeletingCommentId(null);
    }
  };

  // ── Share action
  const handleShare = (postId, title) => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: title || 'RescuePulse Case', url }).catch(() => { });
    } else {
      navigator.clipboard?.writeText(url);
      setCopiedId(postId);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  return (
    <div className="space-y-4">
      {/* ── 1. Top Mode Switch Bar (Community Stories / Rescue Requests) ── */}
      {!hideModeBar && (
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-black/8 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Button: Community Stories */}
            <button
              type="button"
              onClick={() => setFeedMode('community')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${feedMode === 'community'
                ? 'bg-[#22171a] text-white'
                : 'bg-[#FAFAFA] text-[#525252] border border-black/10 hover:bg-[#F4F4F5] hover:text-[#171717]'
                }`}
            >
              <span>Community Stories</span>
            </button>

            {/* THE BUTTON TO SEE RESCUE REQUESTS */}
            <button
              type="button"
              onClick={() => {
                setFeedMode('rescue');
                fetchRescueRequests();
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 relative ${feedMode === 'rescue'
                ? 'bg-[#9e4760] text-white'
                : 'bg-[#FAFAFA] text-[#171717] border border-black/10 hover:bg-[#F4F4F5]'
                }`}
            >
              <span className={`inline-flex rounded-full h-2 w-2 ${feedMode === 'rescue' ? 'bg-white' : 'bg-[#9e4760]'}`} />
              <span>Rescue Requests</span>
              {activeRescueCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-semibold ${feedMode === 'rescue' ? 'bg-white/20 text-white' : 'bg-[#9e4760] text-white'
                    }`}
                >
                  {activeRescueCount}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ── Quick Access Banner for Active Rescue Requests when on Community Stories ── */}
      {feedMode === 'community' && activeRescueCount > 0 && (
        <div
          onClick={() => {
            setFeedMode('rescue');
            fetchRescueRequests();
          }}
          className="p-3.5 rounded-2xl bg-white border border-black/10 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#FAFAFA] transition-colors group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#9e4760] text-white flex items-center justify-center font-mono font-semibold text-xs shrink-0">
              SOS
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#171717] truncate">
                {pendingRescueCount > 0
                  ? `${pendingRescueCount} Pending Rescue ${pendingRescueCount === 1 ? 'Request' : 'Requests'} Nearby`
                  : `${activeRescueCount} Active Rescue ${activeRescueCount === 1 ? 'Request' : 'Requests'} Nearby`}
              </p>
              <p className="text-xs text-[#525252] truncate">
                Sorted nearest first (<span className="font-mono tabular-nums">{formatDistance(rescueRequests[0]?.distance_meters)}</span>) · Tap to view rescue cases
              </p>
            </div>
          </div>
          <button
            type="button"
            className="px-3 py-1.5 rounded-lg bg-[#9e4760] text-white text-xs font-semibold shrink-0 hover:bg-[#85384f] transition-colors flex items-center gap-1 cursor-pointer"
          >
            <span>See Requests</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* ── 2. Pending Rescue Requests View (Sorted by Location Ascending) ── */}
      {feedMode === 'rescue' ? (
        <div className="space-y-4">
          {/* Subheader: Location Ascending Indicator & Radius Selector */}
          <div className="bg-white rounded-2xl p-4 border border-black/8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#22171a] text-white flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                  <span>Pending Rescues Sorted by Location</span>
                  <span className="text-[11px] bg-[#22171a]/8 text-[#22171a] px-2 py-0.5 rounded-md font-medium border border-[#22171a]/15">
                    Nearest first ↗
                  </span>
                </h4>
                <p className="text-xs text-[#525252] mt-0.5">
                  {rescueRadius >= 5000
                    ? 'Showing all active rescue requests sorted nearest first'
                    : `Showing rescue cases within ${rescueRadius / 1000} km (nearest first)`}
                </p>
              </div>
            </div>

            {/* Radius Filter Pills */}
            <div className="flex items-center gap-1 text-xs font-medium bg-[#FAFAFA] p-1 rounded-lg border border-black/8 shrink-0">
              <span className="text-xs text-[#525252] px-1.5">Radius:</span>
              {[
                { r: 1000, label: '1 km' },
                { r: 2000, label: '2 km' },
                { r: 5000, label: '5 km (All)' },
              ].map((pill) => (
                <button
                  key={pill.r}
                  type="button"
                  onClick={() => setRescueRadius(pill.r)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${rescueRadius === pill.r
                    ? 'bg-[#22171a] text-white'
                    : 'text-[#525252] hover:text-[#171717]'
                    }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* Rescue Requests Stream */}
          {loadingRescues ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-black/8">
              <div className="w-7 h-7 border-2 border-[#22171a] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs font-medium text-[#525252]">
                Scanning location grid & loading nearby rescue requests…
              </p>
            </div>
          ) : rescueError ? (
            <div className="bg-white rounded-2xl p-10 text-center border border-rose-200 space-y-3">
              <h3 className="text-sm font-semibold text-rose-700">{rescueError}</h3>
              <button
                type="button"
                onClick={fetchRescueRequests}
                className="px-4 py-2 bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Retry Loading Rescues
              </button>
            </div>
          ) : displayedRescueRequests.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-dashed border-black/15 space-y-3">
              <h3 className="text-base font-semibold text-[#171717]">
                No pending rescue requests within {rescueRadius / 1000} km
              </h3>
              <p className="text-xs text-[#525252] max-w-sm mx-auto">
                No open requests in this radius right now. Expand to 5 km or send a new SOS alert if you spot an injured animal.
              </p>
              {rescueRadius < 5000 && (
                <button
                  type="button"
                  onClick={() => setRescueRadius(5000)}
                  className="px-4 py-2 bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Expand Radius to 5 km →
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {displayedRescueRequests.map((r, index) => {
                const urgencyColor = {
                  critical: 'bg-rose-50 text-rose-700 border-rose-200',
                  high: 'bg-amber-50 text-amber-800 border-amber-200',
                  medium: 'bg-yellow-50 text-yellow-800 border-yellow-200',
                  low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                }[String(r.urgency_level || 'high').toLowerCase()] || 'bg-amber-50 text-amber-800 border-amber-200';

                const reqThumb = getRescueThumbnail(r, index);
                const hasAccepted = r.status === 'in-progress' || r.accepted_by_me;
                const reporterName = r.creator_name || r.reporter_name || r.user_name;
                const reporterPhone = canViewContact ? (r.creator_phone || r.reporter_phone || null) : null;
                const directionsUrl = (r.reqLat && r.reqLon)
                  ? `https://www.google.com/maps/dir/?api=1&destination=${r.reqLat},${r.reqLon}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.area_name || 'Raipur Chhattisgarh')}`;

                return (
                  <article
                    key={r.id || index}
                    className="bg-white rounded-2xl p-5 sm:p-6 border border-black/8 space-y-4 transition-colors hover:border-black/15 relative overflow-hidden text-[#171717]"
                  >
                    {/* Urgency Top Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Status Badge */}
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 border ${hasAccepted
                            ? 'bg-[#22171a]/8 text-[#22171a] border-[#22171a]/20'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${hasAccepted ? 'bg-[#22171a]' : 'bg-[#9e4760]'}`} />
                          {hasAccepted ? 'Rescue In Progress' : 'Pending Dispatch'}
                        </span>

                        {/* Urgency Pill */}
                        <span className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize border ${urgencyColor}`}>
                          {r.urgency_level || 'High'}
                        </span>

                        {/* Animal Species Badge */}
                        <span className="px-2.5 py-1 rounded-md text-xs font-medium capitalize text-[#525252] bg-[#FAFAFA] border border-black/8">
                          {r.animal_type || 'Animal'}
                        </span>
                      </div>

                      {/* DISTANCE BADGE */}
                      <div
                        className="px-3 py-1 rounded-lg bg-[#FAFAFA] text-[#22171a] font-mono tabular-nums font-semibold text-xs border border-black/8 flex items-center gap-1.5 shrink-0"
                        title={`Distance from your location: ${r.distance_meters}m`}
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                        <span>{formatDistance(r.distance_meters)}</span>
                        <span className="text-[11px] text-[#737373] font-mono">#{index + 1}</span>
                      </div>
                    </div>

                    {/* Image / Media Preview (Instagram 4:5 portrait, click for full view & zoom) */}
                    <button
                      type="button"
                      onClick={() => {
                        const imgs = extractMediaItems(r).filter((m) => m.type !== 'video');
                        setRescueLightbox({
                          images: imgs.length > 0 ? imgs : [{ url: reqThumb, alt: r.title || 'Rescue Request' }],
                          title: r.title || 'Rescue Request',
                        });
                      }}
                      className="relative aspect-[4/5] max-h-[520px] w-full rounded-xl bg-[#F4F4F5] overflow-hidden border border-black/8 block text-left group cursor-zoom-in"
                      aria-label={`View full image for ${r.title || 'Rescue Request'}`}
                    >
                      <img
                        src={reqThumb}
                        alt={r.title || 'Rescue Request'}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getAnimalFallbackImage(r.animal_type, index);
                        }}
                      />
                      <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-xs text-white text-xs font-medium flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#e3f04a]" strokeWidth={1.5} />
                        <span className="truncate max-w-[220px]">{r.area_name || 'Raipur Sector'}</span>
                      </div>
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-mono tabular-nums font-medium backdrop-blur-xs">
                        #{r.id ? String(r.id).slice(-6) : 'SOS'}
                      </span>
                      <span className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-lg bg-black/60 text-white flex items-center justify-center border border-white/15">
                        <Maximize2 className="w-4 h-4" strokeWidth={1.5} />
                      </span>
                    </button>

                    {/* Title & Emergency Description */}
                    <div className="space-y-1.5">
                      <h3 className="text-base sm:text-lg font-semibold text-[#171717] leading-snug">
                        {r.title || 'Animal Needs Immediate Medical Help'}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#525252] leading-relaxed">
                        {r.description || 'Stray animal injured and in distress. Immediate medical care or ambulance transport required.'}
                      </p>
                    </div>

                    {/* Time & Reporter details */}
                    <div className="pt-2.5 border-t border-black/8 flex flex-wrap items-center justify-between text-xs text-[#525252] gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#737373]" strokeWidth={1.5} />
                          <span>Reported {fmtDate(r.created_at)}</span>
                        </div>
                        {reporterName && (
                          <>
                            <span className="text-black/25">•</span>
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => handleReporterClick(r)}
                                className="font-medium text-[#171717] hover:text-[#22171a] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                                title={`View ${reporterName}'s Profile`}
                              >
                                <span>by {reporterName}</span>
                              </button>
                            ) : (
                              <span className="font-medium text-[#171717]">
                                by {reporterName}
                              </span>
                            )}
                          </>
                        )}
                        {reporterPhone && (
                          <a
                            href={`tel:${reporterPhone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#22171a]/8 hover:bg-[#22171a]/15 text-[#22171a] border border-[#22171a]/15 font-mono tabular-nums font-medium text-xs transition-colors"
                            title={`Call ${reporterName || 'Reporter'}: ${reporterPhone}`}
                          >
                            <Phone className="w-3 h-3" strokeWidth={1.5} />
                            <span>{reporterPhone}</span>
                          </a>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-[#737373]">
                        {r.area_name || 'Raipur, Chhattisgarh'}
                      </span>
                    </div>

                    {/* Action Buttons Bar */}
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      {/* Respond / Accept button (Admin & Volunteer Only) */}
                      {canAcceptRescue && (
                        <button
                          type="button"
                          onClick={() => handleAcceptRescue(r.id)}
                          disabled={hasAccepted || acceptingId === r.id}
                          className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${hasAccepted
                            ? 'bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20 cursor-default'
                            : 'bg-[#9e4760] hover:bg-[#85384f] text-white active:scale-[0.98]'
                            }`}
                        >
                          <Ambulance className="w-4 h-4" strokeWidth={1.5} />
                          <span>{hasAccepted ? 'Rescue Underway' : acceptingId === r.id ? 'Accepting...' : 'Accept & Dispatch'}</span>
                        </button>
                      )}

                      {/* Call Reporter (Admin & Volunteer Only) */}
                      {reporterPhone && (
                        <a
                          href={`tel:${reporterPhone}`}
                          className="px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                          title={`Call ${reporterName || 'Reporter'}`}
                        >
                          <Phone className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>Call Reporter</span>
                        </a>
                      )}

                      {/* Directions on Map */}
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#171717] border border-black/10 text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                        title="Open directions in Google Maps"
                      >
                        <Navigation className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                        <span>Get Directions</span>
                      </a>

                      {/* Donate Care */}
                      {onOpenDonate && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDonate({
                              requestId: r.id,
                              caseTitle: r.title,
                              caseImage: reqThumb,
                              animalType: r.animal_type,
                            })
                          }
                          className="px-3.5 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#85384f] border border-black/10 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          title="Support this emergency medical case"
                        >
                          <Heart className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
                          <span>Donate Care</span>
                        </button>
                      )}

                      {/* Share Alert */}
                      <button
                        type="button"
                        onClick={() => handleShare(r.id, r.title)}
                        className="p-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#525252] border border-black/10 transition-colors cursor-pointer"
                        title="Share SOS Alert"
                      >
                        <Share2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ── Feed Stream (Community Stories or My Funded) ──────────────────── */
        loading ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-black/8">
            <div className="w-7 h-7 border-2 border-[#22171a] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs font-medium text-[#525252]">Loading recent rescue stories…</p>
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-dashed border-black/15 space-y-3">
            <h3 className="text-base font-semibold text-[#171717]">
              {feedMode === 'funded' ? 'No funded rescues yet' : 'No stories yet'}
            </h3>
            <p className="text-xs text-[#525252] max-w-sm mx-auto">
              {feedMode === 'funded'
                ? 'Cases paid for by your donations will appear here once bills are logged.'
                : 'No case updates posted right now. Check back soon.'}
            </p>
            {feedMode === 'funded' && onOpenDonate && (
              <button
                type="button"
                onClick={() => onOpenDonate({})}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <span>Support an Emergency Rescue</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const isLiked = Boolean(post.is_liked ?? post.liked_by_me);
              const isCommentsOpen = activeCommentsPostId === post.id;
              const comments = normalizeCommentsList(commentsMap[post.id]);
              const isBillsOpen = Boolean(expandedBills[post.id]);

              // ── Instagram-style Multi-photo & Video extraction (Bills strictly separated)
              const rawMediaItems = extractMediaItems(post);
              // If post has no uploaded media, provide 1 high-res species photo so card is never blank
              const mediaItems = rawMediaItems.length > 0
                ? rawMediaItems
                : [{ url: getAnimalFallbackImage(post.animal_type, 0), type: 'photo', isFallback: true }];

              const billsList = extractBillItems(post);
              const taggedDonors = extractTaggedDonors(post);
              const isDonorsExpanded = Boolean(expandedDonorsMap[post.id]);

              return (
                <article
                  key={post.id}
                  className="bg-white rounded-2xl p-5 sm:p-6 border border-black/8 space-y-4 transition-colors hover:border-black/15 text-[#171717]"
                >
                  {/* ── Author Row (Clickable DP & Username) ─────────────────────────── */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {/* Author DP / Avatar */}
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => handleAuthorClick(post)}
                          className="w-10 h-10 rounded-full overflow-hidden bg-[#F4F4F5] border border-black/10 shrink-0 hover:ring-2 hover:ring-[#22171a]/40 transition-shadow cursor-pointer group/authorDp"
                          title={`View ${post.author_name || 'Rescue Unit'}'s Profile`}
                        >
                          <img
                            src={resolveMediaUrl(post.author_avatar) || post.author_avatar || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&q=80'}
                            alt={post.author_name || 'Author'}
                            className="w-full h-full object-cover group-hover/authorDp:opacity-90 transition-opacity"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src =
                                'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&q=80';
                            }}
                          />
                        </button>
                      ) : (
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#F4F4F5] border border-black/10 shrink-0">
                          <img
                            src={resolveMediaUrl(post.author_avatar) || post.author_avatar || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&q=80'}
                            alt={post.author_name || 'Author'}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src =
                                'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&q=80';
                            }}
                          />
                        </div>
                      )}

                      {/* Author Username */}
                      <div>
                        <div className="flex items-center gap-1.5">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => handleAuthorClick(post)}
                              className="text-sm font-semibold text-[#171717] hover:text-[#22171a] hover:underline leading-tight transition-colors cursor-pointer text-left flex items-center gap-1.5 group/authorName"
                              title={`View ${post.author_name || 'Rescue Unit'}'s Profile`}
                            >
                              <span>{post.author_name || 'Rescue Unit'}</span>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#22171a] fill-[#22171a]/15 shrink-0" strokeWidth={1.5} />
                            </button>
                          ) : (
                            <span className="text-sm font-semibold text-[#171717] leading-tight flex items-center gap-1.5">
                              <span>{post.author_name || 'Rescue Unit'}</span>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#22171a] fill-[#22171a]/15 shrink-0" strokeWidth={1.5} />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#737373] mt-0.5">
                          {fmtDate(post.created_at)}
                        </p>
                      </div>
                    </div>

                    {/* Species, Resolution Badge & Admin Edit Button */}
                    <div className="flex items-center gap-1.5">
                      {post.source_type === 'rescue_resolution' && (
                        <span className="text-xs font-medium text-[#22171a] bg-[#22171a]/8 border border-[#22171a]/15 px-2.5 py-1 rounded-md">
                          Settled Case
                        </span>
                      )}
                      <span className="text-xs font-medium capitalize text-[#525252] bg-[#FAFAFA] border border-black/8 px-2.5 py-1 rounded-md">
                        {post.animal_type ? post.animal_type.toLowerCase() : 'general'}
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingCase({
                              item: post,
                              mode: post.source_type === 'rescue_resolution' ? 'resolved' : 'post',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-medium transition-colors cursor-pointer"
                          title="Edit case, add extra expense, bills & recovery images"
                        >
                          <Pencil className="w-3 h-3" strokeWidth={1.5} />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* ── Title & Content ───────────────────────────────────────── */}
                  <div className="space-y-1.5">
                    <h3 className="text-base sm:text-lg font-semibold text-[#171717] leading-snug">
                      {post.title}
                    </h3>
                    {post.content && (
                      <p className="text-xs sm:text-sm text-[#525252] leading-relaxed whitespace-pre-line">
                        {post.content}
                      </p>
                    )}
                  </div>

                  {/* ── Instagram-Style Media Gallery (Multi-photo & Video Carousel) ── */}
                  {mediaItems.length > 0 && (
                    <InstagramMediaGallery
                      mediaItems={mediaItems}
                      animalType={post.animal_type}
                      title={post.title}
                      onDoubleTapLike={() => {
                        if (!isLiked) {
                          handleLikeToggle(post.id);
                        }
                      }}
                    />
                  )}

                  {/* ── Case Expense & Transparent Donor Allocation Ledger ─────── */}
                  {Number(post.expense_amount || 0) > 0 && (
                    <div className="rounded-xl bg-[#FAFAFA] border border-black/8 p-3.5 sm:p-4 space-y-3">
                      {/* Header: Verified Expense + Donors Summary */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[#22171a] text-white flex items-center justify-center shrink-0">
                            <Receipt className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                          <div>
                            <p className="text-xs font-medium text-[#525252]">
                              Verified case expense
                            </p>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-mono tabular-nums text-sm font-semibold text-[#22171a] leading-tight">
                                {fmtINR(post.expense_amount)}
                              </p>
                              {Number(post.my_contribution_amount || 0) > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono tabular-nums text-[11px] font-medium">
                                  Your Donation Used: {fmtINR(post.my_contribution_amount)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Donor Section Header Actions */}
                        <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end">
                          {/* Quick Direct Donor Link if 1 donor */}
                          {taggedDonors.length === 1 && (
                            <div className="flex items-center gap-1.5 bg-white border border-black/8 px-2.5 py-1 rounded-lg">
                              <span className="text-xs text-[#525252]">
                                Donor:
                              </span>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => handleDonorClick(taggedDonors[0], post)}
                                  className="text-xs font-semibold text-[#22171a] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                                  title={`View ${taggedDonors[0].name}'s Profile`}
                                >
                                  <span>{taggedDonors[0].name}</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" strokeWidth={1.5} />
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-[#22171a]">
                                  {taggedDonors[0].name}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Multiple Donors Preview Link if > 1 */}
                          {taggedDonors.length > 1 && (
                            <div className="flex items-center gap-1.5 bg-white border border-black/8 px-2.5 py-1 rounded-lg">
                              <span className="text-xs text-[#525252]">
                                Top donor:
                              </span>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => handleDonorClick(taggedDonors[0], post)}
                                  className="text-xs font-semibold text-[#22171a] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                                  title={`View ${taggedDonors[0].name}'s Profile`}
                                >
                                  <span>{taggedDonors[0].name}</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" strokeWidth={1.5} />
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-[#22171a]">
                                  {taggedDonors[0].name}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Donors Toggle / Tag */}
                          {taggedDonors.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDonorsMap((prev) => ({
                                  ...prev,
                                  [post.id]: !prev[post.id],
                                }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${isDonorsExpanded
                                ? 'bg-[#22171a] text-white'
                                : 'bg-[#22171a]/8 text-[#22171a] hover:bg-[#22171a]/15'
                                }`}
                              aria-expanded={isDonorsExpanded}
                              title="Click to view all donors"
                            >
                              <Users className="w-3.5 h-3.5" strokeWidth={1.5} />
                              <span className="tabular-nums">
                                {taggedDonors.length} {taggedDonors.length === 1 ? 'Donor' : 'Donors'}
                              </span>
                              {isDonorsExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5 ml-0.5" strokeWidth={1.5} />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 ml-0.5" strokeWidth={1.5} />
                              )}
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-[#22171a] bg-[#22171a]/8 px-2.5 py-1 rounded-md flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                              <span>FIFO Verified</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Donors List: ONLY VISIBLE BY CLICKING DONORS BUTTON */}
                      {isDonorsExpanded && taggedDonors.length > 0 && (
                        <div className="pt-2.5 border-t border-black/8 space-y-2">
                          <div className="flex items-center justify-between text-xs font-medium text-[#525252]">
                            <span className="flex items-center gap-1.5">
                              <Wallet className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                              <span className="tabular-nums">
                                {taggedDonors.length} {taggedDonors.length === 1 ? 'Contributor' : 'Contributors'}
                              </span>
                            </span>
                          </div>

                          {/* List of Donors */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {taggedDonors.map((donor, dIdx) => {
                              const currentUserId = user?.id || user?.user_id;
                              const isCurrentUser =
                                Boolean(currentUserId && (donor.userId === currentUserId || donor.user_id === currentUserId));

                              return (
                                <div
                                  key={donor.id || dIdx}
                                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs transition-colors ${isCurrentUser
                                    ? 'bg-white border-[#22171a]'
                                    : 'bg-white border-black/8 hover:border-black/15'
                                    }`}
                                >
                                  <div className="min-w-0 flex items-center gap-2.5">
                                    {/* Avatar (clickable for admins only) */}
                                    {isAdmin ? (
                                      <button
                                        type="button"
                                        onClick={() => handleDonorClick(donor, post)}
                                        className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 overflow-hidden cursor-pointer hover:ring-2 hover:ring-[#22171a]/40 ${isCurrentUser
                                          ? 'bg-[#22171a] text-white'
                                          : 'bg-[#F4F4F5] text-[#22171a] border border-black/8'
                                          }`}
                                        title={`View ${donor.name}'s Profile`}
                                      >
                                        {(donor.avatar || donor.profile_picture) ? (
                                          <img
                                            src={resolveMediaUrl(donor.avatar || donor.profile_picture)}
                                            alt={donor.name}
                                            className="w-full h-full object-cover"
                                            onError={(e) => {
                                              e.currentTarget.style.display = 'none';
                                            }}
                                          />
                                        ) : (
                                          donor.name.charAt(0).toUpperCase()
                                        )}
                                      </button>
                                    ) : (
                                      <div
                                        className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 overflow-hidden ${isCurrentUser
                                          ? 'bg-[#22171a] text-white'
                                          : 'bg-[#F4F4F5] text-[#22171a] border border-black/8'
                                          }`}
                                      >
                                        {(donor.avatar || donor.profile_picture) ? (
                                          <img
                                            src={resolveMediaUrl(donor.avatar || donor.profile_picture)}
                                            alt={donor.name}
                                            className="w-full h-full object-cover"
                                            onError={(e) => {
                                              e.currentTarget.style.display = 'none';
                                            }}
                                          />
                                        ) : (
                                          donor.name.charAt(0).toUpperCase()
                                        )}
                                      </div>
                                    )}

                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        {isAdmin ? (
                                          <button
                                            type="button"
                                            onClick={() => handleDonorClick(donor, post)}
                                            className="font-semibold text-[#171717] hover:text-[#22171a] hover:underline truncate text-xs leading-tight transition-colors cursor-pointer text-left flex items-center gap-1 group/donorName"
                                            title={`View ${donor.name}'s Profile`}
                                          >
                                            <span className="truncate">{donor.name}</span>
                                            <ExternalLink className="w-2.5 h-2.5 opacity-40 group-hover/donorName:opacity-100 text-[#22171a] shrink-0" strokeWidth={1.5} />
                                          </button>
                                        ) : (
                                          <span className="font-semibold text-[#171717] truncate text-xs leading-tight">
                                            {donor.name}
                                          </span>
                                        )}
                                        {isCurrentUser && (
                                          <span className="text-[10px] font-medium text-white bg-[#22171a] px-1.5 py-0.5 rounded-md shrink-0">
                                            You
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className="font-mono tabular-nums font-semibold text-[#22171a] text-sm block leading-none">
                                      {fmtINR(donor.amount)}
                                    </span>
                                    <span className="text-[11px] text-[#737373]">
                                      Used
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* When tagged_donors is empty in older seeded posts */}
                      {taggedDonors.length === 0 && (
                        <div className="pt-2 border-t border-[#E6DFC8] flex items-center justify-between text-[11px] text-[#204B46]">
                          <span>Funded via Community Donations FIFO Ledger</span>
                          {post.my_contribution_amount > 0 && (
                            <span className="font-bold text-[#22171a] bg-[#22171a]/10 px-2 py-0.5 rounded-full">
                              You funded {fmtINR(post.my_contribution_amount)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── Case Updates Timeline (All follow-up updates, expenses & media) ── */}
                  <CaseUpdatesTimeline updates={post.case_updates} />

                  {/* ── Icon Action Bar (Minimal Text) ───────────────────────── */}
                  <div className="pt-2 border-t border-[#E6DFC8] flex items-center justify-between">
                    <div className="flex items-center gap-1 sm:gap-2">
                      {/* Like (only for post items, not direct rescue resolutions) */}
                      {post.source_type !== 'rescue_resolution' && (
                        <button
                          onClick={() => handleLikeToggle(post.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors active:scale-[0.98] cursor-pointer ${isLiked
                            ? 'text-[#85384f] bg-amber-50'
                            : 'text-[#525252] hover:bg-[#F4F4F5] hover:text-[#171717]'
                            }`}
                          aria-label={isLiked ? 'Unlike post' : 'Like post'}
                          aria-pressed={isLiked}
                        >
                          <Heart className={`w-4 h-4 ${isLiked ? 'fill-[#9e4760] text-[#9e4760]' : ''}`} strokeWidth={1.5} />
                          <span className="tabular-nums">{post.likes_count || 0}</span>
                        </button>
                      )}

                      {/* Comment */}
                      <button
                        onClick={() => handleToggleComments(post.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#525252] hover:bg-[#F4F4F5] hover:text-[#171717] transition-colors active:scale-[0.98]"
                        aria-label="View comments"
                      >
                        <MessageCircle className="w-4 h-4" strokeWidth={1.5} />
                        <span className="tabular-nums">{post.comments_count || 0}</span>
                      </button>

                      {/* Share */}
                      <button
                        onClick={() => handleShare(post.id, post.title)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#525252] hover:bg-[#F4F4F5] hover:text-[#171717] transition-colors active:scale-[0.98]"
                        aria-label="Share case"
                      >
                        <Share2 className="w-4 h-4" strokeWidth={1.5} />
                        {copiedId === post.id && (
                          <span className="text-[11px] text-[#22171a] font-medium">Copied</span>
                        )}
                      </button>
                    </div>

                    {/* View Invoices / Bills Toggle */}
                    {billsList.length > 0 && (
                      <button
                        onClick={() => setExpandedBills((b) => ({ ...b, [post.id]: !b[post.id] }))}
                        className="flex items-center gap-1 text-xs font-semibold text-[#22171a] hover:text-[#2a181c] px-2 py-1"
                      >
                        <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span className="tabular-nums">Bills ({billsList.length})</span>
                      </button>
                    )}
                  </div>

                  {/* ── Invoices / Bills Drawer ───────────────────────────────── */}
                  {isBillsOpen && billsList.length > 0 && (
                    <div className="p-3 bg-[#FAFAFA] rounded-xl border border-black/8 space-y-2">
                      <p className="text-xs font-semibold text-[#171717]">
                        Verified Clinical Invoices
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {billsList.map((bill, bi) => {
                          const fullUrl = bill.url || resolveMediaUrl(typeof bill === 'string' ? bill : bill?.rawUrl);
                          const billName = bill.name || `Invoice #${bi + 1}`;
                          return (
                            <a
                              key={bi}
                              href={fullUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2.5 rounded-lg bg-white border border-black/8 text-xs font-medium text-[#22171a] flex items-center justify-between hover:bg-[#F4F4F5] transition-colors truncate"
                            >
                              <span className="truncate">{billName}</span>
                              <span className="text-[11px] font-semibold text-[#9e4760] shrink-0 ml-1">View ↗</span>
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* ── Comments Drawer ───────────────────────────────────────── */}
                  {isCommentsOpen && (
                    <div className="pt-3 border-t border-black/8 space-y-3">
                      {loadingCommentsPostId === post.id ? (
                        <div className="py-6 text-center text-xs text-[#525252] flex items-center justify-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-[#22171a]" />
                          <span>Loading comments…</span>
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                          {comments.length === 0 ? (
                            <p className="text-xs text-[#525252] text-center py-4 bg-[#FAFAFA] rounded-lg border border-dashed border-black/15">
                              No comments yet. Leave a note below.
                            </p>
                          ) : (
                            comments.map((c) => {
                              const cid = c.comment_id || c.id;
                              const isEditing = editingCommentId === cid;
                              const currentUserId = user?.id || user?.user_id;
                              const isCommentAuthor = Boolean(currentUserId && c.user_id === currentUserId);
                              const canDeleteComment = isCommentAuthor || user?.role === 'admin';

                              if (isEditing) {
                                return (
                                  <div
                                    key={cid}
                                    className="p-3 bg-[#FAFAFA] rounded-xl border border-black/8 space-y-2"
                                  >
                                    <div className="flex items-center justify-between text-xs font-semibold text-[#171717]">
                                      <span>Edit Comment</span>
                                      <button
                                        type="button"
                                        onClick={() => setEditingCommentId(null)}
                                        className="text-[#737373] hover:text-[#171717]"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                    <textarea
                                      rows={2}
                                      value={editCommentContent}
                                      onChange={(e) => setEditCommentContent(e.target.value)}
                                      className="w-full text-xs p-2.5 bg-white border border-black/12 rounded-lg outline-none focus:ring-2 focus:ring-[#22171a]/20 text-[#171717] resize-none"
                                      autoFocus
                                    />
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditingCommentId(null)}
                                        className="px-3 py-1.5 text-xs font-medium text-[#525252] bg-white border border-black/10 rounded-lg hover:bg-[#F4F4F5]"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleEditComment(post.id, cid)}
                                        disabled={submittingEdit || !editCommentContent.trim()}
                                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#22171a] hover:bg-[#2a181c] rounded-lg flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                                      >
                                        {submittingEdit ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                                        )}
                                        <span>Update</span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={cid}
                                  className="group relative text-xs bg-[#FAFAFA] hover:bg-[#F4F4F5] p-3 rounded-xl border border-black/8 space-y-1.5 transition-colors"
                                >
                                  <div className="flex items-center justify-between text-[#737373]">
                                    <div className="flex items-center gap-2">
                                      {isAdmin ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleCommenterClick(c)}
                                            className="w-6 h-6 rounded-full bg-[#E5E7EB] overflow-hidden shrink-0 border border-black/8 hover:ring-2 hover:ring-[#22171a] transition-shadow cursor-pointer"
                                            title={`View ${c.user_name || 'Supporter'}'s Profile`}
                                          >
                                            <img
                                              src={
                                                c.user_avatar
                                                  ? resolveMediaUrl(c.user_avatar)
                                                  : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=60&q=80'
                                              }
                                              alt={c.user_name || 'User'}
                                              className="w-full h-full object-cover"
                                              onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src =
                                                  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=60&q=80';
                                              }}
                                            />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleCommenterClick(c)}
                                            className="font-semibold text-[#171717] hover:text-[#22171a] hover:underline leading-none cursor-pointer text-left transition-colors"
                                            title={`View ${c.user_name || 'Supporter'}'s Profile`}
                                          >
                                            {c.user_name || 'Supporter'}
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <div className="w-6 h-6 rounded-full bg-[#E5E7EB] overflow-hidden shrink-0 border border-black/8">
                                            <img
                                              src={
                                                c.user_avatar
                                                  ? resolveMediaUrl(c.user_avatar)
                                                  : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=60&q=80'
                                              }
                                              alt={c.user_name || 'User'}
                                              className="w-full h-full object-cover"
                                              onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src =
                                                  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=60&q=80';
                                              }}
                                            />
                                          </div>
                                          <span className="font-semibold text-[#171717] leading-none">
                                            {c.user_name || 'Supporter'}
                                          </span>
                                        </>
                                      )}
                                      {isCommentAuthor && (
                                        <span className="text-[10px] font-medium text-white bg-[#22171a] px-1.5 py-0.5 rounded-md">
                                          You
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] text-[#737373]">
                                        {fmtDate(c.created_at)}
                                        {c.updated_at && c.updated_at !== c.created_at && (
                                          <span className="text-[#737373] ml-1">(edited)</span>
                                        )}
                                      </span>

                                      {/* Action buttons (Edit & Delete) */}
                                      {(isCommentAuthor || canDeleteComment) && (
                                        <div className="flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                          {isCommentAuthor && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingCommentId(cid);
                                                setEditCommentContent(c.content);
                                              }}
                                              className="p-1 text-[#525252] hover:text-[#22171a] rounded-md hover:bg-white transition-colors"
                                              title="Edit comment"
                                              aria-label="Edit comment"
                                            >
                                              <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                                            </button>
                                          )}
                                          {canDeleteComment && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteComment(post.id, cid)}
                                              disabled={deletingCommentId === cid}
                                              className="p-1 text-[#525252] hover:text-rose-600 rounded-md hover:bg-white transition-colors disabled:opacity-50"
                                              title="Delete comment"
                                              aria-label="Delete comment"
                                            >
                                              {deletingCommentId === cid ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                                              ) : (
                                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                                              )}
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <p className="text-[#171717] leading-relaxed pl-8 whitespace-pre-wrap text-[13px]">
                                    {c.content}
                                  </p>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={commentInput}
                          onChange={(e) => setCommentInput(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleAddComment(post.id)}
                          placeholder="Write a message of support…"
                          className="flex-1 text-xs px-3.5 py-2 bg-white border border-black/12 rounded-lg outline-none focus:border-[#22171a] text-[#171717] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(post.id)}
                          disabled={submittingComment || !commentInput.trim()}
                          className="w-9 h-9 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white flex items-center justify-center transition-colors disabled:opacity-40 shrink-0 active:scale-[0.98]"
                          aria-label="Send comment"
                        >
                          {submittingComment ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" strokeWidth={1.5} />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ))}

      {editingCase && (
        <EditCaseModal
          item={editingCase.item}
          mode={editingCase.mode}
          onClose={() => setEditingCase(null)}
          onSaved={() => fetchPosts()}
        />
      )}

      {rescueLightbox && (
        <ImageLightbox
          images={rescueLightbox.images}
          title={rescueLightbox.title}
          onClose={() => setRescueLightbox(null)}
        />
      )}
    </div>
  );
};
