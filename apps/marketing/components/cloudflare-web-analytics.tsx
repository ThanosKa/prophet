import { isWorkerRuntime } from "@/lib/runtime";

const BEACON_TOKEN = "78e27d1fb0b6460fbece52cca9cfb15a";

export function CloudflareWebAnalytics() {
  if (process.env.NODE_ENV !== "production" || !isWorkerRuntime()) return null;
  return (
    <script
      defer
      src="https://static.cloudflareinsights.com/beacon.min.js"
      data-cf-beacon={JSON.stringify({ token: BEACON_TOKEN })}
    />
  );
}
