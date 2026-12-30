import pluginVue from 'eslint-plugin-vue'
import vueI18n from '@intlify/eslint-plugin-vue-i18n'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

export default defineConfigWithVueTs(
  { ignores: ['dist/**', 'playwright-report/**', 'test-results/**', 'src/styles/brand.generated.css'] },
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.strict,
  ...vueI18n.configs.recommended,
  {
    settings: {
      'vue-i18n': {
        localeDir: {
          pattern: './src/locales/*/*.json',
          localeKey: 'path',
          localePattern: /^.*\/(?<locale>[A-Za-z0-9-_]+)\/[A-Za-z0-9-_]+\.json$/,
        },
        messageSyntaxVersion: '^11.0.0',
      },
    },
    rules: {
      /**
       * Every visible string goes through t() (SPEC §2).
       */
      '@intlify/vue-i18n/no-raw-text': ['error', { ignorePattern: '^[-#:()&*+=/|.,…]+$' }],
      '@intlify/vue-i18n/no-missing-keys': 'error',
      '@intlify/vue-i18n/no-dynamic-keys': 'off',
      '@intlify/vue-i18n/no-unused-keys': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/html-self-closing': 'off',
      /**
       * Layout is Prettier's job; these rules fight its output.
       */
      'vue/multiline-html-element-content-newline': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/html-indent': 'off',
      'no-console': 'error',
    },
  },
  {
    /**
     * The desktop app is not same-origin with the server: requests leave
     * through the transport and the server's origin comes from serverOrigin().
     */
    files: ['src/**/*.ts', 'src/**/*.vue'],
    ignores: [
      '**/*.spec.ts',
      'src/api/transport.ts',
      'src/api/server_url.ts',
      'src/helpers/external_links.ts',
      // Reads public files from GitHub, not from the server: no session to carry.
      'src/api/github.ts',
      // Calls the user's own AI provider with a key kept on the device (SPEC §9), never the server.
      'src/api/assistant_provider.ts',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: 'Use httpFetch (src/api/transport.ts): a bare fetch fails in the desktop app.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[property.name='fetch'][object.name=/^(window|globalThis|self)$/], MemberExpression[property.name='origin']:matches([object.name='location'], [object.property.name='location'])",
          message: 'Use httpFetch and serverOrigin() (src/api): the desktop app is not served by the server.',
        },
      ],
    },
  },
  {
    files: ['**/*.spec.ts', 'e2e/**/*.ts'],
    rules: { '@intlify/vue-i18n/no-raw-text': 'off' },
  }
)
