import { useCallback } from 'react';
import { useMcpTracksAudienceProps } from '../../../../me/mcp/tracks';
import { useAnalytics } from '../../../app/analytics';
import type { RecordTracksEvent } from '../types';

export function useWithMcpAudienceProps( record: RecordTracksEvent ): RecordTracksEvent {
	const { is_a11n, is_test } = useMcpTracksAudienceProps();

	return useCallback(
		( eventName, properties ) => record( eventName, { ...properties, is_a11n, is_test } ),
		[ record, is_a11n, is_test ]
	);
}

export function useRecordMcpTracksEvent(): RecordTracksEvent {
	const { recordTracksEvent } = useAnalytics();
	return useWithMcpAudienceProps( recordTracksEvent );
}
