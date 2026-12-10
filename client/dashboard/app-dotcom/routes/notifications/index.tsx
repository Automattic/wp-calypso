import config from '@automattic/calypso-config';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { VisuallyHidden } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import wpcom from 'calypso/lib/wp';
import NotificationsFallbackNotice from '../../../account/components/notifications-fallback-notice';
import NotificationsFeedbackNotice from '../../../account/components/notifications-feedback-notice';
import { useAnalytics } from '../../../app/analytics';
import { useConsumeSearchParams } from '../../../app/hooks/use-consume-search-params';
import { useLocale } from '../../../app/locale';
import { notificationsRoute } from '../../../app/router/notifications';
import { Card } from '../../../components/card';
import EmptyState from '../../../components/empty-state';
import PageLayout from '../../../components/page-layout';

import './style.scss';

// The bell sends users here with this marker when the notifications panel can't load on the page they're on.
const FALLBACK_PARAM = 'notifications_fallback';

const NotificationsInbox = lazy( () => import( '@automattic/notifications/src/inbox' ) );

export default function Notifications() {
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();
	const locale = useLocale();
	const { filter } = notificationsRoute.useSearch();
	const handedOffNoteId = useRouterState( {
		select: ( state ) => state.location.state.notificationsNoteId,
	} );
	// A panel outside the Dashboard opens this page in a new tab, where there is no history entry to hand its note over in.
	// The list's first load can end before the arrival is recorded, so its result waits for it.
	const fallbackEvents = useRef< { arrived: boolean; loadResult?: 'loaded' | 'failed' } >( {
		arrived: false,
	} );
	const recordFallbackLoad = ( result: 'loaded' | 'failed' ) =>
		recordTracksEvent( 'calypso_dashboard_notifications_fallback_load', {
			surface: 'dashboard_page',
			result,
		} );
	// One hook for both keys, so they leave the URL in one navigation.
	const { note: linkedNote, [ FALLBACK_PARAM ]: fallback } = useConsumeSearchParams(
		[ 'note', FALLBACK_PARAM ],
		{
			onConsume: ( params ) => {
				if ( params[ FALLBACK_PARAM ] !== '1' || fallbackEvents.current.arrived ) {
					return;
				}
				fallbackEvents.current.arrived = true;
				recordTracksEvent( 'calypso_dashboard_notifications_fallback_arrival', {
					surface: 'dashboard_page',
				} );
				if ( fallbackEvents.current.loadResult ) {
					recordFallbackLoad( fallbackEvents.current.loadResult );
				}
			},
		}
	);
	const isFallbackArrival = fallback === '1';
	// The inbox matches the selection to loaded notes by their ID as text, so `042` would never match note 42.
	const linkedNoteId = linkedNote && /^[1-9]\d*$/.test( linkedNote ) ? linkedNote : undefined;
	const [ noteId, setSelectedNoteId ] = useState( handedOffNoteId ?? linkedNoteId );
	const isSmallViewport = useViewportMatch( 'large', '<' );

	useEffect( () => {
		if ( handedOffNoteId ) {
			navigate( { to: notificationsRoute.fullPath, search: true, state: {}, replace: true } );
		}
	}, [ handedOffNoteId, navigate ] );

	const setFilterName = ( filterName: string ) => {
		setSelectedNoteId( undefined );
		navigate( {
			to: notificationsRoute.fullPath,
			search: { filter: filterName === 'all' ? undefined : filterName },
			replace: true,
		} );
	};

	return (
		<PageLayout size="large">
			<div className="dashboard-notifications-page">
				{ isFallbackArrival && <NotificationsFallbackNotice /> }
				{ config.isEnabled( 'dashboard/notifications-feedback-notice' ) && (
					<NotificationsFeedbackNotice />
				) }
				<div className="dashboard-notifications-page__inbox">
					<Suspense fallback={ null }>
						<NotificationsInbox
							wpcom={ wpcom }
							locale={ locale }
							filterName={ filter }
							setFilterName={ setFilterName }
							selectedNoteId={ noteId }
							setSelectedNoteId={ setSelectedNoteId }
							onViewSettings={ () => navigate( { to: '/me/notifications' } ) }
							isMarkAsUnreadEnabled={ config.isEnabled( 'notifications/mark-as-unread' ) }
							tracksSurface="dashboard_page"
							onFirstLoad={ ( result ) => {
								if ( ! isFallbackArrival ) {
									return;
								}
								if ( fallbackEvents.current.arrived ) {
									recordFallbackLoad( result );
								} else {
									fallbackEvents.current.loadResult = result;
								}
							} }
							renderLayout={ ( { list, detail } ) => {
								// A narrow screen hides the list behind the open note instead of unmounting it, so
								// the list can put the focus back on the note's row when the note closes.
								const listPane = (
									<div
										className="dashboard-notifications-inbox__list"
										hidden={ isSmallViewport && !! detail }
									>
										{ list }
									</div>
								);
								const detailPane = detail && (
									<div className="dashboard-notifications-inbox__detail">{ detail }</div>
								);
								const emptyDetailPane = ! noteId && (
									<div className="dashboard-notifications-inbox__detail is-empty">
										<EmptyState>
											<EmptyState.Header>
												<EmptyState.Title>{ __( 'No notification selected' ) }</EmptyState.Title>
												<EmptyState.Description>
													{ __( 'Select a notification from the list to read it here.' ) }
												</EmptyState.Description>
											</EmptyState.Header>
										</EmptyState>
									</div>
								);

								return (
									<Card className="dashboard-notifications-inbox">
										{ isSmallViewport ? (
											<>
												{ detailPane && (
													<VisuallyHidden as="h1">{ __( 'Notifications' ) }</VisuallyHidden>
												) }
												{ listPane }
												{ detailPane }
											</>
										) : (
											<div className="dashboard-notifications-inbox__panes">
												{ listPane }
												{ detailPane || emptyDetailPane }
											</div>
										) }
									</Card>
								);
							} }
						/>
					</Suspense>
				</div>
			</div>
		</PageLayout>
	);
}
