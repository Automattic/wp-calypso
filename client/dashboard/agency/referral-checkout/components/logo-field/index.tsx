import { Button, DropZone, FormFileUpload } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon, upload } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { Text } from '../../../../components/text';
import { LOGO_ACCEPT, validateLogoFile } from '../../../utils/logo-file';
import { getReferralLogoOption } from '../../utils';
import type { ReferralLogo } from '../../utils';

interface ReferralLogoFieldProps {
	value: ReferralLogo;
	onChange: ( logo: ReferralLogo ) => void;
	profileLogoUrl: string | null;
	lastReferralLogoUrl: string | null;
}

/**
 * One field for the logo the referral email carries: a drop area with nothing
 * chosen, or the chosen logo in a frame with the other choices beside it.
 */
export default function ReferralLogoField( {
	value,
	onChange,
	profileLogoUrl,
	lastReferralLogoUrl,
}: ReferralLogoFieldProps ) {
	const { recordTracksEvent } = useAnalytics();
	const [ error, setError ] = useState< string | null >( null );

	// The preview of a picked file is an object URL, released when it goes away.
	useEffect( () => {
		if ( value.type !== 'file' ) {
			return;
		}
		const { previewUrl } = value;
		return () => URL.revokeObjectURL( previewUrl );
	}, [ value ] );

	const choose = ( logo: ReferralLogo ) => {
		recordTracksEvent( 'calypso_a4a_client_referral_logo_option_click', {
			option: getReferralLogoOption( logo ),
		} );
		setError( null );
		onChange( logo );
	};

	const pickFile = async ( file?: File ) => {
		if ( ! file ) {
			return;
		}
		const validationError = await validateLogoFile( file );
		setError( validationError );
		if ( validationError ) {
			return;
		}
		recordTracksEvent( 'calypso_a4a_client_referral_logo_file_select' );
		onChange( { type: 'file', file, previewUrl: URL.createObjectURL( file ) } );
	};

	// The upload component wraps its render in a block, so it goes around the
	// whole sentence and the link stays inline with the text.
	const withFilePicker = ( render: ( openFileDialog: () => void ) => React.ReactNode ) => (
		<FormFileUpload
			accept={ LOGO_ACCEPT }
			onChange={ ( event ) => {
				pickFile( event.currentTarget.files?.[ 0 ] );
				// Allow picking the same file again after a failed check.
				event.currentTarget.value = '';
			} }
			render={ ( { openFileDialog } ) => render( openFileDialog ) }
		/>
	);

	const otherChoices = (
		<>
			{ value.type !== 'profile' && profileLogoUrl && (
				<Button variant="link" onClick={ () => choose( { type: 'profile', url: profileLogoUrl } ) }>
					{ __( 'Use profile logo' ) }
				</Button>
			) }
			{ value.type !== 'last' && lastReferralLogoUrl && (
				<Button
					variant="link"
					onClick={ () => choose( { type: 'last', url: lastReferralLogoUrl } ) }
				>
					{ __( 'Use last referral logo' ) }
				</Button>
			) }
		</>
	);

	const getLabel = () => {
		switch ( value.type ) {
			case 'profile':
				return __( 'Profile logo' );
			case 'last':
				return __( 'Last referral logo' );
			case 'file':
				return value.file.name;
			default:
				return '';
		}
	};

	return (
		<Stack direction="column" gap="sm" className="referral-checkout__logo-field">
			<Text as="label" weight={ 600 } size={ 11 } upperCase>
				{ __( 'Your logo (optional)' ) }
			</Text>
			{ value.type === 'none' ? (
				<>
					<div className="referral-checkout__logo-drop-area">
						<DropZone
							label={ __( 'Drop to upload' ) }
							onFilesDrop={ ( files ) => pickFile( files[ 0 ] ) }
						/>
						<Stack direction="column" gap="xs" align="center" justify="center">
							<Icon icon={ upload } />
							{ withFilePicker( ( openFileDialog ) => (
								<Text>
									{ createInterpolateElement(
										__( 'Drop your logo here or <select>select a file</select>' ),
										{
											select: (
												<Button variant="link" onClick={ openFileDialog }>
													{ __( 'select a file' ) }
												</Button>
											),
										}
									) }
								</Text>
							) ) }
							<Text variant="muted" size={ 12 }>
								{ __( 'Upload your logo sized at 800px by 320px. JPG or PNG. Max 10 MB.' ) }
							</Text>
						</Stack>
					</div>
					<Stack gap="lg" align="center" justify="flex-start">
						{ otherChoices }
					</Stack>
				</>
			) : (
				<Stack gap="xl" align="center" justify="flex-start">
					<div className="referral-checkout__logo-frame">
						<img
							src={ value.type === 'file' ? value.previewUrl : value.url }
							alt={ __( 'Referral logo' ) }
						/>
					</div>
					<Stack direction="column" gap="sm" align="flex-start">
						<Text variant="muted">{ getLabel() }</Text>
						{ withFilePicker( ( openFileDialog ) => (
							<Button variant="link" onClick={ openFileDialog }>
								{ __( 'Use a different logo' ) }
							</Button>
						) ) }
						<Button variant="link" onClick={ () => choose( { type: 'none' } ) }>
							{ __( 'Send without logo' ) }
						</Button>
						{ otherChoices }
					</Stack>
				</Stack>
			) }
			{ error && <Text intent="error">{ error }</Text> }
			<Text variant="muted" size={ 12 }>
				{ __( 'Add a logo to build trust and show this referral comes from you.' ) }
			</Text>
		</Stack>
	);
}
