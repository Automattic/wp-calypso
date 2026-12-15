/**
 * @vitest-environment jsdom
 */
import { openPreviewSite } from '@automattic/api-core';
import { browserLocation } from '@automattic/calypso-url';
import { render, screen, waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import OpenClaimPreview from '../index';
import type { ReactNode } from 'react';

vi.mock( '@automattic/api-core', () => ( { openPreviewSite: vi.fn() } ) );
vi.mock( '@automattic/calypso-url', () => ( { browserLocation: { replace: vi.fn() } } ) );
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
const STORED_SECRET = 'claim-preview-secret:123';
const preview = { blog_id: 123, preview_url: 'https://example.com/?share=abc', expires_at: null };
const notFound = { code: 'preview_site_not_found', statusCode: 404 };

const renderStep = () =>
	render(
		<OpenClaimPreview navigation={ { submit: vi.fn() } } stepName="open" flow="claim-preview" />
	);

describe( 'OpenClaimPreview', () => {
	beforeEach( () => {
		vi.useRealTimers();
		open.mockReset();
		( browserLocation.replace as Mock ).mockReset();
		window.history.replaceState( null, '', '/setup/claim-preview/open?site=123' );
		window.sessionStorage.setItem( STORED_SECRET, 'secret' );
	} );

	it( 'waits for the site, sends the person there and forgets the secret', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		open.mockResolvedValueOnce( { ...preview, preview_url: null } ).mockResolvedValue( preview );

		renderStep();
		await vi.advanceTimersByTimeAsync( 3000 );

		await waitFor( () =>
			expect( browserLocation.replace ).toHaveBeenCalledWith( preview.preview_url )
		);
		expect( open ).toHaveBeenCalledWith( 123, 'secret' );
		expect( window.sessionStorage.getItem( STORED_SECRET ) ).toBeNull();
	} );

	it( 'keeps the secret in the tab and offers to keep the site here when the cookie is blocked', async () => {
		open.mockImplementation( ( blogId: number, secret?: string ) =>
			secret ? Promise.resolve( preview ) : Promise.reject( notFound )
		);

		renderStep();

		expect( await screen.findByRole( 'link', { name: 'Keep this site' } ) ).toHaveAttribute(
			'href',
			'/setup/claim-preview?site=123'
		);
		expect( browserLocation.replace ).not.toHaveBeenCalled();
		expect( window.sessionStorage.getItem( STORED_SECRET ) ).toBe( 'secret' );
	} );

	it( 'explains a link that was used or is wrong', async () => {
		open.mockRejectedValue( notFound );

		renderStep();

		expect( await screen.findByText( 'This link can’t be used' ) ).toBeVisible();
		expect( browserLocation.replace ).not.toHaveBeenCalled();
	} );
} );
