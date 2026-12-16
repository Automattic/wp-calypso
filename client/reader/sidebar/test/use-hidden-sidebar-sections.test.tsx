/**
 * @vitest-environment jsdom
 */
import { rawUserPreferencesQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { createElement, type ReactNode } from 'react';
import { vi } from 'vitest';
import { useHiddenSidebarSections } from '../use-hidden-sidebar-sections';
import type { ReaderSidebarSection, UserPreferences } from '@automattic/api-core';

const mockDispatch = vi.fn();
vi.mock( 'calypso/state', () => ( { useDispatch: () => mockDispatch } ) );

const mockRecordTracks = vi.fn();
vi.mock( 'calypso/state/reader/analytics/useRecordReaderTracksEvent', () => ( {
	useRecordReaderTracksEvent: () => mockRecordTracks,
} ) );

const API_BASE = 'https://public-api.wordpress.com';
const PREFERENCES_PATH = '/rest/v1.1/me/preferences';
const KEY = 'reader-sidebar-hidden-sections';
const { queryKey } = rawUserPreferencesQuery();

const mockFetch = ( hidden: ReaderSidebarSection[] ) =>
	nock( API_BASE )
		.get( PREFERENCES_PATH )
		.reply( 200, { calypso_preferences: { [ KEY ]: hidden } } );

const mockSave = ( hidden: ReaderSidebarSection[], status = 200 ) =>
	nock( API_BASE )
		.post( PREFERENCES_PATH, { calypso_preferences: { [ KEY ]: hidden } } )
		.reply( status, { calypso_preferences: { [ KEY ]: hidden } } );

function renderSections( {
	cached,
	path = '/reader',
}: {
	cached?: UserPreferences;
	path?: string;
} ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	if ( cached ) {
		queryClient.setQueryData( queryKey, cached );
	}
	return {
		queryClient,
		...renderHook( ( props ) => useHiddenSidebarSections( props.path ), {
			initialProps: { path },
			wrapper: ( { children }: { children: ReactNode } ) =>
				createElement( QueryClientProvider, { client: queryClient }, children ),
		} ),
	};
}

describe( 'useHiddenSidebarSections', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	afterEach( () => {
		nock.cleanAll();
	} );

	it( 'shows the cached choice on load, then follows a change made on another device', async () => {
		mockFetch( [ 'lists', 'tags' ] );
		const { result } = renderSections( { cached: { [ KEY ]: [ 'social' ] } } );

		expect( result.current.hiddenSections ).toEqual( [ 'social' ] );
		expect( result.current.canEdit ).toBe( false );

		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );
		expect( result.current.hiddenSections ).toEqual( [ 'lists', 'tags' ] );
	} );

	it( 'shows every section while nothing is cached', async () => {
		mockFetch( [] );
		const { result } = renderSections( {} );

		expect( result.current.isSectionVisible( 'social' ) ).toBe( true );
		expect( result.current.isSectionVisible( 'lists' ) ).toBe( true );
		expect( result.current.isSectionVisible( 'tags' ) ).toBe( true );
		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );
	} );

	it.each( [
		[ 'nothing', undefined, [] ],
		[ 'an older list', { [ KEY ]: [ 'lists' ] }, [ 'lists' ] ],
	] )( 'keeps editing off after a failed fetch with %s cached', async ( _label, cached, shown ) => {
		nock( API_BASE ).get( PREFERENCES_PATH ).reply( 500, { error: 'server_error' } );
		const { result, queryClient } = renderSections( { cached: cached as UserPreferences } );

		await waitFor( () => expect( queryClient.getQueryState( queryKey )?.status ).toBe( 'error' ) );

		expect( result.current.canEdit ).toBe( false );
		expect( result.current.hiddenSections ).toEqual( shown );
	} );

	it( 'saves the new list, keeps other preferences, and records the event only once saved', async () => {
		nock( API_BASE )
			.get( PREFERENCES_PATH )
			.reply( 200, { calypso_preferences: { [ KEY ]: [ 'tags' ], 'reader-seen-posts': false } } );
		let finishSave = () => {};
		const saving = new Promise< void >( ( resolve ) => ( finishSave = resolve ) );
		const save = nock( API_BASE )
			.post( PREFERENCES_PATH, { calypso_preferences: { [ KEY ]: [ 'social', 'tags' ] } } )
			.reply( async () => {
				await saving;
				return [ 200, { calypso_preferences: { [ KEY ]: [ 'social', 'tags' ] } } ];
			} );
		const { result, queryClient } = renderSections( {} );
		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );

		act( () => void result.current.setSectionHidden( 'social', true ) );

		await waitFor( () => expect( result.current.hiddenSections ).toEqual( [ 'social', 'tags' ] ) );
		expect( mockRecordTracks ).not.toHaveBeenCalled();

		finishSave();

		await waitFor( () =>
			expect( mockRecordTracks ).toHaveBeenCalledWith(
				'calypso_reader_sidebar_section_visibility_toggled',
				{ section: 'social', hidden: 1 }
			)
		);
		expect( save.isDone() ).toBe( true );
		expect( queryClient.getQueryData( queryKey ) ).toEqual( {
			[ KEY ]: [ 'social', 'tags' ],
			'reader-seen-posts': false,
		} );
	} );

	it( 'shows a hidden section again when it is turned back on', async () => {
		mockFetch( [ 'social', 'tags' ] );
		mockSave( [ 'tags' ] );
		const { result } = renderSections( {} );
		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );

		await act( () => result.current.setSectionHidden( 'social', false ) );

		expect( result.current.hiddenSections ).toEqual( [ 'tags' ] );
		expect( mockRecordTracks ).toHaveBeenCalledWith(
			'calypso_reader_sidebar_section_visibility_toggled',
			{ section: 'social', hidden: 0 }
		);
	} );

	it( 'rolls back, refetches and shows an error notice when a save fails', async () => {
		mockFetch( [ 'tags' ] );
		const { result } = renderSections( {} );
		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );
		mockSave( [ 'social', 'tags' ], 500 );
		const refetch = mockFetch( [ 'tags' ] );

		await act( () => result.current.setSectionHidden( 'social', true ) );

		// Disabling the focused toggle during the refetch would close the popover.
		expect( result.current.canEdit ).toBe( true );
		await waitFor( () => expect( refetch.isDone() ).toBe( true ) );
		expect( result.current.hiddenSections ).toEqual( [ 'tags' ] );
		expect( mockRecordTracks ).not.toHaveBeenCalled();
		expect( mockDispatch ).toHaveBeenCalledWith(
			expect.objectContaining( {
				notice: expect.objectContaining( { status: 'is-error' } ),
			} )
		);
	} );

	it( 'rolls back to the last saved list when two quick saves both fail', async () => {
		mockFetch( [] );
		const { result, queryClient } = renderSections( {} );
		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );
		mockSave( [ 'social' ], 500 );
		mockSave( [ 'social', 'tags' ], 500 );
		nock( API_BASE ).get( PREFERENCES_PATH ).reply( 500, { error: 'server_error' } );

		await act( () =>
			Promise.all( [
				result.current.setSectionHidden( 'social', true ),
				result.current.setSectionHidden( 'tags', true ),
			] )
		);

		await waitFor( () => expect( queryClient.getQueryState( queryKey )?.status ).toBe( 'error' ) );
		expect( result.current.hiddenSections ).toEqual( [] );
		expect( mockDispatch ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'sends quick toggles one at a time, each with the full list', async () => {
		mockFetch( [] );
		let finishFirstSave = () => {};
		const firstSaving = new Promise< void >( ( resolve ) => ( finishFirstSave = resolve ) );
		let firstSaveStarted = false;
		nock( API_BASE )
			.post( PREFERENCES_PATH, { calypso_preferences: { [ KEY ]: [ 'social' ] } } )
			.reply( async () => {
				firstSaveStarted = true;
				await firstSaving;
				return [ 200, { calypso_preferences: { [ KEY ]: [ 'social' ] } } ];
			} );
		const secondSave = mockSave( [ 'social', 'tags' ] );
		const { result } = renderSections( {} );
		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );

		act( () => {
			result.current.setSectionHidden( 'social', true );
			result.current.setSectionHidden( 'tags', true );
		} );

		await waitFor( () => expect( firstSaveStarted ).toBe( true ) );
		expect( result.current.hiddenSections ).toEqual( [ 'social', 'tags' ] );
		expect( secondSave.isDone() ).toBe( false );

		finishFirstSave();

		await waitFor( () => expect( mockRecordTracks ).toHaveBeenCalledTimes( 2 ) );
		expect( secondSave.isDone() ).toBe( true );
		expect( result.current.hiddenSections ).toEqual( [ 'social', 'tags' ] );
	} );

	it.each( [
		[ 'social', '/reader/connections', true ],
		[ 'social', '/reader/mastodon/12/timeline', true ],
		[ 'lists', '/reader/list/new', true ],
		[ 'lists', '/reader/connections', false ],
		[ 'social', '/reader', false ],
		[ 'tags', '/tag/cats', false ],
	] as const )( 'with %s hidden, on %s its visibility is %s', async ( section, path, visible ) => {
		mockFetch( [ section ] );
		const { result } = renderSections( { cached: { [ KEY ]: [ section ] }, path } );

		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );
		expect( result.current.isSectionVisible( section ) ).toBe( visible );
	} );

	it( 'hides a section right away on its own page, then shows it on the next one', async () => {
		mockFetch( [] );
		mockSave( [ 'social' ] );
		const { result, rerender } = renderSections( { path: '/reader/connections' } );
		await waitFor( () => expect( result.current.canEdit ).toBe( true ) );

		await act( () => result.current.setSectionHidden( 'social', true ) );

		expect( result.current.isSectionVisible( 'social' ) ).toBe( false );

		rerender( { path: '/reader/connections/new' } );

		expect( result.current.isSectionVisible( 'social' ) ).toBe( true );
	} );
} );
