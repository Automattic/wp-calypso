import { countryListQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import { isBusinessUseTaxRegion } from '../../utils';
import type { Receipt } from '@automattic/api-core';
import type { ReactNode } from 'react';

export default function ReceiptTaxDetails( { receipt }: { receipt: Receipt } ) {
	const hasReceiptTaxDetails = Boolean( receipt.tax_state );
	const { data: countryList } = useSuspenseQuery( countryListQuery() );
	const countryName =
		countryList.find( ( country ) => country.code === receipt.tax_country_code )?.name ??
		receipt.tax_country_code;

	if ( ! hasReceiptTaxDetails ) {
		return null;
	}

	const taxDetails: ReceiptTaxDetail[] = [];

	if ( receipt.tax_country_code ) {
		taxDetails.push( {
			key: 'country',
			label: __( 'Country' ),
			value: countryName,
		} );
	}

	if ( receipt.tax_state ) {
		taxDetails.push( {
			key: 'state',
			label: __( 'State/Province' ),
			value: receipt.tax_state,
		} );
	}

	if ( isBusinessUseTaxRegion( receipt ) && typeof receipt.tax_is_for_business === 'boolean' ) {
		taxDetails.push( {
			key: 'business-use',
			label: __( 'Business use' ),
			value: receipt.tax_is_for_business ? __( 'Yes' ) : __( 'No' ),
		} );
	}

	return (
		<Stack direction="column" gap="xs" align="flex-start">
			<Text variant="heading-sm" tone="muted">
				{ __( 'Tax details' ) }
			</Text>
			<VStack spacing={ 0.5 } alignment="flex-start">
				{ taxDetails.map( ( { key, label, value } ) => (
					<div key={ key }>
						<strong>{ label }</strong> { value }
					</div>
				) ) }
			</VStack>
		</Stack>
	);
}

type ReceiptTaxDetail = {
	key: string;
	label: ReactNode;
	value: ReactNode;
};
