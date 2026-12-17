import { Modal, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useRef, type ComponentProps } from 'react';
import { Text } from '../../components/text';
import { ButtonStack } from '../button-stack';

interface ConfirmModalProps {
	__experimentalHideHeader?: boolean;
	title?: string;
	size?: 'small' | 'medium' | 'large';
	cancelButtonText?: string;
	confirmButtonProps: ComponentProps< typeof Button >;
	children: React.ReactNode;
	isOpen: boolean;
	isDismissible?: boolean;
	onCancel: () => void;
	onConfirm?: () => void;
}

export default function ConfirmModal( {
	__experimentalHideHeader = true,
	title,
	size = 'small',
	cancelButtonText,
	confirmButtonProps,
	children,
	isOpen,
	isDismissible = true,
	onCancel,
	onConfirm,
}: ConfirmModalProps ) {
	const cancelButtonRef = useRef( undefined );
	const confirmButtonRef = useRef( undefined );

	const handleOnConfirm = () => {
		onConfirm?.();
	};

	if ( ! isOpen ) {
		return null;
	}

	const closeButtonLabel = cancelButtonText ?? __( 'Cancel' );

	const handleEnter = ( event: React.KeyboardEvent< HTMLDivElement > ) => {
		// Avoid triggering the 'confirm' action when a button is focused,
		// as this can cause a wrong action to be performed.
		const isConfirmOrCancelButton =
			event.target === cancelButtonRef.current || event.target === confirmButtonRef.current;

		if ( ! isConfirmOrCancelButton && event.key === 'Enter' ) {
			onConfirm?.();
		}
	};

	return (
		<Modal
			__experimentalHideHeader={ __experimentalHideHeader }
			title={ title }
			size={ size }
			closeButtonLabel={ closeButtonLabel }
			isDismissible={ isDismissible }
			onKeyDown={ handleEnter }
			onRequestClose={ onCancel }
		>
			<Stack direction="column" gap="2xl">
				<Text>{ children }</Text>
				<ButtonStack justify="flex-end">
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ onCancel }
						ref={ cancelButtonRef }
						disabled={ confirmButtonProps?.isBusy }
					>
						{ closeButtonLabel }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						onClick={ handleOnConfirm }
						isBusy={ confirmButtonProps?.isBusy }
						disabled={ confirmButtonProps?.disabled }
						isDestructive={ confirmButtonProps?.isDestructive }
						ref={ confirmButtonRef }
					>
						{ confirmButtonProps.label }
					</Button>
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
