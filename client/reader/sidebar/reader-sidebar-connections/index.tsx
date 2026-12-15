import {
	useConnectionsQuery,
	useFediverseConnectionsQuery,
	useMastodonConnectionsQuery,
} from '@automattic/api-queries';
import page from '@automattic/calypso-router';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useMemo, useRef } from 'react';
import ExpandableSidebarMenu from 'calypso/layout/sidebar/expandable';
import { DEFAULT_ATMOSPHERE_TAB } from 'calypso/reader/atmosphere/helper';
import { DEFAULT_FEDIVERSE_TAB } from 'calypso/reader/fediverse/helper';
import { DEFAULT_MASTODON_TAB } from 'calypso/reader/mastodon/helper';
import { MenuItem, MenuItemLink } from 'calypso/reader/sidebar/menu';
import { SocialAddAccountMenuItem } from 'calypso/reader/sidebar/social';
import { useDispatch, useSelector } from 'calypso/state';
import { hasReceivedRemotePreferences } from 'calypso/state/preferences/selectors';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import {
	openReaderSidebarConnections,
	toggleReaderSidebarConnections,
} from 'calypso/state/reader-ui/sidebar/actions';
import {
	hasConnectionsOpenPreference,
	isConnectionsOpen,
} from 'calypso/state/reader-ui/sidebar/selectors';
import { ConnectionMenuItem } from './connection-menu-item';
import type { ConnectionProtocol, UnifiedConnection } from './types';
import type {
	AtmosphereConnection,
	FediverseConnection,
	MastodonConnection,
} from '@automattic/api-core';

import './style.scss';

interface Props {
	path: string;
}

const BASE_PATH = '/reader/connections';
const NEW_CONNECTION_PATH = `${ BASE_PATH }/new`;
const CONNECTION_DISPLAY_CUTOFF = 10;
const PROTOCOL_PATHS: Record< ConnectionProtocol, string > = {
	atmosphere: '/reader/atmosphere',
	mastodon: '/reader/mastodon',
	fediverse: '/reader/fediverse',
};

/**
 * Stable ordering when displaying connections from multiple protocols:
 * Bluesky first (largest install base today), then Mastodon, then
 * Fediverse. Within each protocol, connections sort by display name so
 * the list is predictable when users have several accounts on the same
 * protocol.
 */
const PROTOCOL_ORDER: Record< ConnectionProtocol, number > = {
	atmosphere: 0,
	mastodon: 1,
	fediverse: 2,
};

function getActiveConnection( path: string ): { protocol: ConnectionProtocol; id: number } | null {
	const match = path.match( /^\/reader\/(atmosphere|mastodon|fediverse)\/(\d+)(?:\/|$)/ );
	if ( ! match ) {
		return null;
	}
	const protocol = ( () => {
		switch ( match[ 1 ] ) {
			case 'atmosphere':
				return 'atmosphere' as const;
			case 'mastodon':
				return 'mastodon' as const;
			case 'fediverse':
				return 'fediverse' as const;
			default:
				return null;
		}
	} )();
	if ( protocol === null ) {
		return null;
	}
	// Defensive: the regex allows arbitrarily long digit strings, which
	// would overflow into Infinity or lose precision past
	// `Number.MAX_SAFE_INTEGER`. Treat those as "no active row" rather
	// than producing an id that can never match a real connection.
	const id = Number( match[ 2 ] );
	if ( ! Number.isSafeInteger( id ) || id <= 0 ) {
		return null;
	}
	return { protocol, id };
}

function mapAtmosphere( connection: AtmosphereConnection ): UnifiedConnection {
	return {
		protocol: 'atmosphere',
		id: connection.id,
		displayName: connection.display_name || connection.handle,
		handle: `@${ connection.handle }`,
		avatarUrl: connection.avatar ?? null,
		href: `${ PROTOCOL_PATHS.atmosphere }/${ connection.id }/${ DEFAULT_ATMOSPHERE_TAB }`,
		pdsHostname: connection.pds_hostname,
	};
}

function mapMastodon( connection: MastodonConnection ): UnifiedConnection {
	return {
		protocol: 'mastodon',
		id: connection.id,
		displayName: connection.display_name || connection.handle,
		handle: connection.handle,
		avatarUrl: connection.avatar ?? null,
		href: `${ PROTOCOL_PATHS.mastodon }/${ connection.id }/${ DEFAULT_MASTODON_TAB }`,
	};
}

function mapFediverse( connection: FediverseConnection ): UnifiedConnection {
	return {
		protocol: 'fediverse',
		id: connection.id,
		displayName: connection.name || connection.webfinger,
		handle: connection.webfinger,
		avatarUrl: connection.icon || null,
		href: `${ PROTOCOL_PATHS.fediverse }/${ connection.id }/${ DEFAULT_FEDIVERSE_TAB }`,
	};
}

function sortConnections( a: UnifiedConnection, b: UnifiedConnection ): number {
	if ( a.protocol !== b.protocol ) {
		return PROTOCOL_ORDER[ a.protocol ] - PROTOCOL_ORDER[ b.protocol ];
	}
	return a.displayName.localeCompare( b.displayName );
}

