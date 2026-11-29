import { T, useGT, useMessages } from "gt-react";
import type { AssistantCitation } from "@t3tools/contracts";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectPopup, SelectItem } from "../ui/select";
import {
  workspaceTaskLabels,
  workspaceRelationshipLabels,
  type WorkspaceTaskState,
  type WorkspaceRelationship,
} from "./workspaceCopy";
import type { WorkspaceNode, WorkspaceEdge } from "./workspaceStore";

/** Keeps task decisions editable independently from the provider's execution state. */
export function WorkspaceNodeDetails({
  node,
  onChange,
  onOpenSource,
}: {
  node: WorkspaceNode;
  onChange: (data: WorkspaceNode["data"]) => void;
  onOpenSource: (source: AssistantCitation) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  return (
    <div className="flex flex-col gap-3">
      {node.type === "agent" ? (
        <h3 className="text-sm font-medium">{node.data.title}</h3>
      ) : (
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          <T>Title</T>
          <Input
            aria-label={gt("Node title")}
            value={node.data.title}
            onChange={(event) => onChange({ ...node.data, title: event.target.value })}
          />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        <T>Task state</T>
        <Select<WorkspaceTaskState | "none">
          value={node.data.taskState ?? "none"}
          onValueChange={(value) =>
            onChange({ ...node.data, taskState: value === "none" ? null : value })
          }
        >
          <SelectTrigger size="sm" aria-label={gt("Task state")}>
            <SelectValue>
              {node.data.taskState
                ? m(workspaceTaskLabels[node.data.taskState])
                : gt("No task state")}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup>
            <SelectItem value="none">
              <T>No task state</T>
            </SelectItem>
            {Object.entries(workspaceTaskLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {m(label)}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </label>
      {node.type === "note" && (
        <details open={!node.data.source}>
          <summary className="cursor-pointer text-xs text-muted-foreground">
            <T>Markdown note</T>
          </summary>
          <div className="mt-2">
            <Textarea
              aria-label={gt("Markdown note")}
              value={node.data.text}
              onChange={(event) => onChange({ ...node.data, text: event.target.value })}
            />
          </div>
        </details>
      )}
      {node.type === "group" && (
        <Button
          size="sm"
          onClick={() => onChange({ ...node.data, collapsed: !node.data.collapsed })}
        >
          <T>Collapse / expand</T>
        </Button>
      )}
      {node.data.autoParentThreadKey && (
        <p className="text-xs text-muted-foreground">
          <T>
            Child threads follow their parent. Use the parent card to collapse or expand this
            branch.
          </T>
        </p>
      )}
      {node.data.source && (
        <div className="border-t pt-3">
          <p className="mb-2 text-xs text-muted-foreground">
            <T>Pinned response snapshot. Edits here do not change the original response.</T>
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (node.data.source) onOpenSource(node.data.source);
            }}
          >
            <T>Open source response</T>
          </Button>
        </div>
      )}
    </div>
  );
}

/** Labels a directed organizational relationship without triggering agent operations. */
export function WorkspaceEdgeDetails({
  edge,
  nodes,
  onChange,
}: {
  edge: WorkspaceEdge;
  nodes: WorkspaceNode[];
  onChange: (relationship: WorkspaceRelationship) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const relationship = edge.data?.relationship ?? "related";
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">
        <T>Relationship</T>
      </h3>
      <p className="text-xs text-muted-foreground">
        {nodes.find((node) => node.id === edge.source)?.data.title} →{" "}
        {nodes.find((node) => node.id === edge.target)?.data.title}
      </p>
      {edge.data?.lineage ? (
        <div className="rounded border bg-muted/30 p-2 text-xs">
          <p className="font-medium">{m(workspaceRelationshipLabels[relationship])}</p>
          <p className="mt-1 text-muted-foreground">
            <T>
              This relationship comes from the parent conversation. Collapse the parent card to hide
              its branch.
            </T>
          </p>
        </div>
      ) : (
        <Select<WorkspaceRelationship>
          value={relationship}
          onValueChange={(value) => {
            if (value) onChange(value);
          }}
        >
          <SelectTrigger size="sm" aria-label={gt("Relationship type")}>
            <SelectValue>{m(workspaceRelationshipLabels[relationship])}</SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {Object.entries(workspaceRelationshipLabels)
              .filter(([value]) => value !== "spawned" && value !== "forked")
              .map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {m(label)}
                </SelectItem>
              ))}
          </SelectPopup>
        </Select>
      )}
      <p className="text-xs text-muted-foreground">
        <T>Organizational only. This connection does not send context or run agents.</T>
      </p>
    </div>
  );
}
