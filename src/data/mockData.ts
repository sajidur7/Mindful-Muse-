import { JournalEntry, SavedQuote, Streak, MoodTrendPoint, Alert, type Mood } from '@/types/journal';

export const mockUser = {
  id: '1',
  fullName: 'Alex Rivera',
  email: 'alex@example.com',
  photoUrl: undefined,
  trustedContactEmail: 'trusted@example.com',
  trustedContactPhone: '+1234567890',
  createdAt: '2025-01-15',
};

export const mockEntries: JournalEntry[] = [
  {
    id: '1',
    userId: '1',
    content: 'Today was a beautiful day. I went for a long walk in the park and felt the warmth of the sun on my face. The cherry blossoms are blooming and everything feels hopeful. I\'m grateful for these quiet moments of peace.',
    images: [],
    createdAt: '2026-03-08T09:30:00Z',
    updatedAt: '2026-03-08T09:30:00Z',
    analysis: {
      id: 'a1',
      journalEntryId: '1',
      primaryMood: 'happy',
      confidence: 92,
      intensity: 7,
      riskLevel: 'low',
      sentimentScore: 0.89,
      recommendation: 'Keep nurturing these peaceful moments. Consider making nature walks a daily ritual.',
      quote: '"Happiness is not something ready made. It comes from your own actions." — Dalai Lama',
      aiSummary: 'You expressed deep gratitude and contentment. The connection with nature appears to be a strong source of joy for you.',
      secondaryCues: ['grateful', 'peaceful', 'hopeful'],
    },
  },
  {
    id: '2',
    userId: '1',
    content: 'Work has been overwhelming lately. I can\'t seem to keep up with all the deadlines and I feel like I\'m falling behind. I need to find better ways to manage my stress.',
    images: [],
    createdAt: '2026-03-07T20:15:00Z',
    updatedAt: '2026-03-07T20:15:00Z',
    analysis: {
      id: 'a2',
      journalEntryId: '2',
      primaryMood: 'overwhelmed',
      confidence: 85,
      intensity: 6,
      riskLevel: 'medium',
      sentimentScore: -0.35,
      recommendation: 'Try breaking tasks into smaller steps. Consider the Pomodoro technique and remember to take breaks.',
      quote: '"You don\'t have to see the whole staircase, just take the first step." — Martin Luther King Jr.',
      aiSummary: 'Work stress is a recurring theme. You show self-awareness about needing better coping mechanisms.',
      secondaryCues: ['stressed', 'behind', 'overwhelmed'],
    },
  },
  {
    id: '3',
    userId: '1',
    content: 'Had dinner with old friends tonight. We laughed so much and shared stories from college. It reminded me how important these connections are. I feel energized and loved.',
    images: [],
    createdAt: '2026-03-06T22:00:00Z',
    updatedAt: '2026-03-06T22:00:00Z',
    analysis: {
      id: 'a3',
      journalEntryId: '3',
      primaryMood: 'happy',
      confidence: 95,
      intensity: 8,
      riskLevel: 'low',
      sentimentScore: 0.92,
      recommendation: 'Social connections are vital. Schedule regular meetups with friends to maintain this positive energy.',
      quote: '"In the sweetness of friendship let there be laughter." — Khalil Gibran',
      aiSummary: 'Strong positive emotions tied to social connections. Friendship appears to be a key pillar of your wellbeing.',
      secondaryCues: ['connected', 'energized', 'loved'],
    },
  },
  {
    id: '4',
    userId: '1',
    content: 'Feeling a bit lost today. Not sure what direction my career is heading and it\'s making me anxious. I keep comparing myself to others and it doesn\'t help.',
    images: [],
    createdAt: '2026-03-05T14:00:00Z',
    updatedAt: '2026-03-05T14:00:00Z',
    analysis: {
      id: 'a4',
      journalEntryId: '4',
      primaryMood: 'anxious',
      confidence: 78,
      intensity: 5,
      riskLevel: 'low',
      sentimentScore: -0.28,
      recommendation: 'Focus on your own journey. Write down three things you\'ve accomplished this month.',
      quote: '"Comparison is the thief of joy." — Theodore Roosevelt',
      aiSummary: 'Career uncertainty is creating anxiety. Self-comparison patterns detected.',
      secondaryCues: ['uncertain', 'comparing', 'lost'],
    },
  },
  {
    id: '5',
    userId: '1',
    content: 'Started learning to paint today. It was messy and imperfect but I loved every moment. There\'s something freeing about creating without judgment.',
    images: [],
    createdAt: '2026-03-04T16:30:00Z',
    updatedAt: '2026-03-04T16:30:00Z',
    analysis: {
      id: 'a5',
      journalEntryId: '5',
      primaryMood: 'hopeful',
      confidence: 88,
      intensity: 7,
      riskLevel: 'low',
      sentimentScore: 0.75,
      recommendation: 'Creative expression is a wonderful outlet. Try to paint at least once a week.',
      quote: '"Every artist was first an amateur." — Ralph Waldo Emerson',
      aiSummary: 'New creative pursuits are bringing joy. Embracing imperfection shows emotional growth.',
      secondaryCues: ['creative', 'free', 'joyful'],
    },
  },
];

export const mockSavedQuotes: SavedQuote[] = [
  {
    id: 'q1',
    userId: '1',
    quoteText: '"Happiness is not something ready made. It comes from your own actions." — Dalai Lama',
    sourceMood: 'happy',
    createdAt: '2026-03-08T09:30:00Z',
  },
  {
    id: 'q2',
    userId: '1',
    quoteText: '"You don\'t have to see the whole staircase, just take the first step." — Martin Luther King Jr.',
    sourceMood: 'overwhelmed',
    createdAt: '2026-03-07T20:15:00Z',
  },
  {
    id: 'q3',
    userId: '1',
    quoteText: '"Every artist was first an amateur." — Ralph Waldo Emerson',
    sourceMood: 'hopeful',
    createdAt: '2026-03-04T16:30:00Z',
  },
];

export const mockStreak: Streak = {
  current: 5,
  longest: 14,
  lastEntryDate: '2026-03-08',
};

export const mockMoodTrends: MoodTrendPoint[] = [
  { date: '2026-03-02', mood: 'neutral', sentimentScore: 0.1 },
  { date: '2026-03-03', mood: 'sad', sentimentScore: -0.4 },
  { date: '2026-03-04', mood: 'hopeful', sentimentScore: 0.75 },
  { date: '2026-03-05', mood: 'anxious', sentimentScore: -0.28 },
  { date: '2026-03-06', mood: 'happy', sentimentScore: 0.92 },
  { date: '2026-03-07', mood: 'overwhelmed', sentimentScore: -0.35 },
  { date: '2026-03-08', mood: 'happy', sentimentScore: 0.89 },
];

export const mockAlerts: Alert[] = [
  {
    id: 'al1',
    userId: '1',
    journalEntryId: '2',
    trustedEmail: 'trusted@example.com',
    riskLevel: 'medium',
    status: 'sent',
    sentAt: '2026-03-07T20:20:00Z',
  },
];

export function getMoodDistribution(entries: JournalEntry[]): Record<Mood, number> {
  const dist: Record<string, number> = {};
  entries.forEach(e => {
    if (e.analysis) {
      dist[e.analysis.primaryMood] = (dist[e.analysis.primaryMood] || 0) + 1;
    }
  });
  return dist as Record<Mood, number>;
}
