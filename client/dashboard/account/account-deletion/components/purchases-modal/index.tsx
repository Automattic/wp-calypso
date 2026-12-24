import { Button, Modal } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { billingPurchasesRoute } from '../../../../app-dotcom/routes/me/billing/purchases/route';
import { ButtonStack } from '../../../../components/button-stack';
import RouterLinkButton from '../../../../components/router-link-button';
import { Text } from '../../../../components/text';

interface PurchasesModalProps {
	onClose: () => void;
}

export default function PurchasesModal( { onClose }: PurchasesModalProps ) {
	return (
		<Modal title={ __( 'Delete account' ) } onRequestClose={ onClose }>
			<Stack direction="column" gap="xl">
				<Text>{ __( 'You still have active purchases on your account.' ) }</Text>
				<Text>
					{ createInterpolateElement(
						__(
							'To delete your account, you‘ll need to <a>cancel any active purchases</a> before proceeding.'
						),
						{
							a: <RouterLinkButton variant="link" to={ billingPurchasesRoute.fullPath } />,
						}
					) }
				</Text>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
						{ __( 'Back' ) }
					</Button>
					<RouterLinkButton
						__next40pxDefaultSize
						variant="primary"
						to={ billingPurchasesRoute.fullPath }
					>
						{ __( 'Manage purchases' ) }
					</RouterLinkButton>
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
