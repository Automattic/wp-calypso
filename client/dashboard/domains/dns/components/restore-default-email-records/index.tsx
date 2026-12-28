import { Modal, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';

interface RestoreDefaultEmailRecordsProps {
	onConfirm: () => void;
	onCancel: () => void;
	isOpen: boolean;
	isBusy: boolean;
}

export default function RestoreDefaultEmailRecords( {
	onConfirm,
	onCancel,
	isOpen,
	isBusy,
}: RestoreDefaultEmailRecordsProps ) {
	if ( ! isOpen ) {
		return null;
	}
	return (
		<Modal title={ __( 'Restore email records' ) } onRequestClose={ onCancel }>
			<Stack direction="column" gap="xl">
				<Text>
					{ __( 'This will restore SPF, DKIM and DMARC records to their default configurations.' ) }
				</Text>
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
