import { PlanExpiryNotice } from '../plan-expiry-notice';
import { AtomicRevivalNotice } from './atomic-revival-notice';
import { SiteRevertedNotice } from './site-reverted-notice';
import { useExpiryNoticeDismissal } from './use-expiry-notice-dismissal';
import type { SiteExpiryNoticeState, SiteExpiryPurchaseState } from './use-site-expiry-notice';

export interface SiteExpiryNoticeBannerProps {
	siteId: number;
	state: SiteExpiryNoticeState;
	locale: string;
	surface: string;
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
	eventProperties?: Record< string, unknown >;
	renewReturnUrl?: string;
	viewOtherPlansUrl?: string;
	/** Plan grid for the renew-plan step. Falls back to `viewOtherPlansUrl`. */
	renewPlanUrl?: string;
	restoreBackupUrl?: string;
	onActivateHosting?: () => void;
	onContactSupport?: ( message: string ) => void;
}

/**
 * The sitewide plan-expiry banner. Never decides visibility itself; the one time
 * it renders nothing is the arbiter's sanctioned in-session dismissal.
 */
export function SiteExpiryNoticeBanner( {
	siteId,
	state,
	locale,
	surface,
	recordTracksEvent,
	eventProperties,
	renewReturnUrl,
	viewOtherPlansUrl,
	renewPlanUrl,
	restoreBackupUrl,
	onActivateHosting,
	onContactSupport,
}: SiteExpiryNoticeBannerProps ) {
	if ( state.kind === 'revival' ) {
		return (
			<AtomicRevivalNotice
				siteId={ siteId }
				state={ state }
				surface={ surface }
				recordTracksEvent={ recordTracksEvent }
				eventProperties={ eventProperties }
				renewPlanUrl={ renewPlanUrl ?? viewOtherPlansUrl }
				restoreBackupUrl={ restoreBackupUrl }
				onActivateHosting={ onActivateHosting }
				onContactSupport={ onContactSupport }
			/>
		);
	}

	if ( state.kind === 'reverted' ) {
		return (
			<SiteRevertedNotice
				siteId={ siteId }
				state={ state }
				surface={ surface }
				recordTracksEvent={ recordTracksEvent }
				eventProperties={ eventProperties }
				onContactSupport={ onContactSupport }
			/>
		);
	}

	return (
		<SitePlanExpiryNotice
			siteId={ siteId }
			state={ state }
			locale={ locale }
			surface={ surface }
			recordTracksEvent={ recordTracksEvent }
			eventProperties={ eventProperties }
			renewReturnUrl={ renewReturnUrl }
			viewOtherPlansUrl={ viewOtherPlansUrl }
		/>
	);
}

function SitePlanExpiryNotice( {
	siteId,
	state,
	recordTracksEvent,
	...props
}: Omit<
	SiteExpiryNoticeBannerProps,
	'state' | 'onContactSupport' | 'renewPlanUrl' | 'restoreBackupUrl' | 'onActivateHosting'
> & {
	state: SiteExpiryPurchaseState;
} ) {
	const { isDismissed, dismiss } = useExpiryNoticeDismissal(
		siteId,
		state.dismissMetaKey,
		recordTracksEvent
	);
	if ( isDismissed ) {
		return null;
	}
	return (
		<PlanExpiryNotice
			{ ...props }
			purchase={ state.purchase }
			scope="sitewide"
			isPlanOwner={ state.isPlanOwner }
			recordTracksEvent={ recordTracksEvent }
			onClose={ dismiss }
		/>
	);
}
