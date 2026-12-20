"use client";

import React, { Suspense, lazy, useEffect, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useStorageUnavailable } from "./stores/historyStorage";
import leaf from "./healthy.jpg";
import { usePlantStore, useHistory, useOffline } from "./stores/plantStore";
import ErrorBoundary from "./components/common/ErrorBoundary";
import LoadingSpinner from "./components/common/LoadingSpinner";
import IdentificationWorkflow from "./features/identification/components/IdentificationWorkflow";

// p5 needs `window`, so the decorative scenery is client-only.
const PlantScenery = dynamic(() => import("./components/Scenery"), { ssr: false });
const PlantHistory = lazy(() => import("./components/plant/PlantHistory"));

const App: React.FC = () => {
  const storageUnavailable = useStorageUnavailable();
  const offline = useOffline();
  const setOffline = usePlantStore((state) => state.setOffline);
  const historyCount = useHistory().length;
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    update();
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [setOffline]);

  return (
    <ErrorBoundary>
      <div className="App">
        <header className="App-header">
          <Image src={leaf} className="App-logo" alt="" width={80} height={80} priority />
          <div className="header-content">
            <h1 className="App-title">Plant OS</h1>
            <p className="App-subtitle">Know your plant better through AI-powered insights.</p>
          </div>
          <div className="header-actions">
            <button type="button" className="history-button" onClick={() => setShowHistory(true)}>
              <span aria-hidden="true">📚</span> History{historyCount > 0 && ` (${historyCount})`}
            </button>
            {offline && (
              <div className="offline-indicator" role="status">
                📶 Offline
              </div>
            )}
          </div>
        </header>

        {storageUnavailable && (
          <p role="alert">Local storage is unavailable. Changes to history and settings will be lost on reload.</p>
        )}
        <main className="mainContent">
          <ErrorBoundary
            fallback={
              <div className="canvas-error" role="alert">
                <p>The identification tool failed to load. Please refresh the page.</p>
              </div>
            }
          >
            <IdentificationWorkflow offline={offline} />
          </ErrorBoundary>
        </main>

        <footer className="App-footer" aria-hidden="true">
          <ErrorBoundary fallback={null}>
            <PlantScenery />
          </ErrorBoundary>
        </footer>

        {showHistory && (
          <Suspense fallback={<LoadingSpinner message="Loading plant history…" />}>
            <PlantHistory onClose={() => setShowHistory(false)} />
          </Suspense>
        )}
      </div>
    </ErrorBoundary>
  );
};

export default App;
