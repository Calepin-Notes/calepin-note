/**
 * Contracts of the AI agents features (SPEC §8.7, §9, §10): MCP access
 * tokens managed from the settings, agent activity pulled by the clients
 * and the real-time signals sent over the per-user SSE channel.
 */
import { brand } from "./brand.js";
import type { IsoDateTime, Locale, Uuid } from "./entities.js";

/** `read` tokens only see the read tools of the MCP server. */
export const tokenAbilities = ["read", "read_write"] as const;
export type TokenAbility = (typeof tokenAbilities)[number];

export function isTokenAbility(value: unknown): value is TokenAbility {
  return (
    typeof value === "string" &&
    (tokenAbilities as readonly string[]).includes(value)
  );
}

/** Longest token name (characters), unique per account. */
export const maxTokenNameLength = 100;

/** Prefix of every MCP token secret, so that a leaked token is recognizable. */
export const accessTokenPrefix = "cpn_";

/** A token as listed in the settings: never its secret nor its hash. */
export interface AccessTokenSummary {
  id: number;
  name: string;
  ability: TokenAbility;
  created_at: IsoDateTime;
  last_used_at: IsoDateTime | null;
}

/** Body of `POST /api/tokens`. */
export interface CreateAccessTokenInput {
  name: string;
  ability: TokenAbility;
}

/** Answer of `GET /api/tokens`, most recent first. */
export interface AccessTokensResponse {
  tokens: AccessTokenSummary[];
}

/** Answer of `POST /api/tokens`: the secret is shown this one time only. */
export interface CreatedAccessTokenResponse {
  token: AccessTokenSummary;
  secret: string;
}

/** Error codes of the tokens API (`{ message, code }` bodies). */
export const tokenErrorCodes = {
  /** HTTP 404: missing token, or a token of another account. */
  tokenNotFound: "E_TOKEN_NOT_FOUND",
  /** HTTP 409: the account already has a token with this name. */
  tokenNameTaken: "E_TOKEN_NAME_TAKEN",
  /** HTTP 403: the account holds as many tokens as its plan allows. */
  tokenLimitReached: "E_TOKEN_LIMIT_REACHED",
} as const;
export type TokenErrorCode =
  (typeof tokenErrorCodes)[keyof typeof tokenErrorCodes];

/** Path of the MCP endpoint (Streamable HTTP, stateless). */
export const mcpPath = "/mcp";

/** Name under which the connection command registers the server. */
export const mcpServerName = brand.slug;

/** Address of the MCP endpoint of a server, without a doubled slash. */
export function mcpServerUrl(origin: string): string {
  return `${origin.replace(/\/+$/, "")}${mcpPath}`;
}

/**
 * Claude Code command connecting an agent to the MCP server
 * (SPEC §8.7, §10).
 */
export function mcpConnectCommand(input: {
  origin: string;
  secret: string;
}): string {
  return `claude mcp add --transport http ${mcpServerName} ${mcpServerUrl(input.origin)} --header "Authorization: Bearer ${input.secret}"`;
}

/**
 * Environment variable holding the token for Codex: its CLI reads the bearer
 * token from a variable (`--bearer-token-env-var`), never from the command.
 */
export const mcpTokenEnvVar = `${brand.slug.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_MCP_TOKEN`;

/**
 * Codex commands connecting an agent to the MCP server (SPEC §8.7, §10):
 * export the token, then register the server with `codex mcp add`.
 */
export function mcpConnectCodexCommand(input: {
  origin: string;
  secret: string;
}): string {
  return [
    `export ${mcpTokenEnvVar}="${input.secret}"`,
    `codex mcp add ${mcpServerName} --url ${mcpServerUrl(input.origin)} --bearer-token-env-var ${mcpTokenEnvVar}`,
  ].join("\n");
}

/**
 * JSON configuration for the agents without a ready command: the
 * `mcpServers` entry of an MCP client configuration file, with the token
 * as an HTTP header (SPEC §8.7).
 */
export function mcpConnectConfig(input: {
  origin: string;
  secret: string;
}): string {
  const config = {
    mcpServers: {
      [mcpServerName]: {
        type: "http",
        url: mcpServerUrl(input.origin),
        headers: { Authorization: `Bearer ${input.secret}` },
      },
    },
  };
  return JSON.stringify(config, null, 2);
}

/** Ways of connecting an agent offered once a token is created. */
export const mcpConnectTargets = ["claude_code", "codex", "json"] as const;
export type McpConnectTarget = (typeof mcpConnectTargets)[number];

/** Text to copy for each connection target. */
export function mcpConnectSnippets(input: {
  origin: string;
  secret: string;
}): Record<McpConnectTarget, string> {
  return {
    claude_code: mcpConnectCommand(input),
    codex: mcpConnectCodexCommand(input),
    json: mcpConnectConfig(input),
  };
}

