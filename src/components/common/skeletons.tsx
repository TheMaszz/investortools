import { cn } from "@/lib/utils";

function Block({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface", className)} aria-hidden />;
}

function PanelBox({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("rounded-2xl border border-border bg-card p-6", className)}>{children}</div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Block className="h-8 w-56" />
      <Block className="h-4 w-full max-w-md" />
    </div>
  );
}

/** Mirrors the overview: hero value with chart, action queue, then two columns. */
export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-live="polite">
      <HeaderSkeleton />
      <div className="grid gap-4 lg:grid-cols-12">
        <PanelBox className="lg:col-span-8">
          <Block className="h-4 w-24" />
          <Block className="mt-3 h-10 w-64" />
          <Block className="mt-2 h-4 w-40" />
          <Block className="mt-8 h-48 w-full" />
        </PanelBox>
        <PanelBox className="lg:col-span-4">
          <Block className="h-4 w-32" />
          <div className="mt-6 flex flex-col gap-6">
            {[0, 1, 2].map((item) => (
              <div key={item} className="flex flex-col gap-2">
                <Block className="h-4 w-24" />
                <Block className="h-4 w-full" />
              </div>
            ))}
          </div>
        </PanelBox>
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <PanelBox className="h-72 lg:col-span-8" />
        <PanelBox className="h-72 lg:col-span-4" />
      </div>
    </div>
  );
}

/** Table pages: stat strip then rows. */
export function TableSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-live="polite">
      <HeaderSkeleton />
      <PanelBox className="h-24" />
      <PanelBox className="p-0">
        <div className="flex flex-col divide-y divide-border">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="flex items-center gap-6 px-6 py-4">
              <Block className="h-5 w-16" />
              <Block className="h-4 flex-1" />
              <Block className="hidden h-4 w-24 sm:block" />
              <Block className="h-6 w-16" />
            </div>
          ))}
        </div>
      </PanelBox>
    </div>
  );
}

/** Ticker and report pages: header, wide chart, side column. */
export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-live="polite">
      <div className="flex items-end justify-between gap-6">
        <div className="flex flex-col gap-3">
          <Block className="h-4 w-20" />
          <Block className="h-10 w-40" />
          <Block className="h-4 w-48" />
        </div>
        <Block className="h-10 w-36" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <PanelBox className="h-96 lg:col-span-8" />
        <div className="flex flex-col gap-4 lg:col-span-4">
          <PanelBox className="h-40" />
          <PanelBox className="h-40" />
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-live="polite">
      <HeaderSkeleton />
      <div className="grid gap-4 lg:grid-cols-12">
        <PanelBox className="h-96 lg:col-span-8" />
        <PanelBox className="h-96 lg:col-span-4" />
      </div>
    </div>
  );
}
