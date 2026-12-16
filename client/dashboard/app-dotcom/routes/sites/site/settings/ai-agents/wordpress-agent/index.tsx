import { bigSkyPluginQuery, siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import SiteWordPressAgentSettings, {
	getWordPressAgentDescription,
} from '../../../../../../../sites/ai-agents/components/site-wordpress-agent-settings';

export default function SiteAIAgentsWordPressAgentScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: pluginStatus } = useSuspenseQuery( bigSkyPluginQuery( site.ID ) );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'WordPress Agent' ) }
					description={ getWordPressAgentDescription( pluginStatus?.available ?? false ) }
					prefix={ <Breadcrumbs length={ 2 } /> }
				/>
			}
		>
			<SiteWordPressAgentSettings site={ site } />
		</PageLayout>
	);
}
