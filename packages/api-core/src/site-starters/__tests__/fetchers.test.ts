import nock from 'nock';
import { isWpError } from '../../error';
import { fetchSiteStarter, fetchSiteStarters } from '../fetchers';
import type { SiteStarter, SiteStartersResponse } from '../types';

const BASE = 'https://public-api.wordpress.com';

const listResponse: SiteStartersResponse = {
	starters: [
		{
			id: 123,
			slug: 'neighbourhood-bakery',
			title: 'Neighbourhood bakery',
			excerpt: 'A warm homepage with menu, opening hours and online orders.',
			image: {
				url: 'https://example.com/cover.png',
				alt: 'Bakery homepage',
				width: 1600,
				height: 1000,
			},
			categories: [ 'food-drink', 'local-business' ],
			modified: '2026-12-14T10:00:00+00:00',
		},
	],
	categories: [
		{ slug: 'local-business', name: 'Local business', parent: null, count: 42 },
		{ slug: 'food-drink', name: 'Food and drink', parent: 'local-business', count: 12 },
	],
	total: 1,
	locale: 'en',
};

const starter: SiteStarter = {
	id: 123,
	slug: 'neighbourhood-bakery',
	title: 'Neighbourhood bakery',
	excerpt: 'A warm homepage with menu, opening hours and online orders.',
	content: '<p>Description</p>',
	user_prompt: 'Ask the owner for the bakery name.',
	preview_url: 'https://neighbourhood-bakery-preview.wordpress.com',
	images: [
		{
			id: 456,
			url: 'https://example.com/cover.png',
			alt: 'Bakery homepage',
			width: 1600,
			height: 1000,
		},
	],
	categories: [ { slug: 'food-drink', name: 'Food and drink' } ],
	questions: [
		{
			id: 'business_name',
			type: 'text',
			label: 'What’s your bakery called?',
			help: '',
			placeholder: 'Sunrise Bakery',
			required: true,
		},
	],
	link: 'https://wordpress.com/starters/neighbourhood-bakery',
	modified: '2026-12-14T10:00:00+00:00',
	locale: 'en',
};

describe( 'site starters fetchers', () => {
	afterEach( () => nock.cleanAll() );

	it( 'fetchSiteStarters requests the list for a locale', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'es' } )
			.reply( 200, { ...listResponse, locale: 'es' } );

		const response = await fetchSiteStarters( 'es' );

		expect( response.starters ).toHaveLength( 1 );
		expect( response.categories ).toHaveLength( 2 );
		expect( response.locale ).toBe( 'es' );
		expect( scope.isDone() ).toBe( true );
	} );

	it( 'fetchSiteStarters defaults to English', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'en' } )
			.reply( 200, listResponse );

		await fetchSiteStarters();

		expect( scope.isDone() ).toBe( true );
	} );

	it( 'fetchSiteStarters passes the category', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'en', category: 'food-drink' } )
			.reply( 200, listResponse );

		await fetchSiteStarters( 'en', 'food-drink' );

		expect( scope.isDone() ).toBe( true );
	} );

	it( 'fetchSiteStarters rejects with the 404 for an unknown category', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters' )
			.query( { locale: 'en', category: 'nope' } )
			.reply( 404, {
				code: 'site_starter_category_not_found',
				message: 'Category not found.',
				data: { status: 404 },
			} );

		const error = await fetchSiteStarters( 'en', 'nope' ).catch( ( e ) => e );

		expect( isWpError( error ) ).toBe( true );
		expect( error.statusCode ).toBe( 404 );
		expect( error.code ).toBe( 'site_starter_category_not_found' );
	} );

	it( 'fetchSiteStarter requests a single starter and unwraps it', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/site-starters/neighbourhood-bakery' )
			.query( { locale: 'en' } )
			.reply( 200, { starter } );

		const response = await fetchSiteStarter( 'en', 'neighbourhood-bakery' );

		expect( response ).toEqual( starter );
		expect( scope.isDone() ).toBe( true );
	} );

	it( 'fetchSiteStarter encodes the slug', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/site-starters/a%2Fb' )
			.query( { locale: 'en' } )
			.reply( 200, { starter } );

		await fetchSiteStarter( 'en', 'a/b' );

		expect( scope.isDone() ).toBe( true );
	} );

	it( 'fetchSiteStarter rejects with the 404 for an unknown slug', async () => {
		nock( BASE )
			.get( '/wpcom/v2/site-starters/missing' )
			.query( { locale: 'en' } )
			.reply( 404, {
				code: 'site_starter_not_found',
				message: 'Starter not found.',
				data: { status: 404 },
			} );

		const error = await fetchSiteStarter( 'en', 'missing' ).catch( ( e ) => e );

		expect( isWpError( error ) ).toBe( true );
		expect( error.statusCode ).toBe( 404 );
		expect( error.code ).toBe( 'site_starter_not_found' );
	} );
} );
