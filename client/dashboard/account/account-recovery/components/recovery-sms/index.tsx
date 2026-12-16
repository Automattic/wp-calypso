import {
	accountRecoveryQuery,
	updateAccountRecoverySMSMutation,
	removeAccountRecoverySMSMutation,
	resendAccountRecoverySMSValidationMutation,
	validateAccountRecoverySMSCodeMutation,
	smsCountryCodesQuery,
} from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { DataForm } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import ConfirmModal from '../../../../components/confirm-modal';
import { sanitizePhoneNumber } from '../../../../components/domain-contact-details-form/contact-validation-utils';
import Notice, { NoticeActionButton } from '../../../../components/notice';
import PhoneNumberInput from '../../../../components/phone-number-input';
import { SectionHeader } from '../../../../components/section-header';
import { validatePhone } from '../../../../utils/phone-number';
import type { SecuritySMSFormData } from '../../types';
import type { Field } from '@wordpress/dataviews';

const initialFormData: SecuritySMSFormData = {
	smsNumber: {
		countryCode: '',
		phoneNumber: '',
		countryNumericCode: '',
	},
	smsCode: '',
};

export default function RecoverySMS() {
	const { recordTracksEvent } = useAnalytics();

	const { data: accountRecoveryData } = useSuspenseQuery( accountRecoveryQuery() );
	const { data: smsCountryCodes } = useSuspenseQuery( smsCountryCodesQuery() );

	const { mutate: validateSMS, isPending: isValidateSMSPending } = useMutation(
		withSnackbar( updateAccountRecoverySMSMutation(), {
			success: __( 'Recovery SMS number saved.' ),
			error: { source: 'server' },
		} )
	);
	const { mutate: removeSMS, isPending: isRemoveSMSPending } = useMutation(
		withSnackbar( removeAccountRecoverySMSMutation(), {
			success: __( 'Recovery SMS number removed.' ),
			error: { source: 'server' },
		} )
	);
	const { mutate: resendValidation, isPending: isResendValidationPending } = useMutation(
		withSnackbar( resendAccountRecoverySMSValidationMutation(), {
			success: __( 'Recovery SMS validation resent.' ),
			error: { source: 'server' },
		} )
	);
	const { mutate: validateSMSCode, isPending: isValidateSMSCodePending } = useMutation(
		withSnackbar( validateAccountRecoverySMSCodeMutation(), {
			error: { source: 'server' },
		} )
	);

	const { createErrorNotice } = useDispatch( noticesStore );

	const accountRecoveryPhone = accountRecoveryData.phone;

	const [ formData, setFormData ] = useState< SecuritySMSFormData >( {
		smsNumber: {
			phoneNumber: accountRecoveryPhone?.number || '',
			countryCode: accountRecoveryPhone?.country_code || smsCountryCodes[ 0 ].code,
			countryNumericCode:
				accountRecoveryPhone?.country_numeric_code || smsCountryCodes[ 0 ].numeric_code,
		},
		smsCode: '',
	} );
	const [ isRemoveDialogOpen, setIsRemoveDialogOpen ] = useState( false );
	const [ showResendButton, setShowResendButton ] = useState( true );
	const [ showSuccessNotice, setShowSuccessNotice ] = useState( false );

	const shouldShowValidationNotice = accountRecoveryPhone && ! accountRecoveryData.phone_validated;
	const fullPhoneNumber = `${ formData.smsNumber.countryNumericCode }${ formData.smsNumber.phoneNumber }`;

	const handleValidateSMS = () => {
		const validation = validatePhone( fullPhoneNumber );
		if ( validation.error ) {
			createErrorNotice( validation.message, {
				type: 'snackbar',
			} );
			return;
		}
		recordTracksEvent( 'calypso_dashboard_security_account_recovery_sms_validate_sms_click' );
		validateSMS( formData.smsNumber );
	};

	const handleValidateSMSCode = () => {
		recordTracksEvent( 'calypso_dashboard_security_account_recovery_sms_validate_sms_code_click' );
		validateSMSCode( formData.smsCode, {
			onSuccess: () => {
				setShowSuccessNotice( true );
			},
		} );
	};

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		if ( shouldShowValidationNotice ) {
			handleValidateSMSCode();
		} else {
			handleValidateSMS();
		}
	};

	const handleRemove = () => {
		recordTracksEvent( 'calypso_dashboard_security_account_recovery_sms_remove_sms_click' );
		removeSMS( undefined, {
			onSuccess: () => {
				setFormData( initialFormData );
			},
			onSettled: () => {
				setIsRemoveDialogOpen( false );
			},
		} );
	};

	const handleResendValidation = () => {
		recordTracksEvent( 'calypso_dashboard_security_account_recovery_sms_resend_validation_click' );
		setShowResendButton( false );
		resendValidation();
	};

	const fields: Field< SecuritySMSFormData >[] = useMemo(
		() => [
			{
				id: 'smsNumber',
				label: __( 'Phone number' ),
				type: 'text',
				Edit: ( { data, onChange } ) => {
					return (
						<PhoneNumberInput
							data={ data.smsNumber }
							onChange={ ( edits ) => {
								onChange( {
									...data,
									smsNumber: {
										...edits,
										phoneNumber: sanitizePhoneNumber( edits.phoneNumber ?? '' ),
									},
								} );
							} }
							isDisabled={ isValidateSMSPending }
						/>
					);
				},
				isVisible: () => ! shouldShowValidationNotice,
				// TODO: Add validation via isValid.custom.
				// There is currently a bug that prevents it from working.
				// For now, we're using the handleSubmit to validate the phone number.
			},
			{
				id: 'smsCode',
				label: __( 'SMS code' ),
				type: 'text',
				isVisible: () => !! shouldShowValidationNotice,
			},
		],
		[ isValidateSMSPending, shouldShowValidationNotice ]
	);

	return (
		<>
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						<SectionHeader title={ __( 'Recovery SMS number' ) } level={ 3 } />
						{ shouldShowValidationNotice && (
							<Notice
								variant="warning"
								title={ __( 'Please validate your recovery SMS number' ) }
								actions={
									showResendButton && (
										<NoticeActionButton
											variant="minimal"
											onClick={ handleResendValidation }
											disabled={ isResendValidationPending }
										>
											{ __( 'Resend code' ) }
										</NoticeActionButton>
									)
								}
							>
								{ sprintf(
									/* translators: %s: phone number */
									__( 'A validation code was sent to %s' ),
									accountRecoveryPhone.number_full
								) }
							</Notice>
						) }
						{ showSuccessNotice && (
							<Notice variant="success">{ __( 'Recovery SMS number validated' ) }</Notice>
						) }
						<form onSubmit={ handleSubmit }>
							<Stack direction="column" gap="lg">
								<DataForm< SecuritySMSFormData >
									data={ formData }
									fields={ fields }
									form={ {
										layout: { type: 'regular' as const },
										fields: fields.map( ( field ) => field.id ),
									} }
									onChange={ ( edits: Partial< SecuritySMSFormData > ) => {
										setFormData( ( data ) => ( { ...data, ...edits } ) );
									} }
								/>
								<ButtonStack justify="flex-start">
									<Button
										variant="primary"
										type="submit"
										isBusy={ isValidateSMSPending || isValidateSMSCodePending }
										disabled={
											isValidateSMSPending ||
											isValidateSMSCodePending ||
											( shouldShowValidationNotice
												? ! formData.smsCode
												: ! formData.smsNumber.phoneNumber ) ||
											( ! shouldShowValidationNotice &&
												accountRecoveryPhone?.number_full === fullPhoneNumber )
										}
									>
										{ __( 'Validate' ) }
									</Button>
									{ accountRecoveryPhone && (
										<Button
											variant="tertiary"
											onClick={ () => {
												recordTracksEvent(
													'calypso_dashboard_security_account_recovery_sms_remove_sms_dialog_open'
												);
												setIsRemoveDialogOpen( true );
											} }
											isBusy={ isRemoveSMSPending }
											disabled={ isRemoveSMSPending }
										>
											{ __( 'Remove SMS number' ) }
										</Button>
									) }
								</ButtonStack>
							</Stack>
						</form>
					</Stack>
				</CardBody>
			</Card>
			<ConfirmModal
				isOpen={ isRemoveDialogOpen }
				confirmButtonProps={ {
					label: __( 'Remove SMS number' ),
					isBusy: isRemoveSMSPending,
					disabled: isRemoveSMSPending,
				} }
				onCancel={ () => setIsRemoveDialogOpen( false ) }
				onConfirm={ handleRemove }
			>
				{ __( 'Are you sure you want to remove this SMS number?' ) }
			</ConfirmModal>
		</>
	);
}
