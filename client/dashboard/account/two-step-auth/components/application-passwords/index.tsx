import {
	twoStepAuthApplicationPasswordsQuery,
	deleteTwoStepAuthApplicationPasswordMutation,
} from '@automattic/api-queries';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useIntlLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../../components/action-list';
import ConfirmModal from '../../../../components/confirm-modal';
import { SectionHeader } from '../../../../components/section-header';
import RegisterApplicationPassword from '../register-application-password';
import type { TwoStepAuthApplicationPassword } from '@automattic/api-core';

const ApplicationPasswordsList = ( {
	item,
	onRemove,
}: {
	item: TwoStepAuthApplicationPassword;
	onRemove: () => void;
} ) => {
	const locale = useIntlLocale();

	const { recordTracksEvent } = useAnalytics();

	const date = new Date( item.generated );
	const formattedDate =
		date.toLocaleDateString( locale, {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
		} ) +
		' ' +
		date.toLocaleTimeString( locale, {
			hour: '2-digit',
			minute: '2-digit',
			hour12: false,
		} );

	return (
		<ActionList.ActionItem
			title={ item.name }
			description={ sprintf(
				/* translators: %s is the date of the generated password */
				__( 'Generated on %s' ),
				formattedDate
			) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					isDestructive
					onClick={ () => {
						recordTracksEvent(
							'calypso_dashboard_security_application_passwords_remove_password_dialog_open'
						);
						onRemove();
					} }
				>
					{ __( 'Remove' ) }
				</Button>
			}
		/>
	);
};

export default function ApplicationPasswords() {
	const { recordTracksEvent } = useAnalytics();

	const [ isAddApplicationPasswordModalOpen, setIsAddApplicationPasswordModalOpen ] =
		useState( false );

	const [ selectedKeyToRemove, setSelectedKeyToRemove ] =
		useState< TwoStepAuthApplicationPassword | null >( null );

	const { data: applicationPasswords } = useQuery( twoStepAuthApplicationPasswordsQuery() );

	const { mutate: deleteApplicationPassword, isPending: isDeletingApplicationPassword } =
		useMutation(
			withSnackbar( deleteTwoStepAuthApplicationPasswordMutation(), {
				success: ( _data, passwordId ) => {
					const password = applicationPasswords?.find( ( { ID } ) => ID === passwordId );
					return (
						password &&
						/* translators: %s is the application name */
						sprintf( __( 'Application password "%s" removed.' ), password.name )
					);
				},
				error: __( 'Failed to remove application password.' ),
			} )
		);

	const handleRemove = () => {
		if ( selectedKeyToRemove ) {
			recordTracksEvent( 'calypso_dashboard_security_application_passwords_remove_password_click' );
			deleteApplicationPassword( selectedKeyToRemove.ID, {
				onSettled: () => {
					setSelectedKeyToRemove( null );
				},
			} );
		}
	};

	return (
		<>
			<ActionList>
				<Stack direction="column" gap="lg" style={ { paddingBlock: '16px' } }>
					<Stack gap="sm" align="flex-start" justify="space-between">
						<SectionHeader
							level={ 3 }
							title={ __( 'Application passwords' ) }
							description={ __(
								'Create a password for each third-party app connected to your WordPress.com account.'
							) }
						/>
						<Stack direction="column" gap="sm" style={ { flexShrink: 0 } }>
							<Button
								variant="secondary"
								size="compact"
								onClick={ () => {
									setIsAddApplicationPasswordModalOpen( true );
									recordTracksEvent(
										'calypso_dashboard_security_application_passwords_add_password_modal_open'
									);
								} }
							>
								{ __( 'Add application password' ) }
							</Button>
						</Stack>
					</Stack>
				</Stack>
				{ applicationPasswords?.map( ( item ) => (
					<ApplicationPasswordsList
						key={ item.ID }
						item={ item }
						onRemove={ () => setSelectedKeyToRemove( item ) }
					/>
				) ) }
			</ActionList>
			{ isAddApplicationPasswordModalOpen && (
				<RegisterApplicationPassword
					onClose={ () => setIsAddApplicationPasswordModalOpen( false ) }
				/>
			) }
			<ConfirmModal
				isOpen={ !! selectedKeyToRemove }
				confirmButtonProps={ {
					label: __( 'Remove application password' ),
					isBusy: isDeletingApplicationPassword,
					disabled: isDeletingApplicationPassword,
				} }
				onCancel={ () => setSelectedKeyToRemove( null ) }
				onConfirm={ handleRemove }
			>
				{ __( 'Are you sure you want to remove this application password?' ) }
			</ConfirmModal>
		</>
	);
}
