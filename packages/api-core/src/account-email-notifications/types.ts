export interface ReadEmailSettings {
	blocked: boolean;
	/**
	 * Whether the reader turned off emails for the subscriptions they had. Null when they can't do that here,
	 * and missing until the API supports it.
	 */
	current_subscriptions_off?: boolean | null;
}

export interface ReadEmailSettingsUpdate {
	switch_current_subscriptions?: 'on' | 'off';
	/**
	 * Unlike pausing, this lasts until the reader turns it off. Subscribing to a site doesn't end it.
	 */
	block_all_emails?: boolean;
}

export interface ReadEmailSettingsResponse< T > {
	settings: T | { errors: Record< string, string[] > };
}
