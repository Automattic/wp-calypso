import { Button } from '@wordpress/components';
import { DataForm, useFormValidity } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState, useMemo } from 'react';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import SuffixInputControl from '../../../../components/input-control/suffix-input-control';
import { isValidIpAddress, isValidNameServerSubdomain } from '../../../../utils/domain';
import type { DomainGlueRecord } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

export interface FormData {
	nameServer: string;
	ipAddress: string;
}

interface DomainGlueRecordsFormProps {
	domainName: string;
	initialData?: DomainGlueRecord | null;
	onSubmit: ( data: DomainGlueRecord ) => void;
	isSubmitting: boolean;
	isEdit?: boolean;
	submitButtonText: string;
}

export default function DomainGlueRecordsForm( {
	domainName,
	initialData,
	onSubmit,
	isSubmitting,
	isEdit = false,
	submitButtonText,
}: DomainGlueRecordsFormProps ) {
	const [ formData, setFormData ] = useState< FormData >( () => {
		if ( ! initialData ) {
			return {
				nameServer: '',
				ipAddress: '',
			};
		}
		return {
			nameServer: initialData.nameserver,
			ipAddress: initialData.ip_addresses[ 0 ],
		};
	} );

	const fields: Field< FormData >[] = useMemo(
		() => [
			{
				id: 'nameServer',
				label: __( 'Name server' ),
				placeholder: 'ns1',
				type: 'text' as const,
				Edit: ( { field, data, onChange } ) => {
					const { id, getValue } = field;
					const suffix = `.${ domainName }`;
					const value = getValue( { item: data } ).replace( suffix, '' );
					const validationMessage = field.isValid?.custom?.( data, field );

					return (
						<SuffixInputControl
							required={ !! field.isValid?.required }
							label={ field.label }
							placeholder={ field.placeholder }
							value={ value }
							onValueChange={ ( value ) => onChange( { [ id ]: value + suffix } ) }
							customValidity={
								typeof validationMessage === 'string'
									? { type: 'invalid', message: validationMessage }
									: undefined
							}
							suffix={ suffix }
						/>
					);
				},
				isValid: {
					required: true,
					custom: ( item ) => {
						if ( ! isValidNameServerSubdomain( item.nameServer ) ) {
							return __( 'Please enter a valid name server.' );
						}
						return null;
					},
				},
				readOnly: isEdit,
			},
			{
				id: 'ipAddress',
				label: __( 'IP address' ),
				placeholder: '123.45.78.9',
				type: 'text',
				isValid: {
					required: true,
					custom: ( item ) => {
						if ( ! isValidIpAddress( item.ipAddress ) ) {
							return __( 'Please enter a valid IP address.' );
						}
						return null;
					},
				},
			},
		],
		[ domainName, isEdit ]
	);

	const form = {
		type: 'regular' as const,
		fields: [ 'nameServer', 'ipAddress' ],
	};

	const { validity, isValid } = useFormValidity( formData, fields, form );

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		if ( ! isValid ) {
			return;
		}

		const glueRecord = {
			nameserver: formData.nameServer,
			ip_addresses: [ formData.ipAddress ],
		};

		onSubmit( glueRecord );
	};

	return (
		<Card>
			<CardBody>
				<form onSubmit={ handleSubmit }>
					<Stack direction="column" gap="lg">
						<DataForm< FormData >
							data={ formData }
							fields={ fields }
							validity={ validity }
							form={ form }
							onChange={ ( edits: Partial< FormData > ) => {
								setFormData( ( data ) => ( { ...data, ...edits } ) );
							} }
						/>

						<ButtonStack justify="start">
							<Button
								variant="primary"
								type="submit"
								isBusy={ isSubmitting }
								// In edit mode the name server is read-only text, so its error has no input to show on.
								disabled={
									isSubmitting || ( isEdit && validity?.nameServer?.custom?.type === 'invalid' )
								}
							>
								{ submitButtonText }
							</Button>
						</ButtonStack>
					</Stack>
				</form>
			</CardBody>
		</Card>
	);
}
