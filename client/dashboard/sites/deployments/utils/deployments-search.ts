import { validateDataViewsSearch } from '../../../utils/dataviews-search';
import type { DataViewsSearch } from '../../../utils/dataviews-search';

export type DeploymentsSearch = DataViewsSearch & {
	repository?: string;
};

export function validateDeploymentsSearch( search: Record< string, unknown > ): DeploymentsSearch {
	return {
		...validateDataViewsSearch( search ),
		repository: typeof search.repository === 'string' ? search.repository : undefined,
	};
}
