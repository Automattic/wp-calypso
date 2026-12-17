import { useState } from 'react';
import { referralsRoute } from '../../../../app-a4a/routes/referrals/route';
import MilestoneFeedbackModal from '../../../milestone-feedback/components/milestone-feedback-modal';
import { useMilestoneFeedback } from '../../../milestone-feedback/hooks/use-milestone-feedback';

/**
 * Asks about the partner's first referral when the referral checkout returns
 * here with the referral it just created. Partners who already answered or
 * skipped it, here or in the previous dashboard, are not asked again.
 */
export default function NewReferralFeedback() {
	const { new_referral_order_email: email, flow_type: referralFlow } = referralsRoute.useSearch();
	const { shouldAsk } = useMilestoneFeedback( 'referral-completed' );
	// The answer is saved in the background; until it lands, `shouldAsk` still says yes.
	const [ isClosed, setIsClosed ] = useState( false );

	if ( ! email || ! shouldAsk || isClosed ) {
		return null;
	}

	return (
		<MilestoneFeedbackModal
			type="referral-completed"
			args={ { email, referralFlow } }
			onClose={ () => setIsClosed( true ) }
		/>
	);
}
