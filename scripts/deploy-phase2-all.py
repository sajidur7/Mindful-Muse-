#!/usr/bin/env python3
"""Deploy all Mindful Muse 2.0 phase-2 updates (doctor/admin/auth/assessments/reports/check-in)."""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

DEPLOYS = [
    ("src/components/clinical/StatCard.v2.tsx", "src/components/clinical/StatCard.tsx"),
    ("src/layouts/DoctorLayout.v2.tsx", "src/layouts/DoctorLayout.tsx"),
    ("src/pages/doctor/DoctorDashboard.v2.tsx", "src/pages/doctor/DoctorDashboard.tsx"),
    ("src/layouts/SuperAdminLayout.v2.tsx", "src/layouts/SuperAdminLayout.tsx"),
    ("src/pages/admin/SuperAdminDashboard.v2.tsx", "src/pages/admin/SuperAdminDashboard.tsx"),
    ("src/pages/auth/PatientAuth.v2.tsx", "src/pages/auth/PatientAuth.tsx"),
    ("src/pages/auth/DoctorAuth.v2.tsx", "src/pages/auth/DoctorAuth.tsx"),
    ("src/pages/auth/AdminAuth.v2.tsx", "src/pages/auth/AdminAuth.tsx"),
    ("src/pages/doctor/DoctorReports.v2.tsx", "src/pages/doctor/DoctorReports.tsx"),
    ("src/pages/patient/DailyCheckIn.v2.tsx", "src/pages/patient/DailyCheckIn.tsx"),
]

APP_ROUTE = """              <Route path="/patient/assessments/:assessmentId" element={<ProtectedRoute requiredRole="patient"><AssessmentTake /></ProtectedRoute>} />"""

def patch_app():
    app_path = ROOT / "src/App.tsx"
    text = app_path.read_text()
    if "AssessmentTake" not in text:
        text = text.replace(
            "import PatientAssessments from '@/pages/patient/PatientAssessments';",
            "import PatientAssessments from '@/pages/patient/PatientAssessments';\nimport AssessmentTake from '@/pages/patient/AssessmentTake';",
        )
    if "/patient/assessments/:assessmentId" not in text:
        text = text.replace(
            "              <Route path=\"/patient/assessments\" element={<ProtectedRoute requiredRole=\"patient\"><PatientAssessments /></ProtectedRoute>} />",
            "              <Route path=\"/patient/assessments\" element={<ProtectedRoute requiredRole=\"patient\"><PatientAssessments /></ProtectedRoute>} />\n              <Route path=\"/patient/assessments/:assessmentId\" element={<ProtectedRoute requiredRole=\"patient\"><AssessmentTake /></ProtectedRoute>} />",
        )
    app_path.write_text(text)
    print("Patched App.tsx with AssessmentTake route")

def main():
    for src, dst in DEPLOYS:
        s = ROOT / src
        d = ROOT / dst
        if not s.exists():
            print(f"SKIP (missing): {src}")
            continue
        shutil.copy2(s, d)
        print(f"Deployed: {dst}")

    patch_app()
    print("\nDone. Run migration 20260616000000_anxiety_level.sql in Supabase SQL Editor.")
    print("Restart dev server: npm run dev")

if __name__ == "__main__":
    main()
