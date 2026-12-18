import { useState, useEffect, useCallback } from 'react';
import useAuthStore from '../../store/authStore';
import useWebSocket from '../../hooks/useWebSocket';
import { rescueAPI, commentAPI } from '../../services/api';
import { Menu, Phone, User } from 'lucide-react';

const VolunteerRadar = () => {
  const { user, logout } = useAuthStore();
  const canViewContact = ['admin', 'volunteer'].includes(String(user?.role || '').toLowerCase());
  const [radius, setRadius] = useState(2000); // 1000, 2000, 5000 meters
  const [coords, setCoords] = useState({
    lat: user?.latitude ?? 28.6139,
    lon: user?.longitude ?? 77.2090,
  });
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({ total: 0, pending: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState(null);
  const [acceptedSet, setAcceptedSet] = useState(new Set());
  const [statusMsg, setStatusMsg] = useState('');

  // Comment section state per request
  const [activeCommentsId, setActiveCommentsId] = useState(null);
  const [commentsMap, setCommentsMap] = useState({});
  const [commentInput, setCommentInput] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Attempt browser geolocation on mount and listen for post-login location updates
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        () => console.warn('Geolocation permission not granted, using user/default coords'),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }

    const handleLocationChanged = (e) => {
      const nextLat = Number(e.detail?.lat);
      const nextLon = Number(e.detail?.lng);
      if (Number.isFinite(nextLat) && Number.isFinite(nextLon)) {
        setCoords({ lat: nextLat, lon: nextLon });
      }
    };
    window.addEventListener('helpit:location-changed', handleLocationChanged);
    return () => window.removeEventListener('helpit:location-changed', handleLocationChanged);
  }, []);

  // Fetch real nearby requests from backend
  const fetchNearby = useCallback(async () => {
    setLoading(true);
    setStatusMsg('');
    try {
      const res = await rescueAPI.getNearby(coords.lat, coords.lon, radius);
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        const all = [
          ...(d.within1km || []),
          ...(d.within2km || []),
          ...(d.beyond2km || [])
        ];
        setRequests(all);
        if (d.summary) {
          setSummary(d.summary);
        } else {
          setSummary({
            total: all.length,
            pending: all.filter((r) => r.status !== 'resolved').length,
            resolved: all.filter((r) => r.status === 'resolved').length,
          });
        }
      } else {
        setRequests([]);
      }
    } catch (err) {
      console.warn('Error fetching nearby emergencies:', err);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [coords.lat, coords.lon, radius]);

  useEffect(() => {
    fetchNearby();
  }, [fetchNearby]);

  // Real-Time incoming alerts from WebSocket
  useWebSocket((data, eventType) => {
    if (eventType === 'RESCUE_ACCEPTED') {
      const acceptedId = data?.requestId;
      if (acceptedId) {
        setRequests((prev) =>
          prev.map((r) => (r.id === acceptedId ? { ...r, status: 'in-progress' } : r))
        );
      }
      fetchNearby();
      return;
    }

    if (data) {
      const incoming = {
        id: data.id || `ws-${Date.now()}`,
        title: data.title || 'Incoming Emergency SOS',
        description: data.description || 'Animal emergency reported near your patrol area.',
        animal_type: data.animal_type || 'dog',
        urgency_level: data.urgency_level || 'critical',
        area_name: data.area_name || data.location || 'Patrol Area',
        distance_meters: 450,
        status: 'pending',
        created_at: new Date().toISOString(),
      };
      setRequests((prev) => [incoming, ...prev]);
      setSummary((s) => ({ ...s, total: s.total + 1, pending: s.pending + 1 }));
    }
  });

  // Listen to global rescue accepted events
  useEffect(() => {
    const handleAcceptedEvent = (e) => {
      const acceptedId = e.detail?.requestId;
      if (acceptedId) {
        setRequests((prev) =>
          prev.map((r) => (r.id === acceptedId ? { ...r, status: 'in-progress' } : r))
        );
      }
      fetchNearby();
    };
    window.addEventListener('helpit:rescue-accepted', handleAcceptedEvent);
    return () => window.removeEventListener('helpit:rescue-accepted', handleAcceptedEvent);
  }, [fetchNearby]);

  // Accept mission
  const handleAcceptMission = async (requestId) => {
    if (!canViewContact) return;
    setAcceptingId(requestId);
    setStatusMsg('');
    try {
      const res = await rescueAPI.accept(requestId);
      if (res.data?.success) {
        setAcceptedSet((prev) => new Set([...prev, requestId]));
        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'in-progress' } : r))
        );
        setStatusMsg('Mission accepted. The reporter has been notified.');
      }
    } catch (err) {
      if (err.response?.status === 409) {
        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'in-progress' } : r))
        );
        setStatusMsg('This mission was already accepted by another volunteer.');
      } else {
        setStatusMsg(err.response?.data?.message || 'Failed to accept mission. Please try again.');
      }
    } finally {
      setAcceptingId(null);
    }
  };

  // Toggle comments on request
  const toggleComments = async (requestId) => {
    if (activeCommentsId === requestId) {
      setActiveCommentsId(null);
      return;
    }
    setActiveCommentsId(requestId);
    if (!commentsMap[requestId]) {
      try {
        const res = await commentAPI.getAll('request', requestId);
        const list = res.data?.data || res.data?.comments || [];
        setCommentsMap((m) => ({ ...m, [requestId]: list }));
      } catch {
        setCommentsMap((m) => ({ ...m, [requestId]: [] }));
      }
    }
  };

  // Add comment on request
  const handleAddComment = async (requestId) => {
    if (!commentInput.trim()) return;
    setSubmittingComment(true);
    try {
      const res = await commentAPI.add('request', requestId, commentInput.trim());
      const newComment = res.data?.data || {
        id: `c-${Date.now()}`,
        content: commentInput.trim(),
        user_name: user?.name || 'Volunteer',
        created_at: new Date().toISOString(),
      };
      setCommentsMap((m) => ({
        ...m,
        [requestId]: [...(m[requestId] || []), newComment],
      }));
      setCommentInput('');
    } catch (err) {
      console.warn('Failed to add field comment:', err);
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#171717]">
      {/* ── Top Nav ───────────────────────────────────────────────────────── */}
      <nav className="bg-[#22171a] border-b border-[#2a181c] text-white px-6 py-3.5 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <button
            onClick={() => window.location.href = '/feed'}
            className="w-9 h-9 rounded-lg bg-[#2a181c] hover:bg-white/10 text-white flex items-center justify-center transition-colors border border-white/12 cursor-pointer"
            title="Menu / Feed"
          >
            <Menu className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <div
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => window.location.href = '/feed'}
          >
            <div>
              <p className="font-semibold text-sm leading-tight text-white">RescuePulse</p>
              <p className="text-xs text-white/75">Dispatch Radar</p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs ml-4">
            <a href="/feed" className="bg-[#2a181c] hover:bg-white/10 px-3 py-1.5 rounded-lg transition-colors text-white font-medium">
              Live Feed
            </a>
            <a href="/profile" className="bg-[#2a181c] hover:bg-white/10 px-3 py-1.5 rounded-lg transition-colors text-white font-medium">
              My Profile
            </a>
            {user?.role === 'admin' && (
              <a href="/admin" className="bg-[#2a181c] hover:bg-white/10 px-3 py-1.5 rounded-lg transition-colors text-white font-medium">
                Admin Dashboard
              </a>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-semibold leading-tight text-white">{user?.name}</p>
            <p className="text-xs text-white/75">Volunteer Dispatch Unit</p>
          </div>
          <button
            onClick={logout}
            className="text-xs bg-[#2a181c] hover:bg-white/10 px-3 py-1.5 rounded-lg transition-colors text-white font-medium cursor-pointer"
          >
            Logout
          </button>
        </div>
      </nav>

      {/* ── Main Radar Canvas ─────────────────────────────────────────────── */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">

        {/* Status banner */}
        {statusMsg && (
          <div className="bg-white border border-[#22171a]/30 text-[#22171a] px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg('')} className="text-[#22171a] font-semibold cursor-pointer">×</button>
          </div>
        )}

        {/* ── Control Header: Coordinates & Radius Filter ───────────────────── */}
        <div className="bg-white rounded-2xl p-5 border border-black/8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-lg font-semibold text-[#171717]">Nearby SOS Radar</h1>
              <p className="text-xs font-mono tabular-nums text-[#525252] mt-0.5">
                Coordinates: {coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#525252]">Radius:</span>
            {[1000, 2000, 5000].map((r) => (
              <button
                key={r}
                onClick={() => setRadius(r)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${radius === r
                  ? 'bg-[#22171a] text-white font-semibold'
                  : 'bg-[#FAFAFA] text-[#171717] hover:bg-[#F4F4F5] border border-black/8'
                  }`}
              >
                {r / 1000} km
              </button>
            ))}
            <button
              onClick={fetchNearby}
              className="text-xs bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#525252] border border-black/8 px-3 py-1.5 rounded-lg font-medium ml-1 cursor-pointer transition-colors"
              title="Refresh radar"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* ── Real Summary Metrics from DB ─────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-xl p-4 border border-black/8 text-center">
            <p className="text-xs font-medium text-[#525252]">Total in Range</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#171717] mt-1">{summary.total}</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-amber-200 text-center">
            <p className="text-xs font-medium text-[#85384f]">Pending Action</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#9e4760] mt-1">{summary.pending}</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-[#22171a]/20 text-center">
            <p className="text-xs font-medium text-[#22171a]">Resolved</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#22171a] mt-1">{summary.resolved}</p>
          </div>
        </div>

        {/* ── Cases List ────────────────────────────────────────────────────── */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#171717]">
              Active Area Emergencies (<span className="font-mono tabular-nums">{requests.length}</span>)
            </h2>
            <span className="text-xs text-[#737373]">Sorted by proximity</span>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl p-12 text-center text-[#525252] border border-black/8">
              <div className="w-7 h-7 border-2 border-[#22171a] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs font-medium">Checking nearby rescue requests...</p>
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-dashed border-black/15">
              <h3 className="text-base font-semibold text-[#171717] mt-2">No Active Requests in Range</h3>
              <p className="text-xs text-[#525252] mt-1 max-w-sm mx-auto">
                No rescue requests reported within {radius / 1000} km of your location.
              </p>
              <button
                onClick={() => setRadius(5000)}
                className="mt-4 text-xs bg-[#22171a] hover:bg-[#2a181c] text-white font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
              >
                Expand to 5 km Sector
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((r) => {
                const isAccepted = acceptedSet.has(r.id) || r.status === 'in-progress';
                const comments = commentsMap[r.id] || [];
                const isCommentsOpen = activeCommentsId === r.id;

                const urgencyColor =
                  r.urgency_level === 'critical'
                    ? 'border-[#9e4760] bg-white'
                    : r.urgency_level === 'high'
                      ? 'border-amber-200 bg-white'
                      : 'border-black/8 bg-white';

                const badgeColor =
                  r.urgency_level === 'critical'
                    ? 'bg-[#9e4760] text-white'
                    : r.urgency_level === 'high'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-[#FAFAFA] text-[#525252] border border-black/8';

                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl p-5 border transition-colors ${urgencyColor}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs font-medium capitalize px-2.5 py-0.5 rounded-md ${badgeColor}`}>
                            {r.urgency_level || 'Urgent'}
                          </span>
                          <span className="text-xs font-medium capitalize bg-[#FAFAFA] text-[#525252] border border-black/8 px-2.5 py-0.5 rounded-md">
                            {r.animal_type?.toLowerCase() || 'animal'}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-[#737373]">
                            Case #{String(r.id).slice(-6)}
                          </span>
                          {r.distance_meters !== undefined && (
                            <span className="text-xs font-mono tabular-nums font-medium text-[#22171a] bg-[#22171a]/8 border border-[#22171a]/15 px-2 py-0.5 rounded-md">
                              {(r.distance_meters / 1000).toFixed(2)} km away
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-[#171717] leading-snug">
                          {r.title}
                        </h3>

                        {r.description && (
                          <p className="text-sm text-[#525252] leading-relaxed">
                            {r.description}
                          </p>
                        )}

                        <div className="flex items-center flex-wrap gap-3 text-xs text-[#737373] pt-1">
                          <span>{r.area_name || 'Emergency Sector'}</span>
                          <span className="font-mono tabular-nums">
                            {r.created_at ? new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently'}
                          </span>
                          {(r.creator_name || r.reporter_name) && (
                            <span className="inline-flex items-center gap-1 font-medium text-[#171717]">
                              <User className="w-3.5 h-3.5 text-[#737373]" strokeWidth={1.5} />
                              <span>{r.creator_name || r.reporter_name}</span>
                            </span>
                          )}
                          {canViewContact && (r.creator_phone || r.reporter_phone) && (
                            <a
                              href={`tel:${r.creator_phone || r.reporter_phone}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#22171a]/8 hover:bg-[#22171a]/15 text-[#22171a] border border-[#22171a]/15 font-mono tabular-nums font-medium transition-colors"
                              title={`Call ${r.creator_name || r.reporter_name || 'Reporter'}`}
                            >
                              <Phone className="w-3 h-3" strokeWidth={1.5} />
                              <span>{r.creator_phone || r.reporter_phone}</span>
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0 pt-2 sm:pt-0">
                        {isAccepted ? (
                          <span className="text-xs font-medium text-[#22171a] bg-[#22171a]/8 border border-[#22171a]/20 px-3 py-1.5 rounded-lg">
                            In Progress
                          </span>
                        ) : canViewContact ? (
                          <button
                            onClick={() => handleAcceptMission(r.id)}
                            disabled={acceptingId === r.id}
                            className="text-xs font-semibold bg-[#9e4760] hover:bg-[#85384f] text-white px-4 py-2 rounded-lg transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                          >
                            {acceptingId === r.id ? 'Accepting...' : 'Accept Case'}
                          </button>
                        ) : null}

                        <button
                          onClick={() => toggleComments(r.id)}
                          className="text-xs text-[#525252] hover:text-[#171717] font-medium px-2 py-1 cursor-pointer transition-colors"
                        >
                          Notes (<span className="font-mono tabular-nums">{comments.length}</span>)
                        </button>
                      </div>
                    </div>

                    {/* Field Notes & Comments Drawer */}
                    {isCommentsOpen && (
                      <div className="mt-4 pt-4 border-t border-black/8 space-y-3">
                        <p className="text-xs font-semibold text-[#171717]">
                          Field Dispatch Notes
                        </p>

                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {comments.length === 0 ? (
                            <p className="text-xs text-[#737373]">No notes posted yet for this case.</p>
                          ) : (
                            comments.map((cm) => (
                              <div key={cm.id} className="text-xs bg-[#FAFAFA] p-2.5 rounded-lg border border-black/8">
                                <div className="flex items-center justify-between text-[#737373] mb-1">
                                  <span className="font-semibold text-[#171717]">{cm.user_name || 'Volunteer'}</span>
                                  <span className="font-mono tabular-nums">{cm.created_at ? new Date(cm.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                                </div>
                                <p className="text-[#171717]">{cm.content}</p>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={commentInput}
                            onChange={(e) => setCommentInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddComment(r.id)}
                            placeholder="Add a field note or update..."
                            className="flex-1 text-xs px-3 py-2 bg-white border border-black/12 rounded-lg outline-none focus:border-[#22171a] text-[#171717]"
                          />
                          <button
                            onClick={() => handleAddComment(r.id)}
                            disabled={submittingComment || !commentInput.trim()}
                            className="text-xs bg-[#22171a] hover:bg-[#2a181c] text-white font-semibold px-3 py-2 rounded-lg disabled:opacity-50 cursor-pointer transition-colors"
                          >
                            Post
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

      </main>
    </div>
  );
};

export default VolunteerRadar;
