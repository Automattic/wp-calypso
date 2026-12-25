import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import type { CancellationFeature } from '@automattic/api-core';

import './style.scss';

export default function PurchaseFeatureItems( { features }: { features: CancellationFeature[] } ) {
	return (
		<Stack direction="column" gap="lg">
			<Text variant="heading-md">{ __( 'Included with your purchase' ) }</Text>
			<Stack
				direction="column"
				gap="xs"
				render={ <ul /> }
				className="purchase-settings__feature-list"
			>
				{ features.map( ( feature ) => (
					<Stack
						gap="md"
						align="center"
						justify="flex-start"
						render={ <li /> }
						key={ feature.feature_id }
					>
						<Icon icon={ check } size={ 24 } className="purchase-settings__feature-icon" />
						<Text>{ feature.title }</Text>
					</Stack>
				) ) }
			</Stack>
		</Stack>
	);
}
