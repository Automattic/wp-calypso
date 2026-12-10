import { addQueryArgs } from '@wordpress/url';

export type HelpCenterPopup = {
	/**
	 * URL of the page that shows the Help Center in its own window.
	 */
	url: string;
	/**
	 * Third argument of `window.open`.
	 */
	features?: string;
	/**
	 * Name of the window, which is how a later click finds it again.
	 */
	name?: string;
};

declare global {
	interface Window {
		/**
		 * Set by the host page when the Help Center opens in its own window instead of in place.
		 */
		helpCenterPopup?: HelpCenterPopup;
	}
}

const POPUP_NAME = 'wpcom-help-center';
const POPUP_WIDTH = 420;
const POPUP_FEATURES = `popup=yes,width=${ POPUP_WIDTH },height=720`;

/**
 * The window the Help Center opens in, when the host page asked for one.
 */
export function getHelpCenterPopup(): HelpCenterPopup | undefined {
	return typeof window !== 'undefined' ? window.helpCenterPopup : undefined;
}

/**
 * Whether the window was only just opened, and so shows nothing yet.
 */
function isBlank( popup: Window ): boolean {
	try {
		return popup.location.href === 'about:blank';
	} catch {
		// Another origin's location can't be read: the window already shows the Help Center.
		return false;
	}
}

/**
 * Opens the Help Center in its own window, or focuses that window when it is already open.
 *
 * Browsers only allow this while handling a click, so call it before anything asynchronous.
 * @param args Query arguments for the page, such as the support doc to show.
 * @returns Whether the host page asked for a window, even if the browser then blocked it.
 */
export function openHelpCenterPopup( args: Record< string, string > = {} ): boolean {
	const config = getHelpCenterPopup();

	if ( ! config?.url ) {
		return false;
	}

	const left = Math.max( 0, window.screenX + window.outerWidth - POPUP_WIDTH - 24 );
	const top = window.screenY + 96;

	// An empty URL returns the window of that name without reloading it, or a blank new one.
	const popup = window.open(
		'',
		config.name || POPUP_NAME,
		`${ config.features || POPUP_FEATURES },left=${ left },top=${ top }`
	);

	if ( popup ) {
		const hasArgs = Object.keys( args ).length > 0;

		if ( hasArgs || isBlank( popup ) ) {
			popup.location.href = hasArgs ? addQueryArgs( config.url, args ) : config.url;
		}

		popup.focus();
	}

	return true;
}
