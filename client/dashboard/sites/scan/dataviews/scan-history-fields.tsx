import {
	Icon,
	__experimentalHStack as HStack,
	__experimentalText as Text,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import { FormattedTime } from '../../../components/formatted-time';
import { formatYmd } from '../../../utils/datetime';
import { SeverityBadge, getSeverityLabel } from '../components/severity-badge';
import { getThreatIcon, sortSeverity } from '../utils';
import type { Threat } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';
import type { ComponentProps } from 'react';

import './style.scss';

const getStatusLabel = ( status: string ): string => {
	switch ( status ) {
		case 'fixed':
			return __( 'Fixed' );
		case 'ignored':
			return __( 'Ignored' );
		default:
			return status;
	}
};

const getStatusIntent = ( status: string ): ComponentProps< typeof Badge >[ 'intent' ] => {
	switch ( status ) {
		case 'fixed':
			return 'stable';
		case 'ignored':
			return 'low';
		default:
			return 'draft';
	}
};

export function getFields( timezoneString?: string, gmtOffset?: number ): Field< Threat >[] {
	return [
		{
			id: 'status',
			label: __( 'Status' ),
			filterBy: {
				operators: [ 'isAny' ],
			},
			elements: [
				{ value: 'fixed', label: __( 'Fixed' ) },
				{ value: 'ignored', label: __( 'Ignored' ) },
			],
			getValue: ( { item } ) => item.status,
			render: ( { item } ) => {
				return (
					<HStack spacing={ 2 } justify="flex-start" wrap>
						<Badge intent={ getStatusIntent( item.status ) }>
							{ getStatusLabel( item.status ) }
						</Badge>
					</HStack>
				);
			},
		},
		{
			id: 'fixed_on',
			label: __( 'Resolved on' ),
			type: 'date',
			filterBy: false,
			getValue: ( { item } ) => {
				if ( ! item.fixed_on ) {
					return '';
				}
				const date = new Date( item.fixed_on );
				return formatYmd( date );
			},
			render: ( { item } ) =>
				item.fixed_on ? (
					<FormattedTime
						timestamp={ item.fixed_on }
						timezoneString={ timezoneString }
						gmtOffset={ gmtOffset }
					/>
				) : (
					<Text>—</Text>
				),
		},
		{
			id: 'threat',
			label: __( 'Details' ),
			getValue: ( { item } ) => item.title,
			render: ( { item } ) => (
				<HStack spacing={ 2 } justify="flex-start" className="site-scan-threat-title">
					<Icon
						className="site-scan-threats__type-icon"
						icon={ getThreatIcon( item ) }
						size={ 24 }
					/>
					<Text>{ item.title }</Text>
				</HStack>
			),
			enableGlobalSearch: true,
		},
		{
			id: 'severity',
			label: __( 'Severity' ),
			filterBy: {
				operators: [ 'isAny' ],
			},
			elements: [
				{ value: 'Critical', label: __( 'Critical' ) },
				{ value: 'High', label: __( 'High' ) },
				{ value: 'Low', label: __( 'Low' ) },
			],
			getValue: ( { item } ) => getSeverityLabel( item.severity ),
			render: ( { item } ) => <SeverityBadge severity={ item.severity } />,
			sort: sortSeverity,
		},
	];
}
