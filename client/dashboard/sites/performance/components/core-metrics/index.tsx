import { Metrics } from '@automattic/api-core';
import { privateApis } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __dangerousOptInToUnstableAPIsOnlyForCoreModules } from '@wordpress/private-apis';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Card, CardBody } from '../../../../components/card';
import { VIEWPORT_BREAKPOINTS } from '../../constants';
import { getAvailableMetrics } from '../../utils';
import CoreMetricsContent from '../core-metrics-content';
import CoreMetricsTabs from './core-metrics-tabs';
import type { SitePerformanceReport } from '@automattic/api-core';

const { unlock } = __dangerousOptInToUnstableAPIsOnlyForCoreModules(
	'I acknowledge private features are not for use in themes or plugins and doing so will break in the next version of WordPress.',
	'@wordpress/components'
);

const { Tabs } = unlock( privateApis );

/**
 * Gets the first available tab based on the report data.
 * This uses the shared utility function for consistency.
 */
const getFirstAvailableTab = ( report: SitePerformanceReport ): Metrics | null => {
	const availableMetrics = getAvailableMetrics( report );
	return availableMetrics.length > 0 ? availableMetrics[ 0 ] : null;
};

export default function CoreMetrics( {
	report,
	onRecommendationsFilterChange,
}: {
	report: SitePerformanceReport;
	onRecommendationsFilterChange: ( filter: Metrics ) => void;
} ) {
	const firstAvailableTab = getFirstAvailableTab( report );
	const [ activeTab, setActiveTab ] = useState< Metrics | null >( firstAvailableTab );
	const isDesktop = useViewportMatch( VIEWPORT_BREAKPOINTS.desktop );

	if ( ! activeTab ) {
		return null;
	}

	return (
		<Tabs
			orientation={ isDesktop ? 'vertical' : 'horizontal' }
			selectedTabId={ activeTab }
			onSelect={ ( tabId: Metrics ) => setActiveTab( tabId ) }
		>
			<Stack gap="xl" align="stretch" justify="flex-start" wrap={ isDesktop ? undefined : 'wrap' }>
				<Card
					style={ {
						flexGrow: ! isDesktop ? 1 : 0,
						flexShrink: ! isDesktop ? 1 : 0,
						minWidth: 0,
					} }
				>
					<CoreMetricsTabs compact={ ! isDesktop } report={ report } />
				</Card>
				<Card style={ { width: '100%', minWidth: 0 } }>
					<CardBody>
						<Tabs.TabPanel tabId={ activeTab }>
							<CoreMetricsContent
								report={ report }
								activeTab={ activeTab }
								onRecommendationsFilterChange={ onRecommendationsFilterChange }
							/>
						</Tabs.TabPanel>
					</CardBody>
				</Card>
			</Stack>
		</Tabs>
	);
}
