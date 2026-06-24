import { cn } from '@/lib/utils';
import type { TimelineEvent } from '@/types/clinical';
import { format } from 'date-fns';
import {
  Activity, BookOpen, FileText, StickyNote, AlertTriangle, Pill, ShieldAlert, ClipboardList, Sparkles,
} from 'lucide-react';

const icons = {
  mood: Activity,
  journal: BookOpen,
  ai_analysis: Sparkles,
  assessment: FileText,
  note: StickyNote,
  alert: AlertTriangle,
  medication: Pill,
  warning: ShieldAlert,
  audit: ClipboardList,
};

const colors = {
  mood: 'bg-[rgba(83,71,206,0.1)] text-[#5347CE]',
  journal: 'bg-[rgba(136,124,253,0.15)] text-[#887CFD]',
  ai_analysis: 'bg-violet-50 text-violet-600',
  assessment: 'bg-emerald-50 text-emerald-600',
  note: 'bg-slate-100 text-slate-600',
  alert: 'bg-rose-50 text-rose-600',
  medication: 'bg-blue-50 text-blue-600',
  warning: 'bg-orange-50 text-orange-600',
  audit: 'bg-gray-100 text-gray-600',
};

export function PatientTimeline({ events, loading }: { events: TimelineEvent[]; loading?: boolean }) {
  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>No timeline events yet.</p>
      </div>
    );
  }

  return (
    <div className="relative space-y-0">
      <div className="absolute left-5 top-2 bottom-2 w-px bg-border" />
      {events.map((event) => {
        const Icon = icons[event.type as keyof typeof icons] ?? FileText;
        const colorClass = colors[event.type as keyof typeof colors] ?? colors.note;
        return (
          <div key={event.id} className="relative flex gap-4 pb-6">
            <div className={cn('relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0', colorClass)}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="flex-1 pt-1">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-sm">{event.title}</p>
                <time className="text-xs text-muted-foreground shrink-0">
                  {format(new Date(event.created_at), 'MMM d, yyyy')}
                </time>
              </div>
              {event.description && (
                <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{event.description}</p>
              )}
              {event.risk_level && (
                <span className={cn(
                  'inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-medium',
                  event.risk_level === 'critical' || event.risk_level === 'high'
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-muted text-muted-foreground'
                )}>
                  {event.risk_level} risk
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
