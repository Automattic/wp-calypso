import { __experimentalConfirmDialog as ConfirmDialog } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import { PaymentMethodDetails } from '../payment-method-details';
import { TaxLocationForm, defaultTaxLocation } from '../tax-location-form';
import type { StoredPaymentMethod, StoredPaymentMethodTaxLocation } from '@automattic/api-core';

export function PaymentMethodEditDialog( {
	paymentMethod,
	onCancel,
	onConfirm,
}: {
	paymentMethod: StoredPaymentMethod;
	onCancel: () => void;
	onConfirm: ( paymentMethod: StoredPaymentMethod ) => void;
} ) {
	const [ formData, setFormData ] = useState< StoredPaymentMethodTaxLocation >(
		paymentMethod.tax_location ?? defaultTaxLocation
	);

	return (
		<ConfirmDialog
			confirmButtonText={ __( 'Save' ) }
			size="large"
			onConfirm={ () =>
				onConfirm( {
					...paymentMethod,
					tax_location: formData,
				} )
			}
			onCancel={ onCancel }
		>
			<Stack direction="column" gap="xl">
				<Heading level={ 2 } variant="heading-xl">
					{ __( 'Edit billing address' ) }
				</Heading>
				<Text>{ __( 'Set the billing address for the following payment method.' ) }</Text>
				<Stack gap="sm" align="center" justify="flex-start">
					<Stack direction="column" gap="sm">
						<Text variant="heading-md">{ paymentMethod.name }</Text>
						<PaymentMethodDetails paymentMethod={ paymentMethod } />
					</Stack>
				</Stack>

				<TaxLocationForm
					data={ formData }
					allowIsForBusinessCheckbox
					savedSubdivisionCountryCode={
						paymentMethod.tax_location?.subdivision_code
							? paymentMethod.tax_location.country_code
							: undefined
					}
					onChange={ ( updated ) => {
						setFormData( ( previous ) => ( { ...previous, ...updated } ) );
					} }
				/>
			</Stack>
		</ConfirmDialog>
	);
}
