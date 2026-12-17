import { siteDatabaseMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';

interface ResetPasswordModalProps {
	siteId: number;
	onClose: () => void;
	onSuccess: () => void;
	onError: () => void;
}

export default function ResetPasswordModal( {
	siteId,
	onClose,
	onSuccess,
	onError,
}: ResetPasswordModalProps ) {
	const mutation = useMutation( siteDatabaseMutation( siteId ) );
	const [ isRestoring, setIsRestoring ] = useState( false );

	const handleRestore = () => {
		setIsRestoring( true );
		mutation.mutate( undefined, {
			onSuccess: () => {
				setIsRestoring( false );
				onSuccess();
			},
			onError: () => {
				setIsRestoring( false );
				onError();
			},
		} );
	};

	return (
		<Modal title={ __( 'Reset database password' ) } onRequestClose={ onClose }>
			<Stack direction="column" gap="xl">
				<Text>
					{ __( 'Are you sure you want to reset your database password to its default?' ) }
				</Text>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						isBusy={ isRestoring }
						onClick={ handleRestore }
					>
						{ __( 'Reset password' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
