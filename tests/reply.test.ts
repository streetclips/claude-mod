import { test, expect } from 'claude-code/testing'

test('reply renders with custom markdown', async ($, on) => {
  on('ui.render', { component: 'AssistantMessage' }, () => null as any)
  const tree = await $.ui.render({
    surface: 'terminal', component: 'AssistantMessage', requestId: 'm1',
    props: { text: '### Head\n\nUse `foo()` and **bold**.\n\n- item', isFirstOfReply: true },
  } as any)
  expect(JSON.stringify(tree)).toContain('#50fa7b')
})

test('longer fence keeps inner fences and closes before the next block', async ($, on) => {
  on('ui.render', { component: 'AssistantMessage' }, () => null as any)
  const tree = await $.ui.render({
    surface: 'terminal', component: 'AssistantMessage', requestId: 'm2',
    props: { text: '````markdown\nA\n```php\nx\n```\n````\n\n**Two**', isFirstOfReply: true },
  } as any)
  const json = JSON.stringify(tree)
  expect(json).toContain('```php')
  expect(json).not.toContain('**Two**')
})

test('blank lines inside a fence reach the code element as a space, so they keep their row', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'm-blank',
    viewport: { columns: 100, rows: 40 },
    props: { text: 'Intro\n\n```\nA\n\nB\n\n\nC\n```\n\nOutro', isFirstOfReply: true },
  } as any)
  const code = await ui.find({ type: 'Code' })
  expect(code?.props.source).toBe('A\n \nB\n \n \nC')
  await ui.unmount()
})

test('a details shows its summary and its body, with nothing to press', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'm3',
    viewport: { columns: 100, rows: 40 },
    props: { text: 'Intro\n<details>\n<summary>More</summary>\nNested **body**\n</details>', isFirstOfReply: true },
  } as any)
  expect((await ui.find({ type: 'Text', text: /More/ }))?.props.bold).toBe(true)
  expect(await ui.find({ type: 'Text', text: /Nested/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /<\/?(details|summary)|[▸▾]/ })).toBeFalsy()
  expect(await ui.find({ type: 'Button' })).toBeFalsy()
  await ui.unmount()
})

test('details with attributes, capitals, inline tags or inside a list still show their summary and body', async ($) => {
  const cases: [string, string][] = [
    ['attributes', '<details open>\n<summary>More</summary>\nNested body\n</details>'],
    ['capitals', '<DETAILS>\n<SUMMARY>More</SUMMARY>\nNested body\n</DETAILS>'],
    ['inline open', 'Intro <details>\n<summary>More</summary>\nNested body\n</details>'],
    ['text after the close', '<details>\n<summary>More</summary>\nNested body\n</details> After'],
    ['inside a list item', '1. Item\n   <details>\n   <summary>More</summary>\n   Nested body\n   </details>'],
    ['summary with attributes', '<details>\n<summary class="x">More</summary>\nNested body\n</details>'],
    ['all on one line', '<details><summary>More</summary>Nested body</details>'],
    ['carriage returns', 'Intro\r\n<details>\r\n<summary>More</summary>\r\nNested body\r\n</details>'],
  ]
  for (const [name, text] of cases) {
    const ui = await $.ui.mount({
      plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: `details-${name}`,
      viewport: { columns: 100, rows: 40 },
      props: { text, isFirstOfReply: true },
    } as any)
    expect(await ui.find({ type: 'Text', text: /<\/?(details|summary)/i })).toBeFalsy()
    expect((await ui.find({ type: 'Text', text: /More/ }))?.props.bold).toBe(true)
    expect(await ui.find({ type: 'Text', text: /Nested body/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('a details inside another shows both summaries and the body', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'nested-details',
    viewport: { columns: 100, rows: 40 },
    props: {
      text: '<details>\n<summary>Outer</summary>\n\n<details>\n<summary>Inner</summary>\nNested body\n</details>\n\n</details>',
      isFirstOfReply: true,
    },
  } as any)
  expect((await ui.find({ type: 'Text', text: /Outer/ }))?.props.bold).toBe(true)
  expect((await ui.find({ type: 'Text', text: /Inner/ }))?.props.bold).toBe(true)
  expect(await ui.find({ type: 'Text', text: /Nested body/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /<\/?(details|summary)/ })).toBeFalsy()
  await ui.unmount()
})

test('blank lines inside a details keep its paragraphs apart and stay in its code', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'blank-details',
    viewport: { columns: 100, rows: 40 },
    props: {
      text: '<details>\n<summary>More</summary>\n\nFirst.\n\nSecond.\n\n```\nA\n\nB\n```\n\n</details>',
      isFirstOfReply: true,
    },
  } as any)
  expect(await ui.find({ type: 'Text', text: /^First\.$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^Second\.$/ })).toBeTruthy()
  expect((await ui.find({ type: 'Code' }))?.props.source).toBe('A\n \nB')
  await ui.unmount()
})

