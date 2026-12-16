import { formatNumber } from '@automattic/number-formatters';
import { createInterpolateElement, useId } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { sprintf } from '@wordpress/i18n';
import { caution, Icon, people } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import {
	CompSkipReason,
	PaidFailedEmail,
	PaidFailedEmailCode,
	SubscribersStepContent,
	StepStatus,
} from 'calypso/data/paid-newsletter/use-paid-newsletter-query';
import { SummaryStat } from '../components';

const MAX_PAID_FAILED_EMAILS_DISPLAYED = 50;

function inferLegacyPaidFailureCode( decoded: string ): PaidFailedEmailCode | undefined {
	if ( /^No subscription found with this ID:/i.test( decoded ) ) {
		return 'no_subscription';
	}
	if ( /^No Stripe customer found with email:/i.test( decoded ) ) {
		return 'no_customer';
	}
	if ( /does not match the subscription customer/i.test( decoded ) ) {
		return 'customer_mismatch';
	}
	if ( /^An error happened while cancelling subscription/i.test( decoded ) ) {
		return 'failed_to_cancel';
	}
	if ( /^An error occurred while importing the subscription\.?$/i.test( decoded ) ) {
		return 'import_failed';
	}
	return undefined;
}

interface SubscriberSummaryProps {
	stepContent: SubscribersStepContent;
	status: StepStatus;
}

