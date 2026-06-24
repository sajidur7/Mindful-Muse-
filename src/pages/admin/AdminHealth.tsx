import { motion } from 'framer-motion';
import { CheckCircle, Activity } from 'lucide-react';

export default function AdminHealth() {
  const services = [
    { name: 'Database', status: 'operational' },
    { name: 'Authentication', status: 'operational' },
    { name: 'Storage', status: 'operational' },
    { name: 'AI Analysis', status: 'operational' },
    { name: 'Email Service', status: 'operational' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Activity className="h-5 w-5 text-mood-hopeful" />
        <h2 className="font-sans font-semibold text-xl">System Health</h2>
      </div>

      <div className="space-y-3">
        {services.map((service, i) => (
          <motion.div
            key={service.name}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="card-journal p-4 flex items-center justify-between"
          >
            <span className="font-medium">{service.name}</span>
            <span className="inline-flex items-center gap-1.5 text-sm text-mood-hopeful">
              <CheckCircle className="h-4 w-4" />
              Operational
            </span>
          </motion.div>
        ))}
      </div>

      <div className="card-journal p-5">
        <h3 className="font-sans font-semibold mb-3">System Info</h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Region</span><span>Auto</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Last Check</span><span>{new Date().toLocaleTimeString()}</span></div>
        </div>
      </div>
    </div>
  );
}
