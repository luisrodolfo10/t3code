import { useRef, useState } from "react";
import { useWorkspaceStore, type WorkspaceGraph } from "./workspaceStore";

/** Keeps a bounded, in-memory edit history; agent execution and selection never enter it. */
export function useWorkspaceHistory(key: string) {
  const history = useRef(
    new Map<string, { past: WorkspaceGraph[]; future: WorkspaceGraph[]; at: number }>(),
  );
  const [availability, setAvailability] = useState<
    Record<string, { canUndo: boolean; canRedo: boolean }>
  >({});
  const entry = availability[key];
  /** Records immutable graph references, coalescing typing without serializing the graph. */
  function checkpoint(coalesce = false) {
    const graph = useWorkspaceStore.getState().graphs[key] ?? { nodes: [], edges: [] };
    const current = history.current.get(key) ?? { past: [], future: [], at: 0 };
    if (!coalesce || Date.now() - current.at > 500) {
      current.past.push(graph);
      if (current.past.length > 40) current.past.shift();
    }
    current.future = [];
    current.at = Date.now();
    history.current.set(key, current);
    if (history.current.size > 20) history.current.delete(history.current.keys().next().value!);
    setAvailability((value) => ({
      ...value,
      [key]: { canUndo: !!current.past.length, canRedo: !!current.future.length },
    }));
  }
  /** Restores organization only; the runtime continues independently. */
  function travel(redo: boolean) {
    const current = history.current.get(key);
    const source = redo ? current?.future : current?.past;
    const graph = source?.pop();
    if (!current || !graph) return;
    (redo ? current.past : current.future).push(
      useWorkspaceStore.getState().graphs[key] ?? { nodes: [], edges: [] },
    );
    current.at = 0;
    useWorkspaceStore.getState().save(key, graph);
    setAvailability((value) => ({
      ...value,
      [key]: { canUndo: !!current.past.length, canRedo: !!current.future.length },
    }));
  }
  return {
    checkpoint,
    undo: () => travel(false),
    redo: () => travel(true),
    canUndo: entry?.canUndo ?? false,
    canRedo: entry?.canRedo ?? false,
  };
}
