import React, { useMemo, useState } from "react";
import { useDialog } from "../../hooks/useDialog";
import { CONFIDENCE_LABELS, confidenceLevel, formatPercent } from "../../lib/confidence";
import {
  MAX_HISTORY_ITEMS,
  MAX_NOTE_LENGTH,
  useHistory,
  useHistoryActions,
  usePreferences,
  usePlantStore,
  type HistoryItem,
} from "../../stores/plantStore";

interface PlantHistoryProps {
  onClose: () => void;
}

const formatDate = (timestamp: number) =>
  new Date(timestamp).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function CompareTable({ items }: { items: HistoryItem[] }) {
  const rows: Array<[string, (item: HistoryItem) => React.ReactNode]> = [
    ["Name", (item) => item.result.matches[0]?.name ?? "—"],
    ["Scientific name", (item) => <em>{item.result.matches[0]?.scientificName ?? "—"}</em>],
    ["Family", (item) => item.result.matches[0]?.family ?? "—"],
    [
      "Confidence",
      (item) => {
        const value = item.result.matches[0]?.confidence ?? 0;
        return `${CONFIDENCE_LABELS[confidenceLevel(value)]} (${formatPercent(value)})`;
      },
    ],
    ["Health", (item) => (item.result.health?.isHealthy === undefined ? "—" : item.result.health.isHealthy ? "Looks healthy" : "Possible issues")],
    ["Light", (item) => item.care?.sunlight.join(", ") || "—"],
    ["Watering", (item) => item.care?.watering ?? "—"],
    ["Saved", (item) => formatDate(item.savedAt)],
    ["Source", (item) => item.result.sourceName],
  ];
  return (
    <div className="compare-panel">
      <table className="compare-table">
        <caption>Comparing {items.length} plants</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Attribute</span>
            </th>
            {items.map((item) => (
              <th scope="col" key={item.id}>
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL thumbnail */}
                <img src={item.thumbnail} alt="" className="compare-thumb" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, render]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {items.map((item) => (
                <td key={item.id}>{render(item)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HistoryCard({
  item,
  selected,
  onToggleSelect,
  canSelect,
}: {
  item: HistoryItem;
  selected: boolean;
  onToggleSelect: () => void;
  canSelect: boolean;
}) {
  const { removeFromHistory, toggleFavorite, setNote } = useHistoryActions();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.notes);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const best = item.result.matches[0];
  const confidence = best?.confidence ?? 0;
  const noteId = `note-${item.id}`;

  return (
    <article className={selected ? "history-card history-card--selected" : "history-card"} aria-label={best?.name ?? "Saved plant"}>
      <div className="card-image-container">
        {/* eslint-disable-next-line @next/next/no-img-element -- local data URL thumbnail */}
        <img src={item.thumbnail} alt={`Your photo of ${best?.name ?? "a plant"}`} className="card-image" loading="lazy" />
        <div className="card-actions">
          <button
            type="button"
            className={item.isFavorite ? "favorite-button favorited" : "favorite-button"}
            onClick={() => toggleFavorite(item.id)}
            aria-pressed={item.isFavorite}
            aria-label={item.isFavorite ? "Remove from favorites" : "Add to favorites"}
          >
            {item.isFavorite ? "❤️" : "🤍"}
          </button>
        </div>
      </div>

      <div className="card-content">
        <h3 className="plant-name">{best?.name ?? "Unknown plant"}</h3>
        {best?.scientificName && (
          <p className="scientific-name">
            <em>{best.scientificName}</em>
          </p>
        )}
        <div className="plant-meta">
          <span className={`confidence confidence--${confidenceLevel(confidence)}`}>
            {CONFIDENCE_LABELS[item.result.source === "on-device" ? "low" : confidenceLevel(confidence)]}
          </span>
          <span className="source">via {item.result.sourceName}</span>
        </div>
        <p className="timestamp">
          <time dateTime={new Date(item.savedAt).toISOString()}>{formatDate(item.savedAt)}</time>
        </p>

        <div className="notes-section">
          {editing ? (
            <div className="note-editor">
              <label htmlFor={noteId} className="visually-hidden">
                Notes for {best?.name}
              </label>
              <textarea
                id={noteId}
                value={draft}
                maxLength={MAX_NOTE_LENGTH}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Where you saw it, care reminders…"
                className="note-textarea"
                rows={3}
              />
              <div className="note-actions">
                <button
                  type="button"
                  className="save-note-button"
                  onClick={() => {
                    setNote(item.id, draft.trim());
                    setEditing(false);
                  }}
                >
                  Save note
                </button>
                <button
                  type="button"
                  className="cancel-note-button"
                  onClick={() => {
                    setDraft(item.notes);
                    setEditing(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="note-display">
              {item.notes ? <p className="note-text">{item.notes}</p> : <p className="no-notes">No notes yet</p>}
              <button type="button" className="edit-note-button" onClick={() => setEditing(true)}>
                {item.notes ? "Edit note" : "Add note"}
              </button>
            </div>
          )}
        </div>

        <div className="card-footer-actions">
          <label className="compare-toggle">
            <input type="checkbox" checked={selected} onChange={onToggleSelect} disabled={!selected && !canSelect} />
            Compare
          </label>
          {confirmingDelete ? (
            <span className="confirm-delete" role="group" aria-label="Confirm delete">
              <button type="button" className="delete-button" onClick={() => removeFromHistory(item.id)}>
                Delete
              </button>
              <button type="button" className="cancel-note-button" onClick={() => setConfirmingDelete(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className="delete-button" onClick={() => setConfirmingDelete(true)}>
              🗑️ Delete
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

const MAX_COMPARE = 3;

const PlantHistory: React.FC<PlantHistoryProps> = ({ onClose }) => {
  const history = useHistory();
  const preferences = usePreferences();
  const updatePreferences = usePlantStore((state) => state.updatePreferences);
  const { clearHistory } = useHistoryActions();
  const dialogRef = useDialog<HTMLDivElement>(onClose);
  const [filter, setFilter] = useState<"all" | "favorites">("all");
  const [search, setSearch] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return history.filter((item) => {
      if (filter === "favorites" && !item.isFavorite) return false;
      if (!term) return true;
      const best = item.result.matches[0];
      return [best?.name, best?.scientificName, item.notes].some((text) => text?.toLowerCase().includes(term));
    });
  }, [history, filter, search]);

  const compareItems = history.filter((item) => compareIds.includes(item.id));
  const favoritesCount = history.filter((item) => item.isFavorite).length;

  return (
    <div className="plant-history-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="plant-history-modal" role="dialog" aria-modal="true" aria-labelledby="history-title" ref={dialogRef}>
        <div className="plant-history-header">
          <h2 id="history-title">🌱 Plant history</h2>
          <button type="button" className="close-button" onClick={onClose} aria-label="Close history">
            ×
          </button>
        </div>

        <div className="plant-history-controls">
          <div className="search-container">
            <label htmlFor="history-search" className="visually-hidden">
              Search saved plants
            </label>
            <input
              id="history-search"
              type="search"
              placeholder="Search names or notes…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="search-input"
            />
          </div>
          <div className="filter-buttons" role="group" aria-label="Filter">
            <button
              type="button"
              className={`filter-button ${filter === "all" ? "active" : ""}`}
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
            >
              All ({history.length})
            </button>
            <button
              type="button"
              className={`filter-button ${filter === "favorites" ? "active" : ""}`}
              aria-pressed={filter === "favorites"}
              onClick={() => setFilter("favorites")}
            >
              Favorites ({favoritesCount})
            </button>
            {compareIds.length >= 2 && (
              <button type="button" className="filter-button active" onClick={() => setShowCompare((value) => !value)}>
                {showCompare ? "Hide comparison" : `Compare ${compareIds.length}`}
              </button>
            )}
          </div>
          <label className="autosave-toggle">
            <input
              type="checkbox"
              checked={preferences.autoSave}
              onChange={(event) => updatePreferences({ autoSave: event.target.checked })}
            />
            Save every identification automatically
          </label>
        </div>

        {showCompare && compareItems.length >= 2 && <CompareTable items={compareItems} />}

        <div className="plant-history-content">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">🔍</div>
              <h3>No plants found</h3>
              <p>
                {search
                  ? `No saved plants match “${search}”.`
                  : filter === "favorites"
                    ? "You haven't favorited any plants yet."
                    : "Identify a plant and choose “Save to history” to keep it here."}
              </p>
            </div>
          ) : (
            <div className="history-grid">
              {filtered.map((item) => (
                <HistoryCard
                  key={item.id}
                  item={item}
                  selected={compareIds.includes(item.id)}
                  canSelect={compareIds.length < MAX_COMPARE}
                  onToggleSelect={() =>
                    setCompareIds((ids) => (ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id]))
                  }
                />
              ))}
            </div>
          )}
        </div>

        <footer className="plant-history-footer">
          <p className="scan-hint">
            Stored only in this browser · keeps up to {MAX_HISTORY_ITEMS} plants (favorites are kept longest).
          </p>
          {history.length > 0 &&
            (confirmClear ? (
              <span role="group" aria-label="Confirm clear history">
                <button
                  type="button"
                  className="delete-button"
                  onClick={() => {
                    clearHistory();
                    setCompareIds([]);
                    setConfirmClear(false);
                  }}
                >
                  Delete all
                </button>
                <button type="button" className="cancel-note-button" onClick={() => setConfirmClear(false)}>
                  Cancel
                </button>
              </span>
            ) : (
              <button type="button" className="cancel-note-button" onClick={() => setConfirmClear(true)}>
                Clear history
              </button>
            ))}
        </footer>
      </div>
    </div>
  );
};

export default PlantHistory;
