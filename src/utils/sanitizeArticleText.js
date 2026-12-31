const ENTITY_PATTERN = /&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/i;
const ENTITY_GLOBAL_PATTERN = /&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/gi;
const TAG_PATTERN = /<\/?[a-z][\s\S]*>/i;
const DANGEROUS_BLOCK_PATTERN = /<(script|style|iframe|object|embed|noscript|template|svg|math)\b[\s\S]*?<\/\1>/gi;

function decodeSingleEntity(entity) {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${entity}</body>`, "text/html");
  return doc.body?.textContent ?? entity;
}

function decodeEntities(value) {
  let text = String(value || "");
  if (!ENTITY_PATTERN.test(text) || typeof DOMParser === "undefined") return text;

  for (let i = 0; i < 3 && ENTITY_PATTERN.test(text); i += 1) {
    const decoded = text.replace(ENTITY_GLOBAL_PATTERN, (entity) => decodeSingleEntity(entity));
    if (decoded === text) break;
    text = decoded;
  }
  return text;
}

function stripTags(value, preserveParagraphs = false) {
  let text = String(value || "").replace(DANGEROUS_BLOCK_PATTERN, " ");
  if (preserveParagraphs) {
    text = text.replace(/<\s*(?:br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, "\n\n");
  }
  if (!TAG_PATTERN.test(text)) return text;

  if (typeof DOMParser === "undefined") {
    return text.replace(/<[^>]+>/g, " ");
  }

  const doc = new DOMParser().parseFromString(text, "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,noscript,template,svg,math").forEach((node) => {
    node.remove();
  });
  return doc.body?.textContent || "";
}

export function sanitizeArticleText(value, { maxLength = 0, preserveParagraphs = false } = {}) {
  let text = decodeEntities(value);
  text = stripTags(text, preserveParagraphs);
  text = decodeEntities(text);
  text = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");

  if (preserveParagraphs) {
    text = text
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t\f\v]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } else {
    text = text.replace(/\s+/g, " ").trim();
  }

  if (maxLength > 0 && text.length > maxLength) {
    return `${text.slice(0, maxLength).trimEnd()}...`;
  }
  return text;
}

export function normalizeImageUrl(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("http://")) return `https://${trimmed.slice(7)}`;
  if (trimmed.startsWith("https://")) return trimmed;
  return "";
}

export function normalizeExternalUrl(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or relative URLs for external links
  }
  return "";
}
