/**
 * @vitest-environment jsdom
 */

import { queryClient, siteBySlugQuery } from '@automattic/api-queries';
import nock from 'nock';
import { vi } from 'vitest';
import {
	NOW,
	SITE_ID,
	expiryInDays,
	grace,
	makePurchase,
	revertedTransfer,
} from '../../plan-expiry-notice/test/fixtures';
import { ensureSiteExpiryNoticeData } from '../ensure-site-expiry-notice-data';
import { getAtomicRevivalStep } from '../get-atomic-revival-step';
import { PURCHASES_STALE_TIME } from '../use-site-expiry-notice';
import type { Site, SiteOptions } from '@automattic/api-core';

const api = () => nock( 'https://public-api.wordpress.com' );
const upgrades = ( purchases: unknown[] ) =>
	api().get( '/rest/v1.2/upgrades' ).query( true ).reply( 200, purchases );
const SLUG = 'example.wordpress.com';
const site = ( is_wpcom_atomic = false ) => ( { ID: SITE_ID, slug: SLUG, is_wpcom_atomic } );
const siteWithStep = ( atomic_revival_step: SiteOptions[ 'atomic_revival_step' ] ) => ( {
	...site(),
	options: { atomic_revival_step } as SiteOptions,
} );

const PURCHASES_KEY = [ 'upgrades', 'site', SITE_ID ];
const CURRENT_USER_KEY = [ 'site', SITE_ID, 'users', 'current' ];
const TRANSFER_KEY = [ 'site', SITE_ID, 'expiry-notice', 'transfer' ];

beforeEach( () => {
	vi.setSystemTime( NOW );
	queryClient.clear();
} );
afterEach( () => vi.useRealTimers() );

test.each( [
	[ 'before expiry', makePurchase( { expiry_date: expiryInDays( 3 ) } ), false, false ],
	[ 'in grace on an Atomic site', grace(), true, false ],
	[ 'in grace on a Simple site', grace(), false, true ],
] )(
	'with a plan %s it never asks for the transfer; the meta only when dismissible: %s',
	async ( _, purchase, isAtomic, fetchesMeta ) => {
		upgrades( [ purchase ] );
		const transfer = api()
			.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
			.query( true )
			.reply( 200, {} );
		const meta = api()
			.get( `/wp/v2/sites/${ SITE_ID }/users/me` )
			.query( true )
			.reply( 200, { id: 1, name: 'me', slug: 'me', meta: {} } );

		await ensureSiteExpiryNoticeData( site( isAtomic ) );

		expect( queryClient.getQueryData( PURCHASES_KEY ) ).toHaveLength( 1 );
		expect( transfer.isDone() ).toBe( false );
		expect( meta.isDone() ).toBe( fetchesMeta );
	}
);

test( 'a step on a Simple site settles the transfer and the dismissal meta', async () => {
	upgrades( [] )
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, revertedTransfer( 10 ) )
		.get( `/wp/v2/sites/${ SITE_ID }/users/me` )
		.query( true )
		.reply( 200, { id: 1, name: 'me', slug: 'me', meta: {} } );

	await ensureSiteExpiryNoticeData( siteWithStep( 'renew-plan' ) );

	expect( queryClient.getQueryData( TRANSFER_KEY ) ).toBeDefined();
	expect( queryClient.getQueryData( CURRENT_USER_KEY ) ).toBeDefined();
} );

test( 'a null step makes no transfer request', async () => {
	upgrades( [] );
	const transfer = api()
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, revertedTransfer( 10 ) );

	await ensureSiteExpiryNoticeData( siteWithStep( null ) );

	expect( transfer.isDone() ).toBe( false );
} );

test( 'refetches a revival site saved earlier, whose step may have moved on outside the Dashboard', async () => {
	const restored = siteWithStep( 'activate-hosting' );
	const { queryKey } = siteBySlugQuery( SLUG );
	queryClient.setQueryData( queryKey, restored as Site, {
		updatedAt: Date.parse( NOW ) - 60 * 60 * 1000,
	} );
	upgrades( [] )
		.get( `/rest/v1.1/sites/${ SLUG }` )
		.query( true )
		.reply( 200, {
			...restored,
			is_wpcom_atomic: true,
			options: { atomic_revival_step: 'restore-backup' },
		} )
		.get( `/wp/v2/sites/${ SITE_ID }/users/me` )
		.query( true )
		.reply( 200, { id: 1, name: 'me', slug: 'me', meta: {} } );

	await ensureSiteExpiryNoticeData( restored );

	expect( getAtomicRevivalStep( queryClient.getQueryData( queryKey ) ) ).toBe( 'restore-backup' );
} );

