import { Outlet } from '@tanstack/react-router';
import { PageNoticesProvider } from '../components/page-layout';
import { AgencyNotices, SharedNoticesProvider } from './components/agency-notices';
import EmailVerificationNotice, { useEmailToVerify } from './components/email-verification-notice';
import PrototypeControls from './components/prototype-controls';
import CrossoverModalHost from './crossover';
import WelcomeNotice, { useWelcomeNoticeEligibility } from './dashboard-opt-in/welcome-notice';
import WooDownloadModalHost from './marketplace/purchases/woo-download';
import AgencyOnboardingTour from './onboarding-tour';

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
				<PrototypeControls />
			</PageNoticesProvider>
		</SharedNoticesProvider>
	);
}
