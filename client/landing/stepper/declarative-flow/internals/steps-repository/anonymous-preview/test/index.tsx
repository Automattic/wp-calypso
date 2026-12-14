/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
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

const PREVIEW = {
	blogId: 123,
	siteUrl: 'https://example.wpcomstaging.com',
	status: 'ready' as const,
	previewUrl: 'https://example.wpcomstaging.com/?share=abc',
	expiresAt: '2027-01-13T10:00:00Z',
	claimUrl: '/setup/claim-preview?site=123#claim=secret',
};

const renderStep = () => {
	const submit = vi.fn();
	render(
		<AnonymousPreviewStep
			navigation={ { submit } as ComponentProps< typeof AnonymousPreviewStep >[ 'navigation' ] }
			stepName="preview"
			flow="preview-site"
		/>
	);
	return submit;
};

describe( 'AnonymousPreviewStep', () => {
	afterEach( () => rememberAnonymousPreview( null ) );

	it( 'frames the site through its share link, so it skips "Coming soon"', () => {
		rememberAnonymousPreview( { preview: PREVIEW, prompt: 'A bakery' } );
		renderStep();

		const src = new URL( screen.getByTitle( 'Your site preview' ).getAttribute( 'src' ) ?? '' );
		expect( src.origin ).toBe( 'https://example.wpcomstaging.com' );
		expect( src.searchParams.get( 'share' ) ).toBe( 'abc' );
		expect( src.searchParams.get( 'do_preview_no_interactions' ) ).toBe( 'true' );
	} );

	it( 'says the site is being set up while it has no share link', () => {
		rememberAnonymousPreview( {
			preview: { ...PREVIEW, status: 'setting_up', previewUrl: null, expiresAt: null },
			prompt: 'A bakery',
		} );
		renderStep();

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
