import type { CommandInfo } from "../types";

export const BUILTIN_COMMANDS: CommandInfo[] = [
  { name: "new", description: "Iniciar uma nova sessão nesta pasta", source: "builtin" },
  { name: "resume", description: "Abrir uma sessão salva desta pasta", source: "builtin" },
  { name: "model", description: "Trocar o modelo da sessão", source: "builtin" },
  { name: "thinking", description: "Ajustar o nível de raciocínio", source: "builtin" },
  { name: "compact", description: "Compactar o contexto (opcional: instruções)", source: "builtin" },
  { name: "name", description: "Renomear a sessão: /name <nome>", source: "builtin" },
  { name: "abort", description: "Interromper a execução atual", source: "builtin" },
];

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

export const THINKING_DESCRIPTIONS: Record<string, string> = {
  off: "sem raciocínio",
  minimal: "quase nenhum",
  low: "rápido",
  medium: "equilibrado",
  high: "mais raciocínio",
  xhigh: "raciocínio estendido",
  max: "máximo suportado",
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
