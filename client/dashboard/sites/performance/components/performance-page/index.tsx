import { useRouter } from '@tanstack/react-router';
import { privateApis } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { __dangerousOptInToUnstableAPIsOnlyForCoreModules } from '@wordpress/private-apis';
import { Stack } from '@wordpress/ui';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { UnreleasedBadge } from '../../../../components/unreleased-badge';
import { useCanViewApm } from '../../../apm/utils/backend-access';
import { SitesNoticeArbiter } from '../../../components/notice-arbiter';

export type PerformanceTab = 'frontend' | 'backend';

const { unlock } = __dangerousOptInToUnstableAPIsOnlyForCoreModules(
	'I acknowledge private features are not for use in themes or plugins and doing so will break in the next version of WordPress.',
	'@wordpress/components'
);

const { Tabs } = unlock( privateApis );

/**
 * Shared shell for the two Performance views. Each view keeps its own route so
 * it stays deep-linkable, but they share one page title and one tab bar so they
 * read as a single page.
 */
export default function PerformancePage( {
	siteSlug,
	tab,
	description,
	actions,
	children,
}: {
	siteSlug: string;
	tab: PerformanceTab;
	description?: React.ReactNode;
	actions?: React.ReactNode;
	children: React.ReactNode;
} ) {
	const router = useRouter();
	const canViewApm = useCanViewApm();

	const header = (
		<PageHeader title={ __( 'Performance' ) } description={ description } actions={ actions } />
	);

	// Without APM there is only one view, so a tab bar would be noise.
	if ( ! canViewApm ) {
		return (
			<PageLayout header={ header } notices={ <SitesNoticeArbiter /> }>
				{ children }
			</PageLayout>
		);
	}

	const handleSelect = ( name: string ) => {
		const next = name as PerformanceTab;
		if ( next === tab ) {
			return;
		}
		router.navigate( { to: `/sites/${ siteSlug }/performance/${ next }` } );
	};

	return (
		<PageLayout header={ header } notices={ <SitesNoticeArbiter /> }>
			<Tabs selectedTabId={ tab } onSelect={ handleSelect }>
				<Tabs.TabList>
					<Tabs.Tab tabId="frontend">{ __( 'Page speed' ) }</Tabs.Tab>
					<Tabs.Tab tabId="backend">
						<Stack gap="sm" align="center" justify="space-between" render={ <span /> }>
							<span>{ __( 'Server response' ) }</span>
							<UnreleasedBadge />
						</Stack>
					</Tabs.Tab>
				</Tabs.TabList>
				<Tabs.TabPanel tabId={ tab }>{ children }</Tabs.TabPanel>
			</Tabs>
		</PageLayout>
	);
}
