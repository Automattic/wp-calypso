import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';

interface AgencyDevelopmentSiteLaunchModalProps {
	isLaunching: boolean;
	onClose: () => void;
	onLaunch: () => void;
}

export default function AgencyDevelopmentSiteLaunchModal( {
	isLaunching,
	onClose,
	onLaunch,
}: AgencyDevelopmentSiteLaunchModalProps ) {
	return (
		<Modal title={ __( 'You’re about to launch this website' ) } onRequestClose={ onClose }>
			<Stack direction="column" gap="xl">
				<Text render={ <p /> }>
					{ __( 'After launch, we’ll bill your agency in the next billing cycle.' ) }
				</Text>
				<ButtonStack justify="flex-end">
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						disabled={ isLaunching }
						onClick={ onClose }
					>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						isBusy={ isLaunching }
						onClick={ onLaunch }
					>
						{ __( 'Launch site' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
