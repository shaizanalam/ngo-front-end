import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '@/store/authStore';
import useWebSocket from '@/hooks/useWebSocket';
import { postAPI, rescueAPI } from '@/services/api';
import { AppLayout } from '@/components/layout/AppLayout';
import { PostFeed } from '@/components/feed/PostFeed';
import DonateModal from '@/components/payments/DonateModal';
import { PlusCircle, CheckCircle } from 'lucide-react';
import './feedPage.css';

export default function FeedPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const userRole = user?.role || 'user'; // 'user' | 'volunteer' | 'admin'

  const [liveAlerts, setLiveAlerts] = useState([]);

  // ── Modals
  const [showSosModal, setShowSosModal] = useState(false);
  const [showCreateExpenseModal, setShowCreateExpenseModal] = useState(false);
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [showDonateModal, setShowDonateModal] = useState(false);

  // ── Form & Loading States
  const [isSubmittingSos, setIsSubmittingSos] = useState(false);
  const [detectingSosGps, setDetectingSosGps] = useState(false);
  const [rescueRefreshTrigger, setRescueRefreshTrigger] = useState(0);

  const [sosForm, setSosForm] = useState(() => {
    let defaultLoc = { name: 'Raipur, Chhattisgarh', lat: 21.2514, lng: 81.6296 };
    try {
      const saved = localStorage.getItem('helpit_user_location');
      if (saved) defaultLoc = JSON.parse(saved);
    } catch {}
    return {
      description: '',
      animal_type: 'dog',
      urgency_level: 'high',
      area_name: defaultLoc.name || 'Raipur, Chhattisgarh',
      latitude: user?.latitude ?? defaultLoc.lat ?? 21.2514,
      longitude: user?.longitude ?? defaultLoc.lng ?? 81.6296,
      contact_number: user?.phone ? String(user.phone).replace(/\D/g, '').slice(-10) : '',
      files: [],
    };
  });
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    content: '',
    animal_type: 'dog',
    expense_amount: '',
    photos: [],
    bills: [],
  });
  const [resolveForm, setResolveForm] = useState({
    requestId: '',
    total_expense: '',
    remarks: '',
    show_in_raiser_rescues: true,
    bills: [],
  });
  const [donateContext, setDonateContext] = useState({ requestId: '', caseTitle: '', caseImage: '', animalType: '' });

  // ── Listen for rescue acceptance, resolution, updates, and post-login location sync
  useEffect(() => {
    const handleUpdate = () => {
      setRescueRefreshTrigger((prev) => prev + 1);
    };
    const handleLocationUpdated = (e) => {
      const detail = e?.detail;
      if (!detail || detail.lat == null || detail.lng == null) return;
      setSosForm((prev) => ({
        ...prev,
        area_name: detail.name || prev.area_name,
        latitude: Number(detail.lat),
        longitude: Number(detail.lng),
      }));
      setRescueRefreshTrigger((prev) => prev + 1);
    };
    window.addEventListener('helpit:rescue-accepted', handleUpdate);
    window.addEventListener('helpit:rescue-resolved', handleUpdate);
    window.addEventListener('helpit:location-changed', handleLocationUpdated);
    return () => {
      window.removeEventListener('helpit:rescue-accepted', handleUpdate);
      window.removeEventListener('helpit:rescue-resolved', handleUpdate);
      window.removeEventListener('helpit:location-changed', handleLocationUpdated);
    };
  }, []);

  // ── Real-Time WebSocket Hook (Live alerts for volunteers, admins & SOS reporters)
  useWebSocket((payload, eventType) => {
    if (!payload) return;

    if (eventType === 'RESCUE_ACCEPTED') {
      const myId = user?.id || user?._id || user?.userId;
      const targetCreatorId = payload?.creatorId || payload?.creator_id;
      let savedRequests = [];
      try {
        savedRequests = JSON.parse(localStorage.getItem('helpit_my_sos_requests') || '[]');
      } catch {}

      const isReporter = Boolean(
        (myId && targetCreatorId && String(myId).trim().toLowerCase() === String(targetCreatorId).trim().toLowerCase()) ||
        (payload?.requestId && savedRequests.map((x) => String(x).trim().toLowerCase()).includes(String(payload.requestId).trim().toLowerCase()))
      );

      const alertItem = {
        title: isReporter ? 'Volunteer Assigned to Your Request' : `Mission Accepted: ${payload.title || 'Rescue'}`,
        description: payload.message || `Volunteer ${payload.volunteerName || 'a responder'} accepted this rescue case.`,
        type: 'rescue_accepted',
        requestId: payload.requestId,
        volunteerName: payload.volunteerName,
        volunteerPhone: payload.volunteerPhone,
        areaName: payload.areaName,
        isOwner: isReporter,
        timestamp: payload.timestamp || new Date().toISOString(),
      };

      setLiveAlerts((prev) => [alertItem, ...prev]);

      // If current user is the reporter, show direct alert confirmation
      if (isReporter) {
        alert(`Help is on the way.\n\nVolunteer ${payload.volunteerName || 'A verified responder'} accepted your request "${payload.title || 'SOS'}" and is heading to the location.`);
      }

      // Refresh feed cards so status immediately updates to "Rescue In Progress"
      setRescueRefreshTrigger((prev) => prev + 1);
    } else if (eventType === 'RESCUE_RESOLVED') {
      const myId = user?.id || user?._id || user?.userId;
      const targetCreatorId = payload?.creatorId || payload?.creator_id;
      let savedRequests = [];
      try {
        savedRequests = JSON.parse(localStorage.getItem('helpit_my_sos_requests') || '[]');
      } catch {}

      const isReporter = Boolean(
        (myId && targetCreatorId && String(myId).trim().toLowerCase() === String(targetCreatorId).trim().toLowerCase()) ||
        (payload?.requestId && savedRequests.map((x) => String(x).trim().toLowerCase()).includes(String(payload.requestId).trim().toLowerCase()))
      );

      if (isReporter) {
        const msg = payload.customMessage || payload.message || 'Your rescue request has been resolved.';
        setLiveAlerts((prev) => [
          {
            title: `Rescue Resolved: ${payload.title || 'Your SOS'}`,
            description: msg,
            type: 'rescue_resolved',
            requestId: payload.requestId,
            areaName: payload.areaName,
            isOwner: true,
            timestamp: payload.timestamp || new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      setRescueRefreshTrigger((prev) => prev + 1);
    } else if (eventType === 'NEW_SOS_ALERT') {
      // Refresh nearby rescue requests for all logged-in users
      setRescueRefreshTrigger((prev) => prev + 1);
      // Forward toast/alert feed to volunteers and admins
      if (userRole === 'volunteer' || userRole === 'admin') {
        setLiveAlerts((prev) => [payload, ...prev]);
      }
    }
  });

  // ── Auto GPS Geolocation Helper for SOS
  const handleGetSosLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setDetectingSosGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setSosForm((prev) => ({
          ...prev,
          latitude,
          longitude,
          area_name: prev.area_name || 'GPS Verified Coordinates',
        }));
        setDetectingSosGps(false);
      },
      (err) => {
        console.warn('GPS location lookup failed:', err);
        setDetectingSosGps(false);
        alert('Could not retrieve GPS location automatically. Please enter your area/landmark manually.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // ── SOS Submission with Strict DB/Zod Schema Alignment
  const handleSubmitSos = async (e) => {
    e.preventDefault();

    if (!user) {
      alert('Please log in first to broadcast an emergency SOS request so certified rescue teams can coordinate with you.');
      navigate('/login');
      return;
    }

    const descTrimmed = (sosForm.description || '').trim();
    if (descTrimmed.length < 10) {
      alert('Condition Description must be at least 10 characters long (please provide clear details of the animal\'s injury or state).');
      return;
    }

    // animal_type must strictly be in PostgreSQL enum ('dog', 'cow', 'cat', 'other')
    const validAnimals = ['dog', 'cow', 'cat', 'other'];
    const animalType = validAnimals.includes(sosForm.animal_type) ? sosForm.animal_type : 'other';

    // urgency_level must be in PostgreSQL enum ('low', 'medium', 'high', 'critical')
    const validUrgency = ['low', 'medium', 'high', 'critical'];
    const urgencyLevel = validUrgency.includes(sosForm.urgency_level) ? sosForm.urgency_level : 'medium';

    let lat = Number(sosForm.latitude);
    let lng = Number(sosForm.longitude);
    if (isNaN(lat) || lat < -90 || lat > 90) lat = 21.2514;
    if (isNaN(lng) || lng < -180 || lng > 180) lng = 81.6296;

    const areaName = (sosForm.area_name || 'Emergency Sector').trim().slice(0, 100);

    const contactNumber = String(sosForm.contact_number || '').replace(/\D/g, '');
    if (!/^[0-9]{10}$/.test(contactNumber)) {
      alert('Mobile Number is mandatory and must be a valid 10-digit number.');
      return;
    }

    const formData = new FormData();
    formData.append('description', descTrimmed);
    formData.append('animal_type', animalType);
    formData.append('urgency_level', urgencyLevel);
    formData.append('area_name', areaName);
    formData.append('latitude', String(lat));
    formData.append('longitude', String(lng));
    formData.append('contact_number', contactNumber);
    if (sosForm.files && sosForm.files.length > 0) {
      Array.from(sosForm.files).forEach((f) => formData.append('files', f));
    }

    setIsSubmittingSos(true);
    try {
      const res = await rescueAPI.raise(formData);
      const newRequestId = res.data?.data?.id || res.data?.id;
      if (newRequestId) {
        try {
          const existing = JSON.parse(localStorage.getItem('helpit_my_sos_requests') || '[]');
          if (!existing.map((x) => String(x).toLowerCase()).includes(String(newRequestId).toLowerCase())) {
            localStorage.setItem('helpit_my_sos_requests', JSON.stringify([newRequestId, ...existing]));
          }
        } catch (e) {
          console.warn('Could not record my SOS request ID:', e);
        }
      }

      alert('SOS alert sent. Nearby verified volunteers have been notified.');
      setShowSosModal(false);
      setSosForm({
        description: '',
        animal_type: 'dog',
        urgency_level: 'high',
        area_name: areaName,
        latitude: lat,
        longitude: lng,
        contact_number: user?.phone ? String(user.phone).replace(/\D/g, '').slice(-10) : '',
        files: [],
      });
      // Trigger feed refresh and emit global event so new case shows up instantly
      setRescueRefreshTrigger((prev) => prev + 1);
      window.dispatchEvent(new CustomEvent('helpit:rescue-raised'));
    } catch (err) {
      console.error('Error raising rescue request:', err);
      let errMsg = err.response?.data?.message;
      if (!errMsg && err.response?.data?.errors) {
        const errObj = err.response.data.errors;
        errMsg = Object.entries(errObj)
          .map(([k, v]) => `${k}: ${Array.isArray(v?._errors) ? v._errors.join(', ') : JSON.stringify(v)}`)
          .join('\n');
      }
      alert(`Could not send rescue request:\n${errMsg || err.message || 'Please check your connection and try again.'}`);
    } finally {
      setIsSubmittingSos(false);
    }
  };

  // ── Admin Create Expense Post Submission
  const handleSubmitExpensePost = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('title', expenseForm.title);
    formData.append('content', expenseForm.content);
    formData.append('animal_type', expenseForm.animal_type);
    formData.append('expense_amount', expenseForm.expense_amount);
    Array.from(expenseForm.photos || []).forEach((f) => formData.append('photos', f));
    Array.from(expenseForm.bills || []).forEach((f) => formData.append('bills', f));

    try {
      await postAPI.createExpensePost(formData);
      alert('Expense post published. Funds were deducted in FIFO order.');
      setShowCreateExpenseModal(false);
      setExpenseForm({
        title: '',
        content: '',
        animal_type: 'dog',
        expense_amount: '',
        photos: [],
        bills: [],
      });
      setRescueRefreshTrigger((prev) => prev + 1);
      window.dispatchEvent(new CustomEvent('helpit:post-created'));
    } catch (err) {
      console.error('Create expense error:', err);
      alert(`Could not publish expense post:\n${err.response?.data?.message || err.message || 'Please try again.'}`);
    }
  };

  // ── Admin Resolve Rescue Request Submission
  const handleSubmitResolve = async (e) => {
    e.preventDefault();
    const customMsg = (resolveForm.remarks || '').trim();
    if (!customMsg) {
      alert('Please enter a custom message for the rescue request raiser.');
      return;
    }
    const formData = new FormData();
    formData.append('requestId', resolveForm.requestId.trim());
    formData.append('total_expense', resolveForm.total_expense === '' ? '0' : resolveForm.total_expense);
    formData.append('custom_message', customMsg);
    formData.append('remarks', customMsg);
    formData.append('show_in_raiser_rescues', String(resolveForm.show_in_raiser_rescues !== false));
    Array.from(resolveForm.bills || []).forEach((f) => formData.append('bills', f));

    try {
      const res = await rescueAPI.resolve(resolveForm.requestId.trim(), formData);
      const amtUsed = Number(resolveForm.total_expense || 0);
      alert(
        res.data?.message ||
          (amtUsed > 0
            ? 'Rescue case settled. Expense deducted via FIFO, donors tagged, and raiser notified.'
            : 'Rescue case settled and raiser notified.')
      );
      setShowResolveModal(false);
      setResolveForm({ requestId: '', total_expense: '', remarks: '', show_in_raiser_rescues: true, bills: [] });
      setRescueRefreshTrigger((prev) => prev + 1);
      window.dispatchEvent(new CustomEvent('helpit:rescue-resolved', { detail: { requestId: resolveForm.requestId.trim() } }));
    } catch (err) {
      console.error('Resolve error:', err);
      alert(`Could not resolve case:\n${err.response?.data?.message || err.message || 'Please try again.'}`);
    }
  };

  return (
    <AppLayout
      onOpenSos={() => {
        setSosForm((prev) => ({
          ...prev,
          contact_number:
            prev.contact_number || (user?.phone ? String(user.phone).replace(/\D/g, '').slice(-10) : ''),
        }));
        setShowSosModal(true);
      }}
      liveAlerts={liveAlerts}
      onLocationChange={(newLoc) => {
        setSosForm((prev) => ({
          ...prev,
          area_name: newLoc.name,
          latitude: newLoc.lat,
          longitude: newLoc.lng,
        }));
        setRescueRefreshTrigger((prev) => prev + 1);
      }}
    >
      {/* ── Admin Fast Actions Bar (Only if Admin) ────────────────────────── */}
      {userRole === 'admin' && (
        <div className="mb-4 flex items-center justify-end gap-2">
          <button
            onClick={() => setShowCreateExpenseModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Create Expense Post</span>
          </button>
          <button
            onClick={() => setShowResolveModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <CheckCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Resolve Case</span>
          </button>
        </div>
      )}

      {/* ── Focused Recent Posts Feed (Zero widgets / extra banners) ─────── */}
      <PostFeed
        user={user}
        refreshTrigger={rescueRefreshTrigger}
        onOpenDonate={(ctx = {}) => {
          setDonateContext({
            requestId: ctx?.requestId || '',
            caseTitle: ctx?.caseTitle || '',
            caseImage: ctx?.caseImage || '',
            animalType: ctx?.animalType || '',
          });
          setShowDonateModal(true);
        }}
      />

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL 1: RAISE SOS EMERGENCY (Accessible to All Users)
          ══════════════════════════════════════════════════════════════════════ */}
      {showSosModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Raise SOS Alert</h3>
              <button
                className="btn-modal-close"
                onClick={() => !isSubmittingSos && setShowSosModal(false)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSubmitSos}>
              <div className="modal-body">
                <div className="modal-form-group">
                  <label className="modal-form-label">Animal Type & Urgency *</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <select
                      className="modal-select"
                      value={sosForm.animal_type}
                      onChange={(e) => setSosForm({ ...sosForm, animal_type: e.target.value })}
                    >
                      <option value="dog">Dog</option>
                      <option value="cat">Cat</option>
                      <option value="cow">Cow</option>
                      <option value="other">Bird / Other Wildlife</option>
                    </select>

                    <select
                      className="modal-select"
                      value={sosForm.urgency_level}
                      onChange={(e) => setSosForm({ ...sosForm, urgency_level: e.target.value })}
                    >
                      <option value="critical">Critical (Life Threatening)</option>
                      <option value="high">High (Severe Trauma)</option>
                      <option value="medium">Medium (Injured / Distress)</option>
                      <option value="low">Low (Checkup / Stray)</option>
                    </select>
                  </div>
                </div>

                <div className="modal-form-group">
                  <div className="flex items-center justify-between mb-1">
                    <label className="modal-form-label mb-0">Area / Landmark Name *</label>
                    <button
                      type="button"
                      onClick={handleGetSosLocation}
                      disabled={detectingSosGps}
                      className="text-[11px] font-bold text-[#22171a] hover:text-[#2a181c] flex items-center gap-1 bg-[#F5EFE0] hover:bg-[#E6DFC8] border border-[#E6DFC8] px-2 py-0.5 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                      title="Fetch current coordinates via GPS"
                    >
                      <span>{detectingSosGps ? 'Locating...' : 'Use Current GPS'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    className="modal-input"
                    placeholder="e.g. Near HDFC Bank, Sector 15 Market"
                    value={sosForm.area_name}
                    onChange={(e) => setSosForm({ ...sosForm, area_name: e.target.value })}
                  />
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 font-medium">
                    <span>GPS Coordinates: {Number(sosForm.latitude).toFixed(4)}, {Number(sosForm.longitude).toFixed(4)}</span>
                    <span>Max 100 chars</span>
                  </div>
                </div>

                <div className="modal-form-group">
                  <div className="flex items-center justify-between mb-1">
                    <label className="modal-form-label mb-0">Mobile Number *</label>
                    <span className="text-[10px] text-slate-400 font-medium">10 digits (Required)</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    minLength={10}
                    maxLength={10}
                    pattern="[0-9]{10}"
                    className="modal-input"
                    placeholder="e.g. 9876543210"
                    value={sosForm.contact_number}
                    onChange={(e) =>
                      setSosForm({
                        ...sosForm,
                        contact_number: e.target.value.replace(/\D/g, '').slice(0, 10),
                      })
                    }
                  />
                </div>

                <div className="modal-form-group">
                  <div className="flex items-center justify-between mb-1">
                    <label className="modal-form-label mb-0">Condition Description *</label>
                    <span className="text-[10px] text-slate-400 font-medium">Min 10 chars</span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    className="modal-textarea"
                    placeholder="Describe visible injuries, behavioral state, accessibility..."
                    value={sosForm.description}
                    onChange={(e) => setSosForm({ ...sosForm, description: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Attach Photos / Video Proof</label>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    className="modal-input"
                    onChange={(e) => setSosForm({ ...sosForm, files: e.target.files })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isSubmittingSos}
                  onClick={() => setShowSosModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSos}
                  className="btn-primary danger flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingSos ? (
                    <>
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Sending SOS...</span>
                    </>
                  ) : (
                    <span>Send SOS Alert</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL 2: CREATE TRANSPARENT EXPENSE POST (Admin Only)
          ══════════════════════════════════════════════════════════════════ */}
      {showCreateExpenseModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Create Expense Post</h3>
              <button className="btn-modal-close" onClick={() => setShowCreateExpenseModal(false)}>Close</button>
            </div>
            <form onSubmit={handleSubmitExpensePost}>
              <div className="modal-body">
                <div className="modal-form-group">
                  <label className="modal-form-label">Recovery Story Title *</label>
                  <input
                    type="text"
                    required
                    className="modal-input"
                    placeholder="e.g. Bruno’s Eye Surgery & Foster Discharge"
                    value={expenseForm.title}
                    onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Animal Type</label>
                  <select
                    className="modal-select"
                    value={expenseForm.animal_type}
                    onChange={(e) => setExpenseForm({ ...expenseForm, animal_type: e.target.value })}
                  >
                    <option value="dog">Dog</option>
                    <option value="cat">Cat</option>
                    <option value="cow">Cow</option>
                    <option value="bird">Bird</option>
                    <option value="other">Other Animal</option>
                  </select>
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Total Medical / Care Expense (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    className="modal-input"
                    placeholder="e.g. 3500 (Deducted from unspent donations via FIFO)"
                    value={expenseForm.expense_amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, expense_amount: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Story & Clinical Remarks</label>
                  <textarea
                    rows={4}
                    required
                    className="modal-textarea"
                    placeholder="Detail the triage, surgical treatment, medications, and recovery milestones..."
                    value={expenseForm.content}
                    onChange={(e) => setExpenseForm({ ...expenseForm, content: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Upload Recovery Photos / Videos (Multiple)</label>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    className="modal-input"
                    onChange={(e) => setExpenseForm({ ...expenseForm, photos: e.target.files })}
                  />
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Upload Clinic / Pharmacy Invoices (Bills)</label>
                  <input
                    type="file"
                    multiple
                    accept="image/*,application/pdf"
                    className="modal-input"
                    onChange={(e) => setExpenseForm({ ...expenseForm, bills: e.target.files })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowCreateExpenseModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Publish Post
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL 3: RESOLVE RESCUE MISSION (Admin Only)
          ══════════════════════════════════════════════════════════════════ */}
      {showResolveModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Resolve Rescue Case</h3>
              <button className="btn-modal-close" onClick={() => setShowResolveModal(false)}>Close</button>
            </div>
            <form onSubmit={handleSubmitResolve}>
              <div className="modal-body">
                <div className="modal-form-group">
                  <label className="modal-form-label">Request ID *</label>
                  <input
                    type="text"
                    required
                    className="modal-input"
                    placeholder="Enter UUID of rescue request"
                    value={resolveForm.requestId}
                    onChange={(e) => setResolveForm({ ...resolveForm, requestId: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Expense Amount (Optional, ₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="modal-input"
                    placeholder="Leave blank or 0 if no deduction; amount deducts via FIFO & tags donors"
                    value={resolveForm.total_expense}
                    onChange={(e) => setResolveForm({ ...resolveForm, total_expense: e.target.value })}
                  />
                </div>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#FAFAFA] border border-black/8 text-xs font-medium text-[#171717] cursor-pointer mb-3">
                  <input
                    type="checkbox"
                    checked={resolveForm.show_in_raiser_rescues !== false}
                    onChange={(e) =>
                      setResolveForm({ ...resolveForm, show_in_raiser_rescues: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#22171a] rounded"
                  />
                  <span>Show this settled rescue in raiser&apos;s &quot;My Rescues&quot; section</span>
                </label>

                <div className="modal-form-group">
                  <label className="modal-form-label">Custom Message to Request Raiser (Email & Notification) *</label>
                  <textarea
                    rows={3}
                    required
                    className="modal-textarea"
                    placeholder="e.g. Max has been treated safely and shifted to foster care. Thank you for reporting!"
                    value={resolveForm.remarks}
                    onChange={(e) => setResolveForm({ ...resolveForm, remarks: e.target.value })}
                  />
                </div>

                <div className="modal-form-group">
                  <label className="modal-form-label">Upload Clinic Receipts / Bills (Optional)</label>
                  <input
                    type="file"
                    multiple
                    accept="image/*,application/pdf"
                    className="modal-input"
                    onChange={(e) => setResolveForm({ ...resolveForm, bills: e.target.files })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowResolveModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Resolve & Notify Raiser
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL 4: DONATE MODAL (Razorpay Checkout + Backend Verification)
          ══════════════════════════════════════════════════════════════════ */}
      {showDonateModal && (
        <DonateModal
          isOpen={showDonateModal}
          onClose={() => {
            setShowDonateModal(false);
            setDonateContext({ requestId: '', caseTitle: '', caseImage: '', animalType: '' });
          }}
          initialRequestId={donateContext.requestId}
          caseTitle={donateContext.caseTitle}
          caseImage={donateContext.caseImage}
          animalType={donateContext.animalType}
        />
      )}
    </AppLayout>
  );
}
