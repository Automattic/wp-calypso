import { __experimentalVStack as VStack } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import { useLocale } from '../../../../app/locale';
import { getUtcOffsetDisplay } from '../../../../utils/datetime';
import {
	formatLogDateTimeForDisplay,
	formatLogDetailValue,
	toRequestTypeIntent,
} from '../../utils';
import type { ServerLog, ServerData } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

import './style.scss';

export default function DetailsModalServer( {
	item,
	gmtOffset,
	timezoneString,
}: {
	item: ServerLog;
	gmtOffset: number;
	timezoneString?: string;
} ) {
	const locale = useLocale();
	const offsetDisplay = getUtcOffsetDisplay( gmtOffset );
	const formatted = formatLogDateTimeForDisplay( item.date, gmtOffset, locale, timezoneString );

	const data = {
		date: formatted,
		request_type: item.request_type,
		status: item.status,
		request_url: formatLogDetailValue( item.request_url ),
		body_bytes_sent: formatLogDetailValue( item.body_bytes_sent ),
		cached: formatLogDetailValue( item.cached ),
		http_host: formatLogDetailValue( item.http_host ),
		http_referer: formatLogDetailValue( item.http_referer ),
		http2: formatLogDetailValue( item.http2 ),
		http_user_agent: formatLogDetailValue( item.http_user_agent ),
		http_version: formatLogDetailValue( item.http_version ),
		http_x_forwarded_for: formatLogDetailValue( item.http_x_forwarded_for ),
		renderer: formatLogDetailValue( item.renderer ),
		request_completion: formatLogDetailValue( item.request_completion ),
		request_time: formatLogDetailValue( item.request_time ),
		scheme: formatLogDetailValue( item.scheme ),
		timestamp: formatLogDetailValue( item.timestamp ),
		type: formatLogDetailValue( item.type ),
		user_ip: formatLogDetailValue( item.user_ip ),
	};

	const fields: Field< ServerData >[] = [
		{
			id: 'date',
			label: sprintf(
				/* Translators: %s: UTC offset */
				__( 'Date & Time (%s)' ),
				offsetDisplay
			),
			type: 'text',
			readOnly: true,
		},
		{
			id: 'request_type',
			label: __( 'Request Type' ),
			type: 'text',
			render: ( { item }: { item: ServerData } ) => (
				<Badge intent={ toRequestTypeIntent( item.request_type ) }>{ item.request_type }</Badge>
			),
			readOnly: true,
		},
		{ id: 'status', label: __( 'Status' ), type: 'text', readOnly: true },
		{ id: 'request_url', label: __( 'Request URL' ), type: 'text', readOnly: true },
		{ id: 'body_bytes_sent', label: __( 'Body Bytes Sent' ), type: 'text', readOnly: true },
		{ id: 'cached', label: __( 'Cached' ), type: 'text', readOnly: true },
		{ id: 'http_host', label: __( 'HTTP Host' ), type: 'text', readOnly: true },
		{ id: 'http_referer', label: __( 'HTTP Referrer' ), type: 'text', readOnly: true },
		{ id: 'http2', label: __( 'HTTP/2' ), type: 'text', readOnly: true },
		{ id: 'http_user_agent', label: __( 'User Agent' ), type: 'text', readOnly: true },
		{ id: 'http_version', label: __( 'HTTP Version' ), type: 'text', readOnly: true },
		{ id: 'http_x_forwarded_for', label: __( 'X-Forwarded-For' ), type: 'text', readOnly: true },
		{ id: 'renderer', label: __( 'Renderer' ), type: 'text', readOnly: true },
		{ id: 'request_completion', label: __( 'Request Completion' ), type: 'text', readOnly: true },
		{ id: 'request_time', label: __( 'Request Time' ), type: 'text', readOnly: true },
		{ id: 'scheme', label: __( 'Scheme' ), type: 'text', readOnly: true },
		{ id: 'timestamp', label: __( 'Timestamp' ), type: 'text', readOnly: true },
		{ id: 'type', label: __( 'Type' ), type: 'text', readOnly: true },
		{ id: 'user_ip', label: __( 'User IP' ), type: 'text', readOnly: true },
	];

	return (
		<VStack spacing={ 3 } className="site-logs-details-modal-server">
			<DataForm
				data={ data }
				fields={ fields }
				form={ {
					fields: fields.map( ( field ) => field.id ),
					layout: {
						type: 'panel',
						labelPosition: 'side',
						openAs: 'dropdown',
					},
				} }
				onChange={ () => {} }
			/>
		</VStack>
	);
}
