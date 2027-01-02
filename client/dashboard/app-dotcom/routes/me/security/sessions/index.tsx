import { isWpError } from '@automattic/api-core';
import {
	queryClient,
	revokeWebSessionMutation,
	userSettingsQuery,
	WEB_SESSIONS_PER_PAGE,
	webSessionsQuery,
	webSessionsQueryKey,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataViews } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { desktop, globe, mobile, tablet } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import UnknownError from '../../../../../app/500';
import { redirectAfterSessionEnd } from '../../../../../app/auth';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { useIntlLocale } from '../../../../../app/locale';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import ConfirmModal from '../../../../../components/confirm-modal';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import Notice, { RouterNoticeActionLink } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { Text } from '../../../../../components/text';
import { reauthRequiredLink, wpcomLink } from '../../../../../utils/link';
import { securitySessionsRoute } from './route';

function getDeviceIcon( platform: string ) {
	switch ( platform ) {
		case 'iPhone':
		case 'iPod':
		case 'Android':
		case 'Windows Phone':
			return mobile;
		case 'iPad':
		case 'Kindle Fire':
			return tablet;
		case 'macOS':
		case 'Windows':
		case 'Linux':
		case 'Chrome OS':
			return desktop;
		default:
			return globe;
	}
}

const fields = [
	{
		id: 'icon',
		render: ( { item }: { item: { device: string } } ) => (
			<Stack align="center" justify="center" style={ { width: '100%', height: '100%' } }>
				<Icon icon={ getDeviceIcon( item.device ) } size={ 24 } />
			</Stack>
		),
	},
	{
		id: 'device',
		label: __( 'Device' ),
		render: ( { item }: { item: { device: string; isCurrent: boolean | null } } ) => (
			<Stack align="center" gap="sm" wrap="wrap">
				<span>{ item.device }</span>
				{ item.isCurrent && <Badge intent="informational">{ __( 'Current session' ) }</Badge> }
			</Stack>
		),
	},
	{
		id: 'browser',
		// The default renderer has a shorter line height, which misaligns it with the location.
		render: ( { item }: { item: { browser: string | null } } ) => <span>{ item.browser }</span>,
	},
	{
		id: 'login',
		label: __( 'Signed in' ),
		render: ( { item }: { item: { login: string; location: string } } ) => (
			<Stack direction="column">
				<span>{ item.login }</span>
				<span style={ { whiteSpace: 'normal' } }>{ item.location }</span>
			</Stack>
		),
	},
].map( ( field ) => ( { ...field, enableSorting: false, enableHiding: false } ) );

function getLogoutMessage( isCurrent: boolean | null ) {
	if ( isCurrent ) {
		return __( 'You’ll be logged out of this browser and will need to sign in again.' );
	}
	if ( isCurrent === false ) {
		return __( 'The selected browser will need to sign in again. You’ll stay signed in here.' );
	}
	return __(
		'The selected browser will need to sign in again. If this is your current session, you’ll be logged out here too.'
	);
}

function sessionAccessError( error: unknown ) {
	if ( ! isWpError( error ) ) {
		return;
	}
	const code = error.code ?? error.error;
	if ( code === 'reauthorization_required' || code === 'two_step_required' ) {
		return code;
	}
}

