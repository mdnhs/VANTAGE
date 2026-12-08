'use client';

import { HistoryIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { CardSkeleton } from '@/components/admin/dashboard/skeletons';
import { SchemaForm } from '@/components/admin/schema-form/schema-form';
import { Button } from '@/components/ui/button';
import { useActor, useCan } from '@/contexts/actor-provider';
import { GLOBAL_ACCESS, GLOBAL_LABELS, isPreviewableGlobal, type EditableGlobalKey } from '@/lib/content/global-access';
import { GLOBALS } from '@/lib/content/globals';

import { GLOBAL_FIELD_UI } from '../global-ui';
import { useSaveGlobal } from '../hooks/api/mutation/use-save-global';
import { useGlobal } from '../hooks/api/query/use-global';
import { CONFLICT_MESSAGE } from '../lib/submit-result';
import { DraftGlobalForm } from './draft-global-form';
import { GlobalHistory } from './global-history';

// Globals go live on save, guarded by version. The form is keyed by version so
// a save, a restore or a conflict reload shows exactly what is stored.
export function GlobalForm({
  settingKey,
  onValuesChange,
  stacked = false,
  onlyFields,
}: {
  settingKey: EditableGlobalKey;
  // Single-key editors only: live values for previews.
  onValuesChange?: (values: unknown) => void;
  // Sections as cards one under another (short forms beside a preview) rather than tabs.
  stacked?: boolean;
  // Show only these top-level fields of the document.
  onlyFields?: readonly string[];
}) {
  const doc = useGlobal(settingKey);
  const { save } = useSaveGlobal(settingKey);
  // View-as is read-only: the API refuses the write, so the form says so up front.
  const allowed = useCan(GLOBAL_ACCESS[settingKey].update);
  const viewingAs = useActor().impersonatedBy;
  const canUpdate = allowed && !viewingAs;
  const [historyOpen, setHistoryOpen] = useState(false);
  // Held here, outside the version-keyed SchemaForm: the conflict reload
  // remounts the form, which would drop an error set on the old instance.
  const [conflict, setConflict] = useState(false);
  const label = GLOBAL_LABELS[settingKey];

  if (doc.isError) {
    return (
      <div role='alert' className='flex flex-col items-start gap-3'>
        <p>{doc.error.message}</p>
        <Button variant='outline' onClick={() => void doc.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!doc.data) return <CardSkeleton />;
  // Website page copy edits as a draft beside a live preview, and goes live on Publish.
  if (isPreviewableGlobal(settingKey)) {
    return <DraftGlobalForm settingKey={settingKey} doc={doc.data} canUpdate={canUpdate} />;
  }
  const { version, value } = doc.data;

  return (
    <section aria-label={label} className='flex flex-col gap-4'>
      {conflict ? (
        <p role='alert' className='rounded-xl border border-destructive/40 p-3 text-sm text-destructive'>
          {CONFLICT_MESSAGE}
        </p>
      ) : null}
      {/* Read-only for roles that can read but not update; the API still refuses their PUT. */}
      <SchemaForm
        key={`${settingKey}:${version}`}
        schema={GLOBALS[settingKey]}
        overrides={GLOBAL_FIELD_UI[settingKey]}
        defaultValues={value as never}
        submitLabel={`Save ${label.toLowerCase()}`}
        readOnly={!canUpdate}
        disabled={!canUpdate}
        // Fields outside any section (the consent banner, for one) still get a card.
        leafTitle={label}
        toolbar={
          <Button variant='outline' size='sm' onClick={() => setHistoryOpen(true)}>
            <HistoryIcon data-icon='inline-start' />
            History
          </Button>
        }
        // Forms with sections (the footer) show them as horizontal tabs.
        sectionTabs={!stacked}
        onlyFields={onlyFields}
        onValuesChange={onValuesChange}
        onSubmit={async (next) => {
          setConflict(false);
          const result = await save({ version, value: next });
          if (result.saved) {
            toast.success(`${label} saved`);
            return;
          }
          if (result.conflict) {
            setConflict(true);
            return;
          }
          return result;
        }}
      />
      <GlobalHistory
        settingKey={settingKey}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        version={version}
        canRestore={canUpdate}
      />
    </section>
  );
}
