import { siteApmDetailQuery, siteBySlugQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { SelectControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { Card, CardBody, CardHeader } from '../../../../../../../components/card';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import { Text } from '../../../../../../../components/text';
import SpanTree from '../../../../../../../sites/apm/components/span-tree';
import {
	getStoredOrDefaultTimeframe,
	TIMEFRAME_SECONDS,
} from '../../../../../../../sites/apm/utils/timeframe';
import type { ApmDetailEntry } from '@automattic/api-core';

function formatBucketLabel( entry: ApmDetailEntry ): string {
	const { bucket_minute, transactions_in_bucket } = entry.extra;
	const date = new Date( bucket_minute );
	const time = isNaN( date.getTime() ) ? bucket_minute : date.toLocaleString();
	return sprintf(
		/* translators: 1: a date/time, 2: a number of transactions captured in that minute. */
		__( '%1$s (%2$s tx)' ),
		time,
		formatNumber( transactions_in_bucket )
	);
}

export default function SitePerformanceBackendRequestsScreen( {
	siteSlug,
	method,
	route,
	bucket,
}: {
	siteSlug: string;
	method: string;
	route: string;
	bucket?: string;
} ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const windowSec = TIMEFRAME_SECONDS[ getStoredOrDefaultTimeframe() ];
	const { data } = useSuspenseQuery( siteApmDetailQuery( site.ID, { method, route, windowSec } ) );
	const navigate = useNavigate();

	const sortedDetails = useMemo(
		() =>
			[ ...data.details ].sort( ( a, b ) =>
				b.extra.bucket_minute.localeCompare( a.extra.bucket_minute )
			),
		[ data.details ]
	);

	// Bucket lives in the URL so it's shareable and survives navigation. Fall
	// back to the newest available bucket when the URL doesn't pin one or the
	// pinned bucket has fallen out of the window.
	const selected =
		( bucket && sortedDetails.find( ( d ) => d.extra.bucket_minute === bucket ) ) ||
		sortedDetails[ 0 ];

	const title = `${ method } ${ route }`;

	if ( ! selected ) {
		return (
			<PageLayout header={ <PageHeader prefix={ <Breadcrumbs length={ 3 } /> } title={ title } /> }>
				<Card>
					<CardBody>
						<Text tone="muted">
							{ __( 'No detailed data was captured for this request in the selected timeframe.' ) }
						</Text>
					</CardBody>
				</Card>
			</PageLayout>
		);
	}

	const bucketOptions = sortedDetails.map( ( entry ) => ( {
		label: formatBucketLabel( entry ),
		value: entry.extra.bucket_minute,
	} ) );

	return (
		<PageLayout header={ <PageHeader prefix={ <Breadcrumbs length={ 3 } /> } title={ title } /> }>
			<Stack direction="column" gap="lg">
				<Card>
					<CardHeader>
						<Stack gap="lg" align="flex-start" justify="space-between" wrap="wrap">
							<Stack direction="column" gap="xs" align="flex-start">
								<Text variant="heading-md">{ title }</Text>
								{ selected.extra.request.hostname && (
									<Text tone="muted">{ selected.extra.request.hostname }</Text>
								) }
								<Text variant="body-sm" tone="muted">
									{ sprintf(
										/* translators: %s is a formatted number of transactions. */
										__( '%s transactions in this minute.' ),
										formatNumber( selected.extra.transactions_in_bucket )
									) }
								</Text>
							</Stack>
							<div style={ { minWidth: 240 } }>
								<SelectControl
									label={ __( 'Minute' ) }
									value={ selected.extra.bucket_minute }
									options={ bucketOptions }
									onChange={ ( value ) =>
										navigate( {
											to: '.',
											search: ( prev: Record< string, unknown > ) => ( {
												...prev,
												bucket: value,
											} ),
										} )
									}
									__next40pxDefaultSize
									__nextHasNoMarginBottom
								/>
							</div>
						</Stack>
					</CardHeader>
					<CardBody>
						<SpanTree spans={ selected.extra.spans } pruned={ selected.extra.pruned } />
					</CardBody>
				</Card>
			</Stack>
		</PageLayout>
	);
}
