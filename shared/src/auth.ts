/**
 * Request and response contracts of the authentication API (SPEC §9).
 */
import type { AssistantAccountSettings } from "./assistant_providers.js";
import type { ThemeFamily } from "./brand.js";
import type { Locale } from "./entities.js";

export const passwordRules = { minLength: 10, maxLength: 128 } as const;

export interface RegisterInput {
  email: string;
  password: string;
  locale?: Locale;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface VerifyEmailInput {
  token: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
}

/**
 * Body of `PATCH /api/account` (SPEC §9): only the fields given change. The
 * SPA records the browser's time zone (IANA name), the color theme chosen
 * (SPEC §8.9), the interface language and, once, that the theme step of
 * the first entry was shown or skipped. A new e-mail address or password
 * needs the current password.
 */
export interface UpdateAccountInput {
  timeZone?: string;
  theme?: ThemeFamily;
  /** Interface language, applied on every device and used by the e-mails. */
  locale?: Locale;
  /**
   * New address: a confirmation link goes to it, and the account only
   * switches to it when that link is opened.
   */
  email?: string;
  /** New password: the other sessions of the account are signed out. */
  password?: string;
  /** Required with `email` or `password`. */
  currentPassword?: string;
  /** Only ever set: the step is shown once per account. */
  themeStepSeen?: true;
  /**
   * Only ever set: the first-launch assistant (SPEC §8.9) was finished or
   * skipped, and does not open by itself again on any device.
   */
  onboardingCompleted?: true;
  /**
   * Version of the app whose news were seen (SPEC §8.9). Never goes back:
   * a device still on an older version leaves a newer one in place.
   */
  lastSeenVersion?: string;
  /** Switch of the MCP access (SPEC §8.7): off, every call to `/mcp` is refused and the tokens are kept. */
  mcpEnabled?: boolean;
  /** Provider, models and custom address of the AI assistant: only the fields given change (SPEC §9). Never a key. */
  assistantSettings?: AssistantAccountSettings;
}

/** Body of `POST /api/account/email/confirm`: the token of the link sent to the new address. */
export interface ConfirmEmailChangeInput {
  token: string;
}

/** Error payload returned by the API for expected (domain) errors. */
export interface ApiErrorBody {
  message: string;
  code: string;
}

/** Validation errors (HTTP 422) as returned by VineJS. */
export interface ApiValidationErrorBody {
  errors: Array<{ field: string; message: string; rule: string }>;
}

export const authErrorCodes = {
  invalidCredentials: "E_INVALID_CREDENTIALS",
  registrationClosed: "E_REGISTRATION_CLOSED",
  invalidToken: "E_INVALID_TOKEN",
  tooManyRequests: "E_TOO_MANY_REQUESTS",
  emailTaken: "E_EMAIL_TAKEN",
  emailUnchanged: "E_EMAIL_UNCHANGED",
  wrongPassword: "E_WRONG_PASSWORD",
} as const;
export type AuthErrorCode =
  (typeof authErrorCodes)[keyof typeof authErrorCodes];
