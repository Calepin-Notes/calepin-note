import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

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
        recovery_codes: {
          tsType: 'string[]',
          decorators: [{ name: '@column', args: { serializeAs: null } }],
        },
        totp_secret: {
          tsType: 'string',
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
  },
} satisfies SchemaRules
