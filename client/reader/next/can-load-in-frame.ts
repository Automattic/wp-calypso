/** How long to wait for an answer before showing the page anyway. */
const TIMEOUT_MS = 4000;

/** How long to keep listening for a refusal after that. */
const LATE_TIMEOUT_MS = 30000;

/** Whether listeners inside a document run. Safari blocks them in a sandbox without `allow-scripts`. */
function canRunListeners( target: Document ): boolean {
	let hasRun = false;
	target.addEventListener( 'reader-next-test', () => ( hasRun = true ), { once: true } );
	target.dispatchEvent( new Event( 'reader-next-test' ) );
	return hasRun;
}

/**
 * Whether the page at `url` agrees to load in a frame. Sites refuse with the
 * `X-Frame-Options` or `frame-ancestors` headers, and an iframe fires `load` either
 * way. An `<object>` follows the same rules but fires `error` when refused.
 *
 * An `<object>` can't be sandboxed, so it goes inside an iframe that is. Without
 * `allow-scripts`, the page can't run code or navigate the tab.
 *
 * Safari doesn't run listeners inside such an iframe, not even ours. There, the object is
 * part of the iframe's initial HTML, so the iframe's own `load` event waits for it, and
 * a refused page is one without a resource timing entry. Other browsers add one anyway.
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
		// Only a page on our own domain, or the empty one before the answer, lets us read it.
		const isOnOtherDomain = () =>
			frame.contentDocument?.querySelector( 'object' )?.contentDocument === null;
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

		const createObject = () => {
			const element = document.createElement( 'object' );
			element.type = 'text/html';
			element.data = url;
			return element;
		};
		const checkWithoutListeners = () => {
			frame.addEventListener(
				'load',
				() => {
					const timings = frame.contentWindow?.performance.getEntriesByType( 'resource' );
					finish( Boolean( timings?.length ) && isOnOtherDomain() );
				},
				{ once: true }
			);
			frame.srcdoc = `<!DOCTYPE html><body>${ createObject().outerHTML }</body>`;
		};

		frame.addEventListener(
			'load',
			() => {
				const frameDocument = frame.contentDocument;
				if ( ! frameDocument ) {
					finish( false );
					return;
				}
				if ( ! canRunListeners( frameDocument ) ) {
					checkWithoutListeners();
					return;
				}
				const object = frameDocument.adoptNode( createObject() );
				object.addEventListener( 'load', () => finish( isOnOtherDomain() ) );
				object.addEventListener( 'error', () => finish( false ) );
				frameDocument.body.append( object );
			},
			{ once: true }
		);
		frame.srcdoc = '<!DOCTYPE html><body></body>';
		document.body.append( frame );
	} );
}
