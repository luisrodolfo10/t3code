import type { AssistantCitation } from "@t3tools/contracts";
import type { WorkspaceTaskState, WorkspaceRelationship } from "./workspaceCopy";
import { create } from "zustand";
import { persist, type PersistStorage, type StorageValue } from "zustand/middleware";
import type { Edge, Node, Viewport } from "@xyflow/react";
import { createDeferredStorage } from "../../lib/storage";

export type WorkspaceNode = Node<
  {
    title: string;
    text: string;
    threadKey?: string;
    draftId?: string;
    taskState?: WorkspaceTaskState | null;
    source?: AssistantCitation;
    collapsed?: boolean;
    childrenCollapsed?: boolean;
    autoParentThreadKey?: string;
    childCount?: number;
    nativeSubagents?: number;
    nativeSubagentsActive?: number;
    status?: string;
    model?: string;
    repository?: string;
    activity?: string;
    attention?: boolean;
    running?: boolean;
    executionStatus?: string;
  },
  "agent" | "note" | "group"
>;
export type WorkspaceEdge = Edge<{ relationship: WorkspaceRelationship; lineage?: boolean }>;
export interface WorkspaceGraph {
  nodes: WorkspaceNode[];
  edges: WorkspaceEdge[];
  viewport?: Viewport;
}
export interface WorkspaceStore {
  workspaces: Record<string, { projectKey: string; title: string }>;
  activeByProject: Record<string, string>;
  select: (projectKey: string, id: string) => void;
  createWorkspace: (projectKey: string, id: string, title: string) => void;
  renameWorkspace: (projectKey: string, id: string, title: string) => void;
  deleteWorkspace: (projectKey: string, id: string) => void;
  enabled: boolean;
  graphs: Record<string, WorkspaceGraph>;
  toggle: () => void;
  updateGraph: (key: string, update: (graph: WorkspaceGraph) => WorkspaceGraph) => void;
  save: (key: string, graph: WorkspaceGraph) => void;
}
// Defer serialization as well as disk writes while dragging or editing notes.
const workspaceStorage = createDeferredStorage<StorageValue<WorkspaceStore>>(
  typeof window !== "undefined" ? window.localStorage : undefined,
  JSON.stringify,
);
const workspacePersistStorage: PersistStorage<WorkspaceStore> = {
  getItem: (name) => {
    const raw = workspaceStorage.getItem(name);
    return typeof raw === "string" ? (JSON.parse(raw) as StorageValue<WorkspaceStore>) : null;
  },
  setItem: (name, value) => workspaceStorage.setItem(name, value),
  removeItem: (name) => workspaceStorage.removeItem(name),
};

/** Keeps spatial organization local; conversation state remains in the environment runtime. */
export const useWorkspaceStore = create<WorkspaceStore>()(
  persist(
    (set) => ({
      workspaces: {},
      activeByProject: {},
      select: (projectKey, id) =>
        set((state) => ({ activeByProject: { ...state.activeByProject, [projectKey]: id } })),
      createWorkspace: (projectKey, id, title) =>
        set((state) => ({
          workspaces: { ...state.workspaces, [id]: { projectKey, title } },
          graphs: { ...state.graphs, [id]: { nodes: [], edges: [] } },
          activeByProject: { ...state.activeByProject, [projectKey]: id },
        })),
      renameWorkspace: (projectKey, id, title) =>
        set((state) => ({ workspaces: { ...state.workspaces, [id]: { projectKey, title } } })),
      deleteWorkspace: (projectKey, id) =>
        set((state) => {
          const workspaces = { ...state.workspaces };
          const graphs = { ...state.graphs };
          delete workspaces[id];
          delete graphs[id];
          return {
            workspaces,
            graphs,
            activeByProject: { ...state.activeByProject, [projectKey]: projectKey },
          };
        }),
      enabled: false,
      graphs: {},
      toggle: () => set((state) => ({ enabled: !state.enabled })),
      updateGraph: (key, update) =>
        set((state) => ({
          graphs: { ...state.graphs, [key]: update(state.graphs[key] ?? { nodes: [], edges: [] }) },
        })),
      save: (key, graph) => set((state) => ({ graphs: { ...state.graphs, [key]: graph } })),
    }),
    {
      name: "t3code:visual-workspaces:v1",
      storage: workspacePersistStorage,
    },
  ),
);

/** Receives organization changes from other tabs before their next canvas edit. */
function receiveWorkspaceStorage(event: StorageEvent) {
  if (event.storageArea === window.localStorage && event.key === "t3code:visual-workspaces:v1") {
    void useWorkspaceStore.persist.rehydrate();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", receiveWorkspaceStorage);
  window.addEventListener("pagehide", workspaceStorage.flush);
  import.meta.hot?.dispose(() => {
    workspaceStorage.flush();
    window.removeEventListener("storage", receiveWorkspaceStorage);
    window.removeEventListener("pagehide", workspaceStorage.flush);
  });
}
