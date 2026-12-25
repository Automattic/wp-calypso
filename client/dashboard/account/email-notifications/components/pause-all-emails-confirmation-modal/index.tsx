import { __ } from '@wordpress/i18n';
import ConfirmModal from '../../../../components/confirm-modal';

interface ConfirmationModalProps {
	onCancel: () => void;
	onConfirm: () => void;
	isBusy: boolean;
	isOpen: boolean;
	isLastingBlock?: boolean;
}

export const ConfirmationModal = ( {
	onCancel,
	onConfirm,
	isBusy,
	isOpen,
	isLastingBlock,
}: ConfirmationModalProps ) => {
	return (
		<ConfirmModal
			isOpen={ isOpen }
			title={ isLastingBlock ? __( 'Block all emails?' ) : __( 'Pause all emails?' ) }
			onCancel={ onCancel }
			onConfirm={ onConfirm }
			confirmButtonProps={ {
				label: isLastingBlock ? __( 'Block all emails' ) : __( 'Yes, I want to pause all emails' ),
				isBusy,
			} }
			cancelButtonText={ __( 'Cancel' ) }
			__experimentalHideHeader={ false }
			isDismissible={ false }
		>
			{ isLastingBlock
				? __(
						'No site can send you subscription emails, and no one can sign up your email address, including you, until you unblock it. You’ll still get emails about your account and your own sites.'
					)
				: __( 'You won’t get updates from your newsletters while emails are paused.' ) }
		</ConfirmModal>
	);
};
