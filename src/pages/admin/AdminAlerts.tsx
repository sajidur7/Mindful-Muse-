import { motion } from 'framer-motion';
import { useAdminAlerts } from '@/hooks/useSupabase';
import { AlertTriangle, CheckCircle, Clock, XCircle } from 'lucide-react';

export default function AdminAlerts() {
  const { data: alerts = [], isLoading } = useAdminAlerts();

  const statusIcon: Record<string, React.ReactNode> = {
    sent: <CheckCircle className="h-4 w-4 text-mood-hopeful" />,
    pending: <Clock className="h-4 w-4 text-mood-anxious" />,
    failed: <XCircle className="h-4 w-4 text-destructive" />,
    logged_locally: <AlertTriangle className="h-4 w-4 text-mood-anxious" />,
  };

  const riskColor: Record<string, string> = {
    low: 'bg-mood-hopeful/10 text-mood-hopeful',
    medium: 'bg-mood-anxious/10 text-mood-anxious',
    high: 'bg-mood-angry/10 text-mood-angry',
    critical: 'bg-destructive/10 text-destructive',
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-5 w-5 text-mood-anxious" />
        <h2 className="font-sans font-semibold text-xl">Alerts ({alerts.length})</h2>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : alerts.length === 0 ? (
        <div className="card-journal p-8 text-center"><p className="text-muted-foreground">No alerts yet</p></div>
      ) : (
        <div className="card-journal overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50">
                  <th className="text-left p-4 font-medium text-muted-foreground">Risk Level</th>
                  <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                  <th className="text-left p-4 font-medium text-muted-foreground">Trusted Email</th>
                  <th className="text-left p-4 font-medium text-muted-foreground">Date</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert, i) => (
                  <motion.tr key={alert.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b border-border/30 last:border-0">
                    <td className="p-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${riskColor[alert.risk_level] || ''}`}>
                        {alert.risk_level}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center gap-1.5 capitalize">
                        {statusIcon[alert.status]} {alert.status}
                      </span>
                    </td>
                    <td className="p-4 text-muted-foreground">{alert.trusted_email || '—'}</td>
                    <td className="p-4 text-muted-foreground">
                      {new Date(alert.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
