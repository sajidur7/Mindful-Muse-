#!/usr/bin/env python3
"""Patch NewJournal.tsx — replace wellness alert with clinical crisis alert."""
from pathlib import Path

ROOT = Path("/Users/shimul/Documents/Final/mindful-muse-main")
TARGET = ROOT / "src/pages/NewJournal.tsx"
V2 = ROOT / "src/lib/clinicalAlerts.v2.ts"
CLINICAL = ROOT / "src/lib/clinicalAlerts.ts"

if V2.exists():
    CLINICAL.write_text(V2.read_text())

text = TARGET.read_text()

import_line = "import { createClinicalCrisisAlert, checkAiAssessmentRecommendations } from '@/lib/clinicalAlerts';"
if import_line not in text:
    text = text.replace(
        "import { invokeFunction } from '@/lib/invokeFunction';",
        "import { invokeFunction } from '@/lib/invokeFunction';\n" + import_line,
    )

START = "      // 6. High/critical risk — notify wellness contact"
END = "      toast.success('Journal saved & analyzed!');"

new_block = """      // 6. Link journal to patient record
      const { data: patientRecord } = await supabase
        .from('patients')
        .select('id')
        .eq('user_id', user!.id)
        .maybeSingle();

      if (patientRecord?.id) {
        await supabase.from('journal_entries').update({ patient_id: patientRecord.id }).eq('id', entry.id);
      }

      // 7. High/critical risk — notify assigned doctor
      if (analysisData.risk_level === 'critical' || analysisData.risk_level === 'high') {
        const alertResult = await createClinicalCrisisAlert({
          userId: user!.id,
          journalEntryId: entry.id,
          riskLevel: analysisData.risk_level,
          primaryMood: analysisData.primary_mood,
          summary: analysisData.ai_summary || `Mood: ${analysisData.primary_mood} · Risk: ${analysisData.risk_level}`,
        });

        if (alertResult.error) {
          toast.warning('High-risk entry recorded. Your doctor will be notified once your account is linked.');
        } else if (!alertResult.skipped) {
          toast.warning('Your assigned care provider has been alerted about this entry.', { duration: 8000 });
        }
        toast.warning("You matter. If you're in crisis: Kaan Pete Roi 01779-554391 · Emergency 999", { duration: 10000 });
      }

      // 8. AI assessment recommendations from mood trends
      if (patientRecord?.id) {
        await checkAiAssessmentRecommendations(patientRecord.id);
      }

      toast.success('Journal saved & analyzed!');"""

if START in text and "createClinicalCrisisAlert" not in text.split(START)[1].split(END)[0]:
    before, rest = text.split(START, 1)
    _, after = rest.split(END, 1)
    text = before + new_block + after
    print("Replaced wellness block with clinical crisis flow")
elif "createClinicalCrisisAlert({" in text:
    print("Clinical crisis flow already present")
else:
    raise SystemExit(f"Could not patch: START found={START in text}")

text = text.replace("navigate('/random-chat')", "navigate('/patient/dashboard')")
TARGET.write_text(text)
print(f"OK: {TARGET}")
