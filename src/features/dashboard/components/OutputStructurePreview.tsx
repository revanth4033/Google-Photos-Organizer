import { Folder, FolderOpen } from 'lucide-react';
import { Panel } from '@/components/shared/Panel';
import { BACKUP_ROOT_FOLDER, getMediaFolder, UNKNOWN_DATE_FOLDER } from '@/services/organiser';
import { cn } from '@/lib/utils';

function TreeRow({ depth, name, open, muted }: { depth: number; name: string; open?: boolean; muted?: boolean }) {
  const Icon = open ? FolderOpen : Folder;
  return (
    <li className={cn('flex items-center gap-2 py-0.5', muted && 'text-muted-foreground')} style={{ paddingLeft: depth * 18 }}>
      <Icon aria-hidden className={cn('size-3.5 shrink-0', open ? 'text-brand' : 'text-subtle-foreground')} />
      <span className="truncate">{name}</span>
    </li>
  );
}

/**
 * Explains the folder layout the organiser produces. This is a description of
 * the structure, not a listing of real files.
 */
export function OutputStructurePreview() {
  return (
    <section aria-labelledby="structure-heading" className="flex flex-col gap-3">
      <h2 id="structure-heading" className="text-heading">
        Output structure
      </h2>
      <Panel className="flex-1 p-5">
        <ul className="font-mono text-[12.5px] leading-6" aria-label="Example folder structure">
          <TreeRow depth={0} name={`${BACKUP_ROOT_FOLDER}/`} open />
          <TreeRow depth={1} name="2024/" open />
          <TreeRow depth={2} name={`${getMediaFolder('image')}/`} />
          <TreeRow depth={2} name={`${getMediaFolder('video')}/`} />
          <TreeRow depth={1} name="2025/ …" muted />
          <TreeRow depth={1} name={`${UNKNOWN_DATE_FOLDER}/`} />
        </ul>
        <p className="mt-4 border-t pt-4 text-caption text-muted-foreground">
          Each file is placed by the date it was taken, using Google Photos metadata, not the date it was exported or
          downloaded. Files without a reliable date go to {UNKNOWN_DATE_FOLDER}.
        </p>
      </Panel>
    </section>
  );
}
