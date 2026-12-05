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
	sessionStorage.removeItem( SESSION_STORAGE_QUERY_KEY );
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
	const [ localQuery, setLocalQuery ] = useState< string | undefined >( () => {
		if ( externalInitialQuery ) {
			return externalInitialQuery;
		}

		const storedQuery = persistQuery ? getSessionStorageQuery() : undefined;
		if ( storedQuery ) {
			return storedQuery;
		}

		if ( fallbackQuery ) {
			return fallbackQuery;
		}

		if ( currentSiteUrl ) {
			const currentSiteHost = new URL( currentSiteUrl ).host;

			// Remove the current site host's TLD or any WPCOM subdomain suffixes
			// (e.g. `.wordpress.com`, `.wpcomstaging.com`, `.w.link`, `.tech.blog`, etc)
			return currentSiteHost.split( '.' )[ 0 ];
		}

		// If there's no stored query and there's no current site URL, that means we're not in
		// a site context (e.g. onboarding). In that case, the initial search query should be undefined.
		return undefined;
	} );

	const setQuery = useCallback(
		( query: string ) => {
			setLocalQuery( query );
			if ( persistQuery ) {
				setSessionStorageQuery( query );
			}
		},
		[ persistQuery ]
	);

	const resetQuery = useCallback( () => {
		clearSessionStorageQuery();
		setLocalQuery( undefined );
	}, [] );

	return {
		query: localQuery?.trim().toLowerCase(),
		setQuery,
		clearQuery: clearSessionStorageQuery,
		resetQuery,
	};
};
