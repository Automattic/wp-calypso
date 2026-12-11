import {
	getSiteSubscriptionsQueryKey,
	markSiteSubscriptionUnfollowed,
} from '@automattic/api-queries';
import { ExternalLink, TimeSince } from '@automattic/components';
import { Reader, SubscriptionManager } from '@automattic/data-stores';
import { localizeUrl } from '@automattic/i18n-utils';
import { useQueryClient } from '@tanstack/react-query';
import { Button, __experimentalHStack as HStack, FormToggle } from '@wordpress/components';
import { closeSmall, Icon, trash, check } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { SiteIcon } from 'calypso/blocks/site-icon';
import InfoPopover from 'calypso/components/info-popover';
import { useFeedRecommendationsMutation } from 'calypso/data/reader/use-feed-recommendations-mutation';
import {
	useRecordSiteUnsubscribed,
	useRecordSiteResubscribed,
	useRecordSiteIconClicked,
	useRecordSiteTitleClicked,
	useRecordSiteUrlClicked,
	useRecordNotificationsToggle,
	useRecordPostEmailsToggle,
	useRecordCommentEmailsToggle,
	useRecordPostEmailsSetFrequency,
	useRecordRecommendToggle,
	SOURCE_SUBSCRIPTIONS_SITE_LIST,
	SOURCE_SUBSCRIPTIONS_UNSUBSCRIBED_NOTICE,
} from 'calypso/landing/subscriptions/tracks';
import { getCurrentUserName } from 'calypso/state/current-user/selectors';
import { removeNotice, successNotice } from 'calypso/state/notices/actions';
import { Link } from '../link';
import { SiteSettingsPopover } from '../settings';
import { useSubscriptionManagerContext } from '../subscription-manager-context';
import UnsubscribePaidConfirmModal from './unsubscribe-paid-confirm-modal';

const useDeliveryFrequencyLabel = (
	deliveryFrequencyValue?: Reader.EmailDeliveryFrequency,
	sendPosts?: boolean,
	isFeedOnly?: boolean
) => {
	const translate = useTranslate();

	const deliveryFrequencyLabels = useMemo(
		() => ( {
			daily: translate( 'Daily' ),
			weekly: translate( 'Weekly' ),
			instantly: translate( 'Instantly' ),
		} ),
		[ translate ]
	);

	if ( isFeedOnly ) {
		return translate( 'Unavailable', {
			context: 'Email delivery status when email delivery is not available for a subscription',
		} );
	}

	if ( ! sendPosts ) {
		return translate( 'Paused' );
	}

	// An active email subscription always has a cadence; fall back to the backend's
	// default ("instantly") when the stored value isn't available yet.
	return (
		deliveryFrequencyLabels[ deliveryFrequencyValue as Reader.EmailDeliveryFrequency ] ??
		deliveryFrequencyLabels.instantly
	);
};

const SelectedNewPostDeliveryMethods = ( {
	isEmailMeNewPostsSelected,
	isNotifyMeOfNewPostsSelected,
}: {
	isEmailMeNewPostsSelected: boolean;
	isNotifyMeOfNewPostsSelected: boolean;
} ) => {
	const translate = useTranslate();

	if ( ! isEmailMeNewPostsSelected && ! isNotifyMeOfNewPostsSelected ) {
		return <Icon className="red" icon={ closeSmall } />;
	}

	const emailDelivery = isEmailMeNewPostsSelected ? translate( 'Email' ) : null;
	const notificationDelivery = isNotifyMeOfNewPostsSelected ? translate( 'Notifications' ) : null;
	const selectedNewPostDeliveryMethods = [ emailDelivery, notificationDelivery ]
		.filter( Boolean )
		.join( ', ' );
	return <>{ selectedNewPostDeliveryMethods }</>;
};

type SiteRowProps = Reader.SiteSubscriptionItem & {
	layout?: 'full' | 'compact';
	style?: React.CSSProperties;
	forwardedRef?: React.Ref< HTMLDivElement >;
};

const scrollToFirstRow = () => {
	const firstRow = document.querySelector( '.site-subscriptions-list li.site-subscription-row' );

	if ( firstRow ) {
		firstRow.scrollIntoView( { block: 'center' } );
	}
};

const siteUnsubscribedNoticeId = 'site-unsubscribed';

