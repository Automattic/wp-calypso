import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import {
	addBreadcrumb,
	initSentry,
	redactChatGPTDiagnosticValue,
	stripChatGPTDiagnosticUrl,
} from '@automattic/calypso-sentry';
import { isCalypsoLiveHostname } from '@automattic/calypso-url';
import { stripChatGPTSettingsCallback } from 'calypso/dashboard/account/social-logins/callback';
import { tracksEvents } from 'calypso/lib/analytics/tracks';
import Logger from 'calypso/lib/catch-js-errors';
import { registerLogger } from 'calypso/lib/catch-js-errors/log';
import { getSiteFragment } from 'calypso/lib/route';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { getSelectedSiteId, getSectionName } from 'calypso/state/ui/selectors';

export function getDiagnosticPath( rawPath ) {
	const path = stripChatGPTDiagnosticUrl( stripChatGPTSettingsCallback( rawPath ) );
	return path.replace( getSiteFragment( path ), ':siteId' );
}

export function setupErrorLogger( reduxStore ) {
	// Add a bit of metadata from the redux store to the sentry event.
	const beforeSend = ( event ) => {
		const state = reduxStore.getState();
		const tags = {
			blog_id: getSelectedSiteId( state ),
			calypso_section: getSectionName( state ),
		};

		event.tags = {
			...tags,
			...event.tags,
		};

		return event;
	};

	// Note that Sentry can disable itself and do some cleanup if needed, so we
	// run it before the catch-js-errors check. (Otherwise, cleanup would never
	// never happen.)
	initSentry( { beforeSend, userId: getCurrentUserId( reduxStore.getState() ) } );

	if (
		! config.isEnabled( 'catch-js-errors' ) ||
		isCalypsoLiveHostname( window.location.hostname )
	) {
		return;
	}

	// At this point, the normal error logger is still set up so that logstash
	// contains a definitive log of calypso errors.
	const errorLogger = new Logger();

	// Save errorLogger to a singleton for use in arbitrary logging.
	registerLogger( errorLogger );

	// Save data to JS error logger
	errorLogger.saveDiagnosticData( {
		user_id: getCurrentUserId( reduxStore.getState() ),
		calypso_env: config( 'env_id' ),
	} );

	errorLogger.saveDiagnosticReducer( function () {
		const state = reduxStore.getState();
		return {
			blog_id: getSelectedSiteId( state ),
			calypso_section: getSectionName( state ),
		};
	} );

	tracksEvents.on( 'record-event', ( eventName, properties ) => {
		// Sanitize the diagnostic copy without changing the event shared with Tracks.
		const lastTracksEvent = Object.fromEntries(
			Object.entries( properties ).map( ( [ key, value ] ) => [
				key,
				redactChatGPTDiagnosticValue( key, value ),
			] )
		);
		errorLogger.saveExtraData( { lastTracksEvent } );
	} );

	let prevPath;
	page( '*', function ( context, next ) {
		const path = getDiagnosticPath( context.canonicalPath );
		// Also save the context to Sentry for easier debugging.
		addBreadcrumb( {
			category: 'navigation',
			data: {
				from: prevPath ?? path,
				to: path,
				should_capture: true, // Hint that this is our own breadcrumb, not the default navigation one.
			},
		} );
		prevPath = path;
		errorLogger.saveNewPath( path );
		next();
	} );
}
