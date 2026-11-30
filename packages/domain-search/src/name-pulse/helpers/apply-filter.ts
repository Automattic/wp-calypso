import type { NamePulseDomainResult } from './types';

const NO_TLDS: readonly string[] = [];

/**
 * The endings the results are narrowed to: those picked in the filter, or else
 * the ones the page allows (`?tld=`). None means every ending.
 */
export function getNamePulseSelectedTlds(
	filterTlds: readonly string[],
	allowedTlds: readonly string[] | undefined
): readonly string[] {
	if ( filterTlds.length > 0 ) {
		return filterTlds;
	}

	return allowedTlds?.length ? allowedTlds : NO_TLDS;
}

/**
 * For AI suggestions, which ignore `tlds`. Nothing selected keeps every row.
 */
export function filterNamePulseSuggestions(
	results: NamePulseDomainResult[],
	selectedTlds: readonly string[]
): NamePulseDomainResult[] {
	if ( selectedTlds.length === 0 ) {
		return results;
	}

	return results.filter( ( result ) => selectedTlds.includes( result.suffix ) );
}
