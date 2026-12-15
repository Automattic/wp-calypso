import { wpcom } from '../wpcom-fetcher';
import type { SiteStarter, SiteStarterResponse, SiteStartersResponse } from './types';

export const SITE_STARTER_NOT_FOUND = 'site_starter_not_found';
export const SITE_STARTER_CATEGORY_NOT_FOUND = 'site_starter_category_not_found';

export async function fetchSiteStarters(
	locale: string = 'en',
	category?: string
): Promise< SiteStartersResponse > {
	return wpcom.req.get(
		{ path: '/site-starters', apiNamespace: 'wpcom/v2' },
		{ locale, ...( category ? { category } : {} ) }
	);
}

export async function fetchSiteStarter( locale: string, slug: string ): Promise< SiteStarter > {
	const { starter }: SiteStarterResponse = await wpcom.req.get(
		{ path: `/site-starters/${ encodeURIComponent( slug ) }`, apiNamespace: 'wpcom/v2' },
		{ locale }
	);

	return starter;
}
