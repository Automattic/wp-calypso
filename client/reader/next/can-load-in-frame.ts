/** How long to wait for an answer before showing the page anyway. */
const TIMEOUT_MS = 4000;

/** How long to keep listening for a refusal after that. */
const LATE_TIMEOUT_MS = 30000;

/**
 * Whether the page at `url` agrees to load in a frame. Sites refuse with the
 * `X-Frame-Options` or `frame-ancestors` headers, and an iframe fires `load` either
 * way. An `<object>` follows the same rules but fires `error` when refused.
 *
 * An `<object>` can't be sandboxed, so it goes inside an iframe that is. Without
 * `allow-scripts`, the page can't run code or navigate the tab.
 *
 * A page that redirects to our own domain counts as refusing, since the sandbox can't
 * keep it away from this page.
 *
 * A slow page counts as loading, or as `unknown` if it hasn't even answered, since it
 * may still redirect. `onLateRefusal` is called if it refuses after all.
 */
export function canLoadInFrame(
	url: string,
	onLateRefusal: () => void
): Promise< boolean | 'unknown' > {
	return new Promise( ( resolve ) => {
		const frame = document.createElement( 'iframe' );
		frame.setAttribute( 'sandbox', 'allow-same-origin' );
		frame.setAttribute( 'aria-hidden', 'true' );
		frame.tabIndex = -1;
		// Not `display: none`, which keeps the object from loading.
		frame.style.cssText = 'position:absolute;width:1px;height:1px;border:0;visibility:hidden';

		let timeout = 0;
		let isLate = false;
		let object: HTMLObjectElement | undefined;
		// Only a page on our own domain, or the empty one before the answer, lets us read it.
		const isOnOtherDomain = () => object?.contentDocument === null;
		const finish = ( canLoad: boolean ) => {
			clearTimeout( timeout );
			frame.remove();
			resolve( canLoad );
			if ( isLate && ! canLoad ) {
				onLateRefusal();
			}
		};
		timeout = window.setTimeout( () => {
			isLate = true;
			resolve( isOnOtherDomain() || 'unknown' );
			timeout = window.setTimeout( () => finish( true ), LATE_TIMEOUT_MS );
		}, TIMEOUT_MS );

		frame.addEventListener(
			'load',
			() => {
				const frameDocument = frame.contentDocument;
				if ( ! frameDocument ) {
					finish( false );
					return;
				}
				object = frameDocument.createElement( 'object' );
				object.addEventListener( 'load', () => finish( isOnOtherDomain() ) );
				object.addEventListener( 'error', () => finish( false ) );
				object.type = 'text/html';
				object.data = url;
				frameDocument.body.append( object );
			},
			{ once: true }
		);
		frame.srcdoc = '<!DOCTYPE html><body></body>';
		document.body.append( frame );
	} );
}