export default function SubscriberSummary( { stepContent, status }: SubscriberSummaryProps ) {
	const { __, _n } = useI18n();
	const paidErrorsHeadingId = useId();

	function getPaidFailureReason( item: PaidFailedEmail ) {
		const rawError = typeof item.error === 'string' ? item.error.trim() : '';
		const decodedError = rawError ? decodeEntities( rawError ) : '';
		const code =
			item.code ?? ( decodedError ? inferLegacyPaidFailureCode( decodedError ) : undefined );

		switch ( code ) {
			case 'no_subscription':
				return __( 'No matching Stripe subscription was found.' );
			case 'no_customer':
				return __( 'No matching Stripe customer was found for this email address.' );
			case 'customer_mismatch':
				return __( 'More than one Stripe customer uses this email address.' );
			case 'failed_to_cancel':
				return __( 'The existing Stripe subscription could not be cancelled.' );
			case 'no_payment_method':
				return __( 'This customer has no saved card in Stripe.' );
			case 'import_failed':
				return __( 'An error occurred while importing the subscription.' );
		}

		return decodedError || null;
	}

	/**
	 * Comped subscribers still arrive, as free subscribers, so say what happened to the
	 * complimentary access rather than implying the people were lost.
	 * @param reason Why the server could not grant the comps.
	 * @param count  How many comped subscribers the file carried.
	 */
	function getCompSkipMessage( reason: CompSkipReason, count: number ) {
		const addedAsFree = sprintf(
			// Translators: %d is number of complimentary subscribers
			_n(
				'%d comped subscriber was added as a free subscriber.',
				'%d comped subscribers were added as free subscribers.',
				count
			),
			count
		);

		switch ( reason ) {
			case 'no_tier':
				return `${ addedAsFree } ${ __(
					'Set up a paid tier to give them complimentary access.'
				) }`;
			case 'multiple_tiers':
				return `${ addedAsFree } ${ __(
					'Your site has more than one paid tier, so we didn’t know which one to use.'
				) }`;
			case 'chosen_tier_gone':
				return `${ addedAsFree } ${ __( 'The paid tier you chose no longer exists.' ) }`;
			case 'tier_lookup_failed':
				return `${ addedAsFree } ${ __(
					'We couldn’t read your site’s paid tiers this time. Run the import again to grant them complimentary access.'
				) }`;
			default:
				// A reason we do not have copy for yet still tells them where the people went.
				return addedAsFree;
		}
	}

	if ( status === 'skipped' ) {
		return (
			<p>
				<SummaryStat
					icon={ people }
					label={ createInterpolateElement(
						__( 'You <strong>skipped</strong> subscriber importing.' ),
						{
							strong: <strong />,
						}
					) }
				/>
			</p>
		);
	}

	if ( status === 'done' ) {
		const subscribedCount = parseInt( stepContent.meta?.email_count || '0' );
		const addedFree = parseInt( stepContent.meta?.subscribed_count || '0' );
		const addedPaid = parseInt( stepContent.meta?.paid_subscribed_count || '0' );
		const compCount = stepContent.meta?.comp_count ?? 0;
		const addedComp = parseInt( stepContent.meta?.comp_subscribed_count || '0' );
		const existingTotal =
			parseInt( stepContent.meta?.already_subscribed_count || '0' ) +
			parseInt( stepContent.meta?.paid_already_subscribed_count || '0' ) +
			parseInt( stepContent.meta?.comp_already_subscribed_count || '0' );
		const compSkipReason = stepContent.meta?.comp_skip_reason;
		// A comp that could not be granted, for any reason, is never added to the imported list, so
		// the free pass subscribes that address anyway. These people arrived; they just arrived
		// without complimentary access. Counting them as not imported would exceed the total and
		// contradict what the rest of the summary says.
		const notComped = parseInt( stepContent.meta?.comp_failed_subscribed_count || '0' );
		const paidFailedEmails = Array.isArray( stepContent.meta?.paid_failed_emails )
			? stepContent.meta.paid_failed_emails.filter(
					( item ) => typeof item?.email === 'string' && item.email.trim() !== ''
				)
			: [];
		const totalPaidFailures = Math.max(
			parseInt( stepContent.meta?.paid_failed_subscribed_count || '0', 10 ) || 0,
			paidFailedEmails.length
		);
		const failedTotal =
			( parseInt( stepContent.meta?.failed_subscribed_count || '0', 10 ) || 0 ) + totalPaidFailures;
		const displayedPaidFailedEmails = paidFailedEmails.slice( 0, MAX_PAID_FAILED_EMAILS_DISPLAYED );
		const remainingPaidFailures = Math.max(
			0,
			totalPaidFailures - displayedPaidFailedEmails.length
		);

		return (
			<>
				<div className="summary__content-stats">
					{ subscribedCount > 0 && (
						<SummaryStat
							count={ subscribedCount }
							icon={ people }
							label={ __( 'Total Subscribers' ) }
						/>
					) }
					{ addedFree > 0 && (
						<SummaryStat count={ addedFree } label={ __( 'Free Subscribers' ) } />
					) }
					{ addedPaid > 0 && (
						<SummaryStat count={ addedPaid } label={ __( 'Paid Subscribers' ) } />
					) }
					{ addedComp > 0 && (
						<SummaryStat count={ addedComp } label={ __( 'Comped Subscribers' ) } />
					) }
					{ existingTotal > 0 && (
						<SummaryStat count={ existingTotal } label={ __( 'Skipped (duplicate)' ) } />
					) }
					{ notComped > 0 && ! compSkipReason && (
						<SummaryStat count={ notComped } label={ __( 'Not comped' ) } />
					) }
					{ failedTotal > 0 && (
						<SummaryStat count={ failedTotal } label={ __( 'Not imported' ) } />
					) }
				</div>
				{ compCount > 0 && compSkipReason && (
					<p className="summary__comp-skip-reason">
						{ getCompSkipMessage( compSkipReason, compCount ) }
					</p>
				) }
				{ totalPaidFailures > 0 && (
					<div className="summary__paid-subscriber-errors">
						<hr />
						<h2 id={ paidErrorsHeadingId }>{ __( 'Items that need your attention' ) }</h2>
						<p>
							{ displayedPaidFailedEmails.length > 0
								? sprintf(
										// Translators: %s is the formatted number of paid subscribers that could not be imported
										_n(
											'%s paid subscriber couldn’t be imported. Review the details below and check their subscription in Stripe.',
											'%s paid subscribers couldn’t be imported. Review the details below and check their subscriptions in Stripe.',
											totalPaidFailures
										),
										formatNumber( totalPaidFailures )
									)
								: sprintf(
										// Translators: %s is the formatted number of paid subscribers that could not be imported
										_n(
											'%s paid subscriber couldn’t be imported. Check their subscription in Stripe or contact support for help.',
											'%s paid subscribers couldn’t be imported. Check their subscriptions in Stripe or contact support for help.',
											totalPaidFailures
										),
										formatNumber( totalPaidFailures )
									) }
						</p>
						{ displayedPaidFailedEmails.length > 0 && (
							<ul
								className="summary__paid-subscriber-errors-list"
								aria-labelledby={ paidErrorsHeadingId }
							>
								{ displayedPaidFailedEmails.map( ( item, index ) => {
									const errorMessage = getPaidFailureReason( item );

									return (
										<li
											key={ `${ item.email }-${ index }` }
											className="summary__paid-subscriber-errors-item"
										>
											<Icon
												icon={ caution }
												size={ 20 }
												className="summary__paid-subscriber-errors-icon"
											/>
											<div className="summary__paid-subscriber-errors-details">
												<strong>{ item.email }</strong>
												{ errorMessage && (
													<span className="summary__paid-subscriber-errors-reason">
														{ errorMessage }
													</span>
												) }
											</div>
										</li>
									);
								} ) }
							</ul>
						) }
						{ displayedPaidFailedEmails.length > 0 && remainingPaidFailures > 0 && (
							<p className="summary__paid-subscriber-errors-more">
								{ sprintf(
									// Translators: %s is the formatted number of additional paid subscribers that could not be imported
									_n(
										'And %s more paid subscriber couldn’t be imported.',
										'And %s more paid subscribers couldn’t be imported.',
										remainingPaidFailures
									),
									formatNumber( remainingPaidFailures )
								) }
							</p>
						) }
					</div>
				) }
			</>
		);
	}

	return null;
}
