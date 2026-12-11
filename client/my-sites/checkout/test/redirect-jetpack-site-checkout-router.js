/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { getUrlParts } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { normalize } from 'calypso/lib/route';
import { redirectJetpackSiteCheckoutWithoutPurchaseToken } from '../controller';

// Drives the real router, which decodes the path before it fills in the route params.
describe( 'redirectJetpackSiteCheckoutWithoutPurchaseToken through the router', () => {
	let redirect;
	let jetpackSiteCheckout;
	let siteCheckout;
	let errors;

	const recordError = ( event ) => {
		errors.push( event.error ?? event.reason );
		event.preventDefault();
	};

	// The `*` middleware adds the whole path as the unnamed param `0`.
	const record = ( ctx ) => {
		const { 0: _wildcard, ...params } = ctx.params;
		return { path: ctx.path, params };
	};

	// The redirect runs on a timer, so give a redirect loop a few turns to show itself.
	const navigate = async ( path ) => {
		page.show( path );
		for ( let turn = 0; turn < 5; turn++ ) {
			await new Promise( ( resolve ) => setTimeout( resolve ) );
		}
	};

	beforeEach( () => {
		errors = [];
		window.addEventListener( 'error', recordError );
		window.addEventListener( 'unhandledrejection', recordError );

		jetpackSiteCheckout = [];
		siteCheckout = [];
		redirect = vi.fn( redirectJetpackSiteCheckoutWithoutPurchaseToken );

		// The same global middleware the app registers in `client/boot/common.js`.
		page( '*', ( ctx, next ) => {
			ctx.query = Object.fromEntries( getUrlParts( ctx.canonicalPath ).searchParams.entries() );
			next();
		} );
		page( '*', normalize );
		page( '/checkout/jetpack/:siteSlug/:productSlug', redirect, ( ctx ) => {
			jetpackSiteCheckout.push( record( ctx ) );
		} );
		page( '/checkout/:site/:product', ( ctx ) => {
			siteCheckout.push( record( ctx ) );
		} );
		page.start( { click: false, popstate: false, dispatch: false } );
	} );

	afterEach( () => {
		window.removeEventListener( 'error', recordError );
		window.removeEventListener( 'unhandledrejection', recordError );
		page.callbacks.length = 0;
	} );

	it( 'sends a link without a purchase token to the site checkout once', async () => {
		await navigate( '/checkout/jetpack/example.com/jetpack_backup_t1_yearly?unlinked=1' );

		expect( errors ).toEqual( [] );
		expect( redirect ).toHaveBeenCalledTimes( 1 );
		expect( jetpackSiteCheckout ).toEqual( [] );
		expect( siteCheckout ).toEqual( [
			{
				path: '/checkout/example.com/jetpack_backup_t1_yearly?unlinked=1',
				params: { site: 'example.com', product: 'jetpack_backup_t1_yearly' },
			},
		] );
	} );

	it( 'sends a link with a differently cased path to the site checkout once', async () => {
		await navigate( '/checkout/Jetpack/example.com/jetpack_backup_t1_yearly?unlinked=1' );

		expect( errors ).toEqual( [] );
		expect( redirect ).toHaveBeenCalledTimes( 1 );
		expect( jetpackSiteCheckout ).toEqual( [] );
		expect( siteCheckout ).toEqual( [
			{
				path: '/checkout/example.com/jetpack_backup_t1_yearly?unlinked=1',
				params: { site: 'example.com', product: 'jetpack_backup_t1_yearly' },
			},
		] );
	} );

	it( 'keeps an encoded percent sign in the product slug', async () => {
		await navigate( '/checkout/jetpack/example.com/jetpack_backup%25t1' );

		expect( errors ).toEqual( [] );
		expect( redirect ).toHaveBeenCalledTimes( 1 );
		expect( jetpackSiteCheckout ).toEqual( [] );
		expect( siteCheckout ).toEqual( [
			{
				path: '/checkout/example.com/jetpack_backup%25t1',
				params: { site: 'example.com', product: 'jetpack_backup%t1' },
			},
		] );
	} );

	it( 'keeps a subdirectory site slug as it is', async () => {
		await navigate( '/checkout/jetpack/example.com::blog/jetpack_backup_t1_yearly' );

		expect( errors ).toEqual( [] );
		expect( redirect ).toHaveBeenCalledTimes( 1 );
		expect( siteCheckout ).toEqual( [
			{
				path: '/checkout/example.com::blog/jetpack_backup_t1_yearly',
				params: { site: 'example.com::blog', product: 'jetpack_backup_t1_yearly' },
			},
		] );
	} );

	it( 'continues to Jetpack checkout when the link has a purchase token', async () => {
		await navigate(
			'/checkout/jetpack/example.com/jetpack_backup_t1_yearly?purchasetoken=abcdefghijkl'
		);

		expect( errors ).toEqual( [] );
		expect( redirect ).toHaveBeenCalledTimes( 1 );
		expect( siteCheckout ).toEqual( [] );
		expect( jetpackSiteCheckout ).toEqual( [
			{
				path: '/checkout/jetpack/example.com/jetpack_backup_t1_yearly?purchasetoken=abcdefghijkl',
				params: { siteSlug: 'example.com', productSlug: 'jetpack_backup_t1_yearly' },
			},
		] );
	} );
} );
