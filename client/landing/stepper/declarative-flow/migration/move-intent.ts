import { addSchemeIfMissing } from 'calypso/lib/url';
import {
	clearSignupCompleteFlowName,
	clearSignupDestinationCookie,
	getSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';

/**
 * A move intent records, for this tab, that the customer committed to moving a source onto a
 * destination: they confirmed it, picked a plan for it, or are about to get one from checkout.
 *
 * Setting a move up replaces what the destination holds, so the step that does it consumes an
 * intent first. A link, reload or history entry carries no intent (a URL can't write
 * sessionStorage), and sends the customer back to the confirmation to commit again.
 */
type MoveIntent = {
	flow: string;
	from: string;
	/** The destination's ID, or `new` for the site checkout will create. */
	destination: number | 'new';
};

type ConsumedMoveIntent = {
	/** The source, as the URL gives it. */
	from: string;
	/** Checkout created the destination for this move. */
	isNewSite: boolean;
};

const MOVE_INTENT_KEY = 'migration-move-intent';

const normalizeSource = ( source: string ) =>
	addSchemeIfMissing( source.trim(), 'https' ).replace( /\/+$/, '' );

export const markMoveIntent = ( { flow, from, destination }: MoveIntent ) => {
	try {
		window.sessionStorage.setItem(
			MOVE_INTENT_KEY,
			JSON.stringify( { flow, from: normalizeSource( from ), destination } )
		);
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
 * also needs this tab to be back from this flow's checkout.
 */
export const consumeMoveIntent = (
	flow: string,
	query: URLSearchParams
): ConsumedMoveIntent | null => {
	const intent = takeMoveIntent();
	const isCheckoutReturn = takeCheckoutReturn( flow );
	const from = query.get( 'from' );
	const siteId = Number( query.get( 'siteId' ) );
	if ( ! intent || intent.flow !== flow || ! from || ! ( siteId > 0 ) ) {
		return null;
	}
	if ( intent.from !== normalizeSource( from ) ) {
		return null;
	}
	if ( intent.destination === siteId ) {
		return { from, isNewSite: false };
	}
	if ( intent.destination === 'new' && isCheckoutReturn ) {
		return { from, isNewSite: true };
	}
	return null;
};
