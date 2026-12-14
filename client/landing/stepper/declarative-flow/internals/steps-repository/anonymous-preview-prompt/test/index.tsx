/**
 * @vitest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import {
	AnonymousPreviewRequestError,
	createAnonymousPreview,
	fetchAgentPrompt,
} from 'calypso/landing/stepper/utils/anonymous-preview';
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
vi.mock( 'calypso/landing/stepper/utils/anonymous-preview', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	createAnonymousPreview: vi.fn(),
	fetchAgentPrompt: vi.fn(),
} ) );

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
		<AnonymousPreviewPromptStep
			navigation={
				{ submit } as ComponentProps< typeof AnonymousPreviewPromptStep >[ 'navigation' ]
			}
			stepName="describe"
			flow="preview-site"
		/>
	);
	return submit;
};

describe( 'AnonymousPreviewPromptStep', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( fetchAgentPrompt ).mockResolvedValue( null );
	} );

	it( 'builds a preview from the prompt', async () => {
		vi.mocked( createAnonymousPreview ).mockResolvedValue( PREVIEW );
		const submit = renderStep();

		expect( screen.getByRole( 'button', { name: 'Build my site' } ) ).toBeDisabled();
		await userEvent.type( screen.getByLabelText( 'What is your site about?' ), '  A bakery  ' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Build my site' } ) );

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( { preview: PREVIEW, prompt: 'A bakery' } )
		);
		expect( createAnonymousPreview ).toHaveBeenCalledWith( 'A bakery' );
	} );

	it( 'fills the box from a starter', async () => {
		renderStep();

		await userEvent.click( screen.getByRole( 'button', { name: 'Restaurant' } ) );

		expect( screen.getByLabelText( 'What is your site about?' ) ).toHaveValue(
			'A website for my restaurant. Show our menu, opening hours and where to find us.'
		);
	} );

	it( 'says when there have been too many previews', async () => {
		vi.mocked( createAnonymousPreview ).mockRejectedValue(
			new AnonymousPreviewRequestError( 'rate_limited' )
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
		vi.mocked( fetchAgentPrompt ).mockResolvedValue( 'Make me a WordPress.com preview.' );
		renderStep();

		expect( await screen.findByRole( 'button', { name: 'Copy prompt' } ) ).toBeVisible();
	} );
} );
