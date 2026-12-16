import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import SiteAgentPermissionsCard from '../../../../../../../sites/ai-agents/components/site-agent-permissions-card';
import { useSiteAgentPermissions } from '../../../../../../../sites/ai-agents/hooks/use-site-agent-permissions';

export default function SiteAIAgentsPermissionsScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const permissions = useSiteAgentPermissions( site );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Permissions' ) }
					description={ __( 'Control how connected agents interact with this site.' ) }
					prefix={ <Breadcrumbs length={ 2 } /> }
				/>
			}
		>
			<SiteAgentPermissionsCard
				basePath={ `/sites/${ siteSlug }/settings/ai-agents/permissions` }
				permissions={ permissions }
			/>
		</PageLayout>
	);
}
