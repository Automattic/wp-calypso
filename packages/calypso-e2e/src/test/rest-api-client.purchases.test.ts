/**
 * Tests for RestAPIClient purchase methods, the bearer-scoped lever used to
 * deprovision an Atomic site during teardown: the getAllPurchases/cancelPurchase
 * primitives and the cancelAtomicPlan orchestration (Business-plan selection
 * and the wait for an in-progress Atomic transfer).
 */
import nock from 'nock';
import { describe, expect, test, beforeEach, vi } from 'vitest';
import { RestAPIClient, BEARER_TOKEN_URL } from '../rest-api-client';
import { SecretsManager } from '../secrets';
import type { Secrets } from '../secrets';

const fakeSecrets = {
	calypsoOauthApplication: {
		client_id: 'some_value',
		client_secret: 'some_value',
	},
	storeSandboxCookieValue: 'sandbox_ticket',
} as unknown as Secrets;

vi.spyOn( SecretsManager, 'secrets', 'get' ).mockImplementation( () => fakeSecrets );

describe( 'RestAPIClient: purchases', function () {
	const restAPIClient = new RestAPIClient( {
		username: 'fake_user',
		password: 'fake_password',
	} );

	const purchasesURL = restAPIClient.getRequestURL( '1.2', '/me/purchases' );

	beforeEach( function () {
		nock.cleanAll();
		nock( BEARER_TOKEN_URL )
			.persist()
			.post( /.*/ )
			.reply( 200, {
				success: true,
				data: { bearer_token: 'abcdefghijklmn', token_links: [] },
			} );
	} );

	test( 'getAllPurchases returns the purchases array', async function () {
		const purchases = [
			{ ID: '111', product_id: '1008', product_slug: 'business-bundle', blog_id: '5' },
			{
				ID: '222',
				product_id: '1200',
				product_slug: 'wordpress_com_1gb_space_upgrade',
				blog_id: '5',
			},
		];
		nock( purchasesURL.origin ).get( purchasesURL.pathname ).reply( 200, purchases );

		const response = await restAPIClient.getAllPurchases();

		expect( response ).toHaveLength( 2 );
		expect( response[ 0 ].product_slug ).toBe( 'business-bundle' );
	} );

	// Tests buy against the sandboxed store (browser-side `store_sandbox` cookie),
	// which keeps its own ownership registry. Without the same cookie these calls
	// read the production store, find no purchase, and the Atomic site is never
	// deprovisioned - leaking the account.
	test( 'store-facing requests carry the store sandbox cookie', async function () {
		const cancelURL = restAPIClient.getRequestURL( '2', '/purchases/111/cancel', 'wpcom' );
		const matchCookie = { reqheaders: { cookie: 'store_sandbox=sandbox_ticket' } };

		const purchasesScope = nock( purchasesURL.origin, matchCookie )
			.get( purchasesURL.pathname )
			.reply( 200, [] );
		const cancelScope = nock( cancelURL.origin, matchCookie )
			.post( cancelURL.pathname )
			.reply( 200, { status: 'completed' } );

		await restAPIClient.getAllPurchases();
		await restAPIClient.cancelPurchase( '111', {
			product_id: '1008',
			cancel_bundled_domain: 0,
			email_variant: 'control',
		} );

		expect( purchasesScope.isDone() ).toBe( true );
		expect( cancelScope.isDone() ).toBe( true );
	} );

	test( 'getAllPurchases throws when the API returns an error', async function () {
		nock( purchasesURL.origin )
			.get( purchasesURL.pathname )
			.reply( 200, { error: 'unauthorized', message: 'nope' } );

		await expect( restAPIClient.getAllPurchases() ).rejects.toThrow( 'unauthorized: nope' );
	} );

	test( 'cancelPurchase posts to the wpcom/v2 cancel endpoint with the given body', async function () {
		const cancelURL = restAPIClient.getRequestURL( '2', '/purchases/111/cancel', 'wpcom' );
		const body = {
			product_id: '1008',
			cancel_bundled_domain: 0,
			email_variant: 'control',
		} as const;

		const cancelScope = nock( cancelURL.origin )
			.post( cancelURL.pathname, body )
			.reply( 200, { status: 'completed' } );

		const response = await restAPIClient.cancelPurchase( '111', body );

		expect( cancelScope.isDone() ).toBe( true );
		expect( response.status ).toBe( 'completed' );
	} );

	describe( 'cancelAtomicPlan', function () {
		const businessPlan = {
			ID: '111',
			product_id: '1008',
			product_slug: 'business-bundle',
			blog_id: '5',
		};
		const otherSitePlan = {
			ID: '333',
			product_id: '1008',
			product_slug: 'business-bundle',
			blog_id: '9',
		};
		const transferURL = ( siteId: number | string ) =>
			restAPIClient.getRequestURL( '2', `/sites/${ siteId }/atomic/transfers/latest`, 'wpcom' );
		const addOn = {
			ID: '222',
			product_id: '1200',
			product_slug: 'wordpress_com_1gb_space_upgrade',
			blog_id: '5',
		};

		/**
		 * Stubs the purchases listing with the given list. Scoped to a site when
		 * `siteId` is given, matching what `cancelAtomicPlan` requests.
		 *
		 * @param {unknown[]} purchases Raw purchase objects to return.
		 * @param {number|string} [siteId] Site the listing is scoped to.
		 */
		function mockPurchases( purchases: unknown[], siteId?: number | string ) {
			const url =
				siteId === undefined
					? purchasesURL
					: restAPIClient.getRequestURL( '1.2', `/sites/${ siteId }/purchases` );
			nock( url.origin ).get( url.pathname ).reply( 200, purchases );
		}

		/**
		 * Stubs a site with no Atomic transfer record.
		 *
		 * @param {number|string} siteId Site whose transfer is requested.
		 */
		function mockNoTransfer( siteId: number | string ) {
			const url = transferURL( siteId );
			nock( url.origin ).get( url.pathname ).reply( 404, { code: 'no_transfer_record' } );
		}

		test( 'cancels the first Business plan when no siteId is given', async function () {
			mockPurchases( [ addOn, businessPlan ] );
			mockNoTransfer( 5 );
			const cancelURL = restAPIClient.getRequestURL( '2', '/purchases/111/cancel', 'wpcom' );
			const cancelScope = nock( cancelURL.origin )
				.post( cancelURL.pathname, {
					product_id: '1008',
					cancel_bundled_domain: 0,
					email_variant: 'control',
				} )
				.reply( 200, { status: 'completed' } );

			const response = await restAPIClient.cancelAtomicPlan();

			expect( cancelScope.isDone() ).toBe( true );
			expect( response.status ).toBe( 'completed' );
		} );

		test( 'returns null and cancels nothing when there is no Business plan', async function () {
			mockPurchases( [ addOn ] );

			const response = await restAPIClient.cancelAtomicPlan();

			expect( response ).toBeNull();
		} );

		test( 'cancels only the Business plan matching the given siteId', async function () {
			mockPurchases( [ otherSitePlan, businessPlan ], 5 );
			mockNoTransfer( 5 );
			const cancelURL = restAPIClient.getRequestURL( '2', '/purchases/111/cancel', 'wpcom' );
			const cancelScope = nock( cancelURL.origin )
				.post( cancelURL.pathname )
				.reply( 200, { status: 'completed' } );

			await restAPIClient.cancelAtomicPlan( 5 );

			expect( cancelScope.isDone() ).toBe( true );
		} );

		test( 'returns null when no Business plan matches the given siteId', async function () {
			mockPurchases( [ businessPlan ], 999 );

			const response = await restAPIClient.cancelAtomicPlan( 999 );

			expect( response ).toBeNull();
		} );

		// Cleanup waits for a running site transfer to end before it cancels the
		// plan, so teardown steps run in order. The wait is best-effort: the cancel
		// always goes ahead.
		describe( 'waiting for the Atomic transfer', function () {
			const fastWait = { timeoutMs: 50, pollMs: 1 };
			let events: string[];

			beforeEach( function () {
				events = [];
				mockPurchases( [ businessPlan ], 5 );
				const cancelURL = restAPIClient.getRequestURL( '2', '/purchases/111/cancel', 'wpcom' );
				nock( cancelURL.origin )
					.post( cancelURL.pathname )
					.reply( () => {
						events.push( 'cancel' );
						return [ 200, { status: 'completed' } ];
					} );
			} );

			/**
			 * Stubs one transfer status response, recording when it was served.
			 *
			 * @param {string} status Transfer status to return.
			 * @returns {nock.Interceptor} The interceptor, to persist if needed.
			 */
			function transferStatus( status: string ) {
				const url = transferURL( 5 );
				return nock( url.origin )
					.get( url.pathname )
					.reply( () => {
						events.push( status );
						return [ 200, { atomic_transfer_id: 1, blog_id: 5, status } ];
					} );
			}

			test( 'cancels only after an in-progress transfer completes', async function () {
				transferStatus( 'active' );
				transferStatus( 'provisioned' );
				transferStatus( 'completed' );

				await restAPIClient.cancelAtomicPlan( 5, { ...fastWait, timeoutMs: 5000 } );

				expect( events ).toEqual( [ 'active', 'provisioned', 'completed', 'cancel' ] );
			} );

			test( 'keeps waiting when a later status check fails', async function () {
				const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
				transferStatus( 'active' );
				const url = transferURL( 5 );
				nock( url.origin ).get( url.pathname ).reply( 502, '<html>502 Bad Gateway</html>' );
				transferStatus( 'completed' );

				await restAPIClient.cancelAtomicPlan( 5, { ...fastWait, timeoutMs: 5000 } );

				expect( events ).toEqual( [ 'active', 'completed', 'cancel' ] );
				expect( warn ).toHaveBeenCalledTimes( 1 );
				expect( warn ).toHaveBeenCalledWith( expect.stringMatching( /502 Bad Gateway/ ) );
				warn.mockRestore();
			} );

			test( "checks the plan's own site and cancels at once when it has no transfer", async function () {
				const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
				mockPurchases( [ businessPlan ] );
				mockNoTransfer( 5 );

				const response = await restAPIClient.cancelAtomicPlan( undefined, fastWait );

				expect( response.status ).toBe( 'completed' );
				expect( events ).toEqual( [ 'cancel' ] );
				expect( warn ).not.toHaveBeenCalled();
				warn.mockRestore();
			} );

			test( 'warns and still cancels when the wait runs out', async function () {
				const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
				transferStatus( 'active' ).persist();

				await restAPIClient.cancelAtomicPlan( 5, fastWait );

				expect( events.at( -1 ) ).toBe( 'cancel' );
				expect( warn ).toHaveBeenCalledWith( expect.stringMatching( /site 5 still "active"/ ) );
				warn.mockRestore();
			} );

			test( 'warns and cancels at once when the first status check fails', async function () {
				const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
				const url = transferURL( 5 );
				nock( url.origin )
					.get( url.pathname )
					.reply( 500, { code: 'internal_error', message: 'boom' } );

				const response = await restAPIClient.cancelAtomicPlan( 5, fastWait );

				expect( response.status ).toBe( 'completed' );
				expect( warn ).toHaveBeenCalledTimes( 1 );
				expect( warn ).toHaveBeenCalledWith( expect.stringMatching( /internal_error: boom/ ) );
				warn.mockRestore();
			} );
		} );
	} );
} );
