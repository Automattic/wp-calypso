const STORAGE_KEY = 'jetpack_backup_pending_retention';

/**
 * Remember the retention period the user chose before going to checkout.
 */
export function setPendingRetention( siteId: number, retention: number ): void {
	try {
		window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( { siteId, retention } ) );
	} catch {
		// Without storage, the user has to apply the retention period manually after checkout.
	}
}

/**
 * Clear the pending retention period if it matches, so it can be applied only once.
 * @returns Whether the retention period was pending for the site.
 */
export function consumePendingRetention( siteId: number, retention: number ): boolean {
	try {
		const pending = JSON.parse( window.sessionStorage.getItem( STORAGE_KEY ) ?? 'null' );

		if ( pending?.siteId !== siteId || pending?.retention !== retention ) {
			return false;
		}

		window.sessionStorage.removeItem( STORAGE_KEY );
		return true;
	} catch {
		return false;
	}
}
