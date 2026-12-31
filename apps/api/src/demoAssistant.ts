import { createProposal, findTemplate, type MaterialId, type StatedSize, templates, type Unit } from "@cad-ai/parts";
import type { Assistant, ChatMessage } from "./assistant";

const templateWords: Record<string, RegExp> = {
  "wall-shelf": /\b(shelf|shelves|ledge|tray)\b/i,
  "l-bracket": /\b(bracket|angle|corner)\b/i,
};

const materialWords: [MaterialId, RegExp][] = [
  ["stainless-steel", /\bstainless\b/i],
  ["aluminium", /\balumini?um\b/i],
  ["mild-steel", /\b(mild|plain)\s+steel\b/i],
];

const sizeWords: Record<string, string> = {
  widthMm: "wide|width|long",
  depthMm: "deep|depth",
  backMm: "back(?:\\s+height)?",
  lipMm: "lip|front\\s+edge",
  uprightMm: "tall|high|height|upright",
  baseMm: "base|deep|depth|flat\\s+side",
  thicknessMm: "thick|thickness",
  innerRadiusMm: "radius",
  holeDiameterMm: "holes?|screws?",
  holeInsetMm: "inset",
};

const amount = `(\\d+(?:\\.\\d+)?)\\s*(mm|cm|m|inches|inch|in|")(?![a-z])`;

const toUnit = (text: string): Unit => {
  const unit = text.toLowerCase();
  if (unit === "mm" || unit === "cm" || unit === "m") return unit;
  return "in";
};

function readSize(text: string, key: string): StatedSize | null {
  const words = sizeWords[key];
  if (!words) return null;
  const found =
    new RegExp(`(?<!about\\s|around\\s|roughly\\s|[\\d.])${amount}\\s*(?:${words})\\b`, "i").exec(text) ??
    new RegExp(`\\b(?:${words})\\s*(?:is|of|:|=)?\\s*${amount}(?!\\s*(?:wide|deep|tall|high|thick|long)\\b)`, "i").exec(text);
  const value = found?.[1];
  const unit = found?.[2];
  return value && unit ? { key, value: Number(value), unit: toUnit(unit) } : null;
}

const lastMatch = <T>(messages: ChatMessage[], read: (text: string) => T | null | undefined) =>
  messages.reduceRight<T | null>((found, message) => found ?? read(message.content) ?? null, null);

export const demoAssistant: Assistant = async function* ({ messages, current }) {
  const said = messages.filter((message) => message.role === "user");
  const templateId =
    lastMatch(said, (text) => Object.keys(templateWords).find((id) => templateWords[id]?.test(text))) ??
    current?.templateId;
  const template = templateId ? findTemplate(templateId) : undefined;
  if (!template) {
    const names = templates.map((item) => item.name.toLowerCase()).join(" or a ");
    yield { event: "delta", data: { text: `I can only make a ${names} for now. Which one is closer to what you need?` } };
    return;
  }

  const latest = said.slice(-1);
  const kept = current?.templateId === template.id ? current : null;
  const sizes = Object.keys(template.fields).flatMap((key): StatedSize[] => {
    const stated = lastMatch(kept ? latest : said, (text) => readSize(text, key));
    if (stated) return [stated];
    const value = kept?.params[key];
    return value === undefined ? [] : [{ key, value, unit: "mm" }];
  });
  const material =
    lastMatch(said, (text) => materialWords.find(([, pattern]) => pattern.test(text))?.[0]) ?? kept?.material ?? null;
  const proposal = createProposal(template.id, material, sizes);
  if (!proposal) return;

  const asked = proposal.missing.slice(0, 3).map((key) => template.fields[key]?.label.toLowerCase());
  const text = asked.length
    ? `A ${template.name.toLowerCase()} fits. I still need: ${asked.join(", ")}. You can type them here with a unit, or fill in the form.`
    : `A ${template.name.toLowerCase()} fits, and I have every size. Check the form and confirm.`;
  yield { event: "delta", data: { text } };
  yield { event: "part_proposal", data: proposal };
};
