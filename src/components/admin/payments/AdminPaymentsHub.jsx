import React, { useState } from 'react';
import {
  BarChart3,
  HeartHandshake,
  Repeat,
  CreditCard,
  Calendar,
  Webhook,
  Mail,
} from 'lucide-react';
import AdminPaymentAnalytics from './AdminPaymentAnalytics';
import AdminAllDonations from './AdminAllDonations';
import AdminSubscriptionPlans from './AdminSubscriptionPlans';
import AdminAllPayments from './AdminAllPayments';
import AdminAllSubscriptions from './AdminAllSubscriptions';
import { AdminWebhookLogs, AdminEmailNotificationLogs } from './AdminWebhookAndEmailLogs';

const SUB_TABS = [
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'donations', label: 'All Donations', icon: HeartHandshake },
  { id: 'plans', label: 'Subscription Plans', icon: Repeat },
  { id: 'payments', label: 'All Payments & Refunds', icon: CreditCard },
  { id: 'subscriptions', label: 'All Subscriptions', icon: Calendar },
  { id: 'webhooks', label: 'Webhook Logs', icon: Webhook },
  { id: 'emails', label: 'Email Logs', icon: Mail },
];

export default function AdminPaymentsHub() {
  const [subTab, setSubTab] = useState('analytics');

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl p-1.5 border border-black/8 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#22171a] text-white font-semibold'
                  : 'text-[#525252] hover:text-[#171717] hover:bg-[#F4F4F5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'analytics' && <AdminPaymentAnalytics />}
      {subTab === 'donations' && <AdminAllDonations />}
      {subTab === 'plans' && <AdminSubscriptionPlans />}
      {subTab === 'payments' && <AdminAllPayments />}
      {subTab === 'subscriptions' && <AdminAllSubscriptions />}
      {subTab === 'webhooks' && <AdminWebhookLogs />}
      {subTab === 'emails' && <AdminEmailNotificationLogs />}
    </div>
  );
}
