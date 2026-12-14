/**
 * @vitest-environment jsdom
 */
import {
	createAnonymousPreviewSite,
	fetchAnonymousPreviewAgentPrompt,
	type AnonymousPreviewSite,
} from '@automattic/api-core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import AnonymousPreviewPromptStep from '../index';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';

vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		TopBar: () => null,
		Heading: ( { text }: { text: string } ) => <h1>{ text }</h1>,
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
		PrimaryButton: ( props: ButtonHTMLAttributes< HTMLButtonElement > & { isBusy?: boolean } ) => {
			const { isBusy: _isBusy, ...rest } = props;
			return <button { ...rest } />;
		},
	},
} ) );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	createAnonymousPreviewSite: vi.fn(),
	fetchAnonymousPreviewAgentPrompt: vi.fn(),
} ) );

const REPLY: AnonymousPreviewSite = {
	blog_id: 123,
	site_url: 'https://example.wpcomstaging.com',
	status: 'ready',
	preview_url: 'https://example.wpcomstaging.com/?share=abc',
	expires_at: '2027-01-13T10:00:00Z',
	claim_secret: 'secret',
	claim_url: 'https://wordpress.com/setup/claim-preview?site=123#claim=secret',
};

const PREVIEW = {
	blogId: 123,
	siteUrl: REPLY.site_url,
	status: 'ready',
	previewUrl: REPLY.preview_url,
	expiresAt: REPLY.expires_at,
	claimUrl: '/setup/claim-preview?site=123#claim=secret',
};

const renderStep = () => {
	const submit = vi.fn();
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	} );
	render(
		<QueryClientProvider client={ queryClient }>
			<AnonymousPreviewPromptStep
				navigation={
					{ submit } as ComponentProps< typeof AnonymousPreviewPromptStep >[ 'navigation' ]
				}
				stepName="describe"
				flow="preview-site"
			/>
		</QueryClientProvider>
	);
	return submit;
};

describe( 'AnonymousPreviewPromptStep', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( fetchAnonymousPreviewAgentPrompt ).mockRejectedValue( new Error( 'Not found' ) );
	} );

	it( 'builds a preview from the prompt', async () => {
		vi.mocked( createAnonymousPreviewSite ).mockResolvedValue( REPLY );
		const submit = renderStep();

		expect( screen.getByRole( 'button', { name: 'Build my site' } ) ).toBeDisabled();
		await userEvent.type( screen.getByLabelText( 'What is your site about?' ), '  A bakery  ' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Build my site' } ) );

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( { preview: PREVIEW, prompt: 'A bakery' } )
		);
		expect( vi.mocked( createAnonymousPreviewSite ).mock.calls[ 0 ][ 0 ] ).toBe( 'A bakery' );
	} );

	it( 'fills the box from a starter', async () => {
		renderStep();

		await userEvent.click( screen.getByRole( 'button', { name: 'Restaurant' } ) );

		expect( screen.getByLabelText( 'What is your site about?' ) ).toHaveValue(
			'A website for my restaurant. Show our menu, opening hours and where to find us.'
		);
	} );

	it( 'says when there have been too many previews', async () => {
		vi.mocked( createAnonymousPreviewSite ).mockRejectedValue(
			Object.assign( new Error( 'Too many' ), {
				status: 429,
				statusCode: 429,
				error: 'preview_site_rate_limited',
			} )
		);
		const submit = renderStep();

		await userEvent.type( screen.getByLabelText( 'What is your site about?' ), 'A bakery' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Build my site' } ) );

		// The notice also speaks its text to screen readers, so it appears twice.
		const [ notice ] = await screen.findAllByText( /a lot of previews from here today/ );
		expect( notice ).toBeVisible();
		expect( submit ).not.toHaveBeenCalled();
	} );

	it( 'offers the agent prompt only when the server has one', async () => {
		vi.mocked( fetchAnonymousPreviewAgentPrompt ).mockResolvedValue( {
			prompt: 'Make me a WordPress.com preview.',
		} );
		renderStep();

		expect( await screen.findByRole( 'button', { name: 'Copy prompt' } ) ).toBeVisible();
	} );
} );
