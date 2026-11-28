import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usePlantStore, type HistoryItem } from "../../stores/plantStore";
import PlantHistory from "./PlantHistory";

jest.mock("../../stores/indexedDbStorage", () => jest.requireActual("../../../test/memoryStorage"));

const item = (id: string, name: string, extra: Partial<HistoryItem> = {}): HistoryItem => ({
  id,
  savedAt: 1_700_000_000_000,
  thumbnail: "data:image/jpeg;base64,eA==",
  isFavorite: false,
  notes: "",
  result: {
    source: "plant-id",
    sourceName: "Plant.id",
    identifiedAt: "x",
    matches: [{ name, confidence: 0.8, commonNames: [], edibleParts: [], propagationMethods: [], synonyms: [] }],
  },
  ...extra,
});

describe("PlantHistory", () => {
  beforeEach(() => {
    usePlantStore.setState({
      history: [item("1", "Rose", { notes: "Front garden" }), item("2", "Basil", { isFavorite: true }), item("3", "Fern")],
      preferences: { autoSave: false, showConfidencePercent: true },
    });
  });

  it("is an accessible dialog that closes on Escape", async () => {
    const onClose = jest.fn();
    const user = userEvent.setup();
    render(<PlantHistory onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: /Plant history/ })).toHaveAttribute("aria-modal", "true");
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("filters by favorites and searches notes", async () => {
    const user = userEvent.setup();
    render(<PlantHistory onClose={jest.fn()} />);
    await user.click(screen.getByRole("button", { name: "Favorites (1)" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "All (3)" }));
    await user.type(screen.getByLabelText("Search saved plants"), "front");
    expect(screen.getByRole("article", { name: "Rose" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Fern" })).not.toBeInTheDocument();
  });

  it("toggles favorites, edits notes, and deletes after confirmation", async () => {
    const user = userEvent.setup();
    render(<PlantHistory onClose={jest.fn()} />);
    const fern = screen.getByRole("article", { name: "Fern" });

    await user.click(within(fern).getByRole("button", { name: "Add to favorites" }));
    expect(usePlantStore.getState().history.find((entry) => entry.id === "3")?.isFavorite).toBe(true);

    await user.click(within(fern).getByRole("button", { name: "Add note" }));
    await user.type(within(fern).getByLabelText(/Notes for Fern/), "Shady corner");
    await user.click(within(fern).getByRole("button", { name: "Save note" }));
    expect(within(fern).getByText("Shady corner")).toBeInTheDocument();

    await user.click(within(fern).getByRole("button", { name: /Delete/ }));
    await user.click(within(fern).getByRole("button", { name: "Delete" }));
    expect(usePlantStore.getState().history.map((entry) => entry.id)).toEqual(["1", "2"]);
  });

  it("compares selected plants side by side", async () => {
    const user = userEvent.setup();
    render(<PlantHistory onClose={jest.fn()} />);
    await user.click(within(screen.getByRole("article", { name: "Rose" })).getByLabelText("Compare"));
    await user.click(within(screen.getByRole("article", { name: "Basil" })).getByLabelText("Compare"));
    await user.click(screen.getByRole("button", { name: "Compare 2" }));
    const table = screen.getByRole("table", { name: "Comparing 2 plants" });
    expect(within(table).getByText("Rose")).toBeInTheDocument();
    expect(within(table).getByText("Basil")).toBeInTheDocument();
  });

  it("lets the user opt in to auto-save", async () => {
    const user = userEvent.setup();
    render(<PlantHistory onClose={jest.fn()} />);
    await user.click(screen.getByLabelText(/Save every identification automatically/));
    expect(usePlantStore.getState().preferences.autoSave).toBe(true);
  });
});
