import page from '@automattic/calypso-router';
import { useBreakpoint } from '@automattic/viewport-react';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, type JSX } from 'react';
import JetpackIcons from 'calypso/components/jetpack/jetpack-icons';
import SidebarPromo from 'calypso/dashboard/agency/components/sidebar-promo';
import Sidebar, {
	SidebarV2Main as SidebarMain,
	SidebarV2Footer as SidebarFooter,
	SidebarNavigator,
	SidebarNavigatorMenu,
	SidebarNavigatorMenuItem,
} from 'calypso/layout/sidebar-v2';
import { useDispatch, useSelector } from 'calypso/state';
import {
	hasFetchedAgency,
	isAgencyClientUser,
} from 'calypso/state/a8c-for-agencies/agency/selectors';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import { setLayoutFocus } from 'calypso/state/ui/layout-focus/actions';
import { CONTACT_URL_HASH_FRAGMENT } from '../a4a-contact-support-widget';
import ProvideFeedback from '../a4a-feedback/provide-feedback';
import { DashboardOptInLinkModal } from '../dashboard-opt-in-modal';
import { withOnboardingTour } from '../hoc/with-onboarding-tour';
import { A4A_DEV_TOOLS_LINK } from '../sidebar-menu/lib/constants';
import SidebarHeader from './header';
import ProfileDropdown from './header/profile-dropdown';

import './style.scss';

type Props = {
	className?: string;
	path: string;
	menuItems: {
		icon: JSX.Element;
		path: string;
		link: string;
		title: string;
		badge?: string;
		onClickMenuItem?: ( path: string ) => void;
		withChevron?: boolean;
		isExternalLink?: boolean;
		isSelected?: boolean;
		trackEventName?: string;
		trackEventProps?: { [ key: string ]: string };
	}[];
	title?: React.ReactNode;
	description?: string;
	backButtonProps?: {
		icon: JSX.Element;
		label: string;
		onClick: () => void;
	};
	withGetHelpLink?: boolean;
	withUserProfileFooter?: boolean;
};

const A4ASidebar = ( {
	className,
	path,
	menuItems,
	title,
	description,
	backButtonProps,
	withGetHelpLink,
	withUserProfileFooter,
}: Props ) => {
	const translate = useTranslate();
	const dispatch = useDispatch();
	// Until the agency loads, a client can't be told apart from an agency user.
	const hasFetched = useSelector( hasFetchedAgency );
	const isClientUser = useSelector( isAgencyClientUser );
	const showPromo = hasFetched && ! isClientUser;
	const currentRoute = useSelector( getCurrentRoute );

	const isNarrowView = useBreakpoint( '<660px' );

	const handleRecordTracksEvent = useCallback(
		( eventName: string, properties?: Record< string, unknown > ) => {
			dispatch( recordTracksEvent( eventName, properties ) );
		},
		[ dispatch ]
	);

	// When the sidebar is not displayed (narrow view), we need to set the layout focus to the preview.
	// This is because, on a narrow view, we want to display the sidebar to navigate to all available pages
	// rather than showing the default page of the nested sidebar directly.
	useEffect( () => {
		if ( path && isNarrowView ) {
			dispatch( setLayoutFocus( 'preview' ) );
		}
	}, [ dispatch, path, isNarrowView ] );

	return (
		<Sidebar className={ clsx( 'a4a-sidebar', className ) }>
			<SidebarHeader withProfileDropdown={ ! withUserProfileFooter } />

			<SidebarMain>
				<SidebarNavigator initialPath={ path }>
					<SidebarNavigatorMenu
						path={ path }
						title={ title }
						description={ description }
						backButtonProps={ backButtonProps }
					>
						{ menuItems.map( ( item ) => (
							<SidebarNavigatorMenuItem
								key={ item.link }
								{ ...item }
								onClickMenuItem={ ( path ) => {
									if ( item.trackEventName ) {
										dispatch( recordTracksEvent( item.trackEventName, item.trackEventProps ) );
									}

									item.onClickMenuItem?.( path );
								} }
							/>
						) ) }
					</SidebarNavigatorMenu>
				</SidebarNavigator>
			</SidebarMain>

			{ showPromo && (
				<SidebarPromo
					tone="dark"
					devToolsHref={ A4A_DEV_TOOLS_LINK }
					pathname={ currentRoute }
					recordTracksEvent={ handleRecordTracksEvent }
				/>
			) }

			<SidebarFooter className="a4a-sidebar__footer">
				<ul>
					{ withGetHelpLink && (
						<SidebarNavigatorMenuItem
							title={ translate( 'Get help', {
								comment: 'A4A sidebar navigation item',
							} ) }
							link=""
							path=""
							icon={ <JetpackIcons icon="help" /> }
							onClickMenuItem={ () => {
								page( CONTACT_URL_HASH_FRAGMENT );
								dispatch(
									recordTracksEvent( 'calypso_a4a_sidebar_menu_click', {
										menu_item: 'A4A / Support',
									} )
								);
							} }
						/>
					) }

					{ withUserProfileFooter && <ProfileDropdown dropdownPosition="up" /> }
				</ul>
			</SidebarFooter>

			<ProvideFeedback />
			<DashboardOptInLinkModal />
		</Sidebar>
	);
};

export default withOnboardingTour( A4ASidebar );
