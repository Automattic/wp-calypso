import {
	approveStaticSiteImportSession,
	createStaticSiteImportSession,
	fetchStaticSiteImportSession,
	isWpError,
	requestStaticSiteImportHandoff,
	uploadStaticSiteImportSession,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import type {
	ApproveStaticSiteImportSessionParams,
	StaticSiteImportHandoffParams,
	StaticSiteImportSession,
	StaticSiteImportState,
} from '@automattic/api-core';

const POLL_INTERVAL = 5000;

export const staticSiteImportSessionQuery = ( sessionId: string ) =>
	queryOptions( {
		queryKey: [ 'static-site-import-session', sessionId ],
		queryFn: () => fetchStaticSiteImportSession( sessionId ),
		meta: { persist: false },
	} );

/** A 4xx will not change by asking again; anything else is worth another try. */
export const isPermanentStaticSiteImportError = ( error: unknown ) =>
	isWpError( error ) && error.status < 500;

/**
 * How long a session that has been read keeps being polled through 4xx errors. One failed poll would
 * otherwise freeze a move that is still running on its last state.
 */
const POLL_THROUGH_ERRORS_FOR = 60000;

export const pollStaticSiteImportSessionUntil =
	( states: readonly StaticSiteImportState[] ) =>
	( query: {
		state: {
			data?: StaticSiteImportSession;
			error?: unknown;
			dataUpdatedAt?: number;
			errorUpdatedAt?: number;
		};
	} ) => {
		const { data, error, dataUpdatedAt = 0, errorUpdatedAt = 0 } = query.state;
		if ( isPermanentStaticSiteImportError( error ) ) {
			// A session never read can't be, but one read before may only have failed this once.
			if ( ! data || errorUpdatedAt - dataUpdatedAt > POLL_THROUGH_ERRORS_FOR ) {
				return false;
			}
		}
		return data?.state && states.includes( data.state ) ? false : POLL_INTERVAL;
	};

export const createStaticSiteImportSessionMutation = () =>
	mutationOptions( {
		meta: { statId: 'static-site-import-create' },
		mutationFn: ( sourceUrl: string ) => createStaticSiteImportSession( sourceUrl ),
	} );

export const uploadStaticSiteImportSessionMutation = () =>
	mutationOptions( {
		meta: { statId: 'static-site-import-upload' },
		mutationFn: uploadStaticSiteImportSession,
	} );

export const approveStaticSiteImportSessionMutation = () =>
	mutationOptions( {
		meta: { statId: 'static-site-import-approve' },
		mutationFn: ( params: ApproveStaticSiteImportSessionParams ) =>
			approveStaticSiteImportSession( params ),
	} );

export const staticSiteImportHandoffMutation = () =>
	mutationOptions( {
		meta: { statId: 'static-site-import-handoff' },
		mutationFn: ( params: StaticSiteImportHandoffParams ) =>
			requestStaticSiteImportHandoff( params ),
	} );