test( 'reuses a revival site the route loader has just fetched', async () => {
	const fresh = siteWithStep( 'activate-hosting' );
	queryClient.setQueryData( siteBySlugQuery( SLUG ).queryKey, fresh as Site );
	upgrades( [] )
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, revertedTransfer( 10 ) )
		.get( `/wp/v2/sites/${ SITE_ID }/users/me` )
		.query( true )
		.reply( 200, { id: 1, name: 'me', slug: 'me', meta: {} } );
	const siteRequest = api().get( `/rest/v1.1/sites/${ SLUG }` ).query( true ).reply( 200, fresh );

	await ensureSiteExpiryNoticeData( fresh );

	expect( siteRequest.isDone() ).toBe( false );
} );

test( 'refetches purchases the hook would consider stale', async () => {
	// A persisted copy from an earlier visit may predate the plan's lapse; the
	// loader must not settle the stage from it, or the notice pops in after paint.
	queryClient.setQueryData( PURCHASES_KEY, [], {
		updatedAt: Date.now() - PURCHASES_STALE_TIME - 1,
	} );
	const scope = upgrades( [ makePurchase( { expiry_date: expiryInDays( 3 ) } ) ] );

	await ensureSiteExpiryNoticeData( site() );

	expect( scope.isDone() ).toBe( true );
	expect( queryClient.getQueryData( PURCHASES_KEY ) ).toHaveLength( 1 );
} );

test( 'keeps purchases the hook would consider fresh', async () => {
	queryClient.setQueryData( PURCHASES_KEY, [], { updatedAt: Date.now() - 1000 } );
	const scope = upgrades( [] );

	await ensureSiteExpiryNoticeData( site( true ) );

	expect( scope.isDone() ).toBe( false );
} );

test( 'with no plan on an Atomic site it settles purchases only', async () => {
	upgrades( [] );
	const transfer = api()
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, {} );

	await ensureSiteExpiryNoticeData( site( true ) );

	expect( transfer.isDone() ).toBe( false );
} );

test( 'with no plan on a Simple site it settles the transfer, tolerating a 404', async () => {
	upgrades( [] )
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 404, { code: 'no_transfer_record' } );
	const meta = api().get( `/wp/v2/sites/${ SITE_ID }/users/me` ).query( true ).reply( 200, {} );

	await ensureSiteExpiryNoticeData( site() );

	expect( queryClient.getQueryData( TRANSFER_KEY ) ).toBeNull();
	expect( meta.isDone() ).toBe( false );
} );

test( 'a second call within the day makes no transfer request', async () => {
	upgrades( [] )
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 404, { code: 'no_transfer_record' } );

	await ensureSiteExpiryNoticeData( site() );
	expect( queryClient.getQueryData( TRANSFER_KEY ) ).toBeNull();

	// No transfer interceptor left: a second, unmatched request would throw.
	upgrades( [] );
	await expect( ensureSiteExpiryNoticeData( site() ) ).resolves.toBeUndefined();
	expect( queryClient.getQueryData( TRANSFER_KEY ) ).toBeNull();
} );

test( 'in the revert window it also settles the dismissal meta', async () => {
	upgrades( [] )
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, revertedTransfer( 10 ) )
		.get( `/wp/v2/sites/${ SITE_ID }/users/me` )
		.query( true )
		.reply( 200, { id: 1, name: 'me', slug: 'me', meta: {} } );

	await ensureSiteExpiryNoticeData( site() );

	expect( queryClient.getQueryData( CURRENT_USER_KEY ) ).toBeDefined();
} );

test( 'outside the revert window it leaves the meta alone', async () => {
	upgrades( [] )
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, revertedTransfer( 30 ) );
	const meta = api().get( `/wp/v2/sites/${ SITE_ID }/users/me` ).query( true ).reply( 200, {} );

	await ensureSiteExpiryNoticeData( site() );

	expect( meta.isDone() ).toBe( false );
} );

test( 'never rejects when purchases fail, and does not retry', async () => {
	// One reply only: a retry would hang on an unmocked request rather than
	// settling, which is the point -- the loader blocks the page's first paint.
	const scope = api().get( '/rest/v1.2/upgrades' ).query( true ).reply( 500, {} );

	await expect( ensureSiteExpiryNoticeData( site() ) ).resolves.toBeUndefined();

	expect( scope.isDone() ).toBe( true );
	expect( queryClient.getQueryState( PURCHASES_KEY )?.status ).toBe( 'error' );
} );

test( 'never rejects when the meta fetch fails, and does not retry', async () => {
	upgrades( [] )
		.get( `/wpcom/v2/sites/${ SITE_ID }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, revertedTransfer( 10 ) );
	const meta = api().get( `/wp/v2/sites/${ SITE_ID }/users/me` ).query( true ).reply( 500, {} );

	await expect( ensureSiteExpiryNoticeData( site() ) ).resolves.toBeUndefined();

	expect( meta.isDone() ).toBe( true );
	expect( queryClient.getQueryState( CURRENT_USER_KEY )?.status ).toBe( 'error' );
} );
