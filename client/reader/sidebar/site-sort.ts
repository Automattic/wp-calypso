import { useCallback, useMemo } from 'react';
import { getReaderSidebarSiteName } from 'calypso/reader/get-helpers';
import { useDispatch, useSelector } from 'calypso/state';
import { savePreference } from 'calypso/state/preferences/actions';
import { getPreference } from 'calypso/state/preferences/selectors';
import getCurrentLocaleSlug from 'calypso/state/selectors/get-current-locale-slug';
import type { SiteSubscriptionItem } from '@automattic/api-core';

export type SidebarSiteSortOrder = 'recent' | 'alphabetical';

export const SIDEBAR_SITE_SORT_PREFERENCE_PREFIX = 'reader-sidebar-site-sort-';
export const DEFAULT_SIDEBAR_SITE_SORT: SidebarSiteSortOrder = 'recent';

export function getSidebarSiteSortPreferenceKey( sectionId: string ): string {
	return `${ SIDEBAR_SITE_SORT_PREFERENCE_PREFIX }${ sectionId }`;
}

export function normalizeSidebarSiteSortOrder( value: unknown ): SidebarSiteSortOrder {
	return value === 'alphabetical' ? 'alphabetical' : DEFAULT_SIDEBAR_SITE_SORT;
}

export function sortSidebarSites(
	sites: SiteSubscriptionItem[],
	sortOrder: SidebarSiteSortOrder,
	collator: Intl.Collator
): SiteSubscriptionItem[] {
	if ( sortOrder !== 'alphabetical' ) {
		return sites;
	}

	return [ ...sites ].sort( ( a, b ) =>
		collator.compare( getReaderSidebarSiteName( a ), getReaderSidebarSiteName( b ) )
	);
}

export function useSidebarSiteSort(
	sectionId: string
): [ SidebarSiteSortOrder, ( nextSort: SidebarSiteSortOrder ) => void ] {
	const dispatch = useDispatch();
	const preferenceKey = getSidebarSiteSortPreferenceKey( sectionId );
	const rawPreference = useSelector( ( state ) => getPreference( state, preferenceKey ) );
	const sortOrder = normalizeSidebarSiteSortOrder( rawPreference );

	const setSortOrder = useCallback(
		( nextSort: SidebarSiteSortOrder ) => {
			dispatch( savePreference( preferenceKey, nextSort ) );
		},
		[ dispatch, preferenceKey ]
	);

	return [ sortOrder, setSortOrder ];
}

export function useSortedSidebarSites(
	sites: SiteSubscriptionItem[],
	sortOrder: SidebarSiteSortOrder
): SiteSubscriptionItem[] {
	const localeSlug = useSelector( getCurrentLocaleSlug );
	const collator = useMemo( () => {
		const sortLocales = localeSlug ? [ localeSlug.replace( '_', '-' ), 'en' ] : [ 'en' ];
		return new Intl.Collator( sortLocales );
	}, [ localeSlug ] );

	return useMemo(
		() => sortSidebarSites( sites, sortOrder, collator ),
		[ sites, sortOrder, collator ]
	);
}
