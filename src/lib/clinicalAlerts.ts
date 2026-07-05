import { supabase } from '@/integrations/supabase/client';
import { createPatientCrisisAlert } from '@/lib/patientApi';
import { buildJournalCrisisSummary } from '@/lib/crisisAlertSummaries';
import { getApiBaseUrl } from '@/lib/apiBaseUrl';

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
  const { journalEntryId, riskLevel, primaryMood, summary } = params;

  if (!['high', 'critical'].includes(riskLevel)) return { skipped: true };

  try {
    const result = await createPatientCrisisAlert({
      journalEntryId,
      riskLevel,
      primaryMood,
      summary,
    });

    if (result.alert?.id) {
      try {
        const { invokeFunction } = await import('@/lib/invokeFunction');
        const { data: patient } = await supabase.from('patients').select('id, patient_id, assigned_doctor_id').eq('user_id', params.userId).maybeSingle();
        await invokeFunction('send-clinical-alert', {
          body: {
            alertId: result.alert.id,
            patientId: patient?.id,
            patientCode: patient?.patient_id,
            doctorId: patient?.assigned_doctor_id,
            riskLevel,
            primaryMood,
            summary: summary || buildJournalCrisisSummary({
              riskLevel,
              primaryMood: primaryMood || 'Unknown',
            }),
          },
        });
      } catch (e) {
        console.error('Doctor email notification failed:', e);
      }
    }

    return result;
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Failed to create alert' };
  }
}

export async function checkAiAssessmentRecommendations(_patientId: string, _doctorId?: string) {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;

    await fetch(`${getApiBaseUrl()}/patient/ai-recommendations/evaluate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    console.warn('AI recommendation evaluate failed:', e);
  }
}
