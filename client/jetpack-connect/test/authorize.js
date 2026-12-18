/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import deepFreeze from 'deep-freeze';
import { translate } from 'i18n-calypso';
import { vi } from 'vitest';
import documentHeadReducer from 'calypso/state/document-head/reducer';
import * as isUserConnectedActions from 'calypso/state/jetpack-connect/actions/is-user-connected';
import purchasesReducer from 'calypso/state/purchases/reducer';
import siteConnectionReducer from 'calypso/state/site-connection/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from '../../../client/test-helpers/testing-library';
import { JetpackAuthorize } from '../authorize';
import { JPC_A4A_PATH, JPC_PATH_PLANS } from '../constants';
import { OFFER_RESET_FLOW_TYPES } from '../flow-types';
import {
	clearAuthApproval,
	getPersistedAuthApproval,
	isAuthApprovalPersisted,
	isCalypsoStartedConnection,
	persistAuthApproval,
	persistSession,
} from '../persistence-utils';

const noop = () => {};
const CLIENT_ID = 98765;
const SITE_SLUG = 'an.example.site';
const USERNAME = 'auser';
const STATE = '1';
const USER_EMAIL = `email@${ SITE_SLUG }`;
const DEFAULT_PROPS = deepFreeze( {
	authAttempts: 0,
	authorizationData: {
		authorizeError: false,
		authorizeSuccess: false,
		clientId: CLIENT_ID,
		clientNotResponding: true,
		isAuthorizing: false,
		timestamp: 1509368045859,
		userAlreadyConnected: false,
	},
	authorize: noop,
	authQuery: {
		blogname: 'Example Blog',
		clientId: CLIENT_ID,
		closeWindowAfterLogin: false,
		closeWindowAfterAuthorize: false,
		from: 'banner-44-slide-1-dashboard',
		homeUrl: `http://${ SITE_SLUG }`,
		jpVersion: '5.4',
		nonce: 'fooBarNonce',
		redirectAfterAuth: `http://${ SITE_SLUG }/wp-admin/admin.php?page=jetpack`,
		redirectUri: `http://${ SITE_SLUG }/wp-admin/admin.php?page=jetpack&action=authorize&_wpnonce=fooBarNonce&redirect=http%3A%2F%2F${ SITE_SLUG }%2Fwp-admin%2Fadmin.php%3Fpage%3Djetpack`,
		scope: 'administrator:fooBarBaz',
		secret: 'fooBarSecret',
		site: `http://${ SITE_SLUG }`,
		siteIcon: '',
		siteUrl: `http://${ SITE_SLUG }`,
		state: STATE,
		userEmail: USER_EMAIL,
	},
	hasExpiredSecretError: false,
	hasXmlrpcError: false,
	isAlreadyOnSitesList: false,
	isCheckingUserConnection: false,
	isFetchingAuthorizationSite: false,
	isFetchingSites: false,
	recordTracksEvent: noop,
	retryAuth: noop,
	siteSlug: SITE_SLUG,
	translate: ( string ) => string,
	user: {
		display_name: "A User's Name",
		email: USER_EMAIL,
		email_verified: true,
		username: USERNAME,
	},
	partnerSlug: null,
	selectedPlanSlug: null,
	siteHasJetpackPaidProduct: false,
	userAlreadyConnected: false,
	userHasUnattachedLicenses: false,
} );

function renderWithRedux( ui ) {
	return renderWithProvider( ui, {
		reducers: {
			ui: uiReducer,
			documentHead: documentHeadReducer,
			purchases: purchasesReducer,
			siteConnection: siteConnectionReducer,
		},
	} );
}

let windowOpenSpy;

beforeEach( () => {
	windowOpenSpy = vi.spyOn( global.window, 'open' ).mockImplementation( vi.fn() );
} );

afterEach( () => {
	windowOpenSpy?.mockRestore();
	clearAuthApproval();
} );

