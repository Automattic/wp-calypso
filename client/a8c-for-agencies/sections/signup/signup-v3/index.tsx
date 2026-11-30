/**
 * The agency signup, behind the `a4a-signup-v3` flag: a brand column with the
 * pitch and testimonials on the left, and a three-step form over an A4A pattern
 * on the right.
 *
 * It owns its layout styles and ships a single light design, so it doesn't
 * import signup-v2's stylesheets.
 */
import { loadScript } from '@automattic/load-script';
import { useEffect } from 'react';
import A4ALogo from 'calypso/a8c-for-agencies/components/a4a-logo';
import { useDispatch } from 'calypso/state';
import { loadTrackingTool } from 'calypso/state/analytics/actions';
import useAgencySessionCheck from '../signup-v2/hooks/use-agency-session-check';
import SignupBackdrop from './components/signup-backdrop';
import SignupTestimonials from './components/signup-testimonials';
import useSuppressHelpCenter from './hooks/use-suppress-help-center';
import SignupForm from './signup-form';
import SignupPitch, { SignupPitchIntro, SignupPitchProof } from './signup-pitch';

import './style.scss';

export default function AgencySignupV3() {
	const dispatch = useDispatch();
	useSuppressHelpCenter();

	// Logged-in users who already have an agency are sent to the overview.
	const isCheckingSession = useAgencySessionCheck();

	useEffect( () => {
		// The same HubSpot and Hotjar scripts as the signup-v2 flow.
		loadScript( '//js.hs-scripts.com/45522507.js' );
		dispatch( loadTrackingTool( 'HotJar' ) );
	}, [ dispatch ] );

	return (
		<div className="a4a-signup-v3">
			<div className="a4a-signup-v3-layout">
				<aside className="a4a-signup-v3-sidebar">
					<A4ALogo
						fullA4AV2
						size={ 27 }
						colors={ { primary: 'currentColor', secondary: 'currentColor' } }
						className="a4a-signup-v3-logo"
					/>
					<SignupPitch />
					<SignupTestimonials />
				</aside>
				<main className="a4a-signup-v3-main">
					<SignupBackdrop />
					<div className="a4a-signup-v3-main-scroll">
						{ /* Below the sidebar's breakpoint: the intro above the form, the proof below. */ }
						<header className="a4a-signup-v3-compact-head">
							<A4ALogo
								fullA4AV2
								size={ 24 }
								colors={ { primary: 'currentColor', secondary: 'currentColor' } }
								className="a4a-signup-v3-logo"
							/>
							<SignupPitchIntro />
						</header>
						{ ! isCheckingSession && <SignupForm /> }
						<div className="a4a-signup-v3-compact-after">
							<SignupPitchProof />
							<SignupTestimonials />
						</div>
					</div>
				</main>
			</div>
		</div>
	);
}
