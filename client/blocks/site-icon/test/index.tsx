/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { describe, expect, it } from 'vitest';
import { SiteIcon } from '../index';
import type { ReactNode } from 'react';

const ICON_URL = 'https://example.files.wordpress.com/icon.png';

const renderIcon = ( props: Partial< Parameters< typeof SiteIcon >[ 0 ] > = {} ) => {
	const store = configureStore()( { ui: {}, sites: { items: {} } } );
	return render( <SiteIcon iconUrl={ ICON_URL } size={ 116 } alt="Site" { ...props } />, {
		wrapper: ( { children }: { children: ReactNode } ) => (
			<Provider store={ store }>{ children }</Provider>
		),
	} );
};

const loadImage = ( width: number, height: number ) => {
	const image = screen.getByRole( 'img', { name: 'Site' } ) as HTMLImageElement;
	Object.defineProperty( image, 'naturalWidth', { value: width } );
	Object.defineProperty( image, 'naturalHeight', { value: height } );
	fireEvent.load( image );
};

describe( 'SiteIcon hideSmallIcon', () => {
	it.each( [
		[ 'an icon large enough to fill the tile', 240, 240 ],
		[ 'a wide logo whose longer side fills the tile', 240, 60 ],
		[ 'an SVG without intrinsic dimensions', 0, 0 ],
	] )( 'keeps %s', ( _label, width, height ) => {
		renderIcon( { hideSmallIcon: true } );
		loadImage( width, height );
		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );

	it( 'shows the placeholder instead of an icon smaller than the tile', () => {
		const { container } = renderIcon( { hideSmallIcon: true } );
		loadImage( 64, 64 );
		expect( screen.queryByRole( 'img', { name: 'Site' } ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.site-icon' ) ).toHaveClass( 'is-blank' );
	} );

	it( 'shows the placeholder instead of an icon that fails to load', () => {
		const { container } = renderIcon( { hideSmallIcon: true } );
		fireEvent.error( screen.getByRole( 'img', { name: 'Site' } ) );
		expect( screen.queryByRole( 'img', { name: 'Site' } ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.site-icon' ) ).toHaveClass( 'is-blank' );
	} );

	it( 'shows a new icon when the URL changes after a small one was hidden', () => {
		const { rerender } = renderIcon( { hideSmallIcon: true } );
		loadImage( 32, 32 );

		rerender(
			<SiteIcon
				iconUrl="https://example.files.wordpress.com/large.png"
				size={ 116 }
				alt="Site"
				hideSmallIcon
			/>
		);

		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );

	it( 'leaves small icons alone without the prop', () => {
		renderIcon();
		loadImage( 64, 64 );
		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );
} );
