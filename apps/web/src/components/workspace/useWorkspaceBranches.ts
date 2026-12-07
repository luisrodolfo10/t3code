import { useEffect } from "react";
import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { threadFamilies } from "../../state/threads";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useWorkspaceStore, type WorkspaceGraph } from "./workspaceStore";
import { reconcileWorkspaceBranches, workspaceChildThreads } from "./workspaceBranches";

/** Mounts lightweight family rows once per root and reconciles new child references into the canvas. */
export function useWorkspaceBranches(
  key: string,
  graph: WorkspaceGraph,
  threads: ReadonlyArray<EnvironmentThreadShell>,
  enabled: boolean,
) {
  const roots = [
    ...new Set(
      graph.nodes.flatMap((node) => {
        if (!enabled || node.type !== "agent" || node.data.draftId || !node.data.threadKey)
          return [];
        const ref = parseScopedThreadKey(node.data.threadKey);
        if (!ref) return [];
        const shell = threads.find(
          (thread) => thread.environmentId === ref.environmentId && thread.id === ref.threadId,
        );
        return [`${ref.environmentId}:${shell?.lineage.rootThreadId ?? ref.threadId}`];
      }),
    ),
  ]
    .sort()
    .join("\n");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds server thread-family shell rows while their canvas family is visible
  useEffect(() => {
    const releases = roots
      .split("\n")
      .filter(Boolean)
      .map((root) => {
        const ref = parseScopedThreadKey(root)!;
        return threadFamilies.mount(appAtomRegistry, ref.environmentId, ref.threadId);
      });
    return () => {
      for (const release of releases) release();
    };
  }, [roots]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- persists graph references for app-owned children announced by the environment shell
  useEffect(() => {
    if (!enabled) return;
    const children = workspaceChildThreads(threads);
    const next = reconcileWorkspaceBranches(graph, children);
    if (next !== graph)
      useWorkspaceStore
        .getState()
        .updateGraph(key, (current) => reconcileWorkspaceBranches(current, children));
  }, [key, graph, threads, enabled]);
}
