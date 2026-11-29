import type { WorkspaceNode } from "./workspaceStore";

/** Removes a container while preserving its cards at their absolute canvas positions. */
export function ungroupNodes(nodes: WorkspaceNode[], groupId: string): WorkspaceNode[] {
  const group = nodes.find((node) => node.id === groupId && node.type === "group");
  if (!group) return nodes;
  return nodes
    .filter((node) => node.id !== groupId)
    .map((node) => {
      if (node.parentId !== groupId) return node;
      const { parentId: _parentId, ...card } = node;
      return {
        ...card,
        hidden: false,
        position: { x: node.position.x + group.position.x, y: node.position.y + group.position.y },
      };
    });
}

interface WorkspaceDraftSnapshot {
  hasContent: boolean;
  submitting: boolean;
  promotedThreadKey: string | null;
}

/** Drops abandoned empty draft references; sent conversations retain their graph position. */
export function reconcileWorkspaceDrafts(
  graph: import("./workspaceStore").WorkspaceGraph,
  activeDraftId: string | null,
  readDraft: (draftId: string) => WorkspaceDraftSnapshot,
): import("./workspaceStore").WorkspaceGraph {
  const removed = new Set<string>();
  let changed = false;
  const nodes = graph.nodes.flatMap((node): WorkspaceNode[] => {
    const draftId = node.data.draftId;
    if (node.type !== "agent" || !draftId) return [node];
    const draft = readDraft(draftId);
    if (draft.promotedThreadKey) {
      changed = true;
      const { draftId: _draftId, ...data } = node.data;
      return [{ ...node, data: { ...data, threadKey: draft.promotedThreadKey } }];
    }
    if (draftId === activeDraftId || draft.hasContent || draft.submitting) return [node];
    changed = true;
    removed.add(node.id);
    return [];
  });
  return changed
    ? {
        ...graph,
        nodes,
        edges: graph.edges.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target)),
      }
    : graph;
}

/** Identifies the original response even if the pinned note's title or text is edited. */
export function workspaceFindingKey(
  source: import("@t3tools/contracts").AssistantCitation,
): string {
  return `${source.environmentId}:${source.threadId}:${source.messageId}`;
}

/** Pins one editable snapshot per response and keeps its exact source citation. */
export function pinWorkspaceFinding(
  graph: import("./workspaceStore").WorkspaceGraph,
  id: string,
  title: string,
  finding: import("./WorkspaceFindingContext").WorkspaceFinding,
) {
  const existing = graph.nodes.find(
    (node) =>
      node.data.source &&
      workspaceFindingKey(node.data.source) === workspaceFindingKey(finding.citation),
  );
  if (existing) return { graph, nodeId: existing.id };
  const source = graph.nodes.find(
    (node) =>
      node.type === "agent" &&
      node.data.threadKey === `${finding.citation.environmentId}:${finding.citation.threadId}`,
  );
  const parent = graph.nodes.find((node) => node.id === source?.parentId);
  const node: WorkspaceNode = {
    id,
    type: "note",
    position: {
      x: (source?.position.x ?? 0) + (parent?.position.x ?? 0) + 352,
      y: (source?.position.y ?? 80) + (parent?.position.y ?? 0),
    },
    data: { title, text: finding.text, source: finding.citation },
  };
  while (
    graph.nodes.some(
      (other) =>
        !other.parentId &&
        Math.abs(other.position.x - node.position.x) < 320 &&
        Math.abs(other.position.y - node.position.y) < 220,
    )
  ) {
    node.position.y += 240;
  }
  return {
    graph: {
      ...graph,
      nodes: [...graph.nodes, node],
      edges: source
        ? [
            ...graph.edges,
            {
              id: `${id}:source`,
              source: source.id,
              target: id,
              data: { relationship: "related" as const },
            },
          ]
        : graph.edges,
    },
    nodeId: id,
  };
}
