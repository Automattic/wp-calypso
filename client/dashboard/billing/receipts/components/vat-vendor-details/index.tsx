import { __experimentalVStack as VStack } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import type { Receipt } from '@automattic/api-core';

export default function VatVendorDetails( { receipt }: { receipt: Receipt } ) {
	const vendorInfo = receipt.tax_vendor_info;
	if ( ! vendorInfo ) {
		return null;
	}

	return (
		<Stack direction="column" gap="xs" align="flex-start">
			<Text variant="heading-sm" tone="muted">
				{ sprintf(
					/* translators: %s: tax name (e.g., "VAT", "GST") */
					__( 'Vendor %s Details' ),
					Object.keys( vendorInfo.tax_name_and_vendor_id_array ).join( '/' )
				) }
			</Text>
			<VStack spacing={ 0.5 } alignment="flex-start">
				{ vendorInfo.address.map( ( addressLine ) => (
					<div key={ addressLine }>{ addressLine }</div>
				) ) }
				{ Object.entries( vendorInfo.tax_name_and_vendor_id_array ).map( ( [ taxName, taxID ] ) => (
					<div key={ taxName }>
						<strong>{ taxName }</strong> { taxID }
					</div>
				) ) }
			</VStack>
		</Stack>
	);
}
