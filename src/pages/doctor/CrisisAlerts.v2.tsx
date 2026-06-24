import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { useDoctorProfile } from '@/hooks/useClinical';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

export default function CrisisAlerts() {
  const { doctor } = useDoctorProfile();
  const [alerts, setAlerts] = useState<any[]>([]);

  const load = async () => {
    if (!doctor?.id) return;
    const { data } = await supabase
      .from('crisis_alerts')
      .select('*, patients(patient_id, name, email)')
      .eq('doctor_id', doctor.id)
      .order('created_at', { ascending: false });
    setAlerts(data || []);
  };

  useEffect(() => { load(); }, [doctor?.id]);

  const acknowledge = async (id: string) => {
    const { error } = await supabase.from('crisis_alerts').update({ status: 'acknowledged' }).eq('id', id);
    if (error) toast.error(error.message);
    else { toast.success('Alert acknowledged'); load(); }
  };

  const resolve = async (id: string) => {
    const { error } = await supabase.from('crisis_alerts').update({
      status: 'resolved',
      resolved_at: new Date().toISOString(),
    }).eq('id', id);
    if (error) toast.error(error.message);
    else { toast.success('Alert resolved'); load(); }
  };

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold">Crisis Alerts</h1>
          <p className="text-muted-foreground mt-1">High-risk indicators from your assigned patients.</p>
        </div>

        {alerts.length === 0 ? (
          <Card className="rounded-2xl">
            <CardContent className="py-16 text-center text-muted-foreground">No crisis alerts for your patients.</CardContent>
          </Card>
        ) : (
          alerts.map((a) => (
            <Card
              key={a.id}
              className={cn(
                'rounded-2xl overflow-hidden',
                ['high', 'critical'].includes(a.risk_level) && a.status === 'pending' && 'border-destructive/60'
              )}
            >
              <div className={cn(
                'px-5 py-3 flex items-center gap-2',
                a.risk_level === 'critical' ? 'bg-destructive/10' : 'bg-amber-50 dark:bg-amber-950/30'
              )}>
                <AlertTriangle className={cn('h-5 w-5', a.risk_level === 'critical' ? 'text-destructive' : 'text-amber-600')} />
                <span className="font-semibold text-sm">
                  {a.risk_level === 'critical' ? '⚠ Critical Risk Alert' : '⚠ High Risk Alert'}
                </span>
                <RiskBadge level={a.risk_level} className="ml-auto" />
              </div>
              <CardContent className="p-5 space-y-3">
                <div className="grid sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground text-xs uppercase tracking-wide">Patient</p>
                    <p className="font-semibold">{a.patients?.name || 'Unknown'}</p>
                    <p className="font-mono text-primary">{a.patients?.patient_id}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs uppercase tracking-wide">Created</p>
                    <p className="font-medium">{formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}</p>
                    <p className="text-xs text-muted-foreground capitalize">Status: {a.status}</p>
                  </div>
                </div>
                {a.summary && (
                  <div className="bg-muted/50 rounded-xl p-3 text-sm">
                    <p className="text-muted-foreground text-xs mb-1">Analysis</p>
                    <p>{a.summary}</p>
                  </div>
                )}
                <div className="flex gap-2 pt-1">
                  {a.status === 'pending' && (
                    <Button size="sm" variant="outline" className="rounded-xl" onClick={() => acknowledge(a.id)}>
                      Acknowledge
                    </Button>
                  )}
                  {a.status !== 'resolved' && (
                    <Button size="sm" className="gradient-primary border-0 rounded-xl" onClick={() => resolve(a.id)}>
                      Mark Resolved
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </motion.div>
    </DoctorLayout>
  );
}