test('a details tag mid-sentence stays text, alone or between backticks', async ($) => {
  for (const text of [
    'Un <details> aquí en medio no es un bloque.',
    'así que `<details>` dentro de una frase se convertía en un bloque.',
    'así que `` `<details>` `` dentro de una frase se convertía en un bloque.',
  ]) {
    const ui = await $.ui.mount({
      plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: `mid-${text.length}`,
      viewport: { columns: 100, rows: 40 },
      props: { text, isFirstOfReply: true },
    } as any)
    expect(await ui.find({ type: 'Text', text: /^Details$/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: /<details>/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('a details tag inside an inline code span stays text', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'inline-code-details',
    viewport: { columns: 100, rows: 40 },
    props: {
      text: 'Si los `<details>` siguen saliendo sin caja, reinicia.\n\n<details>\n<summary>More</summary>\nNested body\n</details>',
      isFirstOfReply: true,
    },
  } as any)
  expect((await ui.findAll({ type: 'Text', text: /<details>/ })).length).toBeGreaterThan(0)
  expect(await ui.find({ type: 'Text', text: /<\/details>|<summary>/ })).toBeFalsy()
  expect((await ui.find({ type: 'Text', text: /More/ }))?.props.bold).toBe(true)
  expect(await ui.find({ type: 'Text', text: /Nested body/ })).toBeTruthy()
  await ui.unmount()
})

test('details tags inside a fenced code block are left as code', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'fenced-details',
    viewport: { columns: 100, rows: 40 },
    props: { text: '```html\n<details>\n<summary>More</summary>\n</details>\n```', isFirstOfReply: true },
  } as any)
  expect(await ui.find({ type: 'Code', text: /<details>/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /More/ })).toBeFalsy()
  await ui.unmount()
})

test('code and tables indented under a list item nest under it, and summary html becomes markdown', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'm4',
    viewport: { columns: 100, rows: 40 },
    props: {
      text: '<details>\n<summary><b>Palette</b></summary>\n\n1. Code:\n   ```bash\n   claude --plugin-dir .\n   ```\n2. Table:\n   | A | B |\n   |---|---|\n   | x | y |\n</details>',
      isFirstOfReply: true,
    },
  } as any)
  expect(await ui.find({ type: 'Text', text: /<b>/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /```/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /\|---/ })).toBeFalsy()
  await ui.unmount()
})

test('a link to a file shows its path after the label, unless the label is the path', async ($) => {
  const cases: [string, string][] = [
    ['See [readme](README.md#L3).', 'See readme (README.md#L3).'],
    ['See [markdown.tsx](hooks/markdown.tsx) now.', 'See markdown.tsx (hooks/markdown.tsx) now.'],
    ['- In [the palette](hooks/palette.ts)', '•In the palette (hooks/palette.ts)'],
    ['# About [readme](README.md)', 'About readme (README.md)'],
    ['See [src/a.ts](src/a.ts).', 'See src/a.ts.'],
    ['See [`src/a.ts`](src/a.ts).', 'See `src/a.ts`.'],
    ['See [src/a.ts:3](src/a.ts#L3).', 'See src/a.ts:3.'],
    ['See [src/a.ts:3-13](src/a.ts#L3-L13).', 'See src/a.ts:3-13.'],
    ['See [above](#usage).', 'See above.'],
    ['See [docs](https://example.com/docs).', 'See docs.'],
  ]
  const textOf = (node: any): string => typeof node === 'string' ? node : (node?.children ?? []).map(textOf).join('')
  for (const [text, shown] of cases) {
    const ui = await $.ui.mount({
      plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: `link-${text}`,
      viewport: { columns: 100, rows: 40 },
      props: { text, isFirstOfReply: true },
    } as any)
    expect(textOf(await ui.drawn())).toBe(shown)
    await ui.unmount()
  }
})

test('a path in a reply stays text, with no button or link, and a web link stays a link', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'alejandrocantero-claude-mod', surface: 'terminal', component: 'AssistantMessage', requestId: 'paths',
    viewport: { columns: 100, rows: 40 },
    props: {
      text: '# In `README.md`\n\nSee hooks/markdown.tsx:12, `README.md:3` and [docs](https://example.com/docs).\n\n- At `hooks/register.tsx`',
      isFirstOfReply: true,
    },
  } as any)
  expect(await ui.find({ type: 'Button' })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /See hooks\/markdown\.tsx:12, / })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^README\.md:3$/ })).toBeTruthy()
  const links = await ui.findAll({ type: 'Link' })
  expect(links.map(link => link.props.href)).toEqual(['https://example.com/docs'])
  await ui.unmount()
})
