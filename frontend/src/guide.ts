// GUIDE.md and GUIDE.en.md are shared by the repository and in-app help. Each topic has a
// short introduction and a two-column Markdown table, rendered as plain text.
export function guideTopics(markdown: string) {
  return markdown
    .replaceAll('\r\n', '\n')
    .split(/^## /m)
    .slice(1)
    .map((section) => {
      const [title, ...lines] = section.trim().split('\n')
      const intro = lines
        .filter((line) => !line.startsWith('|'))
        .join(' ')
        .trim()
      const entries = lines
        .filter((line) => line.startsWith('|'))
        .slice(2)
        .map((line) => {
          const [name, description] = line
            .trim()
            .slice(1, -1)
            .split('|')
            .map((s) => s.trim())
          return { name, description }
        })
      return { title, intro, entries }
    })
}

export function findTopics(topics: ReturnType<typeof guideTopics>, term: string) {
  const query = term.trim().toLowerCase()
  if (!query) return topics
  return topics
    .map((t) =>
      t.title.toLowerCase().includes(query)
        ? t
        : {
            ...t,
            entries: t.entries.filter((e) => (e.name + ' ' + e.description).toLowerCase().includes(query)),
          },
    )
    .filter((t) => t.entries.length)
}
