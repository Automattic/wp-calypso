/** @vitest-environment jsdom */
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import EmailedLoginLinkExpired from '../emailed-login-link-expired';

describe( 'EmailedLoginLinkExpired', () => {
	const replaceLocation = vi.fn();

	beforeEach( () => {
		vi.useFakeTimers();
		replaceLocation.mockClear();
		vi.stubGlobal( 'location', { ...window.location, replace: replaceLocation } );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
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

			expect( replaceLocation.mock.calls ).toEqual( redirects );
		}
	);
} );
