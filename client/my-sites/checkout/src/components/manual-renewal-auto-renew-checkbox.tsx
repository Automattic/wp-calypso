import { purchaseQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { CheckboxControl } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

export type OnChangeManualRenewalAutoRenew = (
	product: ResponseCartProduct,
	enableAutoRenew: boolean
) => void;

/**
 * Lets the customer choose whether a manual renewal turns auto-renew back on
 * for a subscription that has it off. The server reads the choice from the cart
 * item's `manual_renewal_enable_auto_renew` extra, and treats a missing value
 * as "on".
 */
export function ManualRenewalAutoRenewCheckbox( {
	product,
	isDisabled,
	onChange,
}: {
	product: ResponseCartProduct;
	isDisabled: boolean;
	onChange: OnChangeManualRenewalAutoRenew;
} ) {
	const translate = useTranslate();
	const purchaseId = Number( product.subscription_id );
	const { data: canReenableAutoRenew } = useQuery( {
		...purchaseQuery( purchaseId ),
		enabled: purchaseId > 0,
		select: ( purchase ) => purchase.can_reenable_auto_renewal,
	} );
	const choice = product.extra?.manual_renewal_enable_auto_renew;

	// Send the default explicitly, so the server records a choice the customer saw.
	// The product changes identity on every cart update, so write it only once.
	const sentDefaultForUuid = useRef< string | null >( null );
	useEffect( () => {
		if ( ! canReenableAutoRenew || choice !== undefined ) {
			return;
		}
		if ( sentDefaultForUuid.current === product.uuid ) {
			return;
		}
		sentDefaultForUuid.current = product.uuid;
		onChange( product, true );
	}, [ canReenableAutoRenew, choice, onChange, product ] );

	if ( ! canReenableAutoRenew ) {
		return null;
	}

	return (
		<CheckboxControl
			className="manual-renewal-auto-renew-checkbox"
			checked={ choice ?? true }
			disabled={ isDisabled }
			label={ translate( 'Turn on auto-renew' ) }
			help={ translate( 'We will attempt to renew it automatically before it expires.' ) }
			onChange={ ( enableAutoRenew ) => {
				recordTracksEvent( 'calypso_checkout_manual_renewal_auto_renew_toggle', {
					product_slug: product.product_slug,
					enable_auto_renew: enableAutoRenew,
				} );
				onChange( product, enableAutoRenew );
			} }
		/>
	);
}
