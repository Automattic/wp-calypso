import { DotcomPlans, getPlanNames, HostingFeatures } from '@automattic/api-core';
import { PLAN_WPCOM_STARTER } from '@automattic/calypso-products';
import { Step } from '@automattic/onboarding';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { addQueryArgs } from '@wordpress/url';
import DocumentHead from 'calypso/components/data/document-head';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { useQuery } from '../../../../hooks/use-query';
import { useSiteData } from '../../../../hooks/use-site-data';

export default function PlanNotEligible() {
	const { __ } = useI18n();
	const { site, siteSlug } = useSiteData();
	const redirectTo = useQuery().get( 'redirect_to' );

	// Starter costs more than Personal, so its first upgrade is Premium.
	const minimumPlan =
		site?.plan?.product_slug === PLAN_WPCOM_STARTER ? DotcomPlans.PREMIUM : DotcomPlans.PERSONAL;

	const siteUrl = dashboardLink( `/sites/${ siteSlug }` );
	const upgradeUrl = addQueryArgs( '/setup/plan-upgrade', {
		siteSlug,
		feature: HostingFeatures.SFTP,
		cancel_to: siteUrl,
		redirect_to: addQueryArgs( siteUrl, {
			'activate-hosting': true,
			...( redirectTo && { redirect_to: redirectTo } ),
		} ),
	} );

	const headerText = __( 'Upgrade to activate hosting features' );

	return (
		<>
			<DocumentHead title={ headerText } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				heading={
					<Step.Heading
						text={ headerText }
						subText={ sprintf(
							// translators: %(planName)s is the name of the plan
							__(
								'Your current plan doesn’t include hosting features. Upgrade to the %(planName)s plan or higher to activate them.'
							),
							{ planName: getPlanNames()[ minimumPlan ] }
						) }
					/>
				}
			>
				<HStack justify="center">
					<Step.PrimaryButton href={ upgradeUrl }>{ __( 'Upgrade plan' ) }</Step.PrimaryButton>
				</HStack>
			</Step.CenteredColumnLayout>
		</>
	);
}
