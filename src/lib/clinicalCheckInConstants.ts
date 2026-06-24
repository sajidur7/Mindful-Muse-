export const OVERALL_MOOD_OPTIONS = ["Very Happy", "Happy", "Neutral", "Sad", "Very Sad"] as const;
export const OVERWHELMED_OPTIONS = ["Never", "Rarely", "Sometimes", "Often", "Constantly"] as const;
export const SIGNIFICANT_EMOTIONS = [
  "Happiness", "Calmness", "Anxiety", "Stress", "Sadness", "Anger", "Fear", "Loneliness",
] as const;
export const HOPELESS_OPTIONS = ["Not at all", "Several days", "Most of the day", "Nearly all day"] as const;
export const SELF_HARM_OPTIONS = ["Never", "Rarely", "Sometimes", "Often"] as const;

export const CHECKIN_SECTIONS = [
  { id: 1, title: "Emotional State", subtitle: "How you're feeling overall" },
  { id: 2, title: "Anxiety & Stress", subtitle: "Today's tension levels" },
  { id: 3, title: "Sleep", subtitle: "Last night's rest" },
  { id: 4, title: "Energy & Motivation", subtitle: "Drive and activity" },
  { id: 5, title: "Social Wellbeing", subtitle: "Connection with others" },
  { id: 6, title: "Daily Reflection", subtitle: "What stood out today" },
  { id: 7, title: "Risk Screening", subtitle: "Additional safety check" },
] as const;
