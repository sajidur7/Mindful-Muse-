import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Download, Printer, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { StatCard } from '@/components/clinical/StatCard';
import { useDoctorProfile } from '@/hooks/useClinical';
import { supabase } from '@/integrations/supabase/client';
import { fetchPatientReportData, printPatientReport } from '@/lib/generatePatientReport';
import { AlertTriangle, FileText, Activity } from 'lucide-react';

export default function DoctorReports() {
  const { doctor } = useDoctorProfile();
  const [stats, setStats] = useState({ patients: 0, active: 0, highRisk: 0, pending: 0, resolved: 0 });
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!doctor?.id) return;
    const load = async () => {
      const { data: rels } = await supabase
        .from('doctor_patient_relationships')
        .select('patient_id, patients(id, patient_id, profiles:user_id(full_name))')
        .eq('doctor_id', doctor.id).eq('status', 'active');
      setPatients(rels || []);
      const ids = rels?.map((r) => r.patient_id) || [];

      const [alerts, assessments, resolved] = await Promise.all([
        supabase.from('crisis_alerts').select('risk_level').eq('doctor_id', doctor.id).in('status', ['pending', 'sent']),
        supabase.from('assessments').select('id', { count: 'exact' }).in('patient_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']).eq('status', 'pending'),
        supabase.from('crisis_alerts').select('id', { count: 'exact' }).eq('doctor_id', doctor.id).eq('status', 'resolved'),
      ]);

      setStats({
        patients: ids.length,
        active: ids.length,
        highRisk: alerts.data?.filter((a) => ['high', 'critical'].includes(a.risk_level)).length || 0,
        pending: assessments.count || 0,
        resolved: resolved.count || 0,
      });
    };
    load();
  }, [doctor?.id]);

  const exportReport = async () => {
    if (!doctor?.id || !selectedPatient) {
      toast.error('Select a patient');
      return;
    }
    setExporting(true);
    try {
      const data = await fetchPatientReportData(selectedPatient, doctor.id);
      if (!data) {
        toast.error('Could not load patient data');
        return;
      }
      printPatientReport(data);
      toast.success('Report opened — use Print to save as PDF');
    } catch (e: any) {
      toast.error(e.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <div>
          <p className="text-[12px] font-semibold text-[#7b68ee] uppercase tracking-wide mb-1">Reports</p>
          <h1 className="mm-display text-[34px] tracking-tight">Reports & Analytics</h1>
          <p className="text-[14px] text-[#646464] mt-1">Clinical overview and patient report export.</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          <StatCard title="Total Patients" value={stats.patients} icon={Users} />
          <StatCard title="High Risk Patients" value={stats.highRisk} icon={AlertTriangle} variant={stats.highRisk > 0 ? 'danger' : 'default'} />
          <StatCard title="Pending Assessments" value={stats.pending} icon={FileText} />
          <StatCard title="Active Patients" value={stats.active} icon={Activity} />
          <StatCard title="Resolved Alerts" value={stats.resolved} icon={AlertTriangle} />
        </div>

        <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
          <CardHeader><CardTitle className="mm-display text-[17px]">Export Patient Report</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-[14px] text-[#646464]">
              Generate a professional report including mood trends, assessments, risk history, and clinical notes.
            </p>
            <div className="max-w-md">
              <Label className="text-[13px]">Select Patient</Label>
              <Select value={selectedPatient} onValueChange={setSelectedPatient}>
                <SelectTrigger className="rounded-xl mt-1.5 border-[#e0e0e0]">
                  <SelectValue placeholder="Choose patient" />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p: any) => (
                    <SelectItem key={p.patient_id} value={p.patient_id}>
                      {p.patients?.profiles?.full_name} ({p.patients?.patient_id})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={exportReport} disabled={exporting || !selectedPatient} className="mm-btn-primary inline-flex items-center gap-2 disabled:opacity-50">
                <Printer className="h-4 w-4" />
                {exporting ? 'Loading...' : 'Print / Save as PDF'}
              </button>
              <button type="button" onClick={exportReport} disabled={exporting || !selectedPatient} className="mm-btn-secondary inline-flex items-center gap-2 disabled:opacity-50">
                <Download className="h-4 w-4" />
                Export Report
              </button>
            </div>
            <p className="text-[11px] text-[#7a7a7a]">
              Use your browser's Print dialog and select "Save as PDF" for a downloadable file.
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
          <CardHeader><CardTitle className="mm-display text-[17px]">Individual Patient Reports</CardTitle></CardHeader>
          <CardContent>
            <p className="text-[14px] text-[#646464] mb-4">
              View detailed timelines and analytics on each patient's profile page.
            </p>
            <Link to="/doctor/patients" className="mm-link text-[14px]">Go to Patient Management →</Link>
          </CardContent>
        </Card>
      </motion.div>
    </DoctorLayout>
  );
}
