/**
 * @vitest-environment jsdom
 */
import { isDeepStrictEqual } from 'node:util';
import { UseQueryResult } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { useFeedRecommendationsQuery } from 'calypso/data/reader/use-feed-recommendations-query';
import { RelatedSite, useRelatedSites } from 'calypso/data/reader/use-related-sites';
import { useRecommendOrRelatedSitesQuery } from '..';

const fakeAuthor = { wpcom_login: 'test', ID: '123', name: 'Test' };

vi.mock( 'calypso/data/reader/use-feed-recommendations-query' );
vi.mock( 'calypso/data/reader/use-related-sites' );

describe( 'useRecommendOrRelatedSitesQuery', () => {
	beforeEach( () => {
		vi.clearAllMocks();

		vi.mocked( useFeedRecommendationsQuery ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: false,
			isError: false,
			refetch: vi.fn(),
		} );

		( useRelatedSites as Mock ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: false,
		} );
	} );

	it( "doesn't load the data when the hook is disabled", () => {
		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { siteId: 123, postId: 456 }, { enabled: false } )
		);

		expect( result.current ).toEqual( {
			data: [],
			isLoading: false,
			isFetched: false,
			resourceType: null,
		} );
	} );

	it( 'returns the loading state when loads the recommended feeds', () => {
		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: [],
			isLoading: true,
		} );

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { author: fakeAuthor, siteId: 123, postId: 456 } )
		);
		expect( result.current ).toEqual( {
			data: [],
			isLoading: true,
			isFetched: false,
			resourceType: null,
		} );
	} );

	it( 'returns the loading state when the recommended feeds are loading and the related sites are not loading', () => {
		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: false,
		} );

		( useRelatedSites as Mock ).mockReturnValue( {
			data: [],
			isLoading: true,
			isFetched: false,
		} );

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { siteId: 123, postId: 456 } )
		);

		expect( result.current ).toEqual( {
			data: [],
			isLoading: true,
			isFetched: false,
			resourceType: null,
		} );
	} );

	it( 'returns list of recommended feeds when it is available', () => {
		const mockRecommendedFeeds = [
			{
				ID: 1,
				name: 'Recommended Feed',
				feedId: 1,
			},
		];

		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: mockRecommendedFeeds,
			isLoading: false,
			isFetched: true,
		} );

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { author: fakeAuthor, siteId: 123, postId: 456 } )
		);

		expect( result.current ).toEqual( {
			data: mockRecommendedFeeds,
			isLoading: false,
			isFetched: true,
			resourceType: 'recommended',
		} );
	} );

	it( 'returns the list of related sites when the recommended feeds are not available', () => {
		const mockRelatedSites = [
			{
				ID: 1,
				name: 'Related Site',
				feedId: 1,
			},
		];

		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: true,
		} );

		( useRelatedSites as Mock ).mockReturnValue( {
			data: mockRelatedSites,
			isLoading: false,
			isFetched: true,
		} );

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { siteId: 123, postId: 456 } )
		);

		expect( result.current ).toEqual( {
			data: mockRelatedSites,
			isLoading: false,
			isFetched: true,
			resourceType: 'related',
		} );
	} );

	it( 'returns the related sites list when there is not a user login', () => {
		const mockRelatedSites = [
			{
				ID: 1,
				name: 'Related Site',
				feedId: 1,
			},
		];

		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: false,
		} );

		//It only returns the related sites when enabled is true
		vi.mocked( useRelatedSites ).mockImplementation(
			( ...args ) =>
				( isDeepStrictEqual( args, [ 123, 456, { enabled: true } ] )
					? {
							data: mockRelatedSites,
							isLoading: false,
							isFetched: true,
						}
					: undefined ) as unknown as UseQueryResult< RelatedSite[] | null >
		);

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { siteId: 123, postId: 456 } )
		);

		expect( result.current ).toEqual( {
			data: mockRelatedSites,
			isLoading: false,
			isFetched: true,
			resourceType: 'related',
		} );
	} );

	it( 'filters out the current site from recommended feeds', () => {
		const mockRecommendedFeeds = [
			{
				ID: 1,
				name: 'Recommended Feed',
				feedId: 1,
				siteId: '123',
			},
			{
				ID: 2,
				name: 'Other Feed',
				feedId: 2,
				siteId: '456',
			},
		];

		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: mockRecommendedFeeds,
			isLoading: false,
			isFetched: true,
		} );

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { author: fakeAuthor, siteId: 123, postId: 456 } )
		);

		expect( result.current.data ).toEqual( [
			{ ID: 2, name: 'Other Feed', feedId: 2, siteId: '456' },
		] );
		expect( result.current.resourceType ).toBe( 'recommended' );
	} );

	it( 'filters out the current site from related sites', () => {
		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: true,
		} );

		const mockRelatedSites = [
			{ site_ID: 123, name: 'Current Site' },
			{ site_ID: 789, name: 'Other Site' },
		];

		( useRelatedSites as Mock ).mockReturnValue( {
			data: mockRelatedSites,
			isLoading: false,
			isFetched: true,
		} );

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { siteId: 123, postId: 456 } )
		);

		expect( result.current.data ).toEqual( [ { site_ID: 789, name: 'Other Site' } ] );
		expect( result.current.resourceType ).toBe( 'related' );
	} );

	it( 'returns an empty array when there is no recommended or related sites', () => {
		( useFeedRecommendationsQuery as Mock ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: true,
		} );

		( useRelatedSites as Mock ).mockReturnValue( {
			data: [],
			isLoading: false,
			isFetched: true,
		} );

		const { result } = renderHook( () =>
			useRecommendOrRelatedSitesQuery( { siteId: 123, postId: 456 } )
		);

		expect( result.current ).toEqual( {
			data: [],
			isLoading: false,
			isFetched: true,
			resourceType: null,
		} );
	} );
} );
