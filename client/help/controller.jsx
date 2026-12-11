import page from '@automattic/calypso-router';
import { connectHelpCenterEmbedApp } from '@automattic/help-center/src/embed/app';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { hideMasterbar } from 'calypso/state/ui/actions';
import HelpCenterWindow from './help-center-window';
import { getEmbedModeFromQuery } from './utils';

export const HELP_CENTER_REDIRECT = '/sites?help-center=home';

/**
 * A frame has no session when the browser keeps WordPress.com's cookies from it. The page then
 * only says so to its host, which opens the Help Center in its own window instead.
 */
export function reportMissingSession( context, next ) {
	if (
		getEmbedModeFromQuery( context.query ) === 'iframe' &&
		! isUserLoggedIn( context.store.getState() )
	) {
		connectHelpCenterEmbedApp( { mode: 'iframe', isHostAllowed: () => false } );
		return;
	}

	next();
}

export function helpCenterWindow( context, next ) {
	const mode = getEmbedModeFromQuery( context.query );

	// Without a mode this is the legacy `/help`, which the server redirects the same way.
	if ( ! mode ) {
		page.redirect( HELP_CENTER_REDIRECT );
		return;
	}

	context.store.dispatch( hideMasterbar() );
	context.secondary = null;
	context.primary = (
		<HelpCenterWindow
			mode={ mode }
			siteId={ Number( context.query.siteId ) || undefined }
			link={ context.query.link }
		/>
	);

	next();
}
