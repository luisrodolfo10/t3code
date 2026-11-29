import { observeResize } from "../../lib/observeResize";
import { useWorkspaceHistory } from "./useWorkspaceHistory";
import { openCommandPalette } from "../../commandPaletteBus";
import { createContext, use } from "react";
import { useWorkspaceBranches } from "./useWorkspaceBranches";
import { hiddenWorkspaceNodes, workspaceChildThreads } from "./workspaceBranches";
import { useRenderedAppearance } from "../../hooks/useTheme";
import { WorkspaceNodeDetails, WorkspaceEdgeDetails } from "./WorkspaceDetails";
import { WorkspaceFindingContext, type WorkspaceFinding } from "./WorkspaceFindingContext";
import {
  workspaceTaskLabels,
  workspaceRelationshipLabels,
  workspaceTaskColors,
} from "./workspaceCopy";
import { pinWorkspaceFinding, workspaceFindingKey } from "./workspaceGraph";
import { assistantCitationNavigation } from "../../lib/assistantCitationNavigation";
import type { AssistantCitation } from "@t3tools/contracts";
import { useWorkspaceDraftLifecycle } from "./useWorkspaceDraftLifecycle";
import { SidebarHostPressureWarning } from "../sidebar/SidebarHostPressureWarning";
import {
  Layers3,
  Plus,
  PanelLeft,
  PanelRight,
  Settings2,
  Bot,
  FileText,
  FolderPlus,
} from "lucide-react";
import { ungroupNodes } from "./workspaceGraph";
import { randomUUID } from "../../lib/utils";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { parseScopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  MarkerType,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { T, useGT, useMessages } from "gt-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import ChatMarkdown from "../ChatMarkdown";
import { readThreadShell, useProjects, useVisibleThreadShells } from "../../state/entities";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import {
  useWorkspaceStore,
  type WorkspaceNode,
  type WorkspaceGraph,
  type WorkspaceEdge,
} from "./workspaceStore";

const WorkspaceGraphContext = createContext<string | null>(null);

/** Renders a compact session summary and its branch controls without persisting callbacks. */
function WorkspaceCard({ id, data, type, selected }: NodeProps<WorkspaceNode>) {
  const m = useMessages();
  const gt = useGT();
  const workspaceKey = use(WorkspaceGraphContext);
  const updateGraph = useWorkspaceStore((state) => state.updateGraph);
  const executionColor =
    data.executionStatus === "completed"
      ? "bg-success/10 text-success"
      : data.executionStatus === "failed"
        ? "bg-error/10 text-error"
        : data.attention
          ? "bg-warning/10 text-warning"
          : data.running
            ? "bg-info/10 text-info"
            : "bg-muted text-muted-foreground";
  return (
    <div
      className={`w-72 overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm ${selected ? "border-primary ring-2 ring-primary/15" : "border-border"}`}
    >
      <Handle type="target" position={Position.Left} />
      <div className="flex items-center gap-2 border-b bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
        {type === "agent" ? <Bot className="size-3.5" /> : <FileText className="size-3.5" />}
        <span className="font-medium">
          {type === "agent" ? <T>Agent</T> : data.source ? <T>Finding</T> : <T>Note</T>}
        </span>
        {type === "agent" && (
          <span
            className={`ml-auto flex items-center gap-1.5 rounded px-1.5 py-0.5 ${executionColor}`}
          >
            <span className="size-1.5 rounded-full bg-current" />
            {data.draftId ? (
              <T>Draft · Not started</T>
            ) : (
              (data.status ?? <T>Session unavailable</T>)
            )}
          </span>
        )}
      </div>
      <div className="px-4 py-3.5">
        {data.taskState && (
          <div
            className={`mb-2 inline-flex rounded border px-1.5 py-0.5 text-3xs font-medium ${workspaceTaskColors[data.taskState]}`}
          >
            {m(workspaceTaskLabels[data.taskState])}
          </div>
        )}
        <div className="mb-2 text-sm font-semibold leading-5">{data.title}</div>
        {type === "note" ? (
          <div className="max-h-48 overflow-hidden text-xs leading-relaxed">
            <ChatMarkdown text={data.text} cwd={undefined} />
          </div>
        ) : (
          <>
            <div className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
              {data.text}
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              <div className="truncate font-mono text-3xs">{data.model}</div>
              <div className="mt-1 truncate">{data.repository?.split("/").slice(-2).join("/")}</div>
              <div className="mt-2 text-3xs opacity-70">{data.activity}</div>
            </div>
          </>
        )}
      </div>
      {type === "agent" && ((data.childCount ?? 0) > 0 || (data.nativeSubagents ?? 0) > 0) && (
        <div
          className="flex flex-col gap-2 border-t px-3 py-2"
          onMouseDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          {(data.childCount ?? 0) > 0 && (
            <Button
              size="sm"
              variant="ghost"
              aria-expanded={!data.childrenCollapsed}
              onClick={() => {
                if (workspaceKey)
                  updateGraph(workspaceKey, (graph) => ({
                    ...graph,
                    nodes: graph.nodes.map((node) =>
                      node.id === id
                        ? {
                            ...node,
                            data: { ...node.data, childrenCollapsed: !node.data.childrenCollapsed },
                          }
                        : node,
                    ),
                  }));
              }}
            >
              {data.childrenCollapsed
                ? gt(
                    "{count, plural, one {Show child thread} other {Show {count} child threads}}",
                    { count: data.childCount ?? 0 },
                  )
                : gt(
                    "{count, plural, one {Hide child thread} other {Hide {count} child threads}}",
                    { count: data.childCount ?? 0 },
                  )}
            </Button>
          )}
          {(data.nativeSubagents ?? 0) > 0 && (
            <span className="text-xs text-muted-foreground">
              {gt("Provider subagents: {count} · {active} active", {
                count: data.nativeSubagents ?? 0,
                active: data.nativeSubagentsActive ?? 0,
              })}
            </span>
          )}
        </div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
/** Group headers leave their containment area available for child interactions. */
function WorkspaceGroup({ data, selected }: NodeProps<WorkspaceNode>) {
  const m = useMessages();
  return (
    <div
      className={`h-full w-full border bg-muted/20 ${selected ? "border-primary" : "border-border"}`}
    >
      <div className="flex items-center gap-2 border-b bg-muted/60 px-3 py-2 text-sm font-medium">
        <span>{data.title}</span>
        {data.taskState && (
          <span
            className={`rounded border px-1.5 py-0.5 text-3xs ${workspaceTaskColors[data.taskState]}`}
          >
            {m(workspaceTaskLabels[data.taskState])}
          </span>
        )}
      </div>
    </div>
  );
}
const nodeTypes = { agent: WorkspaceCard, note: WorkspaceCard, group: WorkspaceGroup };
const initialFitOptions = { maxZoom: 1, padding: 0.2 };
const emptyGraph: WorkspaceGraph = { nodes: [], edges: [] };

/** Shares the routed conversation with the canvas without duplicating its lifecycle. */
export function Workspace({ children }: { children: ReactNode }) {
  const gt = useGT();
  const m = useMessages();
  const appearance = useRenderedAppearance();
  const enabled = useWorkspaceStore((state) => state.enabled);
  const toggle = useWorkspaceStore((state) => state.toggle);
  const projects = useProjects().filter((project) => project.archivedAt == null);
  const threads = useVisibleThreadShells();
  const [projectKey, setProjectKey] = useState<string | null>(null);
  const project =
    projects.find((item) => `${item.environmentId}:${item.id}` === projectKey) ?? projects[0];
  const scopeKey = project ? `${project.environmentId}:${project.id}` : "empty";
  const allGraphs = useWorkspaceStore((state) => state.graphs);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeByProject = useWorkspaceStore((state) => state.activeByProject);
  const selectWorkspace = useWorkspaceStore((state) => state.select);
  const createWorkspace = useWorkspaceStore((state) => state.createWorkspace);
  const renameWorkspace = useWorkspaceStore((state) => state.renameWorkspace);
  const deleteWorkspace = useWorkspaceStore((state) => state.deleteWorkspace);
  const key = activeByProject[scopeKey] ?? scopeKey;
  const workspaceTitle = workspaces[key]?.title ?? gt("Main workspace");
  const workspaceList = [
    { id: scopeKey, title: workspaces[scopeKey]?.title ?? gt("Main workspace") },
    ...Object.entries(workspaces)
      .filter(([id, item]) => id !== scopeKey && item.projectKey === scopeKey)
      .map(([id, item]) => ({ id, title: item.title })),
  ];
  const [managingWorkspace, setManagingWorkspace] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const graph = useWorkspaceStore((state) => state.graphs[key]) ?? emptyGraph;
  const history = useWorkspaceHistory(key);
  /** Records an explicit organization edit before applying it. */
  function updateGraph(
    graphKey: string,
    update: (graph: WorkspaceGraph) => WorkspaceGraph,
    record = true,
    coalesce = false,
  ) {
    if (record) history.checkpoint(coalesce);
    useWorkspaceStore.getState().updateGraph(graphKey, update);
  }
  /** Records structural actions as separate undo steps. */
  function save(graphKey: string, next: WorkspaceGraph) {
    history.checkpoint();
    useWorkspaceStore.getState().save(graphKey, next);
  }
  const [search, setSearch] = useState("");
  const [inspectorTab, setInspectorTab] = useState<"conversation" | "properties">("conversation");
  const [connectionTarget, setConnectionTarget] = useState("");
  const [connectionKind, setConnectionKind] = useState("related");
  const [inspector, setInspector] = useState(false);
  const [railOpen, setRailOpen] = useState(true);
  const [inspectorWidth, setInspectorWidth] = useState(520);
  const [expanded, setExpanded] = useState(false);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [flow, setFlow] = useState<ReactFlowInstance<WorkspaceNode, WorkspaceEdge> | null>(null);
  useWorkspaceDraftLifecycle(key, enabled && inspector);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reframes the selected card after the external React Flow viewport changes size
  useEffect(() => {
    if (!enabled || !inspector || !flow || !selected) return;
    const element = document.querySelector('[aria-label="' + gt("Research canvas") + '"]');
    if (!element) return;
    let frame = 0;
    const release = observeResize(element, () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const node = flow.getNode(selected);
        if (node) void flow.fitView({ nodes: [node], maxZoom: 1, padding: 0.3 });
      });
    });
    return () => {
      release();
      cancelAnimationFrame(frame);
    };
  }, [enabled, inspector, flow, selected, gt]);
  const navigate = useNavigate();
  const newThread = useNewThreadHandler();
  useWorkspaceBranches(key, graph, threads, enabled);
  const childThreads = workspaceChildThreads(threads);
  const hiddenNodes = hiddenWorkspaceNodes(graph.nodes, graph.edges);
  const projectThreads = threads.filter(
    (thread) => thread.environmentId === project?.environmentId && thread.projectId === project?.id,
  );
  const attention = projectThreads.filter(
    (thread) =>
      thread.hasPendingApprovals ||
      thread.hasPendingUserInput ||
      thread.runtime?.status === "failed" ||
      (thread.latestRun?.completedAt != null &&
        thread.latestRun.completedAt > (thread.lastVisitedAt ?? thread.createdAt)),
  );
  const edgeDetails = graph.edges.find((edge) => edge.id === selectedEdge);
  const edges = graph.edges.map((edge) => ({
    ...edge,
    hidden: hiddenNodes.has(edge.source) || hiddenNodes.has(edge.target),
    label: m(workspaceRelationshipLabels[edge.data?.relationship ?? "related"]),
    markerEnd: { type: MarkerType.ArrowClosed },
  }));
  const pinnedSources = new Set(
    graph.nodes.flatMap((node) =>
      node.data.source ? [workspaceFindingKey(node.data.source)] : [],
    ),
  );
  const selectedNode = graph.nodes.find(
    (node) => node.id === selected && !hiddenNodes.has(node.id),
  );
  const threadsByKey = new Map(
    threads.map((thread) => [`${thread.environmentId}:${thread.id}`, thread]),
  );
  const childrenByParent = new Map<string, typeof childThreads>();
  for (const child of childThreads) {
    if (!child.native) continue;
    const family = childrenByParent.get(child.parentThreadKey) ?? [];
    family.push(child);
    childrenByParent.set(child.parentThreadKey, family);
  }
  const branchCounts = new Map<string, number>();
  for (const edge of graph.edges)
    if (edge.data?.lineage) branchCounts.set(edge.source, (branchCounts.get(edge.source) ?? 0) + 1);
  const nodes = graph.nodes.map((node) => {
    const thread = node.data.threadKey ? threadsByKey.get(node.data.threadKey) : undefined;
    const native = childrenByParent.get(node.data.threadKey ?? "") ?? [];
    const childCount = branchCounts.get(node.id) ?? 0;
    return {
      ...node,
      hidden: hiddenNodes.has(node.id),
      data: thread
        ? {
            ...node.data,
            title: thread.title,
            executionStatus: thread.runtime?.status ?? "idle",
            running: ["preparing", "queued", "starting", "running", "waiting"].includes(
              thread.runtime?.status ?? "",
            ),
            childCount,
            nativeSubagents: native.length,
            nativeSubagentsActive: native.filter((child) => child.active).length,
            text: thread.source.latestVisibleMessage?.text.slice(0, 180) ?? "",
            status: thread.hasPendingApprovals
              ? gt("Approval required")
              : thread.hasPendingUserInput
                ? gt("Input required")
                : (thread.runtime?.status ?? gt("Ready")),
            model: thread.modelSelection.model,
            repository: thread.worktreePath ?? project?.workspaceRoot ?? "",
            activity: new Date(thread.updatedAt).toLocaleString(),
            attention:
              thread.hasPendingApprovals ||
              thread.hasPendingUserInput ||
              thread.runtime?.status === "failed",
          }
        : {
            ...node.data,
            childCount,
            nativeSubagents: native.length,
            nativeSubagentsActive: native.filter((child) => child.active).length,
          },
    };
  });
  /** Saves a response snapshot in this workspace and reveals the new finding on the canvas. */
  function pinFinding(finding: WorkspaceFinding) {
    const current = useWorkspaceStore.getState().graphs[key] ?? emptyGraph;
    const title =
      finding.text
        .split("\n")
        .find((line) => line.trim())
        ?.replace(/^#+\s*/, "")
        .slice(0, 80) ?? gt("Pinned finding");
    const pinned = pinWorkspaceFinding(current, randomUUID(), title, finding);
    if (pinned.graph !== current) save(key, pinned.graph);
    setSelectedEdge(null);
    setSelected(pinned.nodeId);
    void flow?.fitView({
      nodes: pinned.graph.nodes.filter((node) => node.id === pinned.nodeId),
      maxZoom: 1,
    });
  }
  /** Uses the existing citation navigation to reveal the original source response. */
  function openFindingSource(source: AssistantCitation) {
    void navigate(assistantCitationNavigation(source, readThreadShell(source)));
    setInspectorTab("conversation");
    setInspector(true);
  }
  /** Places a reference or note at the current canvas viewport. */
  function addNode(
    type: "note" | "agent",
    threadKey?: string,
    title = gt("Untitled note"),
    draftId?: string,
  ) {
    const existing = draftId ? graph.nodes.find((node) => node.data.draftId === draftId) : null;
    if (existing) {
      setSelected(existing.id);
      return;
    }
    const position = flow?.screenToFlowPosition({
      x: window.innerWidth / 3,
      y: window.innerHeight / 3,
    }) ?? { x: 80, y: 80 };
    // Keep newly added cards from covering the interaction targets of existing cards.
    while (
      graph.nodes.some(
        (node) =>
          !node.parentId &&
          Math.abs(node.position.x - position.x) < 312 &&
          Math.abs(node.position.y - position.y) < 220,
      )
    ) {
      position.x += 320;
    }
    const id = randomUUID();
    save(key, {
      ...graph,
      nodes: [
        ...graph.nodes.map((node) => ({ ...node, selected: false })),
        {
          id,
          type,
          position,
          selected: true,
          data: {
            title,
            text: "",
            ...(threadKey ? { threadKey } : {}),
            ...(draftId ? { draftId } : {}),
          },
        },
      ],
    });
    setSelected(id);
    if (type === "note") {
      setInspector(true);
      setInspectorTab("properties");
    }
  }
  /** Opens local drafts through their draft route and persisted agents through their thread route. */
  function openAgent(node: WorkspaceNode) {
    if (node.type !== "agent") return;
    if (node.data.draftId) {
      void navigate({ to: "/draft/$draftId", params: { draftId: node.data.draftId } });
      setInspectorTab("conversation");
      setInspector(true);
      return;
    }
    const ref = node.data.threadKey ? parseScopedThreadKey(node.data.threadKey) : null;
    if (ref) {
      void navigate({ to: "/$environmentId/$threadId", params: ref });
      setInspector(true);
    }
  }
  /** Reparents selected cards while preserving their absolute positions. */
  function groupSelection() {
    const members = graph.nodes.filter(
      (node) => node.selected && !node.parentId && node.type !== "group",
    );
    if (!members.length) return;
    const x = Math.min(...members.map((node) => node.position.x)) - 24;
    const y = Math.min(...members.map((node) => node.position.y)) - 56;
    const id = randomUUID();
    const group: WorkspaceNode = {
      id,
      type: "group",
      selected: true,
      position: { x, y },
      style: {
        width: Math.max(...members.map((node) => node.position.x)) - x + 288,
        height: Math.max(...members.map((node) => node.position.y)) - y + 250,
      },
      data: { title: gt("Research direction"), text: "" },
    };
    save(key, {
      ...graph,
      nodes: [
        group,
        ...graph.nodes.map((node) =>
          members.includes(node)
            ? {
                ...node,
                parentId: id,
                position: { x: node.position.x - x, y: node.position.y - y },
                selected: false,
              }
            : node,
        ),
      ],
    });
    setSelected(id);
  }
  return (
    <div
      className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden"
      onKeyDownCapture={(event) => {
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          target.closest("input, textarea, [contenteditable=true]")
        )
          return;
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
          event.preventDefault();
          if (event.shiftKey) history.redo();
          else history.undo();
        }
      }}
    >
      <div className="flex h-12 shrink-0 items-center gap-3 border-b bg-sidebar px-4">
        <Button size="sm" variant={enabled ? "secondary" : "ghost"} onClick={toggle}>
          <Layers3 className="size-3.5" />
          <T>Visual workspace</T>
        </Button>
        {enabled && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setRailOpen(!railOpen)}>
              <PanelLeft className="size-3.5" />
              <T>Projects</T>
            </Button>
            <span className="text-xs text-muted-foreground">{project?.title}</span>
            <span className="text-xs text-muted-foreground">/</span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{workspaceTitle}</span>
            <div className="ml-auto flex shrink-0 gap-1">
              <Button size="sm" variant="ghost" onClick={() => setInspector(!inspector)}>
                <PanelRight className="size-3.5" />
                <T>Conversation</T>
              </Button>
              <Button size="sm" variant="ghost" render={<Link to="/settings/general" />}>
                <Settings2 className="size-3.5" />
                <T>Settings</T>
              </Button>
            </div>
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-1">
        {enabled && !expanded && (
          <>
            <nav
              hidden={!railOpen}
              className={
                railOpen
                  ? `flex w-60 shrink-0 flex-col gap-2 overflow-auto border-r bg-sidebar p-4 ${inspector ? "max-[1200px]:hidden" : ""}`
                  : "hidden"
              }
            >
              <span className="text-xs font-medium text-muted-foreground">
                <T>Projects</T>
              </span>
              <select
                aria-label={gt("Projects")}
                className="rounded border bg-background px-2 py-1.5 text-sm"
                value={scopeKey}
                onChange={(event) => {
                  setProjectKey(event.target.value);
                  setSelected(null);
                }}
              >
                {projects.map((item) => (
                  <option
                    key={`${item.environmentId}:${item.id}`}
                    value={`${item.environmentId}:${item.id}`}
                  >
                    {item.title}
                  </option>
                ))}
              </select>
              <div className="mt-5 flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>
                  <T>Workspaces</T>
                </span>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={gt("Create workspace")}
                  onClick={() => {
                    createWorkspace(scopeKey, randomUUID(), gt("Untitled workspace"));
                    setSelected(null);
                    setManagingWorkspace(true);
                    setDeletePending(false);
                  }}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>
              {workspaceList.map((item) => (
                <button
                  key={item.id}
                  aria-current={item.id === key ? "page" : undefined}
                  type="button"
                  className={`flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-accent ${item.id === key ? "bg-accent text-foreground" : "text-muted-foreground"}`}
                  onClick={() => {
                    selectWorkspace(scopeKey, item.id);
                    setSelected(null);
                    setManagingWorkspace(false);
                    setDeletePending(false);
                  }}
                >
                  <Layers3 className="size-3.5 shrink-0" />
                  <span className="truncate">{item.title}</span>
                  <span className="ml-auto text-xs tabular-nums">
                    {allGraphs[item.id]?.nodes.length ?? 0}
                  </span>
                </button>
              ))}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setManagingWorkspace(!managingWorkspace);
                  setDeletePending(false);
                }}
              >
                <T>Manage workspace</T>
              </Button>
              {managingWorkspace && (
                <div className="flex flex-col gap-2 border-y py-3">
                  <Input
                    aria-label={gt("Workspace name")}
                    value={workspaceTitle}
                    onChange={(event) => renameWorkspace(scopeKey, key, event.target.value)}
                  />
                  {key !== scopeKey && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!deletePending) {
                          setDeletePending(true);
                          return;
                        }
                        deleteWorkspace(scopeKey, key);
                        setManagingWorkspace(false);
                        setDeletePending(false);
                      }}
                    >
                      {deletePending ? <T>Confirm workspace deletion</T> : <T>Delete workspace</T>}
                    </Button>
                  )}
                </div>
              )}
              <div className="mt-5 text-xs font-medium text-muted-foreground">
                <T>Conversations</T>
              </div>
              <Input
                aria-label={gt("Search workspace")}
                placeholder={gt("Search workspace")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search &&
                graph.nodes
                  .filter((node) =>
                    `${node.data.title} ${node.data.text}`
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((node) => (
                    <Button
                      key={node.id}
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void flow?.fitView({ nodes: [node], maxZoom: 1 });
                        setSelected(node.id);
                        setInspector(true);
                        setInspectorTab("properties");
                      }}
                    >
                      {node.data.title}
                    </Button>
                  ))}
              <span className="mt-3 text-xs font-medium text-muted-foreground">
                <T>Needs attention</T> · {attention.length}
              </span>
              {attention.map((thread) => (
                <Button
                  key={thread.id}
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void navigate({
                      to: "/$environmentId/$threadId",
                      params: { environmentId: thread.environmentId, threadId: thread.id },
                    });
                    setInspectorTab("conversation");
                    setInspector(true);
                  }}
                >
                  <span className="truncate">{thread.title}</span>
                  <span className="text-xs text-warning">
                    {thread.hasPendingApprovals
                      ? gt("Approval required")
                      : thread.hasPendingUserInput
                        ? gt("Input required")
                        : thread.runtime?.status === "failed"
                          ? gt("Failed")
                          : gt("Unread response")}
                  </span>
                </Button>
              ))}
              <span className="mt-3 text-xs font-medium text-muted-foreground">
                <T>Add conversation to canvas</T>
              </span>
              {projectThreads
                .filter(
                  (thread) =>
                    thread.title.toLowerCase().includes(search.toLowerCase()) &&
                    (Boolean(search) ||
                      !graph.nodes.some(
                        (node) => node.data.threadKey === `${thread.environmentId}:${thread.id}`,
                      )),
                )
                .map((thread) => (
                  <Button
                    key={thread.id}
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const existing = nodes.find(
                        (node) => node.data.threadKey === `${thread.environmentId}:${thread.id}`,
                      );
                      if (existing) {
                        void flow?.fitView({ nodes: [existing], maxZoom: 1 });
                        setSelected(existing.id);
                      } else addNode("agent", `${thread.environmentId}:${thread.id}`, thread.title);
                    }}
                  >
                    {thread.title}
                  </Button>
                ))}
              <div className="mt-auto pt-4">
                <SidebarHostPressureWarning />
              </div>
            </nav>
            <section
              className="relative min-w-0 flex-1 bg-background"
              aria-label={gt("Research canvas")}
            >
              <div className="absolute inset-x-4 top-4 z-10 flex flex-wrap items-center gap-1 rounded-lg border bg-card p-1.5 shadow-sm">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!project}
                  onClick={async () => {
                    if (project) {
                      setInspectorTab("conversation");
                      const created = await newThread(
                        scopeProjectRef(project.environmentId, project.id),
                      );
                      if (created)
                        addNode(
                          "agent",
                          `${project.environmentId}:${created.threadId}`,
                          gt("New thread"),
                          created.draftId,
                        );
                      setInspector(true);
                    }
                  }}
                >
                  <Plus className="size-3.5" />
                  <T>New thread</T>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setInspector(true);
                    openCommandPalette({ open: "add-project" });
                  }}
                >
                  <FolderPlus className="size-3.5" />
                  <T>Add project</T>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => addNode("note")}>
                  <FileText className="size-3.5" />
                  <T>Note</T>
                </Button>
                <Button size="sm" variant="ghost" onClick={groupSelection}>
                  <T>Group selection</T>
                </Button>
                {selectedNode?.type === "group" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      save(key, {
                        ...graph,
                        nodes: ungroupNodes(graph.nodes, selectedNode.id),
                        edges: graph.edges.filter(
                          (edge) =>
                            edge.source !== selectedNode.id && edge.target !== selectedNode.id,
                        ),
                      })
                    }
                  >
                    <T>Ungroup</T>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void flow?.fitView({
                      nodes: nodes.some((node) => node.selected)
                        ? nodes.filter((node) => node.selected)
                        : nodes,
                    })
                  }
                >
                  <T>Fit</T>
                </Button>
              </div>
              <div className="absolute bottom-3 left-14 z-10 flex gap-1">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!history.canUndo}
                  onClick={history.undo}
                >
                  <T>Undo</T>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!history.canRedo}
                  onClick={history.redo}
                >
                  <T>Redo</T>
                </Button>
              </div>
              <WorkspaceGraphContext value={key}>
                <ReactFlow<WorkspaceNode, WorkspaceEdge>
                  key={key}
                  deleteKeyCode={["Backspace", "Delete"]}
                  nodes={nodes}
                  edges={edges}
                  nodeTypes={nodeTypes}
                  onInit={setFlow}
                  {...(graph.viewport ? { defaultViewport: graph.viewport } : {})}
                  onMoveEnd={(_, viewport) =>
                    updateGraph(key, (current) => ({ ...current, viewport }), false)
                  }
                  onNodeDragStart={() => history.checkpoint()}
                  onNodesChange={(changes) =>
                    updateGraph(
                      key,
                      (current) => ({
                        ...current,
                        nodes: applyNodeChanges(changes, current.nodes),
                      }),
                      changes.some((change) => change.type === "remove"),
                    )
                  }
                  onEdgesChange={(changes) =>
                    updateGraph(
                      key,
                      (current) => ({
                        ...current,
                        edges: applyEdgeChanges(changes, current.edges),
                      }),
                      changes.some((change) => change.type === "remove"),
                    )
                  }
                  onConnect={(connection) => {
                    const existing = graph.edges.find(
                      (edge) =>
                        edge.source === connection.source &&
                        edge.target === connection.target &&
                        (edge.sourceHandle ?? null) === connection.sourceHandle &&
                        (edge.targetHandle ?? null) === connection.targetHandle,
                    );
                    const id = existing?.id ?? randomUUID();
                    updateGraph(key, (current) => ({
                      ...current,
                      edges: addEdge<WorkspaceEdge>(
                        { ...connection, id, data: { relationship: "related" as const } },
                        current.edges,
                      ),
                    }));
                    setSelected(null);
                    setSelectedEdge(id);
                  }}
                  onEdgeClick={(_, edge) => {
                    setSelected(null);
                    setSelectedEdge(edge.id);
                    setInspector(true);
                    setInspectorTab("properties");
                  }}
                  onPaneClick={() => {
                    setSelected(null);
                    setSelectedEdge(null);
                  }}
                  onNodeClick={(_, node) => {
                    setSelectedEdge(null);
                    setSelected(node.id);
                    setInspector(true);
                    setInspectorTab(node.type === "agent" ? "conversation" : "properties");
                    openAgent(node);
                  }}
                  onNodeDoubleClick={(_, node) => openAgent(node)}
                  minZoom={0.15}
                  maxZoom={2}
                  colorMode={appearance}
                  fitViewOptions={initialFitOptions}
                  fitView={!graph.viewport}
                >
                  <Background />
                  <Controls />
                </ReactFlow>
              </WorkspaceGraphContext>
              {!nodes.length && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                  <div className="max-w-sm text-center">
                    <Layers3 className="mx-auto mb-4 size-7 text-muted-foreground/50" />
                    <h2 className="mb-2 text-base font-medium text-foreground">{workspaceTitle}</h2>
                    <p className="text-sm leading-relaxed">
                      <T>Add an agent or a note to start organizing your work.</T>
                    </p>
                    <p className="mt-4 text-xs opacity-70">
                      <T>Shift-drag to select. Drag between handles to connect.</T>
                    </p>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
        {enabled && inspector && !expanded && (
          <div
            role="separator"
            aria-label={gt("Resize conversation")}
            aria-orientation="vertical"
            tabIndex={0}
            className="hidden min-[1200px]:block w-1 shrink-0 cursor-col-resize bg-border hover:bg-primary"
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") setInspectorWidth(inspectorWidth + 32);
              if (event.key === "ArrowRight") setInspectorWidth(Math.max(320, inspectorWidth - 32));
            }}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                setInspectorWidth(
                  Math.max(
                    320,
                    Math.min(window.innerWidth - 280, window.innerWidth - event.clientX),
                  ),
                );
            }}
            onPointerUp={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}
          />
        )}
        <div
          style={enabled && inspector && !expanded ? { width: inspectorWidth } : undefined}
          className={
            enabled
              ? inspector
                ? `flex min-w-0 flex-col overflow-hidden border-l ${expanded ? "flex-1" : "min-w-80 max-w-[48%]"}`
                : "hidden"
              : "flex min-w-0 flex-1 flex-col"
          }
        >
          {enabled && (
            <div className="flex flex-wrap items-center justify-end gap-1 border-b p-1">
              <Button
                size="sm"
                variant={inspectorTab === "conversation" ? "secondary" : "ghost"}
                onClick={() => setInspectorTab("conversation")}
              >
                <T>Conversation</T>
              </Button>
              <Button
                size="sm"
                variant={inspectorTab === "properties" ? "secondary" : "ghost"}
                onClick={() => setInspectorTab("properties")}
              >
                <T>Properties</T>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setExpanded(!expanded)}>
                <T>Expand / restore</T>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setInspector(false);
                  setExpanded(false);
                }}
              >
                <T>Close</T>
              </Button>
            </div>
          )}
          {enabled &&
            inspector &&
            inspectorTab === "properties" &&
            (selectedNode || edgeDetails) && (
              <div className="min-h-0 flex-1 overflow-auto p-4">
                {selectedNode && (
                  <WorkspaceNodeDetails
                    key={selectedNode.id}
                    node={nodes.find((node) => node.id === selectedNode.id) ?? selectedNode}
                    onChange={(data) =>
                      updateGraph(
                        key,
                        (current) => ({
                          ...current,
                          nodes: current.nodes.map((node) =>
                            node.id === selectedNode.id
                              ? {
                                  ...node,
                                  data:
                                    node.type === "agent"
                                      ? { ...node.data, taskState: data.taskState ?? null }
                                      : data,
                                }
                              : node,
                          ),
                        }),
                        true,
                        true,
                      )
                    }
                    onOpenSource={openFindingSource}
                  />
                )}
                {selectedNode && (
                  <div className="mt-6 flex flex-col gap-2 border-t pt-4">
                    <label className="text-xs">
                      <T>Connect to…</T>
                      <select
                        className="mt-2 w-full rounded border bg-background p-2"
                        value={connectionTarget}
                        onChange={(event) => setConnectionTarget(event.target.value)}
                      >
                        <option value="">{gt("Choose a node")}</option>
                        {graph.nodes
                          .filter((node) => node.id !== selectedNode.id && node.type !== "group")
                          .map((node) => (
                            <option key={node.id} value={node.id}>
                              {node.data.title}
                            </option>
                          ))}
                      </select>
                    </label>
                    <select
                      aria-label={gt("Relationship")}
                      className="rounded border bg-background p-2 text-sm"
                      value={connectionKind}
                      onChange={(event) => setConnectionKind(event.target.value)}
                    >
                      {Object.entries(workspaceRelationshipLabels)
                        .filter(([kind]) => kind !== "spawned" && kind !== "forked")
                        .map(([kind, label]) => (
                          <option key={kind} value={kind}>
                            {m(label)}
                          </option>
                        ))}
                    </select>
                    <Button
                      size="sm"
                      disabled={
                        !connectionTarget ||
                        !graph.nodes.some((node) => node.id === connectionTarget)
                      }
                      onClick={() => {
                        const relationship = connectionKind as NonNullable<
                          WorkspaceEdge["data"]
                        >["relationship"];
                        updateGraph(key, (current) => ({
                          ...current,
                          edges: addEdge<WorkspaceEdge>(
                            {
                              id: randomUUID(),
                              source: selectedNode.id,
                              target: connectionTarget,
                              data: { relationship },
                            },
                            current.edges,
                          ),
                        }));
                        setConnectionTarget("");
                      }}
                    >
                      <T>Connect</T>
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      <T>
                        Connections organize information. They never send messages or run agents.
                      </T>
                    </p>
                  </div>
                )}
                {edgeDetails && (
                  <WorkspaceEdgeDetails
                    edge={edgeDetails}
                    nodes={nodes}
                    onChange={(relationship) =>
                      updateGraph(key, (current) => ({
                        ...current,
                        edges: current.edges.map((edge) =>
                          edge.id === edgeDetails.id ? { ...edge, data: { relationship } } : edge,
                        ),
                      }))
                    }
                  />
                )}
              </div>
            )}
          {enabled && inspectorTab === "properties" && !selectedNode && !edgeDetails && (
            <p className="p-4 text-sm text-muted-foreground">
              <T>Select a node or connection to inspect its properties.</T>
            </p>
          )}
          {/* Chat's window-positioned controls must use this pane as their containing block. */}
          <div
            className={`${enabled && inspectorTab === "properties" ? "hidden" : "flex"} min-h-0 min-w-0 flex-1 [&>main]:h-full! [&>div]:h-full! ${enabled ? "relative isolate contain-layout" : ""}`}
          >
            <WorkspaceFindingContext value={enabled ? { pin: pinFinding, pinnedSources } : null}>
              {children}
            </WorkspaceFindingContext>
          </div>
        </div>
      </div>
    </div>
  );
}
