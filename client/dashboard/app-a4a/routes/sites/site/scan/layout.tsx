import { agencySiteQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Outlet } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { Icon, shield } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { Text } from '../../../../../components/text';
import { agencySiteRoute } from '../route';

export default function AgencySiteScanLayout() {
	const { siteSlug } = agencySiteRoute.useParams();
	const { data: site } = useSuspenseQuery( agencySiteQuery( siteSlug ) );

	if ( ! site?.has_scan ) {
		return (
			<PageLayout header={ <PageHeader title={ __( 'Scan' ) } /> }>
				<Card>
					<CardBody>
						<Stack gap="sm" align="center" justify="flex-start">
							<Icon icon={ shield } />
							<Text variant="muted">{ __( 'Scan isn’t enabled for this site.' ) }</Text>
						</Stack>
					</CardBody>
				</Card>
			</PageLayout>
		);
	}

	return <Outlet />;
}
