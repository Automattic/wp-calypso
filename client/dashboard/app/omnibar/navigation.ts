import { useRouter } from '@tanstack/react-router';
import { useOmnibarEvent } from './events';
import type { OmnibarNode } from '@automattic/omnibar';

/**
 * Returns the in-app location the router can open for a click on an omnibar link, or `null` when
 * the browser should follow the link: another origin, a new tab, or a modified click.
 */
export function getOmnibarLinkLocation(
	event: Pick< React.MouseEvent, 'button' | 'metaKey' | 'altKey' | 'ctrlKey' | 'shiftKey' >,
	{ href, target }: Pick< OmnibarNode, 'href' | 'target' >,
	basepath: string
): string | null {
	if (
		! href ||
		( target && target !== '_self' ) ||
		event.button !== 0 ||
		event.metaKey ||
		event.altKey ||
		event.ctrlKey ||
		event.shiftKey
	) {
		return null;
	}

	const url = new URL( href, window.location.href );
	if ( url.origin !== window.location.origin ) {
		return null;
	}

	const normalizedBasepath = basepath.replace( /\/$/, '' );
	if (
		normalizedBasepath &&
		url.pathname !== normalizedBasepath &&
		! url.pathname.startsWith( `${ normalizedBasepath }/` )
	) {
		return null;
	}

	return url.pathname + url.search + url.hash;
}

/**
 * Opens the omnibar's in-app links with the router instead of reloading the page. The omnibar
 * renders in its own React root, so it hands the clicks over through the omnibar events.
 */
export function useOmnibarLinkNavigation() {
	const router = useRouter();

	useOmnibarEvent( 'linkClick', ( { event, node } ) => {
		const location = getOmnibarLinkLocation( event, node, router.basepath );
		if ( location === null ) {
			return;
		}
		event.preventDefault();
		router.navigate( { href: location } );
	} );
}
