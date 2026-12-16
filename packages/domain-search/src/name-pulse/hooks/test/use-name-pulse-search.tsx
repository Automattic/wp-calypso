import { DomainAvailabilityStatus } from '@automattic/api-core';
import { namePulseTldsQuery } from '@automattic/api-queries';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useViewportMatch } from '@wordpress/compose';
import nock from 'nock';
import { vi } from 'vitest';
import { DomainSearchContext, useDomainSearchContextValue } from '../../../page/context';
import { buildAvailability } from '../../../test-helpers/factories/availability';
import { buildCart } from '../../../test-helpers/factories/cart';
import {
	buildNamePulseAvailabilityResponse,
	NAME_PULSE_AI_SUGGESTIONS_FIXTURE,
	NAME_PULSE_SUGGESTIONS_FIXTURE,
	NAME_PULSE_TLDS_FIXTURE,
	withNamePulseQueries,
} from '../../../test-helpers/factories/name-pulse';
import { queryClient, TestDomainSearch } from '../../../test-helpers/renderer';
import { NAME_PULSE_QUERY_SETTLE_MS, NamePulseDomainStatus } from '../../helpers';
import { useNamePulseSearch } from '../use-name-pulse-search';
import { namePulseVerdictQueryKey, setNamePulseVerdict } from '../use-name-pulse-verdicts';
import type { DomainSearchConfig } from '../../../page/types';
import type {
	DomainAvailability,
	NamePulseAvailabilityResponse,
	NamePulseSuggestionsQuery,
	NamePulseSuggestionsResponse,
} from '@automattic/api-core';

vi.mock( '@wordpress/compose', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/compose' ) >( '@wordpress/compose' ) ),
	useViewportMatch: vi.fn(),
} ) );

const mockUseViewportMatch = vi.mocked( useViewportMatch );

const API = 'https://public-api.wordpress.com';
const AVAILABILITY_PATH = '/wpcom/v2/domains/name-pulse/availability-check';

const stubBulkAvailability = () =>
	nock( API )
		.persist()
		.post( AVAILABILITY_PATH )
		.reply( 200, async ( request: Request ) => {
			const body = ( await request.json() ) as { domain_names: string[] };
			return Object.fromEntries(
				body.domain_names.map( ( name ) => [ name, { is_available: true } ] )
			);
		} );

const renderSearch = ( query: string ) =>
	renderHook( ( { q }: { q: string } ) => useNamePulseSearch( q ), {
		initialProps: { q: query },
		wrapper: ( { children } ) => <TestDomainSearch>{ children }</TestDomainSearch>,
	} );

const FetcherSearch = ( {
	availability,
	suggestions,
	domainAvailability,
	config,
	children,
}: {
	availability: ( domainNames: string[] ) => Promise< NamePulseAvailabilityResponse >;
	suggestions: ( params: NamePulseSuggestionsQuery ) => Promise< NamePulseSuggestionsResponse >;
	domainAvailability: ( domainName: string ) => Promise< DomainAvailability >;
	config?: Partial< DomainSearchConfig >;
	children: React.ReactNode;
} ) => {
	const contextValue = useDomainSearchContextValue( {
		cart: buildCart(),
		config: { showNamePulseSearch: true, ...config },
	} );

	return (
		<QueryClientProvider client={ queryClient }>
			<DomainSearchContext.Provider
				value={ withNamePulseQueries( contextValue, {
					availability,
					suggestions,
					tlds: async () => NAME_PULSE_TLDS_FIXTURE,
					domainAvailability,
				} ) }
			>
				{ children }
			</DomainSearchContext.Provider>
		</QueryClientProvider>
	);
};

