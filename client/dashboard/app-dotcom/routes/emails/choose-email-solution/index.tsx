import { useNavigate } from '@tanstack/react-router';
import {
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import Breadcrumbs from '../../../../app/breadcrumbs';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { useEmailProduct } from '../../../../emails/hooks/use-email-product';
import { GoogleWorkspaceCard } from '../../../../emails/plans/components/google-workspace-card';
import { TitanPlanGrid } from '../../../../emails/plans/components/titan-plan-grid';
import { useAnnualSavings } from '../../../../emails/plans/hooks/use-annual-savings';
import { IntervalLength, MailboxProvider, TitanPlanTier } from '../../../../emails/types';
import { emailsChooseDomainRoute } from '../choose-domain/route';

import './style.scss';

/**
 * Shows the email plans before a domain is picked. Prices come from the global
 * products list, so domain-specific offers like free trials only show up once
 * the user picks a domain.
 */
export default function EmailsChooseEmailSolutionScreen() {
	const { user } = useAuth();
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();

	const [ billingInterval, setBillingInterval ] = useState< IntervalLength >(
		IntervalLength.Annually
	);
	const { bestAnnualSavings } = useAnnualSavings();
	const { product: googleProduct } = useEmailProduct( MailboxProvider.Google, billingInterval );

	const selectPlan = ( provider: MailboxProvider, tier?: TitanPlanTier ) => {
		recordTracksEvent( 'calypso_dashboard_emails_choose_email_plan_click', {
			provider,
			tier,
			interval: billingInterval,
		} );

		navigate( {
			to: emailsChooseDomainRoute.fullPath,
			search: { provider, interval: billingInterval, tier },
		} );
	};

	return (
		<PageLayout
			header={
				<div className="choose-email-solution-narrow">
					<PageHeader
						prefix={ <Breadcrumbs length={ 2 } /> }
						title={ __( 'Email plans' ) }
						description={ __(
							'Choose between Professional Email and Google Workspace, then pick a domain.'
						) }
					/>
				</div>
			}
			size="large"
		>
			<div className="choose-email-solution-narrow">
				<ToggleGroupControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					isBlock
					label={ __( 'Billing interval' ) }
					hideLabelFromVision
					value={ billingInterval }
					onChange={ ( newBillingInterval ) =>
						setBillingInterval( newBillingInterval as IntervalLength )
					}
				>
					<ToggleGroupControlOption label={ __( 'Monthly' ) } value={ IntervalLength.Monthly } />
					<ToggleGroupControlOption
						/* translators: %d is the annual savings percentage. */
						label={ sprintf( __( 'Annually (save up to %d%%)' ), bestAnnualSavings ) }
						value={ IntervalLength.Annually }
					/>
				</ToggleGroupControl>
			</div>
			<Stack direction="column" gap="xl" className="choose-email-solution-wide">
				<TitanPlanGrid
					domainName=""
					interval={ billingInterval }
					available
					onSelect={ ( tier ) => selectPlan( MailboxProvider.Titan, tier ) }
				/>
				<GoogleWorkspaceCard
					product={ googleProduct }
					interval={ billingInterval }
					available={ user.is_valid_google_apps_country ?? false }
					hasFreeTrial={ false }
					onSelect={ () => selectPlan( MailboxProvider.Google ) }
				/>
			</Stack>
		</PageLayout>
	);
}