function ActiveSessions() {
	const isNarrow = useViewportMatch( 'large', '<' );
	const { page } = securitySessionsRoute.useLoaderDeps();
	const navigate = securitySessionsRoute.useNavigate();
	const { data, error } = useSuspenseQuery( webSessionsQuery( page ) );
	const locale = useIntlLocale();
	const dateFormat = new Intl.DateTimeFormat( locale, { dateStyle: 'medium', timeStyle: 'short' } );
	const countries = new Intl.DisplayNames( locale, { type: 'region' } );
	const activeSessions = data.sessions.filter(
		( session ) => session.active && Date.parse( session.expires_at ) > Date.now()
	);
	const nextExpiry = Math.min(
		...activeSessions.map( ( session ) => Date.parse( session.expires_at ) )
	);

	useEffect( () => {
		if ( ! Number.isFinite( nextExpiry ) ) {
			return;
		}

		let timer: ReturnType< typeof setTimeout >;
		const expire = () => {
			const delay = nextExpiry - Date.now();
			if ( delay > 0 ) {
				timer = setTimeout( expire, Math.min( delay, 2_147_483_647 ) );
				return;
			}
			queryClient.setQueryData< typeof data >(
				webSessionsQuery( page ).queryKey,
				( current ) =>
					current && {
						...current,
						sessions: current.sessions.filter(
							( session ) => Date.parse( session.expires_at ) > Date.now()
						),
					}
			);
			queryClient.invalidateQueries( { queryKey: webSessionsQueryKey } );
		};
		expire();
		return () => clearTimeout( timer );
	}, [ nextExpiry, page ] );

	const sessions = activeSessions.map(
		( { device, country_code, region, login_at, session_id, is_current }, index ) => {
			const country =
				country_code && /^[a-z]{2}$/i.test( country_code ) ? countries.of( country_code ) : null;
			const platform = device.platform === 'Macintosh' ? 'macOS' : device.platform;
			const browser =
				device.browser &&
				[ device.browser, device.version?.split( '.' )[ 0 ] ].filter( Boolean ).join( ' ' );
			return {
				id: session_id || String( index ),
				sessionId: session_id,
				isCurrent: is_current,
				device: platform || browser || __( 'Unknown device' ),
				browser: platform && browser,
				location:
					[ region, country ].filter( Boolean ).join( ', ' ) || __( 'Location unavailable' ),
				login: login_at
					? dateFormat.format( new Date( login_at ) )
					: __( 'Sign-in time unavailable' ),
			};
		}
	);

	const [ selectedId, setSelectedId ] = useState< string >();
	const selected = sessions.find( ( session ) => session.id === selectedId );
	const { mutate, isPending } = useMutation( {
		...withSnackbar( revokeWebSessionMutation(), {
			success: ( _, { isCurrent } ) => ( isCurrent ? undefined : __( 'Session logged out.' ) ),
			error: ( error ) => {
				if ( sessionAccessError( error ) ) {
					return;
				}
				return isWpError( error ) && error.statusCode === 404
					? __( 'This session has already ended.' )
					: __( 'Could not log out this session. Please try again.' );
			},
		} ),
		networkMode: 'always',
		throwOnError: ( error ) => Boolean( sessionAccessError( error ) ),
		onSuccess: ( _, { isCurrent } ) => {
			if ( isCurrent ) {
				return redirectAfterSessionEnd( config( 'wpcom_login_url' ) || wpcomLink( '/log-in' ) );
			}
		},
	} );

	useEffect( () => {
		if ( page > 1 && page > data.totalPages ) {
			navigate( {
				search: { page: data.totalPages > 1 ? data.totalPages : undefined },
				replace: true,
			} );
		}
	}, [ page, data.totalPages, navigate ] );

	if (
		error &&
		( ! activeSessions.length ||
			( isWpError( error ) && ( error.statusCode === 401 || error.statusCode === 403 ) ) )
	) {
		throw error;
	}

	const confirmLogout = () => {
		if ( ! selected?.sessionId || isPending ) {
			return;
		}
		mutate(
			{ id: selected.sessionId, isCurrent: selected.isCurrent },
			{
				onSettled: () => setSelectedId( undefined ),
			}
		);
	};

	return (
		<>
			<DataViewsCard hasVisibleActions>
				<DataViews
					data={ sessions }
					fields={ fields }
					actions={ [
						{
							id: 'logout',
							label: __( 'Log out' ),
							isEligible: ( item ) => Boolean( item.sessionId ),
							isPrimary: true,
							callback: ( [ item ] ) => setSelectedId( item.id ),
						},
					] }
					view={ {
						page,
						perPage: WEB_SESSIONS_PER_PAGE,
						titleField: 'device',
						descriptionField: 'browser',
						showDescription: true,
						mediaField: 'icon',
						showMedia: true,
						fields: [ 'login' ],
						...( isNarrow
							? { type: 'list' as const }
							: {
									type: 'table' as const,
									layout: {
										enableMoving: false,
										aspectRatio: '1/1',
										styles: { login: { width: '40%' } },
									},
								} ),
					} }
					defaultLayouts={ { table: {}, list: {} } }
					onChangeView={ ( { page: nextPage } ) =>
						navigate( { search: { page: nextPage === 1 ? undefined : nextPage } } )
					}
					paginationInfo={ { totalItems: data.totalItems, totalPages: data.totalPages } }
					empty={ __( 'No active web sessions found.' ) }
				>
					<DataViews.Layout />
					<DataViews.Pagination className="dataviews-footer" />
				</DataViews>
			</DataViewsCard>
			{ selected && (
				<ConfirmModal
					isOpen
					title={ __( 'Log out this session?' ) }
					__experimentalHideHeader={ false }
					isDismissible={ ! isPending }
					onCancel={ () => ! isPending && setSelectedId( undefined ) }
					onConfirm={ confirmLogout }
					confirmButtonProps={ {
						label: __( 'Log out' ),
						isBusy: isPending,
						disabled: isPending,
						isDestructive: true,
					} }
				>
					<Stack direction="column" gap="lg" render={ <span /> }>
						<Stack direction="column" gap="xs" render={ <span /> }>
							<Text variant="heading-md">
								{ [ selected.device, selected.browser ].filter( Boolean ).join( ' · ' ) }
							</Text>
							<Text tone="muted">{ selected.login }</Text>
							<Text tone="muted">{ selected.location }</Text>
						</Stack>
						<span>{ getLogoutMessage( selected.isCurrent ) }</span>
					</Stack>
				</ConfirmModal>
			) }
		</>
	);
}

