import { Modal, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';

interface RestoreDefaultARecordsProps {
	onConfirm: () => void;
	onCancel: () => void;
	isGravatarDomain: boolean;
	isOpen: boolean;
	isBusy: boolean;
}

export default function RestoreDefaultARecords( {
	onConfirm,
	onCancel,
	isGravatarDomain,
	isOpen,
	isBusy,
}: RestoreDefaultARecordsProps ) {
	if ( ! isOpen ) {
		return null;
	}
	const targetPlatformMessage = isGravatarDomain
		? __( 'Restoring the records will point this domain to your Gravatar profile.' )
		: __( 'Restoring the records will point this domain to your WordPress.com site' );
	return (
		<Modal title={ __( 'Restore A records' ) } onRequestClose={ onCancel }>
			<Stack direction="column" gap="xl">
				<Text>{ targetPlatformMessage }</Text>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="tertiary" onClick={ onCancel }>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						isBusy={ isBusy }
						disabled={ isBusy }
						onClick={ onConfirm }
					>
						{ __( 'Restore' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
