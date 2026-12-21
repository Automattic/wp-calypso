import { useTranslate } from 'i18n-calypso';
import { Comments } from 'calypso/landing/subscriptions/components/tab-views';
import SubscriptionsManagerWrapper from '../subscriptions-manager-wrapper';
import useUnsubscribedNotice from '../use-unsubscribed-notice';

const CommentSubscriptionsManager = () => {
	const translate = useTranslate();
	useUnsubscribedNotice();

	return (
		<>
			<div>
				<div>
					<SubscriptionsManagerWrapper
						headerText={ translate( 'Manage subscribed posts' ) }
						subHeaderText={ translate( 'Manage your site, RSS, and newsletter subscriptions.' ) }
					>
						<Comments />
					</SubscriptionsManagerWrapper>
				</div>
			</div>
		</>
	);
};

export default CommentSubscriptionsManager;
