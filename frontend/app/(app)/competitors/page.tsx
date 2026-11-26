'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button, Card, ChipInput, ErrorNote, PageHeader, Skeleton } from '../../../src/components/ui';
import { useBrand } from '../../../src/lib/brand-context';
import { useConfig, useSummary } from '../../../src/lib/queries';
import { api, pct } from '../../../src/services/visibility';

export default function CompetitorsPage() {
  const { brand, canEdit } = useBrand();
  const config = useConfig(brand?.id);
  const summary = useSummary(brand?.id, 90);
  const queryClient = useQueryClient();
  const [competitors, setCompetitors] = useState<string[]>([]);

  useEffect(() => {
    if (config.data) setCompetitors(config.data.competitors);
  }, [config.data]);

  const save = useMutation({
    mutationFn: () => api.saveConfig(brand!.id, { aliases: config.data!.aliases, competitors }),
    onSuccess: () => {
      toast.success('Competitors saved', { description: 'New names count from the next answers you add.' });
      queryClient.invalidateQueries({ queryKey: ['brand', brand!.id] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!brand) return null;
  const dirty = config.data && JSON.stringify(config.data.competitors) !== JSON.stringify(competitors);
  const voice = summary.data?.share_of_voice ?? {};
  const rows = [brand.name, ...competitors]
    .map((name) => ({ name, share: voice[name] ?? 0, isBrand: name === brand.name }))
    .sort((a, b) => b.share - a.share);
  const max = Math.max(...rows.map((r) => r.share), 0.0001);

  return (
    <>
      <PageHeader
        title="Competitors"
        description="The companies you want to be compared with. We count how often the assistants name each of them next to you."
      />
      <ErrorNote error={config.error} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <h2 className="text-[15px] font-medium">Tracked competitors</h2>
          <p className="mt-0.5 mb-4 text-xs text-ink-3">Press Enter after each name. Up to 30.</p>
          {config.isLoading ? (
            <Skeleton className="h-20" />
          ) : (
            <ChipInput value={competitors} onChange={setCompetitors} disabled={!canEdit} placeholder="e.g. HubSpot" />
          )}
          {canEdit && (
            <div className="mt-4 flex items-center gap-3">
              <Button onClick={() => save.mutate()} busy={save.isPending} disabled={!dirty}>
                Save
              </Button>
              {dirty && <span className="text-xs text-ink-3">Unsaved changes</span>}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-[15px] font-medium">Share of voice</h2>
          <p className="mt-0.5 mb-5 text-xs text-ink-3">Share of all mentions in the last 90 days</p>
          {summary.isLoading ? (
            <Skeleton className="h-40" />
          ) : !summary.data?.runs ? (
            <p className="text-sm text-ink-3">No answers yet.</p>
          ) : (
            <ol className="space-y-3">
              {rows.map((r) => (
                <li key={r.name} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3">
                  <span className={r.isBrand ? 'truncate text-sm font-medium' : 'truncate text-sm text-ink-2'}>{r.name}</span>
                  <span className="h-2 overflow-hidden rounded-r-[4px]">
                    <span
                      className="block h-full rounded-r-[4px]"
                      style={{ width: `${(r.share / max) * 100}%`, background: r.isBrand ? 'var(--ink)' : 'var(--rule-strong)' }}
                    />
                  </span>
                  <span className="text-right font-mono text-xs text-ink-3 tabular">{pct(r.share)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
