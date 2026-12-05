export type DataViewsSearch = {
	page?: number;
	search?: string;
};

/**
 * `validateSearch` for routes whose list keeps its page and search text in the URL through
 * `usePersistentView`.
 */
export function validateDataViewsSearch( search: Record< string, unknown > ): DataViewsSearch {
	const page = Number( search.page );
	return {
		page: Number.isInteger( page ) && page > 0 ? page : undefined,
		search:
			typeof search.search === 'string' || typeof search.search === 'number'
				? String( search.search )
				: undefined,
	};
}
