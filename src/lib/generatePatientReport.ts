export type PatientReportData = {
  patientName: string;
  patientId: string;
  doctorName: string;
  generatedAt: string;
  moodTrend: { date: string; mood: number; stress: number; anxiety?: number; sleep: number }[];
  assessments: { title: string; type: string; score: number | null; status: string; completedAt?: string }[];
  alerts: { riskLevel: string; summary: string; date: string }[];
  journalSummaries: { title: string; mood: string; risk: string; date: string }[];
  doctorMessages: { sender: string; content: string; date: string }[];
  weeklyMoodAvg: number;
  stabilityScore: number;
  wellnessScore?: number;
  engagementScore?: number;
  riskLevel?: string;
  aiNarrative?: string;
  weeklySummary?: string;
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildReportHtml(data: PatientReportData): string {
  const moodRows = data.moodTrend.slice(-14).map((m) =>
    `<tr><td>${escapeHtml(m.date)}</td><td>${m.mood}</td><td>${m.stress}</td><td>${m.anxiety ?? '—'}</td><td>${m.sleep}</td></tr>`
  ).join('');

  const assessRows = data.assessments.map((a) =>
    `<tr><td>${escapeHtml(a.title)}</td><td>${escapeHtml(a.type)}</td><td>${a.score ?? '—'}</td><td>${escapeHtml(a.status)}</td></tr>`
  ).join('');

  const alertRows = data.alerts.slice(0, 10).map((a) =>
    `<tr><td>${escapeHtml(a.date)}</td><td>${escapeHtml(a.riskLevel)}</td><td>${escapeHtml(a.summary)}</td></tr>`
  ).join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Patient Report — ${escapeHtml(data.patientId)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #141413; margin: 0; padding: 40px; font-size: 13px; line-height: 1.55; background: #faf9f5; }
    h1 { font-family: 'Source Serif 4', Georgia, serif; font-size: 24px; font-weight: 400; margin: 0 0 4px; color: #141413; }
    h2 { font-size: 16px; margin: 28px 0 12px; border-bottom: 1px solid #e6dfd8; padding-bottom: 6px; color: #141413; }
    .meta { color: #6c6a64; margin-bottom: 24px; }
    .stats { display: flex; gap: 24px; margin: 16px 0; flex-wrap: wrap; }
    .stat { background: #efe9de; padding: 12px 20px; border-radius: 12px; border: 1px solid #e6dfd8; }
    .stat strong { display: block; font-size: 22px; color: #141413; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #e6dfd8; padding: 8px 10px; text-align: left; }
    th { background: #f5f0e8; font-weight: 500; }
    .disclaimer { margin-top: 32px; padding: 12px; background: #f5f0e8; border-radius: 8px; font-size: 11px; color: #6c6a64; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <h1>Patient Progress Report</h1>
  <div class="meta">
    <div><strong>${escapeHtml(data.patientName)}</strong> · ${escapeHtml(data.patientId)}</div>
    <div>Care Provider: ${escapeHtml(data.doctorName)}</div>
    <div>Generated: ${escapeHtml(data.generatedAt)}</div>
  </div>

  <div class="stats">
    <div class="stat"><span>Weekly Mood Avg</span><strong>${data.weeklyMoodAvg.toFixed(1)}</strong></div>
    <div class="stat"><span>Stability Score</span><strong>${data.stabilityScore}%</strong></div>
    ${data.wellnessScore != null ? `<div class="stat"><span>Wellness Score</span><strong>${data.wellnessScore}/100</strong></div>` : ''}
    ${data.engagementScore != null ? `<div class="stat"><span>Engagement</span><strong>${data.engagementScore}%</strong></div>` : ''}
    <div class="stat"><span>Active Alerts</span><strong>${data.alerts.length}</strong></div>
  </div>

  ${data.aiNarrative ? `<h2>AI Clinical Summary</h2><p style="line-height:1.7">${escapeHtml(data.aiNarrative)}</p>` : ''}
  ${data.weeklySummary ? `<h2>Weekly Summary</h2><p style="white-space:pre-line;line-height:1.7">${escapeHtml(data.weeklySummary)}</p>` : ''}

  <h2>Mood Trends</h2>
  <table>
    <thead><tr><th>Date</th><th>Mood</th><th>Stress</th><th>Anxiety</th><th>Sleep</th></tr></thead>
    <tbody>${moodRows || '<tr><td colspan="5">No data</td></tr>'}</tbody>
  </table>

  <h2>Assessment Results</h2>
  <table>
    <thead><tr><th>Title</th><th>Type</th><th>Score</th><th>Status</th></tr></thead>
    <tbody>${assessRows || '<tr><td colspan="4">No assessments</td></tr>'}</tbody>
  </table>

  <h2>Risk History</h2>
  <table>
    <thead><tr><th>Date</th><th>Risk Level</th><th>Summary</th></tr></thead>
    <tbody>${alertRows || '<tr><td colspan="3">No alerts</td></tr>'}</tbody>
  </table>

  <h2>Doctor–Patient Messages</h2>
  ${data.doctorMessages.length === 0 ? '<p>No messages.</p>' : data.doctorMessages.slice(0, 10).map((m) =>
    `<div style="margin-bottom:12px;padding:10px;background:#fafafc;border-radius:8px;">
      <strong>${escapeHtml(m.sender === 'doctor' ? 'Doctor' : 'Patient')}</strong> · ${escapeHtml(m.date)}<br/>
      ${escapeHtml(m.content.slice(0, 300))}${m.content.length > 300 ? '…' : ''}
    </div>`
  ).join('')}

  <div class="disclaimer">
    This report is for educational and monitoring purposes only and does not provide medical diagnosis.
    Generated by Mindful Muse Clinical Platform.
  </div>
</body>
</html>`;
}

export function printPatientReport(data: PatientReportData): void {
  const html = buildReportHtml(data);
  const win = window.open('', '_blank');
  if (!win) {
    throw new Error('Pop-up blocked. Please allow pop-ups to print reports.');
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
}

export function downloadPatientReportPdf(data: PatientReportData): void {
  printPatientReport(data);
}

export async function fetchPatientReportData(
  patientId: string,
  _doctorId: string
): Promise<PatientReportData | null> {
  try {
    const { fetchDoctorPatientReportData } = await import('@/lib/doctorApi');
    const report = await fetchDoctorPatientReportData(patientId);
    return report as PatientReportData;
  } catch {
    return null;
  }
}

export async function fetchPatientReportDataWithAi(
  patientId: string,
  doctorId: string
): Promise<PatientReportData | null> {
  const base = await fetchPatientReportData(patientId, doctorId);
  if (!base) return null;

  const { generateClinicalReport, computeWellnessScore } = await import('@/lib/clinicalPlatform');
  await computeWellnessScore(patientId).catch(() => undefined);

  try {
    const { report } = await generateClinicalReport(patientId, doctorId);
    return {
      ...base,
      wellnessScore: report.wellnessScore ?? undefined,
      engagementScore: report.engagementScore ?? undefined,
      riskLevel: report.riskLevel,
      aiNarrative: report.aiNarrative || undefined,
      weeklySummary: report.weeklySummary || undefined,
    };
  } catch {
    return base;
  }
}
