import { useSuggestionPrice } from '../../hooks/use-suggestion-price';
import { DomainSuggestionPrice as DomainSuggestionPriceComponent } from '../../ui';

export interface DomainSuggestionPriceProps {
	domainName: string;
}

export const DomainSuggestionPrice = ( { domainName }: DomainSuggestionPriceProps ) => {
	const price = useSuggestionPrice( domainName );

	if ( ! price ) {
		return null;
	}

	return <DomainSuggestionPriceComponent { ...price } />;
};
