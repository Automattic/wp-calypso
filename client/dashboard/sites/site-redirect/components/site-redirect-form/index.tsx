import { Button } from '@wordpress/components';
import { DataForm, Field, useFormValidity } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState, useMemo } from 'react';
import { NavigationBlocker } from '../../../../app/navigation-blocker';
import { ButtonStack } from '../../../../components/button-stack';
import RedirectInputField from './redirect-input-field';

export interface SiteRedirectFormData {
	redirect: string;
}

interface SiteRedirectFormProps {
	initialValue?: string;
	onSubmit: ( formData: SiteRedirectFormData ) => void;
	isSubmitting?: boolean;
	submitButtonText?: string;
	children?: React.ReactNode;
	disableWhenUnchanged?: boolean;
	onFormDataChange?: ( formData: SiteRedirectFormData ) => void;
}

export default function SiteRedirectForm( {
	initialValue = '',
	onSubmit,
	isSubmitting = false,
	submitButtonText = __( 'Save' ),
	children,
	disableWhenUnchanged = false,
	onFormDataChange,
}: SiteRedirectFormProps ) {
	const [ formData, setFormData ] = useState< SiteRedirectFormData >( {
		redirect: initialValue,
	} );

	const fields: Field< SiteRedirectFormData >[] = useMemo(
		() => [
			{
				id: 'redirect',
				type: 'text',
				Edit: ( { field, data, onChange } ) => {
					const { id, getValue } = field;
					return (
						<RedirectInputField
							value={ getValue( { item: data } ) }
							onChange={ ( value ) => onChange( { [ id ]: value } ) }
						/>
					);
				},
				isValid: {
					required: true,
				},
			},
		],
		[]
	);

	const form = {
		layout: { type: 'regular' as const },
		fields: [ 'redirect' ],
	};

	const { isValid: isFormValid } = useFormValidity( formData, fields, form );
	const isUnchanged = formData.redirect === initialValue;
	const isDisabled = isSubmitting || ! isFormValid || ( isUnchanged && disableWhenUnchanged );

	const handleSubmit = ( event: React.FormEvent< HTMLFormElement > ) => {
		event.preventDefault();
		onSubmit( formData );
	};

	return (
		<form onSubmit={ handleSubmit }>
			<Stack direction="column" gap="lg">
				<NavigationBlocker shouldBlock={ ! isUnchanged && ! isSubmitting } />
				<DataForm< SiteRedirectFormData >
					data={ formData }
					fields={ fields }
					form={ form }
					onChange={ ( edits: Partial< SiteRedirectFormData > ) => {
						const newData = { ...formData, ...edits };
						setFormData( newData );
						onFormDataChange?.( newData );
					} }
				/>
				<ButtonStack justify="flex-start">
					<Button
						variant="primary"
						type="submit"
						__next40pxDefaultSize
						isBusy={ isSubmitting }
						disabled={ isDisabled }
					>
						{ submitButtonText }
					</Button>
				</ButtonStack>
				{ children }
			</Stack>
		</form>
	);
}
