export interface SiteCopyInitialization {
	status: 'not_started' | 'initializing' | 'started' | 'completed' | 'failed';
	transfer_id: number | null;
	error_code: string | null;
	/** Whether the chosen data center was full, so the copy runs in a different one. */
	data_center_fallback?: boolean;
}
