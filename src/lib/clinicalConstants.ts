export const DOCTOR_SPECIALIZATIONS = [
  'Clinical Psychology',
  'Psychiatry',
  'Child Psychology',
  'Adolescent Psychology',
  'Anxiety Disorders',
  'Depression Treatment',
  'Trauma & PTSD',
  'Addiction Counseling',
  'Family Therapy',
  'Behavioral Therapy',
] as const;

export const QUESTION_TYPES = [
  { value: 'multiple_choice', label: 'Multiple Choice' },
  { value: 'rating_scale', label: 'Rating Scale' },
  { value: 'text', label: 'Text Response' },
  { value: 'yes_no', label: 'Yes / No' },
] as const;

export const PHQ9_QUESTIONS = [
  'Little interest or pleasure in doing things',
  'Feeling down, depressed, or hopeless',
  'Trouble falling or staying asleep, or sleeping too much',
  'Feeling tired or having little energy',
  'Poor appetite or overeating',
  'Feeling bad about yourself — or that you are a failure',
  'Trouble concentrating on things',
  'Moving or speaking slowly / being fidgety or restless',
  'Thoughts that you would be better off dead or of hurting yourself',
];

export const GAD7_QUESTIONS = [
  'Feeling nervous, anxious, or on edge',
  'Not being able to stop or control worrying',
  'Worrying too much about different things',
  'Trouble relaxing',
  'Being so restless that it is hard to sit still',
  'Becoming easily annoyed or irritable',
  'Feeling afraid as if something awful might happen',
];

export { MOOD_SCALE_5 as MOOD_LABELS } from '@/lib/moodLabels';

export const ASSESSMENT_LABELS: Record<string, string> = {
  phq9: 'PHQ-9 Depression Screening',
  gad7: 'GAD-7 Anxiety Screening',
  sleep: 'Sleep Quality Assessment',
  emotional_wellbeing: 'Emotional Wellbeing',
  weekly_reflection: 'Weekly Reflection',
  therapy_followup: 'Therapy Follow-up',
  stress: 'Stress Evaluation',
  burnout: 'Burnout Assessment',
  ptsd: 'PTSD Screening',
  mood_disorder: 'Mood Disorder Screening',
  custom: 'Custom Assessment',
};

export function scorePhq9(answers: number[]): number {
  return answers.reduce((sum, v) => sum + v, 0);
}

export function scoreGad7(answers: number[]): number {
  return answers.reduce((sum, v) => sum + v, 0);
}

export function phq9Severity(score: number): string {
  if (score <= 4) return 'Minimal';
  if (score <= 9) return 'Mild';
  if (score <= 14) return 'Moderate';
  if (score <= 19) return 'Moderately Severe';
  return 'Severe';
}

export function gad7Severity(score: number): string {
  if (score <= 4) return 'Minimal';
  if (score <= 9) return 'Mild';
  if (score <= 14) return 'Moderate';
  return 'Severe';
}

export const LIKERT_OPTIONS = [
  { value: 0, label: 'Not at all' },
  { value: 1, label: 'Several days' },
  { value: 2, label: 'More than half the days' },
  { value: 3, label: 'Nearly every day' },
];

export const CHECKIN_FIELDS = [
  { key: 'mood', label: 'Mood', icon: '😊' },
  { key: 'stress_level', label: 'Stress Level', icon: '😰' },
  { key: 'anxiety_level', label: 'Anxiety Level', icon: '😟' },
  { key: 'energy_level', label: 'Energy Level', icon: '⚡' },
  { key: 'sleep_quality', label: 'Sleep Quality', icon: '😴' },
] as const;
