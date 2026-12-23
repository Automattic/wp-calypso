/**
 * Module bridge for the `isA11n` prop, for hosts without a server-injected
 * payload (Calypso and the Dashboard). Same pattern as `resolved-agent-id`.
 */

let hostIsA11n: boolean | undefined;

export function setHostIsA11n( isA11n: boolean | undefined ): void {
	hostIsA11n = isA11n;
}

export function getHostIsA11n(): boolean | undefined {
	return hostIsA11n;
}
