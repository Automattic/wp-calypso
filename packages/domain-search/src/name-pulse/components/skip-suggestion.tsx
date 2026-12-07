import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { SkipSuggestion } from '../../components/skip-suggestion';
import { isWpcomSubdomainQuery, stripWpcomSubdomainSuffix } from '../../helpers';
import { DomainSearchContext, useDomainSearch } from '../../page/context';

/**
 * The classic skip card, fed the settled query: the query changes on every keystroke
 * here, and the card would otherwise ask for a free subdomain each time. It keeps the
 * previous subdomain while the next one loads, so the card stays put between searches.
 */
export const NamePulseSkipSuggestion = ( { query }: { query: string } ) => {
	const context = useDomainSearch();

	const value = useMemo(
		() => ( {
			...context,
			query,
			queries: {
				...context.queries,
				freeSuggestion: ( freeSuggestionQuery: string ) => ( {
					...context.queries.freeSuggestion( freeSuggestionQuery ),
					placeholderData: keepPreviousData,
				} ),
			},
		} ),
		[ context, query ]
	);

	const needsFreeSuggestion =
		! context.config.hideFreeSubdomainSuggestion && ! context.currentSiteUrl;
	const { isLoading } = useQuery( {
		...value.queries.freeSuggestion(
			isWpcomSubdomainQuery( query ) ? stripWpcomSubdomainSuffix( query ) : query
		),
		enabled: needsFreeSuggestion,
	} );

	return (
		<DomainSearchContext.Provider value={ value }>
			{ isLoading ? <SkipSuggestion.Placeholder /> : <SkipSuggestion /> }
		</DomainSearchContext.Provider>
	);
};
