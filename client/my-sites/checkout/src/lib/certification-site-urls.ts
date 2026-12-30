// Spread into every checkout return allowlist, so all of them trust a host or none does.
export const CERTIFICATION_SITE_HOSTS: readonly string[] = [ 'wordpresscertifications.com' ];

export const CERTIFICATION_SITE_ORIGINS: readonly string[] = CERTIFICATION_SITE_HOSTS.map(
	( host ) => `https://${ host }`
);
