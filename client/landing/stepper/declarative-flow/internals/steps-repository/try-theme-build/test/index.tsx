/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import {
	createAnonymousTryThemeSite,
	createTryThemeSite,
	getAnonymousTryThemeGuestUrl,
	getRememberedTryThemeSite,
	getTryThemeDetails,
	getTryThemeSiteSlug,
	waitForAnonymousTryThemeReady,
	waitForTryThemeInstall,
} from 'calypso/landing/stepper/utils/try-theme';
import { waitForWowFunnelReady } from 'calypso/landing/stepper/utils/wow-funnel';
import TryThemeBuild from '../index';
import type { ReactNode } from 'react';

let mockQueryParams = new URLSearchParams();
let mockIsLoggedIn = true;

vi.mock( 'react-redux', () => ( { useSelector: () => mockIsLoggedIn } ) );

vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		Loading: ( { title }: { title: string } ) => <div>{ title }</div>,
		TopBar: ( { rightElement }: { rightElement?: ReactNode } ) => <div>{ rightElement }</div>,
		Heading: ( { text, subText }: { text: string; subText?: string } ) => (
			<div>
				<h1>{ text }</h1>
				<p>{ subText }</p>
			</div>
		),
		CenteredColumnLayout: ( {
			heading,
			children,
		}: {
			heading: ReactNode;
			children: ReactNode;
		} ) => (
			<div>
				{ heading }
				{ children }
			</div>
		),
	},
} ) );

vi.mock( '@wordpress/react-i18n', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		useI18n: () => ( { __: ( text: string ) => text } ),
	} )
);

vi.mock( '@wordpress/components', () => ( {
	Button: ( {
		children,
		onClick,
		href,
		disabled,
	}: {
		children: ReactNode;
		onClick?: () => void;
		href?: string;
		disabled?: boolean;
	} ) =>
		href && ! disabled ? (
			<a
				href={ href }
				onClick={ ( event ) => {
					event.preventDefault();
					onClick?.();
				} }
			>
				{ children }
			</a>
		) : (
			<button onClick={ onClick } disabled={ disabled }>
				{ children }
			</button>
		),
	__experimentalHStack: ( { children }: { children: ReactNode } ) => <div>{ children }</div>,
	__experimentalVStack: ( { children }: { children: ReactNode } ) => <div>{ children }</div>,
} ) );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( '@automattic/calypso-analytics', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '@automattic/calypso-url', () => ( { browserLocation: { replace: vi.fn() } } ) );
vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => mockQueryParams,
} ) );

vi.mock( 'calypso/dashboard/utils/link', () => ( {
	dashboardLink: ( path: string ) => `https://my.wordpress.com${ path }`,
} ) );

vi.mock( 'calypso/landing/stepper/utils/wow-funnel', () => ( {
	isWowFunnelWaitTimeout: ( error: unknown ) =>
		error instanceof Error && 'WowFunnelWaitTimeoutError' === error.name,
	waitForWowFunnelReady: vi.fn(),
} ) );

// The helpers' own rules are covered in utils/test/try-theme.ts.
vi.mock( 'calypso/landing/stepper/utils/try-theme', async ( importOriginal ) => {
	const actual =
		await importOriginal< typeof import( 'calypso/landing/stepper/utils/try-theme' ) >();
	return {
		...actual,
		createAnonymousTryThemeSite: vi.fn(),
		createTryThemeSite: vi.fn(),
		forgetTryThemeSite: vi.fn(),
		getAnonymousTryThemeGuestUrl: vi.fn(),
		getRememberedTryThemeSite: vi.fn(),
		getTryThemeDetails: vi.fn(),
		getTryThemeSiteSlug: vi.fn(),
		waitForAnonymousTryThemeReady: vi.fn(),
		waitForTryThemeInstall: vi.fn(),
	};
} );

const timeout = () => Object.assign( new Error( 'slow' ), { name: 'WowFunnelWaitTimeoutError' } );

