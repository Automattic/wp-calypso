export interface SiteCopyInitialization {
	status: 'not_started' | 'initializing' | 'started' | 'completed' | 'failed';
	transfer_id: number | null;
	error_code: string | null;
	/** When the copy finished, as a Unix timestamp in seconds, or null until then. */
	completed_at?: number | null;
}
