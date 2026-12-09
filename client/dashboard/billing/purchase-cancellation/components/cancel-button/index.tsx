import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { DisplayVariant } from '../../../../utils/purchase';
import { useIsSplitCancelRemoveEnabled } from '../../../hooks/use-is-split-cancel-remove-enabled';
import { getButtonLabels } from '../../utils/get-confirmation-copy';
import { ATOMIC_REVERT_STEP } from '../cancel-purchase-form/steps';
import type { CancelPurchaseState } from '../../types';
import type { Purchase, AtomicTransfer } from '@automattic/api-core';

import './style.scss';

interface CancelButtonProps {
	purchase: Purchase;
	displayVariant: DisplayVariant;
	includedDomainPurchase?: Purchase;
	atomicTransfer?: AtomicTransfer;
	state: CancelPurchaseState;
	disabled?: boolean;
	isBusy?: boolean;
	onClick?: () => void;
}

export default function CancelButton( {
	purchase,
	displayVariant,
	includedDomainPurchase,
	atomicTransfer,
	state,
	disabled,
	isBusy,
	onClick,
}: CancelButtonProps ) {
	const isDomainRegistrationPurchase = purchase && purchase.is_domain_registration;
	const isSplitEnabled = useIsSplitCancelRemoveEnabled();

	// Check if we need atomic revert confirmation
	const needsAtomicRevertConfirmation = atomicTransfer?.created_at;

	const isDisabled =
		disabled ||
		( state.cancelBundledDomain && ! state.confirmCancelBundledDomain ) ||
		( state.surveyStep === ATOMIC_REVERT_STEP &&
			needsAtomicRevertConfirmation &&
			! state.atomicRevertConfirmed &&
			purchase.is_plan ) ||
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
