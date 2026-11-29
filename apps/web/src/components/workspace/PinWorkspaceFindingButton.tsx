import { use } from "react";
import { CheckIcon, PinIcon } from "lucide-react";
import { useGT } from "gt-react";
import type { MessageId, ScopedThreadRef } from "@t3tools/contracts";
import { captureAssistantMessageOpening } from "../../lib/assistantTextSelection";
import { WorkspaceFindingContext } from "./WorkspaceFindingContext";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

/** Pins a settled response into the current canvas with its existing citation anchor. */
export function PinWorkspaceFindingButton({
  text,
  messageId,
  threadRef,
}: {
  text: string;
  messageId: MessageId;
  threadRef: ScopedThreadRef | null;
}) {
  const workspace = use(WorkspaceFindingContext);
  const gt = useGT();
  const pinned =
    workspace?.pinnedSources.has(
      `${threadRef?.environmentId}:${threadRef?.threadId}:${messageId}`,
    ) ?? false;
  if (!workspace || !threadRef || !text.trim()) return null;
  const label = pinned ? gt("Finding pinned") : gt("Pin finding to workspace");
  function pinResponse() {
    if (!threadRef || !workspace) return;
    const source = [
      ...document.querySelectorAll<HTMLElement>("[data-assistant-citation-source]"),
    ].find(
      (element) =>
        element.dataset.assistantCitationSource === messageId &&
        element.dataset.assistantCitationEnvironment === threadRef.environmentId &&
        element.dataset.assistantCitationThread === threadRef.threadId,
    );
    const opening = captureAssistantMessageOpening(source ?? null, text);
    if (!opening) return;
    workspace.pin({ text, citation: { version: 1, ...threadRef, messageId, ...opening } });
  }
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <Button size="icon-xs" variant="ghost-muted" aria-label={label} onClick={pinResponse} />
      }
    >
      {pinned ? <CheckIcon className="size-3" /> : <PinIcon className="size-3" />}
    </SharedTooltipTrigger>
  );
}
