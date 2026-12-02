export interface HealthStatus {
  status: 'ok';
  db: 'up' | 'down';
}

export type HealthLabel = 'API et base disponibles' | 'Base indisponible' | 'API injoignable';

/** Libellé affiché pour l'état de l'API (null = la requête a échoué). */
export function describeHealth(health: HealthStatus | null): HealthLabel {
  if (!health) return 'API injoignable';
  return health.db === 'up' ? 'API et base disponibles' : 'Base indisponible';
}

export async function fetchHealth(fetchFn: typeof fetch = fetch): Promise<HealthStatus | null> {
  try {
    const res = await fetchFn('/api/health');
    if (!res.ok) return null;
    return (await res.json()) as HealthStatus;
  } catch {
    return null;
  }
}
