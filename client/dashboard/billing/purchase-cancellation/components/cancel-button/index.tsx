import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { DisplayVariant } from '../../../../utils/purchase';
import { useIsSplitCancelRemoveEnabled } from '../../../hooks/use-is-split-cancel-remove-enabled';
import { getButtonLabels } from '../../utils/get-confirmation-copy';
import type { CancelPurchaseState } from '../../types';
import type { Purchase } from '@automattic/api-core';

import './style.scss';

interface CancelButtonProps {
	purchase: Purchase;
	displayVariant: DisplayVariant;
	includedDomainPurchase?: Purchase;
	state: CancelPurchaseState;
	disabled?: boolean;
	isBusy?: boolean;
	onClick?: () => void;
}

export default function CancelButton( {
	purchase,
	displayVariant,
	includedDomainPurchase,
	state,
	disabled,
	isBusy,
	onClick,
}: CancelButtonProps ) {
	const isDomainRegistrationPurchase = purchase && purchase.is_domain_registration;
	const isSplitEnabled = useIsSplitCancelRemoveEnabled();

	const isDisabled =
		disabled ||
		( state.cancelBundledDomain && ! state.confirmCancelBundledDomain ) ||
		( ! isSplitEnabled && isDomainRegistrationPurchase && ! state.domainConfirmationConfirmed ) ||
		( ! state.showDomainOptionsStep && ! state.customerConfirmedUnderstanding );

	const cancelButtonText = includedDomainPurchase
		? __( 'Continue with cancellation' )
		: getButtonLabels( {
				purchase,
				intent: displayVariant,
			} ).primary;

	return (
		<Button
			className="cancel-purchase__cancel-button"
			disabled={ isDisabled }
			isBusy={ isBusy ?? state.isLoading ?? false }
			onClick={ onClick }
			isDestructive
			variant="primary"
		>
			{ cancelButtonText }
		</Button>
	);
}
