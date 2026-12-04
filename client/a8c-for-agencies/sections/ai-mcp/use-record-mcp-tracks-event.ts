import { useCallback } from 'react';
import { useMcpTracksAudienceProps } from 'calypso/me/mcp/tracks';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';

export function useRecordMcpTracksEvent() {
	const dispatch = useDispatch();
	const { is_a11n, is_test } = useMcpTracksAudienceProps();

	return useCallback(
		( eventName: string, properties?: Record< string, unknown > ) => {
			dispatch( recordTracksEvent( eventName, { ...properties, is_a11n, is_test } ) );
		},
		[ dispatch, is_a11n, is_test ]
	);
}
