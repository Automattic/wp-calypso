import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useDomainSearch } from '../page/context';
import { DomainSearchTrademarkClaimsModal } from '../ui';
import { useIsCurrentMutation } from './use-is-current-mutation';
import { useSuggestion } from './use-suggestion';

/**
 * Adds a suggestion to the cart the way every domain search does: check its
 * availability first, show the trademark claims notice when the registry asks
 * for one, then add it and record the add.
 */
export const useAddSuggestionToCart = ( domainName: string ) => {
	const { cart, events, queries } = useDomainSearch();
	const suggestion = useSuggestion( domainName );
	const queryClient = useQueryClient();
	const { data: availability } = useQuery( queries.domainAvailability( domainName ) );
	const [ isTrademarkClaimModalOpen, setIsTrademarkClaimModalOpen ] = useState( false );
	const { mutationId, isCurrentMutation } = useIsCurrentMutation();

	const { mutate, isPending, error } = useMutation( {
		meta: {
			mutationId,
		},
		mutationFn: async ( { acceptedTrademarkClaim }: { acceptedTrademarkClaim: boolean } ) => {
			if ( acceptedTrademarkClaim ) {
				events.onTrademarkClaimsNoticeAccepted( suggestion );
				await cart.onAddItem( suggestion );
				return { addedToCart: true };
			}

			const availability = await queryClient.ensureQueryData(
				queries.domainAvailability( domainName )
			);

			events.onDomainAddAvailabilityPreCheck( availability, domainName, suggestion.vendor );

			if ( ! availability.trademark_claims_notice_info ) {
				await cart.onAddItem( suggestion );
				return { addedToCart: true };
			}

			events.onTrademarkClaimsNoticeShown( suggestion );
			setIsTrademarkClaimModalOpen( true );
		},
		onSuccess: ( data ) => {
			if ( data?.addedToCart ) {
				events.onAddDomainToCart(
					domainName,
					suggestion.position,
					suggestion.is_premium ?? false,
					suggestion.vendor
				);
			}
		},
		networkMode: 'always',
		retry: false,
	} );

	const trademarkClaimsModal = availability?.trademark_claims_notice_info &&
		isTrademarkClaimModalOpen && (
			<DomainSearchTrademarkClaimsModal
				domainName={ domainName }
				trademarkClaimsNoticeInfo={ availability.trademark_claims_notice_info }
				onAccept={ () => {
					setIsTrademarkClaimModalOpen( false );
					mutate( { acceptedTrademarkClaim: true } );
				} }
				onClose={ () => {
					setIsTrademarkClaimModalOpen( false );
					events.onTrademarkClaimsNoticeClosed( suggestion );
				} }
			/>
		);

	return {
		suggestion,
		availability,
		addToCart: () => {
			events.onSuggestionInteract( suggestion );
			mutate( { acceptedTrademarkClaim: false } );
		},
		retry: () => mutate( { acceptedTrademarkClaim: false } ),
		isPending,
		errorMessage: isCurrentMutation ? error?.message : undefined,
		trademarkClaimsModal,
	};
};
