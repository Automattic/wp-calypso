import { vi } from 'vitest';
import { getLaunchDashboardUrl } from '../dashboard-url';
import {
	getLaunchCheckoutUrl,
	getLaunchDestination,
	getLaunchReturnUrl,
	getSafeUrl,
} from '../destination';

vi.mock( 'calypso/lib/url', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/lib/url' ) >( 'calypso/lib/url' ) ),
	pathToUrl: ( path: string ) => `https://wordpress.com${ path }`,
} ) );

const siteSlug = 'test-site';

describe( 'getLaunchReturnUrl', () => {
	it( 'returns back_to when given', () => {
		expect( getLaunchReturnUrl( { siteSlug, backTo: '/sites/test-site/settings' } ) ).toBe(
			'/sites/test-site/settings'
		);
	} );

	it.each( [ 'wp-admin', 'wp-admin/options-general.php' ] )(
		'returns the site’s wp-admin when ref is %s',
		( ref ) => {
			expect( getLaunchReturnUrl( { siteSlug, ref } ) ).toBe( `https://test-site/${ ref }` );
		}
	);

	it( 'ignores refs that are not wp-admin', () => {
		expect(
			getLaunchReturnUrl( { siteSlug, siteUrl: 'https://test-site', ref: 'wp-adminx' } )
		).toBe( 'https://test-site/wp-admin/' );
	} );

	it( 'falls back to the site’s Dashboard, without celebrating', () => {
		expect( getLaunchReturnUrl( { siteSlug, siteUrl: 'https://test-site' } ) ).toBe(
			'https://test-site/wp-admin/'
		);
	} );

	it.each( [ 'evil.example', 'wordpress.com@evil.example' ] )(
		'falls back to the sites list rather than trust the unloaded site %s',
		( slug ) => {
			expect( getLaunchReturnUrl( { siteSlug: slug } ) ).toBe( '/sites' );
		}
	);

	it( 'returns a relative back_to as the path it resolves to', () => {
		expect( getLaunchReturnUrl( { siteSlug, backTo: '/sites/../home/test-site?tab=1' } ) ).toBe(
			'/home/test-site?tab=1'
		);
	} );

	it( 'returns a back_to on the dashboard', () => {
		expect(
			getLaunchReturnUrl( { siteSlug, backTo: 'https://my.wordpress.com/sites/test-site' } )
		).toBe( 'https://my.wordpress.com/sites/test-site' );
	} );

	it( 'returns a back_to on the site being launched', () => {
		expect(
			getLaunchReturnUrl( {
				siteSlug,
				siteUrl: 'https://test-site',
				backTo: 'https://test-site/wp-admin/post.php?post=1&action=edit',
			} )
		).toBe( 'https://test-site/wp-admin/post.php?post=1&action=edit' );
	} );

	it.each( [ 'https://test-site.evil.example/wp-admin/', 'http://test-site/wp-admin/' ] )(
		'ignores %s, which is not on the site being launched',
		( backTo ) => {
			expect( getLaunchReturnUrl( { siteSlug, siteUrl: 'https://test-site', backTo } ) ).toBe(
				'https://test-site/wp-admin/'
			);
		}
	);

	it( 'ignores a site-host back_to when the site is unknown', () => {
		expect(
			getLaunchReturnUrl( { siteSlug, backTo: 'https://test-site/wp-admin/tools.php' } )
		).toBe( '/sites' );
	} );

	it.each( [
		'https://evil.example/',
		'//evil.example/',
		'/..//evil.example/',
		'/./..//evil.example/',
		'/\\evil.example/',
		'javascript:alert(1)',
		'https://my.wordpress.com.evil.example/',
	] )( 'ignores the unsafe back_to %s', ( backTo ) => {
		expect( getLaunchReturnUrl( { siteSlug, backTo, ref: 'wp-admin' } ) ).toBe(
			'https://test-site/wp-admin'
		);
	} );
} );

