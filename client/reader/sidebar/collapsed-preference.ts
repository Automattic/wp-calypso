// Kept out of the lazy-loaded sidebar so the Reader controller can apply a saved collapsed
// state before the sidebar loads, and the stream paints in its final position.
export const COLLAPSED_BODY_CLASS = 'is-reader-sidebar-collapsed';
const STORAGE_KEY_PREFIX = 'calypso_reader_sidebar_collapsed_v1';

// Values that couldn't be saved because storage threw, so the state still holds for this
// session and the controller and the toggle agree on it.
const sessionPreferences = new Map< string, boolean >();

export function getStorageKey( userId: number | null ): string | null {
	return userId ? `${ STORAGE_KEY_PREFIX }:${ userId }` : null;
}

export function readCollapsedPreference( storageKey: string | null ): boolean {
	if ( ! storageKey || typeof window === 'undefined' ) {
		return false;
	}
	const sessionPreference = sessionPreferences.get( storageKey );
	if ( sessionPreference !== undefined ) {
		return sessionPreference;
	}
	try {
		return window.localStorage.getItem( storageKey ) === 'true';
	} catch {
		return false;
	}
}

export function writeCollapsedPreference( storageKey: string | null, isCollapsed: boolean ): void {
	if ( ! storageKey || typeof window === 'undefined' ) {
		return;
	}
	try {
		window.localStorage.setItem( storageKey, String( isCollapsed ) );
		sessionPreferences.delete( storageKey );
	} catch {
		sessionPreferences.set( storageKey, isCollapsed );
	}
}

// Adds the collapsed class for a saved collapsed state. It never removes it: once the sidebar
// loads, its toggle owns the class.
export function applySavedCollapsedState( userId: number | null ): void {
	if ( typeof document === 'undefined' ) {
		return;
	}
	if ( readCollapsedPreference( getStorageKey( userId ) ) ) {
		document.body.classList.add( COLLAPSED_BODY_CLASS );
	}
}