const renderTypedSearch = ( query: string ) => {
	const availability = vi.fn( async ( domainNames: string[] ) =>
		buildNamePulseAvailabilityResponse( domainNames )
	);
	const suggestions = vi.fn( async ( params: NamePulseSuggestionsQuery ) => ( {
		suggestions: params.use_ai ? NAME_PULSE_AI_SUGGESTIONS_FIXTURE : NAME_PULSE_SUGGESTIONS_FIXTURE,
		errors: [],
	} ) );
	const domainAvailability = vi.fn( async ( domainName: string ) =>
		buildAvailability( { domain_name: domainName } )
	);
	const rendered = renderHook( ( { q }: { q: string } ) => useNamePulseSearch( q ), {
		initialProps: { q: query },
		wrapper: ( { children } ) => (
			<FetcherSearch
				availability={ availability }
				suggestions={ suggestions }
				domainAvailability={ domainAvailability }
			>
				{ children }
			</FetcherSearch>
		),
	} );

	return { ...rendered, availability, suggestions, domainAvailability };
};

// Async so the availability batch, which flushes on a microtask, goes out.
const advance = ( ms: number ) =>
	act( async () => {
		vi.advanceTimersByTime( ms );
	} );

const statusOf = ( result: ReturnType< typeof renderSearch >[ 'result' ], name: string ) =>
	[ ...result.current.topResults, ...result.current.exactList ].find(
		( row ) => row.domain_name === name
	)?.status;

