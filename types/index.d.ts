export type FileChange = { added: number; removed: number }
export type TurnStats = {
  inputTokens: number
  outputTokens: number
  endedAt: number
  contextDelta: number | null
  tools: number
  files: Record<string, FileChange>
}

declare module 'claude-code' {
  interface PluginState {
    'alejandrocantero-claude-mod': {
      narratorEnabled: boolean
      seenEffort: Record<string, string>
      quickTick: number
      turns: Record<string, TurnStats>
    }
  }
}
