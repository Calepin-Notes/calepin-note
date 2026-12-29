import type { Locale } from '@calepin/shared'
import type { PastelToken } from '@calepin/shared/brand'
import type { NotebookIcon } from '@/helpers/notebook_icons'
import { starterContentEn } from './starter_en'
import { starterContentFr } from './starter_fr'

/**
 * Starter notebooks, tags, templates and notes offered by the first-launch
 * assistant (SPEC §8.6, §8.9). Plain data, written by us, one copy per
 * interface language. The templates themselves live in the gallery
 * (`templates_catalog/catalog.ts`): a pack only names them by key, and says
 * in which of its notebooks their notes go.
 *
 * `key`s are the same in every language and never change: the identifier
 * of what is created derives from them (see `helpers/starter_plan.ts`).
 * Two tokens are replaced when the content is created: `%YEAR%` (the
 * current year) and `%PROJECT%` (the notebook name typed for the
 * project-based structure).
 */
export const starterStructureIds = ['product', 'learning', 'journal', 'agent-project'] as const
export type StarterStructureId = (typeof starterStructureIds)[number]

/** The example of working with an agent (step 4), created apart from the structures. */
export const agentPlanningId = 'agent-planning' as const
export type StarterPackId = StarterStructureId | typeof agentPlanningId

export interface StarterNotebook {
  key: string
  name: string
  icon?: NotebookIcon
  children?: readonly StarterNotebook[]
}

export interface StarterTag {
  key: string
  name: string
  color: PastelToken
}

/** A gallery template that comes with a pack. */
export interface StarterTemplateRef {
  /** Key of the gallery entry. */
  key: string
  /** Path of notebook keys of the same pack (`product/bugs`) its notes go to; `null`: the current notebook. */
  notebook: string | null
}

export interface StarterNote {
  key: string
  title: string
  body: string
  /** Key of a notebook of the same pack; `null`: the default notebook. */
  notebook: string | null
  /** Keys of tags of the same pack. */
  tags: readonly string[]
}

export interface StarterPack {
  id: StarterPackId
  notebooks: readonly StarterNotebook[]
  tags: readonly StarterTag[]
  templates: readonly StarterTemplateRef[]
  notes: readonly StarterNote[]
}

export interface StarterContent {
  /** Notebook name proposed for the project-based structure. */
  defaultProjectName: string
  /** Name of the MCP token the agent step creates. */
  agentTokenName: string
  packs: Record<StarterPackId, StarterPack>
}

/** The structure whose root notebook is named by the user. */
export const projectStructureId: StarterStructureId = 'agent-project'

export const starterContent: Record<Locale, StarterContent> = {
  en: starterContentEn,
  fr: starterContentFr,
}
