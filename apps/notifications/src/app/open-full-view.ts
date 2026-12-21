import type { FullView } from './context';

const FULL_VIEW_URL = 'https://my.wordpress.com/notifications';

/**
 * Opens the full notifications page in a new tab, on the given tab and note. For panels outside
 * the Dashboard: they sit over pages where a same-tab navigation would lose unsaved work.
 */
export const openFullViewInNewTab = ( { filterName, noteId }: FullView ) => {
	const url = new URL( FULL_VIEW_URL );
	if ( filterName !== 'all' ) {
		url.searchParams.set( 'filter', filterName );
	}
	if ( noteId ) {
		url.searchParams.set( 'note', noteId );
	}
	window.open( url.href, '_blank', 'noopener' );
};