const SiteSubscriptionRow = ( {
	ID: subscriptionId = '',
	blog_ID: blog_id,
	feed_ID: feed_id,
	name = '',
	site_icon = '',
	URL: url,
	date_subscribed = new Date( 0 ),
	delivery_methods = {},
	is_wpforteams_site = false,
	is_paid_subscription = false,
	is_comp = false,
	is_rss = false,
	resubscribed = false,
	layout = 'full',
	style,
	forwardedRef,
}: SiteRowProps ) => {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const queryClient = useQueryClient();
	const currentUserName = useSelector( getCurrentUserName );
	const blogId = blog_id ?? undefined;
	const feedId = feed_id ?? undefined;
	const blogIdForMutation = blogId ?? '';
	const blogIdForTracking =
		blog_id === null || typeof blog_id === 'undefined' ? null : String( blog_id );
	const feedIdForTracking =
		feed_id === null || typeof feed_id === 'undefined' ? undefined : String( feed_id );

	// Use custom hook for recommended site functionality
	const { isRecommended, toggleRecommended } = useFeedRecommendationsMutation(
		Number( feedId ?? 0 )
	);

	const isCompactLayout = layout === 'compact';

	const unsubscribeInProgress = useRef( false );
	const resubscribePending = useRef( false );
	const [ showPaidConfirmModal, setShowPaidConfirmModal ] = useState( false );

	const hostname = useMemo( () => {
		try {
			return new URL( localizeUrl( url ) ).hostname;
		} catch ( e ) {
			return '';
		}
	}, [ url ] );
	const { isLoggedIn } = SubscriptionManager.useIsLoggedIn();
	const sanitizedBlogId =
		Reader.isValidId( blogId ) && Number( blogId ) > 0 ? Number( blogId ) : undefined;
	const isFeedOnly = Boolean( is_rss ) || ! sanitizedBlogId;
	const deliveryFrequencyLabel = useDeliveryFrequencyLabel(
		delivery_methods.email?.post_delivery_frequency as Reader.EmailDeliveryFrequency | undefined,
		delivery_methods.email?.send_posts,
		isFeedOnly
	);

	const { mutate: updateNotifyMeOfNewPosts, isPending: updatingNotifyMeOfNewPosts } =
		SubscriptionManager.useSiteNotifyMeOfNewPostsMutation();
	const { mutate: updateEmailMeNewPosts, isPending: updatingEmailMeNewPosts } =
		SubscriptionManager.useSiteEmailMeNewPostsMutation();
	const { mutate: updateDeliveryFrequency, isPending: updatingFrequency } =
		SubscriptionManager.useSiteDeliveryFrequencyMutation();
	const { mutate: updateEmailMeNewComments, isPending: updatingEmailMeNewComments } =
		SubscriptionManager.useSiteEmailMeNewCommentsMutation();
	const { mutate: unsubscribe, isPending: unsubscribing } =
		SubscriptionManager.useSiteUnsubscribeMutation();
	const { mutate: resubscribe } = SubscriptionManager.useSiteSubscribeMutation();

	// Tracks events recording
	const recordSiteIconClicked = useRecordSiteIconClicked();
	const recordSiteTitleClicked = useRecordSiteTitleClicked();
	const recordSiteUrlClicked = useRecordSiteUrlClicked();
	const recordNotificationsToggle = useRecordNotificationsToggle();
	const recordPostEmailsToggle = useRecordPostEmailsToggle();
	const recordCommentEmailsToggle = useRecordCommentEmailsToggle();
	const recordPostEmailsSetFrequency = useRecordPostEmailsSetFrequency();
	const recordSiteUnsubscribed = useRecordSiteUnsubscribed();
	const recordSiteResubscribed = useRecordSiteResubscribed();
	const recordRecommendToggle = useRecordRecommendToggle();

	const unsubscribeCallback = () => {
		recordSiteUnsubscribed( {
			blog_id: blogIdForTracking,
			url,
			source: SOURCE_SUBSCRIPTIONS_SITE_LIST,
		} );
		dispatch(
			successNotice(
				translate( 'You have successfully unsubscribed from %(name)s.', { args: { name } } ),
				{
					id: siteUnsubscribedNoticeId,
					button: translate( 'Resubscribe' ),
					duration: 5000,
					onClick: () => {
						if ( unsubscribeInProgress.current ) {
							resubscribePending.current = true;
						} else {
							resubscribe( { blog_id: blogId, url, resubscribed: true } );
							dispatch( removeNotice( siteUnsubscribedNoticeId ) );
							scrollToFirstRow();

							recordSiteResubscribed( {
								blog_id: blogIdForTracking,
								url,
								source: SOURCE_SUBSCRIPTIONS_UNSUBSCRIBED_NOTICE,
							} );
						}
					},
				}
			)
		);
	};

	const performUnsubscribe = () => {
		unsubscribeInProgress.current = true;
		unsubscribeCallback();
		unsubscribe( {
			blog_id: blogId,
			subscriptionId: Number( subscriptionId ),
			url,
			doNotInvalidateSiteSubscriptions: true,
			onSuccess: () => {
				if ( url ) {
					markSiteSubscriptionUnfollowed( queryClient, url );
				} else {
					queryClient.invalidateQueries( { queryKey: getSiteSubscriptionsQueryKey() } );
				}
				unsubscribeInProgress.current = false;

				if ( resubscribePending.current ) {
					resubscribePending.current = false;
					resubscribe( {
						blog_id: blogId,
						url,
						doNotInvalidateSiteSubscriptions: true,
						resubscribed: true,
					} );
					recordSiteResubscribed( {
						blog_id: blogIdForTracking,
						url,
						source: SOURCE_SUBSCRIPTIONS_UNSUBSCRIBED_NOTICE,
					} );
				}
			},
		} );
	};

	const onUnsubscribe = () => {
		if ( is_paid_subscription && ! is_comp ) {
			setShowPaidConfirmModal( true );
			return;
		}
		performUnsubscribe();
	};

	const { isReaderPortal, isSubscriptionsPortal } = useSubscriptionManagerContext();

	const siteTitleUrl = useMemo( () => {
		if ( isReaderPortal ) {
			if ( resubscribed ) {
				// If the site was resubscribed, the id of the optmistic update is not the same as the id of the new subscription
				return `/reader/site/subscription/${ blogId }`;
			}

			return `/reader/subscriptions/${ subscriptionId }`;
		}

		if ( isSubscriptionsPortal ) {
			if ( isFeedOnly ) {
				// If it is a non-wpcom feed item, we want to open the reader's page for that feed
				return `/reader/feeds/${ feedId }`;
			}
			return `/subscriptions/site/${ blogId }`;
		}
	}, [
		blogId,
		feedId,
		isFeedOnly,
		isReaderPortal,
		isSubscriptionsPortal,
		resubscribed,
		subscriptionId,
	] );

	const handleNotifyMeOfNewPostsChange = ( send_posts: boolean ) => {
		// Update post notification settings
		updateNotifyMeOfNewPosts( {
			blog_id: blogIdForMutation,
			send_posts,
			subscriptionId: Number( subscriptionId ),
		} );

		// Record tracks event
		recordNotificationsToggle( send_posts, { blog_id: blogIdForTracking } );
	};

	const handleEmailMeNewPostsChange = ( send_posts: boolean ) => {
		// Update post emails settings
		updateEmailMeNewPosts( {
			blog_id: blogIdForMutation,
			send_posts,
			subscriptionId: Number( subscriptionId ),
		} );

		// Record tracks event
		recordPostEmailsToggle( send_posts, { blog_id: blogIdForTracking } );
	};

	const handleEmailMeNewCommentsChange = ( send_comments: boolean ) => {
		// Update comment emails settings
		updateEmailMeNewComments( {
			blog_id: blogIdForMutation,
			send_comments,
			subscriptionId: Number( subscriptionId ),
		} );

		// Record tracks event
		recordCommentEmailsToggle( send_comments, { blog_id: blogIdForTracking } );
	};

	const handleDeliveryFrequencyChange = ( delivery_frequency: Reader.EmailDeliveryFrequency ) => {
		// Update post emails delivery frequency
		updateDeliveryFrequency( {
			blog_id: blogIdForMutation,
			delivery_frequency,
			subscriptionId: Number( subscriptionId ),
		} );

		// Record tracks event
		recordPostEmailsSetFrequency( { blog_id: blogIdForTracking, delivery_frequency } );
	};

	const handleRecommendToggle = () => {
		const newRecommendedState = ! isRecommended;
		toggleRecommended();

		// Record tracks event
		recordRecommendToggle( newRecommendedState, { blog_id: blogIdForTracking } );
	};

	return (
		<HStack
			style={ style }
			ref={ forwardedRef }
			alignment="center"
			className="row site-subscription-row"
			role="row"
		>
			<div className="title-cell" role="cell">
				<Link
					className="title-icon"
					href={ siteTitleUrl }
					onClick={ () => {
						recordSiteIconClicked( {
							blog_id: blogIdForTracking,
							feed_id: feedIdForTracking,
							source: SOURCE_SUBSCRIPTIONS_SITE_LIST,
						} );
					} }
				>
					<SiteIcon lazy iconUrl={ site_icon } size={ 40 } alt={ name } />
				</Link>
				<div className="title-column">
					<Link
						className="title-name"
						href={ siteTitleUrl }
						onClick={ () => {
							recordSiteTitleClicked( {
								blog_id: blogIdForTracking,
								feed_id: feedIdForTracking,
								source: SOURCE_SUBSCRIPTIONS_SITE_LIST,
							} );
						} }
					>
						{ name }
						{ !! is_wpforteams_site && <span className="p2-label">P2</span> }

						{ !! is_paid_subscription && (
							<span className="paid-label">
								{ translate( 'Paid', { context: 'Label for a paid subscription plan' } ) }
							</span>
						) }

						{ !! is_comp && (
							<span className="comp-label">
								{ translate( 'Comp', {
									context: 'Label for a complimentary subscription',
									comment:
										'Short for "complimentary" — a free subscription granted by the site creator',
								} ) }
							</span>
						) }

						{ !! is_rss && <span className="rss-label">RSS</span> }
					</Link>
					<ExternalLink
						className="title-url"
						{ ...( url && { href: url } ) }
						target="_blank"
						onClick={ () => {
							recordSiteUrlClicked( {
								blog_id: blogIdForTracking,
								feed_id: feedIdForTracking,
								source: SOURCE_SUBSCRIPTIONS_SITE_LIST,
							} );
						} }
					>
						{ hostname }
					</ExternalLink>
				</div>
			</div>
			<div className="date-cell" role="cell">
				<TimeSince
					date={
						( date_subscribed.valueOf() ? date_subscribed : new Date( 0 ) ).toISOString?.() ??
						date_subscribed
					}
				/>
			</div>
			{ isLoggedIn && ! isCompactLayout && (
				<span className="new-posts-cell" role="cell">
					<SelectedNewPostDeliveryMethods
						isEmailMeNewPostsSelected={ !! delivery_methods.email?.send_posts }
						isNotifyMeOfNewPostsSelected={ !! delivery_methods.notification?.send_posts }
					/>
				</span>
			) }
			{ isLoggedIn && ! isCompactLayout && (
				<div className="new-comments-cell" role="cell">
					<InfoPopover
						position="top"
						icon={
							! delivery_methods.email?.send_comments ? (
								<Icon icon={ closeSmall } />
							) : (
								<Icon icon={ check } />
							)
						}
						className={ ! delivery_methods.email?.send_comments ? 'red' : 'green' }
						showOnHover
					>
						{ delivery_methods.email?.send_comments
							? translate( 'You will receive email notifications for new comments on this site.' )
							: translate(
									"You won't receive email notifications for new comments on this site."
								) }
					</InfoPopover>
				</div>
			) }
			<span className="email-frequency-cell" role="cell">
				{ deliveryFrequencyLabel }
			</span>
			{ isLoggedIn && ! isCompactLayout && (
				<div className="recommend-cell" role="cell">
					<FormToggle
						aria-label={ translate( 'Recommend this site to other users.' ) }
						id={ `recommend-toggle-${ blogId ?? 'unknown' }` }
						checked={ isRecommended }
						onChange={ handleRecommendToggle }
						disabled={ ! currentUserName || typeof currentUserName !== 'string' }
					/>
				</div>
			) }
			<div className="unsubscribe-action-cell" role="cell">
				<Button variant="tertiary" onClick={ onUnsubscribe } title={ translate( 'Unsubscribe' ) }>
					<Icon
						icon={ trash }
						css={ {
							color: 'var(--studio-gray-60) !important;',
						} }
					/>
				</Button>
			</div>
			<div className="actions-cell" role="cell">
				<SiteSettingsPopover
					// NotifyMeOfNewPosts
					notifyMeOfNewPosts={ !! delivery_methods.notification?.send_posts }
					onNotifyMeOfNewPostsChange={ handleNotifyMeOfNewPostsChange }
					updatingNotifyMeOfNewPosts={ updatingNotifyMeOfNewPosts }
					// EmailMeNewPosts
					emailMeNewPosts={ !! delivery_methods.email?.send_posts }
					updatingEmailMeNewPosts={ updatingEmailMeNewPosts }
					onEmailMeNewPostsChange={ handleEmailMeNewPostsChange }
					// DeliveryFrequency
					deliveryFrequency={
						( delivery_methods.email?.post_delivery_frequency ??
							Reader.EmailDeliveryFrequency.Instantly ) as Reader.EmailDeliveryFrequency
					}
					onDeliveryFrequencyChange={ handleDeliveryFrequencyChange }
					updatingFrequency={ updatingFrequency }
					// EmailMeNewComments
					emailMeNewComments={ !! delivery_methods.email?.send_comments }
					onEmailMeNewCommentsChange={ handleEmailMeNewCommentsChange }
					updatingEmailMeNewComments={ updatingEmailMeNewComments }
					onUnsubscribe={ onUnsubscribe }
					unsubscribing={ unsubscribing }
					blogId={ isFeedOnly ? undefined : sanitizedBlogId }
					feedId={ Number( feedId ) }
					subscriptionId={ Number( subscriptionId ) }
				/>
			</div>
			<UnsubscribePaidConfirmModal
				isVisible={ showPaidConfirmModal }
				siteName={ name }
				onCancel={ () => setShowPaidConfirmModal( false ) }
				onConfirm={ () => {
					setShowPaidConfirmModal( false );
					performUnsubscribe();
				} }
			/>
		</HStack>
	);
};

export default SiteSubscriptionRow;
