import { purchaseQuery } from '@automattic/api-queries';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import { isWpComProductRenewal } from '@automattic/wpcom-checkout';
import styled from '@emotion/styled';
import { useQueries } from '@tanstack/react-query';
import { CheckboxControl } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useCheckoutCartKey, useIsGiftCheckout } from '../hooks/use-checkout-host';
import type { Purchase } from '@automattic/api-core';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

// The help text matches the secure payment line under the Pay button.
const CheckboxWrapper = styled.div`
	margin: 16px 0;

	.components-checkbox-control__label {
		font-size: 14px;
	}

	.components-base-control__help {
		margin-top: 4px;
		font-size: 13px;
		color: ${ ( props ) => props.theme.colors.textColorLight };
	}
`;

/**
 * Lets the customer choose whether manually renewing subscriptions that have
 * auto-renew off turns it back on. One choice covers the whole cart, since a
 * plan and the domain renewed with it rarely want different answers. The
 * server reads the choice from each cart item's
 * `manual_renewal_enable_auto_renew` extra, and treats a missing value as "on".
 *
 * It renders outside the payment method step, which is usually collapsed for a
 * renewal paid with a stored card: above the Pay button in the sidebar on large
 * screens, where the cart reloading it causes moves it least, and above the
 * terms otherwise.
 */
export function ManualRenewalAutoRenewCheckbox() {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const isGiftCheckout = useIsGiftCheckout();
	const hasEnTranslation = useHasEnTranslation();
	const { responseCart, replaceProductInCart, isPendingUpdate } = useShoppingCart( cartKey );
	// Without the checkbox, the server keeps turning auto-renew back on as it did
	// before, so it can wait for its strings to be translated. That includes the
	// notice the pending page shows after a renewal that leaves auto-renew off.
	const isTranslated = [
		'Turn on auto-renew',
		'We will attempt to renew it automatically before it expires.',
		'Success! You renewed %(productName)s. {{a}}Learn more about renewals{{/a}}',
	].every( ( text ) => hasEnTranslation( text ) );
	// A gift renews someone else's subscription, so its auto-renew is not ours to change.
	const renewals =
		isGiftCheckout || ! isTranslated
			? []
			: responseCart.products.filter(
					( product ) => isWpComProductRenewal( product ) && Number( product.subscription_id ) > 0
				);
	const canReenableAutoRenew = useQueries( {
		queries: renewals.map( ( product ) => ( {
			...purchaseQuery( Number( product.subscription_id ) ),
			select: ( purchase: Purchase ) => purchase.can_reenable_auto_renewal,
		} ) ),
	} );
	// The server leaves auto-renew off for a renewal that sends a choice, so a
	// choice must only be sent for a purchase that can turn auto-renew back on.
	const eligible = renewals.filter( ( _product, index ) => canReenableAutoRenew[ index ]?.data );
	// The cart only shows a new choice once the server has saved it, so the box
	// shows what was clicked until then.
	const [ pendingChoice, setPendingChoice ] = useState< boolean | null >( null );
	const isChecked =
		pendingChoice ??
		eligible.every( ( product ) => product.extra?.manual_renewal_enable_auto_renew !== false );

	const setChoice = ( products: ResponseCartProduct[], enableAutoRenew: boolean ) =>
		// Changes made in the same tick are sent to the server as one cart update.
		Promise.all(
			products.map( ( product ) =>
				replaceProductInCart( product.uuid, {
					extra: { ...product.extra, manual_renewal_enable_auto_renew: enableAutoRenew },
				} )
			)
		).catch( () => {
			// Nothing needs to be done here. CartMessages will display the error to the user.
		} );

	// Send the current choice explicitly for each eligible item, so the server
	// records a choice the customer saw. Products change identity on every cart
	// update, so each item is written only once.
	const sentDefaultForUuids = useRef( new Set< string >() );
	const withoutChoice = eligible.filter(
		( product ) =>
			product.extra?.manual_renewal_enable_auto_renew === undefined &&
			! sentDefaultForUuids.current.has( product.uuid )
	);
	useEffect( () => {
		if ( withoutChoice.length === 0 ) {
			return;
		}
		withoutChoice.forEach( ( product ) => sentDefaultForUuids.current.add( product.uuid ) );
		setChoice( withoutChoice, isChecked );
	} );

	if ( eligible.length === 0 ) {
		return null;
	}

	return (
		<CheckboxWrapper className="manual-renewal-auto-renew-checkbox">
			<CheckboxControl
				checked={ isChecked }
				disabled={ isPendingUpdate }
				label={ translate( 'Turn on auto-renew' ) }
				help={ translate(
					'We will attempt to renew it automatically before it expires.',
					'We will attempt to renew them automatically before they expire.',
					{ count: eligible.length }
				) }
				onChange={ ( enableAutoRenew ) => {
					recordTracksEvent( 'calypso_checkout_manual_renewal_auto_renew_toggle', {
						product_slugs: eligible.map( ( product ) => product.product_slug ).join( ',' ),
						enable_auto_renew: enableAutoRenew,
					} );
					setPendingChoice( enableAutoRenew );
					setChoice( eligible, enableAutoRenew ).finally( () => setPendingChoice( null ) );
				} }
			/>
		</CheckboxWrapper>
	);
}
