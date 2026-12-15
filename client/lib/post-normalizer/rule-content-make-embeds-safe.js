import { getUrlParts } from '@automattic/calypso-url';
import { iframeIsAllowed } from './utils';

/**
 * Given an iframe, is it okay to have it run without a sandbox?
 * @param {Object} iframe - the iframe to check
 * @returns {boolean} true/false if we trust the source and we know they don't work in a sandbox
 */
function doesNotNeedSandbox( iframe ) {
	const trustedHosts = [
		'spotify.com',
		'kickstarter.com',
		'soundcloud.com',
		'embed.ted.com',
		'player.twitch.tv',
	];

	const hostName = iframe.src && getUrlParts( iframe.src ).hostname;
	const iframeHost = hostName && hostName.toLowerCase();

	return trustedHosts.some( ( trustedHost ) => `.${ iframeHost }`.endsWith( '.' + trustedHost ) );
}

export default function makeEmbedsSafe( post, dom ) {
	if ( ! dom ) {
		throw new Error( 'this transform must be used as part of withContentDOM' );
	}

	const iframes = dom.querySelectorAll( 'iframe' );

	Array.from( iframes ).forEach( function ( iframe ) {
		// A `src` that is empty or only a query or fragment resolves to the page's own URL, which
		// would load the Reader inside the post. An `iframe` inside SVG has no `.src`.
		const src = iframe.getAttribute( 'src' )?.trim() ?? '';
		if ( ! src || /^[?#]/.test( src ) || ! ( iframe.src ?? '' ).startsWith( 'http' ) ) {
			iframe.parentNode.removeChild( iframe );
			return;
		}

		// `srcdoc` wins over `src`, so an allowlisted host says nothing about what the frame
		// runs — and allowlisted frames are handed `allow-same-origin` below.
		iframe.removeAttribute( 'srcdoc' );

		iframe.src = iframe.src.replace( /^http:/, 'https:' );

		if ( doesNotNeedSandbox( iframe ) ) {
			iframe.removeAttribute( 'sandbox' );
		} else if ( iframeIsAllowed( iframe ) ) {
			iframe.setAttribute( 'sandbox', 'allow-same-origin allow-scripts allow-popups' );
		} else {
			iframe.setAttribute( 'sandbox', 'allow-scripts' );
		}
	} );

	// These load an unsandboxed frame or plugin. Don't go by `is_external` or `is_jetpack`: the
	// single-post API sends Jetpack and Atomic posts with neither set.
	Array.from( dom.querySelectorAll( 'embed,object' ) ).forEach( function ( embed ) {
		embed.parentNode.removeChild( embed );
	} );

	return post;
}
