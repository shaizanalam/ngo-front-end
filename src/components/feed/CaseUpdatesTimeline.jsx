import { useState } from 'react';
import { History, ChevronDown, ChevronUp, Receipt } from 'lucide-react';
import { resolveMediaUrl } from '@/utils/mediaUrl';
import { ImageLightbox } from './ImageLightbox';

const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const fmtDateTime = (d) => {
  if (!d) return 'Recent';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return 'Recent';
  return dt.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/**
 * CaseUpdatesTimeline — Displays all follow-up recovery updates, extra expenses,
 * newly tagged donors, recovery images, and bills within a single post or resolved case card.
 */
export const CaseUpdatesTimeline = ({ updates = [], defaultExpanded = true, compact = false }) => {
  const list = Array.isArray(updates) ? updates : [];
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [lightboxState, setLightboxState] = useState(null);

  if (list.length === 0) return null;

  return (
    <div className="rounded-xl bg-[#FAFAFA] border border-black/8 p-3 space-y-2.5">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="text-xs font-semibold text-[#22171a] flex items-center gap-1.5">
          <History className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Case recovery updates ({list.length})</span>
        </span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-[#525252]" strokeWidth={1.5} />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-[#525252]" strokeWidth={1.5} />
        )}
      </button>

      {expanded && (
        <ol className="space-y-2.5 border-l-2 border-[#22171a]/25 pl-3 ml-1">
          {list.map((u, idx) => {
            const extraExp = Number(u.extra_expense || 0);
            const addedMedia = Array.isArray(u.added_media) ? u.added_media : [];
            const addedBills = Array.isArray(u.added_bills) ? u.added_bills : [];
            const tagged = Array.isArray(u.tagged_donors) ? u.tagged_donors : [];

            return (
              <li key={u.id || idx} className="bg-white rounded-lg border border-black/8 p-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono text-[11px] font-semibold text-[#22171a]">
                    Update #{idx + 1}{u.updated_by ? ` · ${u.updated_by}` : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {extraExp > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-[#9e4760]/12 text-[#85384f] font-mono tabular-nums font-semibold text-[11px]">
                        +{fmtINR(extraExp)}
                      </span>
                    )}
                    <span className="text-[11px] text-[#737373] font-mono tabular-nums">{fmtDateTime(u.created_at)}</span>
                  </div>
                </div>

                {u.note && (
                  <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-[#171717] leading-relaxed`}>
                    {u.note}
                  </p>
                )}

                {tagged.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {tagged.map((dn, di) => (
                      <span
                        key={`${u.id || idx}-dn-${di}`}
                        className="px-2 py-0.5 rounded-md bg-[#22171a]/8 border border-[#22171a]/15 text-[11px] font-medium font-mono tabular-nums text-[#22171a]"
                      >
                        {dn.name || 'Donor'}: {fmtINR(dn.amount_used)}
                      </span>
                    ))}
                  </div>
                )}

                {(addedMedia.length > 0 || addedBills.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {addedMedia.map((m, mi) => {
                      const src = resolveMediaUrl(typeof m === 'string' ? m : m?.url);
                      if (!src) return null;
                      const allUpdateImages = addedMedia
                        .map((item, idx2) => ({
                          url: resolveMediaUrl(typeof item === 'string' ? item : item?.url),
                          alt: `Update ${idx + 1} photo ${idx2 + 1}`,
                        }))
                        .filter((item) => Boolean(item.url));
                      return (
                        <button
                          key={`${u.id || idx}-m-${mi}`}
                          type="button"
                          onClick={() =>
                            setLightboxState({
                              images: allUpdateImages,
                              initialIndex: mi,
                              title: `Update #${idx + 1}`,
                            })
                          }
                          className="w-11 h-11 rounded-lg overflow-hidden border border-black/10 block shrink-0 hover:opacity-90 cursor-zoom-in"
                          title="Click for full view & zoom"
                        >
                          <img src={src} alt={`Update ${idx + 1} media`} className="w-full h-full object-cover" />
                        </button>
                      );
                    })}
                    {addedBills.map((b, bi) => {
                      const href = resolveMediaUrl(typeof b === 'string' ? b : b?.url);
                      if (!href) return null;
                      return (
                        <a
                          key={`${u.id || idx}-b-${bi}`}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#FAFAFA] border border-black/8 text-[11px] font-medium text-[#22171a] hover:underline"
                        >
                          <Receipt className="w-3 h-3 text-[#9e4760]" strokeWidth={1.5} />
                          <span>{b.name || `Bill #${bi + 1}`}</span>
                        </a>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {lightboxState && (
        <ImageLightbox
          images={lightboxState.images}
          initialIndex={lightboxState.initialIndex}
          title={lightboxState.title}
          onClose={() => setLightboxState(null)}
        />
      )}
    </div>
  );
};

export default CaseUpdatesTimeline;
