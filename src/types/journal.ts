export type Mood = 'happy' | 'sad' | 'anxious' | 'neutral' | 'angry' | 'hopeful' | 'lonely' | 'overwhelmed';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface JournalEntry {
  id: string;
  userId: string;
  title?: string;
  content: string;
  images: string[];
  createdAt: string;
  updatedAt: string;
  analysis?: MoodAnalysis;
}

export interface MoodAnalysis {
  id: string;
  journalEntryId: string;
  primaryMood: Mood;
  confidence: number;
  intensity: number;
  riskLevel: RiskLevel;
  sentimentScore: number;
  recommendation: string;
  quote: string;
  aiSummary: string;
  secondaryCues: string[];
  imageCategory?: string;
}

export interface SavedQuote {
  id: string;
  userId: string;
  quoteText: string;
  sourceMood: Mood;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  photoUrl?: string;
  trustedContactEmail?: string;
  trustedContactPhone?: string;
  createdAt: string;
}

export interface Streak {
  current: number;
  longest: number;
  lastEntryDate: string;
}

export interface MoodTrendPoint {
  date: string;
  mood: Mood;
  sentimentScore: number;
}

export interface Alert {
  id: string;
  userId: string;
  journalEntryId: string;
  trustedEmail: string;
  riskLevel: RiskLevel;
  status: 'sent' | 'failed' | 'pending';
  sentAt: string;
}

export const MOOD_CONFIG: Record<Mood, { label: string; emoji: string; colorClass: string }> = {
  happy: { label: 'Happy', emoji: '😊', colorClass: 'bg-mood-happy text-foreground' },
  sad: { label: 'Sad', emoji: '😢', colorClass: 'bg-mood-sad text-primary-foreground' },
  anxious: { label: 'Anxious', emoji: '😰', colorClass: 'bg-mood-anxious text-foreground' },
  neutral: { label: 'Neutral', emoji: '😐', colorClass: 'bg-mood-neutral text-primary-foreground' },
  angry: { label: 'Angry', emoji: '😡', colorClass: 'bg-mood-angry text-primary-foreground' },
  hopeful: { label: 'Hopeful', emoji: '🌱', colorClass: 'bg-mood-hopeful text-primary-foreground' },
  lonely: { label: 'Lonely', emoji: '🥀', colorClass: 'bg-mood-lonely text-primary-foreground' },
  overwhelmed: { label: 'Overwhelmed', emoji: '😵', colorClass: 'bg-mood-overwhelmed text-primary-foreground' },
};

export const MOOD_COLORS: Record<Mood, string> = {
  happy: 'hsl(45, 95%, 55%)',
  sad: 'hsl(220, 60%, 55%)',
  anxious: 'hsl(30, 90%, 55%)',
  neutral: 'hsl(210, 15%, 60%)',
  angry: 'hsl(0, 75%, 55%)',
  hopeful: 'hsl(160, 60%, 45%)',
  lonely: 'hsl(270, 40%, 55%)',
  overwhelmed: 'hsl(340, 60%, 55%)',
};
