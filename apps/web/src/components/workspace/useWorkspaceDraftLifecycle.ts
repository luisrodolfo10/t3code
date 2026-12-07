import { useEffect } from "react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  composerDraftHasUserContent,
  DraftId,
  useComposerDraftStore,
} from "../../composerDraftStore";
import { useThreadRouteTarget } from "../../hooks/useThreadRouteTarget";
import { reconcileWorkspaceDrafts } from "./workspaceGraph";
import { useWorkspaceStore } from "./workspaceStore";

/** Synchronizes draft cards with navigation and the existing composer's promotion lifecycle. */
export function useWorkspaceDraftLifecycle(workspaceKey: string, inspectorOpen: boolean) {
  const target = useThreadRouteTarget();
  const activeDraftId = inspectorOpen && target?.kind === "draft" ? target.draftId : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- synchronizes persisted graph references with router navigation and the external composer draft store
  useEffect(() => {
    const reconcile = () => {
      const drafts = useComposerDraftStore.getState();
      const workspace = useWorkspaceStore.getState();
      for (const [key, graph] of Object.entries(workspace.graphs)) {
        const next = reconcileWorkspaceDrafts(
          graph,
          key === workspaceKey ? activeDraftId : null,
          (id) => {
            const draftId = DraftId.make(id);
            const session = drafts.getDraftSession(draftId);
            const promoted = session?.promotedTo ?? drafts.getPromotedDraftRedirect(draftId);
            return {
              hasContent: composerDraftHasUserContent(drafts.getComposerDraft(draftId)),
              submitting: Boolean(drafts.backgroundSubmissionThreadKeys[id]),
              promotedThreadKey: promoted ? scopedThreadKey(promoted) : null,
            };
          },
        );
        if (next !== graph) workspace.save(key, next);
      }
    };
    reconcile();
    return useComposerDraftStore.subscribe(reconcile);
  }, [activeDraftId, workspaceKey]);
}
