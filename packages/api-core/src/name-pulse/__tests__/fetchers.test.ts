import nock from 'nock';
import { fetchNamePulseAvailability, fetchNamePulseSuggestions, fetchNamePulseTlds } from '..';

const BASE = 'https://public-api.wordpress.com';

describe( 'fetchNamePulseSuggestions', () => {
	afterEach( () => nock.cleanAll() );

	it( 'requests keyword suggestions without use_ai, providers or timeout', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/domains/name-pulse/suggestions' )
			.query(
				( query ) =>
					query.query === 'coffee shop' &&
					query.use_ai === undefined &&
					query.allow_premium === 'true' &&
					query.providers === undefined &&
					query.timeout === undefined
			)
			.reply( 200, {
				suggestions: [
					{ domain_name: 'coffeegoodies.com', relevance: 0.5 },
					{ domain_name: 'coffeeshop.blog', relevance: 0.9 },
				],
				errors: [ { provider: 'verisign', code: 'x', message: 'y' } ],
			} );

		const response = await fetchNamePulseSuggestions( { query: 'coffee shop' } );

		expect( scope.isDone() ).toBe( true );
		expect( response.suggestions ).toHaveLength( 2 );
		expect( response.errors ).toHaveLength( 1 );
	} );

	it( 'requests AI suggestions with use_ai=1 and no providers or timeout', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/domains/name-pulse/suggestions' )
			.query(
				( query ) =>
					query.query === 'a blog about coffee' &&
					query.use_ai === '1' &&
					query.allow_premium === 'true' &&
					query.providers === undefined &&
					query.timeout === undefined
			)
			.reply( 200, { suggestions: [ { domain_name: 'dailybrew.blog', relevance: 0.8 } ] } );

		const response = await fetchNamePulseSuggestions( {
			query: 'a blog about coffee',
			use_ai: true,
		} );

		expect( scope.isDone() ).toBe( true );
		expect( response.suggestions ).toHaveLength( 1 );
		expect( response.errors ).toEqual( [] );
	} );

	it( 'leaves premium names out when asked to', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/domains/name-pulse/suggestions' )
			.query( ( query ) => query.query === 'coffee' && query.allow_premium === 'false' )
			.reply( 200, { suggestions: [] } );

		await fetchNamePulseSuggestions( { query: 'coffee', allow_premium: false } );

		expect( scope.isDone() ).toBe( true );
	} );

	it( 'sends the chosen endings as a comma-separated tlds parameter', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/domains/name-pulse/suggestions' )
			.query( ( query ) => query.query === 'coffee' && query.tlds === 'blog,com' )
			.reply( 200, { suggestions: [] } );

		await fetchNamePulseSuggestions( { query: 'coffee', tlds: [ 'blog', 'com' ] } );

		expect( scope.isDone() ).toBe( true );
	} );

	it( 'leaves tlds out when no ending is chosen', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/domains/name-pulse/suggestions' )
			.query( ( query ) => query.query === 'coffee' && query.tlds === undefined )
			.reply( 200, { suggestions: [] } );

		await fetchNamePulseSuggestions( { query: 'coffee', tlds: [] } );

		expect( scope.isDone() ).toBe( true );
	} );
} );

describe( 'fetchNamePulseAvailability', () => {
	afterEach( () => nock.cleanAll() );

	it( 'posts the domain names and returns the keyed response', async () => {
		const scope = nock( BASE )
			.post( '/wpcom/v2/domains/name-pulse/availability-check', {
				domain_names: [ 'coffee.blog', 'coffee.com' ],
			} )
			.reply( 200, {
				'coffee.blog': { is_available: true, cost: '$22.00', raw_price: 22 },
				'coffee.com': { is_available: false },
			} );

		const response = await fetchNamePulseAvailability( [ 'coffee.blog', 'coffee.com' ] );

		expect( scope.isDone() ).toBe( true );
		expect( response[ 'coffee.blog' ].is_available ).toBe( true );
		expect( response[ 'coffee.com' ] ).toEqual( { is_available: false } );
	} );
} );

describe( 'fetchNamePulseTlds', () => {
	afterEach( () => nock.cleanAll() );

	it( 'returns the TLD list in the order the endpoint sends it', async () => {
		const scope = nock( BASE )
			.get( '/wpcom/v2/domains/name-pulse/tlds' )
			.reply( 200, { tlds: [ 'blog', 'com', 'org' ] } );

		const tlds = await fetchNamePulseTlds();

		expect( scope.isDone() ).toBe( true );
		expect( tlds ).toEqual( [ 'blog', 'com', 'org' ] );
	} );
} );
