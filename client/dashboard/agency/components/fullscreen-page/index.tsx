import { AutomatticLogo } from '@automattic/components/src/logos/automattic-logo';
import { useLocation } from '@tanstack/react-router';
import { __, isRTL } from '@wordpress/i18n';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import RouterLinkButton from '../../../components/router-link-button';
import './style.scss';

/**
 * The search for a link to a full-screen page, so its Back link returns to the current page.
 */
export function useBackHereSearch() {
	const location = useLocation();
	return { from: location.pathname + location.searchStr };
}

/**
 * A page that takes the whole screen (an `isFullscreen` route), with the logo and a Back link
 * in place of the sidebar.
 */
export default function FullscreenPage( {
	backTo,
	children,
}: {
	backTo: string;
	children: React.ReactNode;
} ) {
	return (
		<div className="agency-fullscreen-page">
			<Stack
				gap="xl"
				align="center"
				justify="flex-start"
				className="agency-fullscreen-page__top-bar"
			>
				<AutomatticLogo width={ 183 } height={ 40 } />
				<RouterLinkButton
					to={ backTo }
					variant="link"
					icon={ isRTL() ? chevronRight : chevronLeft }
				>
					{ __( 'Back' ) }
				</RouterLinkButton>
			</Stack>
			{ children }
		</div>
	);
}
