import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '@/store/authStore';
import { AppLayout } from '@/components/layout/AppLayout';
import { PostFeed } from '@/components/feed/PostFeed';
import DonateModal from '@/components/payments/DonateModal';
import { Heart, ArrowLeft } from 'lucide-react';

export default function FundedRescuesPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [showDonateModal, setShowDonateModal] = useState(false);
  const [donateContext, setDonateContext] = useState({ requestId: '', caseTitle: '', caseImage: '', animalType: '' });

  return (
    <AppLayout onOpenSos={() => navigate('/feed')}>
      {/* ── Top Header Banner ──────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-black/8 shadow-xs mb-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#22171a] text-white flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-semibold text-[#171717] tracking-tight">
                  My Funded Rescues
                </h1>
                <span className="hidden xs:inline-flex px-2 py-0.5 rounded-md bg-[#22171a]/8 text-[#22171a] border border-[#22171a]/15 text-[11px] font-medium font-mono">
                  FIFO Ledger
                </span>
              </div>
              <p className="text-xs text-[#525252] mt-1">
                Treatments, vet visits, and supplies paid for by your donations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setDonateContext({ requestId: '', caseTitle: '', caseImage: '', animalType: '' });
                setShowDonateModal(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5 fill-white text-white" strokeWidth={1.5} />
              <span>Donate Care</span>
            </button>
            <button
              onClick={() => navigate('/feed')}
              className="px-3.5 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#171717] border border-black/10 text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Feed</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Funded Rescues Feed ────────────────────────────────────────────── */}
      <PostFeed
        user={user}
        initialMode="funded"
        hideModeBar={true}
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

      {/* ── Razorpay Donate Care Modal ─────────────────────────────────────── */}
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
