import {
	rawUserPreferencesQuery,
	userPreferenceOptimisticMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useRef, useState } from 'react';
import { useDispatch } from 'calypso/state';
import { errorNotice } from 'calypso/state/notices/actions';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';
import { pathStartsWithOneOf } from './helper';
import { HIDDEN_SECTIONS_PREFERENCE, normalizeHiddenSections } from './hidden-sections';
import type { ReaderSidebarSection, UserPreferences } from '@automattic/api-core';

// Sections with a page that only the sidebar links to: connecting an account, creating a list.
const SECTION_PATHS: Partial< Record< ReaderSidebarSection, string[] > > = {
	social: [ '/reader/connections', '/reader/atmosphere', '/reader/mastodon', '/reader/fediverse' ],
	lists: [ '/reader/list/' ],
};

interface SaveBatch {
	wanted: ReaderSidebarSection[];
	saved: ReaderSidebarSection[];
	pending: number;
	queue: Promise< unknown >;
}

/**
 * Reads and writes which Reader sidebar sections the current user has hidden.
 *
 * `userPreferenceOptimisticMutation` patches the singleton QueryClient in `@automattic/api-queries`,
 * not the Calypso one the sidebar reads from, so the write is mirrored into the active client
 * (mirrors `useSetProfileTabVisibility`).
 */
export function useHiddenSidebarSections( path: string ) {
	const dispatch = useDispatch();
	const translate = useTranslate();
	const recordReaderTracksEvent = useRecordReaderTracksEvent();
	const queryClient = useQueryClient();
	const batchRef = useRef< SaveBatch | null >( null );
	const [ hiddenOnPath, setHiddenOnPath ] = useState<
		Partial< Record< ReaderSidebarSection, string > >
	>( {} );

	const { data, isSuccess, isFetching, isFetchedAfterMount } = useQuery(
		userPreferenceQuery( HIDDEN_SECTIONS_PREFERENCE )
	);
	const hiddenSections = normalizeHiddenSections( data );

	const { mutateAsync } = useMutation(
		userPreferenceOptimisticMutation( HIDDEN_SECTIONS_PREFERENCE )
	);

	const { queryKey } = rawUserPreferencesQuery();
	const setCachedSections = ( sections: ReaderSidebarSection[] ) =>
		queryClient.setQueryData< UserPreferences >( queryKey, ( oldData ) => ( {
			...oldData,
			[ HIDDEN_SECTIONS_PREFERENCE ]: sections,
		} ) );

	const setSectionHidden = async ( section: ReaderSidebarSection, hidden: boolean ) => {
		setHiddenOnPath( ( current ) => ( { ...current, [ section ]: hidden ? path : undefined } ) );

		// Each save sends the whole list, so quick toggles build on each other and are sent one at a
		// time. A mutation `scope` would do that too, but Calypso persists paused mutations, and a
		// restored one blocks its scope.
		const batch = ( batchRef.current ??= {
			wanted: hiddenSections,
			saved: hiddenSections,
			pending: 0,
			queue: Promise.resolve(),
		} );
		const next = normalizeHiddenSections(
			hidden ? [ ...batch.wanted, section ] : batch.wanted.filter( ( item ) => item !== section )
		);
		batch.wanted = next;
		batch.pending++;
		setCachedSections( next );

		const save = batch.queue.then( () => mutateAsync( next ) );
		batch.queue = save.catch( () => {} );

		try {
			await save;
			batch.saved = next;
			recordReaderTracksEvent( 'calypso_reader_sidebar_section_visibility_toggled', {
				section,
				hidden: hidden ? 1 : 0,
			} );
		} catch {
			// Handled below, once the last save of the batch has settled.
		}

		batch.pending--;
		// A refetch that started during the save could put the old list back.
		await queryClient.cancelQueries( { queryKey } );
		if ( batch.pending > 0 ) {
			return;
		}

		batchRef.current = null;
		setCachedSections( batch.saved );
		if ( batch.saved !== batch.wanted ) {
			queryClient.invalidateQueries( { queryKey } );
			dispatch(
				errorNotice( translate( 'There was a problem saving your changes. Please try again.' ), {
					duration: 4000,
				} )
			);
		}
	};

	// A hidden section still shows on its own pages, except on the page where it was just hidden.
	const isSectionVisible = ( section: ReaderSidebarSection ) =>
		! hiddenSections.includes( section ) ||
		( hiddenOnPath[ section ] !== path && pathStartsWithOneOf( SECTION_PATHS[ section ], path ) );

	return {
		hiddenSections,
		isSectionVisible,
		// A save replaces the whole list, so it has to start from a fresh copy. `isFetchedAfterMount`
		// is also true after a failed fetch.
		canEdit: isSuccess && isFetchedAfterMount && ! isFetching,
		setSectionHidden,
	};
}
