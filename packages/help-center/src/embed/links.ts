/**
 * The Help Center's own page shows nothing else, in a frame or in a window. A link that loads
 * another page there takes the Help Center away, so every such link opens in a new tab.
 */

// Where a link loads in this page, or in the one that frames it.
const TARGETS_THAT_REPLACE = [ '', '_self', '_parent', '_top' ];

/**
 * Whether following the link would load another page in place of this one.
 */
function replacesPage( link: HTMLAnchorElement ): boolean {
	return (
		TARGETS_THAT_REPLACE.includes( link.target.toLowerCase() ) &&
		! link.hasAttribute( 'download' ) &&
		( link.protocol === 'http:' || link.protocol === 'https:' ) &&
		// A link to another part of this page stays on it.
		link.href.split( '#' )[ 0 ] !== window.location.href.split( '#' )[ 0 ]
	);
}

/**
 * Makes every link that would replace the page open in a new tab. Returns how to stop.
 */
export function openLinksInNewTab(): () => void {
	const handleClick = ( event: MouseEvent ) => {
		const link = event.target instanceof Element ? event.target.closest( 'a[href]' ) : null;

		// A click the Help Center handled itself, such as one on a support guide, is left alone.
		if (
			event.defaultPrevented ||
			! ( link instanceof HTMLAnchorElement ) ||
			! replacesPage( link )
		) {
			return;
		}

		// The browser then follows the link itself, which no popup blocker gets in the way of.
		link.target = '_blank';
		link.relList.add( 'noopener' );
	};

	document.addEventListener( 'click', handleClick );

	return () => document.removeEventListener( 'click', handleClick );
}
