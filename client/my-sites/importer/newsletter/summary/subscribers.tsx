import { createInterpolateElement } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { sprintf } from '@wordpress/i18n';
import { caution, Icon, people } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import {
	CompSkipReason,
	PaidFailedEmail,
	SubscribersStepContent,
	StepStatus,
} from 'calypso/data/paid-newsletter/use-paid-newsletter-query';
import { SummaryStat } from '../components';

const MAX_PAID_FAILED_EMAILS_DISPLAYED = 50;

interface SubscriberSummaryProps {
	stepContent: SubscribersStepContent;
	status: StepStatus;
}

export default function SubscriberSummary( { stepContent, status }: SubscriberSummaryProps ) {
	const { __, _n } = useI18n();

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
		const paidFailedCount =
			parseInt( String( stepContent.meta?.paid_failed_subscribed_count ?? '0' ), 10 ) || 0;
		const failedTotal =
			parseInt( stepContent.meta?.failed_subscribed_count || '0' ) + paidFailedCount;
		const paidFailedEmails = Array.isArray( stepContent.meta?.paid_failed_emails )
			? stepContent.meta.paid_failed_emails.filter( ( item ): item is PaidFailedEmail =>
					Boolean( item && typeof item.email === 'string' && item.email.trim() !== '' )
				)
			: [];
		const displayedPaidFailedEmails = paidFailedEmails.slice( 0, MAX_PAID_FAILED_EMAILS_DISPLAYED );
		const totalPaidFailures = Math.max( paidFailedCount, paidFailedEmails.length );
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
						<h2>{ __( 'Items that need your attention' ) }</h2>
						<p>
							{ displayedPaidFailedEmails.length > 0
								? sprintf(
										// Translators: %d is the number of paid subscribers that could not be imported
										_n(
											'%d paid subscriber couldn’t be imported. Review the details below and check their subscription in Stripe.',
											'%d paid subscribers couldn’t be imported. Review the details below and check their subscriptions in Stripe.',
											totalPaidFailures
										),
										totalPaidFailures
									)
								: sprintf(
										// Translators: %d is the number of paid subscribers that could not be imported
										_n(
											'%d paid subscriber couldn’t be imported. Check their subscription in Stripe or contact support for help.',
											'%d paid subscribers couldn’t be imported. Check their subscriptions in Stripe or contact support for help.',
											totalPaidFailures
										),
										totalPaidFailures
									) }
						</p>
						{ displayedPaidFailedEmails.length > 0 && (
							<ul className="summary__paid-subscriber-errors-list">
								{ displayedPaidFailedEmails.map( ( item, index ) => {
									const errorMessage =
										typeof item.error === 'string' && item.error.trim()
											? decodeEntities( item.error.trim() )
											: null;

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
									// Translators: %d is the number of additional paid subscribers that could not be imported
									_n(
										'And %d more paid subscriber couldn’t be imported.',
										'And %d more paid subscribers couldn’t be imported.',
										remainingPaidFailures
									),
									remainingPaidFailures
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
