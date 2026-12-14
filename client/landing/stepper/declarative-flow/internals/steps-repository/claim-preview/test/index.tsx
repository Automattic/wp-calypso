/**
 * @vitest-environment jsdom
 */
import { claimPreviewSiteWithSession } from '@automattic/api-core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import ClaimPreview from '../index';
import type { ReactNode } from 'react';

vi.mock( '@automattic/api-core', () => ( {
	claimPreviewSiteWithSession: vi.fn(),
} ) );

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
vi.mock( '@automattic/calypso-analytics', () => ( {
	getTracksAnonymousUserId: () => 'anon-123',
} ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

let mockEmailVerified = true;
const mockDispatch = vi.fn();
vi.mock( 'calypso/state', () => ( {
	useDispatch: () => mockDispatch,
	useSelector: () => mockEmailVerified,
} ) );
vi.mock( 'calypso/state/current-user/actions', () => ( {
	redirectToLogout: ( url: string ) => ( { type: 'LOGOUT', url } ),
} ) );
vi.mock( 'calypso/state/current-user/selectors', () => ( {
	isCurrentUserEmailVerified: vi.fn(),
} ) );

const claim = claimPreviewSiteWithSession as Mock;

function renderStep() {
	const submit = vi.fn();
	const { unmount } = render(
		<ClaimPreview navigation={ { submit } } stepName="claim" flow="claim-preview" />
	);
	return Object.assign( submit, { unmount } );
}

function openClaimLink( search: string, secret?: string ) {
	window.history.replaceState( null, '', `/setup/claim-preview/claim${ search }` );
	if ( secret ) {
		window.sessionStorage.setItem( 'claim-preview-secret:123', secret );
	}
}

describe( 'ClaimPreview', () => {
	beforeEach( () => {
		vi.useRealTimers();
		window.sessionStorage.clear();
		claim.mockReset();
		mockEmailVerified = true;
	} );

	it( 'claims with the stored secret and hands on where to launch', async () => {
		openClaimLink( '?site=123', 'secret' );
		claim.mockResolvedValue( {
			blog_id: 123,
			site_url: 'https://example.wpcomstaging.com',
			launch_url: 'https://wordpress.com/setup/launch-site?siteSlug=example.wpcomstaging.com',
		} );

		const submit = renderStep();

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( {
				launchUrl: 'https://wordpress.com/setup/launch-site?siteSlug=example.wpcomstaging.com',
			} )
		);
		expect( claim ).toHaveBeenCalledWith( 123, 'secret', 'anon-123' );
		expect( window.sessionStorage.getItem( 'claim-preview-secret:123' ) ).toBeNull();
	} );

	it( 'claims with the secret saved in a cookie when the link has none', async () => {
		openClaimLink( '?site=123' );
		claim.mockResolvedValue( {
			blog_id: 123,
			site_url: 'https://example.wpcomstaging.com',
			launch_url: '/setup/launch-site?siteSlug=example.wpcomstaging.com',
		} );

		const submit = renderStep();

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( {
				launchUrl: '/setup/launch-site?siteSlug=example.wpcomstaging.com',
			} )
		);
		expect( claim ).toHaveBeenCalledWith( 123, null, 'anon-123' );
	} );

	it( 'asks for the link again when neither the link nor a cookie has a secret', async () => {
		openClaimLink( '?site=123' );
		claim.mockRejectedValue( { error: 'preview_site_not_found', statusCode: 404 } );

		renderStep();

		expect( await screen.findByText( 'Open your link again' ) ).toBeVisible();
	} );

	it( 'asks for the link again when it names no site', async () => {
		openClaimLink( '' );

		renderStep();

		expect( await screen.findByText( 'Open your link again' ) ).toBeVisible();
		expect( claim ).not.toHaveBeenCalled();
	} );

	it( 'explains a link that was used or is wrong, and forgets its secret', async () => {
		openClaimLink( '?site=123', 'secret' );
		claim.mockRejectedValue( { error: 'preview_site_not_found', statusCode: 404 } );

		renderStep();

		expect( await screen.findByText( 'This link can’t be used' ) ).toBeVisible();
		expect( window.sessionStorage.getItem( 'claim-preview-secret:123' ) ).toBeNull();
	} );

	it( 'asks an unverified account to confirm its email when it has too many previews', async () => {
		mockEmailVerified = false;
		openClaimLink( '?site=123', 'secret' );
		claim.mockRejectedValue( { error: 'preview_site_limit_reached', statusCode: 409 } );

		renderStep();

		expect(
			await screen.findByText(
				'Confirm your email to keep more previews, then open the link again.'
			)
		).toBeVisible();
	} );

	it( 'waits and tries again while the preview is still being set up', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		openClaimLink( '?site=123', 'secret' );
		claim
			.mockRejectedValueOnce( { error: 'preview_site_not_ready', statusCode: 409 } )
			.mockResolvedValueOnce( { blog_id: 123, site_url: 'u', launch_url: 'l' } );

		const submit = renderStep();

		await vi.advanceTimersByTimeAsync( 3000 );

		await waitFor( () => expect( submit ).toHaveBeenCalled() );
		expect( claim ).toHaveBeenCalledTimes( 2 );
		expect( screen.queryByRole( 'heading' ) ).not.toBeInTheDocument();
	} );

	it( 'stops asking once the person leaves the page', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		openClaimLink( '?site=123', 'secret' );
		claim.mockRejectedValue( { error: 'preview_site_not_ready', statusCode: 409 } );

		const step = renderStep();
		await waitFor( () => expect( claim ).toHaveBeenCalledTimes( 1 ) );
		step.unmount();

		await vi.advanceTimersByTimeAsync( 30000 );

		expect( claim ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'offers to try again when the preview stays busy, and claims when asked', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		openClaimLink( '?site=123', 'secret' );
		claim.mockRejectedValue( { error: 'preview_site_busy', statusCode: 409 } );

		const submit = renderStep();
		await vi.advanceTimersByTimeAsync( 20 * 3000 );

		expect( await screen.findByText( 'Your site is still being set up' ) ).toBeVisible();

		claim.mockResolvedValue( { blog_id: 123, site_url: 'u', launch_url: 'l' } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( { launchUrl: 'l' } ) );
	} );

	it( 'lets an account that can’t keep a preview log out and come back to the link', async () => {
		openClaimLink( '?site=123', 'secret' );
		claim.mockRejectedValue( { error: 'preview_site_claim_forbidden', statusCode: 403 } );

		renderStep();
		await userEvent.click(
			await screen.findByRole( 'button', { name: 'Log in with another account' } )
		);

		expect( mockDispatch ).toHaveBeenCalledWith( {
			type: 'LOGOUT',
			url: window.location.href,
		} );
		expect( window.sessionStorage.getItem( 'claim-preview-secret:123' ) ).toBe( 'secret' );
	} );
} );
