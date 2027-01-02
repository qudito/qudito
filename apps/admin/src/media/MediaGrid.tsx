import { useEffect, useEffectEvent, useRef } from 'react'
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import type { MediaIndexQuery, MediaIndexRow } from '@qudito/core'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { useMediaIndex } from '../data/media-index-store'
import { useNotify } from '../ui/notify'
import { instanceKey, useQueryError } from '../lib/query'
import { resolveMediaSrc } from '../editor/media-src'

/** Items per page; the grid owns paging (Load more), ignoring any offset/limit
 *  on the incoming query so both /media and the picker paginate identically. */
export const MEDIA_PAGE_SIZE = 24

/** Shown both in place of the grid and as the toast, so the failure is visible
 *  whether the reader is looking at the grid or elsewhere on the screen. */
const LOAD_FAILED_MESSAGE =
  "Couldn't load the media library. Check your connection and try again."

export interface PickPayload {
  src: string
  row: MediaIndexRow
}

export interface MediaGridProps {
  mode: 'manage' | 'pick'
  apiBase: string
  query: MediaIndexQuery
  onPick?: (payload: PickPayload) => void
  onSelect?: (row: MediaIndexRow) => void
  onQueryChange?: (q: Partial<MediaIndexQuery>) => void
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function FileIcon() {
  return (
    <svg
      className="size-10 text-muted-foreground opacity-60"
      viewBox="0 0 24 24"
      width="40"
      height="40"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.172 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8.828a2 2 0 00-.586-1.414l-3.828-3.828A2 2 0 0015.172 2z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 2v5a1 1 0 001 1h5"
      />
    </svg>
  )
}

export function MediaGrid({
  mode,
  apiBase,
  query,
  onPick,
  onSelect
}: MediaGridProps) {
  const index = useMediaIndex()
  const notify = useNotify()
  const { q, type, sort } = query

  // The grid is the single source of paging: one page is MEDIA_PAGE_SIZE rows from the
  // number already loaded, overriding any offset/limit the caller put on `query`.
  const library = useInfiniteQuery({
    queryKey: ['media', instanceKey(index), { q, type, sort }],
    queryFn: async ({ pageParam: offset }) => {
      await index.ensureBuilt()
      return index.query({ ...query, offset, limit: MEDIA_PAGE_SIZE })
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.rows.length, 0)
      return last.rows.length > 0 && loaded < last.total ? loaded : undefined
    },
    // Keep the tiles on screen while a new filter loads.
    placeholderData: keepPreviousData
  })
  const rows = library.data?.pages.flatMap((p) => p.rows) ?? null
  const total = library.data?.pages.at(-1)?.total ?? 0

  const reportFailure = (err: unknown) => {
    console.error('[media] loading the media library failed', err)
    notify.error(LOAD_FAILED_MESSAGE)
  }
  // A failed "Load more" keeps the tiles already on screen: only the extra page is
  // missing, and the button re-enables so the reader can just try again.
  useQueryError(library, (err) => {
    if (!library.isFetchNextPageError) return reportFailure(err)
    console.error('[media] loading another page of media failed', err)
    notify.error(
      "Couldn't load more media. Check your connection and try again."
    )
  })

  // The first page comes from the local copy, so it is quick; then catch that copy up with
  // the server once per visit and re-read.
  const { refetch } = library
  const loaded = library.data !== undefined
  const onCatchUpFailed = useEffectEvent(reportFailure)
  const caughtUp = useRef<typeof index | null>(null)
  useEffect(() => {
    if (!loaded || caughtUp.current === index) return
    caughtUp.current = index
    void index
      .refresh()
      .then(() => refetch())
      .catch(onCatchUpFailed)
  }, [loaded, index, refetch])

  const handleTileClick = (row: MediaIndexRow) => {
    if (mode === 'pick') {
      onPick?.({ src: '/media/' + row.key, row })
    } else {
      onSelect?.(row)
    }
  }

  // A failed FIRST load has no rows to show, so the failure takes the grid's
  // place: an honest, retryable state the reader can tell apart from "empty".
  // A later failure (the SWR refresh, or Load more) keeps the rows it already
  // has and reports through the toast alone.
  if (rows === null && library.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 px-5 py-12 text-center"
      >
        <p className="text-sm text-muted-foreground">{LOAD_FAILED_MESSAGE}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void library.refetch()}
        >
          Try again
        </Button>
      </div>
    )
  }

  if (rows === null) {
    return (
      <div
        className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3"
        aria-busy="true"
        aria-label="Loading media"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-40 rounded-md" />
        ))}
      </div>
    )
  }

  if (rows.length === 0) {
    const isEmpty = !query.q && (!query.type || query.type === 'all')
    return (
      <p className="px-5 py-12 text-center text-sm text-muted-foreground">
        {isEmpty ? 'No media yet' : 'No matches'}
      </p>
    )
  }

  return (
    <>
      <div
        className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3"
        data-total={total}
      >
        {rows.map((row) => {
          const thumbSrc = row.isImage
            ? resolveMediaSrc('/media/' + (row.thumbKey ?? row.key), apiBase)
            : null

          return (
            <button
              key={row.mediaKey}
              type="button"
              aria-label={row.filename}
              onClick={() => handleTileClick(row)}
              className="group flex flex-col overflow-hidden rounded-md border border-border bg-card text-left shadow-sm transition-[border-color,box-shadow] hover:border-ring hover:ring-2 hover:ring-ring/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-muted">
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={row.filename}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <FileIcon />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-0.5 px-2.5 py-2">
                <span className="truncate text-xs font-medium">
                  {row.filename}
                </span>
                {row.isImage && row.width != null && row.height != null && (
                  <span className="text-[11px] text-muted-foreground">
                    {row.width}×{row.height}
                  </span>
                )}
                <span className="text-[11px] text-muted-foreground">
                  {humanSize(row.bytes)}
                </span>
              </div>
            </button>
          )
        })}
      </div>
      {library.hasNextPage && (
        <div className="flex justify-center pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void library.fetchNextPage()}
            disabled={library.isFetchingNextPage}
          >
            {library.isFetchingNextPage
              ? 'Loading…'
              : `Load more (${total - rows.length} more)`}
          </Button>
        </div>
      )}
    </>
  )
}
