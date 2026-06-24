import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';

export default function AdminAllAlerts() {
  const [alerts, setAlerts] = useState<any[]>([]);

  useEffect(() => {
    supabase.from('crisis_alerts')
      .select('*, patients(patient_id, name), doctors(name, doctor_id)')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setAlerts(data || []));
  }, []);

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Platform-wide high-risk indicators across all doctors.
        </p>

        <div className="space-y-2">
          {alerts.length === 0 ? (
            <MMCard><MMEmptyState message="No crisis alerts on the platform." /></MMCard>
          ) : alerts.map((a) => (
            <MMCard key={a.id}>
              <MMCardBody>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <RiskBadge level={a.risk_level} />
                  <span className="text-[11px] capitalize text-[var(--cu-slate)] px-2 py-0.5 rounded-full bg-[var(--cu-paper)]">{a.status}</span>
                </div>
                <p className="text-[15px] font-medium">{a.patients?.name} <span className="font-mono text-[var(--cu-ink)] text-[13px]">({a.patients?.patient_id})</span></p>
                <p className="text-[13px] text-[var(--cu-slate)] mt-1">Doctor: {a.doctors?.name || 'Unassigned'} · {a.doctors?.doctor_id}</p>
                {a.summary && <p className="text-[14px] mt-2 leading-relaxed">{a.summary}</p>}
                <p className="text-[11px] text-[#7a7a7a] mt-2">{format(new Date(a.created_at), 'PPp')}</p>
              </MMCardBody>
            </MMCard>
          ))}
        </div>
      </motion.div>
    </SuperAdminLayout>
  );
}
