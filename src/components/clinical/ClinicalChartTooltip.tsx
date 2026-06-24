import {
  formatMetricTooltip,
  labelForMetric,
  metricFromSeriesName,
  type WellnessMetric,
} from '@/lib/moodLabels';

type TooltipPayloadItem = {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string | number;
};

type ClinicalChartTooltipProps = {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  scale?: 5 | 10;
  metricScales?: Partial<Record<WellnessMetric, 5 | 10>>;
};

export function ClinicalChartTooltip({
  active,
  payload,
  label,
  scale = 5,
  metricScales,
}: ClinicalChartTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-cu-cloud bg-cu-white px-3 py-2 shadow-sm text-[12px]">
      {label && <p className="font-medium text-cu-ink mb-1.5">{label}</p>}
      {payload.map((item) => {
        const metric = metricFromSeriesName(String(item.name ?? item.dataKey ?? ''));
        const itemScale = metricScales?.[metric] ?? scale;
        const value = item.value;
        if (value == null || Number.isNaN(value)) return null;
        return (
          <p key={String(item.name ?? item.dataKey)} style={{ color: item.color }} className="text-cu-charcoal">
            {formatMetricTooltip(String(item.name ?? metric), value, metric, itemScale)}
          </p>
        );
      })}
    </div>
  );
}

type MoodTrendPoint = {
  mood: number;
  moodLabel: string;
  stress: number | null;
  stressLabel: string | null;
  anxiety: number | null;
  anxietyLabel: string | null;
  sleep: number | null;
  sleepLabel: string | null;
  hoursSlept: number | null;
};

export function MoodTrendPointTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: MoodTrendPoint; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-cu-cloud bg-cu-white px-3 py-2 shadow-sm text-[12px]">
      <p className="font-medium text-cu-ink mb-1.5">{label}</p>
      <p className="text-cu-charcoal" style={{ color: '#7b68ee' }}>
        Mood: {point.moodLabel} ({point.mood}/5)
      </p>
      {point.stress != null && (
        <p className="text-cu-charcoal" style={{ color: '#5db8a6' }}>
          Stress: {point.stressLabel ?? labelForMetric(point.stress, 'stress', 10)} ({point.stress}/10)
        </p>
      )}
      {point.anxiety != null && (
        <p className="text-cu-charcoal" style={{ color: '#666666' }}>
          Anxiety: {point.anxietyLabel ?? labelForMetric(point.anxiety, 'anxiety', 10)} ({point.anxiety}/10)
        </p>
      )}
      {point.sleep != null && (
        <p className="text-cu-charcoal" style={{ color: '#94a3b8' }}>
          Sleep: {point.sleepLabel ?? labelForMetric(point.sleep, 'sleep', 5)} ({point.sleep}/5
          {point.hoursSlept != null ? `, ${point.hoursSlept}h` : ''})
        </p>
      )}
    </div>
  );
}
