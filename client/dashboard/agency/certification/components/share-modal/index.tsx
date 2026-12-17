import { Button, Modal, TextareaControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import Notice from '../../../../components/notice';

/**
 * Shows the message before it goes on the clipboard. Read-only, like the
 * code field, and still selectable.
 */
export default function CertificationShareModal( {
	message,
	hasCopyFailed,
	onCopy,
	onClose,
}: {
	message: string;
	hasCopyFailed: boolean;
	onCopy: () => void;
	onClose: () => void;
} ) {
	return (
		<Modal title={ __( 'Share with your team' ) } size="medium" onRequestClose={ onClose }>
			<Stack direction="column" gap="xl">
				{ hasCopyFailed && (
					<Notice variant="error">
						{ __( 'Couldn’t copy the message. Select it below and copy it instead.' ) }
					</Notice>
				) }
				<TextareaControl
					__nextHasNoMarginBottom
					label={ __( 'Message' ) }
					help={ __( 'Paste it into a chat or email.' ) }
					value={ message }
					onChange={ () => {} }
					readOnly
					rows={ 8 }
					style={ { resize: 'none' } }
				/>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
						{ __( 'Cancel' ) }
					</Button>
					<Button __next40pxDefaultSize variant="primary" onClick={ onCopy }>
						{ __( 'Copy message' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
