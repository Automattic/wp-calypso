export interface SiteCopyInitialization {
	status: 'not_started' | 'initializing' | 'started' | 'completed' | 'failed';
	transfer_id: number | null;
	error_code: string | null;
}
