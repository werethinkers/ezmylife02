import { useEffect, useState } from "react";

/**
 * The app's name from the built-in catalogue (src/data/catalog), for an app whose row is not in the database's
 * tools_catalog yet (batch 6, F111: Mind Map Maker showed "App" as its heading and "mind-map-maker" as its title).
 * The catalogue is loaded only when it is needed, as its own chunk.
 */
export function useStaticToolName(toolId: string | undefined, needed: boolean): string | undefined {
  const [name, setName] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!toolId || !needed) return;
    let live = true;
    void import("@/data/toolsDatabase")
      .then((m) => {
        if (live) setName(m.toolsDatabase.find((t) => t.id === toolId)?.name);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [toolId, needed]);
  return needed ? name : undefined;
}
