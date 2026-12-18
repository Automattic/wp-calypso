import { useCallback, useState } from 'react';

const SESSION_STORAGE_QUERY_KEY = 'domain-search-query';

const getSessionStorageQuery = () => {
	try {
		return sessionStorage.getItem( SESSION_STORAGE_QUERY_KEY ) ?? undefined;
	} catch {
		return undefined;
	}
};

const setSessionStorageQuery = ( query: string ) => {
	sessionStorage.setItem( SESSION_STORAGE_QUERY_KEY, query );
};

export const clearSessionStorageQuery = () => {
	try {
		sessionStorage.removeItem( SESSION_STORAGE_QUERY_KEY );
	} catch {}
};

/**
 * The search query, from the first of: `initialQuery`, the query the user last searched for in
 * this tab, `fallbackQuery`, then the current site's address. So `fallbackQuery` seeds a first
 * search without overriding the user's own search when the step is shown again, such as on Back.
 */
export const useQueryHandler = ( {
	initialQuery: externalInitialQuery,
	fallbackQuery,
	currentSiteUrl,
	persistQuery = true,
}: {
	initialQuery?: string;
	fallbackQuery?: string;
	currentSiteUrl?: string;
	persistQuery?: boolean;
} ) => {
	const [ initialQueries ] = useState( () => ( {
		external: externalInitialQuery,
		stored: getSessionStorageQuery(),
		fallback: fallbackQuery,
		// Remove the current site host's TLD or any WPCOM subdomain suffixes
		// (e.g. `.wordpress.com`, `.wpcomstaging.com`, `.w.link`, `.tech.blog`, etc)
		site: currentSiteUrl ? new URL( currentSiteUrl ).host.split( '.' )[ 0 ] : undefined,
	} ) );
	const [ userQuery, setUserQuery ] = useState< { value: string | undefined } >();

	// Resolved on every render because `persistQuery` can change after mount, once an
	// experiment assignment loads. Outside a site context (e.g. onboarding) there may be no
	// initial query at all.
	const initialQuery =
		initialQueries.external ||
		( persistQuery && initialQueries.stored ) ||
		initialQueries.fallback ||
		initialQueries.site;
	const localQuery = userQuery ? userQuery.value : initialQuery;

	const setQuery = useCallback(
		( query: string ) => {
			setUserQuery( { value: query } );
			if ( persistQuery ) {
				setSessionStorageQuery( query );
			}
		},
		[ persistQuery ]
	);

	const resetQuery = useCallback( () => {
		clearSessionStorageQuery();
		setUserQuery( { value: undefined } );
	}, [] );

	return {
		query: localQuery?.trim().toLowerCase(),
		setQuery,
		clearQuery: clearSessionStorageQuery,
		resetQuery,
	};
};
