/**
 * @vitest-environment jsdom
 */
import { claimPreviewSite } from '@automattic/api-core';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { type Mock, vi } from 'vitest';
import ClaimPreview from '../index';
import type { ReactNode } from 'react';

vi.mock( '@automattic/api-core', () => ( {
	claimPreviewSite: vi.fn(),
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

const claim = claimPreviewSite as Mock;

function renderStep() {
	const submit = vi.fn();
	render(
		<MemoryRouter initialEntries={ [ '/setup/claim-preview/claim?site=123' ] }>
			<ClaimPreview navigation={ { submit } } stepName="claim" flow="claim-preview" />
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

	it( 'claims the site, waiting while it is being set up', async () => {
		claim
			.mockRejectedValueOnce( { code: 'preview_site_not_ready' } )
			.mockResolvedValue( { launch_url: 'https://wordpress.com/setup/launch-site' } );

		const submit = renderStep();
		await vi.advanceTimersByTimeAsync( 3000 );

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( {
				launchUrl: 'https://wordpress.com/setup/launch-site',
			} )
		);
		expect( claim ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'explains a site that can no longer be kept', async () => {
		claim.mockRejectedValue( { code: 'preview_site_not_found' } );

		const submit = renderStep();

		expect( await screen.findByText( 'This site can’t be kept' ) ).toBeVisible();
		expect( submit ).not.toHaveBeenCalled();
	} );
} );
