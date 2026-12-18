import { useEffect, useRef, useState } from 'react';
import { X, Plus, Receipt, Image as ImageIcon, Trash2, CheckCircle2, Loader2 } from 'lucide-react';
import { postAPI, rescueAPI } from '@/services/api';
import { resolveMediaUrl, extractMediaItems, extractBillItems, extractTaggedDonors } from '@/utils/mediaUrl';

const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const VALID_ANIMAL_TYPES = ['dog', 'cat', 'cow', 'bird', 'other', 'none'];

const normalizeAnimalType = (raw) => {
  const val = String(raw || 'none').trim().toLowerCase();
  return VALID_ANIMAL_TYPES.includes(val) ? val : 'none';
};

/**
 * EditCaseModal — Modal for Admins to edit any Post or Resolved Rescue Case:
 *   - Edit title & description / resolution remarks
 *   - Add an update note describing the recovery / follow-up
 *   - Add extra expense (deducted via FIFO, tagging & notifying new donors)
 *   - Retain or remove existing recovery photos & bills, and upload additional photos/bills
 */
export const EditCaseModal = ({ item, mode = 'post', onClose, onSaved }) => {
  const titleInputRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const isResolved = mode === 'resolved' || item?.source_type === 'rescue_resolution';

  const initialPhotos = extractMediaItems(item).map((m) => ({
    url: m.rawUrl || m.url,
    displayUrl: m.url || resolveMediaUrl(m.rawUrl),
    name: m.name || 'Photo',
  }));
  const initialBills = extractBillItems(item).map((b, i) => ({
    url: b.rawUrl || b.url,
    displayUrl: b.url || resolveMediaUrl(b.rawUrl),
    name: b.name || `Bill #${i + 1}`,
  }));
  const existingDonors = extractTaggedDonors(item);
  const existingUpdates = Array.isArray(item?.case_updates) ? item.case_updates : [];
  const currentTotalExpense = Number(item?.total_expense ?? item?.expense_amount ?? 0);

  const [title, setTitle] = useState(item?.title || (isResolved ? 'Emergency Rescue Case' : ''));
  const [content, setContent] = useState(
    isResolved ? (item?.admin_remarks || item?.content || '') : (item?.content || '')
  );
  const [animalType, setAnimalType] = useState(() => normalizeAnimalType(item?.animal_type));
  const [updateNote, setUpdateNote] = useState('');
  const [extraExpense, setExtraExpense] = useState('');
  const [hospitalName, setHospitalName] = useState('');

  const [retainedPhotoUrls, setRetainedPhotoUrls] = useState(() => initialPhotos.map((p) => p.url));
  const [retainedBillUrls, setRetainedBillUrls] = useState(() => initialBills.map((b) => b.url));
  const [newPhotos, setNewPhotos] = useState([]);
  const [newBills, setNewBills] = useState([]);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  savingRef.current = saving;

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    titleInputRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !savingRef.current) {
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleRetainPhoto = (url) => {
    setRetainedPhotoUrls((prev) =>
      prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]
    );
  };

  const toggleRetainBill = (url) => {
    setRetainedBillUrls((prev) =>
      prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]
    );
  };

  const handleCloseSafe = () => {
    if (!saving) onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const trimmedTitle = title.trim();
    if (!isResolved && trimmedTitle.length < 1) {
      setError('Post title is required.');
      titleInputRef.current?.focus();
      return;
    }

    const expVal = String(extraExpense).trim() === '' ? 0 : Number(extraExpense);
    if (Number.isNaN(expVal) || expVal < 0) {
      setError('Extra expense must be 0 or a positive number.');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      if (trimmedTitle) fd.append('title', trimmedTitle);
      if (updateNote.trim()) fd.append('update_note', updateNote.trim());
      if (expVal > 0) fd.append('extra_expense', String(expVal));

      if (isResolved) {
        const targetRequestId = item?.request_id || item?.id;
        if (!targetRequestId) {
          throw new Error('Missing rescue case ID.');
        }
        fd.append('admin_remarks', content.trim());
        if (hospitalName.trim()) fd.append('hospital_name', hospitalName.trim());
        fd.append('retained_media', JSON.stringify(retainedPhotoUrls));
        fd.append('retained_bills', JSON.stringify(retainedBillUrls));
        newPhotos.forEach((file) => fd.append('photos', file));
        newBills.forEach((file) => fd.append('bills', file));

        const res = await rescueAPI.updateResolved(targetRequestId, fd);
        const updated = res.data?.data;
        setSuccessMsg(
          expVal > 0
            ? 'Case updated. Extra expense deducted via FIFO and new donors tagged.'
            : 'Resolved case updated successfully.'
        );
        window.dispatchEvent(
          new CustomEvent('helpit:rescue-resolved', { detail: { requestId: targetRequestId, data: updated } })
        );
        await onSaved?.(updated);
        onCloseRef.current?.();
      } else {
        if (!item?.id) {
          throw new Error('Missing post ID.');
        }
        fd.append('content', content);
        fd.append('animal_type', normalizeAnimalType(animalType));
        fd.append('retained_media', JSON.stringify([...retainedPhotoUrls, ...retainedBillUrls]));
        newPhotos.forEach((file) => fd.append('photos', file));
        newBills.forEach((file) => fd.append('bills', file));

        const res = await postAPI.updatePost(item.id, fd);
        const updated = res.data?.data;
        setSuccessMsg(
          expVal > 0
            ? 'Post updated. Extra expense deducted via FIFO and new donors tagged.'
            : 'Post updated successfully.'
        );
        window.dispatchEvent(
          new CustomEvent('helpit:post-updated', { detail: { postId: item.id, data: updated } })
        );
        await onSaved?.(updated);
        onCloseRef.current?.();
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to save updates.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={handleCloseSafe}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-case-dialog-title"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-black/10 p-6 shadow-xl text-[#171717] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-black/8 pb-3">
          <div>
            <h2 id="edit-case-dialog-title" className="text-base font-semibold text-[#171717] flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#9e4760]" strokeWidth={1.5} />
              {isResolved ? 'Edit Resolved Case & Add Updates' : 'Edit Post & Add Case Updates'}
            </h2>
            <p className="text-xs text-[#525252] mt-0.5">
              Add extra expense (FIFO deduction &amp; new donor tagging), medical bills, and recovery images
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleCloseSafe}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-black/10 text-[#525252] flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50 transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Current Expense, Updates Count & Tagged Donors Summary */}
        <div className="p-3 rounded-xl bg-[#FAFAFA] border border-black/8 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="font-medium text-[#525252]">Current Recorded Expense</span>
            <div className="flex items-center gap-2">
              {existingUpdates.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#22171a]/8 text-[#22171a] font-mono tabular-nums font-medium text-[11px]">
                  {existingUpdates.length} Update{existingUpdates.length > 1 ? 's' : ''}
                </span>
              )}
              <span className="font-mono tabular-nums font-semibold text-[#22171a] text-sm">{fmtINR(currentTotalExpense)}</span>
            </div>
          </div>
          {existingDonors.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-black/8">
              <span className="text-[11px] font-medium text-[#525252] mr-1">Tagged Donors:</span>
              {existingDonors.map((d, idx) => (
                <span
                  key={`cur-donor-${idx}`}
                  className="px-2 py-0.5 rounded-md bg-white border border-black/8 text-[11px] font-medium text-[#525252]"
                >
                  {d.name}: <strong className="font-mono tabular-nums text-[#22171a]">{fmtINR(d.amount)}</strong>
                </span>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <div>
            <label htmlFor="edit-case-title" className="text-xs font-medium text-[#171717] block mb-1">
              Case / Post Title {!isResolved ? '*' : '(Optional)'}
            </label>
            <input
              ref={titleInputRef}
              id="edit-case-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter case or post title"
              className="w-full text-sm px-3.5 py-2 bg-white border border-black/12 rounded-lg text-[#171717] outline-none focus:border-[#22171a]"
            />
          </div>

          {!isResolved && (
            <div>
              <label htmlFor="edit-case-animal" className="text-xs font-medium text-[#171717] block mb-1">
                Animal Type
              </label>
              <select
                id="edit-case-animal"
                value={animalType}
                onChange={(e) => setAnimalType(e.target.value)}
                className="w-full text-sm px-3.5 py-2 bg-white border border-black/12 rounded-lg text-[#171717] outline-none focus:border-[#22171a]"
              >
                <option value="dog">Dog</option>
                <option value="cat">Cat</option>
                <option value="cow">Cow</option>
                <option value="bird">Bird</option>
                <option value="other">Other</option>
                <option value="none">General / None</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="edit-case-content" className="text-xs font-medium text-[#171717] block mb-1">
              {isResolved ? 'Resolution Summary / Admin Remarks' : 'Case Description / Content'}
            </label>
            <textarea
              id="edit-case-content"
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full text-sm px-3.5 py-2 bg-white border border-black/12 rounded-lg text-[#171717] outline-none focus:border-[#22171a] resize-y"
            />
          </div>

          {/* Update Note + Extra Expense */}
          <div className="p-3.5 rounded-xl bg-[#22171a]/5 border border-[#22171a]/15 space-y-3">
            <p className="text-xs font-semibold text-[#22171a] flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
              Add New Case Update &amp; Extra Expense
            </p>
            <div>
              <label htmlFor="edit-update-note" className="text-xs font-medium text-[#525252] block mb-1">
                Recovery Update Note (Shown in Case Updates Timeline)
              </label>
              <textarea
                id="edit-update-note"
                rows={2}
                value={updateNote}
                onChange={(e) => setUpdateNote(e.target.value)}
                placeholder="e.g. Follow-up vet dressing, antibiotics, and recovery progress..."
                className="w-full text-sm px-3.5 py-2 bg-white border border-black/12 rounded-lg text-[#171717] outline-none focus:border-[#22171a] resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-extra-expense" className="text-xs font-medium text-[#525252] block mb-1">
                  Extra Expense to Deduct (Optional, ₹)
                </label>
                <input
                  id="edit-extra-expense"
                  type="number"
                  step="0.01"
                  min={0}
                  value={extraExpense}
                  onChange={(e) => setExtraExpense(e.target.value)}
                  placeholder="0 (deducts via FIFO & tags donors)"
                  className="w-full text-sm font-mono tabular-nums px-3.5 py-2 bg-white border border-black/12 rounded-lg text-[#171717] outline-none focus:border-[#22171a]"
                />
              </div>
              {isResolved && (
                <div>
                  <label htmlFor="edit-hospital-name" className="text-xs font-medium text-[#525252] block mb-1">
                    Hospital / Clinic Name (Optional)
                  </label>
                  <input
                    id="edit-hospital-name"
                    type="text"
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    placeholder="e.g. City Vet Care"
                    className="w-full text-sm px-3.5 py-2 bg-white border border-black/12 rounded-lg text-[#171717] outline-none focus:border-[#22171a]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Existing & New Recovery Images */}
          <div className="space-y-2">
            <label htmlFor="edit-add-photos" className="text-xs font-medium text-[#171717] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
              Add More Recovery Images ({retainedPhotoUrls.length} existing kept)
            </label>
            {initialPhotos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {initialPhotos.map((p, idx) => {
                  const kept = retainedPhotoUrls.includes(p.url);
                  return (
                    <button
                      key={`keep-p-${idx}`}
                      type="button"
                      onClick={() => toggleRetainPhoto(p.url)}
                      className={`relative w-14 h-14 rounded-lg overflow-hidden border-2 transition-opacity cursor-pointer ${
                        kept ? 'border-[#22171a]' : 'border-rose-400 opacity-45'
                      }`}
                      title={kept ? 'Click to remove this photo' : 'Click to restore this photo'}
                    >
                      <img src={p.displayUrl} alt={p.name} className="w-full h-full object-cover" />
                      <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-white/90 text-[10px] flex items-center justify-center shadow">
                        {kept ? <CheckCircle2 className="w-3 h-3 text-[#22171a]" strokeWidth={1.5} /> : <Trash2 className="w-3 h-3 text-rose-600" strokeWidth={1.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <input
              id="edit-add-photos"
              type="file"
              multiple
              accept="image/*,video/*"
              onChange={(e) => setNewPhotos(Array.from(e.target.files || []))}
              className="w-full text-xs text-[#525252] file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-black/10 file:text-xs file:font-medium file:bg-[#FAFAFA] file:text-[#171717] cursor-pointer"
            />
            {newPhotos.length > 0 && (
              <p className="text-[11px] font-medium text-[#22171a] tabular-nums">
                {newPhotos.length} recovery image{newPhotos.length > 1 ? 's' : ''} selected
              </p>
            )}
          </div>

          {/* Existing & New Bills */}
          <div className="space-y-2">
            <label htmlFor="edit-add-bills" className="text-xs font-medium text-[#171717] flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
              Add More Bills / Invoices ({retainedBillUrls.length} existing kept)
            </label>
            {initialBills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {initialBills.map((b, idx) => {
                  const kept = retainedBillUrls.includes(b.url);
                  return (
                    <button
                      key={`keep-b-${idx}`}
                      type="button"
                      onClick={() => toggleRetainBill(b.url)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                        kept
                          ? 'bg-white border-[#22171a]/30 text-[#22171a]'
                          : 'bg-rose-50 border-rose-200 text-rose-600 line-through'
                      }`}
                    >
                      <span>{b.name}</span>
                      {!kept && <Trash2 className="w-3 h-3" strokeWidth={1.5} />}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              id="edit-add-bills"
              type="file"
              multiple
              accept="image/*,.pdf"
              onChange={(e) => setNewBills(Array.from(e.target.files || []))}
              className="w-full text-xs text-[#525252] file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-black/10 file:text-xs file:font-medium file:bg-[#FAFAFA] file:text-[#171717] cursor-pointer"
            />
            {newBills.length > 0 && (
              <p className="text-[11px] font-medium text-[#22171a] tabular-nums">
                {newBills.length} bill file{newBills.length > 1 ? 's' : ''} selected
              </p>
            )}
          </div>

          {error && (
            <div role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
          {successMsg && (
            <div role="status" className="text-xs font-medium text-[#22171a] bg-[#22171a]/10 border border-[#22171a]/20 rounded-lg px-3 py-2">
              {successMsg}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[44px] text-xs font-semibold bg-[#22171a] hover:bg-[#2a181c] text-white py-2.5 rounded-lg disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Update…</span>
                </>
              ) : (
                <span>Save Update &amp; Tag Donors</span>
              )}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleCloseSafe}
              className="min-h-[44px] px-5 text-xs font-medium bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/10 text-[#525252] py-2.5 rounded-lg cursor-pointer disabled:opacity-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditCaseModal;
