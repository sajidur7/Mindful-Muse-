import { useEffect, useState } from 'react';
import { ClipboardCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { MMCard, MMCardBody, MMCardHeader } from '@/components/design/MMPageHeader';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { intensity10Label } from '@/lib/moodLabels';
import { fetchDoctorCheckInSummary, type DoctorCheckInSummary } from '@/lib/doctorApi';

function DeltaText({ value, invert }: { value: number | null; invert?: boolean }) {
  if (value == null) return <span className="text-[12px] text-[var(--nx-muted)]">—</span>;
  const positive = value > 0;
  const negative = value < 0;
  const bad = invert ? positive : negative;
  const good = invert ? negative : positive;
  return (
    <span className={`text-[12px] font-medium inline-flex items-center gap-0.5 ${bad ? 'text-amber-600' : good ? 'text-emerald-600' : 'text-[var(--nx-muted)]'}`}>
      {positive ? <TrendingUp className="h-3 w-3" /> : negative ? <TrendingDown className="h-3 w-3" /> : null}
      {positive ? '+' : ''}{value}%
    </span>
  );
}

export function DoctorCheckInSummaryCard({ patientRecordId }: { patientRecordId: string }) {
  const [data, setData] = useState<DoctorCheckInSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDoctorCheckInSummary(patientRecordId)
      .then(setData)
      .catch(() => setData({ hasCheckInToday: false, summary: null }))
      .finally(() => setLoading(false));
  }, [patientRecordId]);

  if (loading) {
    return (
      <MMCard>
        <MMCardBody>
          <p className="text-[14px] text-[var(--nx-muted)]">Loading today&apos;s check-in…</p>
        </MMCardBody>
      </MMCard>
    );
  }

  if (!data?.hasCheckInToday && !data?.latestAssessments?.length) {
    return (
      <MMCard>
        <MMCardHeader title="Today's Check-In" />
        <MMCardBody>
          <p className="text-[14px] text-[var(--nx-muted)] flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4" /> No check-in submitted today.
          </p>
        </MMCardBody>
      </MMCard>
    );
  }

  if (!data?.hasCheckInToday && data?.latestAssessments?.length) {
    return (
      <MMCard>
        <MMCardHeader title="Clinical Summary" subtitle="No check-in today — latest assessments below" />
        <MMCardBody className="space-y-2">
          {data.latestAssessments.map((a) => (
            <div key={a.id} className="flex justify-between items-center p-3 rounded-xl bg-[var(--nx-page)]">
              <div>
                <p className="text-[14px] font-medium">{a.title || a.assessment_type.toUpperCase()}</p>
                <p className="text-[12px] text-[var(--nx-muted)]">{a.severity ?? '—'} severity</p>
              </div>
              <p className="text-[14px] font-semibold">{a.score ?? '—'}</p>
            </div>
          ))}
        </MMCardBody>
      </MMCard>
    );
  }

  if (!data?.summary) return null;

  const s = data.summary;

  return (
    <MMCard>
      <MMCardHeader title="Today's Check-In Summary" />
      <MMCardBody className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {s.wellnessScore != null && (
            <div>
              <p className="text-[11px] text-[var(--nx-muted)] uppercase">Wellness</p>
              <p className="nexus-display text-[28px] text-[var(--nx-primary)]">{s.wellnessScore}<span className="text-[14px] text-[var(--nx-muted)]">/100</span></p>
            </div>
          )}
          <RiskBadge level={s.riskLevel as 'low' | 'medium' | 'high' | 'critical'} />
          {s.riskFlags.length > 0 && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
              {s.riskFlags.length} flag{s.riskFlags.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Mood', value: s.moodLabel, delta: s.deltas.mood },
            { label: 'Stress', value: s.stressLabel, delta: s.deltas.stress, invert: true },
            { label: 'Sleep', value: s.sleepLabel, delta: s.deltas.sleep },
            { label: 'Energy', value: s.energy != null ? intensity10Label(s.energy) : '—', delta: s.deltas.energy },
          ].map(({ label, value, delta, invert }) => (
            <div key={label} className="rounded-xl bg-[var(--nx-page)] p-3">
              <p className="text-[11px] text-[var(--nx-muted)] uppercase">{label}</p>
              <p className="text-[14px] font-semibold text-[var(--nx-ink)] mt-0.5">{value}</p>
              <DeltaText value={delta ?? null} invert={invert} />
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-100 bg-[rgba(83,71,206,0.04)] p-3">
          <p className="text-[11px] font-semibold text-[var(--nx-primary)] uppercase mb-1">AI Recommendation</p>
          <p className="text-[14px] text-[var(--nx-ink)]">{s.recommendation}</p>
        </div>

        {data.latestAssessments && data.latestAssessments.length > 0 && (
          <div className="rounded-xl border border-slate-100 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-[var(--nx-muted)] uppercase">Latest assessments</p>
            {data.latestAssessments.map((a) => (
              <div key={a.id} className="flex justify-between text-[13px]">
                <span>{a.title || a.assessment_type.toUpperCase()} — <strong>{a.severity}</strong></span>
                <span className="text-[var(--nx-muted)]">{a.score ?? '—'}</span>
              </div>
            ))}
          </div>
        )}
      </MMCardBody>
    </MMCard>
  );
}

export function DoctorCheckInSummaryInline({ patientRecordId }: { patientRecordId: string }) {
  const [data, setData] = useState<DoctorCheckInSummary | null>(null);

  useEffect(() => {
    fetchDoctorCheckInSummary(patientRecordId)
      .then(setData)
      .catch(() => undefined);
  }, [patientRecordId]);

  if (!data?.hasCheckInToday || !data.summary) return null;
  const s = data.summary;

  return (
    <div className="mt-2 rounded-xl border border-[rgba(83,71,206,0.2)] bg-[rgba(83,71,206,0.04)] p-3 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-[var(--nx-primary)] uppercase">Today&apos;s check-in</span>
        {s.wellnessScore != null && (
          <span className="text-[12px] font-medium text-[var(--nx-ink)]">{s.wellnessScore}/100</span>
        )}
        <RiskBadge level={s.riskLevel as 'low' | 'medium' | 'high' | 'critical'} />
      </div>
      <p className="text-[12px] text-[var(--nx-muted)]">
        Mood: {s.moodLabel} · Stress: {s.stressLabel} · Sleep: {s.sleepLabel}
        {s.deltas.mood != null && ` · Mood ${s.deltas.mood > 0 ? '+' : ''}${s.deltas.mood}%`}
        {s.deltas.stress != null && ` · Stress ${s.deltas.stress > 0 ? '+' : ''}${s.deltas.stress}%`}
      </p>
      {s.riskFlags.includes('self_harm_concerning') && (
        <p className="text-[12px] font-medium text-amber-700">⚠ Risk screening flagged — review recommended</p>
      )}
    </div>
  );
}
