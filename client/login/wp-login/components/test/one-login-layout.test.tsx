/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { fireEvent, screen } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { usePartnerBranding } from 'calypso/lib/partner-branding';
import LoginContextProvider from 'calypso/login/login-context';
import oauth2ClientsReducer from 'calypso/state/oauth2-clients/reducer';
import isWooJPCFlow from 'calypso/state/selectors/is-woo-jpc-flow';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import OneLoginLayout, { ensureHeadingProvided } from '../one-login-layout';

vi.mock( '@automattic/calypso-analytics', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/calypso-analytics' ) >(
		'@automattic/calypso-analytics'
	) ),
	recordTracksEvent: vi.fn(),
} ) );

vi.mock( 'calypso/state/selectors/is-woo-jpc-flow', () => ( { default: vi.fn( () => false ) } ) );

vi.mock( 'calypso/lib/partner-branding', () => ( {
	usePartnerBranding: vi.fn( () => ( { hasCustomBranding: false, topBarLogo: undefined } ) ),
} ) );

describe( 'ensureHeadingProvided', () => {
	const originalEnv = process.env.NODE_ENV;

	afterEach( () => {
		process.env.NODE_ENV = originalEnv;
	} );

	test( 'returns the heading when provided', () => {
		expect( ensureHeadingProvided( 'Hello' ) ).toBe( 'Hello' );
	} );

	test( 'throws in non-production environments when heading is missing', () => {
		expect( () => ensureHeadingProvided( undefined ) ).toThrow(
			/OneLoginLayout rendered without heading text/i
		);
	} );

	test( 'does not throw in production even when heading is missing', () => {
		process.env.NODE_ENV = 'production';
		expect( ensureHeadingProvided( undefined ) ).toBeNull();
	} );
} );

describe( 'OneLoginLayout', () => {
	const renderLayout = ( loginUrl: string ) => (
		<LoginContextProvider initialHeading="Create your account" initialSubHeading="Sub">
			<OneLoginLayout isJetpack={ false } isSectionSignup loginUrl={ loginUrl }>
				<div>form</div>
			</OneLoginLayout>
		</LoginContextProvider>
	);

	test( 'keeps the same Log in anchor mounted when the login URL changes', () => {
		const { rerender } = renderWithProvider( renderLayout( '/log-in?email_address=' ) );

		const link = screen.getByRole( 'link', { name: 'Log in' } );

		rerender( renderLayout( '/log-in?email_address=someone%40example.com' ) );

		const linkAfterRerender = screen.getByRole( 'link', { name: 'Log in' } );
		expect( linkAfterRerender ).toBe( link );
		expect( linkAfterRerender ).toHaveAttribute(
			'href',
			'/log-in?email_address=someone%40example.com'
		);
	} );

	test( 'wraps the layout in columns only when sidePanel is provided', () => {
		const { container, rerender } = renderWithProvider( renderLayout( '/log-in' ) );
		expect(
			container.querySelector( '.wp-login__one-login-layout-columns' )
		).not.toBeInTheDocument();
		expect(
			container.querySelector( '.wp-login__one-login-layout-side-panel' )
		).not.toBeInTheDocument();

		rerender(
			<LoginContextProvider initialHeading="Create your account" initialSubHeading="Sub">
				<OneLoginLayout
					isJetpack={ false }
					isSectionSignup
					loginUrl="/log-in"
					sidePanel={ <div>gift panel</div> }
				>
					<div>form</div>
				</OneLoginLayout>
			</LoginContextProvider>
		);

		expect( container.querySelector( '.wp-login__one-login-layout-columns' ) ).toBeInTheDocument();
		expect( screen.getByText( 'gift panel' ) ).toBeVisible();
		expect( screen.getByText( 'form' ) ).toBeVisible();
	} );
} );

describe( 'OneLoginLayout logo link', () => {
	const renderLayout = (
		props: Partial< React.ComponentProps< typeof OneLoginLayout > > = {},
		options = {}
	) =>
		renderWithProvider(
			<LoginContextProvider initialHeading="Log in" initialSubHeading="Sub">
				<OneLoginLayout isJetpack={ false } { ...props }>
					<div>form</div>
				</OneLoginLayout>
			</LoginContextProvider>,
			options
		);

	afterEach( () => {
		( recordTracksEvent as Mock ).mockClear();
		( isWooJPCFlow as unknown as Mock ).mockReturnValue( false );
		( usePartnerBranding as Mock ).mockReturnValue( {
			hasCustomBranding: false,
			topBarLogo: undefined,
		} );
	} );

	test( 'uses dynamic branding when switching into a mixed-plugin migration account', () => {
		renderLayout( {
			isJetpack: true,
			isUnifiedConnectionFlow: true,
			connectorPlugins: [ 'wpcom-migration', 'jetpack' ],
		} );
		expect( screen.getByRole( 'img', { name: 'Jetpack Connection logo' } ) ).toHaveAttribute(
			'src',
			'jetpack-connect.svg'
		);
	} );

	test( 'records a login event when the logo is clicked', () => {
		renderLayout( { linkLogoToHome: true } );
		fireEvent.click( screen.getByRole( 'link', { name: 'WordPress.com home' } ) );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_login_logo_click',
			expect.any( Object )
		);
	} );

	test( 'records a signup event when the logo is clicked on signup', () => {
		renderLayout( { linkLogoToHome: true, isSectionSignup: true } );
		fireEvent.click( screen.getByRole( 'link', { name: 'WordPress.com home' } ) );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_signup_logo_click',
			expect.any( Object )
		);
	} );

	test( 'links the logo to the homepage when linkLogoToHome is set', () => {
		renderLayout( { linkLogoToHome: true } );
		expect( screen.getByRole( 'link', { name: 'WordPress.com home' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/'
		);
	} );

	test( 'does not link the logo by default', () => {
		renderLayout();
		expect( screen.queryByRole( 'link', { name: 'WordPress.com home' } ) ).not.toBeInTheDocument();
	} );

	test( 'does not link the logo for Jetpack logins', () => {
		renderLayout( { linkLogoToHome: true, isJetpack: true } );
		expect( screen.queryByRole( 'link', { name: 'WordPress.com home' } ) ).not.toBeInTheDocument();
	} );

	test( 'does not link the logo on the unified connection flow', () => {
		renderLayout( { linkLogoToHome: true, isUnifiedConnectionFlow: true } );
		expect( screen.queryByRole( 'link', { name: 'WordPress.com home' } ) ).not.toBeInTheDocument();
	} );

	test( 'does not link the logo in the Woo JPC flow', () => {
		( isWooJPCFlow as unknown as Mock ).mockReturnValue( true );
		renderLayout( { linkLogoToHome: true } );
		expect( screen.queryByRole( 'link', { name: 'WordPress.com home' } ) ).not.toBeInTheDocument();
	} );

	test( 'does not link the logo for OAuth2 client logins', () => {
		renderLayout(
			{ linkLogoToHome: true },
			{
				initialState: { oauth2Clients: { ui: { currentClientId: 930 } } },
				reducers: { oauth2Clients: oauth2ClientsReducer },
			}
		);
		expect( screen.queryByRole( 'link', { name: 'WordPress.com home' } ) ).not.toBeInTheDocument();
	} );

	test( 'does not link the logo with partner branding', () => {
		( usePartnerBranding as Mock ).mockReturnValue( {
			hasCustomBranding: true,
			topBarLogo: undefined,
		} );
		renderLayout( { linkLogoToHome: true } );
		expect( screen.queryByRole( 'link', { name: 'WordPress.com home' } ) ).not.toBeInTheDocument();
	} );
} );
