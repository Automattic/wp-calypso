import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { submitSignupStep } from '../actions';

vi.mock( 'calypso/state/analytics/actions', () => ( {
	recordTracksEvent: vi.fn( () => ( { type: 'ANALYTICS_EVENT_RECORD' } ) ),
} ) );
vi.mock( '@automattic/viewport', () => ( {
	resolveDeviceTypeByViewPort: () => 'desktop',
} ) );

describe( 'submitSignupStep', () => {
	it.each( [ 'user', 'user-social' ] )(
		'keeps redirects out of %s telemetry only',
		( stepName ) => {
			const dispatch = vi.fn();
			const dependencies = {
				redirect: 'https://public-api.wordpress.com/oauth2-1/authorize/?state=fixture',
				oauth2_redirect: 'https://public-api.wordpress.com/oauth2/authorize/?state=fixture',
				sanitizedRedirect: '/home',
				is_new_account: true,
			};

			submitSignupStep( { stepName }, dependencies )( dispatch, () => ( {} ) );

			const [ , properties ] = vi.mocked( recordTracksEvent ).mock.lastCall;
			expect( properties ).toMatchObject( { step: stepName, is_new_account: true } );
			expect( properties ).not.toHaveProperty( 'redirect' );
			expect( properties ).not.toHaveProperty( 'oauth_2_redirect' );
			expect( properties ).not.toHaveProperty( 'sanitized_redirect' );
			expect( dispatch.mock.lastCall[ 0 ].step.providedDependencies ).toEqual( dependencies );
		}
	);

	it( 'keeps non-OAuth signup destinations and the existing property names', () => {
		submitSignupStep(
			{ stepName: 'user-social' },
			{ redirect: '/home', oauth2_redirect: '/setup/wooexpress' }
		)( vi.fn(), () => ( {} ) );
		expect( recordTracksEvent ).toHaveBeenLastCalledWith(
			'calypso_signup_actions_submit_step',
			expect.objectContaining( { redirect: '/home', oauth_2_redirect: '/setup/wooexpress' } )
		);
	} );

	it.each( [
		'/oauth2/authorize?state=fixture',
		'0@https://public-api.wordpress.com/oauth2/authorize?state=fixture',
		'https://wordpress.com/oauth2/authorize?state=fixture',
		'https://public-api.wordpress.com/oauth2-1/authenticate/?state=fixture',
		'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=fixture',
		'https://wordpress.com/log-in/chatgpt/connector?resume=fixture',
	] )( 'omits nested OAuth destinations from both properties (case %#)', ( target ) => {
		const login = '/log-in?redirect_to=' + encodeURIComponent( target );
		const signup = '/start/account?unrelated=%&redirect_to=' + encodeURIComponent( login );
		submitSignupStep( { stepName: 'user' }, { redirect: signup, oauth2_redirect: login } )(
			vi.fn(),
			() => ( {} )
		);
		const [ , properties ] = vi.mocked( recordTracksEvent ).mock.lastCall;
		expect( properties ).not.toHaveProperty( 'redirect' );
		expect( properties ).not.toHaveProperty( 'oauth_2_redirect' );
	} );

	it( 'omits the relative Calypso consent path from signup telemetry', () => {
		const redirect = '/oauth2/authorize?state=fixture';
		submitSignupStep( { stepName: 'user' }, { redirect } )( vi.fn(), () => ( {} ) );
		expect( vi.mocked( recordTracksEvent ).mock.lastCall[ 1 ] ).not.toHaveProperty( 'redirect' );
	} );

	it( 'keeps unrelated redirects even beside an OAuth dependency', () => {
		const redirect = 'https://public-api.wordpress.com.example/oauth2-1/authorize/';
		const oauth2_redirect = 'https://public-api.wordpress.com/oauth2/authorize/';
		submitSignupStep( { stepName: 'user' }, { redirect, oauth2_redirect } )(
			vi.fn(),
			() => ( {} )
		);
		const [ , properties ] = vi.mocked( recordTracksEvent ).mock.lastCall;
		expect( properties.redirect ).toBe( redirect );
		expect( properties ).not.toHaveProperty( 'oauth_2_redirect' );
	} );

	it( 'records cart items as their product slugs', () => {
		submitSignupStep(
			{ stepName: 'plans-site-selected' },
			{
				cartItems: [ { product_slug: 'business-bundle' }, { product_slug: 'jetpack_backup' } ],
			}
		)( vi.fn(), () => ( {} ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_signup_actions_submit_step',
			expect.objectContaining( {
				step: 'plans-site-selected',
				cart_items: 'business-bundle,jetpack_backup',
			} )
		);
	} );
} );
