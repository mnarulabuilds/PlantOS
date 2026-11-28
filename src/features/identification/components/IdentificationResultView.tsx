import React from "react";
import { assessResult, formatPercent } from "../../../lib/confidence";
import type { CareInfo, IdentificationResult, SpeciesMatch } from "../types";
import { ConfidenceBadge } from "./ConfidenceBadge";

interface Props {
  result: IdentificationResult;
  care: CareInfo | null;
  careStatus: "idle" | "loading" | "done";
  showPercent: boolean;
}

function SpeciesDetails({ match }: { match: SpeciesMatch }) {
  return (
    <div className="species-details">
      {match.referenceImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- third-party provider image
        <img
          className="reference-image"
          src={match.referenceImageUrl}
          alt={`Reference photo of ${match.name}`}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      )}
      <dl className="fact-list">
        {match.scientificName && (
          <>
            <dt>Scientific name</dt>
            <dd>
              <em>{match.scientificName}</em>
            </dd>
          </>
        )}
        {match.family && (
          <>
            <dt>Family</dt>
            <dd>{match.family}</dd>
          </>
        )}
        {match.commonNames.length > 1 && (
          <>
            <dt>Also known as</dt>
            <dd>{match.commonNames.slice(1, 6).join(", ")}</dd>
          </>
        )}
      </dl>
      {match.description && <p className="plant-description">{match.description}</p>}
      {match.edibleParts.length > 0 && (
        <p className="inline-warning" role="note">
          Reported edible parts: {match.edibleParts.join(", ")}. Never eat a plant based on an app identification.
        </p>
      )}
      {match.infoUrl && (
        <a href={match.infoUrl} target="_blank" rel="noopener noreferrer" className="external-link">
          Learn more about {match.name} ↗
        </a>
      )}
    </div>
  );
}

function CareSection({ care, status }: { care: CareInfo | null; status: Props["careStatus"] }) {
  if (status === "loading") return <p role="status" className="scan-hint">Looking up care tips…</p>;
  if (!care) return <p className="scan-hint">No care information is available for this plant.</p>;
  const rows: Array<[string, string | undefined]> = [
    ["💡 Light", care.sunlight.join(", ") || undefined],
    ["💧 Watering", care.watering],
    ["🔧 Maintenance", care.maintenance ?? care.careLevel],
    ["🌡️ Hardiness", care.hardiness],
    ["🌱 Growth", care.growthRate],
    ["🔄 Life cycle", care.cycle],
  ];
  return (
    <>
      <dl className="fact-list care-list">
        {rows
          .filter((row): row is [string, string] => Boolean(row[1]))
          .map(([label, value]) => (
            <React.Fragment key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </React.Fragment>
          ))}
      </dl>
      {(care.poisonousToPets || care.poisonousToHumans) && (
        <p className="inline-warning" role="note">
          ⚠️ Reported as toxic to {[care.poisonousToHumans && "people", care.poisonousToPets && "pets"].filter(Boolean).join(" and ")}.
        </p>
      )}
    </>
  );
}

export function IdentificationResultView({ result, care, careStatus, showPercent }: Props) {
  const assessment = assessResult(result);
  const { best } = assessment;
  const alternatives = result.matches.slice(1);

  return (
    <div className="identification-result" aria-live="polite">
      <header className="result-header">
        <h3 className="result-headline">{assessment.headline}</h3>
        {best && <ConfidenceBadge confidence={best.confidence} level={assessment.level} showPercent={showPercent} />}
      </header>

      {result.source === "on-device" && (
        <p className="inline-warning" role="note">
          This guess comes from a general-purpose image model running in your browser, not a plant identification
          service. Treat it as a hint only.
        </p>
      )}
      {assessment.likelyNotPlant && (
        <p className="inline-warning" role="note">
          The service isn&apos;t sure this photo shows a plant. For better results, photograph a single leaf or flower in good light.
        </p>
      )}
      {!assessment.likelyNotPlant && assessment.level !== "high" && result.source !== "on-device" && (
        <p className="scan-hint">
          This is not a confirmed identification. Compare the reference photo and the other candidates below.
        </p>
      )}
      {assessment.ambiguous && (
        <p className="scan-hint">The top matches are very close — check the other candidates.</p>
      )}

      {best && (
        <section className="result-section" aria-labelledby="species-heading">
          <h4 id="species-heading">Species identification</h4>
          <SpeciesDetails match={best} />
        </section>
      )}

      {alternatives.length > 0 && (
        <section className="result-section" aria-labelledby="alternatives-heading">
          <h4 id="alternatives-heading">Other possible matches</h4>
          <ul className="alternatives">
            {alternatives.map((match) => (
              <li key={`${match.scientificName ?? match.name}`}>
                <span>
                  {match.name}
                  {match.scientificName && match.scientificName !== match.name && (
                    <em className="muted"> · {match.scientificName}</em>
                  )}
                </span>
                <span className="muted">{formatPercent(match.confidence)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.health && (
        <section className="result-section" aria-labelledby="health-heading">
          <h4 id="health-heading">Health check</h4>
          <p className="scan-hint">A separate, experimental assessment. Confirm any issue with a local expert.</p>
          {result.health.isHealthy !== undefined && (
            <p>
              <strong>{result.health.isHealthy ? "Looks healthy" : "Possible issues detected"}</strong>
              {result.health.probability !== undefined && showPercent && ` (${formatPercent(result.health.probability)})`}
            </p>
          )}
          {!result.health.isHealthy && result.health.issues.length > 0 && (
            <ul className="alternatives">
              {result.health.issues.slice(0, 3).map((issue) => (
                <li key={issue.name}>
                  <span>
                    {issue.name}
                    {issue.nonHarmful && <em className="muted"> · usually harmless</em>}
                  </span>
                  {issue.probability !== undefined && <span className="muted">{formatPercent(issue.probability)}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {result.source !== "on-device" && (
        <section className="result-section" aria-labelledby="care-heading">
          <h4 id="care-heading">Care tips</h4>
          <CareSection care={care} status={careStatus} />
        </section>
      )}

      <p className="attribution">
        Species: {result.sourceName}
        {care && ` · Care: ${care.sourceName}`}
      </p>
    </div>
  );
}