const renderStep = ( submit = vi.fn() ) => {
	const props = {
		navigation: { submit },
		flow: 'try-theme',
		stepName: 'building',
	} as unknown as Parameters< typeof TryThemeBuild >[ 0 ];
	render( <TryThemeBuild { ...props } /> );
	return submit;
};

describe( 'TryThemeBuild', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockIsLoggedIn = true;
		mockQueryParams = new URLSearchParams( 'theme=assembler&style_variation=dark' );
		( getRememberedTryThemeSite as Mock ).mockReturnValue( null );
		( getTryThemeDetails as Mock ).mockResolvedValue( {
			stylesheet: 'pub/assembler',
			tier: 'premium',
		} );
		( createTryThemeSite as Mock ).mockResolvedValue( {
			siteId: 7,
			siteSlug: 'try.wordpress.com',
		} );
		( waitForWowFunnelReady as Mock ).mockResolvedValue( undefined );
		( waitForTryThemeInstall as Mock ).mockResolvedValue( 'active' );
		( getTryThemeSiteSlug as Mock ).mockResolvedValue( 'try.wpcomstaging.com' );
	} );

	it( 'makes the site, waits on it, and opens its dashboard Overview', async () => {
		renderStep();

		expect( await screen.findByText( 'Creating your site' ) ).toBeVisible();
		await waitFor( () =>
			expect( browserLocation.replace ).toHaveBeenCalledWith(
				'https://my.wordpress.com/sites/try.wpcomstaging.com'
			)
		);
		expect( createTryThemeSite ).toHaveBeenCalledWith( {
			theme: 'assembler',
			styleVariation: 'dark',
		} );
		expect( waitForWowFunnelReady ).toHaveBeenCalledWith( {
			funnelSlug: 'preview',
			siteIdentifier: '7',
		} );
		expect( waitForTryThemeInstall ).toHaveBeenCalledWith( {
			siteId: 7,
			siteSlug: 'try.wordpress.com',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_theme_try_ready',
			expect.objectContaining( {
				theme: 'assembler',
				blog_id: 7,
				theme_install: 'active',
				ms_to_ready: expect.any( Number ),
			} )
		);
	} );

	it( 'opens the site anyway when the theme is slow to go on', async () => {
		( waitForTryThemeInstall as Mock ).mockResolvedValue( 'timeout' );

		renderStep();

		await waitFor( () => expect( browserLocation.replace ).toHaveBeenCalled() );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_theme_try_ready',
			expect.objectContaining( { theme_install: 'timeout' } )
		);
	} );

	it( 'offers signup with the theme when it fails to go on', async () => {
		( waitForTryThemeInstall as Mock ).mockResolvedValue( 'failed' );

		renderStep();

		expect(
			await screen.findByRole( 'link', { name: 'Start a site with this theme' } )
		).toBeVisible();
		expect( browserLocation.replace ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_theme_try_failed',
			expect.objectContaining( { reason: 'theme_install', blog_id: 7 } )
		);
	} );

	it( 'waits on the site this tab already made instead of making another', async () => {
		( getRememberedTryThemeSite as Mock ).mockReturnValue( { siteId: 9, siteSlug: 'kept' } );

		renderStep();

		await waitFor( () => expect( browserLocation.replace ).toHaveBeenCalled() );
		expect( createTryThemeSite ).not.toHaveBeenCalled();
		expect( waitForWowFunnelReady ).toHaveBeenCalledWith( {
			funnelSlug: 'preview',
			siteIdentifier: '9',
		} );
	} );

	it( 'does not leave the page the visitor went to when the site is ready late', async () => {
		let ready: () => void = () => {};
		( waitForWowFunnelReady as Mock ).mockReturnValue(
			new Promise< void >( ( resolve ) => {
				ready = resolve;
			} )
		);

		const { unmount } = render(
			<TryThemeBuild
				{ ...( {
					navigation: { submit: vi.fn() },
					flow: 'try-theme',
					stepName: 'building',
				} as unknown as Parameters< typeof TryThemeBuild >[ 0 ] ) }
			/>
		);
		await waitFor( () => expect( waitForWowFunnelReady ).toHaveBeenCalled() );
		unmount();
		ready();
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

		expect( browserLocation.replace ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_theme_try_ready',
			expect.anything()
		);
	} );

	it( 'stops before waiting on a site made after the visitor left', async () => {
		let made: ( site: object ) => void = () => {};
		( createTryThemeSite as Mock ).mockReturnValue(
			new Promise( ( resolve ) => {
				made = resolve;
			} )
		);

		const { unmount } = render(
			<TryThemeBuild
				{ ...( {
					navigation: { submit: vi.fn() },
					flow: 'try-theme',
					stepName: 'building',
				} as unknown as Parameters< typeof TryThemeBuild >[ 0 ] ) }
			/>
		);
		await waitFor( () => expect( createTryThemeSite ).toHaveBeenCalled() );
		unmount();
		made( { siteId: 7, siteSlug: 'try.wordpress.com' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

		expect( waitForWowFunnelReady ).not.toHaveBeenCalled();
	} );

	it( 'submits without a theme to try', async () => {
		mockQueryParams = new URLSearchParams();

		const submit = renderStep();

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action: 'no-theme' } ) );
		expect( createTryThemeSite ).not.toHaveBeenCalled();
	} );

	it( 'explains the preview limit without first saying a site is being created', async () => {
		let refuse: ( error: object ) => void = () => {};
		( createTryThemeSite as Mock ).mockReturnValue(
			new Promise( ( _resolve, reject ) => {
				refuse = reject;
			} )
		);

		renderStep();

		expect( screen.getByText( 'Please wait…' ) ).toBeVisible();
		expect( screen.queryByText( 'Creating your site' ) ).not.toBeInTheDocument();

		refuse( {
			error: 'preview_site_limit_reached',
			message: 'You already have 10 preview sites.',
		} );

		expect(
			await screen.findByText( "You've reached the limit for sites you're trying" )
		).toBeVisible();
		expect( screen.getByText( 'Go to your sites' ) ).toHaveAttribute( 'href', '/sites' );
	} );

	it( "holds the signup link until it knows the theme's tier", async () => {
		let details: ( value: object ) => void = () => {};
		( getTryThemeDetails as Mock ).mockReturnValue(
			new Promise( ( resolve ) => {
				details = resolve;
			} )
		);
		( createTryThemeSite as Mock ).mockRejectedValue( { error: 'invalid_preview_site_theme' } );

		renderStep();

		expect(
			await screen.findByRole( 'button', { name: 'Start a site with this theme' } )
		).toBeDisabled();
		act( () => details( { stylesheet: 'pub/assembler', tier: 'premium' } ) );
		expect(
			await screen.findByRole( 'link', { name: 'Start a site with this theme' } )
		).toHaveAttribute( 'href', expect.stringContaining( 'premium=true' ) );
	} );

	it( 'offers signup with the theme when the site cannot be made', async () => {
		( createTryThemeSite as Mock ).mockRejectedValue( { error: 'invalid_preview_site_theme' } );

		renderStep();

		// With the theme's tier, as the showcase's Get started link gives it.
		await waitFor( () =>
			expect( screen.getByText( 'Start a site with this theme' ) ).toHaveAttribute(
				'href',
				'/start/with-theme?ref=try-theme&theme=assembler&theme_type=premium&intervalType=yearly&style_variation=dark&premium=true'
			)
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_theme_try_failed',
			expect.objectContaining( {
				reason: 'unavailable',
				code: 'invalid_preview_site_theme',
				ms_to_fail: expect.any( Number ),
			} )
		);
	} );

	it( 'offers two more waits to a slow site, then gives up', async () => {
		( waitForWowFunnelReady as Mock ).mockRejectedValue( timeout() );
		( getRememberedTryThemeSite as Mock )
			.mockReturnValueOnce( null )
			.mockReturnValue( { siteId: 7, siteSlug: 'try.wordpress.com' } );

		renderStep();

		await userEvent.click( await screen.findByText( 'Keep waiting' ) );
		await userEvent.click( await screen.findByText( 'Keep waiting' ) );

		expect(
			await screen.findByText( "We couldn't set up a site to try this theme" )
		).toBeVisible();
		expect( screen.queryByText( 'Keep waiting' ) ).toBeNull();
		expect( waitForWowFunnelReady ).toHaveBeenCalledTimes( 3 );
		expect( createTryThemeSite ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'offers another wait to a slow site', async () => {
		( waitForWowFunnelReady as Mock ).mockRejectedValueOnce( timeout() );
		( getRememberedTryThemeSite as Mock )
			.mockReturnValueOnce( null )
			.mockReturnValue( { siteId: 7, siteSlug: 'try.wordpress.com' } );

		renderStep();

		await userEvent.click( await screen.findByText( 'Keep waiting' ) );

		await waitFor( () => expect( browserLocation.replace ).toHaveBeenCalled() );
		expect( createTryThemeSite ).toHaveBeenCalledTimes( 1 );
	} );

	describe( 'for a visitor who is signed out', () => {
		const shareUrl = 'https://try9.wpcomstaging.com/?share=abc';

		beforeEach( () => {
			mockIsLoggedIn = false;
			( createAnonymousTryThemeSite as Mock ).mockResolvedValue( { blogId: 9, url: shareUrl } );
			( getAnonymousTryThemeGuestUrl as Mock ).mockResolvedValue(
				'https://try9.wpcomstaging.com/?guest=1'
			);
		} );

		it( 'waits for the theme, then opens the preview through a guest link', async () => {
			let finish: ( wait: string ) => void = () => {};
			( waitForAnonymousTryThemeReady as Mock ).mockImplementation(
				( _: number, { onSteps }: { onSteps: ( steps: object ) => void } ) => {
					onSteps( { site: true } );
					return new Promise( ( resolve ) => {
						finish = resolve;
					} );
				}
			);

			renderStep();

			expect( await screen.findByText( 'Applying your theme…' ) ).toBeVisible();
			expect( browserLocation.replace ).not.toHaveBeenCalled();

			await act( async () => finish( 'ready' ) );

			await waitFor( () =>
				expect( browserLocation.replace ).toHaveBeenCalledWith(
					'https://try9.wpcomstaging.com/?guest=1'
				)
			);
			expect( createAnonymousTryThemeSite ).toHaveBeenCalledWith( {
				theme: 'assembler',
				styleVariation: 'dark',
			} );
			expect( getAnonymousTryThemeGuestUrl ).toHaveBeenCalledWith( 9 );
			expect( createTryThemeSite ).not.toHaveBeenCalled();
		} );

		it( 'opens the share link anyway when the wait ends without the preview being ready', async () => {
			( waitForAnonymousTryThemeReady as Mock ).mockResolvedValue( 'unknown' );

			renderStep();

			await waitFor( () => expect( browserLocation.replace ).toHaveBeenCalledWith( shareUrl ) );
			expect( getAnonymousTryThemeGuestUrl ).not.toHaveBeenCalled();
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_theme_try_ready',
				expect.objectContaining( { anonymous: true, blog_id: 9, theme_install: 'unknown' } )
			);
		} );

		it( 'opens the share link when no guest link can be had', async () => {
			( waitForAnonymousTryThemeReady as Mock ).mockResolvedValue( 'ready' );
			( getAnonymousTryThemeGuestUrl as Mock ).mockResolvedValue( null );

			renderStep();

			await waitFor( () => expect( browserLocation.replace ).toHaveBeenCalledWith( shareUrl ) );
		} );

		it( 'requires an account first when previews without an account are closed', async () => {
			( createAnonymousTryThemeSite as Mock ).mockRejectedValue( {
				statusCode: 404,
				error: 'rest_no_route',
			} );

			renderStep();

			await waitFor( () =>
				expect( browserLocation.replace ).toHaveBeenCalledWith(
					expect.stringContaining( 'require_account=1' )
				)
			);
			expect( createTryThemeSite ).not.toHaveBeenCalled();
		} );
	} );
} );