describe( 'useNamePulseSearch', () => {
	beforeEach( () => {
		mockUseViewportMatch.mockReturnValue( false );
		queryClient.clear();
		queryClient.setQueryData( namePulseTldsQuery().queryKey, NAME_PULSE_TLDS_FIXTURE );
	} );

	afterEach( () => {
		nock.cleanAll();
		vi.useRealTimers();
	} );

	it( 'keeps the status of a row a refined query still lists and only requests the new rows', async () => {
		const requests: string[][] = [];
		nock( API )
			.persist()
			.post( AVAILABILITY_PATH )
			.reply( 200, async ( request: Request ) => {
				const body = ( await request.json() ) as { domain_names: string[] };
				requests.push( body.domain_names );

				return Object.fromEntries(
					body.domain_names.map( ( name ) => [
						name,
						{ is_available: true, cost: '$12.00', raw_price: 12 },
					] )
				);
			} );

		const { result, rerender } = renderSearch( 'test' );

		await waitFor( () =>
			expect( statusOf( result, 'test.com' ) ).toBe( NamePulseDomainStatus.AVAILABLE )
		);
		expect( requests ).toHaveLength( 1 );

		rerender( { q: 'testcom' } );

		expect( statusOf( result, 'test.com' ) ).toBe( NamePulseDomainStatus.AVAILABLE );
		expect( statusOf( result, 'testcom.blog' ) ).toBe( NamePulseDomainStatus.WAITING );

		await waitFor( () => expect( requests ).toHaveLength( 2 ) );
		expect( requests[ 1 ] ).toContain( 'testcom.blog' );
		expect( requests[ 1 ] ).not.toContain( 'test.com' );

		await waitFor( () =>
			expect( statusOf( result, 'testcom.blog' ) ).toBe( NamePulseDomainStatus.AVAILABLE )
		);
	} );

	it( 'features two top results below the large breakpoint and hands the third back to the exact matches', async () => {
		stubBulkAvailability();
		const { result, rerender } = renderSearch( 'test' );

		await waitFor( () => expect( result.current.topResults ).toHaveLength( 3 ) );
		const [ , , third ] = result.current.topResults;
		expect( result.current.topResultsCount ).toBe( 3 );

		mockUseViewportMatch.mockImplementation( ( breakpoint ) => breakpoint === 'small' );
		rerender( { q: 'test' } );

		expect( result.current.topResultsCount ).toBe( 2 );
		expect( result.current.topResults ).toHaveLength( 2 );
		expect( result.current.exactList.map( ( row ) => row.domain_name ) ).toContain(
			third.domain_name
		);

		mockUseViewportMatch.mockImplementation( ( breakpoint ) => breakpoint !== 'large' );
		rerender( { q: 'test' } );

		expect( result.current.topResultsCount ).toBe( 2 );

		mockUseViewportMatch.mockReturnValue( true );
		rerender( { q: 'test' } );

		expect( result.current.topResultsCount ).toBe( 3 );
	} );

	it( 'keeps the bundle anchors once known, dropping only a name that turns out taken', async () => {
		let calls = 0;
		const availability = vi.fn( ( domainNames: string[] ) => {
			calls += 1;

			// Later checks never answer, so a name that has to be checked again stays WAITING.
			return calls === 1
				? Promise.resolve( buildNamePulseAvailabilityResponse( domainNames ) )
				: new Promise< NamePulseAvailabilityResponse >( () => {} );
		} );
		const { result } = renderHook( () => useNamePulseSearch( 'icecream' ), {
			wrapper: ( { children } ) => (
				<FetcherSearch
					availability={ availability }
					suggestions={ async () => ( { suggestions: [], errors: [] } ) }
					domainAvailability={ async ( domainName ) =>
						buildAvailability( { domain_name: domainName } )
					}
				>
					{ children }
				</FetcherSearch>
			),
		} );

		await waitFor( () =>
			expect( result.current.bundleAnchors ).toEqual( [
				'icecream.blog',
				'icecream.com',
				'icecream.org',
			] )
		);

		// The first top result is found taken and the row that replaces it has
		// no verdict yet.
		act( () => {
			void queryClient.resetQueries( { queryKey: namePulseVerdictQueryKey( 'icecream.net' ) } );
			setNamePulseVerdict( queryClient, 'icecream.blog', {
				status: NamePulseDomainStatus.TAKEN,
				is_realtime: true,
			} );
		} );

		await waitFor( () =>
			expect( result.current.topResults.map( ( row ) => row.domain_name ) ).toEqual( [
				'icecream.com',
				'icecream.org',
				'icecream.net',
			] )
		);
		expect( statusOf( result, 'icecream.net' ) ).toBe( NamePulseDomainStatus.WAITING );
		expect( result.current.bundleAnchors ).toEqual( [ 'icecream.com', 'icecream.org' ] );
	} );

	it( 'regenerates the rows on every keystroke and checks availability once the query settles', async () => {
		vi.useFakeTimers();
		const { result, rerender, availability } = renderTypedSearch( 'a' );
		const rows = () => [ ...result.current.topResults, ...result.current.exactList ];

		expect( rows() ).toHaveLength( 0 );

		rerender( { q: 'ab' } );
		expect( result.current.layout.baseName ).toBe( 'ab' );
		expect( rows().map( ( row ) => row.status ) ).toContain( NamePulseDomainStatus.WAITING );

		rerender( { q: 'abc' } );
		expect( result.current.layout.baseName ).toBe( 'abc' );
		expect( rows().find( ( row ) => row.domain_name === 'abc.com' )?.status ).toBe(
			NamePulseDomainStatus.WAITING
		);

		await advance( NAME_PULSE_QUERY_SETTLE_MS - 1 );
		expect( availability ).not.toHaveBeenCalled();

		await advance( 1 );
		expect( availability ).toHaveBeenCalledTimes( 1 );
		expect( availability.mock.calls[ 0 ][ 0 ] ).toContain( 'abc.com' );
		expect( availability.mock.calls[ 0 ][ 0 ] ).not.toContain( 'ab.com' );

		await waitFor( () =>
			expect( rows().find( ( row ) => row.domain_name === 'abc.com' )?.status ).toBe(
				NamePulseDomainStatus.AVAILABLE
			)
		);
		expect( availability ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'serves a name that leaves the grid and comes back from the cache: no second request and never WAITING', async () => {
		vi.useFakeTimers();
		const { result, rerender, availability } = renderTypedSearch( 'test' );

		await advance( NAME_PULSE_QUERY_SETTLE_MS );
		await waitFor( () =>
			expect( statusOf( result, 'test.com' ) ).toBe( NamePulseDomainStatus.AVAILABLE )
		);
		expect( availability ).toHaveBeenCalledTimes( 1 );

		rerender( { q: 'tests' } );
		expect( statusOf( result, 'test.com' ) ).toBeUndefined();
		await advance( NAME_PULSE_QUERY_SETTLE_MS );
		expect( availability ).toHaveBeenCalledTimes( 2 );

		rerender( { q: 'test' } );
		expect( statusOf( result, 'test.com' ) ).toBe( NamePulseDomainStatus.AVAILABLE );
		expect( statusOf( result, 'test.blog' ) ).toBe( NamePulseDomainStatus.AVAILABLE );

		await advance( NAME_PULSE_QUERY_SETTLE_MS );
		expect( availability ).toHaveBeenCalledTimes( 2 );
		expect( statusOf( result, 'test.com' ) ).toBe( NamePulseDomainStatus.AVAILABLE );
	} );

	it( 'reports the keyword section as loading while typing and fetches once for the settled query', async () => {
		vi.useFakeTimers();
		const { result, rerender, suggestions } = renderTypedSearch( 'ice' );

		await waitFor( () => expect( suggestions ).toHaveBeenCalledTimes( 1 ) );

		rerender( { q: 'ice c' } );
		rerender( { q: 'ice cr' } );
		rerender( { q: 'ice cream' } );
		expect( result.current.isLoadingKeyword ).toBe( true );
		expect( result.current.keywordResults ).toHaveLength( 0 );

		await advance( NAME_PULSE_QUERY_SETTLE_MS - 1 );
		expect( suggestions ).toHaveBeenCalledTimes( 1 );

		await advance( 1 );
		expect( suggestions ).toHaveBeenCalledTimes( 2 );

		await waitFor( () =>
			expect( result.current.keywordResults.map( ( row ) => row.domain_name ) ).toContain(
				'creamyice.com'
			)
		);
		expect( result.current.isLoadingKeyword ).toBe( false );
		expect( suggestions ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'asks for related matches without the ending of a typed domain', async () => {
		vi.useFakeTimers();
		const { result, suggestions } = renderTypedSearch( 'icecream.com' );

		await advance( NAME_PULSE_QUERY_SETTLE_MS );

		expect( result.current.layout.suggestions.show ).toBe( true );
		expect( suggestions ).toHaveBeenCalledWith(
			expect.objectContaining( { query: 'icecream', use_ai: false } )
		);
	} );

	it( 'mounts Creative matches on the fourth word but collapses the exact grid only once the query settles', async () => {
		vi.useFakeTimers();
		const { result, rerender, availability, suggestions } = renderTypedSearch( 'a blog about' );

		await advance( NAME_PULSE_QUERY_SETTLE_MS );
		await waitFor( () =>
			expect( statusOf( result, 'ablogabout.com' ) ).toBe( NamePulseDomainStatus.AVAILABLE )
		);
		await waitFor( () => expect( result.current.isLoadingKeyword ).toBe( false ) );
		expect( result.current.layout.exactGrid.show ).toBe( true );
		expect( result.current.layout.creative.show ).toBe( false );

		rerender( { q: 'a blog about icecream' } );
		expect( result.current.layout.creative.show ).toBe( true );
		expect( result.current.isLoadingCreative ).toBe( true );
		expect( result.current.layout.exactGrid.show ).toBe( true );
		expect( suggestions ).not.toHaveBeenCalledWith( expect.objectContaining( { use_ai: true } ) );

		const checksBeforeSettle = availability.mock.calls.length;
		await advance( NAME_PULSE_QUERY_SETTLE_MS );
		expect( result.current.layout.exactGrid.show ).toBe( false );
		expect( result.current.exactList ).toHaveLength( 0 );
		expect( suggestions ).toHaveBeenCalledWith( {
			query: 'a blog about icecream',
			use_ai: true,
		} );

		await waitFor( () => expect( result.current.isLoadingTop ).toBe( false ) );
		expect( result.current.topResults ).toHaveLength( 3 );
		expect( result.current.creativeResults.length ).toBeGreaterThan( 0 );
		// The collapsed grid's rows for the four-word name are never checked.
		expect( availability ).toHaveBeenCalledTimes( checksBeforeSettle );

		rerender( { q: 'a blog about' } );
		expect( result.current.layout.creative.show ).toBe( false );
		expect( result.current.layout.exactGrid.show ).toBe( false );

		await advance( NAME_PULSE_QUERY_SETTLE_MS );
		expect( result.current.layout.exactGrid.show ).toBe( true );
		await waitFor( () =>
			expect( statusOf( result, 'ablogabout.com' ) ).toBe( NamePulseDomainStatus.AVAILABLE )
		);
	} );

	it( 'waits for the query to settle before checking a typed domain or showing a notice', async () => {
		vi.useFakeTimers();
		const { result, rerender, domainAvailability } = renderTypedSearch( 'icecream' );

		await advance( NAME_PULSE_QUERY_SETTLE_MS );
		rerender( { q: 'icecream.c' } );
		rerender( { q: 'icecream.co' } );
		rerender( { q: 'icecream.com' } );

		expect( result.current.notice ).toBeNull();
		expect( domainAvailability ).not.toHaveBeenCalled();

		await advance( NAME_PULSE_QUERY_SETTLE_MS );

		expect( domainAvailability ).toHaveBeenCalledTimes( 1 );
		expect( domainAvailability ).toHaveBeenCalledWith( 'icecream.com' );
	} );

	it( 'reports a typed domain that is registered elsewhere', async () => {
		stubBulkAvailability();
		nock( API )
			.get( '/rest/v1.3/domains/icecream.com/is-available' )
			.query( true )
			.reply( 200, { status: 'transferrable', domain_name: 'icecream.com', tld: 'com' } );

		const { result } = renderSearch( 'icecream.com' );

		await waitFor( () =>
			expect( result.current.notice ).toMatchObject( {
				status: 'neutral',
				transferDomain: 'icecream.com',
			} )
		);
	} );

	it( 'leaves out the one filtered ending as soon as its own check finds it premium', async () => {
		const { result } = renderHook( () => useNamePulseSearch( 'icecream' ), {
			wrapper: ( { children } ) => (
				<FetcherSearch
					config={ { hidePremiumSuggestions: true, allowedTlds: [ 'co' ] } }
					availability={ () => new Promise( () => {} ) }
					suggestions={ async () => ( { suggestions: [], errors: [] } ) }
					domainAvailability={ async ( domainName ) =>
						buildAvailability( {
							domain_name: domainName,
							status: DomainAvailabilityStatus.AVAILABLE_PREMIUM,
							is_supported_premium_domain: true,
						} )
					}
				>
					{ children }
				</FetcherSearch>
			),
		} );

		await waitFor( () => expect( result.current.exactMatch?.domainName ).toBe( 'icecream.co' ) );
		await waitFor( () => expect( result.current.exactMatch ).toBeNull() );

		expect( statusOf( result, 'icecream.co' ) ).toBeUndefined();
	} );

	it( 'explains an unrecognised ending without a real-time check', async () => {
		stubBulkAvailability();
		const realTimeCheck = nock( API )
			.get( /is-available/ )
			.query( true )
			.reply( 200, {} );

		const { result } = renderSearch( 'icecream.d' );

		await waitFor( () =>
			expect( result.current.notice?.message ).toBe(
				'We don’t recognize that ending. Try .com or .blog, or enter just the name and we’ll suggest the rest.'
			)
		);
		await waitFor( () =>
			expect( result.current.topResults[ 0 ].status ).toBe( NamePulseDomainStatus.AVAILABLE )
		);
		expect( realTimeCheck.isDone() ).toBe( false );
	} );
} );
