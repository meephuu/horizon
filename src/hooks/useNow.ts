import { useEffect, useState } from "react";

/** The current time, updated every minute (for "14 min ago", "started 12 min ago", the date line). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
