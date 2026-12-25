import { wpcom } from '../wpcom-fetcher';
import type { WordPressPrerelease, WordPressTrackVersions, WpOrgCoreVersionCheck } from './types';

export async function fetchWordPressVersion( siteId: number ): Promise< string > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/hosting/wp-version`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function fetchPendingWordPressVersion( siteId: number ): Promise< string | null > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/hosting/wp-version/pending`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function fetchWordPressPrerelease( siteId: number ): Promise< WordPressPrerelease > {
	return wpcom.req.get( {
		path: `/sites/${ siteId }/hosting/wp-version/prerelease`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function fetchWordPressTrackVersions(
	siteId: number
): Promise< WordPressTrackVersions > {
	const { data } = await wpcom.req.get( `/jetpack-blogs/${ siteId }/rest-api/`, {
		path: '/wpcomsh/v1/wordpress-versions',
	} );
	return data;
}

export async function fetchWpOrgCoreVersion(
	channel: string = 'latest'
): Promise< string | undefined > {
	const response = await fetch(
		`https://api.wordpress.org/core/version-check/1.7/?channel=${ channel }`,
		{
			method: 'GET',
			headers: { Accept: 'application/json' },
		}
	);

	if ( ! response.ok ) {
		throw new Error( `Failed to fetch WordPress core version check: ${ response.status }` );
	}

	const data: WpOrgCoreVersionCheck = await response.json();
	return data.offers?.[ 0 ]?.version;
}
