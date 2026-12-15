/**
 * @vitest-environment jsdom
 */
import { claimPreviewSite, openPreviewSite } from '@automattic/api-core';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { type Mock, vi } from 'vitest';
import ClaimPreview from '../index';
import type { ReactNode } from 'react';

vi.mock( '@automattic/api-core', () => ( {
	claimPreviewSite: vi.fn(),
	openPreviewSite: vi.fn(),
} ) );
vi.mock( '@automattic/calypso-analytics', () => ( { getTracksAnonymousUserId: () => 'anon' } ) );
vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		Loading: ( { title }: { title: string } ) => <div>{ title }</div>,
		TopBar: () => null,
		Heading: ( { text }: { text: string } ) => <h1>{ text }</h1>,
		CenteredColumnLayout: ( props: { heading: ReactNode; children: ReactNode } ) => (
			<div>
				{ props.heading }
				{ props.children }
			</div>
		),
	},
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

const open = openPreviewSite as Mock;
const claim = claimPreviewSite as Mock;

function renderStep( stepName: string, claimSecret?: string ) {
	const submit = vi.fn();
	render(
		<MemoryRouter initialEntries={ [ `/setup/claim-preview/${ stepName }?site=123` ] }>
			<ClaimPreview
				navigation={ { submit } }
				stepName={ stepName }
				flow="claim-preview"
				claimSecret={ claimSecret }
			/>
		</MemoryRouter>
	);
	return submit;
}

describe( 'ClaimPreview', () => {
	beforeEach( () => {
		vi.resetAllMocks();
		vi.useFakeTimers( { shouldAdvanceTime: true } );
	} );
	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'opens the site from the link once it can be shown, without claiming it', async () => {
		open
			.mockResolvedValueOnce( { preview_url: null } )
			.mockResolvedValue( { preview_url: 'https://example.com/?share=abc' } );

		const submit = renderStep( 'open', 'secret' );
		await vi.advanceTimersByTimeAsync( 3000 );

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( { url: 'https://example.com/?share=abc' } )
		);
		expect( open ).toHaveBeenCalledWith( 123, 'secret' );
		expect( claim ).not.toHaveBeenCalled();
	} );

	it( 'claims the site, waiting while it is being set up', async () => {
		claim
			.mockRejectedValueOnce( { code: 'preview_site_not_ready' } )
			.mockResolvedValue( { launch_url: 'https://wordpress.com/setup/launch-site' } );

		const submit = renderStep( 'claim' );
		await vi.advanceTimersByTimeAsync( 3000 );

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( { url: 'https://wordpress.com/setup/launch-site' } )
		);
		expect( claim ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'explains a link that can no longer be used', async () => {
		claim.mockRejectedValue( { code: 'preview_site_not_found' } );

		const submit = renderStep( 'claim' );

		expect( await screen.findByText( 'This link can’t be used' ) ).toBeVisible();
		expect( submit ).not.toHaveBeenCalled();
	} );
} );
