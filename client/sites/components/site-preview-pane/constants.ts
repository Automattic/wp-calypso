export const OVERVIEW = 'overview';
export const MONITORING = 'monitoring';
export const LOGS_PHP = 'logs-php';
export const LOGS_WEB = 'logs-web';
export const DEPLOYMENTS = 'deployments';
export const HOSTING_FEATURES = 'hosting-features';
export const STAGING_SITE = 'staging-site';
export const PERFORMANCE = 'performance';
export const SETTINGS_SITE = 'settings-site';
export const PLAN = 'plan';

export const FEATURE_TO_ROUTE_MAP: { [ feature: string ]: string } = {
	[ OVERVIEW ]: 'sites/:site',
	[ MONITORING ]: 'site-monitoring/:site',
	[ LOGS_PHP ]: 'site-logs/:site/php',
	[ LOGS_WEB ]: 'site-logs/:site/web',
	[ DEPLOYMENTS ]: 'github-deployments/:site',
	[ HOSTING_FEATURES ]: 'hosting-features/:site',
	[ STAGING_SITE ]: 'staging-site/:site',
	[ PERFORMANCE ]: 'sites/performance/:site',
	[ SETTINGS_SITE ]: 'sites/:site/settings',
	[ PLAN ]: 'plans/:site',
};
