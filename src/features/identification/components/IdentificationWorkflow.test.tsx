import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CameraPermissionError, InvalidImageError, ProviderUnavailableError } from "../../../lib/errors";
import { usePlantStore } from "../../../stores/plantStore";
import { startCamera } from "../camera";
import { fetchCareInfo, identifyImage } from "../identificationClient";
import { prepareImage } from "../imageValidation";
import { classifyOnDevice } from "../onDeviceClassifier";
import type { IdentificationResult } from "../types";
import IdentificationWorkflow from "./IdentificationWorkflow";

jest.mock("../../../stores/indexedDbStorage", () => jest.requireActual("../../../../test/memoryStorage"));
jest.mock("../imageValidation", () => ({
  ...jest.requireActual("../imageValidation"),
  prepareImage: jest.fn(),
  createThumbnail: jest.fn().mockResolvedValue("data:image/jpeg;base64,dGh1bWI="),
  releasePreparedImage: jest.fn(),
}));
jest.mock("../identificationClient", () => ({ identifyImage: jest.fn(), fetchCareInfo: jest.fn() }));
jest.mock("../onDeviceClassifier", () => ({ classifyOnDevice: jest.fn() }));
jest.mock("../camera", () => ({
  getCameraSupport: jest.fn(() => "supported"),
  startCamera: jest.fn(),
  stopCamera: jest.fn(),
  captureFrame: jest.fn(),
}));

const prepared = {
  blob: new Blob(["jpeg"], { type: "image/jpeg" }),
  previewUrl: "blob:preview",
  width: 1600,
  height: 1200,
  originalWidth: 4000,
  originalHeight: 3000,
};

const resultWith = (confidence: number, extra: Partial<IdentificationResult> = {}): IdentificationResult => ({
  source: "plant-id",
  sourceName: "Plant.id",
  identifiedAt: "2026-01-01T00:00:00Z",
  matches: [
    {
      name: "Swiss cheese plant",
      scientificName: "Monstera deliciosa",
      commonNames: ["Swiss cheese plant"],
      family: "Araceae",
      confidence,
      edibleParts: [],
      propagationMethods: [],
      synonyms: [],
    },
  ],
  ...extra,
});

async function uploadPhoto(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /Upload image/ }));
  await user.upload(screen.getByLabelText("Choose a plant image"), new File(["x"], "plant.jpg", { type: "image/jpeg" }));
}

