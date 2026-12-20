import { domainCustomDnssecMutation, domainDnssecMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { DataForm, useFormValidity } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import ConfirmModal from '../../../../components/confirm-modal';
import { Text } from '../../../../components/text';
import { DnsSecRecordTextarea } from '../dnssec-record-textarea';
import type { DNSSECCustomKey, Domain } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

interface FormData {
	flags: string;
	protocol: string;
	algorithm: string;
	publicKey: string;
}

interface DnsSecCustomKeyFormProps {
	domainName: string;
	domain: Domain;
}

const DNSKEY_PROTOCOL = 3;

const INITIAL_FORM_DATA: FormData = {
	flags: '257',
	protocol: String( DNSKEY_PROTOCOL ),
	algorithm: '13',
	publicKey: '',
};

const stripWhitespace = ( value: string ) => value.replace( /\s+/g, '' );

const isValidBase64 = ( value: string ) =>
	value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test( value );

// A hex string the length of a SHA-1, SHA-256 or SHA-384 digest is the digest of a DS record,
// which is also valid Base64.
const isDsDigest = ( value: string ) =>
	[ 40, 64, 96 ].includes( value.length ) && /^[0-9a-f]+$/i.test( value );

const ALGORITHMS = [
	{ value: '8', label: '8 – RSA/SHA-256' },
	{ value: '10', label: '10 – RSA/SHA-512' },
	{ value: '13', label: '13 – ECDSA P-256/SHA-256' },
	{ value: '14', label: '14 – ECDSA P-384/SHA-384' },
	{ value: '15', label: '15 – Ed25519' },
	{ value: '16', label: '16 – Ed448' },
];

// Matches a whole DNSKEY record, with or without the name, TTL and class in front of it.
const DNSKEY_RECORD = /(?:^|\s)(256|257)\s+3\s+(\d+)\s+([A-Za-z0-9+/=\s]+)$/;

/**
 * Reads the flags, algorithm and public key from a whole DNSKEY record, as DNS providers and
 * `dig` print it: `257 3 13 mdsswUyr…`.
 */
function parseDnskeyRecord( value: string ): DNSSECCustomKey | null {
	// `dig` wraps a long key in parentheses and adds a comment after it.
	const match = value.replace( /;.*$/gm, '' ).replace( /[()]/g, ' ' ).trim().match( DNSKEY_RECORD );
	if ( ! match ) {
		return null;
	}
	return {
		flags: Number( match[ 1 ] ),
		protocol: DNSKEY_PROTOCOL,
		algorithm: Number( match[ 2 ] ),
		public_key: stripWhitespace( match[ 3 ] ),
	};
}

const isSameKey = ( a: DNSSECCustomKey, b: DNSSECCustomKey ) =>
	a.flags === b.flags && a.algorithm === b.algorithm && a.public_key === b.public_key;

const form = {
	type: 'regular' as const,
	fields: [ 'flags', 'protocol', 'algorithm', 'publicKey' ],
};

type Confirmation =
	{ action: 'add' } | { action: 'remove'; key: DNSSECCustomKey } | { action: 'reset' };

export function DnsSecCustomKeyForm( { domainName, domain }: DnsSecCustomKeyFormProps ) {
	const { recordTracksEvent } = useAnalytics();
	const [ formData, setFormData ] = useState< FormData >( INITIAL_FORM_DATA );
	// The fields remember that they were edited, and would show the emptied public key as an error.
	// A new key gives the form fresh fields.
	const [ formKey, setFormKey ] = useState( 0 );
	const [ confirming, setConfirming ] = useState< Confirmation | null >( null );

	const hasKeys = domain.is_dnssec_enabled ?? false;
	const currentRecords = domain.dnssec_records?.dnskey;
	const dsRecords = domain.dnssec_records?.ds_data ?? [];
	const currentKeys = useMemo(
		() => ( currentRecords ?? [] ).map( parseDnskeyRecord ),
		[ currentRecords ]
	);
	// Each change sends the whole list of keys, so every current key has to be readable.
	const canEditKeys =
		! hasKeys ||
		( currentKeys.length > 0 && currentKeys.every( ( key ) => key !== null ) ) ||
		( currentKeys.length === 0 && dsRecords.length === 0 );
	const readableKeys = currentKeys.filter( ( key ) => key !== null );

	const fields: Field< FormData >[] = useMemo(
		() => [
			{
				id: 'flags',
				label: __( 'Key type' ),
				description: __( 'Most DNS providers give you a key signing key, with flags 257.' ),
				type: 'text',
				Edit: 'select',
				elements: [
					{ value: '257', label: __( '257 – Key signing key (KSK)' ) },
					{ value: '256', label: __( '256 – Zone signing key (ZSK)' ) },
				],
				isValid: { required: true },
			},
			{
				id: 'protocol',
				label: __( 'Protocol' ),
				type: 'text',
				readOnly: true,
			},
			{
				id: 'algorithm',
				label: __( 'Algorithm' ),
				type: 'text',
				Edit: 'select',
				elements: ALGORITHMS,
				isValid: { required: true },
			},
			{
				id: 'publicKey',
				label: __( 'Public key' ),
				description: __(
					'Your DNS provider may call it “Public key” or “DNSKEY”. It’s a long string that often ends with “=”. You can also paste the whole DNSKEY record.'
				),
				type: 'text',
				Edit: 'textarea',
				isValid: {
					required: true,
					custom: ( item ) => {
						const value = stripWhitespace( item.publicKey );
						if ( isDsDigest( value ) ) {
							return __(
								'This looks like the digest of a DS record. Enter the public key from the DNSKEY record instead.'
							);
						}
						if ( parseDnskeyRecord( item.publicKey ) ) {
							return __(
								'This DNSKEY record uses an algorithm we don’t support. Enter a key that uses one of the listed algorithms.'
							);
						}
						if ( ! isValidBase64( value ) ) {
							return __( 'Please enter a valid Base64-encoded public key.' );
						}
						const isDuplicate = readableKeys.some( ( key ) =>
							isSameKey( key, {
								flags: Number( item.flags ),
								protocol: DNSKEY_PROTOCOL,
								algorithm: Number( item.algorithm ),
								public_key: value,
							} )
						);
						return isDuplicate ? __( 'This DNSKEY record is already added.' ) : null;
					},
				},
			},
		],
		// eslint-disable-next-line react-hooks/exhaustive-deps -- `readableKeys` is derived from `currentRecords`.
		[ currentRecords ]
	);

	const { validity, isValid } = useFormValidity( formData, fields, form );

	const setKeysMutation = useMutation(
		withSnackbar( domainCustomDnssecMutation( domainName ), {
			success: ( _data, keys ) =>
				keys.length > readableKeys.length
					? /* translators: %s is the domain name */
						sprintf( __( 'DNSSEC key for %s saved.' ), domainName )
					: /* translators: %s is the domain name */
						sprintf( __( 'DNSSEC key for %s deleted.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const resetMutation = useMutation(
		withSnackbar( domainDnssecMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'DNSSEC keys for %s deleted.' ), domainName ),
			error: { source: 'server' },
		} )
	);

	const isPending = setKeysMutation.isPending || resetMutation.isPending;

	const handleChange = ( edits: Partial< FormData > ) => {
		const pasted = edits.publicKey ? parseDnskeyRecord( edits.publicKey ) : null;
		if ( pasted && ALGORITHMS.some( ( { value } ) => value === String( pasted.algorithm ) ) ) {
			edits = {
				flags: String( pasted.flags ),
				algorithm: String( pasted.algorithm ),
				publicKey: pasted.public_key,
			};
		}
		setFormData( ( data ) => ( { ...data, ...edits } ) );
	};

	const handleSubmit = ( event: React.FormEvent ) => {
		event.preventDefault();
		if ( isValid ) {
			setConfirming( { action: 'add' } );
		}
	};

	const handleAdd = () => {
		const eventProps = {
			domain: domainName,
			flags: Number( formData.flags ),
			algorithm: Number( formData.algorithm ),
			key_count: readableKeys.length + 1,
		};
		recordTracksEvent( 'calypso_dashboard_domain_dnssec_custom_key_save', eventProps );

		setKeysMutation.mutate(
			[
				...readableKeys,
				{
					flags: Number( formData.flags ),
					protocol: DNSKEY_PROTOCOL,
					algorithm: Number( formData.algorithm ),
					public_key: stripWhitespace( formData.publicKey ),
				},
			],
			{
				onSuccess: () => {
					recordTracksEvent(
						'calypso_dashboard_domain_dnssec_custom_key_save_success',
						eventProps
					);
					setFormData( INITIAL_FORM_DATA );
					setFormKey( ( key ) => key + 1 );
				},
				onError: ( error: Error ) => {
					recordTracksEvent( 'calypso_dashboard_domain_dnssec_custom_key_save_failure', {
						...eventProps,
						error_message: error.message,
					} );
				},
				onSettled: () => setConfirming( null ),
			}
		);
	};

	const handleRemove = ( selectedKey: DNSSECCustomKey ) => {
		const remainingKeys = readableKeys.filter( ( key ) => key !== selectedKey );
		recordTracksEvent( 'calypso_dashboard_domain_dnssec_custom_key_remove', {
			domain: domainName,
			key_count: remainingKeys.length,
		} );
		const options = { onSettled: () => setConfirming( null ) };
		// The endpoint that sets the keys rejects an empty list, so the last key goes with DNSSEC itself.
		if ( remainingKeys.length === 0 ) {
			resetMutation.mutate( false, options );
		} else {
			setKeysMutation.mutate( remainingKeys, options );
		}
	};

	const handleReset = () => {
		recordTracksEvent( 'calypso_dashboard_domain_dnssec_custom_key_remove', {
			domain: domainName,
			key_count: 0,
		} );
		resetMutation.mutate( false, { onSettled: () => setConfirming( null ) } );
	};

	const keyToRemove =
		confirming?.action === 'remove' && hasKeys && canEditKeys
			? readableKeys.find( ( key ) => isSameKey( key, confirming.key ) )
			: undefined;
	if ( confirming?.action === 'remove' && ! keyToRemove ) {
		setConfirming( null );
	}
	const isRemovingLastKey = keyToRemove && readableKeys.length === 1;

	return (
		<Stack direction="column" gap="lg">
			<Text>
				{ __(
					'Your domain uses external name servers, so its zone is signed by your DNS provider. Add the DNSKEY record your provider gives you and we’ll publish it at the registry.'
				) }
			</Text>
			<Text>
				{ __(
					'Enter the DNSKEY record, which holds the public key, and not the DS record. The DS record is a fingerprint of that key, and the registry creates it for you.'
				) }
			</Text>
			{ hasKeys && (
				<Stack direction="column" gap="md">
					{ currentRecords?.map( ( dnskey, index ) => (
						<Stack key={ `dnskey-${ index }` } direction="column" gap="xs" align="flex-start">
							<DnsSecRecordTextarea
								value={ dnskey }
								/* translators: %d is the position of the record in a list, starting at 1 */
								label={ sprintf( __( 'DNSKEY record %d' ), index + 1 ) }
							/>
							{ canEditKeys && (
								<Button
									variant="link"
									isDestructive
									disabled={ isPending }
									onClick={ () =>
										setConfirming( { action: 'remove', key: readableKeys[ index ] } )
									}
								>
									{ sprintf(
										/* translators: %d is the position of the record in a list, starting at 1 */
										__( 'Remove DNSKEY record %d' ),
										index + 1
									) }
								</Button>
							) }
						</Stack>
					) ) }
					{ dsRecords.map( ( dsRecord, index ) => (
						<DnsSecRecordTextarea
							key={ `ds-${ index }` }
							value={ dsRecord }
							label={ __( 'DS record created by the registry' ) }
						/>
					) ) }
					{ dsRecords.length > 0 && (
						<Text variant="muted">
							{ __( 'It should match the DS record your DNS provider shows.' ) }
						</Text>
					) }
				</Stack>
			) }
			{ canEditKeys ? (
				<form onSubmit={ handleSubmit }>
					<Stack direction="column" gap="lg">
						<DataForm< FormData >
							key={ formKey }
							data={ formData }
							fields={ fields }
							validity={ validity }
							form={ form }
							onChange={ handleChange }
						/>
						{ readableKeys.length > 0 && (
							<Text variant="muted">
								{ __(
									'To change keys safely, add the new DNSKEY record first and remove the old one once your DNS provider has switched to the new key.'
								) }
							</Text>
						) }
						<ButtonStack justify="start">
							<Button __next40pxDefaultSize variant="primary" type="submit" disabled={ isPending }>
								{ __( 'Add DNSKEY' ) }
							</Button>
						</ButtonStack>
					</Stack>
				</form>
			) : (
				<Stack direction="column" gap="md" align="flex-start">
					<Text>
						{ __(
							'These records can’t be changed one at a time. Remove them all before you add a DNSKEY record.'
						) }
					</Text>
					<Button
						__next40pxDefaultSize
						variant="secondary"
						isDestructive
						disabled={ isPending }
						onClick={ () => setConfirming( { action: 'reset' } ) }
					>
						{ __( 'Remove all DNSSEC records' ) }
					</Button>
				</Stack>
			) }
			<ConfirmModal
				isOpen={ confirming?.action === 'add' }
				onCancel={ () => setConfirming( null ) }
				onConfirm={ handleAdd }
				confirmButtonProps={ {
					label: __( 'Add DNSKEY' ),
					isBusy: isPending,
					disabled: isPending,
				} }
			>
				{ sprintf(
					/* translators: %s is the domain name */
					__(
						'If this key doesn’t match one your DNS provider signs %s with, the domain can stop resolving for visitors and email.'
					),
					domainName
				) }
			</ConfirmModal>
			<ConfirmModal
				isOpen={ !! keyToRemove }
				onCancel={ () => setConfirming( null ) }
				onConfirm={ () => keyToRemove && handleRemove( keyToRemove ) }
				confirmButtonProps={ {
					label: __( 'Remove DNSKEY' ),
					isBusy: isPending,
					disabled: isPending,
					isDestructive: true,
				} }
			>
				{ isRemovingLastKey
					? sprintf(
							/* translators: %s is the domain name */
							__( 'This is the last DNSKEY record for %s, so removing it turns DNSSEC off.' ),
							domainName
						)
					: sprintf(
							/* translators: %s is the domain name */
							__(
								'If your DNS provider still signs %s with this key only, the domain will stop resolving for visitors and email.'
							),
							domainName
						) }
			</ConfirmModal>
			<ConfirmModal
				isOpen={ confirming?.action === 'reset' }
				onCancel={ () => setConfirming( null ) }
				onConfirm={ handleReset }
				confirmButtonProps={ {
					label: __( 'Remove all DNSSEC records' ),
					isBusy: isPending,
					disabled: isPending,
					isDestructive: true,
				} }
			>
				{ sprintf(
					/* translators: %s is the domain name */
					__( 'This removes all DNSSEC records for %s from the registry and turns DNSSEC off.' ),
					domainName
				) }
			</ConfirmModal>
		</Stack>
	);
}
