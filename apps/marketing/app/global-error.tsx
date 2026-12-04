"use client";

import { ReportError } from "@/components/report-error";
import DefaultGlobalError from "vinext/shims/default-global-error";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <ReportError error={error} />
      <DefaultGlobalError error={error} reset={reset} />
    </>
  );
}
