import {
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
	Icon,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import type { CancellationFeature } from '@automattic/api-core';

import './style.scss';

export default function PurchaseFeatureItems( { features }: { features: CancellationFeature[] } ) {
	return (
		<VStack spacing={ 4 }>
			<Text weight="bold">{ __( 'Included with your purchase' ) }</Text>
			<VStack as="ul" spacing={ 1 } className="purchase-settings__feature-list">
				{ features.map( ( feature ) => (
					<HStack key={ feature.feature_id } as="li" justify="flex-start" spacing={ 3 }>
						<Icon icon={ check } size={ 24 } className="purchase-settings__feature-icon" />
						<Text>{ feature.title }</Text>
					</HStack>
				) ) }
			</VStack>
		</VStack>
	);
}
