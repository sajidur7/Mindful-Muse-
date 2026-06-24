/**
 * Patch NewJournal.tsx to use clinical crisis alerts.
 * Add after successful journal save + mood analysis:
 *
 * import { createClinicalCrisisAlert } from '@/lib/clinicalAlerts';
 *
 * if (analysis?.risk_level && user) {
 *   await createClinicalCrisisAlert({
 *     userId: user.id,
 *     journalEntryId: entry.id,
 *     riskLevel: analysis.risk_level,
 *     summary: analysis.ai_summary,
 *   });
 * }
 *
 * Also set patient_id on journal insert if patient record exists.
 */

export {};
