import { Modal, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';

interface RestoreDefaultCnameRecordProps {
	onConfirm: () => void;
	onCancel: () => void;
	isOpen: boolean;
	isBusy: boolean;
}

export default function RestoreDefaultCnameRecord( {
	onConfirm,
	onCancel,
	isOpen,
	isBusy,
}: RestoreDefaultCnameRecordProps ) {
	if ( ! isOpen ) {
		return null;
	}
	return (
		<Modal title={ __( 'Restore CNAME record' ) } onRequestClose={ onCancel }>
			<Stack direction="column" gap="xl">
				<Text>{ __( 'In case a www CNAME record already exists, it will be deleted.' ) }</Text>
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
