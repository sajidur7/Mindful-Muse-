import { supabase } from '@/integrations/supabase/client';

/**
 * Crisis alert flow:
 * Patient Journal → AI Analysis → High Risk → Assigned Doctor → Email + Dashboard Alert
 */
export async function createClinicalCrisisAlert(params: {
  userId: string;
  journalEntryId: string;
  riskLevel: string;
  primaryMood?: string;
  summary?: string;
}) {
  const { userId, journalEntryId, riskLevel, primaryMood, summary } = params;

  if (!['high', 'critical'].includes(riskLevel)) return { skipped: true };

  const { data: patient } = await supabase
    .from('patients')
    .select('id, patient_id, assigned_doctor_id, name')
    .eq('user_id', userId)
    .maybeSingle();

  if (!patient) return { error: 'Patient record not found' };

  const alertSummary = summary ||
    `Mood: ${primaryMood || 'Unknown'} · Risk: ${riskLevel}`;

  const { data: alert, error } = await supabase.from('crisis_alerts').insert({
    patient_id: patient.id,
    doctor_id: patient.assigned_doctor_id,
    journal_entry_id: journalEntryId,
    risk_level: riskLevel,
    status: 'pending',
    summary: alertSummary,
  }).select().single();

  if (error) return { error: error.message };

  try {
    const { invokeFunction } = await import('@/lib/invokeFunction');
    await invokeFunction('send-clinical-alert', {
      body: {
        alertId: alert.id,
        patientId: patient.id,
        patientCode: patient.patient_id,
        doctorId: patient.assigned_doctor_id,
        riskLevel,
        primaryMood,
        summary: alertSummary,
      },
    });
  } catch (e) {
    console.error('Doctor email notification failed:', e);
  }

  return { alert };
}

export async function checkAiAssessmentRecommendations(patientId: string) {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: moods } = await supabase
    .from('mood_entries')
    .select('mood, stress_level')
    .eq('patient_id', patientId)
    .gte('entry_date', thirtyDaysAgo.toISOString().split('T')[0]);

  if (!moods || moods.length < 7) return;

  const avgMood = moods.reduce((s, m) => s + m.mood, 0) / moods.length;
  const avgStress = moods.reduce((s, m) => s + m.stress_level, 0) / moods.length;

  const recommendations: { type: string; reason: string }[] = [];
  if (avgMood <= 2.5) recommendations.push({ type: 'phq9', reason: 'Sustained low mood over 30 days' });
  if (avgStress >= 3.5) recommendations.push({ type: 'gad7', reason: 'Elevated stress over 30 days' });
  if (avgStress >= 4) recommendations.push({ type: 'stress', reason: 'Consistently high stress readings' });

  for (const rec of recommendations) {
    const { data: existing } = await supabase
      .from('ai_recommendations')
      .select('id')
      .eq('patient_id', patientId)
      .eq('recommended_assessment_type', rec.type)
      .eq('status', 'pending')
      .maybeSingle();
    if (!existing) {
      await supabase.from('ai_recommendations').insert({
        patient_id: patientId,
        recommended_assessment_type: rec.type,
        reason: rec.reason,
        status: 'pending',
      });
    }
  }
}
