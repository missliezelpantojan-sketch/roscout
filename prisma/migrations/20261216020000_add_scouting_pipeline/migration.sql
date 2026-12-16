-- CreateEnum
CREATE TYPE "ScoutLeadStatus" AS ENUM ('NEW', 'RESEARCHING', 'CONTACTED', 'INTERESTED', 'GROUP_CHAT_REQUESTED', 'GROUP_CHAT_CREATED', 'SUBMITTED', 'UNDER_REVIEW', 'LIVEOPS_ACTIVE', 'PASS');

-- CreateEnum
CREATE TYPE "ScoutPassReason" AS ENUM ('ALREADY_IN_CONTACT', 'DUPLICATE_SUBMISSION', 'TICKET_CLOSED', 'TICKET_REMOVED', 'INELIGIBLE', 'NO_RESPONSE', 'OTHER');

-- CreateEnum
CREATE TYPE "ScoutScreeningStatus" AS ENUM ('PENDING', 'NEEDS_REVIEW', 'CLEAR');

-- CreateEnum
CREATE TYPE "ScoutEvidenceKind" AS ENUM ('OVERVIEW_BENCHMARK_DAILY', 'OVERVIEW_BENCHMARK_7_DAY', 'ACQUISITIONS_OVERALL', 'ACQUISITIONS_HOME_RECOMMENDATIONS', 'ENGAGEMENT_HOURLY', 'ENGAGEMENT_AVERAGE_SESSION', 'RETENTION_FULL', 'RETENTION_D1', 'RETENTION_D7', 'RETENTION_D30', 'REVENUE_HOURLY', 'REVENUE_ARPDAU', 'CREATOR_REWARDS', 'DEMOGRAPHICS');

-- CreateEnum
CREATE TYPE "EvaluationCurrency" AS ENUM ('USD', 'ROBUX');

-- CreateEnum
CREATE TYPE "LiveOpsCadence" AS ENUM ('WEEKLY', 'BIWEEKLY', 'OTHER');

-- CreateTable
CREATE TABLE "ScoutLead" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "status" "ScoutLeadStatus" NOT NULL DEFAULT 'NEW',
    "screeningStatus" "ScoutScreeningStatus" NOT NULL DEFAULT 'PENDING',
    "screeningChecks" JSONB,
    "creatorDiscord" TEXT,
    "creatorDiscordUrl" TEXT,
    "creatorContactSourceUrl" TEXT,
    "contactNotes" TEXT,
    "creatorInterestedAt" TIMESTAMP(3),
    "groupChatName" TEXT,
    "groupChatUrl" TEXT,
    "groupChatCreatedAt" TIMESTAMP(3),
    "currentOffer" TEXT,
    "expectedOwnershipPercent" DECIMAL(5,2),
    "evaluationValue" DECIMAL(24,4),
    "evaluationCurrency" "EvaluationCurrency",
    "evaluationBasis" TEXT,
    "liveOpsCadence" "LiveOpsCadence",
    "passReason" "ScoutPassReason",
    "handoffSharedAt" TIMESTAMP(3),
    "notes" TEXT,
    "assignedToId" TEXT,
    "createdById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScoutLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoutEvidence" (
    "id" TEXT NOT NULL,
    "scoutLeadId" TEXT NOT NULL,
    "kind" "ScoutEvidenceKind" NOT NULL,
    "mediaObjectId" TEXT,
    "uploadedById" TEXT,
    "screenshotTakenAt" TIMESTAMP(3) NOT NULL,
    "readableConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "currentConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "consentConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScoutEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScoutLead_gameId_key" ON "ScoutLead"("gameId");

-- CreateIndex
CREATE INDEX "ScoutLead_status_updatedAt_idx" ON "ScoutLead"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "ScoutLead_screeningStatus_updatedAt_idx" ON "ScoutLead"("screeningStatus", "updatedAt");

-- CreateIndex
CREATE INDEX "ScoutLead_assignedToId_status_idx" ON "ScoutLead"("assignedToId", "status");

-- CreateIndex
CREATE INDEX "ScoutEvidence_scoutLeadId_kind_createdAt_idx" ON "ScoutEvidence"("scoutLeadId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "ScoutEvidence_mediaObjectId_idx" ON "ScoutEvidence"("mediaObjectId");

-- AddForeignKey
ALTER TABLE "ScoutLead" ADD CONSTRAINT "ScoutLead_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutLead" ADD CONSTRAINT "ScoutLead_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutLead" ADD CONSTRAINT "ScoutLead_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutEvidence" ADD CONSTRAINT "ScoutEvidence_scoutLeadId_fkey" FOREIGN KEY ("scoutLeadId") REFERENCES "ScoutLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutEvidence" ADD CONSTRAINT "ScoutEvidence_mediaObjectId_fkey" FOREIGN KEY ("mediaObjectId") REFERENCES "MediaObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutEvidence" ADD CONSTRAINT "ScoutEvidence_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ScoutLead" ADD CONSTRAINT "ScoutLead_ownership_range_check" CHECK ("expectedOwnershipPercent" IS NULL OR ("expectedOwnershipPercent" >= 0 AND "expectedOwnershipPercent" <= 50));
ALTER TABLE "ScoutLead" ADD CONSTRAINT "ScoutLead_eval_amount_check" CHECK ("evaluationValue" IS NULL OR "evaluationValue" >= 0);
ALTER TABLE "ScoutLead" ADD CONSTRAINT "ScoutLead_eval_currency_pair_check" CHECK (("evaluationValue" IS NULL) = ("evaluationCurrency" IS NULL));
ALTER TABLE "ScoutLead" ADD CONSTRAINT "ScoutLead_submission_timestamp_check" CHECK ("status" <> 'SUBMITTED' OR ("submittedAt" IS NOT NULL AND "handoffSharedAt" IS NOT NULL));
ALTER TABLE "ScoutEvidence" ADD CONSTRAINT "ScoutEvidence_creator_permission_check" CHECK ("readableConfirmed" AND "currentConfirmed" AND "consentConfirmed");
