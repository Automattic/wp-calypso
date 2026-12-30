import { useLocale } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { Button, Notice, Spinner } from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import DocumentHead from 'calypso/components/data/document-head';
import { urlToSlug } from 'calypso/lib/url/http-utils';
import { useExtendStudentPlan, useStudentPlansToExtend } from './use-student-plan-extension';
import type { Step as StepType } from '../../types';

import './style.scss';

/**
 * Formats a Y-m-d date (with or without a time) in the person's language, as a UTC day so it
 * never shifts to the day before or after.
 */
export const formatExpiry = ( expiry: string, locale: string ): string =>
	new Intl.DateTimeFormat( locale, { dateStyle: 'long', timeZone: 'UTC' } ).format(
		new Date( `${ expiry.slice( 0, 10 ) }T00:00:00Z` )
	);

const siteFragment = ( plan: { site_url: string; blog_id: number } ): string =>
	plan.site_url ? urlToSlug( plan.site_url ) : String( plan.blog_id );

const EducationExtendPlan: StepType< { submits: { siteSlug: string } } > =
	function EducationExtendPlan( { navigation } ) {
		const { __ } = useI18n();
		const locale = useLocale();
		const plans = useStudentPlansToExtend();
		const extendPlan = useExtendStudentPlan();
		const extended = extendPlan.data;

		const title = extended
			? __( 'Your Student plan is extended' )
			: __( 'Extend your Student plan' );

		const renderContent = () => {
			if ( extended ) {
				return (
					<div className="education-extend-plan__done">
						<p>
							{ sprintf(
								/* translators: %1$s: site name or address, %2$s: the new expiry date. */
								__( 'The Student plan on %1$s now expires on %2$s.' ),
								extended.site_name || extended.site_url,
								formatExpiry( extended.expiry, locale )
							) }
						</p>
						<Button
							variant="primary"
							onClick={ () => navigation.submit?.( { siteSlug: siteFragment( extended ) } ) }
						>
							{ __( 'Go to my site' ) }
						</Button>
					</div>
				);
			}

			if ( plans.isLoading ) {
				return <Spinner className="education-extend-plan__spinner" />;
			}

			if ( plans.isError ) {
				return (
					<div className="education-extend-plan__empty">
						<p>{ __( 'We couldn’t load your Student plans.' ) }</p>
						<Button variant="secondary" onClick={ () => plans.refetch() }>
							{ __( 'Try again' ) }
						</Button>
					</div>
				);
			}

			if ( ! plans.data?.length ) {
				return (
					<p className="education-extend-plan__empty">
						{ __( 'You don’t have an active Student plan to extend.' ) }
					</p>
				);
			}

			return (
				<>
					{ extendPlan.isError && (
						<Notice status="error" isDismissible={ false }>
							{ extendPlan.error.message }
						</Notice>
					) }
					<ul className="education-extend-plan__plans">
						{ plans.data.map( ( plan ) => (
							<li key={ plan.subscription_id } className="education-extend-plan__plan">
								<div className="education-extend-plan__site">
									<strong>{ plan.site_name || plan.site_url }</strong>
									{ plan.site_name && plan.site_url && <span>{ plan.site_url }</span> }
								</div>
								<p className="education-extend-plan__dates">
									{ sprintf(
										/* translators: %1$s: the current expiry date, %2$s: the expiry date after extending. */
										__( 'Expires on %1$s. After extending: %2$s.' ),
										formatExpiry( plan.expiry, locale ),
										formatExpiry( plan.extended_expiry, locale )
									) }
								</p>
								<Button
									variant="primary"
									isBusy={ extendPlan.isPending && extendPlan.variables === plan.subscription_id }
									disabled={ extendPlan.isPending }
									accessibleWhenDisabled
									onClick={ () => extendPlan.mutate( plan.subscription_id ) }
								>
									{ __( 'Extend by 12 months' ) }
								</Button>
							</li>
						) ) }
					</ul>
				</>
			);
		};

		return (
			<>
				<DocumentHead title={ title } />
				<Step.CenteredColumnLayout
					columnWidth={ 6 }
					className="education-extend-plan"
					topBar={
						<Step.TopBar
							leftElement={
								navigation.goBack && ! extended ? (
									<Step.BackButton onClick={ navigation.goBack } />
								) : null
							}
						/>
					}
					heading={
						<Step.Heading
							text={ title }
							subText={
								extended
									? undefined
									: __(
											'Your invitation code adds 12 months to the plan’s current expiry date. There’s nothing to pay. Domains renew separately.'
										)
							}
						/>
					}
				>
					{ renderContent() }
				</Step.CenteredColumnLayout>
			</>
		);
	};

export default EducationExtendPlan;
