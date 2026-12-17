import { __, sprintf } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import { getAllTiers } from '../../../tiers/constants';
import { getDiscount } from '../../hooks/use-certification';
import type { AgencyTierId } from '@automattic/api-core';

export default function TierDiscountList( {
	currentTierId,
	isPromo,
}: {
	currentTierId: AgencyTierId;
	isPromo: boolean;
} ) {
	return (
		<Stack
			direction="column"
			gap="md"
			render={ <ul /> }
			role="list"
			style={ { margin: 0, padding: 0, listStyle: 'none' } }
		>
			{ getAllTiers().map( ( tier ) => {
				const isCurrent = tier.id === currentTierId;
				return (
					<Stack gap="sm" align="center" justify="space-between" render={ <li /> } key={ tier.id }>
						<Stack gap="sm" align="center" justify="flex-start">
							<Text size={ 13 } weight={ isCurrent ? 500 : 400 } lineHeight="20px">
								{ tier.name }
							</Text>
							{ isCurrent && (
								<Badge
									style={ { minWidth: 'fit-content' } }
									intent="draft"
									children={ __( 'Your tier' ) }
								/>
							) }
						</Stack>
						<Text
							size={ 13 }
							weight={ isCurrent ? 500 : 400 }
							lineHeight="20px"
							variant={ isCurrent ? undefined : 'muted' }
						>
							{ sprintf(
								/* translators: %d is a percentage discount */
								__( '%d%% off' ),
								getDiscount( tier.id, isPromo )
							) }
						</Text>
					</Stack>
				);
			} ) }
		</Stack>
	);
}
