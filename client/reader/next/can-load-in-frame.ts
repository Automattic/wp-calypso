/** How long to wait for an answer before assuming the page loads. */
const TIMEOUT_MS = 4000;

/**
 * Whether the page at `url` agrees to load in a frame. Sites refuse with the
 * `X-Frame-Options` or `frame-ancestors` headers, and an iframe fires `load` either
 * way. An `<object>` follows the same rules but fires `error` when refused.
 *
 * An `<object>` can't be sandboxed, so it goes inside an iframe that is. Without
 * `allow-scripts`, the page can't run code or navigate the tab.
 */
export function canLoadInFrame( url: string ): Promise< boolean > {
	return new Promise( ( resolve ) => {
		const frame = document.createElement( 'iframe' );
		frame.setAttribute( 'sandbox', 'allow-same-origin' );
		frame.setAttribute( 'aria-hidden', 'true' );
		frame.tabIndex = -1;
		// Not `display: none`, which keeps the object from loading.
		frame.style.cssText = 'position:absolute;width:1px;height:1px;border:0;visibility:hidden';

		let timeout = 0;
		const finish = ( canLoad: boolean ) => {
			clearTimeout( timeout );
			frame.remove();
			resolve( canLoad );
		};
		timeout = window.setTimeout( () => finish( true ), TIMEOUT_MS );

		frame.addEventListener(
			'load',
			() => {
				const frameDocument = frame.contentDocument;
				if ( ! frameDocument ) {
					finish( true );
					return;
				}
				const object = frameDocument.createElement( 'object' );
				object.addEventListener( 'load', () => finish( true ) );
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
