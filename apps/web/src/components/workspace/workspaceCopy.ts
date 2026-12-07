import { msg } from "gt-react";

export const workspaceTaskLabels = {
  planned: msg("Planned"),
  investigating: msg("Investigating"),
  needs_review: msg("Needs review"),
  accepted: msg("Accepted"),
  blocked: msg("Blocked"),
};
export type WorkspaceTaskState = keyof typeof workspaceTaskLabels;

export const workspaceRelationshipLabels = {
  spawned: msg("Launched"),
  forked: msg("Branched to"),
  related: msg("Related to"),
  depends_on: msg("Depends on"),
  reviews: msg("Reviews"),
  alternative_to: msg("Alternative to"),
  supports: msg("Supports"),
};
export type WorkspaceRelationship = keyof typeof workspaceRelationshipLabels;

export const workspaceTaskColors: Record<WorkspaceTaskState, string> = {
  planned: "border-border bg-muted text-muted-foreground",
  investigating: "border-info/30 bg-info/10 text-info",
  needs_review: "border-warning/30 bg-warning/10 text-warning",
  accepted: "border-success/30 bg-success/10 text-success",
  blocked: "border-error/30 bg-error/10 text-error",
};
