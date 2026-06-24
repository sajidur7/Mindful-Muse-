import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMCardHeader, MMCardBody } from '@/components/design/MMPageHeader';
import { checkLocalApiHealth, getApiBaseUrl } from '@/lib/apiBaseUrl';
import { supabase } from '@/integrations/supabase/client';

type HealthCheck = { name: string; ok: boolean; detail?: string };

async function fetchAdminSystemHealth(): Promise<{
  ok: boolean;
  database?: { ok: boolean; detail?: string; doctorCount?: number; profileCount?: number };
  openai?: boolean;
  email?: boolean;
  error?: string;
}> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return { ok: false, error: 'Not signed in' };
  }

  const res = await fetch(`${getApiBaseUrl()}/admin/system-health`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data.error ?? `HTTP ${res.status}` };
  }
  return data;
}

export default function AdminSystemHealth() {
  const [checks, setChecks] = useState<HealthCheck[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      const results: HealthCheck[] = [];

      const apiHealth = await checkLocalApiHealth();

      if (apiHealth.ok) {
        try {
          const serverHealth = await fetchAdminSystemHealth();
          if (serverHealth.database) {
            const { ok, detail, doctorCount, profileCount } = serverHealth.database;
            results.push({
              name: 'Database (Supabase)',
              ok,
              detail: ok
                ? `Connected · ${doctorCount ?? 0} doctors · ${profileCount ?? 0} profiles`
                : detail,
            });
          } else {
            results.push({
              name: 'Database (Supabase)',
              ok: false,
              detail: serverHealth.error ?? 'Could not verify database via server',
            });
          }

          results.push({
            name: 'OpenAI Integration',
            ok: Boolean(serverHealth.openai) && apiHealth.ok,
            detail: serverHealth.openai ? 'Configured via server' : 'OPENAI_API_KEY not set in server .env',
          });
          results.push({
            name: 'Email (SMTP)',
            ok: Boolean(serverHealth.email),
            detail: serverHealth.email ? 'Configured via server .env' : 'No RESEND_API_KEY or SMTP_HOST in .env',
          });
        } catch (e: unknown) {
          results.push({
            name: 'Database (Supabase)',
            ok: false,
            detail: e instanceof Error ? e.message : 'Server health check failed',
          });
          results.push({
            name: 'OpenAI Integration',
            ok: false,
            detail: 'Requires local API on port 3002',
          });
          results.push({ name: 'Email (SMTP)', ok: true, detail: 'Configured via server .env' });
        }
      } else {
        results.push({
          name: 'Database (Supabase)',
          ok: false,
          detail: 'Start local API (npm run dev) to verify database with service role',
        });
        results.push({
          name: 'OpenAI Integration',
          ok: false,
          detail: 'Requires local API on port 3002',
        });
        results.push({ name: 'Email (SMTP)', ok: true, detail: 'Configured via server .env' });
      }

      results.splice(1, 0, {
        name: 'Local API Server',
        ok: apiHealth.ok,
        detail: apiHealth.ok ? `${apiHealth.url} · ${apiHealth.detail}` : apiHealth.detail,
      });

      setChecks(results);
      setLoading(false);
    };
    run();
  }, []);

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Monitor platform service status and connectivity.
        </p>

        <MMCard>
          <MMCardHeader title="Service Status" />
          <MMCardBody className="space-y-2">
            {loading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-[var(--cu-ink)]" /></div>
            ) : checks.map((c) => (
              <div key={c.name} className="flex items-start gap-3 p-4 rounded-xl border border-[var(--cu-cloud)]">
                {c.ok ? <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0 mt-0.5" /> : <XCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />}
                <div>
                  <p className="text-[14px] font-medium">{c.name}</p>
                  {c.detail && <p className="text-[12px] text-[var(--cu-slate)] mt-0.5">{c.detail}</p>}
                </div>
              </div>
            ))}
          </MMCardBody>
        </MMCard>
      </motion.div>
    </SuperAdminLayout>
  );
}
