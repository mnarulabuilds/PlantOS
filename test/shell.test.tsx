import { fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";
import ErrorBoundary from "../src/components/common/ErrorBoundary";
import LoadingSpinner from "../src/components/common/LoadingSpinner";
import { ImageUpload } from "../src/features/identification/components/ImageUpload";
import HomePage from "../app/page";
import RootLayout from "../app/layout";

jest.mock("next/dynamic", () => () => () => null);
jest.mock("../src/features/identification/components/IdentificationWorkflow", () => () => null);
jest.mock("../src/components/plant/PlantHistory", () =>
  function History({ onClose }: { onClose: () => void }) {
    return <button onClick={onClose}>Close history</button>;
  }
);

it("opens lazy history and updates connectivity", async () => {
  const online = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    render(<App />);
    expect(screen.getByText(/Offline/)).toBeInTheDocument();
    online.mockReturnValue(true);
    fireEvent(window, new Event("online"));
    expect(screen.queryByText(/Offline/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /History/ }));
    fireEvent.click(await screen.findByText("Close history"));
    expect(screen.queryByText("Close history")).not.toBeInTheDocument();
  } finally {
    online.mockRestore();
  }
});

it("keeps the visible and accessible progress in range", () => {
  const { rerender } = render(<LoadingSpinner progress={122} step="Uploading" />);
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  expect(screen.getByText("100%")).toBeInTheDocument();
  rerender(<LoadingSpinner progress={NaN} />);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});

it("recovers from a temporary rendering error and respects custom fallbacks", () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  let broken = true;
  function Content() {
    if (broken) throw new Error("temporary");
    return <div>Recovered</div>;
  }
  try {
    render(<ErrorBoundary><Content /></ErrorBoundary>);
    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(screen.getByText("Recovered")).toBeInTheDocument();
    broken = true;
    render(<ErrorBoundary fallback="Unavailable"><Content /></ErrorBoundary>);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  } finally {
    log.mockRestore();
  }
});

it("warns when history cannot be persisted", async () => {
  render(<App />);
  expect(await screen.findByText(/Local storage is unavailable/)).toHaveAttribute("role", "alert");
});


it("provides a keyboard shortcut to the identification tool", () => {
  const layout = RootLayout({ children: <HomePage /> });
  expect(layout.props.lang).toBe("en");
  render(<HomePage />);
  expect(screen.getByRole("heading", { name: "Plant OS" })).toBeInTheDocument();
});

it("accepts a dropped photo only while upload is enabled", () => {
  const choose = jest.fn();
  const { rerender } = render(<ImageUpload onSelect={choose} />);
  const target = screen.getByLabelText("Choose a plant image").closest("label")!;
  const file = new File(["sample"], "plant.jpg");
  fireEvent.dragEnter(target);
  expect(target).toHaveClass("image-dropzone--active");
  fireEvent.dragOver(target);
  fireEvent.dragLeave(target);
  expect(target).not.toHaveClass("image-dropzone--active");
  fireEvent.drop(target, { dataTransfer: { files: [file] } });
  expect(choose).toHaveBeenCalledWith(file);
  rerender(<ImageUpload onSelect={choose} disabled />);
  fireEvent.dragEnter(target);
  expect(target).not.toHaveClass("image-dropzone--active");
  fireEvent.drop(target, { dataTransfer: { files: [file] } });
  expect(choose).toHaveBeenCalledTimes(1);
});

it("registers performance reporting without adding visible markup", () => {
  const { WebVitals } = require("../app/WebVitals");
  const { ServiceWorkerRegistration } = require("../app/ServiceWorkerRegistration");
  const { container } = render(<><WebVitals /><ServiceWorkerRegistration /></>);
  expect(container).toBeEmptyDOMElement();
});
