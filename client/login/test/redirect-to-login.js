/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import redirectLoggedIn from 'calypso/login/redirect-logged-in/index.web';
import { getCurrentUserEmail, isUserLoggedIn } from 'calypso/state/current-user/selectors';

vi.mock( 'calypso/state/current-user/selectors', () => ( {
	getCurrentUserEmail: vi.fn(),
	isUserLoggedIn: vi.fn(),
} ) );

describe( 'redirectLoggedIn', () => {
	let context;
	let next;
	const magicLinkOptions = { allowSubscriptionAccountSwitch: true };

	describe( 'when user is logged in', () => {
		beforeEach( () => {
			vi.resetAllMocks();
			isUserLoggedIn.mockReturnValue( true );

			context = {
				store: {
					getState: vi.fn(),
				},
				query: {},
			};
			next = vi.fn();

			jsdom.reconfigure( { url: 'https://wordpress.com/' } );
			vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		} );

		afterEach( () => {
			vi.restoreAllMocks();
			jsdom.reconfigure( { url: 'https://example.com/' } );
		} );

		test( 'should redirect home when no redirect is passed', () => {
			redirectLoggedIn( { ...context, query: {} }, next );
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( '/home' );
		} );

		test( 'should redirect home when bare root is passed', () => {
			isUserLoggedIn.mockReturnValue( true );
			redirectLoggedIn( { ...context, query: { redirect_to: '/' } }, next );
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( '/home' );
		} );

		test( 'should redirect home when bare root carries a query or hash', () => {
			isUserLoggedIn.mockReturnValue( true );
			redirectLoggedIn( { ...context, query: { redirect_to: '/?source=magic-login' } }, next );
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( '/home' );

			redirectLoggedIn( { ...context, query: { redirect_to: '/#section' } }, next );
			expect( browserLocation.assign ).toHaveBeenCalledTimes( 2 );
			expect( browserLocation.assign ).toHaveBeenLastCalledWith( '/home' );
		} );

		test( 'should redirect home when invalid internal url is passed', () => {
			isUserLoggedIn.mockReturnValue( true );
			redirectLoggedIn( { ...context, query: { redirect_to: '////test.com' } }, next );
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( '/home' );
		} );

		test( 'should redirect according to valid internal redirect_to', () => {
			isUserLoggedIn.mockReturnValue( true );
			redirectLoggedIn( { ...context, query: { redirect_to: '/home' } }, next );
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( '/home' );
		} );

		test( 'should redirect home when invalid external url is provided', () => {
			isUserLoggedIn.mockReturnValue( true );
			redirectLoggedIn( { ...context, query: { redirect_to: 'invalid-external-url' } }, next );
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( '/home' );
		} );

		test( 'should redirect according to allowed external url', () => {
			isUserLoggedIn.mockReturnValue( true );
			redirectLoggedIn(
				{ ...context, query: { redirect_to: 'https://agencies.automattic.com' } },
				next
			);
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith(
				'https://agencies.automattic.com'
			);
		} );

		test( 'redirects to homepage when not allowed external url is provided', () => {
			isUserLoggedIn.mockReturnValue( true );
			redirectLoggedIn( { ...context, query: { redirect_to: 'https://test.com' } }, next );
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( '/home' );
		} );

		test( 'redirects outside magic-link use even when a subscription confirmation email differs', () => {
			getCurrentUserEmail.mockReturnValue( 'alice@example.com' );
			const redirectTo = 'https://subscribe.wordpress.com/?email=bob%40example.com&activate=abc123';

			redirectLoggedIn(
				{ ...context, query: { email: 'bob@example.com', redirect_to: redirectTo } },
				next
			);

			expect( next ).not.toHaveBeenCalled();
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( redirectTo );
		} );

		test( 'calls next without redirecting for a confirm-subscription link targeting a different email', () => {
			getCurrentUserEmail.mockReturnValue( 'alice@example.com' );
			const query = {
				email: 'bob@example.com',
				redirect_to: 'https://subscribe.wordpress.com/?email=bob%40example.com&activate=abc123',
			};

			redirectLoggedIn(
				{
					...context,
					querystring: new URLSearchParams( query ).toString(),
					state: {},
					query,
				},
				next,
				magicLinkOptions
			);

			expect( next ).toHaveBeenCalledTimes( 1 );
			expect( browserLocation.assign ).not.toHaveBeenCalled();
		} );

		test( 'redirects to subscribe.wordpress.com when the confirm-subscription email matches the logged-in user', () => {
			getCurrentUserEmail.mockReturnValue( 'Alice@Example.com' );
			const redirectTo =
				'https://subscribe.wordpress.com/?email=alice%40example.com&activate=abc123';

			redirectLoggedIn(
				{
					...context,
					query: {
						email: 'alice@example.com',
						redirect_to: redirectTo,
					},
				},
				next,
				magicLinkOptions
			);

			expect( next ).not.toHaveBeenCalled();
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( redirectTo );
		} );

		test( 'calls next without redirecting when confirm-subscription params are in context.state', () => {
			getCurrentUserEmail.mockReturnValue( 'alice@example.com' );

			redirectLoggedIn(
				{
					...context,
					querystring: '',
					query: {},
					state: {
						email: 'bob@example.com',
						redirect_to: 'https://subscribe.wordpress.com/?email=bob%40example.com&activate=abc123',
					},
				},
				next,
				magicLinkOptions
			);

			expect( next ).toHaveBeenCalledTimes( 1 );
			expect( browserLocation.assign ).not.toHaveBeenCalled();
		} );

		test( 'redirects when top-level email param is absent', () => {
			getCurrentUserEmail.mockReturnValue( 'alice@example.com' );
			const redirectTo = 'https://subscribe.wordpress.com/?email=bob%40example.com&activate=abc123';

			redirectLoggedIn(
				{
					...context,
					query: {
						redirect_to: redirectTo,
					},
				},
				next,
				magicLinkOptions
			);

			expect( next ).not.toHaveBeenCalled();
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( redirectTo );
		} );

		test( 'redirects when subscribe.wordpress.com redirect_to has no activate parameter', () => {
			getCurrentUserEmail.mockReturnValue( 'alice@example.com' );
			const redirectTo = 'https://subscribe.wordpress.com/?email=bob%40example.com';

			redirectLoggedIn(
				{
					...context,
					query: {
						email: 'bob@example.com',
						redirect_to: redirectTo,
					},
				},
				next,
				magicLinkOptions
			);

			expect( next ).not.toHaveBeenCalled();
			expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( redirectTo );
		} );
	} );
} );
