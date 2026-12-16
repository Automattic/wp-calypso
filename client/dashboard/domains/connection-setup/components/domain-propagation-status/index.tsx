import { domainPropagationStatusQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import { useTimeSince } from '../../../../components/time-since';

function PropagationStatusIndicator( { propagated }: { propagated: boolean } ) {
	return (
		<span
			style={ {
				width: '8px',
				height: '8px',
				borderRadius: '50%',
				backgroundColor: propagated ? 'var(--dashboard__foreground-color-success)' : '#dcdcde',
			} }
			aria-label={ propagated ? __( 'Propagated' ) : __( 'Not propagated' ) }
			role="status"
		/>
	);
}

export default function DomainPropagationStatus( { domainName }: { domainName: string } ) {
	const { data, isLoading, isError } = useQuery( domainPropagationStatusQuery( domainName ) );
	const lastChecked = useTimeSince( data?.last_updated ?? '' );
	const isSmallViewport = useViewportMatch( 'medium', '<' );

	if ( isError || isLoading || ! data ) {
		return null;
	}

	// Lay out each row on its own so every row has equal gaps and reaches both edges.
	const columnCount = isSmallViewport ? 2 : 4;
	const rows: ( typeof data.propagation_status )[] = [];
	for ( let i = 0; i < data.propagation_status.length; i += columnCount ) {
		rows.push( data.propagation_status.slice( i, i + columnCount ) );
	}

	return (
		<Stack direction="column" gap="lg">
			<Text size="medium" weight={ 500 }>
				{ __( 'Global propagation status' ) }
			</Text>
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						{ rows.map( ( row ) => (
							<Stack gap="lg" align="center" justify="space-between" key={ row[ 0 ].area_code }>
								{ row.map( ( area ) => (
									<Stack gap="sm" align="center" justify="flex-start" key={ area.area_code }>
										<PropagationStatusIndicator propagated={ area.propagated } />
										<Text>{ area.area_name }</Text>
									</Stack>
								) ) }
							</Stack>
						) ) }
					</Stack>
				</CardBody>
			</Card>
			<Text variant="muted" size={ 12 }>
				{ /* translators: %s is the time the status was last checked */ }
				{ __( 'Last checked' ) } { lastChecked }
			</Text>
		</Stack>
	);
}
