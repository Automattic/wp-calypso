import { isWpError } from '@automattic/api-core';
import {
	queryClient,
	revokeAccountSessionMutation,
	userSettingsQuery,
	ACCOUNT_SESSIONS_PER_PAGE,
	accountSessionsQuery,
	accountSessionsQueryKey,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataViews } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { desktop, globe, mobile, tablet } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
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
import { reauthRequiredLink, wpcomLink } from '../../../../../utils/link';
import { securitySessionsRoute } from './route';
import type { AccountSession } from '@automattic/api-core';

function getDeviceIcon( platform: string ) {
	switch ( platform ) {
		case 'iOS':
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
		render: ( { item }: { item: { platform: string } } ) => (
			<Stack align="center" justify="center" style={ { width: '100%', height: '100%' } }>
				<Icon icon={ getDeviceIcon( item.platform ) } size={ 24 } />
			</Stack>
		),
	},
	{ id: 'description', label: __( 'Details' ) },
	{ id: 'device', label: __( 'Devices and apps' ) },
	{ id: 'location', label: __( 'Locations' ) },
	{ id: 'date', label: __( 'Date' ) },
].map( ( field ) => ( { ...field, enableSorting: false, enableHiding: false } ) );

function getLogoutMessage( isCurrent: boolean | null, isService: boolean ) {
	if ( isService ) {
		return __( 'Logging out this service session won’t revoke mobile app access.' );
	}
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

function getExpiry( session: AccountSession ) {
	return session.expires_at === null ? Infinity : Date.parse( session.expires_at );
}

function ActiveSessions() {
	const isNarrow = useViewportMatch( 'xlarge', '<' );
	const { page } = securitySessionsRoute.useLoaderDeps();
	const navigate = securitySessionsRoute.useNavigate();
	const { data, error } = useSuspenseQuery( accountSessionsQuery( page ) );
	const locale = useIntlLocale();
	const dateFormat = new Intl.DateTimeFormat( locale, { dateStyle: 'medium', timeStyle: 'short' } );
	const countries = new Intl.DisplayNames( locale, { type: 'region' } );
	const activeSessions = data.sessions.filter(
		( session ) =>
			( session.type === 'mobile_app' || session.active ) && getExpiry( session ) > Date.now()
	);
	const nextExpiry = Math.min( ...activeSessions.map( getExpiry ) );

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
				accountSessionsQuery( page ).queryKey,
				( current ) =>
					current && {
						...current,
						sessions: current.sessions.filter( ( session ) => getExpiry( session ) > Date.now() ),
					}
			);
			queryClient.invalidateQueries( { queryKey: accountSessionsQueryKey } );
		};
		expire();
		return () => clearTimeout( timer );
	}, [ nextExpiry, page ] );

	const noLocation = isNarrow ? '' : '—';
	const sessions = activeSessions.map( ( session, index ) => {
		const { device, country_code, region, login_at, session_id, is_current } = session;
		const platform = device.platform === 'Macintosh' ? 'macOS' : device.platform || '';
		if ( session.type === 'mobile_app' ) {
			return {
				id: `app-${ page }-${ index }`,
				sessionId: null,
				isCurrent: null,
				isService: false,
				platform,
				device: session.app,
				description: [ __( 'Authorized app' ), platform ].filter( Boolean ).join( ' · ' ),
				location: noLocation,
				date: sprintf(
					/* translators: %s is the date and time the app was authorized. */
					__( 'Authorized %s' ),
					dateFormat.format( new Date( session.authorized_at ) )
				),
			};
		}

		const isService = session.type === 'service';
		const canRevoke = session.can_revoke ?? session.type === undefined;
		const country =
			country_code && /^[a-z]{2}$/i.test( country_code ) ? countries.of( country_code ) : null;
		const browser =
			device.browser &&
			[ device.browser, device.version?.split( '.' )[ 0 ] ].filter( Boolean ).join( ' ' );
		return {
			id: session_id || String( index ),
			sessionId: canRevoke ? session_id : null,
			isCurrent: is_current,
			isService,
			platform,
			device: isService ? __( 'Service session' ) : platform || browser || __( 'Unknown device' ),
			description: [ ( isService || platform ) && browser, is_current && __( 'Current session' ) ]
				.filter( Boolean )
				.join( ' · ' ),
			location: isService
				? noLocation
				: [ region, country ].filter( Boolean ).join( ', ' ) || __( 'Location unavailable' ),
			date: login_at
				? sprintf(
						/* translators: %s is the date and time the session started. */
						__( 'Signed in %s' ),
						dateFormat.format( new Date( login_at ) )
					)
				: __( 'Sign-in time unavailable' ),
		};
	} );

	const [ selectedId, setSelectedId ] = useState< string >();
	const selected = sessions.find( ( session ) => session.sessionId && session.id === selectedId );
	const { mutate, isPending } = useMutation( {
		...withSnackbar( revokeAccountSessionMutation(), {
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

	if ( isWpError( error ) && ( error.statusCode === 401 || error.statusCode === 403 ) ) {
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
			<DataViewsCard>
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
						perPage: ACCOUNT_SESSIONS_PER_PAGE,
						titleField: 'device',
						descriptionField: 'description',
						showDescription: true,
						mediaField: 'icon',
						showMedia: true,
						fields: [ 'location', 'date' ],
						...( isNarrow
							? { type: 'list' as const }
							: {
									type: 'table' as const,
									layout: {
										enableMoving: false,
										aspectRatio: '1/1',
										styles: { location: { width: '28%' }, date: { width: '28%' } },
									},
								} ),
					} }
					defaultLayouts={ { table: {}, list: {} } }
					onChangeView={ ( { page: nextPage } ) =>
						navigate( { search: { page: nextPage === 1 ? undefined : nextPage } } )
					}
					paginationInfo={ { totalItems: data.totalItems, totalPages: data.totalPages } }
					empty={ __( 'No active sessions or authorized apps found.' ) }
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
					{ [
						selected.device,
						selected.description,
						! selected.isService && selected.location,
						selected.date,
					]
						.filter( Boolean )
						.join( ' · ' ) }
					<br />
					<br />
					<span>{ getLogoutMessage( selected.isCurrent, selected.isService ) }</span>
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
			size={ twoStepEnabled ? 'large' : 'small' }
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Active sessions' ) }
					description={ __(
						'Review signed-in browsers, services, and authorized mobile apps. Locations are approximate. An app authorization can cover multiple devices and doesn’t indicate recent use.'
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
		queryClient.removeQueries( { queryKey: accountSessionsQueryKey } );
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
