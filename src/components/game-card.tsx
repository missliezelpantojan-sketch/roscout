"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

export type GameCardData = {
  id: string;
  title: string;
  creatorName: string | null;
  thumbnailUrl: string | null;
  gameUrl: string;
  currentCcu: string | null;
  totalVisits: string | null;
  favorites: string | null;
  eligibility: string;
  category: string | null;
  lastObservedAt: string | null;
  discoverySource: string | null;
  searchPhrase: string | null;
  score: { potential: number | null; confidence: number | null; factors: unknown } | null;
};

function formatCount(value: string | number | null | undefined): string {
  if (value == null) return "Unavailable";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Intl.NumberFormat("en", { notation: parsed >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(parsed) : "Unavailable";
}

function presentationScore(factors: unknown): number | null {
  if (typeof factors !== "object" || factors === null || !("potential" in factors)) return null;
  const potential = (factors as { potential?: Record<string, { score?: number | null }> }).potential;
  return potential?.presentation?.score ?? null;
}

function GameThumbnail({ src, title }: { src: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  return <div className="game-image">
    {src && !failed ? <Image src={src} alt={`Original Roblox thumbnail for ${title}`} fill sizes="(max-width: 760px) 100vw, (max-width: 1100px) 50vw, 33vw" unoptimized onError={() => setFailed(true)} /> : <div className="game-image-empty">Roblox thumbnail unavailable</div>}
  </div>;
}

export function GameCard({ game, onSave, saved = false }: { game: GameCardData; onSave?: (id: string) => void; saved?: boolean }) {
  const hasEmoji = /\p{Extended_Pictographic}/u.test(game.title);
  const isCatchyHeuristic = (presentationScore(game.score?.factors) ?? 0) >= 75;
  return <article className="game-card">
    <div style={{ position: "relative" }}>
      <GameThumbnail src={game.thumbnailUrl} title={game.title} />
      {game.searchPhrase && <span className="search-chip">Roblox search: “{game.searchPhrase}”</span>}
    </div>
    <div className="game-body">
      <div className="game-title-row"><h2 className="game-title">{game.title}</h2><span className="confidence">{game.score?.confidence == null ? "— conf." : `${game.score.confidence}% conf.`}</span></div>
      <div className="badges" aria-label="Title and activity indicators">
        {hasEmoji && <span className="badge">EMOJI TITLE</span>}
        {isCatchyHeuristic && <span className="badge badge-green" title="Heuristic indicator based on title length and thumbnail availability">CATCHY NAME*</span>}
        {Number(game.currentCcu ?? 0) >= 100 && <span className="badge badge-green">100+ CCU PREFERRED</span>}
        {game.category && <span className="badge badge-muted">{game.category}</span>}
      </div>
      <div className="game-stats">
        <div className="game-stat"><small>CONCURRENT</small><strong>{formatCount(game.currentCcu)}</strong></div>
        <div className="game-stat"><small>VISITS</small><strong>{formatCount(game.totalVisits)}</strong></div>
        <div className="game-stat"><small>FAVORITES</small><strong>{formatCount(game.favorites)}</strong></div>
      </div>
      <div className="game-card-bottom">
        <div className="potential">{game.score?.potential == null ? <><strong>—</strong> potential</> : <><strong>{game.score.potential}</strong> / 100 potential</>}</div>
        <div className="card-actions">
          <Link className="button button-small" href={`/games/${game.id}`}>Research</Link>
          <button className="button button-small" type="button" onClick={() => onSave?.(game.id)} disabled={saved || !onSave} aria-label={saved ? "Already saved" : `Save ${game.title} to watchlist`}>{saved ? "Saved" : "☆"}</button>
          <a className="button button-small" href={game.gameUrl} target="_blank" rel="noopener noreferrer">Open Roblox ↗</a>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 8, color: "#798394", fontSize: 10 }}>
        <span>{game.creatorName ? `By ${game.creatorName}` : "Creator unavailable"}</span>
        <span>{game.lastObservedAt ? `Observed ${new Date(game.lastObservedAt).toLocaleString()}` : "Observation time unavailable"}</span>
      </div>
    </div>
  </article>;
}
