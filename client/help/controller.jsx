import page from '@automattic/calypso-router';
import { hideMasterbar } from 'calypso/state/ui/actions';
import HelpCenterWindow from './help-center-window';

export const HELP_CENTER_REDIRECT = '/sites?help-center=home';

export function helpCenterWindow( context, next ) {
	// Without `popup` this is the legacy `/help`, which the server redirects the same way.
	if ( ! ( 'popup' in context.query ) ) {
		page.redirect( HELP_CENTER_REDIRECT );
		return;
	}

	context.store.dispatch( hideMasterbar() );
	context.secondary = null;
	context.primary = (
		<HelpCenterWindow
			siteId={ Number( context.query.siteId ) || undefined }
			link={ context.query.link }
		/>
	);

	next();
}