describe( 'getLaunchDashboardUrl', () => {
	it( 'celebrates on the site’s Dashboard', () => {
		expect( getLaunchDashboardUrl( { siteSlug } ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true'
		);
	} );

	it( 'uses the loaded site’s host', () => {
		expect(
			getLaunchDashboardUrl( {
				siteSlug: 'example.wordpress.com',
				siteUrl: 'https://example.com',
			} )
		).toBe( 'https://example.com/wp-admin/?celebrate-launch=true' );
	} );

	it( 'can leave out the celebration', () => {
		expect( getLaunchDashboardUrl( { siteSlug }, { celebrate: false } ) ).toBe(
			'https://test-site/wp-admin/'
		);
	} );
} );

describe( 'getLaunchDestination', () => {
	it( 'celebrates on the site’s Dashboard by default', () => {
		expect( getLaunchDestination( { siteSlug } ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true'
		);
	} );

	it.each( [
		[ 'a relative back_to', { backTo: '/sites/test-site/settings/site-visibility' } ],
		[ 'a relative redirect_to', { redirectTo: '/sites/test-site', backTo: '/sites' } ],
		[ 'the wp-admin screen ref names', { ref: 'wp-admin/options-reading.php' } ],
		[ 'a wp-admin back_to', { backTo: 'https://test-site/wp-admin/tools.php' } ],
		[
			'a dashboard back_to when ref names wp-admin',
			{ ref: 'wp-admin', backTo: 'https://my.wordpress.com/sites/test-site' },
		],
	] )( 'celebrates on the Dashboard instead of %s', ( _name, params ) => {
		expect( getLaunchDestination( { siteSlug, siteUrl: 'https://test-site', ...params } ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true'
		);
	} );

	it.each( [
		'https://evil.example/',
		'//evil.example/',
		'/..//evil.example/',
		'/./..//evil.example/',
		'javascript:alert(1)',
		'https://my.wordpress.com.evil.example/',
	] )( 'ignores the unsafe redirect_to %s', ( redirectTo ) => {
		expect( getLaunchDestination( { siteSlug, redirectTo, backTo: '/sites' } ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true'
		);
	} );

	it( 'lands on a redirect_to on the dashboard', () => {
		expect(
			getLaunchDestination( {
				siteSlug,
				redirectTo: 'https://my.wordpress.com/sites/test-site',
			} )
		).toBe( 'https://my.wordpress.com/sites/test-site?celebrateLaunch=true' );
	} );

	it( 'returns the user to a back_to on the dashboard', () => {
		expect(
			getLaunchDestination( {
				siteSlug,
				backTo: 'https://my.wordpress.com/sites/test-site/settings/site-visibility',
			} )
		).toBe(
			'https://my.wordpress.com/sites/test-site/settings/site-visibility?celebrateLaunch=true'
		);
	} );

	it( 'prefers a dashboard redirect_to over back_to', () => {
		expect(
			getLaunchDestination( {
				siteSlug,
				backTo: 'https://my.wordpress.com/sites/test-site/settings/site-visibility',
				redirectTo: 'https://my.wordpress.com/sites/test-site',
			} )
		).toBe( 'https://my.wordpress.com/sites/test-site?celebrateLaunch=true' );
	} );
} );

describe( 'getLaunchCheckoutUrl', () => {
	const parse = ( url: string ) => new URL( url, 'https://wordpress.com' );

	it( 'sends the user to the site’s checkout as a signup', () => {
		const url = parse( getLaunchCheckoutUrl( { siteSlug } ) );

		expect( url.pathname ).toBe( '/checkout/test-site' );
		expect( url.searchParams.get( 'signup' ) ).toBe( '1' );
	} );

	it( 'lands on the launch destination after checkout', () => {
		const url = parse( getLaunchCheckoutUrl( { siteSlug, backTo: '/sites/test-site' } ) );

		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true'
		);
	} );

	it( 'lands on a given destination after paying, but returns to the launch one on leaving', () => {
		const setupUrl = 'https://my.wordpress.com/domains/a.com/domain-connection-setup';
		const url = parse( getLaunchCheckoutUrl( { siteSlug }, setupUrl ) );

		expect( url.searchParams.get( 'redirect_to' ) ).toBe( setupUrl );
		expect( url.searchParams.get( 'checkoutBackUrl' ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true&skippedCheckout=1'
		);
	} );

	it( 'celebrates the launch when the user leaves checkout', () => {
		const url = parse( getLaunchCheckoutUrl( { siteSlug } ) );

		expect( url.searchParams.get( 'checkoutBackUrl' ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true&skippedCheckout=1'
		);
	} );

	it( 'celebrates on the dashboard when the user leaves checkout from there', () => {
		const url = parse(
			getLaunchCheckoutUrl( {
				siteSlug,
				backTo: 'https://my.wordpress.com/sites/test-site/settings/site-visibility',
			} )
		);

		expect( url.searchParams.get( 'checkoutBackUrl' ) ).toBe(
			'https://my.wordpress.com/sites/test-site/settings/site-visibility?celebrateLaunch=true&skippedCheckout=1'
		);
	} );

	it( 'makes a relative back URL absolute', () => {
		const url = parse(
			getLaunchCheckoutUrl( { siteSlug, backTo: '/sites/test-site' }, undefined, {
				launched: false,
			} )
		);

		expect( url.searchParams.get( 'checkoutBackUrl' ) ).toBe(
			'https://wordpress.com/sites/test-site?skippedCheckout=1'
		);
	} );

	it( 'returns to where the user came from, without celebrating, when the launch was refused', () => {
		const url = parse(
			getLaunchCheckoutUrl( { siteSlug, siteUrl: 'https://test-site' }, undefined, {
				launched: false,
			} )
		);

		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			'https://test-site/wp-admin/?celebrate-launch=true'
		);
		expect( url.searchParams.get( 'checkoutBackUrl' ) ).toBe(
			'https://test-site/wp-admin/?skippedCheckout=1'
		);
	} );

	it( 'passes through ref, coupon, dashboard and the checkout source', () => {
		const url = parse(
			getLaunchCheckoutUrl( {
				siteSlug,
				ref: 'my-home',
				coupon: 'SAVE',
				dashboard: 'a4a',
				checkoutSource: 'studio-preview-site',
			} )
		);

		expect( url.searchParams.get( 'ref' ) ).toBe( 'my-home' );
		expect( url.searchParams.get( 'coupon' ) ).toBe( 'SAVE' );
		expect( url.searchParams.get( 'dashboard' ) ).toBe( 'a4a' );
		expect( url.searchParams.get( 'source' ) ).toBe( 'studio-preview-site' );
	} );

	it( 'drops a dashboard it does not know', () => {
		const url = parse( getLaunchCheckoutUrl( { siteSlug, dashboard: 'evil' } ) );

		expect( url.searchParams.has( 'dashboard' ) ).toBe( false );
	} );
} );

describe( 'getSafeUrl', () => {
	test.each( [
		'javascript:alert(document.domain)//',
		'JaVaScRiPt:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'https://example.org',
		'//example.org',
		'/..//example.org',
		'https://example.org.example.com@evil.test/',
	] )( 'rejects %s', ( url ) => {
		expect( getSafeUrl( url, 'https://mysite.example' ) ).toBeNull();
	} );

	test( 'keeps same-origin paths with the purchase placeholder', () => {
		expect( getSafeUrl( '/purchases/subscriptions/mysite.example/:purchaseId' ) ).toBe(
			'/purchases/subscriptions/mysite.example/:purchaseId'
		);
	} );

	test( 'keeps the site host and the dashboard origin', () => {
		expect( getSafeUrl( 'https://mysite.example/wp-admin/', 'https://mysite.example' ) ).toBe(
			'https://mysite.example/wp-admin/'
		);
		expect( getSafeUrl( 'https://my.wordpress.com/me/billing' ) ).toBe(
			'https://my.wordpress.com/me/billing'
		);
	} );
} );
