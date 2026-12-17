import { Outlet } from '@tanstack/react-router';
import { AgencyNotices, SharedNoticesProvider } from '../../agency/components/agency-notices';
import EmailVerificationNotice, {
	useEmailToVerify,
} from '../../agency/components/email-verification-notice';
import CrossoverModalHost from '../../agency/crossover/components/crossover';
import WelcomeNotice, {
	useWelcomeNoticeEligibility,
} from '../../agency/dashboard-opt-in/components/welcome-notice';
import WooDownloadModalHost from '../../agency/licenses/components/woo-download';
import AgencyOnboardingTour from '../../agency/onboarding-tour/components/onboarding-tour';
import { PageNoticesProvider } from '../../components/page-layout';

// Pages with notices of their own get the shared ones through `AgencyNotices`.
export default function AgencyLayout() {
	const { emailToVerify, isLoading } = useEmailToVerify();
	const welcomeNotice = useWelcomeNoticeEligibility();

	return (
		<SharedNoticesProvider
			candidates={ [
				{
					id: 'email-verification',
					isEligible: !! emailToVerify,
					isLoading,
					notice: <EmailVerificationNotice />,
				},
				{
					id: 'new-dashboard-welcome',
					isEligible: welcomeNotice.isEligible,
					isLoading: welcomeNotice.isLoading,
					notice: <WelcomeNotice />,
				},
			] }
		>
			<PageNoticesProvider notices={ <AgencyNotices /> }>
				<AgencyOnboardingTour>
					<Outlet />
				</AgencyOnboardingTour>
				<CrossoverModalHost />
				<WooDownloadModalHost />
			</PageNoticesProvider>
		</SharedNoticesProvider>
	);
}
