/**
 * Lets the title of the Help Center's own page say that something came in while the person is
 * away from it. In a frame, the page that shows it puts each title on its tab.
 */

const BLINK_INTERVAL = 1000;

let stopBlinking: ( () => void ) | undefined;

/**
 * Whether the person is away from the page. A frame only has the focus while the person is in
 * it, not on the page around it, so for a frame only a hidden tab counts.
 */
function isAway(): boolean {
	return (
		document.visibilityState === 'hidden' || ( window.parent === window && ! document.hasFocus() )
	);
}

/**
 * Alternates the page's title with the notice until the person is back on the page.
 */
export function blinkTitleWhileAway( notice: string ): void {
	if ( stopBlinking || ! isAway() ) {
		return;
	}

	let pageTitle = document.title;
	const blink = () => {
		// A title the page gives itself meanwhile is the one to go back to.
		if ( document.title !== notice ) {
			pageTitle = document.title;
		}
		document.title = document.title === notice ? pageTitle : notice;
	};
	const timer = setInterval( blink, BLINK_INTERVAL );
	const stopWhenBack = () => {
		if ( ! isAway() ) {
			stopBlinking?.();
		}
	};

	stopBlinking = () => {
		stopBlinking = undefined;
		clearInterval( timer );
		window.removeEventListener( 'focus', stopWhenBack );
		document.removeEventListener( 'visibilitychange', stopWhenBack );
		if ( document.title === notice ) {
			document.title = pageTitle;
		}
	};

	window.addEventListener( 'focus', stopWhenBack );
	document.addEventListener( 'visibilitychange', stopWhenBack );
	blink();
}
