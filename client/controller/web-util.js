import { createRoot, hydrateRoot } from 'react-dom/client';
import { withNavigationComplete } from 'calypso/lib/bilmur-spa/calypso-router';

// The classic Calypso app mounts into a single, long-lived `#wpcom` container.
// `createRoot`/`hydrateRoot` must be called exactly once per container; every
// subsequent route navigation reuses the same root via `root.render()`. (The
// legacy `ReactDOM.render`/`hydrate` APIs were idempotent per container, so the
// previous implementation could call them on every navigation.)
let root;

function getLayout( context ) {
	return withNavigationComplete( context );
}

/**
 * The Vite dev server's Document hides server-rendered markup until its styles are injected.
 * `import.meta.hot` is only set there, so every other build drops this.
 */
export function revealServerRenderedMarkup() {
	if ( import.meta.hot ) {
		document.documentElement.removeAttribute( 'data-calypso-unstyled' );
	}
}

export function render( context ) {
	if ( ! root ) {
		root = createRoot( document.getElementById( 'wpcom' ) );
	}
	root.render( getLayout( context ) );
	revealServerRenderedMarkup();
}

export function hydrate( context ) {
	if ( ! root ) {
		root = hydrateRoot( document.getElementById( 'wpcom' ), getLayout( context ) );
	} else {
		root.render( getLayout( context ) );
	}
	revealServerRenderedMarkup();
}
