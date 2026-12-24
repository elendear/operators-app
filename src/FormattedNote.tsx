import type { JSONContent } from "@tiptap/core";
import { AtSign, Bold as BoldIcon, Link2, Baseline } from "lucide-react";
import { deposits, shiftOperators } from "./data";

export const colors = {
  Default: "var(--ink)",
  Blue: "var(--note-blue)",
  Green: "var(--note-green)",
  Red: "var(--note-red)",
  Purple: "var(--note-purple)",
  Orange: "var(--note-orange)",
};

// Older Tiptap documents store light-theme hex values (or CSSOM rgb).
const legacyColors = new Map([
  ["#0c2bc4", colors.Blue],
  ["rgb(12,43,196)", colors.Blue],
  ["#176739", colors.Green],
  ["rgb(23,103,57)", colors.Green],
  ["#ae343b", colors.Red],
  ["rgb(174,52,59)", colors.Red],
  ["#76379c", colors.Purple],
  ["rgb(118,55,156)", colors.Purple],
  ["#984a06", colors.Orange],
  ["rgb(152,74,6)", colors.Orange],
]);
function noteColor(value?: string) {
  if (!value) return undefined;
  return (
    legacyColors.get(value.toLowerCase().replaceAll(" ", "")) ??
    (Object.values(colors).includes(value) ? value : undefined)
  );
}

export function editableNote(node: JSONContent): JSONContent {
  return {
    ...node,
    content: node.content?.map(editableNote),
    marks: node.marks?.map((mark) =>
      mark.type === "textStyle"
        ? {
            ...mark,
            attrs: { ...mark.attrs, color: noteColor(mark.attrs?.color) },
          }
        : mark,
    ),
  };
}
export const controls = [
  ["Mention operator", AtSign],
  ["Bold", BoldIcon],
  ["Insert link", Link2],
  ["Text color", Baseline],
] as const;
export function webAddress(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return undefined;
  }
}

export const operators = Array.from(
  new Set([
    ...deposits.flatMap((d) => d.comments.map((n) => n.author)),
    ...shiftOperators,
  ]),
).map((name) => ({
  name,
  handle: "@" + name.toLowerCase().replace(/[^a-z0-9]/g, ""),
}));

const handles = new Set(operators.map(({ handle }) => handle));

export function mentionRanges(text: string) {
  const ranges = [];
  for (const match of text.matchAll(
    /(?<![\p{L}\p{N}_.+%-])@[\p{L}\p{N}_-]+/gu,
  )) {
    if (handles.has(match[0].toLowerCase())) {
      ranges.push({ start: match.index, end: match.index + match[0].length });
    }
  }
  return ranges;
}

function highlightBlock(nodes: JSONContent[]) {
  // A single handle can span multiple bold or colored text runs.
  const ranges = mentionRanges(nodes.map((node) => node.text).join(""));
  let offset = 0;
  return nodes.map((node) => {
    const text = node.text ?? "";
    const base = offset;
    offset += text.length;
    const parts = [];
    let cursor = 0;
    for (const { start, end } of ranges) {
      if (end <= base || start >= offset) continue;
      const left = Math.max(0, start - base);
      parts.push(text.slice(cursor, left));
      cursor = Math.min(end - base, text.length);
      parts.push(
        <span key={start} className="operator-mention">
          {text.slice(left, cursor)}
        </span>,
      );
    }
    return { ...node, text: [...parts, text.slice(cursor)] };
  });
}

export function FormattedNote({ doc }: { doc: JSONContent }) {
  return (
    <div className="note-body">
      {doc.content?.map((block, i) => (
        <p key={i}>
          {highlightBlock(block.content ?? []).map((node, j) => {
            const marks = node.marks ?? [];
            const href = webAddress(
              marks.find((m) => m.type === "link")?.attrs?.href,
            );
            const color = noteColor(
              marks.find((m) => m.type === "textStyle")?.attrs?.color,
            );
            const text = marks.some((m) => m.type === "bold") ? (
              <strong>{node.text}</strong>
            ) : (
              node.text
            );
            return (
              <span key={j} style={{ color }}>
                {href ? (
                  <a
                    style={{ color }}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {text}
                  </a>
                ) : (
                  text
                )}
              </span>
            );
          })}
        </p>
      ))}
    </div>
  );
}
