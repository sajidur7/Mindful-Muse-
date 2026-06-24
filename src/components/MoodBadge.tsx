import { MOOD_CONFIG, type Mood } from '@/types/journal';

interface MoodBadgeProps {
  mood: Mood;
  size?: 'sm' | 'md';
}

export function MoodBadge({ mood, size = 'sm' }: MoodBadgeProps) {
  const config = MOOD_CONFIG[mood];
  return (
    <span className={`mood-pill ${config.colorClass} ${size === 'md' ? 'px-4 py-1.5 text-sm' : ''}`}>
      {config.emoji} {config.label}
    </span>
  );
}
