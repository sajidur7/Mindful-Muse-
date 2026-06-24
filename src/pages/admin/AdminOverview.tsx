import { motion } from 'framer-motion';
import { useAdminStats } from '@/hooks/useSupabase';
import { Users, BookOpen, AlertTriangle, ShieldAlert, XCircle, UserCheck } from 'lucide-react';

export default function AdminOverview() {
  const { data: stats, isLoading } = useAdminStats();

  if (isLoading) {
    return <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;
  }

  const cards = [
    { icon: Users, label: 'Total Users', value: stats?.totalUsers ?? 0, color: 'text-primary' },
    { icon: UserCheck, label: 'Active Users', value: stats?.activeUsers ?? 0, color: 'text-mood-hopeful' },
    { icon: XCircle, label: 'Blocked Users', value: stats?.blockedUsers ?? 0, color: 'text-destructive' },
    { icon: BookOpen, label: 'Total Entries', value: stats?.totalEntries ?? 0, color: 'text-primary' },
    { icon: AlertTriangle, label: 'Total Alerts', value: stats?.totalAlerts ?? 0, color: 'text-mood-anxious' },
    { icon: ShieldAlert, label: 'Critical Alerts', value: stats?.criticalAlerts ?? 0, color: 'text-destructive' },
  ];

  return (
    <div className="space-y-6">
      <h2 className="font-sans font-semibold text-xl">Platform Overview</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {cards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="card-journal p-5"
          >
            <card.icon className={`h-5 w-5 ${card.color} mb-2`} />
            <p className="text-2xl font-bold">{card.value}</p>
            <p className="text-xs text-muted-foreground">{card.label}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
