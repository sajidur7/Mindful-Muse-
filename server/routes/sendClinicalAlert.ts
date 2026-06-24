import type { Request, Response } from 'express';
import { createAdminClient } from '../lib/supabase.js';

/**
 * POST /functions/v1/send-clinical-alert
 * Notifies assigned doctor when a crisis alert is created.
 */
export async function handleSendClinicalAlert(req: Request, res: Response) {
  try {
    const { alertId, patientId, patientCode, doctorId, riskLevel, primaryMood, summary } = req.body || {};
    if (!alertId || !patientId) {
      return res.status(400).json({ error: 'alertId and patientId required' });
    }

    const admin = createAdminClient();

    const { data: patient } = await admin
      .from('patients')
      .select('patient_id, name, wellness_contact_email')
      .eq('id', patientId)
      .single();

    let doctorEmail: string | null = null;
    let doctorName = 'Doctor';

    if (doctorId) {
      const { data: doctor } = await admin
        .from('doctors')
        .select('email, name, user_id')
        .eq('id', doctorId)
        .single();

      if (doctor) {
        doctorName = doctor.name || 'Doctor';
        doctorEmail = doctor.email;
        if (!doctorEmail && doctor.user_id) {
          const { data: { user } } = await admin.auth.admin.getUserById(doctor.user_id);
          doctorEmail = user?.email || null;
        }
      }
    }

    if (!doctorEmail) {
      await admin.from('crisis_alerts').update({ status: 'logged_locally' }).eq('id', alertId);
      return res.json({ ok: true, method: 'no_doctor', message: 'No assigned doctor to notify' });
    }

    const patientName = patient?.name || 'Patient';
    const patientIdLabel = patientCode || patient?.patient_id || '';
    const moodLabel = primaryMood || 'Unknown';
    const riskLabel = (riskLevel || 'high').toUpperCase();

    const subject = `[Mindful Muse] ${riskLabel} Risk Alert — Patient ${patientIdLabel}`;
    const html = `
      <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px">
        <h2 style="color:#dc2626">⚠ ${riskLabel} Risk Alert</h2>
        <p><strong>Patient:</strong> ${patientName} (${patientIdLabel})</p>
        <p><strong>Mood:</strong> ${moodLabel}</p>
        <p><strong>Risk:</strong> ${riskLabel}</p>
        <p><strong>Summary:</strong> ${summary || 'High-risk journal entry detected'}</p>
        <p style="margin-top:24px">Please review this patient in your Mindful Muse clinical dashboard immediately.</p>
      </div>
    `;

    const { sendWellnessAlert } = await import('../lib/wellnessEmail.js');
    const result = await sendWellnessAlert({
      userName: patientName,
      userEmail: doctorEmail,
      riskLevel: riskLevel || 'high',
      trustedEmail: doctorEmail,
      entryDate: new Date().toLocaleDateString(),
    });

    // Override with custom HTML via direct SMTP if wellnessEmail doesn't support html override
    // sendWellnessAlert uses its own template — for clinical we use nodemailer directly as fallback
    if (!result.success) {
      try {
        const nodemailer = await import('nodemailer');
        const transport = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: false,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
        await transport.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: doctorEmail,
          subject,
          html,
        });
      } catch (smtpErr) {
        console.error('Clinical alert SMTP failed:', smtpErr);
      }
    }

    await admin.from('crisis_alerts').update({
      status: result.success ? 'sent' : 'failed',
      notified_at: new Date().toISOString(),
      doctor_id: doctorId,
    }).eq('id', alertId);

    return res.json({ ok: true, method: result.method || 'smtp', doctorEmail });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('send-clinical-alert error:', err);
    return res.status(500).json({ error: message });
  }
}
