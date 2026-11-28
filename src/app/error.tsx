"use client";

import React, { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[OrderPro Route Error]", error);
  }, [error]);

  return (
    <div className="py-8">
      <ErrorState
        title="Something went wrong in this workspace"
        message={
          error.message ||
          "An unexpected error occurred while rendering this section."
        }
        onRetry={reset}
        retryLabel="Reload Section"
      />
    </div>
  );
}
