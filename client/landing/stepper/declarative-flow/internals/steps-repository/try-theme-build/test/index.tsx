/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import { getSiteAdminUrl } from 'calypso/landing/stepper/utils/blueprint-archive-import';
import {
	createAnonymousTryThemeSite,
	createTryThemeSite,
	getRememberedAnonymousTryThemePreview,
	getRememberedTryThemeSite,
	getTryThemeDetails,
	waitForTryThemeInstall,
} from 'calypso/landing/stepper/utils/try-theme';
import { waitForWowFunnelReady } from 'calypso/landing/stepper/utils/wow-funnel';
import TryThemeBuild from '../index';
import { THEME_SETTLE_MS } from '../preview';
import type { ReactNode } from 'react';

let mockQueryParams = new URLSearchParams();
let mockLoggedIn = true;

vi.mock( 'react-redux', () => ( { useSelector: () => mockLoggedIn } ) );

vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		Loading: ( { title }: { title: string } ) => <div>{ title }</div>,
		TopBar: ( { rightElement }: { rightElement?: ReactNode } ) => <div>{ rightElement }</div>,
		WideLayout: ( { topBar, children }: { topBar: ReactNode; children: ReactNode } ) => (
			<div>
				{ topBar }
				{ children }
			</div>
		),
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

vi.mock( 'calypso/landing/stepper/utils/blueprint-archive-import', () => ( {
	getSiteAdminUrl: vi.fn(),
	getSiteEditorUrl: ( adminUrl: string ) => `${ adminUrl }site-editor.php?canvas=edit`,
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
		getRememberedAnonymousTryThemePreview: vi.fn(),
		forgetTryThemeSite: vi.fn(),
		getRememberedTryThemeSite: vi.fn(),
		getTryThemeDetails: vi.fn(),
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
		mockLoggedIn = true;
		( getRememberedAnonymousTryThemePreview as Mock ).mockReturnValue( null );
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
		( getSiteAdminUrl as Mock ).mockResolvedValue( 'https://try.wpcomstaging.com/wp-admin/' );
	} );

	it( 'makes the site, waits on it, and opens its Site Editor', async () => {
		renderStep();

		expect( screen.getByText( 'Creating your site' ) ).toBeVisible();
		await waitFor( () =>
			expect( browserLocation.replace ).toHaveBeenCalledWith(
				'https://try.wpcomstaging.com/wp-admin/site-editor.php?canvas=edit'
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

	it( 'opens the Site Editor anyway when the theme is slow to go on', async () => {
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

	it( 'explains the preview limit', async () => {
		( createTryThemeSite as Mock ).mockRejectedValue( {
			error: 'preview_site_limit_reached',
			message: 'You already have 10 preview sites.',
		} );

		renderStep();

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
	describe( 'not signed in', () => {
		const preview = {
			blogId: 9,
			siteUrl: 'https://try9.wpcomstaging.com',
			status: 'ready',
			previewUrl: 'https://try9.wpcomstaging.com/?share=abc',
			expiresAt: null,
			claimUrl: '/setup/claim-preview?site=9',
		};

		beforeEach( () => {
			mockLoggedIn = false;
		} );

		it( 'makes an anonymous preview and frames it with a way to keep it', async () => {
			( createAnonymousTryThemeSite as Mock ).mockResolvedValue( {
				...preview,
				createdAt: Date.now() - 60000,
			} );
			renderStep();

			expect( await screen.findByTitle( 'Your site preview' ) ).toHaveAttribute(
				'src',
				expect.stringContaining( 'https://try9.wpcomstaging.com/?share=abc' )
			);
			const keep = screen.getByRole( 'link', { name: 'Keep this site' } );
			expect( keep ).toHaveAttribute( 'href', '/setup/claim-preview?site=9' );
			await userEvent.click( keep );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_theme_try_keep_click',
				expect.objectContaining( { blog_id: 9, style_variation: 'dark', logged_in: false } )
			);
			expect( createAnonymousTryThemeSite ).toHaveBeenCalledWith( {
				theme: 'assembler',
				styleVariation: 'dark',
			} );
			expect( createTryThemeSite ).not.toHaveBeenCalled();
			expect( browserLocation.replace ).not.toHaveBeenCalled();
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_theme_try_start',
				expect.objectContaining( { theme: 'assembler', logged_in: false } )
			);
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_theme_try_ready',
				expect.objectContaining( {
					blog_id: 9,
					logged_in: false,
					ms_to_ready: expect.any( Number ),
				} )
			);
		} );

		it( 'waits for the theme before framing a preview it just made', async () => {
			vi.useFakeTimers( { shouldAdvanceTime: true } );
			( createAnonymousTryThemeSite as Mock ).mockResolvedValue( {
				...preview,
				createdAt: Date.now(),
			} );
			renderStep();

			// The preview is on screen (it records its view), still waiting for the theme.
			await waitFor( () =>
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_theme_try_preview_view',
					expect.objectContaining( { blog_id: 9, style_variation: 'dark', attempt: 0 } )
				)
			);
			expect( screen.getByText( 'Creating your site' ) ).toBeVisible();
			expect( screen.queryByTitle( 'Your site preview' ) ).toBeNull();
			expect( recordTracksEvent ).not.toHaveBeenCalledWith(
				'calypso_theme_try_ready',
				expect.anything()
			);

			// Then frames it, once the theme has had its time to go on.
			act( () => {
				vi.advanceTimersByTime( THEME_SETTLE_MS );
			} );
			expect( await screen.findByTitle( 'Your site preview' ) ).toBeVisible();
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_theme_try_ready',
				expect.objectContaining( { blog_id: 9, logged_in: false } )
			);
			vi.useRealTimers();
		} );

		it( 'shows the preview this tab already made instead of making another', async () => {
			( getRememberedAnonymousTryThemePreview as Mock ).mockReturnValue( {
				...preview,
				createdAt: Date.now() - 60000,
			} );
			renderStep();

			expect( await screen.findByTitle( 'Your site preview' ) ).toBeVisible();
			expect( createAnonymousTryThemeSite ).not.toHaveBeenCalled();
			// It was recorded ready when it was made.
			expect( recordTracksEvent ).not.toHaveBeenCalledWith(
				'calypso_theme_try_ready',
				expect.anything()
			);
		} );

		it( 'offers signup with the theme where anonymous previews are not available', async () => {
			// A wpcom/v2 error: the WP REST code is `code`.
			( createAnonymousTryThemeSite as Mock ).mockRejectedValue( {
				code: 'rest_no_route',
				message: 'No route was found matching the URL and request method.',
				status: 404,
			} );
			renderStep();

			await waitFor( () =>
				expect(
					screen.getByRole( 'link', { name: 'Start a site with this theme' } )
				).toHaveAttribute(
					'href',
					'/start/with-theme?ref=try-theme&theme=assembler&theme_type=premium&intervalType=yearly&style_variation=dark&premium=true'
				)
			);
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_theme_try_failed',
				expect.objectContaining( {
					reason: 'unavailable',
					code: 'rest_no_route',
					logged_in: false,
				} )
			);
		} );
	} );
} );
