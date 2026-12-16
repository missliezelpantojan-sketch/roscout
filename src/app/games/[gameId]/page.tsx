import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { GameResearch } from "@/components/game-research";

export const metadata: Metadata = { title: "Game research" };
export default async function GamePage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  return <AppShell><GameResearch gameId={gameId} /></AppShell>;
}
