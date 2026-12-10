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
};

declare global {
	interface Window {
		/**
		 * Set by the host page when the Help Center opens in its own window instead of in place.
		 */
		helpCenterPopup?: HelpCenterPopup;
	}
}

const POPUP_WIDTH = 420;
const POPUP_FEATURES = `popup=yes,noopener,width=${ POPUP_WIDTH },height=720`;

/**
 * The window the Help Center opens in, when the host page asked for one.
 */
export function getHelpCenterPopup(): HelpCenterPopup | undefined {
	return typeof window !== 'undefined' ? window.helpCenterPopup : undefined;
}

/**
 * Opens the Help Center in its own window, if the host page asked for one.
 *
 * Browsers only allow this while handling a click, so call it before anything asynchronous.
 * @param args Query arguments for the page, such as the support doc to show.
 * @returns Whether the host page asked for a window. The window has no opener, so this can't tell whether it was blocked.
 */
export function openHelpCenterPopup( args: Record< string, string > = {} ): boolean {
	const popup = getHelpCenterPopup();

	if ( ! popup?.url ) {
		return false;
	}

	const left = Math.max( 0, window.screenX + window.outerWidth - POPUP_WIDTH - 24 );
	const top = window.screenY + 96;

	window.open(
		Object.keys( args ).length ? addQueryArgs( popup.url, args ) : popup.url,
		'_blank',
		`${ popup.features || POPUP_FEATURES },left=${ left },top=${ top }`
	);

	return true;
}
