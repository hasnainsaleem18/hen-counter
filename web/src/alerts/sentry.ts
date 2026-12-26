import {
  BrowserClient,
  Scope,
  defaultStackParser,
  linkedErrorsIntegration,
  makeBrowserOfflineTransport,
  makeFetchTransport,
  type ErrorEvent,
  type ExhaustiveDataCollection,
} from '@sentry/react'

/** Nothing is collected by itself. Every kind is named, so that a new kind in a later Sentry stops the build. */
const NOTHING = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
} satisfies ExhaustiveDataCollection

const withoutEmails = (text: string) => text.replace(/[^\s"'<>()=,;:/?&]+(@|%40)[^\s"'<>()=,;:/?&]+/gi, '[email]')

/** Makes a new report with only what is listed here. Whatever else Sentry adds, now or later, stays on the phone. */
export function onlyTheProblem(event: ErrorEvent): ErrorEvent {
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    environment: event.environment,
    release: event.release,
    sdk: event.sdk,
    exception: {
      values: event.exception?.values?.map(({ type, value, stacktrace, mechanism }) => ({
        type,
        value: value && withoutEmails(value),
        stacktrace,
        mechanism: mechanism && { type: mechanism.type, handled: mechanism.handled },
      })),
    },
    // The page without what comes after the "?": the link for a new password has a secret and an email address there.
    // The browser's own description of itself says which phone and version it is.
    request: { url: location.origin + location.pathname, headers: { 'User-Agent': navigator.userAgent } },
  }
}

export function createSender(address: string): (problem: Error) => void {
  const scope = new Scope()
  const client = new BrowserClient({
    dsn: address,
    environment: import.meta.env.VITE_SITE,
    release: import.meta.env.VITE_RELEASE,
    // In the shed there may be no internet. Then the report waits on the phone.
    transport: (options) => makeBrowserOfflineTransport(makeFetchTransport)({ ...options, flushAtStartup: true }),
    stackParser: defaultStackParser,
    // Not the usual set: that one also follows what is pressed and which pages are opened.
    integrations: [linkedErrorsIntegration()],
    dataCollection: NOTHING,
    sendClientReports: false,
    beforeSend: onlyTheProblem,
  })
  scope.setClient(client)
  client.init()
  return (problem) => scope.captureException(problem)
}