function ReaderSidebarConnections( { path }: Props ) {
	const translate = useTranslate();
	const dispatch = useDispatch();

	const active = getActiveConnection( path );
	const isOnConnections =
		path.startsWith( BASE_PATH ) ||
		path.startsWith( PROTOCOL_PATHS.atmosphere ) ||
		path.startsWith( PROTOCOL_PATHS.mastodon ) ||
		path.startsWith( PROTOCOL_PATHS.fediverse );

	const isOpen = useSelector( isConnectionsOpen );
	const hasConnectionsPreference = useSelector( hasConnectionsOpenPreference );
	const remotePreferencesLoaded = useSelector( hasReceivedRemotePreferences );
	const didAutoOpenRef = useRef( false );

	useEffect( () => {
		if (
			! didAutoOpenRef.current &&
			isOnConnections &&
			remotePreferencesLoaded &&
			! isOpen &&
			! hasConnectionsPreference
		) {
			didAutoOpenRef.current = true;
			dispatch( openReaderSidebarConnections() );
		}
	}, [ dispatch, hasConnectionsPreference, isOnConnections, isOpen, remotePreferencesLoaded ] );

	// Gate all three queries on the menu being expanded so collapsed users do not
	// pay for connection requests whose rows are hidden. React Query caches results
	// across toggles.
	const shouldFetch = isOpen;
	const atmosphereQuery = useConnectionsQuery( { enabled: shouldFetch } );
	const mastodonQuery = useMastodonConnectionsQuery( { enabled: shouldFetch } );
	const fediverseQuery = useFediverseConnectionsQuery( { enabled: shouldFetch } );

	const connections = useMemo( () => {
		const all: UnifiedConnection[] = [
			...( atmosphereQuery.data?.connections ?? [] ).map( mapAtmosphere ),
			...( mastodonQuery.data?.connections ?? [] ).map( mapMastodon ),
			...( fediverseQuery.data?.connections ?? [] ).map( mapFediverse ),
		];
		return all.sort( sortConnections );
	}, [ atmosphereQuery.data, mastodonQuery.data, fediverseQuery.data ] );

	// Distinguish "we haven't fetched yet" from "we fetched and found none",
	// and separate both from "the fetch errored". A query that errors stays
	// at `data: undefined` forever, so without the explicit error check the
	// menu would sit silently empty when the backend is degraded.
	const hasSettled =
		( atmosphereQuery.isSuccess || atmosphereQuery.isError ) &&
		( mastodonQuery.isSuccess || mastodonQuery.isError ) &&
		( fediverseQuery.isSuccess || fediverseQuery.isError );
	const hasError = atmosphereQuery.isError || mastodonQuery.isError || fediverseQuery.isError;
	const showEmptyHint = shouldFetch && hasSettled && ! hasError && connections.length === 0;
	const showErrorHint = shouldFetch && hasError && connections.length === 0;

	const recordHeaderClick = () => {
		dispatch( recordReaderTracksEvent( 'calypso_reader_sidebar_connections_clicked' ) );
	};

	const recordConnectionClick = ( connection: UnifiedConnection ) => {
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_sidebar_connections_account_clicked', {
				protocol: connection.protocol,
				connection_id: connection.id,
			} )
		);
	};

	const recordAddAccountClick = () => {
		dispatch( recordReaderTracksEvent( 'calypso_reader_sidebar_connections_add_account_clicked' ) );
	};

	let connectionsToShow = connections.slice( 0, CONNECTION_DISPLAY_CUTOFF );

	// Keep the currently active connection visible even when it falls
	// outside the cutoff, so the user never loses the row representing
	// the page they're on.
	if ( active ) {
		const activeConnection = connections.find(
			( c ) => c.protocol === active.protocol && c.id === active.id
		);
		if ( activeConnection && ! connectionsToShow.includes( activeConnection ) ) {
			connectionsToShow = [ ...connectionsToShow, activeConnection ];
		}
	}

	// Compare against what we actually render: if active-preservation
	// already surfaced the overflow row, there's nothing left to reveal.
	const hasMoreConnections = connections.length > connectionsToShow.length;

	const recordViewMoreClick = () => {
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_sidebar_connections_view_more_clicked', {
				connections_total_count: connections.length,
			} )
		);
	};

	const handleMainClick = () => {
		recordHeaderClick();
		page( BASE_PATH );
	};

	return (
		<li>
			<ExpandableSidebarMenu
				expanded={ isOpen }
				title={ translate( 'Social feeds' ) }
				onClick={ handleMainClick }
				expandableIconClick={ () => dispatch( toggleReaderSidebarConnections() ) }
				disableFlyout
				className={ clsx( 'sidebar-streams__connections', {
					'sidebar__menu--selected': path === BASE_PATH || ( ! isOpen && isOnConnections ),
				} ) }
				count={ undefined }
				icon={ null }
				materialIcon={ null }
				materialIconStyle={ null }
			>
				{ connectionsToShow.map( ( connection ) => (
					<ConnectionMenuItem
						key={ `${ connection.protocol }-${ connection.id }` }
						connection={ connection }
						isSelected={ active?.protocol === connection.protocol && active.id === connection.id }
						onClick={ () => recordConnectionClick( connection ) }
					/>
				) ) }
				{ hasMoreConnections && (
					<MenuItem selected={ false }>
						<MenuItemLink
							className="view-more-link"
							href={ BASE_PATH }
							onClick={ recordViewMoreClick }
						>
							<span>{ translate( 'View more' ) }</span>
						</MenuItemLink>
					</MenuItem>
				) }
				{ showEmptyHint && (
					<li className="screen-reader-text">
						{ translate( 'Nothing here yet — connect one below.' ) }
					</li>
				) }
				{ showErrorHint && (
					<li className="sidebar-connections__empty" aria-live="polite">
						{ translate( 'Couldn’t load accounts. Refresh to try again.' ) }
					</li>
				) }
				<SocialAddAccountMenuItem
					label={ translate( 'Add account' ) }
					href={ NEW_CONNECTION_PATH }
					onClick={ recordAddAccountClick }
				/>
			</ExpandableSidebarMenu>
		</li>
	);
}

export default ReaderSidebarConnections;
