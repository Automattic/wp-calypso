/**
 * @vitest-environment jsdom
 */
import { getEmptyResponseCart } from '@automattic/shopping-cart';
import { render, renderHook, screen } from '@testing-library/react';
import { useTranslate } from 'i18n-calypso';
import { vi } from 'vitest';
import { validateContactDetails } from '../lib/contact-validation';
import { mockUserSignupValidationEndpoint } from './util';
import type { ManagedContactDetails } from '@automattic/wpcom-checkout';
import type { ReactNode } from 'react';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

describe( 'the sign-in link for an email that has an account', () => {
	it.each( [
		[ 'brings back the cart kept in the browser', false, 'no-user' ],
		[ 'leaves domain signup to the cart it keeps in the tab', true, null ],
	] )( '%s', async ( _name, isDomainSignup, cart ) => {
		mockUserSignupValidationEndpoint( () => [
			200,
			{ success: false, messages: { email: { taken: 'Taken' } } },
		] );
		const showErrorMessage = vi.fn();

		await validateContactDetails(
			{ email: { value: 'buyer@example.com' } } as ManagedContactDetails,
			true,
			getEmptyResponseCart(),
			showErrorMessage,
			vi.fn(),
			vi.fn(),
			renderHook( () => useTranslate() ).result.current,
			true,
			() => 'https://wordpress.com/checkout/no-site?isDomainOnly=1&cart=no-user',
			isDomainSignup
		);

		render( <>{ showErrorMessage.mock.calls[ 0 ][ 0 ] as ReactNode }</> );
		const link = screen.getByRole( 'link', { name: 'please log in' } );
		const loginUrl = new URL( link.getAttribute( 'href' ) ?? '', 'https://wordpress.com' );
		const returnUrl = new URL(
			loginUrl.searchParams.get( 'redirect_to' ) ?? '',
			'https://wordpress.com'
		);
		expect( returnUrl.pathname ).toBe( '/checkout/no-site' );
		expect( returnUrl.searchParams.get( 'isDomainOnly' ) ).toBe( '1' );
		expect( returnUrl.searchParams.get( 'flow' ) ).toBe( 'coming_from_login' );
		expect( returnUrl.searchParams.get( 'cart' ) ).toBe( cart );
	} );
} );
