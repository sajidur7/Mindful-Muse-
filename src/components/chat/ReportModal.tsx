import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const REPORT_REASONS = [
  'Inappropriate language',
  'Harassment or bullying',
  'Spam or scam',
  'Sharing personal information',
  'Other',
];

type ReportModalProps = {
  isOpen: boolean;
  onClose: () => void;
  matchId: string;
  reporterId: string;
  reportedUserId: string;
};

export function ReportModal({ isOpen, onClose, matchId, reporterId, reportedUserId }: ReportModalProps) {
  const [selectedReason, setSelectedReason] = useState('');
  const [loading, setLoading] = useState(false);

  const submitReport = async () => {
    if (!selectedReason) {
      toast.error('Please select a reason');
      return;
    }

    setLoading(true);
    const { error } = await supabase.from('chat_reports').insert({
      match_id: matchId,
      reporter_id: reporterId,
      reported_user_id: reportedUserId,
      reason: selectedReason,
    });

    if (error) {
      toast.error('Failed to submit report');
    } else {
      toast.success('Report submitted. Thank you for keeping the community safe.');
      onClose();
    }
    setLoading(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="bg-card rounded-2xl p-6 w-full max-w-sm shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                <h3 className="text-lg font-sans font-semibold">Report User</h3>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-full hover:bg-accent">
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-muted-foreground mb-4">
              Why are you reporting this user?
            </p>

            <div className="space-y-2 mb-6">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  onClick={() => setSelectedReason(reason)}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${
                    selectedReason === reason
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <span className="text-sm">{reason}</span>
                </button>
              ))}
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={onClose} className="flex-1">
                Cancel
              </Button>
              <Button
                onClick={submitReport}
                disabled={!selectedReason || loading}
                className="flex-1 bg-destructive hover:bg-destructive/90"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Report'}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