describe("IdentificationWorkflow", () => {
  beforeEach(() => {
    jest.mocked(prepareImage).mockResolvedValue(prepared);
    jest.mocked(fetchCareInfo).mockResolvedValue({
      source: "perenual",
      sourceName: "Perenual",
      sunlight: ["part shade"],
      watering: "Average",
    });
    usePlantStore.setState({ history: [], preferences: { autoSave: false, showConfidencePercent: true } });
  });
  afterEach(() => jest.clearAllMocks());

  it("does not touch the camera until the user asks, and explains first", async () => {
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await user.click(screen.getByRole("button", { name: /Use camera/ }));
    expect(screen.getByText(/will ask your browser for camera access/)).toBeInTheDocument();
    expect(startCamera).not.toHaveBeenCalled();
  });

  it("handles camera permission denial with an upload alternative", async () => {
    jest.mocked(startCamera).mockRejectedValue(new CameraPermissionError());
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await user.click(screen.getByRole("button", { name: /Use camera/ }));
    await user.click(screen.getByRole("button", { name: "Allow camera" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Camera access was blocked/);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Upload instead" }));
    expect(screen.getByLabelText("Choose a plant image")).toBeInTheDocument();
  });

  it.each([
    ["unsupported", "Choose a JPEG, PNG, or WebP image."],
    ["oversized", "Choose an image smaller than 10 MB."],
  ])("shows a clear message for %s files", async (_, message) => {
    jest.mocked(prepareImage).mockRejectedValueOnce(new InvalidImageError(message));
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await uploadPhoto(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(identifyImage).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Try a different photo" }));
    expect(screen.getByLabelText("Choose a plant image")).toBeInTheDocument();
  });

  it("previews, identifies, shows care, and saves only after consent", async () => {
    jest.mocked(identifyImage).mockResolvedValue(resultWith(0.92));
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await uploadPhoto(user);

    expect(await screen.findByAltText("Selected plant for identification")).toBeInTheDocument();
    expect(screen.getByText(/resized from 4000×3000/)).toBeInTheDocument();
    expect(screen.getByText(/isn't\s+stored on our server/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Identify plant" }));
    expect(await screen.findByRole("heading", { name: "Most likely Swiss cheese plant" })).toBeInTheDocument();
    expect(screen.getByText(/High confidence/)).toBeInTheDocument();
    expect(await screen.findByText("part shade")).toBeInTheDocument();
    expect(fetchCareInfo).toHaveBeenCalledWith("Monstera deliciosa", expect.any(AbortSignal));
    expect(usePlantStore.getState().history).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Save to history" }));
    expect(await screen.findByRole("button", { name: "✓ Saved to history" })).toBeDisabled();
    expect(usePlantStore.getState().history[0]).toMatchObject({ thumbnail: expect.stringMatching(/^data:image/) });
  });

  it("auto-saves when the user opted in", async () => {
    usePlantStore.setState({ preferences: { autoSave: true, showConfidencePercent: true } });
    jest.mocked(identifyImage).mockResolvedValue(resultWith(0.92));
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await uploadPhoto(user);
    await user.click(await screen.findByRole("button", { name: "Identify plant" }));
    await waitFor(() => expect(usePlantStore.getState().history).toHaveLength(1));
  });

  it("presents low-confidence results as uncertain", async () => {
    jest.mocked(identifyImage).mockResolvedValue(resultWith(0.2));
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await uploadPhoto(user);
    await user.click(await screen.findByRole("button", { name: "Identify plant" }));
    expect(await screen.findByRole("heading", { name: "Possibly Swiss cheese plant" })).toBeInTheDocument();
    expect(screen.getByText(/Low confidence/)).toBeInTheDocument();
    expect(screen.getByText(/not a confirmed identification/)).toBeInTheDocument();
  });

  it("keeps species and health assessments separate", async () => {
    jest.mocked(identifyImage).mockResolvedValue(
      resultWith(0.9, { health: { isHealthy: false, probability: 0.3, issues: [{ name: "Leaf spot", probability: 0.6 }] } }),
    );
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await uploadPhoto(user);
    await user.click(await screen.findByRole("button", { name: "Identify plant" }));
    expect(await screen.findByRole("heading", { name: "Species identification" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Health check" })).toBeInTheDocument();
    expect(screen.getByText("Leaf spot")).toBeInTheDocument();
  });

  it("offers retry and a labelled on-device guess when providers fail", async () => {
    jest.mocked(identifyImage).mockRejectedValue(new ProviderUnavailableError());
    jest.mocked(classifyOnDevice).mockResolvedValue({
      source: "on-device",
      sourceName: "MobileNet (on-device, general objects)",
      identifiedAt: "x",
      matches: [{ name: "Daisy", confidence: 0.8, commonNames: [], edibleParts: [], propagationMethods: [], synonyms: [] }],
    });
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await uploadPhoto(user);
    await user.click(await screen.findByRole("button", { name: "Identify plant" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/temporarily unavailable/);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try an on-device guess" }));
    expect(await screen.findByRole("heading", { name: "On-device guess: Daisy" })).toBeInTheDocument();
    expect(screen.getByText(/general-purpose image model/)).toBeInTheDocument();
  });

  it("can cancel an identification in progress", async () => {
    jest.mocked(identifyImage).mockImplementation(
      (_blob, signal) =>
        new Promise((_, reject) => signal?.addEventListener("abort", () => reject(new DOMException("x", "AbortError")))),
    );
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline={false} />);
    await uploadPhoto(user);
    await user.click(await screen.findByRole("button", { name: "Identify plant" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("button", { name: "Identify plant" })).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("disables identification while offline", async () => {
    const user = userEvent.setup();
    render(<IdentificationWorkflow offline />);
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();
    await uploadPhoto(user);
    expect(await screen.findByRole("button", { name: "Identify plant" })).toBeDisabled();
  });
});
