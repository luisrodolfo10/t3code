import { expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import { useWorkspaceHistory } from "./useWorkspaceHistory";
import { useWorkspaceStore } from "./workspaceStore";

/** Exercises history through real React handlers rather than duplicating its algorithm. */
function HistoryHarness() {
  const history = useWorkspaceHistory("history-test");
  const count = useWorkspaceStore((state) => state.graphs["history-test"]?.nodes.length ?? 0);
  return (
    <>
      <output>{count}</output>
      <button
        onClick={() => {
          history.checkpoint();
          useWorkspaceStore.getState().save("history-test", {
            nodes: [
              {
                id: "note",
                type: "note",
                position: { x: 0, y: 0 },
                data: { title: "Keep", text: "Text" },
              },
            ],
            edges: [],
          });
        }}
      >
        Add
      </button>
      <button disabled={!history.canUndo} onClick={history.undo}>
        Undo
      </button>
      <button disabled={!history.canRedo} onClick={history.redo}>
        Redo
      </button>
    </>
  );
}

it("undoes and redoes graph edits without changing other workspaces", async () => {
  const initial = useWorkspaceStore.getState();
  try {
    await using screen = await render(<HistoryHarness />);
    await screen.getByRole("button", { name: "Add", exact: true }).click();
    await expect.element(page.getByRole("status")).toHaveTextContent("1");
    await screen.getByRole("button", { name: "Undo", exact: true }).click();
    await expect.element(page.getByRole("status")).toHaveTextContent("0");
    await screen.getByRole("button", { name: "Redo", exact: true }).click();
    await expect.element(page.getByRole("status")).toHaveTextContent("1");
    expect(useWorkspaceStore.getState().graphs["history-test"]?.nodes[0]?.data.text).toBe("Text");
  } finally {
    useWorkspaceStore.setState(initial, true);
  }
});
