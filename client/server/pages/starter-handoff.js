import crypto from 'crypto';
import bodyParser from 'body-parser';
import {
	isExampleRunsEnabled,
	isValidExampleKey,
} from 'calypso/landing/stepper/utils/example-run-entry';
import {
	normalizeStarterDetails,
	STARTER_HANDOFF_STORAGE_KEY,
} from 'calypso/landing/stepper/utils/starter-handoff';
import { jsonStringifyForHtml } from 'calypso/server/sanitize';

function isSameHostOrigin( request ) {
	try {
		return new URL( request.get( 'origin' ) ).hostname === request.hostname;
	} catch {
		return false;
	}
}

function getRedirectUrl( request, starter ) {
	const { searchParams } = new URL( request.originalUrl, 'https://wordpress.com' );
	if ( typeof starter === 'string' ) {
		searchParams.set( 'starter', starter );
	}
	const search = searchParams.toString();
	return request.path + ( search ? `?${ search }` : '' );
}

/**
 * Accepts a starter with the visitor's answers as a form POST:
 * `starter`, `answers[0][title]`, `answers[0][answer]`, … and an optional `prompt`.
 *
 * The response keeps the answers in the tab's session storage and replaces itself with the GET page.
 * The POST then isn't in the history, so a reload never asks to send the form again, and what the
 * visitor wrote never reaches a URL.
 */
export function registerStarterHandoffRoute( app ) {
	app.post(
		'/setup/ai-site-builder-spec/site-spec/:locale?',
		( request, response, next ) => next( isExampleRunsEnabled() ? undefined : 'route' ),
		bodyParser.urlencoded( { extended: true } ),
		( request, response ) => {
			const { starter } = request.body;
			const redirectUrl = getRedirectUrl( request, starter );

			// Another site must not be able to put words in the visitor's mouth.
			const canStore =
				typeof starter === 'string' && isValidExampleKey( starter ) && isSameHostOrigin( request );
			const handoff = canStore
				? JSON.stringify( { starter, ...normalizeStarterDetails( request.body ) } )
				: null;

			const nonce = crypto.randomBytes( 48 ).toString( 'hex' );
			const store = handoff
				? `try{sessionStorage.setItem(${ jsonStringifyForHtml(
						STARTER_HANDOFF_STORAGE_KEY
					) },${ jsonStringifyForHtml( handoff ) })}catch(e){}`
				: '';

			response.set( {
				'Cache-Control': 'no-store',
				'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${ nonce }'; base-uri 'none'; frame-ancestors 'none'`,
			} );
			response.send(
				`<!DOCTYPE html><html><head><meta charset="utf-8"><title>WordPress.com</title><script nonce="${ nonce }">${ store }location.replace(${ jsonStringifyForHtml(
					redirectUrl
				) })</script></head><body></body></html>`
			);
		}
	);
}
