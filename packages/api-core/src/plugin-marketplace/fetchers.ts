import { wpcom } from '../wpcom-fetcher';
import { MarketplacePlugin, MarketplaceSearch, SearchParams } from './types';
import { generateApiQueryString } from './utils';

export function fetchMarketplaceSearch( options: SearchParams ): Promise< MarketplaceSearch > {
	const queryString = generateApiQueryString( options );

	return wpcom.req.get(
		{
			path: '/marketplace/search',
		},
		{ apiVersion: '1.3', ...queryString }
	);
}

export function fetchMarketplacePlugin( slug: string ): Promise< MarketplacePlugin > {
	return wpcom.req.get( {
		path: `/marketplace/products/${ encodeURIComponent( slug ) }`,
		apiNamespace: 'wpcom/v2',
	} );
}

export function fetchMarketplacePlugins(): Promise< {
	results: Record< string, MarketplacePlugin >;
} > {
	return wpcom.req.get( {
		path: '/marketplace/products',
		apiNamespace: 'wpcom/v2',
	} );
}
