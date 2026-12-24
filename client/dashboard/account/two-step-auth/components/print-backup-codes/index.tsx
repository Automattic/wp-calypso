import { generateTwoStepAuthBackupCodesMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { CheckboxControl, Button, VisuallyHidden } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { page, cloudDownload, copy } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody, CardFooter } from '../../../../components/card';
import Grid from '../../../../components/grid';
import { Notice, NoticeActionButton } from '../../../../components/notice';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';
import VerifyCodeForm from '../verify-code-form';
import './style.scss';

export default function PrintBackupCodes( {
	username,
	hideVerifyBackupCodesHeader = false,
	generateOnMount,
}: {
	username?: string;
	hideVerifyBackupCodesHeader?: boolean;
	/**
	 * Generating codes invalidates the user's previous set, so only generate on mount
	 * right after the user turned on two-step authentication. Otherwise they confirm first.
	 */
	generateOnMount: boolean;
} ) {
	const { recordTracksEvent } = useAnalytics();

	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );

	const {
		mutate: generateBackupCodes,
		data: backupCodes,
		isError: isGenerateError,
		isPending: isGenerating,
	} = useMutation( generateTwoStepAuthBackupCodesMutation() );

	const isLoading = ! backupCodes;
	const codes = backupCodes?.codes ?? Array.from( { length: 10 }, () => '' );

	const [ isBackupCodesPrinted, setIsBackupCodesPrinted ] = useState( false );
	const [ verifyBackupCodes, setVerifyBackupCodes ] = useState( false );

	useEffect( () => {
		if ( generateOnMount ) {
			generateBackupCodes();
		}
	}, [ generateOnMount, generateBackupCodes ] );

	const getBackupCodeHTML = ( codes: string[] ) => {
		let html = '<html><head><title>';

		html += __( 'WordPress.com Backup Verification Codes' );
		html += '</title></head>';
		html += '<body style="font-family:sans-serif">';

		html +=
			'<div style="padding:20px; border:1px dashed black; display:inline-block; margin:20px;">';
		html +=
			'<p style="margin-top:0"><strong>' +
			__( 'WordPress.com backup verification codes' ) +
			'</strong></p>';

		html += '<table style="border-spacing:30px 5px">';
		html += '<tbody>';

		// Display codes in 2 columns, 5 rows
		for ( let row = 0; row < 5; row++ ) {
			html += '<tr>';
			html += '<td>' + ( row + 1 ) + '. <strong>' + codes[ row * 2 ] + '</strong></td>';
			if ( codes[ row * 2 + 1 ] ) {
				html += '<td>' + ( row + 6 ) + '. <strong>' + codes[ row * 2 + 1 ] + '</strong></td>';
			}
			html += '</tr>';
		}

		html += '</tbody></table>';
		html += '</div></body></html>';

		return html;
	};

	const handlePrint = () => {
		if ( ! backupCodes?.codes ) {
			return;
		}

		recordTracksEvent( 'calypso_dashboard_security_two_step_auth_print_backup_codes_print_click' );

		const popup = window.open( '', '_blank' );
		if ( popup ) {
			popup.document.documentElement.innerHTML = getBackupCodeHTML( backupCodes.codes );
			popup.print();

			// Close popup after print dialog is dismissed
			setTimeout( () => {
				popup.close();
			}, 100 );
		}
	};

	const handleDownload = () => {
		if ( ! backupCodes?.codes ) {
			return;
		}

		recordTracksEvent(
			'calypso_dashboard_security_two_step_auth_print_backup_codes_download_click'
		);

		const content = backupCodes.codes.join( '\n' );
		const blob = new Blob( [ content ], { type: 'text/plain' } );
		const url = URL.createObjectURL( blob );
		const link = document.createElement( 'a' );
		link.href = url;
		link.download = `${ username }-backup-codes.txt`;
		document.body.appendChild( link );
		link.click();
		document.body.removeChild( link );
		URL.revokeObjectURL( url );
	};

	const handleCopy = () => {
		if ( ! backupCodes?.codes ) {
			return;
		}

		recordTracksEvent( 'calypso_dashboard_security_two_step_auth_print_backup_codes_copy_click' );

		const codesText = backupCodes.codes.join( '\n' );
		try {
			navigator.clipboard.writeText( codesText );
			createSuccessNotice( __( 'Copied backup codes.' ), {
				type: 'snackbar',
			} );
		} catch ( _e ) {
			createErrorNotice( __( 'Failed to copy backup codes.' ), {
				type: 'snackbar',
			} );
		}
	};

	const onContinue = () => {
		setVerifyBackupCodes( true );
	};

	if ( verifyBackupCodes ) {
		return <VerifyBackupCodes hideHeader={ hideVerifyBackupCodesHeader } />;
	}

	if ( ! generateOnMount && ! backupCodes && ! isGenerateError ) {
		return (
			<GenerateBackupCodes
				isGenerating={ isGenerating }
				onGenerate={ () => {
					recordTracksEvent(
						'calypso_dashboard_security_two_step_auth_print_backup_codes_generate_click'
					);
					generateBackupCodes();
				} }
			/>
		);
	}

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader title={ __( 'Print or download your backup codes' ) } level={ 3 } />
					<Notice variant="warning">
						{ __(
							'Without access to the app, your phone, or a backup code, you will lose access to your account.'
						) }
					</Notice>
					{ isGenerateError && (
						<Notice
							variant="error"
							actions={
								<NoticeActionButton variant="solid" onClick={ () => generateBackupCodes() }>
									{ __( 'Try again' ) }
								</NoticeActionButton>
							}
						>
							{ __( 'Failed to generate backup codes.' ) }
						</Notice>
					) }
					{ ! isGenerateError && (
						<>
							<Card>
								<CardBody>
									{ isLoading && (
										<VisuallyHidden role="status">
											{ __( 'Generating backup codes…' ) }
										</VisuallyHidden>
									) }
									<Grid columns={ 2 } gap="md">
										{ codes.map( ( code, index ) => (
											<Text
												key={ index }
												variant="body-lg"
												className="dashboard-print-backup-codes__code"
											>
												<TextBlur isBlurred={ isLoading } length={ 8 }>
													{ code }
												</TextBlur>
											</Text>
										) ) }
									</Grid>
								</CardBody>
								<CardFooter>
									<ButtonStack justify="center">
										<Button
											variant="tertiary"
											icon={ page }
											onClick={ handlePrint }
											disabled={ isLoading }
											accessibleWhenDisabled
										>
											{ __( 'Print' ) }
										</Button>
										<Button
											variant="tertiary"
											icon={ cloudDownload }
											onClick={ handleDownload }
											disabled={ isLoading }
											accessibleWhenDisabled
										>
											{ __( 'Download' ) }
										</Button>
										<Button
											variant="tertiary"
											icon={ copy }
											onClick={ handleCopy }
											disabled={ isLoading }
											accessibleWhenDisabled
										>
											{ __( 'Copy' ) }
										</Button>
									</ButtonStack>
								</CardFooter>
							</Card>
							<CheckboxControl
								__nextHasNoMarginBottom
								checked={ isBackupCodesPrinted }
								onChange={ setIsBackupCodesPrinted }
								disabled={ isLoading }
								label={ __( 'I have printed or saved these codes' ) }
							/>
							<ButtonStack justify="flex-start">
								<Button
									variant="primary"
									onClick={ onContinue }
									disabled={ ! isBackupCodesPrinted }
								>
									{ __( 'Continue' ) }
								</Button>
							</ButtonStack>
						</>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}

function GenerateBackupCodes( {
	isGenerating,
	onGenerate,
}: {
	isGenerating: boolean;
	onGenerate: () => void;
} ) {
	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader title={ __( 'Generate new backup codes' ) } level={ 3 } />
					<Notice variant="warning">
						{ __(
							'When you generate new backup codes, you must print or download the new codes. Your previous codes will no longer work.'
						) }
					</Notice>
					<ButtonStack justify="flex-start">
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ onGenerate }
							isBusy={ isGenerating }
							disabled={ isGenerating }
							accessibleWhenDisabled
						>
							{ __( 'Generate new codes' ) }
						</Button>
					</ButtonStack>
				</Stack>
			</CardBody>
		</Card>
	);
}

function VerifyBackupCodes( { hideHeader = false }: { hideHeader?: boolean } ) {
	const router = useRouter();

	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					{ ! hideHeader && (
						<SectionHeader title={ __( 'Verify your backup codes' ) } level={ 3 } />
					) }
					<VerifyCodeForm
						showCancelButton={ false }
						primaryButtonText={ __( 'Verify' ) }
						customField={ { label: __( 'Type a backup code to verify' ), placeholder: '12345678' } }
						actionType="create-backup-receipt"
						onSuccess={ () => {
							createSuccessNotice( __( 'Backup codes verified.' ), {
								type: 'snackbar',
							} );
							router.navigate( { to: '/me/security/two-step-auth' } );
						} }
						onError={ () => {
							createErrorNotice( __( 'Failed to verify backup codes.' ), {
								type: 'snackbar',
							} );
						} }
						infoNoticeText={
							hideHeader
								? __( 'New backup codes have been generated, but need to be verified.' )
								: undefined
						}
					/>
				</Stack>
			</CardBody>
		</Card>
	);
}
