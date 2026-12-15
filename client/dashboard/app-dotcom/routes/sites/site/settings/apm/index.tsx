import { type Site } from '@automattic/api-core';
import { siteApmEnabledMutation, siteBySlugQuery } from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import Notice, { NoticeActionButton } from '../../../../../../components/notice';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import { UnreleasedBadge } from '../../../../../../components/unreleased-badge';
import { getBackendCalloutProps } from '../../../../../../sites/apm/components/backend-callout';
import { hasBackendAccess } from '../../../../../../sites/apm/utils/backend-access';
import UpsellCallout from '../../../../../../sites/hosting-features/components/hosting-feature-upsell-callout';

function ApmToggle( { site }: { site: Site } ) {
	const enabled = !! site.options?.apm_enabled;
	const { mutate, isPending } = useMutation(
		withSnackbar( siteApmEnabledMutation( site.ID ), {
			success: enabled ? __( 'APM disabled.' ) : __( 'APM enabled.' ),
			error: enabled ? __( 'Failed to disable APM.' ) : __( 'Failed to enable APM.' ),
		} )
	);

	const handleClick = () => mutate( ! enabled );

	if ( enabled ) {
		return (
			<Notice
				variant="success"
				title={ __( 'APM is enabled' ) }
				actions={
					<NoticeActionButton
						variant="solid"
						loading={ isPending }
						disabled={ isPending }
						onClick={ handleClick }
					>
						{ __( 'Disable' ) }
					</NoticeActionButton>
				}
			/>
		);
	}

	return (
		<Notice
			title={ __( 'APM is disabled' ) }
			actions={
				<NoticeActionButton
					variant="solid"
					loading={ isPending }
					disabled={ isPending }
					onClick={ handleClick }
				>
					{ __( 'Enable' ) }
				</NoticeActionButton>
			}
		/>
	);
}

export default function SiteSettingsApmScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={
						<HStack as="span" spacing={ 2 } justify="flex-start" expanded={ false }>
							<span>{ __( 'Application Performance Monitoring' ) }</span>
							<UnreleasedBadge />
						</HStack>
					}
					description={ createInterpolateElement(
						__(
							'Get request-level tracing, top slow endpoints, and plugin bottleneck detection for your site. <learnMoreLink />'
						),
						{
							learnMoreLink: <InlineSupportLink supportContext="site-performance" />,
						}
					) }
				/>
			}
		>
			{ hasBackendAccess( site.plan?.product_slug ) ? (
				<ApmToggle site={ site } />
			) : (
				<UpsellCallout site={ site } { ...getBackendCalloutProps() } />
			) }
		</PageLayout>
	);
}
