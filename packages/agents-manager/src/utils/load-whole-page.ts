// Lets the caller's result be delivered, and a chat turn's stream close, before the page unloads.
const UNLOAD_DELAY_MS = 1000;

// Lives until the page unloads.
let isLoading = false;

/** Whether the page is about to unload. It stays usable until the next one answers. */
export const isLoadingWholePage = (): boolean => isLoading;

/** Loads an admin page after a delay, unless `canLeave` says no by then. */
export function loadWholePage( destination: string, canLeave = () => true ): void {
	const startedAt = window.location.href;
	isLoading = true;

	setTimeout( () => {
		// The user moved on during the delay; leave them there.
		isLoading = window.location.href === startedAt && canLeave();

		if ( isLoading ) {
			window.location.href = destination;
		}
	}, UNLOAD_DELAY_MS );
}
