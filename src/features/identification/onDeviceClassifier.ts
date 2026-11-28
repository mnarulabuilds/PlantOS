import { ProviderUnavailableError } from "../../lib/errors";
import type { IdentificationResult } from "./types";

/**
 * Optional on-device fallback using ml5's MobileNet (an ImageNet model, not a
 * plant model). It is only offered when remote identification is unavailable,
 * is always labelled as a guess, and the library is loaded on demand so it
 * costs nothing for users who never need it.
 */

interface Ml5Prediction {
  label?: string;
  confidence?: number;
}
interface Ml5Classifier {
  /** ml5 v1 exposes a readiness promise on the instance. */
  ready?: Promise<unknown>;
  classify(input: HTMLImageElement | HTMLCanvasElement): Promise<Ml5Prediction[]>;
}
interface Ml5Api {
  imageClassifier(model: string): Promise<Ml5Classifier> | Ml5Classifier;
}
declare global {
  interface Window {
    ml5?: Ml5Api;
  }
}

export const ML5_SCRIPT_URL = "https://unpkg.com/ml5@1/dist/ml5.min.js";

const PLANT_KEYWORDS = [
  "plant", "leaf", "flower", "tree", "grass", "herb", "fern", "moss", "succulent", "cactus", "vine",
  "shrub", "daisy", "rose", "sunflower", "orchid", "lily", "tulip", "pot", "mushroom", "corn", "acorn",
  "buckeye", "hip", "rapeseed", "strawberry", "pineapple", "banana", "lemon", "orange", "fig",
];

let classifierPromise: Promise<Ml5Classifier> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.ml5) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onload = () => resolve();
    script.onerror = () => reject(new ProviderUnavailableError("The on-device model couldn't be downloaded."));
    document.head.appendChild(script);
  });
}

export function loadClassifier(): Promise<Ml5Classifier> {
  classifierPromise ??= loadScript(ML5_SCRIPT_URL)
    .then(async () => {
      if (!window.ml5) throw new ProviderUnavailableError("The on-device model is unavailable.");
      const classifier = await window.ml5.imageClassifier("MobileNet");
      if (classifier.ready) await classifier.ready;
      return classifier;
    })
    .catch((error) => {
      classifierPromise = null;
      throw error;
    });
  return classifierPromise;
}

export function toOnDeviceResult(predictions: Ml5Prediction[], now = new Date()): IdentificationResult {
  const normalized = predictions
    .map((prediction) => ({ label: (prediction.label ?? "").split(",")[0].trim(), confidence: prediction.confidence ?? 0 }))
    .filter((prediction) => prediction.label);
  const plantLike = normalized.filter((prediction) =>
    PLANT_KEYWORDS.some((keyword) => prediction.label.toLowerCase().includes(keyword)),
  );
  const ranked = (plantLike.length ? plantLike : normalized).sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  return {
    source: "on-device",
    sourceName: "MobileNet (on-device, general objects)",
    matches: ranked.map((prediction) => ({
      name: prediction.label.replace(/^\w/, (char) => char.toUpperCase()),
      commonNames: [],
      confidence: prediction.confidence,
      edibleParts: [],
      propagationMethods: [],
      synonyms: [],
    })),
    identifiedAt: now.toISOString(),
  };
}

export async function classifyOnDevice(previewUrl: string): Promise<IdentificationResult> {
  const classifier = await loadClassifier();
  const image = new Image();
  image.src = previewUrl;
  await image.decode();
  return toOnDeviceResult(await classifier.classify(image));
}
