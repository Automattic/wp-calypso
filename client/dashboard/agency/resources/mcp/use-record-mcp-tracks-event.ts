import { useCallback } from 'react';
import { useMcpTracksAudienceProps } from '../../../../me/mcp/tracks';
import { useAnalytics } from '../../../app/analytics';
import type { RecordTracksEvent } from './types';

export function useRecordMcpTracksEvent(): RecordTracksEvent {
	const { recordTracksEvent } = useAnalytics();
	const { is_a11n, is_test } = useMcpTracksAudienceProps();

	return useCallback(
		( eventName, properties ) =>
			recordTracksEvent( eventName, { ...properties, is_a11n, is_test } ),
		[ recordTracksEvent, is_a11n, is_test ]
	);
}
