import type { WorkspaceGraph, WorkspaceNode } from "./workspaceStore";

export interface WorkspaceBranchThread {
  environmentId: string;
  id: string;
  title: string;
  lineage: {
    parentThreadId: string | null;
    relationshipToParent: "fork" | "subagent" | null;
    sideChat?: boolean | undefined;
    workflowStep?: boolean | undefined;
  };
  delegatedFrom: { environmentId: string; threadId: string } | null | undefined;
  source: { creationSource: string };
  runtime: { status: string } | null;
  archivedAt: string | null;
  deletedAt: string | null;
}

export interface WorkspaceChildThread {
  threadKey: string;
  parentThreadKey: string;
  title: string;
  native: boolean;
  active: boolean;
  relationship: "spawned" | "forked";
}

/** Uses T3's recorded lineage and creation source; side chats and workflow steps keep their own views. */
export function workspaceChildThreads(
  threads: ReadonlyArray<WorkspaceBranchThread>,
): WorkspaceChildThread[] {
  return threads.flatMap((thread) => {
    if (
      thread.deletedAt ||
      thread.archivedAt ||
      thread.lineage.sideChat ||
      thread.lineage.workflowStep
    )
      return [];
    const parent =
      thread.delegatedFrom ??
      (thread.lineage.parentThreadId
        ? { environmentId: thread.environmentId, threadId: thread.lineage.parentThreadId }
        : null);
    if (!parent) return [];
    return [
      {
        threadKey: `${thread.environmentId}:${thread.id}`,
        parentThreadKey: `${parent.environmentId}:${parent.threadId}`,
        title: thread.title,
        native: thread.source.creationSource === "provider",
        active: ["preparing", "queued", "starting", "running", "waiting"].includes(
          thread.runtime?.status ?? "",
        ),
        relationship:
          thread.lineage.relationshipToParent === "fork"
            ? ("forked" as const)
            : ("spawned" as const),
      },
    ];
  });
}

/** Adds app-owned descendants once, retaining positions and rows absent from a partial shell. */
export function reconcileWorkspaceBranches(
  graph: WorkspaceGraph,
  children: ReadonlyArray<WorkspaceChildThread>,
): WorkspaceGraph {
  let nodes = [...graph.nodes];
  let edges = [...graph.edges];
  let changed = false;
  let removed = true;
  while (removed) {
    const present = new Set(
      nodes.flatMap((node) => (node.data.threadKey ? [node.data.threadKey] : [])),
    );
    const next = nodes.filter(
      (node) => !node.data.autoParentThreadKey || present.has(node.data.autoParentThreadKey),
    );
    removed = next.length !== nodes.length;
    if (removed) {
      nodes = next;
      changed = true;
    }
  }
  const nodeByThread = new Map(
    nodes.flatMap((node) => (node.data.threadKey ? [[node.data.threadKey, node] as const] : [])),
  );
  let added = true;
  while (added) {
    added = false;
    for (const child of children) {
      if (child.native || child.threadKey === child.parentThreadKey) continue;
      const parent = nodeByThread.get(child.parentThreadKey);
      if (!parent) continue;
      let node = nodeByThread.get(child.threadKey);
      if (!node) {
        const group = nodes.find((item) => item.id === parent.parentId);
        node = {
          id: `workspace:child:${child.threadKey}`,
          type: "agent",
          deletable: false,
          position: {
            x: parent.position.x + (group?.position.x ?? 0) + 352,
            y: parent.position.y + (group?.position.y ?? 0),
          },
          data: {
            title: child.title,
            text: "",
            threadKey: child.threadKey,
            autoParentThreadKey: child.parentThreadKey,
          },
        };
        while (
          nodes.some(
            (other) =>
              !other.parentId &&
              Math.abs(other.position.x - node!.position.x) < 320 &&
              Math.abs(other.position.y - node!.position.y) < 260,
          )
        )
          node.position.y += 280;
        nodes.push(node);
        nodeByThread.set(child.threadKey, node);
        added = true;
        changed = true;
      }
      if (
        !edges.some(
          (edge) => edge.source === parent.id && edge.target === node.id && edge.data?.lineage,
        )
      ) {
        edges.push({
          id: `workspace:lineage:${parent.id}:${node.id}`,
          source: parent.id,
          target: node.id,
          deletable: false,
          data: { relationship: child.relationship, lineage: true },
        });
        changed = true;
      }
    }
  }
  if (!changed) return graph;
  const presentIds = new Set(nodes.map((node) => node.id));
  edges = edges.filter((edge) => presentIds.has(edge.source) && presentIds.has(edge.target));
  return { ...graph, nodes, edges };
}

/** Hides collapsed branch descendants and group contents together, including their connecting edges. */
export function hiddenWorkspaceNodes(
  nodes: WorkspaceNode[],
  edges: WorkspaceGraph["edges"],
): ReadonlySet<string> {
  const hidden = new Set<string>();
  const pending: string[] = [];
  for (const node of nodes) {
    if (node.data.childrenCollapsed)
      pending.push(
        ...edges
          .filter((edge) => edge.source === node.id && edge.data?.lineage)
          .map((edge) => edge.target),
      );
    if (node.type === "group" && node.data.collapsed)
      pending.push(...nodes.filter((child) => child.parentId === node.id).map((child) => child.id));
  }
  while (pending.length) {
    const id = pending.pop()!;
    if (hidden.has(id)) continue;
    hidden.add(id);
    pending.push(...nodes.filter((node) => node.parentId === id).map((node) => node.id));
    pending.push(
      ...edges
        .filter((edge) => edge.source === id && edge.data?.lineage)
        .map((edge) => edge.target),
    );
  }
  return hidden;
}
