export interface SiteJetpackMonitorStatus {
	/** Whether the site is up. Also `false` for a site that Monitor hasn't checked yet. */
	status: boolean | null;
	monitor_url: string | null;
	/** UTC, as `YYYY-MM-DD HH:MM:SS`. Empty or a zero date if the status never changed. */
	last_status_change: string | null;
}
