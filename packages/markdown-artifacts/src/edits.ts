function countOccurrences(content: string, text: string) {
  let count = 0
  let index = content.indexOf(text)
  while (index !== -1) {
    count += 1
    index = content.indexOf(text, index + text.length)
  }
  return count
}

export function applyArtifactEdits(
  content: string,
  edits: Array<{ oldText: string; newText: string }>,
  artifactId: string,
) {
  if (edits.length === 0) {
    throw new Error('Artifact edit input is invalid. edits must contain at least one replacement.')
  }
  const matches = edits.map((edit, index) => {
    if (edit.oldText.length === 0) {
      throw new Error(
        edits.length === 1
          ? `oldText must not be empty in ${artifactId}.`
          : `edits[${index}].oldText must not be empty in ${artifactId}.`,
      )
    }
    const matchIndex = content.indexOf(edit.oldText)
    if (matchIndex === -1) {
      throw new Error(
        edits.length === 1
          ? `Could not find the exact text in ${artifactId}. The old text must match exactly including all whitespace and newlines.`
          : `Could not find edits[${index}] in ${artifactId}. The oldText must match exactly including all whitespace and newlines.`,
      )
    }
    const occurrences = countOccurrences(content, edit.oldText)
    if (occurrences > 1) {
      throw new Error(
        edits.length === 1
          ? `Found ${occurrences} occurrences of the text in ${artifactId}. The text must be unique. Please provide more context to make it unique.`
          : `Found ${occurrences} occurrences of edits[${index}] in ${artifactId}. Each oldText must be unique. Please provide more context to make it unique.`,
      )
    }
    return { index, matchIndex, matchLength: edit.oldText.length, newText: edit.newText }
  })

  matches.sort((a, b) => a.matchIndex - b.matchIndex)
  for (let index = 1; index < matches.length; index += 1) {
    const previous = matches[index - 1]
    const current = matches[index]
    if (!(previous && current)) continue
    if (previous.matchIndex + previous.matchLength > current.matchIndex) {
      throw new Error(
        `edits[${previous.index}] and edits[${current.index}] overlap in ${artifactId}. Merge them into one edit or target disjoint regions.`,
      )
    }
  }

  let nextContent = content
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const match = matches[index]
    if (!match) continue
    nextContent = `${nextContent.slice(0, match.matchIndex)}${match.newText}${nextContent.slice(
      match.matchIndex + match.matchLength,
    )}`
  }
  if (nextContent === content) {
    throw new Error(
      edits.length === 1
        ? `No changes made to ${artifactId}. The replacement produced identical content.`
        : `No changes made to ${artifactId}. The replacements produced identical content.`,
    )
  }
  return nextContent
}
