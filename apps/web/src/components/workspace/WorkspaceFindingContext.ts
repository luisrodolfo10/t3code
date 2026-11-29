import { createContext } from "react";
import type { AssistantCitation } from "@t3tools/contracts";

export interface WorkspaceFinding {
  text: string;
  citation: AssistantCitation;
}

export const WorkspaceFindingContext = createContext<{
  pin: (finding: WorkspaceFinding) => void;
  pinnedSources: ReadonlySet<string>;
} | null>(null);
