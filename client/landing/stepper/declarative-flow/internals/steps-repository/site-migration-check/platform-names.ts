/**
 * Platforms the URL analyzer detects that never run WordPress and have no importer, so they aren't
 * an `ImporterPlatform`. It also reports hosts (Vercel, Netlify) and brands that host WordPress too
 * (GoDaddy, Hostinger); those stay unnamed, as they don't rule WordPress out.
 */
export const PLATFORM_NAMES: Record< string, string > = {
	'adobe-portfolio': 'Adobe Portfolio',
	base44: 'Base44',
	bigcommerce: 'BigCommerce',
	bolt: 'Bolt',
	canva: 'Canva',
	carrd: 'Carrd',
	drupal: 'Drupal',
	duda: 'Duda',
	figma: 'Figma',
	framer: 'Framer',
	gamma: 'Gamma',
	'google-sites': 'Google Sites',
	hubspot: 'HubSpot',
	jimdo: 'Jimdo',
	joomla: 'Joomla',
	lovable: 'Lovable',
	notion: 'Notion',
	odoo: 'Odoo',
	shopify: 'Shopify',
	site123: 'SITE123',
	strikingly: 'Strikingly',
	tilda: 'Tilda',
	typo3: 'TYPO3',
	v0: 'v0',
	webador: 'Webador',
	webflow: 'Webflow',
	webnode: 'Webnode',
	weebly: 'Weebly',
};
