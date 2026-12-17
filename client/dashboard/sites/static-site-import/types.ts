export interface StaticSiteImportSearch {
	importSessionId?: string;
	from?: string;
	platform?: string;
	/** Launch the site once the move lands on it: set when this move's checkout created the site. */
	launch?: boolean;
}
