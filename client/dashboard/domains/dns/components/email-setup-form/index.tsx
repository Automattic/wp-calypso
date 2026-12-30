import { type DnsTemplateVariables } from '@automattic/api-core';
import { domainDnsApplyTemplateMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { DataForm, Field, useFormValidity } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { domainRoute } from '../../../../app-dotcom/routes/domains/domain/route';
import { ButtonStack } from '../../../../components/button-stack';

import './style.scss';

export type EmailSetupFormData = {
	record: string;
};

const form = {
	layout: { type: 'regular' as const },
	fields: [ 'record' ],
};

const defaultFormData: EmailSetupFormData = {
	record: '',
};

interface EmailSetupFormProps {
	steps: React.ReactNode[];
	label: string;
	transformVariables?: ( variables: DnsTemplateVariables ) => DnsTemplateVariables;
	pattern: RegExp;
	placeholder: string;
	provider: string;
	service: string;
}

export default function EmailSetupForm( {
	steps,
	label,
	transformVariables,
	pattern,
	placeholder,
	provider,
	service,
}: EmailSetupFormProps ) {
	const { domainName } = domainRoute.useParams();
	const [ formData, setFormData ] = useState< EmailSetupFormData >( defaultFormData );

	const mutation = useMutation(
		withSnackbar( domainDnsApplyTemplateMutation( domainName ), {
			// translators: %(providerName)s will be replaced with the name of the service provider that this template is used for, for example Google Workspace or Office 365; %(domainName)s will be replaced with the domain name
			success: sprintf( __( '%(provider)s email set up for %(domainName)s.' ), {
				provider: label,
				domainName,
			} ),
			// translators: %(providerName)s will be replaced with the name of the service provider that this template is used for, for example Google Workspace or Office 365; %(domainName)s will be replaced with the domain name
			error: sprintf( __( 'Failed to complete %(provider)s email setup for %(domainName)s.' ), {
				provider: label,
				domainName,
			} ),
		} )
	);

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();

		let variables: DnsTemplateVariables = {
			token: formData.record,
			domain: domainName,
		};
		if ( transformVariables ) {
			variables = transformVariables( variables );
		}
		mutation.mutate(
			{
				provider,
				service,
				variables,
			},
			{
				onSettled: () => {
					setFormData( defaultFormData );
				},
			}
		);
	};

	const fields: Field< EmailSetupFormData >[] = [
		{
			id: 'record',
			type: 'text',
			label: __( 'Verification token' ),
			placeholder,
			isValid: {
				custom: ( item ) => {
					if ( ! item.record ) {
						return null;
					}
					return pattern.test( item.record ) ? null : __( 'Invalid verification record format.' );
				},
				required: false,
			},
		},
	];
	const { isValid } = useFormValidity( formData, fields, form );

	const canSubmit = formData.record && isValid;

	return (
		<div>
			<form onSubmit={ handleSubmit }>
				<Stack direction="column" gap="lg">
					<ol className="dashboard-domain-dns-email-setup-form__steps">
						{ steps.map( ( step, index ) => (
							<li key={ index }>{ step }</li>
						) ) }
					</ol>
					<DataForm< EmailSetupFormData >
						data={ formData }
						fields={ fields }
						form={ form }
						onChange={ ( edits: Partial< EmailSetupFormData > ) => {
							setFormData( ( data ) => ( { ...data, ...edits } ) );
						} }
					/>
					<ButtonStack justify="flex-start">
						<Button
							type="submit"
							variant="primary"
							isBusy={ mutation.isPending }
							disabled={ mutation.isPending || ! canSubmit }
							__next40pxDefaultSize
							accessibleWhenDisabled
						>
							{
								// translators: %(providerName)s will be replaced with the name of the service provider that this template is used for, for example Google Workspace or Office 365
								sprintf( __( 'Set up %(provider)s' ), {
									provider: label,
								} )
							}
						</Button>
					</ButtonStack>
				</Stack>
			</form>
		</div>
	);
}
