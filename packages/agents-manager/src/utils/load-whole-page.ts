import { browserLocation } from '@automattic/calypso-url';

// Lets the caller's result be delivered, and a chat turn's stream close, before the page unloads.
const UNLOAD_DELAY_MS = 1000;

// Both live until the page unloads.
let isLoading = false;
let timer: ReturnType< typeof setTimeout > | undefined;

/** Whether the page is about to unload. Until then it stays usable. */
export const isLoadingWholePage = (): boolean => isLoading;

/** Loads an admin page after a delay, unless `canLeave` says no by then. */
export function loadWholePage( destination: string, canLeave = () => true ): void {
	const startedAt = window.location.href;
	isLoading = true;

	clearTimeout( timer );
	timer = setTimeout( () => {
		// The user moved on during the delay; leave them there.
		isLoading = window.location.href === startedAt && canLeave();

		if ( isLoading ) {
			browserLocation.assign( destination );
		}
	}, UNLOAD_DELAY_MS );
}
