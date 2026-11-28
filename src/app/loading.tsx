import React from "react";
import { Skeleton, StatGridSkeleton } from "@/components/ui/loading-state";

export default function GlobalLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading workspace">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      <StatGridSkeleton count={8} />
    </div>
  );
}
