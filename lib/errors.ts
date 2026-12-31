// The message is written for the person using the app. Everything else that is
// thrown is a bug or an outage, and only goes into the log.
export class UserError extends Error {}

// Too much is going on, and it is worth trying again.
export class BusyError extends UserError {}
