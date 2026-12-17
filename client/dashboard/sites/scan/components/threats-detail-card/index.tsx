import { Icon } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { Card, CardBody, CardDivider } from '../../../../components/card';
import { Text } from '../../../../components/text';
import { getThreatIcon } from '../../utils';
import { SeverityBadge } from '../severity-badge';
import type { Threat } from '@automattic/api-core';

export function ThreatsDetailCard( { threats }: { threats: Threat[] } ) {
	const ThreatDetail = ( { threat }: { threat: Threat } ) => {
		return (
			<Stack gap="sm" align="center" justify="space-between">
				<Stack gap="lg" align="center" justify="flex-start">
					<Icon
						className="site-scan-threats__type-icon"
						icon={ getThreatIcon( threat ) }
						size={ 32 }
						style={ { flexShrink: 0 } }
					/>
					<Stack direction="column" gap="xs" justify="flex-start" wrap="wrap">
						<Text variant="heading-md">{ threat.title }</Text>
						<Text tone="muted">
							{ threats.length > 1 ? threat.fix_description : threat.vulnerability_description }
						</Text>
					</Stack>
				</Stack>
				<SeverityBadge severity={ threat.severity } />
			</Stack>
		);
	};

	return (
		<Card>
			{ threats.map( ( threat, index ) => (
				<div key={ threat.id }>
					<CardBody>
						<ThreatDetail threat={ threat } />
					</CardBody>

					{ index < threats.length - 1 && <CardDivider /> }
				</div>
			) ) }
		</Card>
	);
}
