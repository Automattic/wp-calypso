/**
 * @vitest-environment jsdom
 */
import { queryClient } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { SiteCopyCompletedNotice, useShouldShowSiteCopyCompletedNotice } from '..';
import { render } from '../../../../../test-utils';
import type { Site, SiteCopyInitialization } from '@automattic/api-core';

const siteId = 123;
const HOUR_IN_MS = 60 * 60 * 1000;
const dismissedPreference = `site-copy-completed-notice-dismissed-${ siteId }`;

function mockPreferences( preferences: Record< string, unknown > = {} ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: preferences } );
}

function mockCopy( status: SiteCopyInitialization[ 'status' ] = 'completed' ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/sites/${ siteId }/copy-from-site` )
		.reply( 200, {
			status,
			transfer_id: status === 'not_started' ? null : 42,
			error_code: null,
			completed_at: status === 'completed' ? Math.floor( Date.now() / 1000 ) : null,
		} );
}

function recentSite( {
	isAtomic = true,
	hoursAgo = 2,
}: { isAtomic?: boolean; hoursAgo?: number } = {} ) {
	return {
		ID: siteId,
		slug: 'copy.wpcomstaging.com',
		URL: 'https://copy.wpcomstaging.com',
		is_wpcom_atomic: isAtomic,
		options: { created_at: new Date( Date.now() - hoursAgo * HOUR_IN_MS ).toISOString() },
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

test( 'confirms a copy that has completed, with a link to the site', async () => {
	mockPreferences();
	mockCopy();
	render( <Harness site={ recentSite() } /> );

	await waitFor( () => expect( screen.getByText( 'Your copied site is ready!' ) ).toBeVisible() );
	expect( screen.getByRole( 'link', { name: /View site/ } ) ).toHaveAttribute(
		'href',
		'https://copy.wpcomstaging.com'
	);
} );

test.each( [
	[ 'while the copy is still running', 'started' as const ],
	[ 'for a site that isn’t a copy', 'not_started' as const ],
	[ 'when the copy failed', 'failed' as const ],
] )( 'stays hidden %s', async ( _, status ) => {
	mockPreferences();
	const copy = mockCopy( status );
	render( <Harness site={ recentSite() } /> );

	await waitFor( () => expect( copy.isDone() ).toBe( true ) );
	expect( screen.getByText( 'No notice' ) ).toBeVisible();
} );

test.each( [
	[ 'a Simple site', recentSite( { isAtomic: false } ), {} ],
	[ 'a site created more than a week ago', recentSite( { hoursAgo: 8 * 24 } ), {} ],
	[ 'a site whose notice was dismissed', recentSite(), { [ dismissedPreference ]: true } ],
] )( 'doesn’t fetch the copy of %s', async ( _, site, preferences ) => {
	mockPreferences( preferences );
	const copy = mockCopy();
	render( <Harness site={ site } /> );

	await waitFor( () => expect( screen.getByText( 'No notice' ) ).toBeVisible() );
	expect( copy.isDone() ).toBe( false );
} );

test( 'saves the dismissal', async () => {
	const user = userEvent.setup();
	let savedPreferences: Record< string, unknown > | undefined;
	mockPreferences()
		.post( '/rest/v1.1/me/preferences', ( body ) => {
			savedPreferences = body.calypso_preferences;
			return true;
		} )
		.reply( 200, { calypso_preferences: {} } );
	mockCopy();
	render( <Harness site={ recentSite() } /> );

	await waitFor( () => expect( screen.getByText( 'Your copied site is ready!' ) ).toBeVisible() );
	await user.click( screen.getByRole( 'button', { name: /Close|Dismiss/ } ) );

	expect( screen.queryByText( 'Your copied site is ready!' ) ).not.toBeInTheDocument();
	await waitFor( () => expect( savedPreferences ).toEqual( { [ dismissedPreference ]: true } ) );
} );