describe( 'JetpackAuthorize', () => {
	describe( 'unified migration connection', () => {
		const authQuery = {
			...DEFAULT_PROPS.authQuery,
			from: 'wpcom_migration_dashboard',
			plugins: [ 'wpcom-migration', 'jetpack' ],
			connectorPlugins: [ 'wpcom-migration', 'jetpack' ],
		};
		test( 'passes migration context to branding, copy, and cards', () => {
			const { container } = renderWithRedux(
				<JetpackAuthorize { ...DEFAULT_PROPS } authQuery={ authQuery } />
			);
			expect(
				container.querySelector( '.connect-screen-brand-header__logo-image' )
			).toHaveAttribute( 'src', 'jetpack-connect.svg' );
			expect( screen.getByText( /connecting your account lets you migrate/ ) ).toBeVisible();
			expect( screen.getByRole( 'article', { name: 'WordPress.com migration' } ) ).toBeVisible();
		} );
		test( 'passes migration context to secondary-admin copy', () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ { ...authQuery, hasConnectedOwner: true } }
				/>
			);
			expect( screen.getByText( /Connect your account to help migrate this site/ ) ).toBeVisible();
		} );
	} );

	test( 'renders as expected', () => {
		const { container } = renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } /> );

		expect( container ).toMatchSnapshot();
	} );

	test( 'names WooPayments in the Woo header when the core profiler sends it inside a plugin list', () => {
		renderWithRedux(
			<JetpackAuthorize
				{ ...DEFAULT_PROPS }
				authQuery={ {
					...DEFAULT_PROPS.authQuery,
					from: 'woocommerce-core-profiler',
					plugin_name: 'jetpack,woocommerce-payments',
				} }
				translate={ translate }
			/>
		);

		expect(
			screen.getByText( /features and functionality in WooPayments, you’ll first need/ )
		).toBeInTheDocument();
	} );

	test( 'falls back to generic copy in the Woo header when no plugin name is known', () => {
		renderWithRedux(
			<JetpackAuthorize
				{ ...DEFAULT_PROPS }
				authQuery={ {
					...DEFAULT_PROPS.authQuery,
					from: 'woocommerce-core-profiler',
					plugin_name: 'jetpack',
				} }
				translate={ translate }
			/>
		);

		expect(
			screen.getByText(
				/features and functionality of the extensions you’ve chosen, you’ll first need/
			)
		).toBeInTheDocument();
	} );

	test( 'should render with the connector branding when from=jetpack-connector', () => {
		const { container } = renderWithRedux(
			<JetpackAuthorize
				{ ...DEFAULT_PROPS }
				authQuery={ {
					...DEFAULT_PROPS.authQuery,
					from: 'jetpack-connector',
					plugins: [ 'jetpack', 'woocommerce' ],
					connectorPlugins: [ 'jetpack', 'woocommerce' ],
				} }
			/>
		);

		// Connector visual treatment: wrapper class is applied to the main element.
		expect(
			container.querySelector( '.jetpack-connect__authorize-form-wrapper--connector' )
		).toBeInTheDocument();

		// H1 carries the unified-flow account copy.
		expect( screen.getByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
			'Connect your account'
		);

		// Subtitle (BrandHeader description) reflects the WOO_JETPACK scenario
		// — store wording (any Woo plugin present) plus the Woo+Jetpack
		// benefit clause.
		expect(
			screen.getByText(
				'Your store is registered with WordPress.com — connecting your account gives it secure access to features from WooCommerce and Jetpack.'
			)
		).toBeInTheDocument();

		// Composite Woo + Jetpack logo is rendered (vs. the Jetpack-only fallback).
		expect( container.querySelector( '.connect-screen-brand-header__logo-image' ) ).toHaveAttribute(
			'src',
			'jetpack-connect-woo.svg'
		);

		// Features section renders one card per top-priority family. Cards
		// no longer render H3 titles — the brand name lives on each card's
		// accessible label instead.
		expect( screen.getByRole( 'article', { name: 'WooCommerce' } ) ).toBeInTheDocument();
		expect( screen.getByRole( 'article', { name: 'Jetpack' } ) ).toBeInTheDocument();
		// Each card describes its plugin in one line.
		expect(
			screen.getByText(
				'Orders, payments and analytics on WordPress.com and the Woo mobile app, plus WooPayments.'
			)
		).toBeVisible();
		expect(
			screen.getByText(
				'Real-time backups, security scanning, downtime monitoring, speed optimizations and visitor stats.'
			)
		).toBeVisible();
		// No A4A in the plugin set, so the hero layout is NOT applied —
		// Woo + Jetpack share the default 2-up grid.
		expect(
			container.querySelector( '.connect-screen-features-section.has-hero-card' )
		).not.toBeInTheDocument();
	} );

	test( 'features section gives A4A its own row with Woo standing alone beneath when only those two plugins are active', () => {
		const { container } = renderWithRedux(
			<JetpackAuthorize
				{ ...DEFAULT_PROPS }
				authQuery={ {
					...DEFAULT_PROPS.authQuery,
					from: 'jetpack-connector',
					plugins: [ 'automattic-for-agencies-client', 'woocommerce' ],
					connectorPlugins: [ 'automattic-for-agencies-client', 'woocommerce' ],
				} }
			/>
		);

		// 2-card-with-A4A scenario: both cards render, but the wrapper opts
		// into the hero layout so A4A claims the top row full-width and
		// Woo stands alone in the row below.
		expect(
			screen.getByRole( 'article', { name: 'Automattic for Agencies' } )
		).toBeInTheDocument();
		expect( screen.getByRole( 'article', { name: 'WooCommerce' } ) ).toBeInTheDocument();
		const section = container.querySelector(
			'.connect-screen-features-section.has-2-card.has-hero-card'
		);
		expect( section ).toBeInTheDocument();
		const cards = section.querySelectorAll( '.connect-screen-features-section__card' );
		expect( cards.length ).toBe( 2 );
		expect( cards[ 0 ] ).toHaveAttribute( 'aria-label', 'Automattic for Agencies' );
		expect( cards[ 1 ] ).toHaveAttribute( 'aria-label', 'WooCommerce' );
	} );

	test( 'features section stacks A4A on top with Woo + Jetpack underneath when all three families are present', () => {
		const { container } = renderWithRedux(
			<JetpackAuthorize
				{ ...DEFAULT_PROPS }
				authQuery={ {
					...DEFAULT_PROPS.authQuery,
					from: 'jetpack-connector',
					plugins: [ 'automattic-for-agencies-client', 'woocommerce', 'jetpack' ],
					connectorPlugins: [ 'automattic-for-agencies-client', 'woocommerce', 'jetpack' ],
				} }
			/>
		);

		// All three families now earn a featured card. A4A is rendered
		// first so the layout can stack it full-width on top, with Woo
		// and Jetpack sharing the row below.
		expect(
			screen.getByRole( 'article', { name: 'Automattic for Agencies' } )
		).toBeInTheDocument();
		expect( screen.getByRole( 'article', { name: 'WooCommerce' } ) ).toBeInTheDocument();
		expect( screen.getByRole( 'article', { name: 'Jetpack' } ) ).toBeInTheDocument();
		// `has-hero-card` is set whenever A4A leads the cards, even though
		// the existing `has-3-card` CSS already produces the hero look in
		// the 3-card scenario. The class stays harmless here and keeps the
		// "A4A is the lead" signal explicit.
		const cards = container.querySelectorAll(
			'.connect-screen-features-section.has-3-card.has-hero-card .connect-screen-features-section__card'
		);
		expect( cards.length ).toBe( 3 );
		expect( cards[ 0 ] ).toHaveAttribute( 'aria-label', 'Automattic for Agencies' );
	} );

	test( 'features section uses the per-plugin override for a single individual Jetpack plugin', () => {
		renderWithRedux(
			<JetpackAuthorize
				{ ...DEFAULT_PROPS }
				authQuery={ {
					...DEFAULT_PROPS.authQuery,
					from: 'jetpack-connector',
					plugins: [ 'jetpack-boost' ],
					connectorPlugins: [ 'jetpack-boost' ],
				} }
			/>
		);

		// The single-plugin override gives the card an accessible label that
		// matches the Boost-specific copy, even though all Jetpack-family
		// cards share the same Jetpack logo.
		expect( screen.getByRole( 'article', { name: 'Jetpack Boost' } ) ).toBeInTheDocument();
	} );

	describe( 'unified connection screen', () => {
		test.each( [
			'jetpack-connector',
			'jetpack-onboarding',
			'jetpack_premium_analytics_onboarding',
			'delete_connection_owner_notice',
		] )( 'from=%s shows the unified connection screen', ( from ) => {
			const { container } = renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from,
						plugins: [ 'jetpack' ],
						connectorPlugins: [ 'jetpack' ],
					} }
				/>
			);

			expect(
				container.querySelector( '.jetpack-connect__authorize-form-wrapper--connector' )
			).toBeInTheDocument();
			expect( screen.getByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
				'Connect your account'
			);
			expect( screen.getByRole( 'article', { name: 'Jetpack' } ) ).toBeInTheDocument();
			expect( screen.getByText( 'Connect account' ) ).toBeInTheDocument();
		} );

		test.each( [ 'jetpack-onboarding-wizard', 'jetpack-newsletter', 'jetpack-x_y' ] )(
			'from=%s keeps the legacy authorize card',
			( from ) => {
				const { container } = renderWithRedux(
					<JetpackAuthorize
						{ ...DEFAULT_PROPS }
						authQuery={ {
							...DEFAULT_PROPS.authQuery,
							from,
							plugins: [ 'jetpack' ],
							connectorPlugins: [ 'jetpack' ],
						} }
					/>
				);

				expect(
					container.querySelector( '.jetpack-connect__authorize-form-wrapper--connector' )
				).not.toBeInTheDocument();
				expect( container.querySelector( '.jetpack-connect__logged-in-card' ) ).toBeInTheDocument();
				expect( screen.queryByRole( 'article' ) ).not.toBeInTheDocument();
			}
		);

		test.each( [
			[ 'jetpack-connector', 'By connecting your account' ],
			[ 'jetpack-onboarding', 'By connecting your account' ],
			[ 'sso', 'By connecting your account' ],
			[ 'jetpack_premium_analytics_onboarding', 'By connecting your account' ],
			[ 'banner-44-slide-1-dashboard', 'By connecting your site' ],
		] )( 'from=%s shows the consent text "%s"', ( from, consent ) => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from,
						plugins: [ 'jetpack' ],
						connectorPlugins: [ 'jetpack' ],
					} }
				/>
			);

			expect( screen.getByText( new RegExp( consent ) ) ).toBeVisible();
		} );

		describe( 'note that the user goes back to their site', () => {
			const NOTE = /You’ll go back to your site afterwards and can disconnect anytime\./;

			const renderAuthorize = ( { authQuery, ...props } = {} ) =>
				renderWithRedux(
					<JetpackAuthorize
						{ ...DEFAULT_PROPS }
						{ ...props }
						authQuery={ {
							...DEFAULT_PROPS.authQuery,
							from: 'jetpack-connector',
							plugins: [ 'jetpack' ],
							connectorPlugins: [ 'jetpack' ],
							...authQuery,
						} }
					/>
				);

			afterEach( () => {
				window.history.replaceState( {}, '', '/' );
			} );

			test.each( [
				'jetpack-connector',
				'jetpack-onboarding',
				'jetpack_premium_analytics_onboarding',
			] )( 'shows before the consent text for from=%s', ( from ) => {
				renderAuthorize( { authQuery: { from } } );

				expect( screen.getByText( NOTE ) ).toBeVisible();
			} );

			test( 'is not shown on the legacy My Jetpack screen', () => {
				renderAuthorize( { authQuery: { from: 'my-jetpack' } } );

				expect( screen.queryByText( NOTE ) ).not.toBeInTheDocument();
			} );

			test.each( [
				[ 'the mobile app flow', { isMobileAppFlow: true } ],
				[
					'a window that closes after approval',
					{ authQuery: { closeWindowAfterAuthorize: true } },
				],
				[ 'the import flow', { fromSource: 'import' } ],
			] )( 'is not shown for %s', ( _, props ) => {
				renderAuthorize( props );

				expect( screen.queryByText( NOTE ) ).not.toBeInTheDocument();
			} );

			test.each( [ 'a8c-for-agencies', 'jetpack-manage' ] )(
				'is not shown when source=%s sends the user to Calypso',
				( source ) => {
					window.history.replaceState( {}, '', `/jetpack/connect/authorize?source=${ source }` );
					renderAuthorize();

					expect( screen.queryByText( NOTE ) ).not.toBeInTheDocument();
				}
			);
		} );

		test( 'from=my-jetpack keeps the static permissions screen', () => {
			const { container } = renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'my-jetpack',
						plugins: [ 'jetpack' ],
						connectorPlugins: [ 'jetpack' ],
					} }
				/>
			);

			expect(
				container.querySelector( '.jetpack-connect__authorize-form-wrapper--connector' )
			).not.toBeInTheDocument();
			expect( screen.getByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
				/Now let.s connect your account/
			);
			expect(
				screen.getByText( 'This connection on an.example.site allows Jetpack to:' )
			).toBeInTheDocument();
			expect( screen.queryByRole( 'article' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'secondary connection branches', () => {
		test.each( [
			'jetpack-connector',
			'jetpack-onboarding',
			'jetpack_premium_analytics_onboarding',
		] )(
			'admin secondary connection from=%s shows secondary cards and Connect account button, no blocking notice',
			( from ) => {
				renderWithRedux(
					<JetpackAuthorize
						{ ...DEFAULT_PROPS }
						authQuery={ {
							...DEFAULT_PROPS.authQuery,
							from,
							hasConnectedOwner: true,
							plugins: [ 'jetpack' ],
							connectorPlugins: [ 'jetpack' ],
							scope: 'administrator:fooBarBaz',
						} }
					/>
				);

				// Secondary admin card renders with its single management-voice bullet.
				// The "/track every change/" substring is unique to the card bullet —
				// the secondary subtitle also mentions "activity log", so a looser
				// regex would match two elements.
				expect( screen.getByRole( 'article', { name: 'Jetpack' } ) ).toBeInTheDocument();
				expect( screen.getByText( /track every change/ ) ).toBeInTheDocument();

				// The blocking "already connected by other user" notice is NOT shown.
				expect(
					screen.queryByText( /already connected to a different WordPress.com user/ )
				).not.toBeInTheDocument();

				// The Connect account button is present.
				expect( screen.getByText( 'Connect account' ) ).toBeInTheDocument();
			}
		);

		test( 'non-admin secondary connection shows no feature cards and uses simple subtitle', () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'jetpack-connector',
						hasConnectedOwner: true,
						plugins: [ 'jetpack' ],
						connectorPlugins: [ 'jetpack' ],
						scope: 'editor:fooBarBaz',
					} }
				/>
			);

			// No feature cards rendered.
			expect( screen.queryByRole( 'article' ) ).not.toBeInTheDocument();

			// Simple non-admin subtitle is shown.
			expect(
				screen.getByText( 'Connect to manage this site using your WordPress.com account.' )
			).toBeInTheDocument();
		} );

		test( 'has_connected_owner alone (no alreadyAuthorized) does not block in non-connector flows', () => {
			// Jetpack emits has_connected_owner from Manager::get_authorization_url() for every
			// flow when the site has a connection owner. Non-connector flows must treat it as a
			// no-op so legitimate secondary connections from My Jetpack proceed normally.
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'my-jetpack',
						hasConnectedOwner: true,
						plugins: [ 'jetpack' ],
						connectorPlugins: [ 'jetpack' ],
					} }
				/>
			);

			expect(
				screen.queryByText( /already connected to a different WordPress.com user/ )
			).not.toBeInTheDocument();
		} );

		test( 'legacy alreadyAuthorized still surfaces ALREADY_CONNECTED_BY_OTHER_USER in non-connector flows', () => {
			// alreadyAuthorized is now only emitted by Webhooks::handle_connect_url_redirect(),
			// which means the current WP user is already linked to a wpcom account. The notice
			// remains the right response when they land on Calypso signed in to a different one.
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'my-jetpack',
						alreadyAuthorized: true,
						plugins: [ 'jetpack' ],
						connectorPlugins: [ 'jetpack' ],
					} }
				/>
			);

			expect(
				screen.getByText( /already connected to a different WordPress.com user/ )
			).toBeInTheDocument();
		} );
	} );

	describe( 'isWooRedirect', () => {
		const isWooRedirect = new JetpackAuthorize().isWooRedirect;

		test( 'should return true for woo services', () => {
			const props = { authQuery: { from: 'woocommerce-services-auto-authorize' } };
			expect( isWooRedirect( props ) ).toBe( true );
		} );

		test( 'should return true for old woo setup wizard', () => {
			const props = { authQuery: { from: 'woocommerce-setup-wizard' } };
			expect( isWooRedirect( props ) ).toBe( true );
		} );

		test( 'should return true for legacy woo onboarding', () => {
			const props = { authQuery: { from: 'woocommerce-onboarding' } };
			expect( isWooRedirect( props ) ).toBe( true );
		} );

		test( 'returns false with non-woo from', () => {
			const props = { authQuery: { from: 'elsewhere' } };
			expect( isWooRedirect( props ) ).toBeFalsy();
		} );
	} );

	describe( 'shouldAutoAuthorize', () => {
		let authorizeMock;

		beforeEach( () => {
			authorizeMock = vi.fn();
		} );

		test( 'should not auto-authorize after an SSO login, even with an old SSO approval cookie', () => {
			document.cookie = `jetpack_sso_approved=${ CLIENT_ID }:${ USERNAME }; path=/`;

			try {
				renderWithRedux(
					<JetpackAuthorize
						{ ...DEFAULT_PROPS }
						authorize={ authorizeMock }
						authQuery={ { ...DEFAULT_PROPS.authQuery, from: 'sso' } }
					/>
				);

				expect( authorizeMock ).not.toHaveBeenCalled();
			} finally {
				document.cookie = 'jetpack_sso_approved=; max-age=0; path=/';
			}
		} );

		test( 'should not auto-authorize for WOO services', () => {
			const authQuery = {
				...DEFAULT_PROPS.authQuery,
				from: 'woocommerce-services-auto-authorize',
			};

			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorize={ authorizeMock }
					authQuery={ authQuery }
				/>
			);

			expect( authorizeMock ).not.toHaveBeenCalled();
		} );

		test( 'should not auto-authorize for WOO onboarding', () => {
			const authQuery = {
				...DEFAULT_PROPS.authQuery,
				from: 'woocommerce-onboarding',
			};

			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorize={ authorizeMock }
					authQuery={ authQuery }
				/>
			);

			expect( authorizeMock ).not.toHaveBeenCalled();
		} );

		test( 'should not auto-authorize for the old WOO setup wizard', () => {
			const authQuery = {
				...DEFAULT_PROPS.authQuery,
				from: 'woocommerce-setup-wizard',
			};

			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorize={ authorizeMock }
					authQuery={ authQuery }
				/>
			);

			expect( authorizeMock ).not.toHaveBeenCalled();
		} );

		test( 'should not auto-authorize when the connection was started in Calypso', () => {
			persistSession( `http://${ SITE_SLUG }` );

			try {
				renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } authorize={ authorizeMock } /> );

				expect( authorizeMock ).not.toHaveBeenCalled();
			} finally {
				document.cookie = 'jetpack_connect_session_url=; max-age=0; path=/';
			}
		} );

		test( 'should auto-authorize when this user approved this site', () => {
			persistAuthApproval( CLIENT_ID, STATE, USERNAME );

			renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } authorize={ authorizeMock } /> );

			expect( authorizeMock ).toHaveBeenCalled();
		} );

		test( 'shows the account on the Woo DNA Approve screen', () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					translate={ translate }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'woocommerce-services-auto-authorize',
						woodna_service_name: 'WooCommerce Shipping',
					} }
				/>
			);

			expect( screen.getByText( "A User's Name" ) ).toBeVisible();
			expect( screen.getByText( USER_EMAIL ) ).toBeVisible();
			expect( screen.queryByText( 'Connecting your account' ) ).not.toBeInTheDocument();
		} );

		test( 'hides the account while auto-authorizing a Woo DNA connection the user approved', () => {
			persistAuthApproval( CLIENT_ID, STATE, USERNAME );

			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorize={ authorizeMock }
					translate={ translate }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'woocommerce-services-auto-authorize',
						woodna_service_name: 'WooCommerce Shipping',
					} }
				/>
			);

			expect( authorizeMock ).toHaveBeenCalled();
			expect( screen.getByText( 'Connecting your account' ) ).toBeVisible();
			expect( screen.queryByText( "A User's Name" ) ).not.toBeInTheDocument();
			expect( screen.queryByText( USER_EMAIL ) ).not.toBeInTheDocument();
		} );

		test( 'hides the account once a Woo DNA connection succeeds', () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					translate={ translate }
					authorizationData={ { ...DEFAULT_PROPS.authorizationData, authorizeSuccess: true } }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'woocommerce-services-auto-authorize',
						woodna_service_name: 'WooCommerce Shipping',
					} }
				/>
			);

			expect( screen.getByText( 'Account connected successfully' ) ).toBeVisible();
			expect( screen.queryByText( USER_EMAIL ) ).not.toBeInTheDocument();
		} );

		test.each( [
			[ 'another site', CLIENT_ID + 1, STATE, USERNAME ],
			[ 'another local user of the same site', CLIENT_ID, '2', USERNAME ],
			[ 'another WordPress.com user', CLIENT_ID, STATE, 'someoneelse' ],
		] )(
			'should not auto-authorize when the approval was for %s',
			( _, clientId, state, username ) => {
				persistAuthApproval( clientId, state, username );

				renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } authorize={ authorizeMock } /> );

				expect( authorizeMock ).not.toHaveBeenCalled();
			}
		);

		test( 'should not auto-authorize an approved site that is already authorized', () => {
			persistAuthApproval( CLIENT_ID, STATE, USERNAME );

			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorize={ authorizeMock }
					authQuery={ { ...DEFAULT_PROPS.authQuery, alreadyAuthorized: true } }
				/>
			);

			expect( authorizeMock ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'isJetpackUpgradeFlow', () => {
		const isJetpackUpgradeFlow = new JetpackAuthorize().isJetpackUpgradeFlow;

		test( 'should see plans', () => {
			const props = {
				authQuery: {
					redirectAfterAuth: 'page=jetpack&action=something_else',
				},
			};

			expect( isJetpackUpgradeFlow( props ) ).toBe( false );
		} );

		test( 'should be sent back', () => {
			const props = {
				authQuery: {
					redirectAfterAuth: 'page=jetpack&action=authorize_redirect',
				},
			};

			expect( isJetpackUpgradeFlow( props ) ).toBe( true );
		} );
	} );

	describe( 'isFromJetpackConnectionManager', () => {
		const isFromJetpackConnectionManager = new JetpackAuthorize().isFromJetpackConnectionManager;

		test( 'is from connection manager', () => {
			const props = {
				authQuery: {
					from: 'connection-ui',
				},
			};

			expect( isFromJetpackConnectionManager( props ) ).toBe( true );
		} );

		test( 'is not from connection manager', () => {
			const props = {
				authQuery: {
					from: 'not-connection-ui',
				},
			};

			expect( isFromJetpackConnectionManager( props ) ).toBe( false );
		} );
	} );

	describe( 'isFromJetpackOnboardingFlow', () => {
		const isFromJetpackOnboarding = new JetpackAuthorize().isFromJetpackOnboarding;

		test.each( [
			[ 'jetpack-onboarding', true ],
			[ 'jetpack-onboarding-v2', false ],
			[ 'jetpack-onboarding-wizard', false ],
			[ 'not-jetpack-onboarding', false ],
			[ 'my-jetpack', false ],
		] )( 'from=%s → %s', ( from, expected ) => {
			expect( isFromJetpackOnboarding( { authQuery: { from } } ) ).toBe( expected );
		} );
	} );

	describe( 'isFromJetpackConnector', () => {
		const isFromJetpackConnector = new JetpackAuthorize().isFromJetpackConnector;

		test( 'is from jetpack connector', () => {
			const props = {
				authQuery: {
					from: 'jetpack-connector',
				},
			};

			expect( isFromJetpackConnector( props ) ).toBe( true );
		} );

		test( 'does not match jetpack-connector prefix variants', () => {
			const props = {
				authQuery: {
					from: 'jetpack-connector-v2',
				},
			};

			expect( isFromJetpackConnector( props ) ).toBe( false );
		} );

		test( 'is not from jetpack connector', () => {
			const props = {
				authQuery: {
					from: 'jetpack-onboarding',
				},
			};

			expect( isFromJetpackConnector( props ) ).toBe( false );
		} );
	} );

	describe( 'isUnifiedConnectionFlow', () => {
		const instance = new JetpackAuthorize();

		test.each( [
			[ 'jetpack-onboarding', true ],
			[ 'jetpack-connector', true ],
			[ 'jetpack_premium_analytics_onboarding', true ],
			[ 'delete_connection_owner_notice', true ],
			[ 'jetpack-onboarding-wizard', false ],
			[ 'woocommerce-onboarding', false ],
			[ 'my-jetpack', false ],
			[ 'jetpack-newsletter', false ],
			[ 'jetpack-x_y', false ],
		] )( 'from=%s → %s', ( from, expected ) => {
			expect( instance.isUnifiedConnectionFlow( { authQuery: { from } } ) ).toBe( expected );
		} );
	} );

	describe( 'isFromJetpackBackupPlugin', () => {
		const isFromJetpackBackupPlugin = new JetpackAuthorize().isFromJetpackBackupPlugin;

		test( 'is from backup plugin', () => {
			const props = {
				authQuery: {
					from: 'jetpack-backup',
				},
			};

			expect( isFromJetpackBackupPlugin( props ) ).toBe( true );
		} );

		test( 'is not from backup plugin', () => {
			const props = {
				authQuery: {
					from: 'not-jetpack-backup',
				},
			};

			expect( isFromJetpackBackupPlugin( props ) ).toBe( false );
		} );
	} );

	describe( 'isFromJetpackBoost', () => {
		const isFromJetpackBoost = new JetpackAuthorize().isFromJetpackBoost;

		test( 'is from jetpack boost', () => {
			const props = {
				authQuery: {
					from: 'jetpack-boost-something',
				},
			};

			expect( isFromJetpackBoost( props ) ).toBe( true );
		} );

		test( 'is not from jetpack boost', () => {
			const props = {
				authQuery: {
					from: 'not-jetpack-boost-something',
				},
			};

			expect( isFromJetpackBoost( props ) ).toBe( false );
		} );
	} );

	describe( 'user connection check', () => {
		test( 'should not offer "Return to your site" for a listed site until the check confirms the connection', () => {
			renderWithRedux(
				<JetpackAuthorize { ...DEFAULT_PROPS } isAlreadyOnSitesList isCheckingUserConnection />
			);

			expect( screen.getByText( 'Preparing authorization' ) ).toBeVisible();
			expect( screen.queryByText( 'Return to your site' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'Approve' ) ).not.toBeInTheDocument();
		} );

		test( 'should offer "Return to your site" once the check confirms the connection', () => {
			renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } isAlreadyOnSitesList /> );

			expect( screen.getByText( 'Return to your site' ) ).toBeVisible();
		} );

		test( 'should check the user connection again when the authorize step restarts', () => {
			const isUserConnectedSpy = vi
				.spyOn( isUserConnectedActions, 'isUserConnected' )
				.mockReturnValue( { type: 'TEST_IS_USER_CONNECTED' } );

			const { rerender } = renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } /> );
			expect( isUserConnectedSpy ).toHaveBeenCalledTimes( 1 );

			rerender(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorizationData={ {
						...DEFAULT_PROPS.authorizationData,
						timestamp: DEFAULT_PROPS.authorizationData.timestamp + 1,
					} }
				/>
			);
			expect( isUserConnectedSpy ).toHaveBeenCalledTimes( 2 );

			isUserConnectedSpy.mockRestore();
		} );
	} );

	describe( 'getRedirectionTarget', () => {
		beforeEach( () => {
			vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		} );

		afterEach( () => {
			vi.restoreAllMocks();
		} );

		test( 'should redirect to /checkout if the selected plan/product is Jetpack plan/product', async () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						alreadyAuthorized: true,
					} }
					isAlreadyOnSitesList
					isFetchingSites
					selectedPlanSlug={ OFFER_RESET_FLOW_TYPES[ 0 ] }
				/>
			);

			await userEvent.click( screen.getByText( 'Return to your site' ) );

			expect( browserLocation.assign ).toHaveBeenCalledWith(
				`/checkout/${ SITE_SLUG }/${ OFFER_RESET_FLOW_TYPES[ 0 ] }`
			);
		} );

		test( 'should redirect to wp-admin when site has a purchased plan/product', async () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						alreadyAuthorized: true,
					} }
					isAlreadyOnSitesList
					isFetchingSites
					siteHasJetpackPaidProduct
				/>
			);

			await userEvent.click( screen.getByText( 'Return to your site' ) );

			expect( windowOpenSpy ).toHaveBeenCalledWith(
				DEFAULT_PROPS.authQuery.redirectAfterAuth,
				expect.any( String )
			);
		} );

		test( 'should redirect to /jetpack/connect/plans when user has an unattached "user"(not partner) license key', async () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						alreadyAuthorized: true,
					} }
					isAlreadyOnSitesList
					isFetchingSites
					userHasUnattachedLicenses
				/>
			);

			await userEvent.click( screen.getByText( 'Return to your site' ) );

			expect( browserLocation.assign ).toHaveBeenCalledWith(
				`${ JPC_PATH_PLANS }/${ SITE_SLUG }?redirect_to=${ encodeURIComponent(
					DEFAULT_PROPS.authQuery.redirectAfterAuth
				) }`
			);
		} );

		test( 'should redirect to the /jetpack/connect/plans page by default', async () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						alreadyAuthorized: true,
					} }
					isAlreadyOnSitesList
					isFetchingSites
				/>
			);

			await userEvent.click( screen.getByText( 'Return to your site' ) );

			expect( browserLocation.assign ).toHaveBeenCalledWith(
				`${ JPC_PATH_PLANS }/${ SITE_SLUG }?redirect_to=${ encodeURIComponent(
					DEFAULT_PROPS.authQuery.redirectAfterAuth
				) }`
			);
		} );
	} );

	describe( 'redirect after approving', () => {
		const { redirectAfterAuth } = DEFAULT_PROPS.authQuery;
		const plansPage = `${ JPC_PATH_PLANS }/${ SITE_SLUG }?redirect_to=${ encodeURIComponent(
			redirectAfterAuth
		) }`;

		beforeEach( () => {
			vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		} );

		afterEach( () => {
			vi.restoreAllMocks();
			window.history.replaceState( null, '', '/' );
		} );

		const approve = async ( props ) => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					isAlreadyOnSitesList
					isFetchingSites
					{ ...props }
					authQuery={ { ...DEFAULT_PROPS.authQuery, alreadyAuthorized: true, ...props.authQuery } }
				/>
			);

			await userEvent.click( screen.getByRole( 'button', { name: 'Return to your site' } ) );
		};

		test.each( [
			[ 'jetpack_premium_analytics_onboarding', redirectAfterAuth ],
			[ 'delete_connection_owner_notice', redirectAfterAuth ],
			[ 'wpcom_migration', redirectAfterAuth ],
			[ 'wpcom_migration_dashboard', redirectAfterAuth ],
			[ 'jetpack-connector', `${ redirectAfterAuth }&from=jetpack-connector` ],
			[ 'jetpack-onboarding', `${ redirectAfterAuth }&from=jetpack-onboarding` ],
		] )( 'from=%s goes to %s', async ( from, expected ) => {
			await approve( { authQuery: { from } } );

			expect( windowOpenSpy ).toHaveBeenCalledWith( expected, expect.any( String ) );
		} );

		test.each( [
			[ 'wpcom-migration', `/setup/site-migration?ref=jetpack-connect&from=${ SITE_SLUG }` ],
			[ 'wpcom-migration-plugin', `/setup/site-migration?ref=jetpack-connect&from=${ SITE_SLUG }` ],
			[ 'jetpack-onboarding-wizard', plansPage ],
			[ 'my-jetpack', plansPage ],
			[ 'jetpack-newsletter', plansPage ],
			[ 'jetpack-x_y', plansPage ],
		] )( 'from=%s goes to %s', async ( from, expected ) => {
			await approve( { authQuery: { from } } );

			expect( browserLocation.assign ).toHaveBeenCalledWith( expected );
		} );

		test( 'a standard entry-point name skips the stored-plan checkout', async () => {
			await approve( {
				authQuery: { from: 'jetpack_premium_analytics_onboarding' },
				selectedPlanSlug: OFFER_RESET_FLOW_TYPES[ 0 ],
			} );

			expect( windowOpenSpy ).toHaveBeenCalledWith( redirectAfterAuth, expect.any( String ) );
		} );

		test.each( [
			[ 'a standard entry-point name', { from: 'jetpack_premium_analytics_onboarding' } ],
			[ 'SSO', { from: 'sso' } ],
			[ 'a site with a paid product', { from: 'my-jetpack' }, { siteHasJetpackPaidProduct: true } ],
		] )( '%s without a return URL goes to wp-admin', async ( _, authQuery, props = {} ) => {
			await approve( { ...props, authQuery: { ...authQuery, redirectAfterAuth: null } } );

			expect( windowOpenSpy ).toHaveBeenCalledWith(
				`http://${ SITE_SLUG }/wp-admin/`,
				expect.any( String )
			);
		} );

		test( 'a standard entry-point name does not pre-empt the A4A source redirect', async () => {
			window.history.replaceState( null, '', '/?source=a8c-for-agencies' );

			await approve( { authQuery: { from: 'jetpack_premium_analytics_onboarding' } } );

			expect( windowOpenSpy ).toHaveBeenCalledWith(
				`${ JPC_A4A_PATH }?site_connected=${ SITE_SLUG }`,
				expect.any( String )
			);
		} );
	} );

	describe( 'handleSignIn', () => {
		beforeEach( () => {
			window.history.replaceState( null, '', '/jetpack/connect/authorize' );
			vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		} );

		afterEach( () => {
			vi.restoreAllMocks();
			window.history.replaceState( null, '', '/' );
		} );

		test( 'should redirect to url that returns from props.logoutUser', async () => {
			const redirectTo = 'http://www.example.com/redirect';
			const logoutUser = vi.fn().mockResolvedValue( {
				redirect_to: redirectTo,
			} );
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						alreadyAuthorized: true,
					} }
					isAlreadyOnSitesList
					isFetchingSites
					logoutUser={ logoutUser }
				/>
			);

			await userEvent.click( screen.getByText( 'Sign in as a different user' ) );
			expect( browserLocation.assign ).toHaveBeenCalledWith( redirectTo );
			expect( logoutUser ).toHaveBeenCalled();
		} );

		test( 'should redirect to jetpack login page for woo onboarding', async () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						alreadyAuthorized: true,
						from: 'woocommerce-onboarding',
					} }
					isAlreadyOnSitesList
					isFetchingSites
				/>
			);

			await userEvent.click( screen.getByText( 'Sign in as a different user' ) );
			expect( browserLocation.assign ).toHaveBeenCalledWith(
				'https://example.com/log-in/jetpack?redirect_to=https%3A%2F%2Fexample.com%2Fjetpack%2Fconnect%2Fauthorize&from=woocommerce-onboarding'
			);
		} );

		test( 'should redirect to jetpack login page for woo core profiler', async () => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						alreadyAuthorized: true,
						from: 'woocommerce-core-profiler',
					} }
					isAlreadyOnSitesList
					isFetchingSites
				/>
			);

			await userEvent.click( screen.getByText( 'Sign in as a different user' ) );
			expect( browserLocation.assign ).toHaveBeenCalledWith(
				'https://example.com/log-in/jetpack?redirect_to=https%3A%2F%2Fexample.com%2Fjetpack%2Fconnect%2Fauthorize&from=woocommerce-core-profiler'
			);
		} );
	} );

	describe( 'return URL', () => {
		test( 'SSO returns to the site after connecting without a return URL', () => {
			const authQuery = {
				...DEFAULT_PROPS.authQuery,
				from: 'sso',
				redirectAfterAuth: null,
				siteUrl: `http://${ SITE_SLUG }/`,
			};
			const { rerender } = renderWithRedux(
				<JetpackAuthorize { ...DEFAULT_PROPS } authQuery={ authQuery } />
			);

			rerender(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ authQuery }
					authorizationData={ { ...DEFAULT_PROPS.authorizationData, authorizeSuccess: true } }
				/>
			);

			expect( windowOpenSpy ).toHaveBeenCalledWith(
				`http://${ SITE_SLUG }/wp-admin/`,
				expect.any( String )
			);
		} );
	} );

	describe( 'Tracks', () => {
		const authQuery = {
			...DEFAULT_PROPS.authQuery,
			from: 'my_jetpack_header',
			plugins: [ 'jetpack', 'woocommerce' ],
		};

		test( "the screen views carry the site's plugins", () => {
			const recordTracksEvent = vi.fn();
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ authQuery }
					recordTracksEvent={ recordTracksEvent }
				/>
			);

			for ( const event of [ 'calypso_jpc_authorize_form_view', 'calypso_jpc_auth_view' ] ) {
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					event,
					expect.objectContaining( { from: 'my_jetpack_header', plugins: 'jetpack,woocommerce' } )
				);
			}
		} );

		test( 'the approve click carries from, site and plugins', async () => {
			const recordTracksEvent = vi.fn();
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ authQuery }
					recordTracksEvent={ recordTracksEvent }
				/>
			);

			await userEvent.click( screen.getByRole( 'button', { name: 'Connect account' } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_jpc_approve_click',
				expect.objectContaining( {
					from: 'my_jetpack_header',
					site: CLIENT_ID,
					plugins: 'jetpack,woocommerce',
				} )
			);
		} );

		test( 'leaves plugins out when the site sent none', async () => {
			const recordTracksEvent = vi.fn();
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ { ...authQuery, plugins: [] } }
					recordTracksEvent={ recordTracksEvent }
				/>
			);

			await userEvent.click( screen.getByRole( 'button', { name: 'Connect account' } ) );

			const approve = recordTracksEvent.mock.calls.find(
				( [ event ] ) => event === 'calypso_jpc_approve_click'
			);
			expect( approve[ 1 ].plugins ).toBeUndefined();
		} );

		test( 'the approve click records the approval for this user and site', async () => {
			renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } authQuery={ authQuery } /> );

			await userEvent.click( screen.getByRole( 'button', { name: 'Connect account' } ) );

			expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( true );
		} );
	} );

	describe( 'account confirmation', () => {
		const OTHER_EMAIL = 'someone@example.com';
		const unverifiedUser = { ...DEFAULT_PROPS.user, email_verified: false };
		const otherUser = { ...DEFAULT_PROPS.user, email: OTHER_EMAIL };
		const unverifiedOtherUser = { ...otherUser, email_verified: false };
		const flows = [
			[ 'the default screen', DEFAULT_PROPS.authQuery, {}, 'Approve' ],
			[
				'the unified screen',
				{ ...DEFAULT_PROPS.authQuery, from: 'jetpack-connector' },
				{},
				'Connect account',
			],
			[ 'the Woo screen', DEFAULT_PROPS.authQuery, { isWooJPC: true }, 'Connect' ],
			[
				'the My Jetpack screen',
				{ ...DEFAULT_PROPS.authQuery, from: 'my-jetpack' },
				{},
				'Connect account',
			],
		];
		const confirmation = () =>
			screen.queryByRole( 'checkbox', {
				name: 'This WordPress.com account is mine, and I want to connect it.',
			} );

		test.each( flows )(
			'on %s, different emails need a confirmation before approving',
			async ( _, authQuery, extraProps, buttonName ) => {
				const authorize = vi.fn();
				renderWithRedux(
					<JetpackAuthorize
						{ ...DEFAULT_PROPS }
						{ ...extraProps }
						authQuery={ authQuery }
						authorize={ authorize }
						user={ otherUser }
					/>
				);

				expect(
					screen.getByText( /You’re signed in to WordPress.com as/ ).closest( '.dashboard-notice' )
				).toHaveTextContent(
					`as ${ OTHER_EMAIL }, but your account on this site uses ${ USER_EMAIL }`
				);
				const approve = screen.getByRole( 'button', { name: buttonName } );
				expect( approve ).toHaveAttribute( 'aria-disabled', 'true' );
				expect( approve ).toHaveAccessibleDescription( /You’re signed in to WordPress.com as/ );
				expect( confirmation() ).toHaveAccessibleDescription(
					/You’re signed in to WordPress.com as/
				);
				approve.focus();
				expect( approve ).toHaveFocus();

				await userEvent.click( approve );
				expect( authorize ).not.toHaveBeenCalled();
				expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( false );

				await userEvent.click( confirmation() );
				expect( approve ).not.toHaveAttribute( 'aria-disabled', 'true' );
				expect( approve ).not.toHaveAccessibleDescription( /You’re signed in to WordPress.com as/ );

				await userEvent.click( approve );
				expect( authorize ).toHaveBeenCalledTimes( 1 );
				expect( authorize ).toHaveBeenCalledWith(
					expect.objectContaining( { account_confirmed: true } )
				);
				expect( getPersistedAuthApproval( CLIENT_ID, STATE, USERNAME ) ).toEqual( {
					accountConfirmed: true,
				} );
			}
		);

		test( 'same email, verified: no warning', async () => {
			const authorize = vi.fn();
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorize={ authorize }
					user={ { ...DEFAULT_PROPS.user, email: ` ${ USER_EMAIL.toUpperCase() } ` } }
				/>
			);

			expect( confirmation() ).not.toBeInTheDocument();
			await userEvent.click( screen.getByRole( 'button', { name: 'Approve' } ) );
			expect( authorize ).toHaveBeenCalledTimes( 1 );
			expect( authorize ).toHaveBeenCalledWith(
				expect.objectContaining( { account_confirmed: false } )
			);
			expect( getPersistedAuthApproval( CLIENT_ID, STATE, USERNAME ) ).toEqual( {
				accountConfirmed: false,
			} );
		} );

		test.each( [
			[ 'administrator', true ],
			[ 'editor', false ],
		] )( 'the warning for an %s only mentions managing the site to admins', ( role, isAdmin ) => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ { ...DEFAULT_PROPS.authQuery, scope: `${ role }:fooBarBaz` } }
					user={ otherUser }
				/>
			);

			const warning = screen.getByText( /Only approve if the account is yours/ );
			expect( warning ).toHaveTextContent( /log in to .+ as you/ );
			expect( warning.textContent.includes( 'installing plugins' ) ).toBe( isAdmin );
		} );

		test( 'same email, unverified: warning shown', () => {
			renderWithRedux( <JetpackAuthorize { ...DEFAULT_PROPS } user={ unverifiedUser } /> );

			expect( screen.getByText( /hasn’t been verified/ ) ).toBeVisible();
			expect(
				screen.queryByText( /You’re signed in to WordPress.com as/ )
			).not.toBeInTheDocument();
			expect( confirmation() ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Approve' } ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		test.each( [
			[ 'missing', 'verified', null, DEFAULT_PROPS.user, false ],
			[ 'missing', 'unverified', null, unverifiedUser, true ],
			[ 'blank', 'verified', ' ', DEFAULT_PROPS.user, false ],
		] )(
			'site email %s, %s account: warning only when unverified',
			( _, __, userEmail, user, warns ) => {
				const recordTracksEvent = vi.fn();
				renderWithRedux(
					<JetpackAuthorize
						{ ...DEFAULT_PROPS }
						authQuery={ { ...DEFAULT_PROPS.authQuery, userEmail } }
						recordTracksEvent={ recordTracksEvent }
						user={ user }
					/>
				);

				expect( confirmation() !== null ).toBe( warns );
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_jpc_auth_view',
					expect.objectContaining( { emails_match: null, email_verified: ! warns } )
				);
			}
		);

		test.each( [
			[ 'matching and verified', DEFAULT_PROPS.user, true, true ],
			[ 'different', otherUser, false, true ],
			[ 'unverified', unverifiedUser, true, false ],
		] )( 'Tracks records %s emails', ( _, user, emailsMatch, emailVerified ) => {
			const recordTracksEvent = vi.fn();
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					recordTracksEvent={ recordTracksEvent }
					user={ user }
				/>
			);

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_jpc_auth_view',
				expect.objectContaining( { emails_match: emailsMatch, email_verified: emailVerified } )
			);
		} );

		test( 'handleSubmit() does not approve before the confirmation', () => {
			const authorize = vi.fn();
			const instance = new JetpackAuthorize( { ...DEFAULT_PROPS, authorize, user: otherUser } );

			instance.handleSubmit();

			expect( authorize ).not.toHaveBeenCalled();
			expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( false );
		} );

		test( 'auto-approval through the cookie still authorizes without the warning', () => {
			persistAuthApproval( CLIENT_ID, STATE, USERNAME );
			const props = {
				...DEFAULT_PROPS,
				authorize: vi.fn(),
				user: unverifiedOtherUser,
			};

			const { rerender } = renderWithRedux( <JetpackAuthorize { ...props } /> );
			expect( props.authorize ).toHaveBeenCalledTimes( 1 );
			expect( props.authorize ).toHaveBeenCalledWith(
				expect.objectContaining( { account_confirmed: false } )
			);
			expect( confirmation() ).not.toBeInTheDocument();

			rerender(
				<JetpackAuthorize
					{ ...props }
					authorizationData={ { ...DEFAULT_PROPS.authorizationData, isAuthorizing: true } }
				/>
			);
			expect( confirmation() ).not.toBeInTheDocument();
		} );

		test( '"Try again" keeps the tick after the recorded approval expired', async () => {
			const { rerender } = renderWithRedux(
				<JetpackAuthorize { ...DEFAULT_PROPS } user={ unverifiedOtherUser } />
			);
			await userEvent.click( confirmation() );

			clearAuthApproval();
			rerender(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					user={ unverifiedOtherUser }
					authorizationData={ {
						...DEFAULT_PROPS.authorizationData,
						authorizeError: { message: 'expired_secret' },
					} }
					hasExpiredSecretError
				/>
			);
			await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

			expect( getPersistedAuthApproval( CLIENT_ID, STATE, USERNAME ) ).toEqual( {
				accountConfirmed: true,
			} );
		} );

		test( 'auto-approval sends the confirmation the approval carries, e.g. after signup', () => {
			persistAuthApproval( CLIENT_ID, STATE, USERNAME, true );
			const authorize = vi.fn();
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorize={ authorize }
					user={ unverifiedOtherUser }
				/>
			);

			expect( authorize ).toHaveBeenCalledWith(
				expect.objectContaining( { account_confirmed: true } )
			);
		} );

		test.each( [
			[ 'once the sites list has loaded', false ],
			[ 'while the sites list loads', true ],
		] )( 'no warning on an already-connected site %s', ( _, isFetchingSites ) => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authQuery={ { ...DEFAULT_PROPS.authQuery, alreadyAuthorized: true } }
					isFetchingSites={ isFetchingSites }
					user={ otherUser }
				/>
			);

			expect( confirmation() ).not.toBeInTheDocument();
		} );
	} );

	describe( 'XML-RPC error', () => {
		test.each( [
			[ 'goes to', `http://${ SITE_SLUG }/wp-admin/admin.php`, 1 ],
			[ 'ignores', `javascript://${ SITE_SLUG }/%0aalert(1)`, 0 ],
		] )( '"Try again" %s the site\'s redirect_uri %s', async ( _, redirectUri, opens ) => {
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorizationData={ {
						...DEFAULT_PROPS.authorizationData,
						authorizeError: { message: 'transport error' },
						authorizationCode: 'code',
					} }
					authQuery={ { ...DEFAULT_PROPS.authQuery, redirectUri } }
					hasXmlrpcError
				/>
			);

			await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

			expect( windowOpenSpy ).toHaveBeenCalledTimes( opens );
		} );
	} );

	describe( 'expired secret', () => {
		afterEach( () => {
			document.cookie = 'jetpack_connect_session_url=; max-age=0; path=/';
			window.history.replaceState( null, '', '/' );
		} );

		test( '"Try again" re-issues the secret on the site, keeping from, skip_pricing and the return URL', async () => {
			window.history.replaceState( null, '', '/?skip_pricing=1' );
			const redirectAfterAuth = `http://${ SITE_SLUG }/wp-admin/admin.php?page=my-jetpack&step=onboarding`;
			renderWithRedux(
				<JetpackAuthorize
					{ ...DEFAULT_PROPS }
					authorizationData={ {
						...DEFAULT_PROPS.authorizationData,
						authorizeError: { message: 'expired_secret' },
					} }
					authQuery={ {
						...DEFAULT_PROPS.authQuery,
						from: 'my_jetpack_onboarding',
						redirectAfterAuth,
					} }
					hasExpiredSecretError
					site={ null }
				/>
			);

			await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

			expect( windowOpenSpy ).toHaveBeenCalledTimes( 1 );
			const url = new URL( windowOpenSpy.mock.calls[ 0 ][ 0 ] );
			expect( url.origin + url.pathname ).toBe( `http://${ SITE_SLUG }/wp-admin/admin.php` );
			expect( url.searchParams.get( 'connect_url_redirect' ) ).toBe( 'true' );
			expect( url.searchParams.get( 'from' ) ).toBe( 'my_jetpack_onboarding' );
			expect( url.searchParams.get( 'redirect_after_auth' ) ).toBe( redirectAfterAuth );
			expect( url.searchParams.get( 'skip_pricing' ) ).toBe( '1' );
			expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( true );
			expect( isCalypsoStartedConnection( `http://${ SITE_SLUG }` ) ).toBe( true );
		} );
	} );
} );
