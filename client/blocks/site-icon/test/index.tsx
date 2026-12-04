/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { describe, expect, it } from 'vitest';
import { SiteIcon } from '../index';

const ICON_URL = 'https://example.files.wordpress.com/icon.png';

const renderIcon = ( props: Partial< Parameters< typeof SiteIcon >[ 0 ] > = {} ) => {
	const store = configureStore()( { ui: {}, sites: { items: {} } } );
	return render(
		<Provider store={ store }>
			<SiteIcon iconUrl={ ICON_URL } size={ 116 } alt="Site" { ...props } />
		</Provider>
	);
};

const loadImage = ( width: number, height: number ) => {
	const image = screen.getByRole( 'img', { name: 'Site' } ) as HTMLImageElement;
	Object.defineProperty( image, 'naturalWidth', { value: width } );
	Object.defineProperty( image, 'naturalHeight', { value: height } );
	fireEvent.load( image );
};

describe( 'SiteIcon hideSmallIcon', () => {
	it( 'keeps an icon large enough to fill the tile', () => {
		renderIcon( { hideSmallIcon: true } );
		loadImage( 240, 240 );
		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );

	it( 'shows the placeholder instead of an icon smaller than the tile', () => {
		const { container } = renderIcon( { hideSmallIcon: true } );
		loadImage( 64, 64 );
		expect( screen.queryByRole( 'img', { name: 'Site' } ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.site-icon' ) ).toHaveClass( 'is-blank' );
	} );

	it( 'keeps a wide logo whose longer side fills the tile', () => {
		renderIcon( { hideSmallIcon: true } );
		loadImage( 240, 60 );
		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );

	it( 'keeps an SVG without intrinsic dimensions', () => {
		renderIcon( { hideSmallIcon: true } );
		loadImage( 0, 0 );
		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );

	it( 'shows the placeholder instead of an icon that fails to load', () => {
		const { container } = renderIcon( { hideSmallIcon: true } );
		fireEvent.error( screen.getByRole( 'img', { name: 'Site' } ) );
		expect( screen.queryByRole( 'img', { name: 'Site' } ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.site-icon' ) ).toHaveClass( 'is-blank' );
	} );

	it( 'checks a new icon when the URL changes', () => {
		const { rerender } = renderIcon( { hideSmallIcon: true } );
		loadImage( 32, 32 );

		const store = configureStore()( { ui: {}, sites: { items: {} } } );
		rerender(
			<Provider store={ store }>
				<SiteIcon
					iconUrl="https://example.files.wordpress.com/large.png"
					size={ 116 }
					alt="Site"
					hideSmallIcon
				/>
			</Provider>
		);
		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );

	it( 'leaves small icons alone without the prop', () => {
		renderIcon();
		loadImage( 64, 64 );
		expect( screen.getByRole( 'img', { name: 'Site' } ) ).toBeVisible();
	} );
} );
