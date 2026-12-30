/**
 * Reader Chat's open state, kept in `sessionStorage` (per tab, like the chat
 * session) because its store is in-memory only on public blog pages.
 */
function getStorageKey( agentId: string ): string {
	return `jetpack-reader-chat-open-${ agentId }`;
}

/** True if the reader left the chat open on this tab's previous page. */
export function wasReaderChatLeftOpen( agentId: string ): boolean {
	try {
		return sessionStorage.getItem( getStorageKey( agentId ) ) === '1';
	} catch {
		return false;
	}
}

export function saveReaderChatOpenState( agentId: string, isOpen: boolean ): void {
	try {
		if ( isOpen ) {
			sessionStorage.setItem( getStorageKey( agentId ), '1' );
		} else {
			sessionStorage.removeItem( getStorageKey( agentId ) );
		}
	} catch {
		// Storage can be blocked; the chat then starts closed on the next page.
	}
}
