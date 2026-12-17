/** @vitest-environment jsdom */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import EmailedLoginLinkExpired from '../emailed-login-link-expired';

describe( 'EmailedLoginLinkExpired', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	test.each( [
		[ 'a regular login link', '/read', [ [ '/home' ] ] ],
		[ 'a subscription confirmation link', 'https://subscribe.wordpress.com/?activate=abc123', [] ],
	] )(
		'handles the home redirect for %s with a different signed-in email',
		( _, redirectTo, redirects ) => {
			renderWithProvider(
				<EmailedLoginLinkExpired emailAddress="bob@example.com" redirectTo={ redirectTo } />,
				{
					initialState: { currentUser: { id: 1, user: { ID: 1, email: 'alice@example.com' } } },
				}
			);

			vi.advanceTimersByTime( 3500 );

			expect( vi.mocked( browserLocation.replace ).mock.calls ).toEqual( redirects );
		}
	);
} );
