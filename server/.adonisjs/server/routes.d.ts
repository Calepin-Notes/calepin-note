import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'auth.register': { paramsTuple?: []; params?: {} }
    'auth.login': { paramsTuple?: []; params?: {} }
    'auth.twoFactor': { paramsTuple?: []; params?: {} }
    'auth.twoFactor.cancel': { paramsTuple?: []; params?: {} }
    'auth.verifyEmail': { paramsTuple?: []; params?: {} }
    'auth.forgotPassword': { paramsTuple?: []; params?: {} }
    'auth.resetPassword': { paramsTuple?: []; params?: {} }
    'auth.me': { paramsTuple?: []; params?: {} }
    'auth.logout': { paramsTuple?: []; params?: {} }
    'auth.verifyEmail.resend': { paramsTuple?: []; params?: {} }
    'sync.push': { paramsTuple?: []; params?: {} }
    'sync.pull': { paramsTuple?: []; params?: {} }
    'notes.revisions.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notes.revisions.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'revisionId': ParamValue} }
    'notes.revisions.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'revisionId': ParamValue} }
    'attachments.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'attachments.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'attachments.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notes.share.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notes.share.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'shared.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'shared.attachment': { paramsTuple: [ParamValue,ParamValue]; params: {'slug': ParamValue,'id': ParamValue} }
    'account.update': { paramsTuple?: []; params?: {} }
    'account.email.confirm': { paramsTuple?: []; params?: {} }
    'account.twoFactor.setup': { paramsTuple?: []; params?: {} }
    'account.twoFactor.confirm': { paramsTuple?: []; params?: {} }
    'account.twoFactor.recoveryCodes': { paramsTuple?: []; params?: {} }
    'account.twoFactor.destroy': { paramsTuple?: []; params?: {} }
    'account.destroy': { paramsTuple?: []; params?: {} }
    'account.restore': { paramsTuple?: []; params?: {} }
    'billing.checkout': { paramsTuple?: []; params?: {} }
    'billing.portal': { paramsTuple?: []; params?: {} }
    'billing.webhooks': { paramsTuple?: []; params?: {} }
    'tokens.index': { paramsTuple?: []; params?: {} }
    'tokens.store': { paramsTuple?: []; params?: {} }
    'tokens.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'mcp.handle': { paramsTuple?: []; params?: {} }
    'mcp.sessions': { paramsTuple?: []; params?: {} }
    'url_title.show': { paramsTuple?: []; params?: {} }
    'stats.task_checks': { paramsTuple?: []; params?: {} }
    'export.show': { paramsTuple?: []; params?: {} }
    'realtime.events': { paramsTuple?: []; params?: {} }
    'realtime.subscribe': { paramsTuple?: []; params?: {} }
    'realtime.unsubscribe': { paramsTuple?: []; params?: {} }
    'spa': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
  }
  POST: {
    'auth.register': { paramsTuple?: []; params?: {} }
    'auth.login': { paramsTuple?: []; params?: {} }
    'auth.twoFactor': { paramsTuple?: []; params?: {} }
    'auth.verifyEmail': { paramsTuple?: []; params?: {} }
    'auth.forgotPassword': { paramsTuple?: []; params?: {} }
    'auth.resetPassword': { paramsTuple?: []; params?: {} }
    'auth.logout': { paramsTuple?: []; params?: {} }
    'auth.verifyEmail.resend': { paramsTuple?: []; params?: {} }
    'sync.push': { paramsTuple?: []; params?: {} }
    'notes.revisions.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'revisionId': ParamValue} }
    'notes.share.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'account.email.confirm': { paramsTuple?: []; params?: {} }
    'account.twoFactor.setup': { paramsTuple?: []; params?: {} }
    'account.twoFactor.confirm': { paramsTuple?: []; params?: {} }
    'account.twoFactor.recoveryCodes': { paramsTuple?: []; params?: {} }
    'account.restore': { paramsTuple?: []; params?: {} }
    'billing.checkout': { paramsTuple?: []; params?: {} }
    'billing.portal': { paramsTuple?: []; params?: {} }
    'billing.webhooks': { paramsTuple?: []; params?: {} }
    'tokens.store': { paramsTuple?: []; params?: {} }
    'mcp.handle': { paramsTuple?: []; params?: {} }
    'url_title.show': { paramsTuple?: []; params?: {} }
    'realtime.subscribe': { paramsTuple?: []; params?: {} }
    'realtime.unsubscribe': { paramsTuple?: []; params?: {} }
  }
  DELETE: {
    'auth.twoFactor.cancel': { paramsTuple?: []; params?: {} }
    'attachments.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notes.share.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'account.twoFactor.destroy': { paramsTuple?: []; params?: {} }
    'account.destroy': { paramsTuple?: []; params?: {} }
    'tokens.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'mcp.sessions': { paramsTuple?: []; params?: {} }
  }
  GET: {
    'auth.me': { paramsTuple?: []; params?: {} }
    'sync.pull': { paramsTuple?: []; params?: {} }
    'notes.revisions.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notes.revisions.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'revisionId': ParamValue} }
    'attachments.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'shared.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'shared.attachment': { paramsTuple: [ParamValue,ParamValue]; params: {'slug': ParamValue,'id': ParamValue} }
    'tokens.index': { paramsTuple?: []; params?: {} }
    'mcp.sessions': { paramsTuple?: []; params?: {} }
    'stats.task_checks': { paramsTuple?: []; params?: {} }
    'export.show': { paramsTuple?: []; params?: {} }
    'realtime.events': { paramsTuple?: []; params?: {} }
    'spa': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
  }
  HEAD: {
    'auth.me': { paramsTuple?: []; params?: {} }
    'sync.pull': { paramsTuple?: []; params?: {} }
    'notes.revisions.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notes.revisions.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'revisionId': ParamValue} }
    'attachments.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'shared.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'shared.attachment': { paramsTuple: [ParamValue,ParamValue]; params: {'slug': ParamValue,'id': ParamValue} }
    'tokens.index': { paramsTuple?: []; params?: {} }
    'stats.task_checks': { paramsTuple?: []; params?: {} }
    'export.show': { paramsTuple?: []; params?: {} }
    'realtime.events': { paramsTuple?: []; params?: {} }
    'spa': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
  }
  PUT: {
    'attachments.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PATCH: {
    'account.update': { paramsTuple?: []; params?: {} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}