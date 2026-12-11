import type { DomainSuggestion } from '@automattic/api-core';

/**
 * The name a run asks /sites/new for, which is what `createSite` derives the blog name from. An
 * empty name lets /sites/new choose one, so a later run cannot tell its site apart.
 */
export function getRequestedSiteName(
	siteUrl: string | undefined,
	domain: DomainSuggestion | undefined
): string {
	return siteUrl || domain?.domain_name || '';
}
