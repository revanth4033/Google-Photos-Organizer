import { Panel } from '@/components/shared/Panel';
import { formatBytes, formatCount } from '@/lib/utils';
import { UNKNOWN_DATE_FOLDER } from '@/services/organiser';

/** One row per year (null = Unknown Date). Matches both scan and organisation summaries. */
export interface YearRow {
  readonly year: number | null;
  readonly imageCount: number;
  readonly videoCount: number;
  readonly fileCount: number;
  readonly bytes: number;
}

/** Year-by-year table with a total row, shared by scan results and organisation screens. */
export function YearTable({ years, emptyText = 'No photos or videos were found in this folder.' }: { years: readonly YearRow[]; emptyText?: string }) {
  const total = years.reduce(
    (sum, y) => ({
      imageCount: sum.imageCount + y.imageCount,
      videoCount: sum.videoCount + y.videoCount,
      fileCount: sum.fileCount + y.fileCount,
      bytes: sum.bytes + y.bytes,
    }),
    { imageCount: 0, videoCount: 0, fileCount: 0, bytes: 0 },
  );
  const cell = 'px-4 py-2.5 text-right tabular-nums';

  return (
    <Panel className="overflow-x-auto">
      <table className="w-full min-w-[28rem]">
        <caption className="sr-only">Photos and videos by year</caption>
        <thead className="border-b bg-surface-sunken/60 text-caption text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Year
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Images
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Videos
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Total files
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Size
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {years.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                {emptyText}
              </td>
            </tr>
          )}
          {years.map((y) => (
            <tr key={y.year ?? 'unknown'}>
              <th scope="row" className={y.year === null ? 'px-4 py-2.5 text-left font-medium text-warning' : 'px-4 py-2.5 text-left font-medium'}>
                {y.year ?? UNKNOWN_DATE_FOLDER}
              </th>
              <td className={cell}>{formatCount(y.imageCount)}</td>
              <td className={cell}>{formatCount(y.videoCount)}</td>
              <td className={cell}>{formatCount(y.fileCount)}</td>
              <td className={cell}>{formatBytes(y.bytes)}</td>
            </tr>
          ))}
        </tbody>
        {years.length > 0 && (
          <tfoot className="border-t bg-surface-sunken/60 font-medium">
            <tr>
              <th scope="row" className="px-4 py-2.5 text-left">
                Total
              </th>
              <td className={cell}>{formatCount(total.imageCount)}</td>
              <td className={cell}>{formatCount(total.videoCount)}</td>
              <td className={cell}>{formatCount(total.fileCount)}</td>
              <td className={cell}>{formatBytes(total.bytes)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </Panel>
  );
}
