import { expect, it } from "vite-plus/test";
import {
  workspaceChildThreads,
  reconcileWorkspaceBranches,
  hiddenWorkspaceNodes,
  type WorkspaceBranchThread,
} from "./workspaceBranches";
import type { WorkspaceGraph } from "./workspaceStore";

/** Builds a shell-shaped lineage fixture without subscribing to conversation histories. */
function thread(id: string, parent: string | null, creationSource = "mcp"): WorkspaceBranchThread {
  return {
    environmentId: "one",
    id,
    title: id,
    source: { creationSource },
    lineage: { parentThreadId: parent, relationshipToParent: parent ? "subagent" : null },
    delegatedFrom: null,
    runtime: { status: "running" },
    archivedAt: null,
    deletedAt: null,
  };
}

it("discovers app children, forks and linked children while summarizing provider-native children", () => {
  const children = workspaceChildThreads([
    thread("worker", "root"),
    thread("native", "root", "provider"),
    {
      ...thread("fork", "root", "web"),
      lineage: { parentThreadId: "root", relationshipToParent: "fork" },
    },
    {
      ...thread("linked", null),
      environmentId: "two",
      delegatedFrom: { environmentId: "one", threadId: "root" },
    },
    { ...thread("side", "root"), lineage: { ...thread("side", "root").lineage, sideChat: true } },
    {
      ...thread("workflow", "root"),
      lineage: { ...thread("workflow", "root").lineage, workflowStep: true },
    },
    { ...thread("deleted", "root"), deletedAt: "2026-01-01" },
  ]);
  expect(
    children.map((child) => [
      child.threadKey,
      child.parentThreadKey,
      child.native,
      child.relationship,
    ]),
  ).toEqual([
    ["one:worker", "one:root", false, "spawned"],
    ["one:native", "one:root", true, "spawned"],
    ["one:fork", "one:root", false, "forked"],
    ["two:linked", "one:root", false, "spawned"],
  ]);
});

it("adds a durable descendant tree once and preserves layout through partial shell snapshots", () => {
  const graph: WorkspaceGraph = {
    nodes: [
      {
        id: "parent",
        type: "agent",
        position: { x: 0, y: 0 },
        data: { title: "Root", text: "", threadKey: "one:root" },
      },
    ],
    edges: [],
  };
  const children = workspaceChildThreads([
    thread("grandchild", "child"),
    thread("child", "root"),
    thread("native", "root", "provider"),
    { ...thread("unrelated", "root"), environmentId: "two" },
  ]);
  const added = reconcileWorkspaceBranches(graph, children);
  expect(added.nodes.map((node) => node.data.threadKey)).toEqual([
    "one:root",
    "one:child",
    "one:grandchild",
  ]);
  expect(added.edges).toHaveLength(2);
  expect(added.edges.every((edge) => edge.data?.lineage && edge.deletable === false)).toBe(true);
  const moved: WorkspaceGraph = {
    ...added,
    nodes: added.nodes.map((node) =>
      node.data.threadKey === "one:child"
        ? { ...node, position: { x: 900, y: -20 }, data: { ...node.data, taskState: "accepted" } }
        : node,
    ),
  };
  expect(reconcileWorkspaceBranches(moved, children)).toBe(moved);
  expect(reconcileWorkspaceBranches(moved, [])).toBe(moved);
  const collapsed = moved.nodes.map((node) =>
    node.id === "parent" ? { ...node, data: { ...node.data, childrenCollapsed: true } } : node,
  );
  expect([...hiddenWorkspaceNodes(collapsed, moved.edges)].sort()).toEqual(
    moved.nodes
      .slice(1)
      .map((node) => node.id)
      .sort(),
  );
  expect(hiddenWorkspaceNodes(moved.nodes, moved.edges).size).toBe(0);
  const removed = reconcileWorkspaceBranches(
    { ...moved, nodes: moved.nodes.filter((node) => node.id !== "parent") },
    children,
  );
  expect(removed.nodes).toEqual([]);
  expect(removed.edges).toEqual([]);
  expect(graph.nodes).toHaveLength(1);
});

it("reuses manually placed children and hides branches inside collapsed groups", () => {
  const graph: WorkspaceGraph = {
    nodes: [
      {
        id: "group",
        type: "group",
        position: { x: 0, y: 0 },
        data: { title: "Topic", text: "", collapsed: true },
      },
      {
        id: "parent",
        type: "agent",
        parentId: "group",
        position: { x: 20, y: 60 },
        data: { title: "Root", text: "", threadKey: "one:root" },
      },
      {
        id: "existing",
        type: "agent",
        position: { x: 500, y: 100 },
        data: { title: "Child", text: "", threadKey: "one:child" },
      },
    ],
    edges: [],
  };
  const children = workspaceChildThreads([thread("child", "root")]);
  const linked = reconcileWorkspaceBranches(graph, children);
  expect(linked.nodes).toHaveLength(3);
  expect(linked.nodes[2]).toBe(graph.nodes[2]);
  expect(linked.edges[0]?.target).toBe("existing");
  expect([...hiddenWorkspaceNodes(linked.nodes, linked.edges)].sort()).toEqual([
    "existing",
    "parent",
  ]);
});
