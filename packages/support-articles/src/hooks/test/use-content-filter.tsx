/**
 * @vitest-environment jsdom
 */

import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useContentFilter } from '../use-content-filter';

const mockNavigate = vi.fn();
let mockLink = 'https://wordpress.com/support/plugins/';

vi.mock( 'react-router-dom', () => ( {
	useNavigate: () => mockNavigate,
	useSearchParams: () => [ new URLSearchParams( { link: mockLink } ) ],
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

	it( 'keeps links between WooCommerce.com docs in the Help Center', () => {
		const pageUrl = window.location.href;
		jsdom.reconfigure( { url: 'https://woocommerce.com/my-account/' } );
		mockLink = 'https://woocommerce.com/document/woopayments/payouts/';
		const node = document.createElement( 'div' );
		node.innerHTML =
			'<a id="doc" target="_blank" href="/document/woopayments/managing-money/#payouts">Money</a>' +
			`<a id="section" href="${ mockLink }#schedule">Schedule</a>` +
			'<a id="product" href="https://woocommerce.com/products/woopayments/">WooPayments</a>' +
			'<a id="image" href="https://woocommerce.com/wp-content/uploads/a.png"><img src="a.png"></a>';
		renderHook( () => useContentFilter( node, '', true ) );
		node.querySelector< HTMLElement >( '#doc' )?.click();

		expect( mockNavigate ).toHaveBeenCalledWith(
			`/post?link=${ encodeURIComponent(
				'https://woocommerce.com/document/woopayments/managing-money/#payouts'
			) }`
		);
		expect( target( node, 'doc' ) ).toBeNull();
		expect( target( node, 'section' ) ).toBeNull();
		expect( target( node, 'product' ) ).toBe( '_blank' );
		expect( node.querySelector( '#image' ) ).toBeNull();
		expect( node.querySelector( 'img' ) ).not.toBeNull();
		jsdom.reconfigure( { url: pageUrl } );
	} );

	it.each( [
		[
			'an older Wistia embed',
			'<figure><div class="wp-block-embed__wrapper"><div class="wistia_responsive_padding"><div class="wistia_embed wistia_async_abc123 dnt=1" style="width:788px"></div></div></div></figure>',
			'https://fast.wistia.net/embed/iframe/abc123?dnt=1',
		],
		[
			'a Wistia player outside an embed block',
			'<wistia-player media-id="abc123"></wistia-player>',
			'https://fast.wistia.net/embed/iframe/abc123?dnt=1',
		],
		[
			'a YouTube video outside an embed block',
			'<span><iframe class="youtube-player" width="980" src="https://www.youtube.com/embed/xyz"></iframe></span>',
			'https://www.youtube.com/embed/xyz',
		],
	] )( 'shows %s in a frame that fits a WooCommerce.com doc', ( _, html, src ) => {
		const pageUrl = window.location.href;
		jsdom.reconfigure( { url: 'https://woocommerce.com/my-account/' } );
		mockLink = 'https://woocommerce.com/document/how-to-get-help/';
		const node = document.createElement( 'div' );
		node.innerHTML = html;
		renderHook( () => useContentFilter( node, '', true ) );

		expect( node.querySelectorAll( 'iframe' ) ).toHaveLength( 1 );
		expect( node.querySelector( '.wp-block-embed__wrapper > iframe' )?.getAttribute( 'src' ) ).toBe(
			src
		);
		expect( node.querySelector( '.wistia_embed, wistia-player' ) ).toBeNull();
		jsdom.reconfigure( { url: pageUrl } );
	} );
} );
