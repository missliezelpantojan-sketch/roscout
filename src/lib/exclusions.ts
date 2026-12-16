export type ExclusionDecision = "QUALIFIED" | "EXCLUDED" | "NEEDS_REVIEW" | "INSUFFICIENT_DATA";

type Rule = { label: string; pattern: RegExp; titleOnly?: boolean; uncertain?: boolean };

const blockingRules: Rule[] = [
  { label: "Sexual or adult content", pattern: /(?:\b18\+(?=\W|$)|\b(?:nsfw|adult only|sexual|dating simulator|sex simulator)\b)/i },
  { label: "Brainrot theme", pattern: /\b(brain ?rot|skibidi|sigma toilet|toilet meme)\b/i },
  { label: "Labubu-related theme", pattern: /\blabubu\b/i },
  { label: "The Hood-related title", pattern: /\b(the hood|hood mod|hood rp|hood games?)\b/i },
  { label: "Roleplay title/category", pattern: /\b(role ?play|roleplay|rp simulator)\b/i, titleOnly: true },
  { label: "Modded game claim", pattern: /\b(modded|mod menu|modded version)\b/i, titleOnly: true },
  { label: "Clone or copy title", pattern: /\b(unofficial clone|copy of|clone of)\b/i, titleOnly: true }
];

const uncertainRules: Rule[] = [
  { label: "Possible roleplay content", pattern: /\b(role ?play|roleplay|rp server|living your life)\b/i, uncertain: true },
  { label: "Possible modded content", pattern: /\b(modified|modded|mod menu)\b/i, uncertain: true },
  { label: "Possible excluded-theme clone", pattern: /\b(copy|clone|inspired by)\b/i, uncertain: true }
];

export function classifyGame(input: { title?: string | null; description?: string | null; category?: string | null; currentCcu?: number | null }) {
  const title = input.title?.trim() ?? "";
  const body = `${title}\n${input.description ?? ""}\n${input.category ?? ""}`;
  if (!title) return { decision: "INSUFFICIENT_DATA" as const, reason: "Original title is unavailable.", ruleLabel: null };

  for (const rule of blockingRules) {
    const source = rule.titleOnly ? title : body;
    if (rule.pattern.test(source)) return { decision: "EXCLUDED" as const, reason: rule.label, ruleLabel: rule.label };
  }
  for (const rule of uncertainRules) {
    if (rule.pattern.test(body)) return { decision: "NEEDS_REVIEW" as const, reason: rule.label, ruleLabel: rule.label };
  }
  if (input.currentCcu == null) return { decision: "INSUFFICIENT_DATA" as const, reason: "Current concurrent player count has not been verified.", ruleLabel: null };
  return { decision: "QUALIFIED" as const, reason: "No active exclusion rule matched; verified public statistics are available.", ruleLabel: null };
}
