import { motion } from 'framer-motion';
import { PatientLayout } from '@/layouts/PatientLayout';
import { MMCard, MMCardHeader, MMCardBody } from '@/components/design/MMPageHeader';
import { PatientTimeline } from '@/components/clinical/PatientTimeline';
import { usePatientProfile, usePatientTimeline } from '@/hooks/useClinical';

export default function PatientReports() {
  const { patient } = usePatientProfile();
  const { events, loading } = usePatientTimeline(patient?.id);

  return (
    <PatientLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pb-20 lg:pb-0">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Complete chronological record of your mental health activity.
        </p>

        <MMCard>
          <MMCardHeader title="All Events" />
          <MMCardBody>
            <PatientTimeline events={events} loading={loading} />
          </MMCardBody>
        </MMCard>
      </motion.div>
    </PatientLayout>
  );
}
