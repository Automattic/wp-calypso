/**
 * @vitest-environment node
 */
import { QueryClient } from '@tanstack/react-query';
import nock from 'nock';
import { vi } from 'vitest';
import initSiteStarters from '../index.node';
import type { RouterContext } from '../types';

const flags = vi.hoisted( () => ( { directory: true } ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/calypso-config' ) >();
	return {
		...actual,
		isEnabled: ( flag: string ) =>
			flag === 'site-starters/directory' ? flags.directory : actual.isEnabled( flag ),
	};
} );

vi.mock( 'calypso/controller', () => ( {
	makeLayout: vi.fn(),
	ssrSetupLocale: vi.fn(),
} ) );

vi.mock( 'calypso/controller/localized-links', () => ( {
	setHrefLangLinks: vi.fn(),
	setLocalizedCanonicalUrl: vi.fn(),
} ) );

const BASE = 'https://public-api.wordpress.com';

type Middleware = ( context: RouterContext, next: ( error?: Error ) => void ) => void;

function getRoutes() {
	const router = vi.fn();
	initSiteStarters( router );

	return router.mock.calls.map( ( [ paths, ...middleware ] ) => ( {
		paths: paths as string[],
		fetch: middleware[ 3 ] as Middleware,
	} ) );
}

function runFetch( path: string, params: Record< string, string > ) {
	const route = getRoutes().find( ( { paths } ) => paths.includes( path ) );
	const queryClient = new QueryClient();
	const context = {
		params,
		lang: 'en',
		queryClient,
		store: { getState: () => ( { currentUser: {} } ) },
	} as unknown as RouterContext;

	return new Promise< { error?: Error; queryClient: QueryClient } >( ( resolve ) => {
		route?.fetch( context, ( error ) => resolve( { error, queryClient } ) );
	} );
}

const emptyList = { starters: [], categories: [], total: 0, locale: 'en' };

describe( 'site starters server routes', () => {
	afterEach( () => {
		nock.cleanAll();
		flags.directory = true;
	} );

	it( 'registers no routes when the flag is off', () => {
		flags.directory = false;

		expect( getRoutes() ).toEqual( [] );
	} );

	it( 'registers the category route before the starter route', () => {
		const paths = getRoutes().map( ( route ) => route.paths[ 1 ] );

		expect( paths ).toEqual( [ '/starters', '/starters/category/:category', '/starters/:slug' ] );
	} );

	it( 'loads the list into the query cache', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'en' } )
			.reply( 200, { ...emptyList, total: 7 } );

		const { error, queryClient } = await runFetch( '/starters', {} );

		expect( error ).toBeUndefined();
		expect( queryClient.getQueryData( [ 'site-starters', 'list', 'en', null ] ) ).toMatchObject( {
			total: 7,
		} );
	} );

	it( 'renders an empty directory when the list request fails', async () => {
		nock( BASE ).get( '/wpcom/v2/site-starters' ).query( true ).reply( 500, {} );

		const { error } = await runFetch( '/starters', {} );

		expect( error ).toBeUndefined();
	} );

	it( 'renders an empty directory when the endpoint does not exist yet', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( true )
			.reply( 404, { code: 'rest_no_route', message: '', data: { status: 404 } } );

		const { error } = await runFetch( '/starters', {} );

		expect( error ).toBeUndefined();
	} );

	it( 'returns a 404 for an unknown category', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'en', category: 'nope' } )
			.reply( 404, {
				code: 'site_starter_category_not_found',
				message: '',
				data: { status: 404 },
			} );

		const { error } = await runFetch( '/starters/category/:category', { category: 'nope' } );

		expect( error ).toMatchObject( { status: 404 } );
	} );

	it( 'loads a starter into the query cache', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters/bakery' )
			.query( { locale: 'en' } )
			.reply( 200, { starter: { slug: 'bakery', title: 'Bakery', categories: [] } } );

		const { error, queryClient } = await runFetch( '/starters/:slug', { slug: 'bakery' } );

		expect( error ).toBeUndefined();
		expect(
			queryClient.getQueryData( [ 'site-starters', 'starter', 'en', 'bakery' ] )
		).toMatchObject( { title: 'Bakery' } );
	} );

	it( 'loads the starters in the same category as a starter', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters/bakery' )
			.query( { locale: 'en' } )
			.reply( 200, {
				starter: {
					slug: 'bakery',
					title: 'Bakery',
					categories: [ { slug: 'food-drink', name: 'Food and drink' } ],
				},
			} );
		nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'en', category: 'food-drink' } )
			.reply( 200, { ...emptyList, total: 3 } );

		const { error, queryClient } = await runFetch( '/starters/:slug', { slug: 'bakery' } );

		expect( error ).toBeUndefined();
		expect(
			queryClient.getQueryData( [ 'site-starters', 'list', 'en', 'food-drink' ] )
		).toMatchObject( { total: 3 } );
	} );

	it( 'renders a starter when its related starters fail to load', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters/bakery' )
			.query( { locale: 'en' } )
			.reply( 200, {
				starter: {
					slug: 'bakery',
					title: 'Bakery',
					categories: [ { slug: 'food-drink', name: 'Food and drink' } ],
				},
			} );
		nock( BASE ).get( '/wpcom/v2/site-starters' ).query( true ).reply( 500, {} );

		const { error } = await runFetch( '/starters/:slug', { slug: 'bakery' } );

		expect( error ).toBeUndefined();
	} );

	it( 'returns a 404 for an unknown starter', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters/missing' )
			.query( { locale: 'en' } )
			.reply( 404, { code: 'site_starter_not_found', message: '', data: { status: 404 } } );

		const { error } = await runFetch( '/starters/:slug', { slug: 'missing' } );

		expect( error ).toMatchObject( { status: 404 } );
	} );
} );
