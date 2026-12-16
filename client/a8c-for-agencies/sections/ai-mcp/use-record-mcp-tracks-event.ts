import { useCallback } from 'react';
import { useWithMcpAudienceProps } from 'calypso/dashboard/agency/resources/mcp/use-record-mcp-tracks-event';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';

export function useRecordMcpTracksEvent() {
	const dispatch = useDispatch();
	const record = useCallback(
		( eventName: string, properties?: Record< string, unknown > ) => {
			dispatch( recordTracksEvent( eventName, properties ) );
		},
		[ dispatch ]
	);

	return useWithMcpAudienceProps( record );
}
