export type AppRole = 'patient' | 'doctor' | 'admin' | 'super_admin';

export type DoctorStatus = 'pending' | 'approved' | 'suspended' | 'rejected';

export const SUPER_ADMIN_EMAIL = 'incognitoshimul@gmail.com';

export type DoctorRecord = {
  id: string;
  user_id: string;
  doctor_id: string | null;
  doctor_code: string | null;
  name: string;
  email: string;
  specialization: string | null;
  clinic_name: string;
  phone: string | null;
  status: DoctorStatus;
  created_at: string;
};

export type PatientRecord = {
  id: string;
  user_id: string;
  patient_id: string;
  name: string;
  email: string;
  wellness_contact_email: string | null;
  assigned_doctor_id: string | null;
  created_at: string;
};

export type DoctorWithPatients = DoctorRecord & {
  patients: PatientRecord[];
};
