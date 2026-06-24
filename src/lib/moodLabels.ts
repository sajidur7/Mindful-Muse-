/** Human-readable labels for clinical mood / wellness scales (display layer only). */

export const MOOD_SCALE_5 = ['Very Low', 'Low', 'Neutral', 'Good', 'Excellent'] as const;
export const SLEEP_QUALITY_5 = ['Very Poor', 'Poor', 'Fair', 'Good', 'Excellent'] as const;
export const INTENSITY_5 = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'] as const;

export type WellnessMetric = 'mood' | 'sleep' | 'stress' | 'anxiety' | 'energy';

function clampIndex(value: number, max: number): number {
  return Math.min(max, Math.max(0, Math.round(value) - 1));
}

/** Mood on a 1–5 scale. */
export function moodLabel(value: number): string {
  return MOOD_SCALE_5[clampIndex(value, 4)];
}

/** Sleep quality on a 1–5 scale. */
export function sleepQualityLabel(value: number): string {
  return SLEEP_QUALITY_5[clampIndex(value, 4)];
}

/** Stress, anxiety, or energy on a 1–5 check-in scale. */
export function intensity5Label(value: number): string {
  return INTENSITY_5[clampIndex(value, 4)];
}

/** Stress, anxiety, or energy on a 1–10 clinical scale. */
export function intensity10Label(value: number): string {
  const v = Math.round(value);
  if (v <= 2) return 'Very Low';
  if (v <= 4) return 'Low';
  if (v <= 6) return 'Moderate';
  if (v <= 8) return 'High';
  return 'Very High';
}

export function labelForMetric(value: number, metric: WellnessMetric, scale: 5 | 10 = 5): string {
  if (scale === 10) return intensity10Label(value);
  if (metric === 'mood') return moodLabel(value);
  if (metric === 'sleep') return sleepQualityLabel(value);
  return intensity5Label(value);
}

/** Tooltip line: "Stress: High (7/10)" */
export function formatMetricTooltip(
  name: string,
  value: number | null | undefined,
  metric: WellnessMetric,
  scale: 5 | 10 = 5,
): string {
  if (value == null || Number.isNaN(value)) return `${name}: —`;
  const word = labelForMetric(value, metric, scale);
  return `${name}: ${word} (${value}/${scale})`;
}

/** Y-axis tick formatter for 1–5 scales (mood, sleep, or intensity). */
export function yAxisTickScale5(value: number, metric: WellnessMetric = 'mood'): string {
  if (value < 1 || value > 5) return '';
  return labelForMetric(value, metric, 5);
}

/** Y-axis tick formatter for 1–10 intensity scales. */
export function yAxisTickScale10(value: number): string {
  if (value < 1 || value > 10) return '';
  return intensity10Label(value);
}

/** Map a metric series name (from recharts) to its wellness metric kind. */
export function metricFromSeriesName(name?: string): WellnessMetric {
  const key = (name ?? '').toLowerCase();
  if (key.includes('sleep')) return 'sleep';
  if (key.includes('stress')) return 'stress';
  if (key.includes('anxiety')) return 'anxiety';
  if (key.includes('energy')) return 'energy';
  return 'mood';
}

/** Infer scale from metric and optional y-axis id (clinical dashboard uses 10 for stress/anxiety). */
export function scaleForMetric(metric: WellnessMetric, yAxisId?: string | number): 5 | 10 {
  if ((metric === 'stress' || metric === 'anxiety') && yAxisId === 'right') return 10;
  if (metric === 'energy' && yAxisId === 'right') return 10;
  return 5;
}
