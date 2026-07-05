import { supabase } from '@/integrations/supabase/client';
import { approveDoctorViaApi, suspendDoctorViaApi, rejectDoctorViaApi, reinstateDoctorViaApi } from '@/lib/doctorApi';
import { approveAdminViaApi, rejectAdminViaApi, promoteAdminViaApi } from '@/lib/adminAdminsApi';

export function isRpcMissingError(message: string): boolean {
  return (
    message.includes('schema cache') ||
    message.includes('Could not find the function') ||
    message.includes('42883')
  );
}

async function nextDoctorId(): Promise<string> {
  const { data } = await supabase.from('doctors').select('doctor_id').not('doctor_id', 'is', null);
  let max = 0;
  for (const row of data || []) {
    const match = row.doctor_id?.match(/^MM-D(\d+)$/);
    if (match) max = Math.max(max, parseInt(match[1], 10));
  }
  return `MM-D${String(max + 1).padStart(3, '0')}`;
}

function randomDoctorCode(): string {
  const n = Math.floor(Math.random() * 99999) + 1;
  return `DOC-${String(n).padStart(5, '0')}`;
}

export async function approveDoctor(doctorUuid: string): Promise<{ doctor_id?: string; doctor_code?: string; error?: string }> {
  const apiResult = await approveDoctorViaApi(doctorUuid);
  if (!apiResult.error) return apiResult;

  const { data, error } = await supabase.rpc('approve_doctor', { _doctor_uuid: doctorUuid });

  if (!error) {
    return { doctor_id: data?.doctor_id, doctor_code: data?.doctor_code };
  }

  if (!isRpcMissingError(error.message)) {
    return { error: error.message };
  }

  const { data: existing } = await supabase
    .from('doctors')
    .select('doctor_id, doctor_code')
    .eq('id', doctorUuid)
    .maybeSingle();

  const doctor_id = existing?.doctor_id || (await nextDoctorId());
  const doctor_code = existing?.doctor_code || randomDoctorCode();

  const { data: updated, error: updateError } = await supabase
    .from('doctors')
    .update({
      status: 'approved',
      doctor_id,
      doctor_code,
      updated_at: new Date().toISOString(),
    })
    .eq('id', doctorUuid)
    .select('doctor_id, doctor_code')
    .maybeSingle();

  if (updateError) {
    return {
      error: `${updateError.message} — Run scripts/fix-clinical-rpc.sql in Supabase SQL Editor.`,
    };
  }

  const { data: doctorRow } = await supabase.from('doctors').select('user_id').eq('id', doctorUuid).maybeSingle();
  if (doctorRow?.user_id) {
    await supabase.from('profiles').update({ approval_status: 'active' }).eq('user_id', doctorRow.user_id);
  }

  return { doctor_id: updated?.doctor_id ?? doctor_id, doctor_code: updated?.doctor_code ?? doctor_code };
}

export async function suspendDoctor(doctorUuid: string): Promise<{ error?: string }> {
  const apiResult = await suspendDoctorViaApi(doctorUuid);
  if (!apiResult.error) return apiResult;

  const { error } = await supabase.rpc('suspend_doctor', { _doctor_uuid: doctorUuid });

  if (!error) return {};

  if (!isRpcMissingError(error.message)) {
    return { error: error.message };
  }

  const { error: updateError } = await supabase
    .from('doctors')
    .update({ status: 'suspended', updated_at: new Date().toISOString() })
    .eq('id', doctorUuid);

  if (updateError) {
    return {
      error: `${updateError.message} — Run scripts/fix-clinical-rpc.sql in Supabase SQL Editor.`,
    };
  }

  return {};
}

export async function reinstateDoctor(doctorUuid: string): Promise<{ error?: string }> {
  const apiResult = await reinstateDoctorViaApi(doctorUuid);
  if (!apiResult.error) return apiResult;

  const { data: existing } = await supabase
    .from('doctors')
    .select('doctor_id, doctor_code, status')
    .eq('id', doctorUuid)
    .maybeSingle();

  if (!existing) return { error: 'Doctor not found' };

  const { error: updateError } = await supabase
    .from('doctors')
    .update({
      status: 'approved',
      doctor_id: existing.doctor_id || (await nextDoctorId()),
      doctor_code: existing.doctor_code || randomDoctorCode(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', doctorUuid);

  if (updateError) return { error: updateError.message };
  return {};
}

export async function rejectDoctor(doctorUuid: string): Promise<{ error?: string }> {
  const apiResult = await rejectDoctorViaApi(doctorUuid);
  if (!apiResult.error) return apiResult;

  const { data: existing } = await supabase
    .from('doctors')
    .select('status, user_id')
    .eq('id', doctorUuid)
    .maybeSingle();

  if (!existing) return { error: 'Doctor not found' };
  if (existing.status !== 'pending') return { error: 'Only pending doctor registrations can be rejected' };

  const { error: updateError } = await supabase
    .from('doctors')
    .update({ status: 'suspended', updated_at: new Date().toISOString() })
    .eq('id', doctorUuid);

  if (updateError) return { error: updateError.message };

  if (existing.user_id) {
    await supabase.from('profiles').update({ approval_status: 'suspended' }).eq('user_id', existing.user_id);
  }

  return {};
}

export async function approvePlatformAdmin(userUuid: string): Promise<{ error?: string }> {
  const apiResult = await approveAdminViaApi(userUuid);
  if (!apiResult.error) return apiResult;

  const { error } = await supabase.rpc('approve_platform_admin', { _user_uuid: userUuid });

  if (!error) return {};

  if (!isRpcMissingError(error.message)) {
    return { error: error.message };
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ approval_status: 'active', updated_at: new Date().toISOString() })
    .eq('user_id', userUuid);

  if (updateError) {
    return {
      error: `${updateError.message} — Run scripts/fix-clinical-rpc.sql in Supabase SQL Editor.`,
    };
  }

  return {};
}

export async function rejectPlatformAdmin(userUuid: string): Promise<{ error?: string }> {
  const apiResult = await rejectAdminViaApi(userUuid);
  if (!apiResult.error) return apiResult;

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ approval_status: 'suspended', updated_at: new Date().toISOString() })
    .eq('user_id', userUuid);

  if (profileError) return { error: profileError.message };

  await supabase.from('user_roles').delete().eq('user_id', userUuid).eq('role', 'admin');
  return {};
}

export async function promoteToSuperAdmin(userUuid: string): Promise<{ error?: string }> {
  const apiResult = await promoteAdminViaApi(userUuid);
  if (!apiResult.error) return apiResult;

  const { error: roleError } = await supabase.from('user_roles').delete().eq('user_id', userUuid);
  if (roleError) return { error: roleError.message };

  const { error: insertError } = await supabase
    .from('user_roles')
    .insert({ user_id: userUuid, role: 'super_admin' as const });

  if (insertError) return { error: insertError.message };

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ approval_status: 'active', updated_at: new Date().toISOString() })
    .eq('user_id', userUuid);

  if (profileError) return { error: profileError.message };
  return {};
}
