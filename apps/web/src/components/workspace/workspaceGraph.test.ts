import { EnvironmentId, ThreadId, MessageId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";
import { ungroupNodes, reconcileWorkspaceDrafts, pinWorkspaceFinding } from "./workspaceGraph";
import type { WorkspaceNode, WorkspaceGraph } from "./workspaceStore";

it("ungroups collapsed cards without losing their position or content", () => {
  const nodes: WorkspaceNode[] = [
    {
      id: "group",
      type: "group",
      position: { x: -100, y: 200 },
      data: { title: "Geometry", text: "" },
    },
    {
      id: "note",
      type: "note",
      parentId: "group",
      hidden: true,
      position: { x: 24, y: 56 },
      data: { title: "Hypothesis", text: "Preserve this" },
    },
  ];
  const result = ungroupNodes(nodes, "group");
  expect(result).toEqual([
    {
      id: "note",
      type: "note",
      hidden: false,
      position: { x: -76, y: 256 },
      data: { title: "Hypothesis", text: "Preserve this" },
    },
  ]);
  expect(nodes[1]?.parentId).toBe("group");
});

it("removes abandoned empty drafts and their links while retaining content and promoted agents", () => {
  const agent = (id: string): WorkspaceNode => ({
    id,
    type: "agent",
    position: { x: 0, y: 0 },
    data: { title: id, text: "", draftId: id, threadKey: `old:${id}` },
  });
  const graph = {
    nodes: [agent("empty"), agent("typed"), agent("sent"), agent("sending")],
    edges: [{ id: "link", source: "empty", target: "typed" }],
  };
  const lookup = (id: string) => ({
    hasContent: id === "typed",
    submitting: id === "sending",
    promotedThreadKey: id === "sent" ? "env:real-thread" : null,
  });
  const active = reconcileWorkspaceDrafts(graph, "empty", lookup);
  expect(active.nodes.map((node) => node.id)).toEqual(["empty", "typed", "sent", "sending"]);
  const left = reconcileWorkspaceDrafts(active, null, lookup);
  expect(left.nodes.map((node) => node.id)).toEqual(["typed", "sent", "sending"]);
  expect(left.edges).toEqual([]);
  expect(left.nodes.find((node) => node.id === "sent")?.data).toEqual({
    title: "sent",
    text: "",
    threadKey: "env:real-thread",
  });
  expect(reconcileWorkspaceDrafts(left, null, lookup)).toBe(left);
});

it("pins an editable response snapshot once per workspace with a scoped source citation", () => {
  const finding = {
    text: "## Result\nA useful derivation.",
    citation: {
      version: 1 as const,
      environmentId: EnvironmentId.make("env"),
      threadId: ThreadId.make("thread"),
      messageId: MessageId.make("message"),
      text: "Result",
      start: 0,
      end: 6,
      prefix: "",
      suffix: "",
    },
  };
  const graph: WorkspaceGraph = {
    nodes: [
      {
        id: "agent",
        type: "agent",
        position: { x: 20, y: 40 },
        data: {
          title: "Investigate",
          text: "",
          threadKey: "env:thread",
          taskState: "needs_review",
        },
      },
    ],
    edges: [],
  };
  const pinned = pinWorkspaceFinding(graph, "finding", "Derivation", finding);
  expect(pinned.graph.nodes[1]?.data).toEqual({
    title: "Derivation",
    text: finding.text,
    source: finding.citation,
  });
  expect(pinned.graph.edges[0]).toMatchObject({
    source: "agent",
    target: "finding",
    data: { relationship: "related" },
  });
  const edited: WorkspaceGraph = {
    ...pinned.graph,
    nodes: pinned.graph.nodes.map((node) =>
      node.id === "finding" ? { ...node, data: { ...node.data, text: "My interpretation" } } : node,
    ),
  };
  const repeated = pinWorkspaceFinding(edited, "duplicate", "Again", finding);
  expect(repeated.graph).toBe(edited);
  expect(repeated.nodeId).toBe("finding");
  expect(repeated.graph.nodes[1]?.data.source).toEqual(finding.citation);
  expect(repeated.graph.nodes[0]?.data.taskState).toBe("needs_review");
  const otherThread = pinWorkspaceFinding(edited, "other", "Independent result", {
    ...finding,
    citation: { ...finding.citation, threadId: ThreadId.make("other-thread") },
  });
  expect(otherThread.graph.nodes).toHaveLength(3);
  expect(graph.nodes).toHaveLength(1);
});
