/**
 * @vitest-environment jsdom
 */

import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useContentFilter } from '../use-content-filter';

vi.mock( 'react-router-dom', () => ( {
	useNavigate: () => vi.fn(),
	useSearchParams: () => [
		new URLSearchParams( { link: 'https://wordpress.com/support/plugins/' } ),
	],
} ) );

vi.mock( '@wordpress/compose', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/compose' ) >() ),
	useViewportMatch: () => false,
} ) );

vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/data' ) >() ),
	useDispatch: () => ( { setIsMinimized: vi.fn() } ),
} ) );

function filter( openLinksInNewTab: boolean ): HTMLDivElement {
	const node = document.createElement( 'div' );
	// The support site marks links to the app the Help Center usually runs in to open a new tab.
	node.innerHTML =
		`<a id="app" href="${ window.location.origin }/plans/" target="_blank">Plans</a>` +
		'<a id="other" href="https://example.com/">Elsewhere</a>' +
		'<a id="guide" href="https://wordpress.com/support/domains/">Domains</a>' +
		'<a id="email" href="mailto:someone@example.com">Email</a>';
	renderHook( () => useContentFilter( node, '', openLinksInNewTab ) );

	return node;
}

const target = ( node: HTMLElement, id: string ) =>
	node.querySelector( `#${ id }` )?.getAttribute( 'target' );

describe( 'useContentFilter', () => {
	it( 'lets a link to the app the Help Center runs in load in place', () => {
		const node = filter( false );

		expect( target( node, 'app' ) ).toBeNull();
		expect( target( node, 'other' ) ).toBeNull();
	} );

	it( 'opens every link but a guide in a new tab where none can load in place', () => {
		const node = filter( true );

		expect( target( node, 'app' ) ).toBe( '_blank' );
		expect( target( node, 'other' ) ).toBe( '_blank' );
		// Both are marked as leaving, as any link that opens a new tab is.
		expect( node.querySelectorAll( '.help-center-external-link-icon' ) ).toHaveLength( 2 );
		expect( target( node, 'guide' ) ).toBeNull();
		expect( target( node, 'email' ) ).toBeNull();
	} );
} );
