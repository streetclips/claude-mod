import type { Register } from 'claude-code'

import { configureKeepWarm, keepWarmRequest, keepWarmTurnComplete, keepWarmTurnStart } from './keep-warm'
import { renderMarkdown } from './markdown'
import { narrateTurn, noteTool, noteTurn, registerNarrator, startNarrator } from './narrator'
import { PALETTE } from './palette'
import { noteStepEffort, registerQuickSwitches } from './quick-switches'
import { countTool, registerTurnStats, startTurnStats } from './turn-stats'

export const register: Register = (on, options) => {
  registerTurnStats(on, options)
  registerNarrator(on, options)
  registerQuickSwitches(on, options)
  configureKeepWarm(options)

  on('session.start', async ($, e, next) => {
    await startNarrator($)
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    keepWarmTurnStart(e)
    await startTurnStats($)
    noteTurn(e)
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    await keepWarmRequest($, e)
    await noteStepEffort($, e)
    return yield* next(e)
  }).catch(async function* ($, e, next) {
    return yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await keepWarmTurnComplete($, e)
    await narrateTurn($, e)
    return result
  })

  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    countTool(e, result)
    await noteTool($, e, result)
    return result
  }).catch(($, e, next) => next(e))

  // Your prompts: padded box in the prompt colour
  on('ui.render', { component: 'UserMessage' }, ($, e, next) => {
    // skip task notifications and messages from other agents; style everything you sent (live or resumed)
    if (e.props.task || e.props.from) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box backgroundColor={PALETTE.currentLine} paddingX={2} paddingY={1} marginTop={1}>
        <Text>{e.props.text}</Text>
      </Box>
    )
  })

  // Claude's replies: padded box in the reply colour, markdown in the theme colours
  on('ui.render', { component: 'AssistantMessage' }, ($, e) => {
    const t = $.ui.resolve(e)
    const { Box } = t
    return (
      <Box backgroundColor={PALETTE.replyBackground} paddingX={2} paddingY={1} marginTop={1}>
        {renderMarkdown(e.props.text, t)}
      </Box>
    )
  })
}
