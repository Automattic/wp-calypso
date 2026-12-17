/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { billingHistoryReceiptRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/history/receipt/route';
import { billingPaymentMethodsAddRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/payment-methods/add/route';
import { billingPurchaseCancelRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/cancel/route';
import { billingPurchaseMoveRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/move/route';
import { billingPurchasePaymentMethodChangeRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import { billingPurchaseRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/route';
import { billingPurchaseSiteActionsRoute } from 'calypso/dashboard/app-dotcom/routes/me/billing/purchases/purchase/site-actions/action/route';
import { isJetpackCloud } from 'calypso/dashboard/utils/jetpack';
import { getJetpackCloudExternalUrl } from '../router';

vi.mock( '@automattic/calypso-config', async () => {
	const actual = (
		await vi.importActual< typeof import( '@automattic/calypso-config' ) >(
			'@automattic/calypso-config'
		)
	).default;
	const config = ( key: string ) => actual( key );
	config.isEnabled = ( flag: string ) =>
		flag === 'purchases/site-transfer' || actual.isEnabled( flag );
	return { ...config, default: config };
} );
vi.mock( 'calypso/dashboard/utils/jetpack', () => ( {
	isJetpackCloud: vi.fn( () => false ),
} ) );

/**
 * Re-homing the three section routes moves their descendants too, and those
 * descendants derive their paths from the tree rather than from anything this
 * module spells out. Every link, redirect and `useParams()` call in
 * `client/dashboard/billing` and `client/dashboard/app-dotcom/routes/me/billing`
 * reads these routes directly, so a Dashboard-side rename would silently take
 * the site-level URLs with it.
 */
describe( 'site-level purchases backport router', () => {
	it.each( [
		[ billingPurchaseRoute, '/purchases/subscriptions/$siteSlug/$purchaseId' ],
		[ billingPurchaseCancelRoute, '/purchases/subscriptions/$siteSlug/$purchaseId/cancel' ],
		[
			billingPurchasePaymentMethodChangeRoute,
			'/purchases/subscriptions/$siteSlug/$purchaseId/payment-method/change',
		],
		[
			billingPurchaseSiteActionsRoute,
			'/purchases/subscriptions/$siteSlug/$purchaseId/site-actions/$action',
		],
		[ billingPurchaseMoveRoute, '/purchases/subscriptions/$siteSlug/$purchaseId/move' ],
		[ billingHistoryReceiptRoute, '/purchases/billing-history/$siteSlug/$receiptId' ],
		[ billingPaymentMethodsAddRoute, '/purchases/payment-methods/$siteSlug/add' ],
	] )( 'serves %# at the site-level URL', ( route, expected ) => {
		expect( route.fullPath ).toBe( expected );
	} );
} );

describe( 'getJetpackCloudExternalUrl', () => {
	afterEach( () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( false );
	} );

	it( 'leaves every path to page.js outside Jetpack Cloud', () => {
		expect( getJetpackCloudExternalUrl( '/sites/example.com' ) ).toBeUndefined();
	} );

	describe( 'on Jetpack Cloud', () => {
		beforeEach( () => {
			vi.mocked( isJetpackCloud ).mockReturnValue( true );
		} );

		it.each( [
			'/purchases',
			'/purchases/subscriptions/example.com',
			'/purchases/billing-history/example.com/123?foo=bar',
		] )( 'keeps %s in Jetpack Cloud', ( url ) => {
			expect( getJetpackCloudExternalUrl( url ) ).toBeUndefined();
		} );

		it.each( [
			'/sites/example.com',
			'/domains/example.com',
			'/emails',
			'/me/billing/tax-details',
			'/purchasesfoo',
		] )( 'sends %s to the WordPress.com Dashboard', ( url ) => {
			expect( getJetpackCloudExternalUrl( url ) ).toMatch(
				new RegExp( `^https?://my\\.(localhost:\\d+|wordpress\\.com)${ url }$` )
			);
		} );
	} );
} );
