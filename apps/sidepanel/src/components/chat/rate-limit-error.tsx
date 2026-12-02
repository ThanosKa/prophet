import { useState } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { Clock, X } from "lucide-react";

type RateLimitErrorProps = {
  error: string;
  retryAfter?: number | null;
  remaining?: number | null;
  onDismiss?: () => void;
};

function CountdownTicker({ onTick }: { onTick: () => void }) {
  useMountEffect(() => {
    const interval = setInterval(onTick, 1000);
    return () => clearInterval(interval);
  });
  return null;
}

export function RateLimitError({
  error,
  retryAfter,
  remaining,
  onDismiss,
}: RateLimitErrorProps) {
  const [elapsed, setElapsed] = useState(0);
  const [seenRetryAfter, setSeenRetryAfter] = useState(retryAfter);
  if (seenRetryAfter !== retryAfter) {
    setSeenRetryAfter(retryAfter);
    setElapsed(0);
  }

  const total = retryAfter && retryAfter > 0 ? retryAfter : 0;
  const countdown = Math.max(0, total - elapsed);
  const running = countdown > 0;

  const progressPercent = retryAfter
    ? ((retryAfter - countdown) / retryAfter) * 100
    : 0;

  const formatTime = (seconds: number): string => {
    if (seconds < 60) {
      return `${seconds} second${seconds !== 1 ? "s" : ""}`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  };

  return (
    <div
      role="alert"
      className="mx-4 mb-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg"
    >
      {running && (
        <CountdownTicker
          key={retryAfter}
          onTick={() => setElapsed((prev) => prev + 1)}
        />
      )}
      <div className="flex items-start gap-3">
        <Clock className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-destructive font-medium">{error}</p>
          {countdown > 0 && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1 bg-destructive/20 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full bg-destructive transition-all duration-1000 ease-linear"
                  style={{
                    width: `${progressPercent}%`,
                  }}
                />
              </div>
              <p className="text-xs text-destructive/80 font-medium tabular-nums shrink-0">
                {formatTime(countdown)}
              </p>
            </div>
          )}
          {remaining !== null && remaining !== undefined && (
            <p className="text-xs text-destructive/70 mt-1.5">
              {remaining} request{remaining !== 1 ? "s" : ""} remaining
            </p>
          )}
        </div>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="cursor-pointer shrink-0 p-1 hover:bg-destructive/10 rounded transition-colors"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4 text-destructive" />
          </button>
        )}
      </div>
    </div>
  );
}
