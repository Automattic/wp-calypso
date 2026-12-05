export type SitePerformanceFrontendSearch = {
	page_id?: number;
	url?: string;
};

export function validatePerformanceFrontendSearch(
	search: Record< string, unknown >
): SitePerformanceFrontendSearch {
	const pageId = Number( search.page_id );
	return {
		page_id: Number.isInteger( pageId ) && pageId >= 0 ? pageId : undefined,
		url: typeof search.url === 'string' ? search.url : undefined,
	};
}
