import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { DisplayVariant } from '../../../../utils/purchase';
import CancelButton from '../cancel-button';
import ConfirmCheckbox from '../confirm-checkbox';
import KeepSubscriptionButton from '../keep-subscription-button';
import type { CancelPurchaseState } from '../../types';
import type { Purchase } from '@automattic/api-core';

interface PlanProductRevertContentProps {
	purchase: Purchase;
	displayVariant: DisplayVariant;
	includedDomainPurchase?: Purchase;
	state: CancelPurchaseState;
	isBusy?: boolean;
	onDomainConfirmationChange: ( checked: boolean ) => void;
	onCustomerConfirmedUnderstandingChange: ( checked: boolean ) => void;
	onKeepSubscriptionClick: () => void;
	onCancelClick?: () => void;
}

export default function PlanProductRevertContent( {
	purchase,
	displayVariant,
	includedDomainPurchase,
	state,
	isBusy,
	onDomainConfirmationChange,
	onCustomerConfirmedUnderstandingChange,
	onKeepSubscriptionClick,
	onCancelClick,
}: PlanProductRevertContentProps ) {
	return (
		<Stack direction="column" gap="xl">
			{ ! state.surveyShown && (
				<ConfirmCheckbox
					purchase={ purchase }
					displayVariant={ displayVariant }
					state={ state }
					onDomainConfirmationChange={ onDomainConfirmationChange }
					onCustomerConfirmedUnderstandingChange={ onCustomerConfirmedUnderstandingChange }
				/>
			) }

			<ButtonStack justify="flex-start">
				<CancelButton
					purchase={ purchase }
					displayVariant={ displayVariant }
					includedDomainPurchase={ includedDomainPurchase }
					state={ state }
					isBusy={ isBusy }
					onClick={ onCancelClick }
				/>
				<KeepSubscriptionButton
					purchase={ purchase }
					intent={ displayVariant }
					onKeepSubscriptionClick={ onKeepSubscriptionClick }
				/>
			</ButtonStack>
		</Stack>
	);
}
