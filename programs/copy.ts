// The copy of our boards for the night, because GitHub keeps nothing of a deleted board. It leaves locked, and only Pave can open it.
import { writeFileSync } from 'node:fs'
import type { GitHub } from './github.ts'
import { lock, paveKey } from './news.ts'
import type { SeenBoard } from './seen.ts'

export type Card = { kind: string, id?: string, repository?: string, number?: number, title: string, text?: string, archived: boolean, values: Record<string, unknown> }
export type BoardCopy = { number: number, title: string, about: string, readme: string, public: boolean, closed: boolean, fields: unknown[], views: unknown[], cards: Card[] }

/** The first run after midnight makes it. Times are UTC. */
export const isFirstToday = (before: string | undefined, now: Date): boolean => !before || before.slice(0, 10) < now.toISOString().slice(0, 10)

export async function copyBoards(github: GitHub, boards: SeenBoard[]): Promise<BoardCopy[]> {
  const copies: BoardCopy[] = []
  for (const { node } of boards) {
    let copy: BoardCopy | undefined
    for (let after: string | null = null; ;) {
      const answer: any = await github.graph(`query BoardCopy($board: ID!, $after: String) { node(id: $board) { ... on ProjectV2 {
        number title shortDescription readme public closed
        fields(first: 50) { nodes { ... on ProjectV2FieldCommon { name dataType } ... on ProjectV2SingleSelectField { options { name color description } } } }
        views(first: 50) { nodes { name layout filter } }
        items(first: 50, after: $after) { pageInfo { hasNextPage endCursor } nodes {
          type isArchived
          content { ... on Issue { id number title repository { name } } ... on PullRequest { id number title repository { name } } ... on DraftIssue { title body } }
          fieldValues(first: 30) { nodes {
            ... on ProjectV2ItemFieldSingleSelectValue { value: name field { ...Name } }
            ... on ProjectV2ItemFieldTextValue { value: text field { ...Name } }
            ... on ProjectV2ItemFieldNumberValue { figure: number field { ...Name } }
            ... on ProjectV2ItemFieldDateValue { day: date field { ...Name } }
            ... on ProjectV2ItemFieldIterationValue { value: title field { ...Name } }
          } }
        } }
      } } } fragment Name on ProjectV2FieldCommon { name }`, { board: node, after })
      const board = answer.node
      if (!board) throw new Error('GitHub does not show a board that was there a moment ago.')
      copy ??= { number: board.number, title: board.title, about: board.shortDescription ?? '', readme: board.readme ?? '', public: board.public, closed: board.closed, fields: board.fields.nodes, views: board.views.nodes, cards: [] }
      copy.cards.push(...board.items.nodes.map(card))
      if (!board.items.pageInfo.hasNextPage) break
      after = board.items.pageInfo.endCursor
    }
    copies.push(copy)
  }
  return copies
}

function card({ type, isArchived, content, fieldValues }: any): Card {
  const values = Object.fromEntries(fieldValues.nodes.filter((one: any) => one.field).map((one: any) => [one.field.name, one.value ?? one.figure ?? one.day]))
  // An issue in a private repository shows only that there is one. Our App may not read it.
  return { kind: type, title: content?.title ?? '', archived: isArchived, values, ...(content?.id ? { id: content.id, number: content.number, repository: content.repository.name } : {}), ...(content?.body ? { text: content.body } : {}) }
}

/** Says what it did, in a line for everybody. */
export async function writeCopy(folder: string, file: string, github: GitHub, boards: SeenBoard[]): Promise<string> {
  const key = paveKey(folder)
  if (!key) return 'No copy of the boards tonight: there is no key of Pave in settings/pave.pub to lock it with, and not all of it is public.'
  const copies = await copyBoards(github, boards)
  writeFileSync(file, lock(JSON.stringify({ at: new Date().toISOString(), boards: copies }), key, 'company-org/copy'))
  return `Copied ${copies.length} boards with ${copies.reduce((sum, board) => sum + board.cards.length, 0)} cards, and locked the copy for Pave.`
}
