/**
 * @vitest-environment jsdom
 */
import { fetchAnonymousPreviewGuestLink } from '@automattic/api-core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { rememberAnonymousPreview } from 'calypso/landing/stepper/utils/anonymous-preview';
import AnonymousPreviewStep from '../index';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';

vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		TopBar: ( { rightElement }: { rightElement: ReactNode } ) => <div>{ rightElement }</div>,
		WideLayout: ( { topBar, children }: { topBar: ReactNode; children: ReactNode } ) => (
			<div>
				{ topBar }
				{ children }
			</div>
		),
		PrimaryButton: ( props: ButtonHTMLAttributes< HTMLButtonElement > ) => <button { ...props } />,
	},
} ) );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	fetchAnonymousPreviewGuestLink: vi.fn(),
} ) );

const wpError = ( statusCode: number, error: string ) =>
	Object.assign( new Error( error ), { status: statusCode, statusCode, error } );

const GUEST_URL = 'https://example.wpcomstaging.com/?wpcom_preview_guest=payload.sig';

const PREVIEW = {
	blogId: 123,
	siteUrl: 'https://example.wpcomstaging.com',
	status: 'ready' as const,
	previewUrl: 'https://example.wpcomstaging.com/?share=abc',
	expiresAt: '2027-01-13T10:00:00Z',
	claimUrl: '/setup/claim-preview?site=123',
};

const renderStep = () => {
	const submit = vi.fn();
	render(
		<QueryClientProvider client={ new QueryClient() }>
			<AnonymousPreviewStep
				navigation={ { submit } as ComponentProps< typeof AnonymousPreviewStep >[ 'navigation' ] }
				stepName="preview"
				flow="preview-site"
			/>
		</QueryClientProvider>
	);
	return submit;
};

describe( 'AnonymousPreviewStep', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( fetchAnonymousPreviewGuestLink ).mockResolvedValue( {
			guest_url: GUEST_URL,
			expires_at: '2026-12-14T22:00:00Z',
		} );
	} );
	afterEach( () => rememberAnonymousPreview( null ) );

	const frameSrc = async () =>
		new URL( ( await screen.findByTitle( 'Your site preview' ) ).getAttribute( 'src' ) ?? '' );

	it( 'frames the site through a guest link, so it skips "Coming soon"', async () => {
		rememberAnonymousPreview( { preview: PREVIEW, prompt: 'A bakery' } );
		renderStep();

		const src = await frameSrc();
		expect( fetchAnonymousPreviewGuestLink ).toHaveBeenCalledWith( 123 );
		expect( src.origin ).toBe( 'https://example.wpcomstaging.com' );
		expect( src.searchParams.get( 'wpcom_preview_guest' ) ).toBe( 'payload.sig' );
		expect( src.searchParams.get( 'do_preview_no_interactions' ) ).toBe( 'true' );
	} );

	it( 'falls back to the share link when there is no guest link', async () => {
		vi.mocked( fetchAnonymousPreviewGuestLink ).mockRejectedValue(
			wpError( 403, 'preview_site_guest_unavailable' )
		);
		rememberAnonymousPreview( { preview: PREVIEW, prompt: 'A bakery' } );
		renderStep();

		expect( ( await frameSrc() ).searchParams.get( 'share' ) ).toBe( 'abc' );
	} );

	it( 'shows the share link while the guest link is not ready yet', async () => {
		vi.mocked( fetchAnonymousPreviewGuestLink ).mockRejectedValue(
			wpError( 409, 'preview_site_not_ready' )
		);
		rememberAnonymousPreview( { preview: PREVIEW, prompt: 'A bakery' } );
		renderStep();

		expect( ( await frameSrc() ).searchParams.get( 'share' ) ).toBe( 'abc' );
	} );

	it( 'says when the preview cannot be shown', async () => {
		vi.mocked( fetchAnonymousPreviewGuestLink ).mockRejectedValue(
			wpError( 404, 'preview_site_not_found' )
		);
		rememberAnonymousPreview( {
			preview: { ...PREVIEW, status: 'setting_up', previewUrl: null, expiresAt: null },
			prompt: 'A bakery',
		} );
		renderStep();

		expect( await screen.findByText( /couldn’t show your preview here/ ) ).toBeVisible();
	} );

	it( 'says the site is being set up until it is ready to show', async () => {
		vi.mocked( fetchAnonymousPreviewGuestLink ).mockRejectedValue(
			wpError( 409, 'preview_site_not_ready' )
		);
		rememberAnonymousPreview( {
			preview: { ...PREVIEW, status: 'setting_up', previewUrl: null, expiresAt: null },
			prompt: 'A bakery',
		} );
		renderStep();

		await waitFor( () => expect( fetchAnonymousPreviewGuestLink ).toHaveBeenCalled() );
		expect( screen.queryByTitle( 'Your site preview' ) ).not.toBeInTheDocument();
		expect( screen.getByText( /Your site is being set up\. You can keep it now/ ) ).toBeVisible();
	} );

	it( 'opens the claim link to keep the site', async () => {
		rememberAnonymousPreview( { preview: PREVIEW, prompt: 'A bakery' } );
		const submit = renderStep();

		await userEvent.click( screen.getAllByRole( 'button', { name: 'Keep this site' } )[ 0 ] );

		expect( submit ).toHaveBeenCalledWith( { action: 'keep', claimUrl: PREVIEW.claimUrl } );
	} );

	it( 'starts again when this tab has no preview', () => {
		const submit = renderStep();
		expect( submit ).toHaveBeenCalledWith( { action: 'restart' } );
	} );
} );
