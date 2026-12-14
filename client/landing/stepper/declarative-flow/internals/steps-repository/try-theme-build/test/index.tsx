/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import { getSiteAdminUrl } from 'calypso/landing/stepper/utils/blueprint-archive-import';
import {
	createTryThemeSite,
	getRememberedTryThemeSite,
	waitForTryThemeInstall,
} from 'calypso/landing/stepper/utils/try-theme';
import { waitForWowFunnelReady } from 'calypso/landing/stepper/utils/wow-funnel';
import TryThemeBuild from '../index';
import type { ReactNode } from 'react';

let mockQueryParams = new URLSearchParams();

vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		Loading: ( { title }: { title: string } ) => <div>{ title }</div>,
		TopBar: () => null,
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
	}: {
		children: ReactNode;
		onClick?: () => void;
		href?: string;
	} ) =>
		href ? <a href={ href }>{ children }</a> : <button onClick={ onClick }>{ children }</button>,
	__experimentalHStack: ( { children }: { children: ReactNode } ) => <div>{ children }</div>,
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
		createTryThemeSite: vi.fn(),
		forgetTryThemeSite: vi.fn(),
		getRememberedTryThemeSite: vi.fn(),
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
		mockQueryParams = new URLSearchParams( 'theme=assembler&style_variation=dark' );
		( getRememberedTryThemeSite as Mock ).mockReturnValue( null );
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

		expect( screen.getByText( 'Setting up your site with this theme…' ) ).toBeVisible();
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
			'calypso_try_theme_site_ready',
			expect.objectContaining( { theme: 'assembler', blog_id: 7, theme_install: 'active' } )
		);
	} );

	it( 'opens the Site Editor anyway when the theme is slow to go on', async () => {
		( waitForTryThemeInstall as Mock ).mockResolvedValue( 'timeout' );

		renderStep();

		await waitFor( () => expect( browserLocation.replace ).toHaveBeenCalled() );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_try_theme_site_ready',
			expect.objectContaining( { theme_install: 'timeout' } )
		);
	} );

	it( 'offers signup with the theme when it fails to go on', async () => {
		( waitForTryThemeInstall as Mock ).mockResolvedValue( 'failed' );

		renderStep();

		expect( await screen.findByText( 'Start a site with this theme' ) ).toBeVisible();
		expect( browserLocation.replace ).not.toHaveBeenCalled();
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

	it( 'offers signup with the theme when the site cannot be made', async () => {
		( createTryThemeSite as Mock ).mockRejectedValue( { error: 'invalid_preview_site_theme' } );

		renderStep();

		expect( await screen.findByText( 'Start a site with this theme' ) ).toHaveAttribute(
			'href',
			'/start/with-theme?ref=try-theme&theme=assembler&style_variation=dark'
		);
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
} );
