const requested = new Set< string >();

/** Starts downloading an image into the browser's cache, once per address. */
export function preloadImage( url: string | null | undefined ) {
	if ( ! url || requested.has( url ) || typeof Image === 'undefined' ) {
		return;
	}
	requested.add( url );
	const image = new Image();
	image.fetchPriority = 'low';
	image.decoding = 'async';
	image.src = url;
}

/**
 * Downloads images in the background after the page has finished loading, when the browser is
 * idle, so they never compete with the page itself. Returns a cleanup that cancels if not started.
 */
export function preloadWhenIdle( urls: Array< string | null | undefined > ) {
	let idle: number | undefined;
	let timer: ReturnType< typeof setTimeout > | undefined;
	const start = () => {
		const run = () => urls.forEach( preloadImage );
		if ( 'requestIdleCallback' in window ) {
			idle = window.requestIdleCallback( run, { timeout: 2000 } );
		} else {
			timer = setTimeout( run, 200 );
		}
	};
	if ( document.readyState === 'complete' ) {
		start();
	} else {
		window.addEventListener( 'load', start, { once: true } );
	}
	return () => {
		window.removeEventListener( 'load', start );
		if ( idle !== undefined ) {
			window.cancelIdleCallback( idle );
		}
		clearTimeout( timer );
	};
}
