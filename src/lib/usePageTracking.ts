import { useEffect } from "react";
import { trackVisit } from "@/lib/usageTracker";

export function usePageTracking(module: string, label: string): void {
  useEffect(() => {
    const cleanup = trackVisit(module, label);
    return cleanup;
  }, [module, label]);
}
