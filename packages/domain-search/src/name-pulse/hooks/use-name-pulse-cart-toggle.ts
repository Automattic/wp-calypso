import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useI18n } from '@wordpress/react-i18n';
import { useState } from 'react';
import { convertAvailabilityToSuggestion } from '../../helpers/convert-availability-to-suggestion';
import { useDomainSearch } from '../../page/context';
import {
	getNamePulsePriceRule,
	getNamePulseTracksVendor,
	isNamePulseAvailable,
	toNamePulseRealtimeVerdict,
	toNamePulseTracksSuggestion,
} from '../helpers';
import { setNamePulseVerdict } from './use-name-pulse-verdicts';
import type { NamePulseRenderReport } from './use-name-pulse-result-set';
import type { NamePulseDomainResult } from '../helpers/types';
import type { DomainAvailability, PolicyNotice } from '@automattic/api-core';

export interface NamePulsePolicyNotice {
	title: string;
	message: string;
}

/**
 * Adds a name to the cart, or removes it when it is already there. The row and
 * the exact-match card share it, so both run the same real-time check first,
 * and both confirm the TLD's special requirements before adding.
 */
export const useNamePulseCartToggle = (
	result: Parameters< typeof toNamePulseTracksSuggestion >[ 0 ] &
		Pick< NamePulseDomainResult, 'is_price_limit_exceeded' >,
	position: number,
	// Read when an event is sent, as the render is reported after this hook runs.
	getRendered: () => NamePulseRenderReport | undefined,
	policyNotices: PolicyNotice[] = []
) => {
	const domainName = result.domain_name;
	const { __ } = useI18n();
	const { cart, events, queries, config } = useDomainSearch();
	const queryClient = useQueryClient();
	const [ trademarkClaimsNoticeInfo, setTrademarkClaimsNoticeInfo ] =
		useState< DomainAvailability[ 'trademark_claims_notice_info' ] >();
	const [ isPolicyNoticeOpen, setIsPolicyNoticeOpen ] = useState( false );
	// Held from the moment the dialog opens: the real-time check that runs on
	// confirming can update the name's notices while the dialog is still showing.
	const [ policyNotice, setPolicyNotice ] = useState< NamePulsePolicyNotice >();
	const [ isRestrictedNoticeOpen, setIsRestrictedNoticeOpen ] = useState( false );

	const inCart = cart.hasItem( domainName );
	const tracksVendor = getNamePulseTracksVendor( result.source );
	const getRenderedPosition = () => getRendered()?.position ?? position;
	const priceRule = getNamePulsePriceRule( result, config.priceRules );
	const getTracksSuggestion = () =>
		toNamePulseTracksSuggestion( result, getRenderedPosition(), priceRule );

	const {
		mutate: toggleCart,
		isPending,
		error,
	} = useMutation( {
		mutationFn: async ( { acceptedTrademarkClaim }: { acceptedTrademarkClaim: boolean } ) => {
			if ( inCart ) {
				const item = cart.items.find( ( i ) => `${ i.domain }.${ i.tld }` === domainName );
				if ( item ) {
					await cart.onRemoveItem( item.uuid );
					events.onNamePulseTracksEvent( 'remove_button_click', {
						domain_name: domainName,
						remove_source: 'row',
						result_group: getRendered()?.group,
						position: getRenderedPosition(),
						root_vendor: tracksVendor,
					} );
				}
				return { addedToCart: false };
			}

			// Bulk results are zone-file based and approximate; the real-time check runs
			// before anything reaches the cart, and every row listing the name reads it.
			const availability = await queryClient.ensureQueryData(
				queries.domainAvailability( domainName )
			);
			const suggestion = convertAvailabilityToSuggestion( availability );

			events.onDomainAddAvailabilityPreCheck( availability, domainName, tracksVendor );
			setNamePulseVerdict( queryClient, domainName, {
				...toNamePulseRealtimeVerdict( availability ),
				is_cart_check: true,
			} );

			if ( ! isNamePulseAvailable( availability ) ) {
				throw new Error( __( 'Sorry, this domain is no longer available.' ) );
			}

			// Bought through support rather than online, as on the classic page.
			if ( availability.is_price_limit_exceeded ) {
				return { addedToCart: false, isRestricted: true };
			}

			if ( availability.trademark_claims_notice_info && ! acceptedTrademarkClaim ) {
				events.onTrademarkClaimsNoticeShown( {
					...suggestion,
					vendor: tracksVendor,
					position: getRenderedPosition(),
					price_rule: priceRule,
				} );
				setTrademarkClaimsNoticeInfo( availability.trademark_claims_notice_info );
				return { addedToCart: false };
			}

			await cart.onAddItem( suggestion );
			return { addedToCart: true, suggestion };
		},
		onSuccess: ( data ) => {
			if ( data.isRestricted ) {
				setIsRestrictedNoticeOpen( true );
			}

			if ( data.addedToCart && data.suggestion ) {
				const rendered = getRendered();

				// Only a rendered card has a railcar to match.
				if ( rendered ) {
					events.onSuggestionInteract( getTracksSuggestion(), rendered.railcar );
				}

				events.onAddDomainToCart(
					domainName,
					getRenderedPosition(),
					data.suggestion.is_premium ?? false,
					tracksVendor
				);
			}
		},
		networkMode: 'always',
		retry: false,
	} );

	return {
		inCart,
		isPending,
		error,
		toggleCart: () => {
			// Already checked and found restricted: nothing to add, so only explain why.
			if ( result.is_price_limit_exceeded ) {
				setIsRestrictedNoticeOpen( true );
				return;
			}
			if ( inCart || policyNotices.length === 0 ) {
				toggleCart( { acceptedTrademarkClaim: false } );
				return;
			}
			setPolicyNotice( {
				title: policyNotices[ 0 ].label,
				message: policyNotices.map( ( notice ) => notice.message ).join( ' ' ),
			} );
			setIsPolicyNoticeOpen( true );
		},
		policyNotice,
		isPolicyNoticeOpen,
		confirmPolicyNotice: () =>
			toggleCart(
				{ acceptedTrademarkClaim: false },
				{ onSettled: () => setIsPolicyNoticeOpen( false ) }
			),
		closePolicyNotice: () => ! isPending && setIsPolicyNoticeOpen( false ),
		isRestrictedNoticeOpen,
		closeRestrictedNotice: () => setIsRestrictedNoticeOpen( false ),
		trademarkClaimsNoticeInfo,
		acceptTrademarkClaim: () => {
			events.onTrademarkClaimsNoticeAccepted( getTracksSuggestion() );
			setTrademarkClaimsNoticeInfo( undefined );
			toggleCart( { acceptedTrademarkClaim: true } );
		},
		closeTrademarkClaims: () => {
			events.onTrademarkClaimsNoticeClosed( getTracksSuggestion() );
			setTrademarkClaimsNoticeInfo( undefined );
		},
	};
};
