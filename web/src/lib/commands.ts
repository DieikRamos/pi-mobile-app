import type { CommandInfo } from "../types";

export const BUILTIN_COMMANDS: CommandInfo[] = [
  { name: "new", description: "Start a new session in this folder", source: "builtin" },
  { name: "resume", description: "Open a saved session from this folder", source: "builtin" },
  { name: "model", description: "Change the session model", source: "builtin" },
  { name: "thinking", description: "Adjust the thinking level", source: "builtin" },
  { name: "compact", description: "Compact the context (optional: instructions)", source: "builtin" },
  { name: "name", description: "Rename the session: /name <name>", source: "builtin" },
  { name: "abort", description: "Abort the current run", source: "builtin" },
];

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

export const THINKING_DESCRIPTIONS: Record<string, string> = {
  off: "no thinking",
  minimal: "barely any",
  low: "fast",
  medium: "balanced",
  high: "more thinking",
  xhigh: "extended thinking",
  max: "maximum supported",
};

export function mergeCommands(...lists: CommandInfo[][]): CommandInfo[] {
  const seen = new Set<string>();
  const merged: CommandInfo[] = [];
  for (const list of lists) {
    for (const command of list || []) {
      if (!command?.name || seen.has(command.name)) continue;
      seen.add(command.name);
      merged.push(command);
    }
  }
  return merged;
}
