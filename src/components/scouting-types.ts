export type GameOption = { id: string; title: string; creatorName: string | null; gameUrl: string; currentCcu: string | null; totalVisits: string | null };

export type ScoutEvidence = {
  id: string;
  kind: string;
  screenshotTakenAt: string;
  readableConfirmed: boolean;
  currentConfirmed: boolean;
  consentConfirmed: boolean;
  note: string | null;
  mediaObjectId: string | null;
  mediaObject: { id: string; status: string; contentType: string; bytes: number } | null;
  createdAt: string;
};

export type ScoutLead = {
  id: string;
  status: string;
  screeningStatus: string;
  screeningChecks: Record<string, boolean> | null;
  creatorDiscord: string | null;
  creatorDiscordUrl: string | null;
  creatorContactSourceUrl: string | null;
  contactNotes: string | null;
  creatorInterestedAt: string | null;
  groupChatName: string | null;
  groupChatUrl: string | null;
  groupChatCreatedAt: string | null;
  currentOffer: string | null;
  expectedOwnershipPercent: string | null;
  evaluationValue: string | null;
  evaluationCurrency: string | null;
  evaluationBasis: string | null;
  liveOpsCadence: string | null;
  passReason: string | null;
  handoffSharedAt: string | null;
  notes: string | null;
  submittedAt: string | null;
  updatedAt: string;
  game: { id: string; title: string; gameUrl: string; creatorName: string | null; creatorId: string | null; currentCcu: string | null; totalVisits: string | null; favorites: string | null; thumbnailUrl: string | null; eligibility: string };
  evidence: ScoutEvidence[];
  assignedTo: { id: string; name: string; username: string | null } | null;
};

export type ScoutingData = { leads: ScoutLead[]; availableGames: GameOption[] };
