import { domainWhoisQuery, domainContactVerificationMutation } from '@automattic/api-queries';
import { useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { FormFileUpload, Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../../components/card';
import Notice from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { SectionHeader } from '../../../../../components/section-header';
import { Text } from '../../../../../components/text';
import { findRegistrantWhois } from '../../../../../utils/domain';
import { domainContactInfoRoute } from '../contact-info/route';
import { domainRoute } from '../route';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

export default function DomainContactVerificationScreen() {
	const { domainName } = domainRoute.useParams();
	const [ selectedFiles, setSelectedFiles ] = useState< FileList | null >( null );
	const { data: domainWhois } = useSuspenseQuery( domainWhoisQuery( domainName ) );
	const registrantWhoisData = findRegistrantWhois( domainWhois );
	const [ submitted, setSubmitted ] = useState( false );
	const [ error, setError ] = useState( false );
	const { mutate: domainContactVerification, isPending: isSubmitting } = useMutation(
		withSnackbar( domainContactVerificationMutation( domainName ), {
			success: __( 'Files submitted successfully.' ),
			error: __( 'Failed to submit files.' ),
		} )
	);
	const { createErrorNotice } = useDispatch( noticesStore );

	if ( ! registrantWhoisData ) {
		return null;
	}

	const handleFilesSelected = ( event: React.ChangeEvent< HTMLInputElement > ) => {
		const files = event.currentTarget.files;
		if ( ! files ) {
			setSelectedFiles( null );
			return;
		}

		if ( files.length > 3 ) {
			createErrorNotice( __( 'You can only upload up to three documents.' ), { type: 'snackbar' } );
			setSelectedFiles( null );
			return;
		}

		const oversizedFiles = [ ...files ].filter( ( file: File ) => file.size > MAX_FILE_SIZE );
		if ( oversizedFiles.length > 0 ) {
			createErrorNotice( __( 'Files must be under 5MB each.' ), { type: 'snackbar' } );
			setSelectedFiles( null );
			return;
		}

		setSelectedFiles( files );
	};

	const renderSelectedFileList = () => {
		if ( ! selectedFiles || selectedFiles.length === 0 ) {
			return <Text tone="muted">{ __( 'No selected files yet' ) }</Text>;
		}

		const fileList = [ ...selectedFiles ].map( ( file: File ) => (
			<li key={ file.name }>{ file.name }</li>
		) );
		return (
			<>
				<Text render={ <p /> }>{ __( 'Selected files:' ) }</Text>
				<ul>{ fileList }</ul>
			</>
		);
	};

	const submitFiles = () => {
		if ( ! selectedFiles || selectedFiles.length === 0 ) {
			createErrorNotice( __( 'Please select at least one file.' ), { type: 'snackbar' } );
			return;
		}

		const formData: [ string, File, string ][] = [];
		[ ...selectedFiles ].forEach( ( file: File ) => {
			formData.push( [ 'files[]', file, file.name ] );
		} );
		domainContactVerification( formData, {
			onSuccess: () => {
				setSubmitted( true );
			},
			onError: () => {
				setError( true );
			},
		} );
	};

	const renderSubmittedMessage = () => {
		return (
			<Notice variant="success">
				{ __(
					'Thank you for submitting your documents for contact verification! If your domain was suspended, it may take up to a week for it to be unsuspended. Our support team will contact you via email if further actions are needed.'
				) }
			</Notice>
		);
	};

	const renderErrorMessage = () => {
		return (
			<Notice variant="error">
				{ __(
					'An error occurred when uploading your files. Please try submitting them again. If the error persists, please contact our support team.'
				) }
			</Notice>
		);
	};

	const renderInstructions = () => {
		return (
			<>
				<Text render={ <p /> }>
					{ createInterpolateElement(
						__(
							'Please verify that the above information is correct and either <link>update</link> it or provide a photo of a document on which the above name and address are clearly visible. Some of the accepted documents are:'
						),
						{
							link: (
								<RouterLinkButton
									variant="link"
									to={ domainContactInfoRoute.fullPath }
									params={ { domainName } }
								/>
							),
						}
					) }
				</Text>
				<ul>
					<li>{ __( 'Valid drivers’ license' ) }</li>
					<li>{ __( 'Valid national ID cards (for non-UK residents)' ) }</li>
					<li>{ __( 'Utility bills (last 3 months)' ) }</li>
					<li>{ __( 'Bank statement (last 3 months)' ) }</li>
					<li>{ __( 'HMRC tax notification (last 3 months)' ) }</li>
				</ul>
				<Text>
					{ __(
						'Please upload a photo of the document on which the above name and address are clearly visible.'
					) }
				</Text>
			</>
		);
	};

	const renderContactInformation = () => {
		return (
			<>
				<Text render={ <p /> }>{ __( 'This is your current contact information:' ) }</Text>
				<Stack
					direction="column"
					gap="xs"
					style={ {
						backgroundColor:
							// eslint-disable-next-line @wordpress/no-ds-tokens -- TODO: Move to the stylesheet.
							'color-mix(in srgb, var(--wpds-color-foreground-content-neutral) 5%, var(--wpds-color-background-surface-neutral-strong))',
						padding: '16px',
					} }
				>
					<Text render={ <p /> }>
						{ registrantWhoisData.fname } { registrantWhoisData.lname }
					</Text>
					{ registrantWhoisData.org && <Text>{ registrantWhoisData.org }</Text> }
					<Text render={ <p /> }>{ registrantWhoisData.email }</Text>
					<Text render={ <p /> }>{ registrantWhoisData.sa1 }</Text>
					{ registrantWhoisData.sa2 && <Text>{ registrantWhoisData.sa2 }</Text> }
					<Text render={ <p /> }>
						{ registrantWhoisData.city }
						{ registrantWhoisData.sp && <span>, { registrantWhoisData.sp }</span> }
						<span> { registrantWhoisData.pc }</span>
					</Text>
					<Text render={ <p /> }>{ registrantWhoisData.country_code }</Text>
					<Text render={ <p /> }>{ registrantWhoisData.phone }</Text>
					{ registrantWhoisData.fax && <Text>{ registrantWhoisData.fax }</Text> }
				</Stack>
			</>
		);
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Contact verification' ) }
					description={ __(
						'Verify your domain contact information to comply with ICANN requirements.'
					) }
				/>
			}
		>
			{ submitted && renderSubmittedMessage() }
			{ error && renderErrorMessage() }
			<Card>
				<CardBody>
					<Stack direction="column" gap="md">
						<SectionHeader
							title={ __( 'Additional contact verification required for your domain' ) }
							level={ 3 }
						/>
						<Text render={ <p /> }>
							{ __(
								'Nominet, the organization that manages .uk domains, requires us to verify the contact information of your domain.'
							) }
						</Text>
						{ renderContactInformation() }
						{ renderInstructions() }
						<FormFileUpload
							accept="image/*,.pdf"
							multiple
							onChange={ handleFilesSelected }
							disabled={ isSubmitting }
							render={ ( { openFileDialog } ) => (
								<Button variant="secondary" __next40pxDefaultSize onClick={ openFileDialog }>
									{ __( 'Select files' ) }
								</Button>
							) }
						/>
						{ renderSelectedFileList() }
						<Stack gap="sm" align="center" justify="space-between">
							<Button
								variant="primary"
								__next40pxDefaultSize
								disabled={ ! selectedFiles || selectedFiles.length === 0 || isSubmitting }
								isBusy={ isSubmitting }
								onClick={ submitFiles }
							>
								{ __( 'Submit' ) }
							</Button>
						</Stack>
					</Stack>
				</CardBody>
			</Card>
			<PerformanceTrackerStop />
		</PageLayout>
	);
}
