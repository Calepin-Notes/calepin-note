import { type SchemaRules, type TableRules } from '@adonisjs/lucid/types/schema_generator'

/**
 * Columns shared by every synced table (SPEC §5). `updated_at` is the time
 * of the change on the device that made it (docs/sync-protocol.md): the
 * server sets it explicitly, so Lucid must not overwrite it on update.
 */
const syncedTable: TableRules = {
  columns: {
    sync_seq: { tsType: 'number', decorators: [{ name: '@column' }] },
    updated_at: {
      tsType: 'DateTime',
      decorators: [{ name: '@column.dateTime', args: { autoCreate: true } }],
    },
  },
}

/**
 * Overrides for the generated database/schema.ts. Keep column types precise:
 * no `any` leaks into models.
 */
export default {
  tables: {
    users: {
      columns: {
        locale: {
          tsType: 'Locale',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['Locale'] }],
        },
        plan: {
          tsType: 'Plan',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['Plan'] }],
        },
        theme: {
          tsType: 'ThemeFamily',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['ThemeFamily'] }],
        },
        assistant_settings: {
          tsType: 'AssistantAccountSettings',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['AssistantAccountSettings'] }],
        },
        recovery_codes: {
          tsType: 'string[]',
          decorators: [{ name: '@column', args: { serializeAs: null } }],
        },
        totp_secret: {
          tsType: 'string',
          decorators: [{ name: '@column', args: { serializeAs: null } }],
        },
        totp_last_step: {
          tsType: 'number',
          decorators: [{ name: '@column', args: { serializeAs: null } }],
        },
        storage_used_bytes: { tsType: 'number', decorators: [{ name: '@column' }] },
      },
    },
    user_tokens: {
      columns: {
        type: {
          tsType: 'UserTokenType',
          decorators: [{ name: '@column' }],
          imports: [{ source: '#constants/user_tokens', typeImports: ['UserTokenType'] }],
        },
      },
    },
    notebooks: syncedTable,
    notes: {
      columns: {
        ...syncedTable.columns,
        status: {
          tsType: 'NoteStatus',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['NoteStatus'] }],
        },
      },
    },
    attachments: {
      columns: {
        ...syncedTable.columns,
        mime_type: {
          tsType: 'AttachmentMimeType',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['AttachmentMimeType'] }],
        },
      },
    },
    shared_notes: syncedTable,
    tags: syncedTable,
    note_tags: syncedTable,
    templates: syncedTable,
    assistant_prompts: syncedTable,
    note_revisions: {
      columns: {
        author_kind: {
          tsType: 'RevisionAuthorKind',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['RevisionAuthorKind'] }],
        },
      },
    },
    agent_activity: {
      columns: {
        sync_seq: { tsType: 'number', decorators: [{ name: '@column' }] },
        action: {
          tsType: 'AgentAction',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['AgentAction'] }],
        },
        created_at: {
          tsType: 'DateTime',
          decorators: [{ name: '@column.dateTime', args: { autoCreate: true } }],
        },
      },
    },
    sync_mutations: {
      columns: {
        result: {
          tsType: 'SyncMutationResult',
          decorators: [{ name: '@column' }],
          imports: [{ source: '@calepin/shared', typeImports: ['SyncMutationResult'] }],
        },
      },
    },
  },
} satisfies SchemaRules
