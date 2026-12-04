/**
 * @vitest-environment jsdom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useSharpSiteIcon from '../use-sharp-site-icon';

type FakeImage = {
	naturalWidth: number;
	naturalHeight: number;
	src: string;
	onload: ( () => void ) | null;
	onerror: ( () => void ) | null;
};

const ICON_URL = 'https://example.files.wordpress.com/icon.png';

describe( 'useSharpSiteIcon', () => {
	let images: FakeImage[];

	beforeEach( () => {
		images = [];
		vi.stubGlobal(
			'Image',
			vi.fn( function ( this: FakeImage ) {
				this.naturalWidth = 0;
				this.naturalHeight = 0;
				this.src = '';
				this.onload = null;
				this.onerror = null;
				images.push( this );
			} )
		);
	} );

	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	const load = ( width: number, height: number ) =>
		act( () => {
			images[ 0 ].naturalWidth = width;
			images[ 0 ].naturalHeight = height;
			images[ 0 ].onload?.();
		} );

	it( 'keeps an icon large enough to fill the tile', () => {
		const { result } = renderHook( () => useSharpSiteIcon( ICON_URL, 116 ) );
		expect( result.current ).toBe( ICON_URL );

		load( 240, 240 );
		expect( result.current ).toBe( ICON_URL );
	} );

	it( 'drops a favicon smaller than the tile', () => {
		const { result } = renderHook( () => useSharpSiteIcon( ICON_URL, 116 ) );

		load( 64, 64 );
		expect( result.current ).toBeNull();
	} );

	it( 'keeps a wide logo whose longer side fills the tile', () => {
		const { result } = renderHook( () => useSharpSiteIcon( ICON_URL, 116 ) );

		load( 240, 60 );
		expect( result.current ).toBe( ICON_URL );
	} );

	it( 'drops an icon that fails to load', () => {
		const { result } = renderHook( () => useSharpSiteIcon( ICON_URL, 116 ) );

		act( () => images[ 0 ].onerror?.() );
		expect( result.current ).toBeNull();
	} );

	it( 'keeps an SVG without intrinsic dimensions', () => {
		const { result } = renderHook( () => useSharpSiteIcon( ICON_URL, 116 ) );

		load( 0, 0 );
		expect( result.current ).toBe( ICON_URL );
	} );

	it( 'checks the new icon when the URL changes', () => {
		const { result, rerender } = renderHook( ( { url } ) => useSharpSiteIcon( url, 116 ), {
			initialProps: { url: ICON_URL },
		} );
		load( 32, 32 );
		expect( result.current ).toBeNull();

		const largeUrl = 'https://example.files.wordpress.com/large.png';
		rerender( { url: largeUrl } );
		expect( result.current ).toBe( largeUrl );
	} );

	it( 'returns null without an icon', () => {
		const { result } = renderHook( () => useSharpSiteIcon( null, 116 ) );
		expect( result.current ).toBeNull();
		expect( images ).toHaveLength( 0 );
	} );
} );