/**
 * Rule to paste into the agent instructions file of a repository
 * (`CLAUDE.md`, `AGENTS.md`…), so that an agent keeps the plans, decisions
 * and research of the project in its notebook rather than in files of the
 * repository (SPEC §8.7, §10). It gives the notebook's id, which the tools
 * take and which stays right when two notebooks share a name or the
 * notebook is renamed; the name is there for the reader. It names tools
 * only, never a template title, which depends on the user's language.
 */
export function agentRulesSnippet(input: {
  notebook: string;
  notebookId: Uuid;
  locale?: Locale;
}): string {
  const notebook = JSON.stringify(input.notebook.trim().replace(/\s+/g, " "));
  const id = `\`${input.notebookId}\``;
  const server = `\`${mcpServerName}\``;
  const lines: Record<Locale, string[]> = {
    en: [
      `## Project notes in ${brand.name}`,
      "",
      `Plans, decisions, research and handoffs of this project are kept in ${brand.name} (MCP server ${server}), not in files of this repository: do not create \`ai-plan.md\`, \`todo.md\` or similar files.`,
      "",
      `- Notebook of this project: ${notebook}, id ${id}. Pass this id as \`notebook\` to \`search_notes\` and \`create_note\`.`,
      "- Before you start a task, call `search_notes` in that notebook for what is already known, then `read_note` on the notes that bear on the task.",
      "- Write a plan, a decision or findings as a note in that notebook. `list_templates` gives the templates and their instructions; `create_note` starts a note from one.",
      "- Tag each note by its kind (plan, decision, research…), reusing the tags `list_tags` returns.",
      "- Keep the note you work from up to date (`read_note`, then `update_note` or `append_to_note`), and set its status with `set_status` when the work is done or blocked.",
    ],
    fr: [
      `## Notes du projet dans ${brand.name}`,
      "",
      `Les plans, décisions, recherches et passations de ce projet sont gardés dans ${brand.name} (serveur MCP ${server}), pas dans des fichiers de ce dépôt : ne crée pas de fichier \`ai-plan.md\`, \`todo.md\` ou semblable.`,
      "",
      `- Carnet de ce projet : ${notebook}, identifiant ${id}. Passe cet identifiant comme \`notebook\` à \`search_notes\` et \`create_note\`.`,
      "- Avant de commencer une tâche, appelle `search_notes` dans ce carnet pour ce qui est déjà connu, puis `read_note` sur les notes qui concernent la tâche.",
      "- Écris un plan, une décision ou des résultats comme une note de ce carnet. `list_templates` donne les modèles et leurs instructions ; `create_note` crée une note à partir d'un modèle.",
      "- Étiquette chaque note selon son type (plan, décision, recherche…), en reprenant les étiquettes que renvoie `list_tags`.",
      "- Tiens à jour la note à partir de laquelle tu travailles (`read_note`, puis `update_note` ou `append_to_note`), et règle son statut avec `set_status` quand le travail est fini ou bloqué.",
    ],
  };
  return lines[input.locale ?? "en"].join("\n");
}

/** Kind of agent action shown in the activity panel (SPEC §5). */
export const agentActions = ["read", "write", "trash"] as const;
export type AgentAction = (typeof agentActions)[number];

/**
 * One MCP tool call, kept 30 days (`agentActivityRetentionDays`). Pulled
 * by the clients like a synced entity, never pushed.
 */
export interface AgentActivity {
  id: Uuid;
  user_id: Uuid;
  sync_seq: number;
  /** `null` once the token is revoked. */
  token_id: number | null;
  /** Name of the token at the time of the call. */
  token_name: string;
  /** MCP tool name (`read_note`, `search_notes`…). */
  tool: string;
  action: AgentAction;
  /** Note the call read or wrote; `null` for calls on no single note. */
  note_id: Uuid | null;
  created_at: IsoDateTime;
}

export const agentActivityRetentionDays = 30;

/**
 * A note blinks in the list this long after an agent read or wrote it
 * (milliseconds).
 */
export const agentBlinkDurationMs = 3000;

/** An agent counts as connected when it called a tool this recently (ms). */
export const agentConnectedWindowMs = 5 * 60 * 1000;

/** Per-user SSE channel of the real-time signals. */
export function userChannel(userId: Uuid): string {
  return `users/${userId}`;
}

/**
 * Messages of the user channel. They carry no note content: the data
 * itself always comes from a sync pull.
 *
 * - `agent_activity`: an agent is reading or writing a note now (blink);
 * - `changed`: the server data changed, pull now instead of waiting;
 *   `origin` is the client tab whose push caused it (`syncClientHeader`),
 *   absent when an agent or an older client wrote;
 * - `account_changed`: the account's color theme or its MCP switch changed,
 *   read them again; `origin` as above. Nothing to pull.
 */
export type RealtimeMessage =
  | {
      type: "agent_activity";
      action: AgentAction;
      note_id: Uuid | null;
      token_name: string;
    }
  | { type: "changed"; origin?: Uuid }
  | { type: "account_changed"; origin?: Uuid };
