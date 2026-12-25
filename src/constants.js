export const APP_NAME = "Samaya Patrika";
export const LANGUAGE_STORAGE_KEY = "samaya-patrika-language";
export const LANGUAGE_CHANGE_EVENT = "samaya-language-change";

export function getReaderLanguage() {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === "kn" ? "kn" : "en";
  } catch {
    return "en";
  }
}

export function setReaderLanguage(language) {
  const next = language === "kn" ? "kn" : "en";
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
    // Storage can be unavailable in strict privacy modes.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGE_EVENT, { detail: { language: next } }));
  }
  return next;
}

export const CATEGORIES = [
  { label: "Top Stories",    value: "top" },
  { label: "Breaking",       value: "breaking" },
  { label: "Politics",       value: "Politics" },
  { label: "World",          value: "World" },
  { label: "Technology",     value: "Technology" },
  { label: "Business",       value: "Business" },
  { label: "Sports",         value: "Sports" },
  { label: "Health",         value: "Health" },
  { label: "Entertainment",  value: "Entertainment" },
  { label: "Education",      value: "Education" },
  { label: "Karnataka",      value: "Local Karnataka News" },
  { label: "Udupi",          value: "Local Udupi News" },
  { label: "Mangaluru",      value: "Local Mangalore News" },
];
