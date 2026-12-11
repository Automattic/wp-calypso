import { addSchemeIfMissing } from 'calypso/lib/url';
import {
	clearSignupCompleteFlowName,
	clearSignupDestinationCookie,
	getSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';

/**
 * A move intent records, for this tab, that the customer committed to moving a source onto a
 * destination: they confirmed it, picked a plan for it, are about to get one from checkout, or
 * skipped plans for a preview site.
 *
 * Setting a move up replaces what the destination holds, so the step that does it consumes an
 * intent first. A link, reload or history entry carries no intent (a URL can't write
 * sessionStorage), and sends the customer back to the confirmation to commit again. A checkout
 * return that names no site goes to the error step instead.
 */
type MoveIntent = {
	flow: string;
	from: string;
	/** The destination's ID, `new` for the site checkout will create, or `preview` for one to build. */
	destination: number | 'new' | 'preview';
};

type ConsumedMoveIntent = {
	/** The source, as the URL gives it. */
	from: string;
	/** The site the URL names, the one checkout created for this move, or a preview to build. */
	destination: 'existing' | 'new' | 'preview';
};

const MOVE_INTENT_KEY = 'migration-move-intent';

const normalizeSource = ( source: string ) =>
	addSchemeIfMissing( source.trim(), 'https' ).replace( /\/+$/, '' );

// Both sides are read from URLs, which may spell the same source differently.
const isSameSource = ( a: string | undefined, b: string ) =>
	!! a && normalizeSource( a ) === normalizeSource( b );

export const markMoveIntent = ( { flow, from, destination }: MoveIntent ) => {
	try {
		window.sessionStorage.setItem( MOVE_INTENT_KEY, JSON.stringify( { flow, from, destination } ) );
	} catch {}
};

const takeMoveIntent = (): Partial< MoveIntent > | null => {
	try {
		const intent = JSON.parse( window.sessionStorage.getItem( MOVE_INTENT_KEY ) ?? 'null' );
		window.sessionStorage.removeItem( MOVE_INTENT_KEY );
		return intent;
	} catch {
		return null;
	}
};

/**
 * Whether this tab is back from this flow's checkout. Checkout reads the markers it was sent with
 * to route later purchases, so they're cleared on this flow's return whether or not an intent matches.
 */
const takeCheckoutReturn = ( flow: string ) => {
	const isCheckoutReturn = getSignupCompleteFlowName() === flow;
	if ( isCheckoutReturn ) {
		clearSignupCompleteFlowName();
		clearSignupDestinationCookie();
	}
	return isCheckoutReturn;
};

/**
 * Takes this tab's move intent, once, and returns the destination it covers when it matches the
 * URL's source and destination. A new site's ID only comes from checkout's return URL, so it
 * also needs this tab to be back from this flow's checkout. A preview has no site yet, so its URL
 * names none.
 */
export const consumeMoveIntent = (
	flow: string,
	query: URLSearchParams
): ConsumedMoveIntent | null => {
	const intent = takeMoveIntent();
	const isCheckoutReturn = takeCheckoutReturn( flow );
	const from = query.get( 'from' );
	const siteId = Number( query.get( 'siteId' ) );
	if ( ! intent || intent.flow !== flow || ! from || ! isSameSource( intent.from, from ) ) {
		return null;
	}
	if ( intent.destination === 'preview' ) {
		return siteId ? null : { from, destination: 'preview' };
	}
	if ( ! ( siteId > 0 ) ) {
		return null;
	}
	if ( intent.destination === siteId ) {
		return { from, destination: 'existing' };
	}
	if ( intent.destination === 'new' && isCheckoutReturn ) {
		return { from, destination: 'new' };
	}
	return null;
};
