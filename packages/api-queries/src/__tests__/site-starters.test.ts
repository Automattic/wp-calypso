import { QueryClient } from '@tanstack/react-query';
import nock from 'nock';
import { siteStarterQuery, siteStartersQuery } from '../site-starters';

const BASE = 'https://public-api.wordpress.com';

function createClient() {
	return new QueryClient( { defaultOptions: { queries: { retry: false } } } );
}

describe( 'site starters queries', () => {
	afterEach( () => nock.cleanAll() );

	it( 'keys the list by locale and category', () => {
		expect( siteStartersQuery( 'en' ).queryKey ).toEqual( [ 'site-starters', 'list', 'en', null ] );
		expect( siteStartersQuery( 'es', 'food-drink' ).queryKey ).toEqual( [
			'site-starters',
			'list',
			'es',
			'food-drink',
		] );
	} );

	it( 'keys a starter by locale and slug', () => {
		expect( siteStarterQuery( 'en', 'bakery' ).queryKey ).toEqual( [
			'site-starters',
			'starter',
			'en',
			'bakery',
		] );
	} );

	it( 'fetches the list', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'en', category: 'food-drink' } )
			.reply( 200, { starters: [], categories: [], total: 0, locale: 'en' } );

		const data = await createClient().fetchQuery( siteStartersQuery( 'en', 'food-drink' ) );

		expect( data.total ).toBe( 0 );
	} );

	it( 'fetches a starter', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters/bakery' )
			.query( { locale: 'en' } )
			.reply( 200, { starter: { slug: 'bakery' } } );

		const data = await createClient().fetchQuery( siteStarterQuery( 'en', 'bakery' ) );

		expect( data.slug ).toBe( 'bakery' );
	} );

	it( 'rejects on a 404 and does not retry it', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters/missing' )
			.query( { locale: 'en' } )
			.reply( 404, { code: 'site_starter_not_found', message: '', data: { status: 404 } } );

		const options = siteStarterQuery( 'en', 'missing' );

		await expect( createClient().fetchQuery( options ) ).rejects.toMatchObject( {
			statusCode: 404,
		} );

		const retry = options.retry as ( count: number, error: unknown ) => boolean;
		const notFound = Object.assign( new Error( 'Not found' ), { status: 404, statusCode: 404 } );
		const serverError = Object.assign( new Error( 'Oops' ), { status: 500, statusCode: 500 } );

		expect( retry( 0, notFound ) ).toBe( false );
		expect( retry( 0, serverError ) ).toBe( true );
		expect( retry( 3, serverError ) ).toBe( false );
	} );
} );
