import { isDomainMoveInternal } from '@automattic/calypso-products';
import { useIsMutating } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { arrowRight, envelope, plus } from '@wordpress/icons';
import { useAddSuggestionToCart } from '../../hooks/use-add-suggestion-to-cart';
import { useDomainSearch } from '../../page/context';
import {
	DomainSuggestionContinueCTA,
	DomainSuggestionErrorCTA,
	DomainSuggestionPrimaryCTA,
} from '../../ui';

export interface DomainSuggestionCTAProps {
	domainName: string;
}

export const DomainSuggestionCTA = ( { domainName }: DomainSuggestionCTAProps ) => {
	const { cart, config, events } = useDomainSearch();
	const {
		suggestion,
		availability,
		addToCart,
		retry,
		isPending,
		errorMessage,
		trademarkClaimsModal,
	} = useAddSuggestionToCart( domainName );

	const isMutating = !! useIsMutating();

	if ( availability?.is_price_limit_exceeded ) {
		return (
			<DomainSuggestionPrimaryCTA
				href="https://wordpress.com/help/contact"
				label={ __( 'Interested in this domain? Contact support' ) }
				icon={ envelope }
			>
				{ __( 'Contact support' ) }
			</DomainSuggestionPrimaryCTA>
		);
	}

	const isDomainOnCart = cart.hasItem( domainName );

	if ( isDomainOnCart ) {
		return <DomainSuggestionContinueCTA disabled={ isMutating } onClick={ events.onContinue } />;
	}

	// Moving a domain the user already owns is a choice rather than a purchase.
	const isDomainMove = isDomainMoveInternal( suggestion );

	let selectIcon;
	let selectLabel;

	if ( config.showSelectCta ) {
		selectIcon = plus;
		selectLabel = __( 'Select' );
	} else if ( isDomainMove ) {
		selectIcon = arrowRight;
		selectLabel = __( 'Move' );
	}

	if ( errorMessage ) {
		return (
			<DomainSuggestionErrorCTA
				errorMessage={ errorMessage }
				callback={ retry }
				label={ selectLabel }
			/>
		);
	}

	return (
		<>
			<DomainSuggestionPrimaryCTA
				disabled={ isMutating }
				isBusy={ isPending }
				onClick={ addToCart }
				icon={ selectIcon }
				label={ selectLabel }
			>
				{ selectLabel }
			</DomainSuggestionPrimaryCTA>
			{ trademarkClaimsModal }
		</>
	);
};