export default function SecuritySessionsScreen() {
	const router = useRouter();
	const { twoStepEnabled: loaderEnabled } = securitySessionsRoute.useLoaderData();
	const { data: settings } = useSuspenseQuery( userSettingsQuery() );
	const twoStepEnabled = Boolean( settings.two_step_enabled );

	useEffect( () => {
		if ( twoStepEnabled !== loaderEnabled ) {
			router.invalidate();
		}
	}, [ twoStepEnabled, loaderEnabled, router ] );

	if ( twoStepEnabled && ! loaderEnabled ) {
		return null;
	}

	return <SessionsPage twoStepEnabled={ twoStepEnabled } />;
}

function SessionsPage( { twoStepEnabled }: { twoStepEnabled: boolean } ) {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Active sessions' ) }
					description={ __(
						'Review the browsers signed in to your account. Locations are approximate and may be affected by a VPN.'
					) }
				/>
			}
		>
			{ twoStepEnabled ? (
				<ActiveSessions />
			) : (
				<Notice
					variant="warning"
					actions={
						<RouterNoticeActionLink to="/me/security/two-step-auth">
							{ __( 'Set up two-step authentication' ) }
						</RouterNoticeActionLink>
					}
				>
					{ __( 'Enable two-step authentication to review your active sessions.' ) }
				</Notice>
			) }
		</PageLayout>
	);
}

function TwoStepRequired() {
	const router = useRouter();
	const { data, isFetchedAfterMount, isSuccess } = useQuery( {
		...userSettingsQuery(),
		refetchOnMount: false,
	} );

	useEffect( () => {
		if ( isFetchedAfterMount && isSuccess && data.two_step_enabled ) {
			router.invalidate();
		}
	}, [ isFetchedAfterMount, isSuccess, data, router ] );

	return <SessionsPage twoStepEnabled={ false } />;
}

export function SessionsError( { error }: { error: unknown } ) {
	const code = sessionAccessError( error );
	useEffect( () => {
		queryClient.removeQueries( { queryKey: webSessionsQueryKey } );
		if ( code === 'reauthorization_required' ) {
			browserLocation.assign( reauthRequiredLink() );
		}
	}, [ code ] );

	if ( code === 'reauthorization_required' ) {
		return null;
	}
	if ( code === 'two_step_required' ) {
		return <TwoStepRequired />;
	}
	return <UnknownError error={ error } />;
}
