/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { render } from '../../../test-utils';
import { AppProvider, APP_CONTEXT_DEFAULT_CONFIG } from '../../context';
import { GiftSidebarPromo } from '../gift-sidebar-promo';

const mockState = vi.hoisted( () => ( { flag: true, isDesktop: true, isBlackFriday: false } ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/calypso-config' ) >();
	const isEnabled = ( key: string ) =>
		key === 'wpcom-gift/dashboard-promo' ? mockState.flag : actual.isEnabled( key );
	return { ...actual, default: Object.assign( actual.default, { isEnabled } ), isEnabled };
} );

vi.mock( '@wordpress/compose', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/compose' ) >() ),
	useViewportMatch: () => mockState.isDesktop,
} ) );

vi.mock( 'calypso/lib/promotions/black-friday-2026', () => ( {
	isBlackFriday2026Active: () => mockState.isBlackFriday,
} ) );

function renderPromo( state: Partial< typeof mockState > = {} ) {
	Object.assign( mockState, { flag: true, isDesktop: true, isBlackFriday: false }, state );
	render(
		<AppProvider config={ APP_CONTEXT_DEFAULT_CONFIG }>
			<GiftSidebarPromo />
		</AppProvider>
	);
}

describe( '<GiftSidebarPromo>', () => {
	test( 'links to the gift landing page', () => {
		renderPromo();

		expect( screen.getByRole( 'link', { name: /Gift a place on the web/ } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/gift-a-website/'
		);
	} );

	test.each( [ { flag: false }, { isDesktop: false }, { isBlackFriday: true } ] )(
		'renders nothing with %o',
		( state ) => {
			renderPromo( state );

			expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		}
	);
} );
