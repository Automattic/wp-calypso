/**
 * @vitest-environment jsdom
 */
import { queryClient } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { SiteCopyCompletedNotice, useShouldShowSiteCopyCompletedNotice } from '..';
import { render } from '../../../../../test-utils';
import type { AtomicTransferStatus, Site } from '@automattic/api-core';

const siteId = 123;
const transferId = 42;
const HOUR_IN_MS = 60 * 60 * 1000;

function mockPreferences( preferences: Record< string, unknown > = {} ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: preferences } )
		.post( '/rest/v1.1/me/preferences' )
		.reply( 200, ( request: Request ) => request.json() );
}

function mockTransfer( {
	status = 'completed',
	hoursAgo = 1,
}: { status?: AtomicTransferStatus; hoursAgo?: number } = {} ) {
	const createdAt = new Date( Date.now() - hoursAgo * HOUR_IN_MS )
		.toISOString()
		.replace( 'T', ' ' )
		.replace( /\.\d+Z$/, '' );
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/sites/${ siteId }/atomic/transfers/latest` )
		.reply( 200, {
			atomic_transfer_id: transferId,
			blog_id: siteId,
			status,
			created_at: createdAt,
			is_stuck: false,
			is_stuck_reset: false,
			in_lossless_revert: false,
		} );
}

function copiedSite( {
	flow = 'copy-site',
	isAtomic = true,
}: { flow?: string; isAtomic?: boolean } = {} ) {
	return {
		ID: siteId,
		slug: 'copy.wpcomstaging.com',
		URL: 'https://copy.wpcomstaging.com',
		is_wpcom_atomic: isAtomic,
		options: { site_creation_flow: flow },
	} as Site;
}

function Harness( { site }: { site: Site } ) {
	const shouldShow = useShouldShowSiteCopyCompletedNotice( site );
	return shouldShow ? <SiteCopyCompletedNotice key={ site.ID } site={ site } /> : <p>No notice</p>;
}

afterEach( () => {
	nock.cleanAll();
	queryClient.clear();
} );

test( 'confirms a copy that just finished, with a link to the site', async () => {
	mockPreferences();
	mockTransfer();
	render( <Harness site={ copiedSite() } /> );

	await waitFor( () => expect( screen.getByText( 'Your copied site is ready!' ) ).toBeVisible() );
	expect( screen.getByRole( 'link', { name: /View site/ } ) ).toHaveAttribute(
		'href',
		'https://copy.wpcomstaging.com'
	);
} );

test( 'waits for the copy to finish', async () => {
	mockPreferences();
	const transfer = mockTransfer( { status: 'active' } );
	render( <Harness site={ copiedSite() } /> );

	await waitFor( () => expect( transfer.isDone() ).toBe( true ) );
	expect( screen.getByText( 'No notice' ) ).toBeVisible();
} );

test( 'leaves out copies from more than a week ago', async () => {
	mockPreferences();
	const transfer = mockTransfer( { hoursAgo: 8 * 24 } );
	render( <Harness site={ copiedSite() } /> );

	await waitFor( () => expect( transfer.isDone() ).toBe( true ) );
	expect( screen.getByText( 'No notice' ) ).toBeVisible();
} );

test.each( [
	[ 'created by another flow', { flow: 'onboarding' } ],
	[ 'whose copy never started', { isAtomic: false } ],
] )( 'doesn’t fetch the transfer of a site %s', async ( _, site ) => {
	mockPreferences();
	const transfer = mockTransfer();
	render( <Harness site={ copiedSite( site ) } /> );

	await waitFor( () => expect( screen.getByText( 'No notice' ) ).toBeVisible() );
	expect( transfer.isDone() ).toBe( false );
} );

test( 'stays dismissed for the copy it was dismissed for', async () => {
	mockPreferences( { [ `site-copy-completed-notice-dismissed-${ siteId }` ]: transferId } );
	const transfer = mockTransfer();
	render( <Harness site={ copiedSite() } /> );

	await waitFor( () => expect( transfer.isDone() ).toBe( true ) );
	expect( screen.getByText( 'No notice' ) ).toBeVisible();
} );

test( 'saves the copy’s transfer when dismissed', async () => {
	const user = userEvent.setup();
	let savedPreferences: Record< string, unknown > | undefined;
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } )
		.post( '/rest/v1.1/me/preferences', ( body ) => {
			savedPreferences = body.calypso_preferences;
			return true;
		} )
		.reply( 200, { calypso_preferences: {} } );
	mockTransfer();
	render( <Harness site={ copiedSite() } /> );

	await waitFor( () => expect( screen.getByText( 'Your copied site is ready!' ) ).toBeVisible() );
	await user.click( screen.getByRole( 'button', { name: /Close|Dismiss/ } ) );

	expect( screen.queryByText( 'Your copied site is ready!' ) ).not.toBeInTheDocument();
	await waitFor( () =>
		expect( savedPreferences ).toEqual( {
			[ `site-copy-completed-notice-dismissed-${ siteId }` ]: transferId,
		} )
	);
} );
