import { expect, it } from "vite-plus/test";
import { useWorkspaceStore } from "./workspaceStore";

it("keeps named canvases independent and preserves the original canvas when deleting one", () => {
  const initial = useWorkspaceStore.getState();
  const store = useWorkspaceStore.getState();
  store.save("project", {
    nodes: [
      {
        id: "note",
        type: "note",
        position: { x: 10, y: 20 },
        data: { title: "Existing work", text: "Keep" },
      },
    ],
    edges: [],
  });
  store.createWorkspace("project", "experiment", "Experiment");
  expect(useWorkspaceStore.getState().activeByProject.project).toBe("experiment");
  expect(useWorkspaceStore.getState().graphs.experiment?.nodes).toEqual([]);
  store.save("experiment", { nodes: [], edges: [], viewport: { x: -20, y: 30, zoom: 0.5 } });
  store.updateGraph("experiment", (graph) => ({
    ...graph,
    nodes: [
      {
        id: "new-note",
        type: "note",
        selected: true,
        position: { x: 1, y: 2 },
        data: { title: "New note", text: "" },
      },
    ],
  }));
  store.updateGraph("experiment", (graph) => ({ ...graph, viewport: { x: 10, y: 20, zoom: 0.5 } }));
  expect(useWorkspaceStore.getState().graphs.experiment?.nodes[0]?.selected).toBe(true);
  store.renameWorkspace("project", "experiment", "Alternative approach");
  store.select("project", "project");
  expect(useWorkspaceStore.getState().graphs.project?.nodes[0]?.data.text).toBe("Keep");
  expect(useWorkspaceStore.getState().workspaces.experiment?.title).toBe("Alternative approach");
  expect(useWorkspaceStore.getState().graphs.experiment?.viewport?.zoom).toBe(0.5);
  store.deleteWorkspace("project", "experiment");
  expect(useWorkspaceStore.getState().graphs.experiment).toBeUndefined();
  expect(useWorkspaceStore.getState().workspaces.experiment).toBeUndefined();
  expect(useWorkspaceStore.getState().graphs.project?.nodes).toHaveLength(1);
  expect(useWorkspaceStore.getState().activeByProject.project).toBe("project");
  useWorkspaceStore.setState(initial, true);
});
